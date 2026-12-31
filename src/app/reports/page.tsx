'use client';

import React, { useState, useMemo, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import DashboardLayout from '../../components/dashboard-layout';
import { useStore } from '../../contexts/store-context';
import { useAuth } from '../../contexts/auth-context';
import { 
  FileText, 
  Download, 
  Printer, 
  Calendar, 
  Search, 
  FileSpreadsheet, 
  ShieldCheck, 
  TrendingUp,
  CreditCard,
  DollarSign,
  AlertTriangle,
  Trash2,
  Filter,
  Layers,
  PieChart,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Sparkles,
  Users,
  Send,
  Loader2,
  CalendarDays,
  ArrowDownLeft
} from 'lucide-react';
import { exportElementToPDF, exportTableToPDF } from '../../lib/pdf-export';
import { exportToExcel } from '../../lib/excel-export';
import { DueDemand } from '../../types';

type ReportType =
  | 'summary'
  | 'expense'
  | 'collection'
  | 'member_collection'
  | 'user_collection'
  | 'daily_collection'
  | 'received_transaction'
  | 'investment'
  | 'loan'
  | 'ledger'
  | 'due';

const VALID_REPORT_TYPES: ReportType[] = [
  'summary',
  'expense',
  'collection',
  'member_collection',
  'user_collection',
  'daily_collection',
  'received_transaction',
  'investment',
  'loan',
  'ledger',
  'due',
];

function ReportTypeSync({ onType }: { onType: (t: ReportType) => void }) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const typeParam = searchParams.get('type') as ReportType | null;
    if (typeParam && VALID_REPORT_TYPES.includes(typeParam)) {
      onType(typeParam);
    }
  }, [searchParams, onType]);
  return null;
}

export default function ReportsPage() {
  const { 
    collections, 
    members, 
    investments, 
    expenses, 
    transactions, 
    loans = [], 
    stats, 
    deleteTransaction,
    dueDemands = [],
    addNotification,
    smsEnabled
  } = useStore();
  const { user } = useAuth();

  const [remindingMemberId, setRemindingMemberId] = useState<string | null>(null);
  const [reminderToast, setReminderToast] = useState<string | null>(null);

  const handleSendDueReminder = async (m: any) => {
    if (!smsEnabled) {
      setReminderToast('SMS & Notification System is currently OFF. Turn it ON from Message History to send reminders.');
      setTimeout(() => setReminderToast(null), 4000);
      return;
    }
    setRemindingMemberId(m.id);
    try {
      await addNotification({
        userId: m.id,
        title: `⚠️ বকেয়া চাঁদা পরিশোধের জরুরি তাগিদ`,
        message: `${m.name}, আপনার ${m.unpaidCount} মাসের মোট ৳${m.totalDueAmount.toLocaleString()} চাঁদা বকেয়া রয়েছে (মাস: ${m.unpaidMonths.join(', ')})। অনুগ্রহ করে দ্রুত পরিশোধের অনুরোধ করা হচ্ছে।`,
        type: 'warning',
        link: '/dues',
        category: 'due'
      });
      setReminderToast(`সফলভাবে ${m.name}-কে বকেয়া তাগিদ পাঠানো হয়েছে!`);
      setTimeout(() => setReminderToast(null), 3500);
    } catch (err) {
      alert('Failed to send reminder.');
    } finally {
      setRemindingMemberId(null);
    }
  };

  // ── Filters State ────────────────────────────────────────────────────────
  const [reportType, setReportType] = useState<ReportType>('expense');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedPaymentType, setSelectedPaymentType] = useState<string>('all');
  const [selectedAccount, setSelectedAccount] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [quickPeriod, setQuickPeriod] = useState<string>('all');

  const handleSyncedType = useCallback((t: ReportType) => {
    setReportType(t);
    setSelectedCategory('all');
    setSelectedStatus('all');
    setSelectedPaymentType('all');
    setSelectedAccount('all');
  }, []);

  // ── Format Currency Helper ───────────────────────────────────────────────
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-BD', { 
      style: 'currency', 
      currency: 'BDT', 
      maximumFractionDigits: 0 
    }).format(val || 0);
  };

  // ── Preset Date Horizon Handlers ─────────────────────────────────────────
  // Export Loading States
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const handlePeriodChange = (period: string) => {
    setQuickPeriod(period);
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    if (period === 'all') {
      setDateFrom('');
      setDateTo('');
    } else if (period === 'today') {
      setDateFrom(todayStr);
      setDateTo(todayStr);
    } else if (period === 'this_month') {
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      setDateFrom(`${year}-${month}-01`);
      setDateTo(todayStr);
    } else if (period === 'last_month') {
      const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);
      setDateFrom(prevMonth.toISOString().split('T')[0]);
      setDateTo(lastDay.toISOString().split('T')[0]);
    } else if (period === 'this_year') {
      const year = now.getFullYear();
      setDateFrom(`${year}-01-01`);
      setDateTo(todayStr);
    }
  };

  // Reset category filter when switching report type
  const handleReportTypeChange = (newType: ReportType) => {
    setReportType(newType);
    setSelectedCategory('all');
    setSelectedStatus('all');
    setSelectedPaymentType('all');
    setSelectedAccount('all');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('type', newType);
      window.history.replaceState(null, '', url.toString());
    }
  };

  // ── Dynamic Category List Extraction ─────────────────────────────────────
  const availableCategories = useMemo(() => {
    if (reportType === 'expense') {
      const set = new Set<string>();
      set.add('Office Rent');
      set.add('Staff Salary');
      set.add('Utilities');
      set.add('Maintenance');
      set.add('Entertainment');
      set.add('Transport');
      set.add('Misc');
      expenses.forEach(e => { if (e.category) set.add(e.category); });
      return Array.from(set);
    }

    if (reportType === 'investment') {
      const set = new Set<string>();
      set.add('FDR');
      set.add('DPS');
      set.add('Savings');
      set.add('Business');
      set.add('Loan');
      set.add('Share Market');
      set.add('Mutual Fund');
      investments.forEach(i => { if (i.type) set.add(i.type); });
      return Array.from(set);
    }

    if (reportType === 'loan') {
      const set = new Set<string>();
      set.add('personal');
      set.add('business');
      set.add('emergency');
      set.add('welfare');
      loans.forEach(l => { if (l.loanType) set.add(l.loanType); });
      return Array.from(set);
    }

    if (reportType === 'ledger' || reportType === 'received_transaction') {
      const set = new Set<string>();
      transactions
        .filter(t => reportType !== 'received_transaction' || t.type === 'credit')
        .forEach(t => { if (t.category) set.add(t.category); });
      return Array.from(set);
    }

    if (reportType === 'user_collection') {
      const set = new Set<string>();
      collections.forEach(c => { if (c.collectedBy) set.add(c.collectedBy); });
      return Array.from(set).sort();
    }

    return [];
  }, [reportType, expenses, investments, loans, transactions, collections]);

  // ── User / Collector-Wise Collection Report ─────────────────────────────
  const userWiseCollections = useMemo(() => {
    const map = new Map<string, {
      collector: string;
      count: number;
      baseAmount: number;
      lateFine: number;
      totalAmount: number;
      cashAmount: number;
      bankAmount: number;
      mfsAmount: number;
      lastDate: string;
      methods: Set<string>;
    }>();

    collections.forEach((c) => {
      if (selectedStatus === 'paid_only' && c.status !== 'paid') return;
      if (selectedStatus === 'pending_only' && c.status !== 'pending') return;
      if (selectedStatus === 'all' && c.status === 'rejected') return;
      if (dateFrom && c.date < dateFrom) return;
      if (dateTo && c.date > dateTo) return;
      if (selectedPaymentType !== 'all' && (c.paymentType || '').toLowerCase() !== selectedPaymentType.toLowerCase()) return;

      const collector = (c.collectedBy || 'Unassigned').trim();
      const base = Number(c.amount) || 0;
      const fine = Number(c.lateFine) || 0;
      const total = base + fine;
      const method = (c.paymentType || 'cash').toLowerCase();

      const existing = map.get(collector) || {
        collector,
        count: 0,
        baseAmount: 0,
        lateFine: 0,
        totalAmount: 0,
        cashAmount: 0,
        bankAmount: 0,
        mfsAmount: 0,
        lastDate: c.date || '-',
        methods: new Set<string>(),
      };

      existing.count += 1;
      existing.baseAmount += base;
      existing.lateFine += fine;
      existing.totalAmount += total;
      if (method === 'cash') existing.cashAmount += total;
      else if (method === 'bank') existing.bankAmount += total;
      else existing.mfsAmount += total;
      existing.methods.add(method.toUpperCase());
      if (c.date && (existing.lastDate === '-' || c.date > existing.lastDate)) {
        existing.lastDate = c.date;
      }

      map.set(collector, existing);
    });

    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        methodsText: Array.from(entry.methods).join(', ') || '-',
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }, [collections, dateFrom, dateTo, selectedPaymentType, selectedStatus]);

  // ── Daily Collection Report ─────────────────────────────────────────────
  const dailyCollections = useMemo(() => {
    const map = new Map<string, {
      date: string;
      count: number;
      baseAmount: number;
      lateFine: number;
      totalAmount: number;
      cashAmount: number;
      bankAmount: number;
      mfsAmount: number;
      collectors: Set<string>;
    }>();

    collections.forEach((c) => {
      if (selectedStatus === 'paid_only' && c.status !== 'paid') return;
      if (selectedStatus === 'pending_only' && c.status !== 'pending') return;
      if (selectedStatus === 'all' && c.status === 'rejected') return;
      if (dateFrom && c.date < dateFrom) return;
      if (dateTo && c.date > dateTo) return;
      if (selectedPaymentType !== 'all' && (c.paymentType || '').toLowerCase() !== selectedPaymentType.toLowerCase()) return;

      const day = c.date || 'Unknown';
      const base = Number(c.amount) || 0;
      const fine = Number(c.lateFine) || 0;
      const total = base + fine;
      const method = (c.paymentType || 'cash').toLowerCase();

      const existing = map.get(day) || {
        date: day,
        count: 0,
        baseAmount: 0,
        lateFine: 0,
        totalAmount: 0,
        cashAmount: 0,
        bankAmount: 0,
        mfsAmount: 0,
        collectors: new Set<string>(),
      };

      existing.count += 1;
      existing.baseAmount += base;
      existing.lateFine += fine;
      existing.totalAmount += total;
      if (method === 'cash') existing.cashAmount += total;
      else if (method === 'bank') existing.bankAmount += total;
      else existing.mfsAmount += total;
      if (c.collectedBy) existing.collectors.add(c.collectedBy);

      map.set(day, existing);
    });

    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        collectorsText: Array.from(entry.collectors).join(', ') || '-',
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [collections, dateFrom, dateTo, selectedPaymentType, selectedStatus]);

  // ── Member-Wise Collection Calculation ──────────────────────────────────
  const memberWiseCollections = useMemo(() => {
    return members.map(m => {
      const memberCollections = collections.filter(c => 
        (c.memberId === m.id || 
         c.memberName?.toLowerCase() === m.name.toLowerCase() ||
         (m.phone && c.notes?.includes(m.phone))) && 
        c.status === 'paid'
      );

      const filteredCols = memberCollections.filter(c => {
        if (dateFrom && c.date < dateFrom) return false;
        if (dateTo && c.date > dateTo) return false;
        if (selectedPaymentType !== 'all' && c.paymentType?.toLowerCase() !== selectedPaymentType.toLowerCase()) return false;
        return true;
      });

      const totalPaidAmount = filteredCols.reduce((sum, c) => sum + (c.amount || 0) + (c.lateFine || 0), 0);
      const paidMonths = Array.from(new Set(filteredCols.map(c => c.month))).sort();
      const lastPayment = filteredCols.slice().sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
      const paymentMethods = Array.from(new Set(filteredCols.map(c => c.paymentType?.toUpperCase() || 'CASH'))).join(', ');

      return {
        id: m.id,
        name: m.name,
        phone: m.phone,
        monthlyFee: m.monthlyFee || 1000,
        status: m.status,
        collectionsCount: filteredCols.length,
        totalPaidAmount,
        paidMonths,
        lastPaymentDate: lastPayment?.date || '-',
        lastReceiptNo: lastPayment?.receiptNo || '-',
        paymentMethods: paymentMethods || '-'
      };
    });
  }, [members, collections, dateFrom, dateTo, selectedPaymentType]);

  // ── Member-Wise Due Calculation ─────────────────────────────────────────
  const memberWiseDues = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const activeList = members.filter(m => m.status === 'active');

    return activeList.map(m => {
      const unpaidList: { demand: DueDemand; baseFee: number; isOverdue: boolean }[] = [];

      dueDemands.forEach(demand => {
        const isPaid = collections.some(c => 
          (c.memberId === m.id || c.memberName?.toLowerCase() === m.name.toLowerCase()) && 
          c.month === demand.month && 
          c.status === 'paid'
        );
        const isPending = !isPaid && collections.some(c => 
          (c.memberId === m.id || c.memberName?.toLowerCase() === m.name.toLowerCase()) && 
          c.month === demand.month && 
          c.status === 'pending'
        );

        if (!isPaid && !isPending) {
          const baseFee = demand.amountType === 'fixed' 
            ? (demand.fixedAmount || 1000) 
            : (m.monthlyFee || 1000);
          const isOverdue = today > demand.dueDate;
          unpaidList.push({ demand, baseFee, isOverdue });
        }
      });

      const totalDueAmount = unpaidList.reduce((sum, item) => sum + item.baseFee, 0);
      const unpaidMonths = unpaidList.map(u => u.demand.month).sort();
      const hasOverdue = unpaidList.some(u => u.isOverdue);

      return {
        id: m.id,
        name: m.name,
        phone: m.phone,
        monthlyFee: m.monthlyFee || 1000,
        unpaidCount: unpaidList.length,
        unpaidMonths,
        totalDueAmount,
        hasOverdue,
        dueStatus: unpaidList.length === 0 ? 'cleared' : (hasOverdue ? 'overdue' : 'due')
      };
    });
  }, [members, dueDemands, collections]);

  // ── Filtered Datasets ────────────────────────────────────────────────────
  const filteredData = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    // 1. EXPENSES
    if (reportType === 'expense') {
      return expenses.filter(item => {
        // Category filter
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        // Date range
        if (dateFrom && item.date < dateFrom) return false;
        if (dateTo && item.date > dateTo) return false;
        // Search query
        if (query) {
          const matchCategory = item.category?.toLowerCase().includes(query);
          const matchDesc = item.description?.toLowerCase().includes(query);
          const matchPayer = item.paidBy?.toLowerCase().includes(query);
          if (!matchCategory && !matchDesc && !matchPayer) return false;
        }
        return true;
      });
    }

    // 2. COLLECTIONS
    if (reportType === 'collection') {
      return collections.filter(item => {
        // Payment type filter
        if (selectedPaymentType !== 'all' && item.paymentType?.toLowerCase() !== selectedPaymentType.toLowerCase()) return false;
        // Date range
        if (dateFrom && item.date < dateFrom) return false;
        if (dateTo && item.date > dateTo) return false;
        // Search query
        if (query) {
          const matchMember = item.memberName?.toLowerCase().includes(query);
          const matchReceipt = item.receiptNo?.toLowerCase().includes(query);
          const matchMonth = item.month?.toLowerCase().includes(query);
          if (!matchMember && !matchReceipt && !matchMonth) return false;
        }
        return true;
      });
    }

    // 3. INVESTMENTS
    if (reportType === 'investment') {
      return investments.filter(item => {
        // Category / Type filter
        if (selectedCategory !== 'all' && item.type !== selectedCategory) return false;
        // Status filter
        if (selectedStatus !== 'all' && item.status !== selectedStatus) return false;
        // Date range (startDate)
        if (dateFrom && item.startDate < dateFrom) return false;
        if (dateTo && item.startDate > dateTo) return false;
        // Search query
        if (query) {
          const matchProvider = item.provider?.toLowerCase().includes(query);
          const matchType = item.type?.toLowerCase().includes(query);
          if (!matchProvider && !matchType) return false;
        }
        return true;
      });
    }

    // 4. LOANS
    if (reportType === 'loan') {
      return loans.filter(item => {
        // Category (loanType) filter
        if (selectedCategory !== 'all' && item.loanType !== selectedCategory) return false;
        // Status filter
        if (selectedStatus !== 'all' && item.status !== selectedStatus) return false;
        // Date range (disbursedDate)
        if (dateFrom && item.disbursedDate < dateFrom) return false;
        if (dateTo && item.disbursedDate > dateTo) return false;
        // Search query
        if (query) {
          const matchName = item.memberName?.toLowerCase().includes(query);
          const matchNo = item.loanNo?.toLowerCase().includes(query);
          const matchPurpose = item.purpose?.toLowerCase().includes(query);
          if (!matchName && !matchNo && !matchPurpose) return false;
        }
        return true;
      });
    }

    // 5. LEDGER TRANSACTIONS
    if (reportType === 'ledger') {
      return transactions.filter(item => {
        // Category filter
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        // Account filter
        if (selectedAccount !== 'all' && item.account !== selectedAccount) return false;
        // Date range
        if (dateFrom && item.date < dateFrom) return false;
        if (dateTo && item.date > dateTo) return false;
        // Search query
        if (query) {
          const matchDesc = item.description?.toLowerCase().includes(query);
          const matchCategory = item.category?.toLowerCase().includes(query);
          const matchId = item.id?.toLowerCase().includes(query);
          if (!matchDesc && !matchCategory && !matchId) return false;
        }
        return true;
      });
    }

    // 6. MEMBER-WISE COLLECTIONS
    if (reportType === 'member_collection') {
      return memberWiseCollections.filter(item => {
        if (selectedStatus === 'paid_only' && item.collectionsCount === 0) return false;
        if (selectedStatus === 'no_payment' && item.collectionsCount > 0) return false;
        if (query) {
          const matchName = item.name?.toLowerCase().includes(query);
          const matchId = item.id?.toLowerCase().includes(query);
          const matchPhone = item.phone?.toLowerCase().includes(query);
          const matchMonth = item.paidMonths.some((m: string) => m.toLowerCase().includes(query));
          if (!matchName && !matchId && !matchPhone && !matchMonth) return false;
        }
        return true;
      });
    }

    // 7. MEMBER DUES (MEMBER-WISE DUE REPORT)
    if (reportType === 'due') {
      return memberWiseDues.filter(item => {
        if (selectedStatus === 'due_only' && item.unpaidCount === 0) return false;
        if (selectedStatus === 'overdue_only' && !item.hasOverdue) return false;
        if (selectedStatus === 'cleared_only' && item.unpaidCount > 0) return false;
        if (query) {
          const matchName = item.name?.toLowerCase().includes(query);
          const matchId = item.id?.toLowerCase().includes(query);
          const matchPhone = item.phone?.toLowerCase().includes(query);
          const matchMonth = item.unpaidMonths.some((m: string) => m.toLowerCase().includes(query));
          if (!matchName && !matchId && !matchPhone && !matchMonth) return false;
        }
        return true;
      });
    }

    // 8. USER / COLLECTOR-WISE COLLECTIONS
    if (reportType === 'user_collection') {
      return userWiseCollections.filter(item => {
        if (selectedCategory !== 'all' && item.collector !== selectedCategory) return false;
        if (query) {
          if (!item.collector.toLowerCase().includes(query) && !item.methodsText.toLowerCase().includes(query)) return false;
        }
        return true;
      });
    }

    // 9. DAILY COLLECTIONS
    if (reportType === 'daily_collection') {
      return dailyCollections.filter(item => {
        if (query) {
          if (!item.date.toLowerCase().includes(query) && !item.collectorsText.toLowerCase().includes(query)) return false;
        }
        return true;
      });
    }

    // 10. RECEIVED TRANSACTIONS (CREDIT ONLY)
    if (reportType === 'received_transaction') {
      return transactions
        .filter(item => item.type === 'credit')
        .filter(item => {
          if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
          if (selectedAccount !== 'all' && item.account !== selectedAccount) return false;
          if (dateFrom && item.date < dateFrom) return false;
          if (dateTo && item.date > dateTo) return false;
          if (query) {
            const matchDesc = item.description?.toLowerCase().includes(query);
            const matchCategory = item.category?.toLowerCase().includes(query);
            const matchRef = item.referenceId?.toLowerCase().includes(query);
            const matchFrom = item.receivedFrom?.toLowerCase().includes(query);
            const matchBy = item.receivedBy?.toLowerCase().includes(query);
            if (!matchDesc && !matchCategory && !matchRef && !matchFrom && !matchBy) return false;
          }
          return true;
        })
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }

    return [];
  }, [reportType, expenses, collections, investments, loans, transactions, members, memberWiseCollections, memberWiseDues, userWiseCollections, dailyCollections, selectedCategory, selectedStatus, selectedPaymentType, selectedAccount, dateFrom, dateTo, searchQuery]);

  // ── Category Aggregation Breakdown ───────────────────────────────────────
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; totalAmount: number }>();

    if (reportType === 'expense') {
      filteredData.forEach((e: any) => {
        const cat = e.category || 'Uncategorized';
        const curr = map.get(cat) || { count: 0, totalAmount: 0 };
        map.set(cat, {
          count: curr.count + 1,
          totalAmount: curr.totalAmount + (Number(e.amount) || 0)
        });
      });
    } else if (reportType === 'investment') {
      filteredData.forEach((i: any) => {
        const cat = i.type || 'Other';
        const curr = map.get(cat) || { count: 0, totalAmount: 0 };
        map.set(cat, {
          count: curr.count + 1,
          totalAmount: curr.totalAmount + (Number(i.principalAmount) || 0)
        });
      });
    } else if (reportType === 'loan') {
      filteredData.forEach((l: any) => {
        const cat = l.loanType || 'General';
        const curr = map.get(cat) || { count: 0, totalAmount: 0 };
        map.set(cat, {
          count: curr.count + 1,
          totalAmount: curr.totalAmount + (Number(l.principalAmount) || 0)
        });
      });
    } else if (reportType === 'collection') {
      filteredData.forEach((c: any) => {
        const cat = (c.paymentType || 'Cash').toUpperCase();
        const curr = map.get(cat) || { count: 0, totalAmount: 0 };
        map.set(cat, {
          count: curr.count + 1,
          totalAmount: curr.totalAmount + (Number(c.amount) || 0) + (Number(c.lateFine) || 0)
        });
      });
    } else if (reportType === 'ledger' || reportType === 'received_transaction') {
      filteredData.forEach((t: any) => {
        const cat = t.category || 'General';
        const curr = map.get(cat) || { count: 0, totalAmount: 0 };
        map.set(cat, {
          count: curr.count + 1,
          totalAmount: curr.totalAmount + (Number(t.amount) || 0)
        });
      });
    } else if (reportType === 'user_collection') {
      filteredData.forEach((u: any) => {
        const curr = map.get(u.collector) || { count: 0, totalAmount: 0 };
        map.set(u.collector, {
          count: curr.count + u.count,
          totalAmount: curr.totalAmount + (Number(u.totalAmount) || 0)
        });
      });
    }

    return Array.from(map.entries()).map(([name, val]) => ({
      category: name,
      count: val.count,
      totalAmount: val.totalAmount
    })).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [reportType, filteredData]);

  // Total summary of filtered records
  const totalSummaryAmount = useMemo(() => {
    if (reportType === 'expense') {
      return (filteredData as any[]).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    }
    if (reportType === 'collection') {
      return (filteredData as any[]).reduce((sum, item) => sum + (Number(item.amount) || 0) + (Number(item.lateFine) || 0), 0);
    }
    if (reportType === 'member_collection') {
      return (filteredData as any[]).reduce((sum, item) => sum + (Number(item.totalPaidAmount) || 0), 0);
    }
    if (reportType === 'investment') {
      return (filteredData as any[]).reduce((sum, item) => sum + (Number(item.principalAmount) || 0), 0);
    }
    if (reportType === 'loan') {
      return (filteredData as any[]).reduce((sum, item) => sum + (Number(item.principalAmount) || 0), 0);
    }
    if (reportType === 'ledger' || reportType === 'received_transaction') {
      return (filteredData as any[]).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    }
    if (reportType === 'user_collection' || reportType === 'daily_collection') {
      return (filteredData as any[]).reduce((sum, item) => sum + (Number(item.totalAmount) || 0), 0);
    }
    if (reportType === 'due') {
      return (filteredData as any[]).reduce((sum, item) => sum + (Number(item.totalDueAmount) || 0), 0);
    }
    return 0;
  }, [reportType, filteredData]);

  // ── EXPORT TO EXCEL (.xlsx) ──────────────────────────────────────────────
  const handleExportExcel = () => {
    setExportingExcel(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const filename = `FDC_${reportType.toUpperCase()}_REPORT_${selectedCategory !== 'all' ? selectedCategory + '_' : ''}${today}`;

      let excelRows: Record<string, any>[] = [];

      if (reportType === 'expense') {
        excelRows = (filteredData as any[]).map((e, idx) => ({
          'SL': idx + 1,
          'Date': e.date,
          'Category': e.category,
          'Description': e.description,
          'Paid By': e.paidBy,
          'Amount (BDT)': Number(e.amount) || 0,
        }));
        // Total row at bottom
        excelRows.push({
          'SL': '',
          'Date': 'TOTAL',
          'Category': '',
          'Description': `Total ${filteredData.length} Expenses`,
          'Paid By': '',
          'Amount (BDT)': totalSummaryAmount,
        });
      } else if (reportType === 'collection') {
        excelRows = (filteredData as any[]).map((c, idx) => ({
          'SL': idx + 1,
          'Receipt No': c.receiptNo,
          'Member Name': c.memberName,
          'Month': c.month,
          'Date': c.date,
          'Method': (c.paymentType || 'Cash').toUpperCase(),
          'Base Amount (BDT)': Number(c.amount) || 0,
          'Late Fine (BDT)': Number(c.lateFine) || 0,
          'Total Paid (BDT)': (Number(c.amount) || 0) + (Number(c.lateFine) || 0),
        }));
        excelRows.push({
          'SL': '',
          'Receipt No': 'TOTAL',
          'Member Name': '',
          'Month': '',
          'Date': '',
          'Method': '',
          'Base Amount (BDT)': '',
          'Late Fine (BDT)': '',
          'Total Paid (BDT)': totalSummaryAmount,
        });
      } else if (reportType === 'investment') {
        excelRows = (filteredData as any[]).map((i, idx) => ({
          'SL': idx + 1,
          'Provider / Bank': i.provider,
          'Category / Type': i.type,
          'Principal (BDT)': Number(i.principalAmount) || 0,
          'Interest Rate (%)': Number(i.interestRate) || 0,
          'Start Date': i.startDate,
          'Maturity Date': i.maturityDate,
          'Interest Received (BDT)': Number(i.interestReceived) || 0,
          'Status': (i.status || '').toUpperCase(),
        }));
      } else if (reportType === 'loan') {
        excelRows = (filteredData as any[]).map((l, idx) => ({
          'SL': idx + 1,
          'Loan No': l.loanNo,
          'Borrower': l.memberName,
          'Loan Type': (l.loanType || '').toUpperCase(),
          'Disbursed Date': l.disbursedDate,
          'Principal (BDT)': Number(l.principalAmount) || 0,
          'Interest Rate (%)': Number(l.interestRate) || 0,
          'Total Payable (BDT)': Number(l.totalPayable) || 0,
          'Total Repaid (BDT)': Number(l.totalRepaid) || 0,
          'Remaining Balance (BDT)': (Number(l.totalPayable) || 0) - (Number(l.totalRepaid) || 0),
          'Status': (l.status || '').toUpperCase(),
        }));
      } else if (reportType === 'ledger') {
        excelRows = (filteredData as any[]).map((t, idx) => ({
          'SL': idx + 1,
          'Tx ID': t.id,
          'Date': t.date,
          'Account': (t.account || '').toUpperCase(),
          'Category': t.category,
          'Description': t.description,
          'Debit (BDT)': t.type === 'debit' ? Number(t.amount) : 0,
          'Credit (BDT)': t.type === 'credit' ? Number(t.amount) : 0,
          'Balance After (BDT)': Number(t.balanceAfter) || 0,
        }));
      } else if (reportType === 'member_collection') {
        excelRows = (filteredData as any[]).map((m, idx) => ({
          'SL': idx + 1,
          'Member ID': m.id,
          'Member Name': m.name,
          'Phone': m.phone || '-',
          'Monthly Fee (BDT)': Number(m.monthlyFee) || 0,
          'Paid Months Count': m.collectionsCount,
          'Paid Months': m.paidMonths.join(', ') || '-',
          'Last Receipt': m.lastReceiptNo,
          'Last Payment Date': m.lastPaymentDate,
          'Payment Methods': m.paymentMethods,
          'Total Collected (BDT)': Number(m.totalPaidAmount) || 0,
        }));
        excelRows.push({
          'SL': '',
          'Member ID': 'TOTAL',
          'Member Name': '',
          'Phone': '',
          'Monthly Fee (BDT)': '',
          'Paid Months Count': '',
          'Paid Months': '',
          'Last Receipt': '',
          'Last Payment Date': '',
          'Payment Methods': '',
          'Total Collected (BDT)': totalSummaryAmount,
        });
      } else if (reportType === 'due') {
        excelRows = (filteredData as any[]).map((m, idx) => ({
          'SL': idx + 1,
          'Member ID': m.id,
          'Member Name': m.name,
          'Phone': m.phone || '-',
          'Monthly Fee (BDT)': Number(m.monthlyFee) || 0,
          'Due Months Count': m.unpaidCount,
          'Due Months': m.unpaidMonths.join(', ') || 'None',
          'Status': (m.dueStatus || 'cleared').toUpperCase(),
          'Total Due (BDT)': Number(m.totalDueAmount) || 0,
        }));
        excelRows.push({
          'SL': '',
          'Member ID': 'TOTAL',
          'Member Name': '',
          'Phone': '',
          'Monthly Fee (BDT)': '',
          'Due Months Count': '',
          'Due Months': '',
          'Status': '',
          'Total Due (BDT)': totalSummaryAmount,
        });
      } else if (reportType === 'user_collection') {
        excelRows = (filteredData as any[]).map((u, idx) => ({
          'SL': idx + 1,
          'Collector / User': u.collector,
          'Collections Count': u.count,
          'Base Amount (BDT)': u.baseAmount,
          'Late Fine (BDT)': u.lateFine,
          'Cash (BDT)': u.cashAmount,
          'Bank (BDT)': u.bankAmount,
          'MFS (BDT)': u.mfsAmount,
          'Methods': u.methodsText,
          'Last Collection Date': u.lastDate,
          'Total Collected (BDT)': u.totalAmount,
        }));
        excelRows.push({
          'SL': '',
          'Collector / User': 'TOTAL',
          'Collections Count': '',
          'Base Amount (BDT)': '',
          'Late Fine (BDT)': '',
          'Cash (BDT)': '',
          'Bank (BDT)': '',
          'MFS (BDT)': '',
          'Methods': '',
          'Last Collection Date': '',
          'Total Collected (BDT)': totalSummaryAmount,
        });
      } else if (reportType === 'daily_collection') {
        excelRows = (filteredData as any[]).map((d, idx) => ({
          'SL': idx + 1,
          'Date': d.date,
          'Transactions Count': d.count,
          'Base Amount (BDT)': d.baseAmount,
          'Late Fine (BDT)': d.lateFine,
          'Cash (BDT)': d.cashAmount,
          'Bank (BDT)': d.bankAmount,
          'MFS (BDT)': d.mfsAmount,
          'Collectors': d.collectorsText,
          'Total Collected (BDT)': d.totalAmount,
        }));
        excelRows.push({
          'SL': '',
          'Date': 'TOTAL',
          'Transactions Count': '',
          'Base Amount (BDT)': '',
          'Late Fine (BDT)': '',
          'Cash (BDT)': '',
          'Bank (BDT)': '',
          'MFS (BDT)': '',
          'Collectors': '',
          'Total Collected (BDT)': totalSummaryAmount,
        });
      } else if (reportType === 'received_transaction') {
        excelRows = (filteredData as any[]).map((t, idx) => ({
          'SL': idx + 1,
          'Date': t.date,
          'Reference ID': t.referenceId || t.id,
          'Account': (t.account || '').toUpperCase(),
          'Payment Method': (t.paymentMethod || t.account || '').toUpperCase(),
          'Category': t.category,
          'Received From': t.receivedFrom || '-',
          'Received By': t.receivedBy || '-',
          'Description': t.description,
          'Amount (BDT)': Number(t.amount) || 0,
        }));
        excelRows.push({
          'SL': '',
          'Date': 'TOTAL',
          'Reference ID': '',
          'Account': '',
          'Payment Method': '',
          'Category': '',
          'Received From': '',
          'Received By': '',
          'Description': `Total ${filteredData.length} Received Transactions`,
          'Amount (BDT)': totalSummaryAmount,
        });
      } else {
        // Summary
        excelRows = categoryBreakdown.map((c, idx) => ({
          'SL': idx + 1,
          'Category': c.category,
          'Total Records': c.count,
          'Total Amount (BDT)': c.totalAmount,
        }));
      }

      exportToExcel(excelRows, filename, reportType.toUpperCase());
    } catch (err) {
      console.error('Excel Export Error:', err);
    } finally {
      setExportingExcel(false);
    }
  };

  // ── EXPORT TO PDF (PURE VECTOR JSDOC - NO LAB/OKLCH CRASH) ───────────────
  const handleExportPDF = () => {
    setExportingPdf(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const filename = `FDC_${reportType.toUpperCase()}_REPORT_${selectedCategory !== 'all' ? selectedCategory + '_' : ''}${today}`;

      let columns: { key: string; label: string; align?: 'left' | 'center' | 'right'; widthRatio?: number }[] = [];
      let rows: Record<string, any>[] = [];

      if (reportType === 'expense') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.8 },
          { key: 'date', label: 'Date', widthRatio: 1.5 },
          { key: 'category', label: 'Category', widthRatio: 2.2 },
          { key: 'description', label: 'Description', widthRatio: 3.5 },
          { key: 'paidBy', label: 'Paid By', widthRatio: 1.8 },
          { key: 'amountText', label: 'Amount (BDT)', align: 'right', widthRatio: 2.2 },
        ];
        rows = (filteredData as any[]).map((e, idx) => ({
          sl: idx + 1,
          date: e.date,
          category: e.category,
          description: e.description,
          paidBy: e.paidBy,
          amountText: `${(Number(e.amount) || 0).toLocaleString()} TK`,
        }));
      } else if (reportType === 'collection') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.8 },
          { key: 'receiptNo', label: 'Receipt No', widthRatio: 2 },
          { key: 'memberName', label: 'Member Name', widthRatio: 3 },
          { key: 'month', label: 'Month', widthRatio: 1.6 },
          { key: 'date', label: 'Date', widthRatio: 1.6 },
          { key: 'paymentType', label: 'Method', widthRatio: 1.5 },
          { key: 'lateFine', label: 'Fine', align: 'right', widthRatio: 1.2 },
          { key: 'totalText', label: 'Total (BDT)', align: 'right', widthRatio: 2.2 },
        ];
        rows = (filteredData as any[]).map((c, idx) => ({
          sl: idx + 1,
          receiptNo: c.receiptNo,
          memberName: c.memberName,
          month: c.month,
          date: c.date,
          paymentType: (c.paymentType || 'Cash').toUpperCase(),
          lateFine: c.lateFine > 0 ? `${c.lateFine} TK` : '-',
          totalText: `${((Number(c.amount) || 0) + (Number(c.lateFine) || 0)).toLocaleString()} TK`,
        }));
      } else if (reportType === 'investment') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.8 },
          { key: 'provider', label: 'Provider / Bank', widthRatio: 3 },
          { key: 'type', label: 'Category', widthRatio: 1.8 },
          { key: 'principal', label: 'Principal (BDT)', align: 'right', widthRatio: 2.5 },
          { key: 'rate', label: 'Rate (%)', align: 'center', widthRatio: 1.2 },
          { key: 'maturityDate', label: 'Maturity Date', widthRatio: 2 },
          { key: 'returns', label: 'Interest Received', align: 'right', widthRatio: 2.5 },
          { key: 'status', label: 'Status', align: 'center', widthRatio: 1.5 },
        ];
        rows = (filteredData as any[]).map((i, idx) => ({
          sl: idx + 1,
          provider: i.provider,
          type: i.type,
          principal: `${(Number(i.principalAmount) || 0).toLocaleString()} TK`,
          rate: `${i.interestRate}%`,
          maturityDate: i.maturityDate,
          returns: `${(Number(i.interestReceived) || 0).toLocaleString()} TK`,
          status: (i.status || '').toUpperCase(),
        }));
      } else if (reportType === 'loan') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.8 },
          { key: 'loanNo', label: 'Loan No', widthRatio: 2 },
          { key: 'memberName', label: 'Borrower', widthRatio: 3 },
          { key: 'loanType', label: 'Type', widthRatio: 1.8 },
          { key: 'principal', label: 'Principal', align: 'right', widthRatio: 2.2 },
          { key: 'payable', label: 'Total Payable', align: 'right', widthRatio: 2.2 },
          { key: 'repaid', label: 'Repaid', align: 'right', widthRatio: 2.2 },
          { key: 'status', label: 'Status', align: 'center', widthRatio: 1.5 },
        ];
        rows = (filteredData as any[]).map((l, idx) => ({
          sl: idx + 1,
          loanNo: l.loanNo,
          memberName: l.memberName,
          loanType: (l.loanType || '').toUpperCase(),
          principal: `${(Number(l.principalAmount) || 0).toLocaleString()} TK`,
          payable: `${(Number(l.totalPayable) || 0).toLocaleString()} TK`,
          repaid: `${(Number(l.totalRepaid) || 0).toLocaleString()} TK`,
          status: (l.status || '').toUpperCase(),
        }));
      } else if (reportType === 'ledger') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.8 },
          { key: 'date', label: 'Date', widthRatio: 1.6 },
          { key: 'account', label: 'Account', widthRatio: 1.6 },
          { key: 'category', label: 'Category', widthRatio: 2 },
          { key: 'description', label: 'Description', widthRatio: 3.5 },
          { key: 'debit', label: 'Debit (BDT)', align: 'right', widthRatio: 2 },
          { key: 'credit', label: 'Credit (BDT)', align: 'right', widthRatio: 2 },
        ];
        rows = (filteredData as any[]).map((t, idx) => ({
          sl: idx + 1,
          date: t.date,
          account: (t.account || '').toUpperCase(),
          category: t.category,
          description: t.description,
          debit: t.type === 'debit' ? `${(Number(t.amount) || 0).toLocaleString()} TK` : '-',
          credit: t.type === 'credit' ? `${(Number(t.amount) || 0).toLocaleString()} TK` : '-',
        }));
      } else if (reportType === 'member_collection') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.8 },
          { key: 'id', label: 'Member ID', widthRatio: 1.8 },
          { key: 'name', label: 'Member Name', widthRatio: 2.8 },
          { key: 'phone', label: 'Phone', widthRatio: 2.0 },
          { key: 'count', label: 'Paid Months', align: 'center', widthRatio: 1.5 },
          { key: 'months', label: 'Months List', widthRatio: 2.8 },
          { key: 'lastReceipt', label: 'Last Receipt', widthRatio: 2.2 },
          { key: 'totalText', label: 'Total Paid (BDT)', align: 'right', widthRatio: 2.5 },
        ];
        rows = (filteredData as any[]).map((m, idx) => ({
          sl: idx + 1,
          id: m.id,
          name: m.name,
          phone: m.phone || '-',
          count: m.collectionsCount,
          months: m.paidMonths.join(', ') || '-',
          lastReceipt: m.lastReceiptNo !== '-' ? `${m.lastReceiptNo} (${m.lastPaymentDate})` : '-',
          totalText: `${(Number(m.totalPaidAmount) || 0).toLocaleString()} TK`,
        }));
      } else if (reportType === 'due') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.8 },
          { key: 'id', label: 'Member ID', widthRatio: 1.8 },
          { key: 'name', label: 'Member Name', widthRatio: 2.8 },
          { key: 'phone', label: 'Phone', widthRatio: 2.0 },
          { key: 'count', label: 'Due Months', align: 'center', widthRatio: 1.5 },
          { key: 'months', label: 'Unpaid Months', widthRatio: 3.0 },
          { key: 'status', label: 'Status', align: 'center', widthRatio: 1.8 },
          { key: 'totalText', label: 'Total Due (BDT)', align: 'right', widthRatio: 2.5 },
        ];
        rows = (filteredData as any[]).map((m, idx) => ({
          sl: idx + 1,
          id: m.id,
          name: m.name,
          phone: m.phone || '-',
          count: m.unpaidCount,
          months: m.unpaidMonths.join(', ') || 'None',
          status: (m.dueStatus || 'cleared').toUpperCase(),
          totalText: `${(Number(m.totalDueAmount) || 0).toLocaleString()} TK`,
        }));
      } else if (reportType === 'user_collection') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.7 },
          { key: 'collector', label: 'Collector / User', widthRatio: 2.6 },
          { key: 'count', label: 'Count', align: 'center', widthRatio: 1.0 },
          { key: 'cashText', label: 'Cash', align: 'right', widthRatio: 1.8 },
          { key: 'bankText', label: 'Bank', align: 'right', widthRatio: 1.8 },
          { key: 'mfsText', label: 'MFS', align: 'right', widthRatio: 1.8 },
          { key: 'fineText', label: 'Late Fine', align: 'right', widthRatio: 1.4 },
          { key: 'lastDate', label: 'Last Date', widthRatio: 1.6 },
          { key: 'totalText', label: 'Total (BDT)', align: 'right', widthRatio: 2.2 },
        ];
        rows = (filteredData as any[]).map((u, idx) => ({
          sl: idx + 1,
          collector: u.collector,
          count: u.count,
          cashText: `${u.cashAmount.toLocaleString()} TK`,
          bankText: `${u.bankAmount.toLocaleString()} TK`,
          mfsText: `${u.mfsAmount.toLocaleString()} TK`,
          fineText: u.lateFine > 0 ? `${u.lateFine.toLocaleString()} TK` : '-',
          lastDate: u.lastDate,
          totalText: `${u.totalAmount.toLocaleString()} TK`,
        }));
      } else if (reportType === 'daily_collection') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.7 },
          { key: 'date', label: 'Date', widthRatio: 1.8 },
          { key: 'count', label: 'Count', align: 'center', widthRatio: 1.0 },
          { key: 'cashText', label: 'Cash', align: 'right', widthRatio: 1.8 },
          { key: 'bankText', label: 'Bank', align: 'right', widthRatio: 1.8 },
          { key: 'mfsText', label: 'MFS', align: 'right', widthRatio: 1.8 },
          { key: 'fineText', label: 'Late Fine', align: 'right', widthRatio: 1.4 },
          { key: 'collectorsText', label: 'Collectors', widthRatio: 2.5 },
          { key: 'totalText', label: 'Total (BDT)', align: 'right', widthRatio: 2.2 },
        ];
        rows = (filteredData as any[]).map((d, idx) => ({
          sl: idx + 1,
          date: d.date,
          count: d.count,
          cashText: `${d.cashAmount.toLocaleString()} TK`,
          bankText: `${d.bankAmount.toLocaleString()} TK`,
          mfsText: `${d.mfsAmount.toLocaleString()} TK`,
          fineText: d.lateFine > 0 ? `${d.lateFine.toLocaleString()} TK` : '-',
          collectorsText: d.collectorsText,
          totalText: `${d.totalAmount.toLocaleString()} TK`,
        }));
      } else if (reportType === 'received_transaction') {
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.7 },
          { key: 'date', label: 'Date', widthRatio: 1.5 },
          { key: 'ref', label: 'Reference', widthRatio: 1.8 },
          { key: 'account', label: 'Account', widthRatio: 1.2 },
          { key: 'category', label: 'Category', widthRatio: 1.8 },
          { key: 'receivedFrom', label: 'Received From', widthRatio: 2.2 },
          { key: 'description', label: 'Description', widthRatio: 3.0 },
          { key: 'amountText', label: 'Amount (BDT)', align: 'right', widthRatio: 2.0 },
        ];
        rows = (filteredData as any[]).map((t, idx) => ({
          sl: idx + 1,
          date: t.date,
          ref: t.referenceId || t.id,
          account: (t.account || '').toUpperCase(),
          category: t.category,
          receivedFrom: t.receivedFrom || '-',
          description: t.description,
          amountText: `${(Number(t.amount) || 0).toLocaleString()} TK`,
        }));
      } else {
        // Summary
        columns = [
          { key: 'sl', label: 'SL', align: 'center', widthRatio: 0.8 },
          { key: 'category', label: 'Category Name', widthRatio: 4 },
          { key: 'count', label: 'Record Count', align: 'center', widthRatio: 2 },
          { key: 'totalText', label: 'Total Amount', align: 'right', widthRatio: 3 },
        ];
        rows = categoryBreakdown.map((c, idx) => ({
          sl: idx + 1,
          category: c.category,
          count: c.count,
          totalText: formatCurrency(c.totalAmount),
        }));
      }

      const meta = {
        category: selectedCategory !== 'all' ? selectedCategory : undefined,
        period: dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : quickPeriod !== 'all' ? quickPeriod.replace('_', ' ') : 'All Time',
        totalRecords: filteredData.length,
        totalAmountText: formatCurrency(totalSummaryAmount),
      };

      exportTableToPDF(rows, columns, `${reportType.toUpperCase()} STATEMENT REPORT`, filename, meta);
    } catch (err) {
      console.error('PDF Export Error:', err);
      alert('Could not export PDF. Please try again.');
    } finally {
      setExportingPdf(false);
    }
  };

  // ── EXPORT TO CSV ────────────────────────────────────────────────────────
  const handleExportCSV = () => {
    const today = new Date().toISOString().split('T')[0];
    const filename = `FDC_${reportType.toUpperCase()}_${today}.csv`;
    let headers: string[] = [];
    let rows: any[][] = [];

    if (reportType === 'expense') {
      headers = ['SL', 'Date', 'Category', 'Description', 'Paid By', 'Amount'];
      rows = (filteredData as any[]).map((e, idx) => [idx + 1, e.date, e.category, `"${(e.description || '').replace(/"/g, '""')}"`, e.paidBy, e.amount]);
    } else if (reportType === 'collection') {
      headers = ['SL', 'Receipt No', 'Member Name', 'Month', 'Date', 'Method', 'Amount', 'Fine', 'Total'];
      rows = (filteredData as any[]).map((c, idx) => [idx + 1, c.receiptNo, c.memberName, c.month, c.date, c.paymentType, c.amount, c.lateFine, c.amount + c.lateFine]);
    } else if (reportType === 'member_collection') {
      headers = ['SL', 'Member ID', 'Member Name', 'Phone', 'Monthly Fee', 'Paid Months Count', 'Paid Months', 'Last Receipt', 'Last Date', 'Payment Methods', 'Total Paid'];
      rows = (filteredData as any[]).map((m, idx) => [idx + 1, m.id, `"${m.name}"`, m.phone || '-', m.monthlyFee, m.collectionsCount, `"${m.paidMonths.join(', ')}"`, m.lastReceiptNo, m.lastPaymentDate, `"${m.paymentMethods}"`, m.totalPaidAmount]);
    } else if (reportType === 'due') {
      headers = ['SL', 'Member ID', 'Member Name', 'Phone', 'Monthly Fee', 'Due Months Count', 'Unpaid Months', 'Status', 'Total Due'];
      rows = (filteredData as any[]).map((m, idx) => [idx + 1, m.id, `"${m.name}"`, m.phone || '-', m.monthlyFee, m.unpaidCount, `"${m.unpaidMonths.join(', ')}"`, m.dueStatus, m.totalDueAmount]);
    } else if (reportType === 'investment') {
      headers = ['SL', 'Provider', 'Category', 'Principal', 'Interest Rate', 'Maturity', 'Status'];
      rows = (filteredData as any[]).map((i, idx) => [idx + 1, i.provider, i.type, i.principalAmount, i.interestRate, i.maturityDate, i.status]);
    } else if (reportType === 'loan') {
      headers = ['SL', 'Loan No', 'Member', 'Type', 'Principal', 'Interest Rate', 'Total Payable', 'Total Repaid', 'Status'];
      rows = (filteredData as any[]).map((l, idx) => [idx + 1, l.loanNo, l.memberName, l.loanType, l.principalAmount, l.interestRate, l.totalPayable, l.totalRepaid, l.status]);
    } else if (reportType === 'user_collection') {
      headers = ['SL', 'Collector', 'Count', 'Base Amount', 'Late Fine', 'Cash', 'Bank', 'MFS', 'Last Date', 'Total'];
      rows = (filteredData as any[]).map((u, idx) => [idx + 1, `"${u.collector}"`, u.count, u.baseAmount, u.lateFine, u.cashAmount, u.bankAmount, u.mfsAmount, u.lastDate, u.totalAmount]);
    } else if (reportType === 'daily_collection') {
      headers = ['SL', 'Date', 'Count', 'Base Amount', 'Late Fine', 'Cash', 'Bank', 'MFS', 'Collectors', 'Total'];
      rows = (filteredData as any[]).map((d, idx) => [idx + 1, d.date, d.count, d.baseAmount, d.lateFine, d.cashAmount, d.bankAmount, d.mfsAmount, `"${d.collectorsText}"`, d.totalAmount]);
    } else if (reportType === 'received_transaction') {
      headers = ['SL', 'Date', 'Reference ID', 'Account', 'Method', 'Category', 'Received From', 'Received By', 'Description', 'Amount'];
      rows = (filteredData as any[]).map((t, idx) => [idx + 1, t.date, t.referenceId || t.id, t.account, t.paymentMethod || t.account, t.category, `"${(t.receivedFrom || '-').replace(/"/g, '""')}"`, `"${(t.receivedBy || '-').replace(/"/g, '""')}"`, `"${(t.description || '').replace(/"/g, '""')}"`, t.amount]);
    } else {
      headers = ['SL', 'Tx ID', 'Date', 'Account', 'Category', 'Description', 'Amount', 'Balance'];
      rows = (filteredData as any[]).map((t, idx) => [idx + 1, t.id, t.date, t.account, t.category, `"${(t.description || '').replace(/"/g, '""')}"`, t.amount, t.balanceAfter]);
    }

    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <Suspense fallback={null}>
        <ReportTypeSync onType={handleSyncedType} />
      </Suspense>
      <div className="space-y-6">

        {/* ── HEADER BANNER ── */}
        <div className="glass-panel p-5 rounded-2xl border border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="p-2 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
                <FileSpreadsheet className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-lg font-black text-[var(--foreground)] tracking-tight">Reports & Analytics</h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Filter by category, collector, date range, and export official Excel (.xlsx), PDF, or CSV statements.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Period Buttons */}
          <div className="flex items-center flex-wrap gap-1 bg-[var(--background)] p-1 rounded-xl border border-[var(--border)] self-start md:self-auto no-print">
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'this_month', label: 'This Month' },
              { id: 'last_month', label: 'Last Month' },
              { id: 'this_year', label: 'This Year' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePeriodChange(p.id)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  quickPeriod === p.id 
                    ? 'bg-indigo-600 text-white shadow-sm' 
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── MODULE SELECTOR TABS ── */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-2 scrollbar-none no-print">
          {[
            { id: 'user_collection', label: 'User Collection Report', icon: Users, color: 'text-sky-400' },
            { id: 'daily_collection', label: 'Daily Collection Report', icon: CalendarDays, color: 'text-emerald-400' },
            { id: 'received_transaction', label: 'Received Transaction Report', icon: ArrowDownLeft, color: 'text-teal-400' },
            { id: 'collection', label: 'Collection Transactions', icon: CreditCard, color: 'text-emerald-400' },
            { id: 'member_collection', label: 'Member Collection', icon: Users, color: 'text-teal-400' },
            { id: 'due', label: 'Member Dues', icon: AlertTriangle, color: 'text-orange-400' },
            { id: 'expense', label: 'Expenses', icon: DollarSign, color: 'text-rose-400' },
            { id: 'investment', label: 'Investments', icon: TrendingUp, color: 'text-indigo-400' },
            { id: 'loan', label: 'Loans', icon: Layers, color: 'text-amber-400' },
            { id: 'ledger', label: 'Ledger', icon: FileText, color: 'text-cyan-400' },
            { id: 'summary', label: 'Summary', icon: PieChart, color: 'text-purple-400' },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = reportType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleReportTypeChange(tab.id as ReportType)}
                className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer border ${
                  isActive
                    ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30'
                    : 'glass-panel text-[var(--muted-foreground)] hover:text-[var(--foreground)] border-[var(--border)] hover:bg-[var(--accent)]'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : tab.color}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── FILTER CONTROLS BAR ── */}
        <div className="glass-panel p-4 rounded-2xl border border-[var(--border)] no-print">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 items-end text-xs">
            
            {/* Category Selector (Dynamic) */}
            {availableCategories.length > 0 && (
              <div>
                <label className="block text-[var(--muted-foreground)] font-bold mb-1.5 flex items-center space-x-1">
                  <Filter className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Category (ক্যাটাগরি)</span>
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2.5 text-[var(--foreground)] font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">🌟 All Categories (সকল ক্যাটাগরি)</option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Collection Payment Method Filter */}
            {(reportType === 'collection' || reportType === 'user_collection' || reportType === 'daily_collection') && (
              <div>
                <label className="block text-[var(--muted-foreground)] font-bold mb-1.5 flex items-center space-x-1">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Payment Method</span>
                </label>
                <select
                  value={selectedPaymentType}
                  onChange={(e) => setSelectedPaymentType(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2.5 text-[var(--foreground)] font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">All Methods</option>
                  <option value="cash">Cash</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
            )}

            {/* Status Filter for User & Daily Collection */}
            {(reportType === 'user_collection' || reportType === 'daily_collection') && (
              <div>
                <label className="block text-[var(--muted-foreground)] font-bold mb-1.5 flex items-center space-x-1">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span>Collection Status</span>
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2.5 text-[var(--foreground)] font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">Paid & Pending</option>
                  <option value="paid_only">Paid Only</option>
                  <option value="pending_only">Pending Only</option>
                </select>
              </div>
            )}

            {/* Status Filter for Member Collection */}
            {reportType === 'member_collection' && (
              <div>
                <label className="block text-[var(--muted-foreground)] font-bold mb-1.5 flex items-center space-x-1">
                  <Clock className="w-3.5 h-3.5 text-teal-400" />
                  <span>Member Status Filter</span>
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2.5 text-[var(--foreground)] font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">🌟 All Members (সকল সদস্য)</option>
                  <option value="paid_only">✅ Paid Members Only (যাদের চাঁদা আদায় হয়েছে)</option>
                  <option value="no_payment">⏳ No Payment Records (যাদের কোনো আদায় নেই)</option>
                </select>
              </div>
            )}

            {/* Status Filter for Member Dues */}
            {reportType === 'due' && (
              <div>
                <label className="block text-[var(--muted-foreground)] font-bold mb-1.5 flex items-center space-x-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
                  <span>Due Status Filter</span>
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2.5 text-[var(--foreground)] font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">🌟 All Members (সকল সদস্য)</option>
                  <option value="due_only">⚠️ With Pending Dues (বকেয়া রয়েছে)</option>
                  <option value="overdue_only">🚨 Overdue Only (মেয়াদোত্তীর্ণ বকেয়া)</option>
                  <option value="cleared_only">✅ Cleared / No Dues (কোনো বকেয়া নেই)</option>
                </select>
              </div>
            )}

            {/* Status Filter for Investment & Loans */}
            {(reportType === 'investment' || reportType === 'loan') && (
              <div>
                <label className="block text-[var(--muted-foreground)] font-bold mb-1.5 flex items-center space-x-1">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Status Filter</span>
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2.5 text-[var(--foreground)] font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  {reportType === 'investment' ? (
                    <>
                      <option value="running">Running / Active</option>
                      <option value="matured">Matured</option>
                      <option value="closed">Closed</option>
                    </>
                  ) : (
                    <>
                      <option value="active">Active / Running</option>
                      <option value="pending">Pending Approval</option>
                      <option value="repaid">Fully Repaid</option>
                      <option value="defaulted">Defaulted</option>
                    </>
                  )}
                </select>
              </div>
            )}

            {/* Ledger / Received Transaction Account Filter */}
            {(reportType === 'ledger' || reportType === 'received_transaction') && (
              <div>
                <label className="block text-[var(--muted-foreground)] font-bold mb-1.5 flex items-center space-x-1">
                  <Layers className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Account Filter</span>
                </label>
                <select
                  value={selectedAccount}
                  onChange={(e) => setSelectedAccount(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2.5 text-[var(--foreground)] font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">All Accounts</option>
                  <option value="cash">Cash Account</option>
                  <option value="bank">Bank Account</option>
                  <option value="investment">Investment Account</option>
                </select>
              </div>
            )}

            {/* Date From */}
            <div>
              <label className="block text-[var(--muted-foreground)] font-bold mb-1.5">Date From</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setQuickPeriod('custom');
                }}
                className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2 text-[var(--foreground)] focus:outline-none"
              />
            </div>

            {/* Date To */}
            <div>
              <label className="block text-[var(--muted-foreground)] font-bold mb-1.5">Date To</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setQuickPeriod('custom');
                }}
                className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2 text-[var(--foreground)] focus:outline-none"
              />
            </div>

            {/* Search Query */}
            <div className="sm:col-span-2 md:col-span-1">
              <label className="block text-[var(--muted-foreground)] font-bold mb-1.5 flex items-center space-x-1">
                <Search className="w-3.5 h-3.5 text-indigo-400" />
                <span>Search Keyword</span>
              </label>
              <input
                type="text"
                placeholder="Search description, name, ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl p-2 text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

          </div>
        </div>

        {/* ── METRICS SUMMARY STATS ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="glass-panel p-4 rounded-2xl border border-[var(--border)]">
            <span className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">Filtered Records</span>
            <p className="text-xl font-black text-[var(--foreground)] mt-1">{filteredData.length}</p>
          </div>

          <div className="glass-panel p-4 rounded-2xl border border-[var(--border)]">
            <span className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">
              {reportType === 'expense' ? 'Total Expenses' :
               reportType === 'collection' ? 'Total Collections' :
               reportType === 'member_collection' ? 'Total Member Collections' :
               reportType === 'user_collection' ? 'Total User Collections' :
               reportType === 'daily_collection' ? 'Total Daily Collections' :
               reportType === 'received_transaction' ? 'Total Received' :
               reportType === 'due' ? 'Total Outstanding Dues' :
               reportType === 'investment' ? 'Total Capital' :
               reportType === 'loan' ? 'Total Loan Capital' : 'Total Amount'}
            </span>
            <p className="text-xl font-black text-indigo-400 mt-1">{formatCurrency(totalSummaryAmount)}</p>
          </div>

          <div className="glass-panel p-4 rounded-2xl border border-[var(--border)]">
            <span className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">Active Category</span>
            <p className="text-sm font-black text-emerald-400 mt-1 truncate">
              {selectedCategory === 'all' ? 'All Categories' : selectedCategory}
            </p>
          </div>

          <div className="glass-panel p-4 rounded-2xl border border-[var(--border)]">
            <span className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">Average / Record</span>
            <p className="text-xl font-black text-amber-400 mt-1">
              {filteredData.length > 0 ? formatCurrency(Math.round(totalSummaryAmount / filteredData.length)) : '0 TK'}
            </p>
          </div>
        </div>

        {/* Reminder Toast Feedback */}
        {reminderToast && (
          <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs font-bold flex items-center justify-between animate-in fade-in">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{reminderToast}</span>
            </div>
            <button 
              type="button" 
              onClick={() => setReminderToast(null)}
              className="text-emerald-400 hover:text-white px-1 cursor-pointer font-bold"
            >
              ×
            </button>
          </div>
        )}

        {/* ── PREVIEW PANEL & EXPORTS ── */}
        <div className="glass-panel p-5 rounded-2xl border border-[var(--border)] space-y-5">
          
          {/* Header Bar with Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] pb-4 no-print">
            <div>
              <span className="text-[9px] font-black uppercase text-indigo-400 tracking-wider">Interactive Report</span>
              <h3 className="text-base font-black text-[var(--foreground)] capitalize flex items-center space-x-2">
                <span>{reportType} Statement</span>
                {selectedCategory !== 'all' && (
                  <span className="text-xs px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold">
                    {selectedCategory}
                  </span>
                )}
              </h3>
            </div>

            {/* EXPORT ACTION BUTTONS */}
            <div className="flex items-center flex-wrap gap-2">
              {/* EXCEL EXPORT BUTTON */}
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exportingExcel || filteredData.length === 0}
                className="flex items-center space-x-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
                title="Export this report directly to Microsoft Excel (.xlsx)"
              >
                {exportingExcel ? (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4" />
                )}
                <span>Excel (.xlsx)</span>
              </button>

              {/* PDF EXPORT BUTTON */}
              <button
                type="button"
                onClick={handleExportPDF}
                disabled={exportingPdf || filteredData.length === 0}
                className="flex items-center space-x-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-rose-600/20 cursor-pointer disabled:opacity-50"
                title="Export this report to PDF Document (.pdf)"
              >
                {exportingPdf ? (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                <span>PDF (.pdf)</span>
              </button>

              {/* CSV EXPORT BUTTON */}
              <button
                type="button"
                onClick={handleExportCSV}
                disabled={filteredData.length === 0}
                className="flex items-center space-x-1 px-3 py-2 bg-[var(--secondary)] hover:bg-[var(--accent)] border border-[var(--border)] text-[var(--foreground)] text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                title="Export as raw CSV file"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>

              {/* PRINT BUTTON */}
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center space-x-1 px-3 py-2 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                title="Print Report"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {/* ── REPORT CONTENT (CAPTURED BY PDF EXPORT) ── */}
          <div id="reports-preview-area" className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-6">
            
            {/* Printable Report Header */}
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-black text-lg shadow-md">
                  FDC
                </div>
                <div>
                  <h3 className="text-base font-black text-[var(--foreground)]">Friends Development Committee (FDC)</h3>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Official Report: <span className="font-bold text-indigo-400 capitalize">{reportType} Statement</span>
                    {selectedCategory !== 'all' && ` • Category: ${selectedCategory}`}
                  </p>
                </div>
              </div>

              <div className="text-right text-[11px] text-[var(--muted-foreground)]">
                <p>Generated: <span className="font-bold text-[var(--foreground)]">{new Date().toLocaleDateString('en-BD')}</span></p>
                <p>Total Records: <strong className="text-[var(--foreground)]">{filteredData.length}</strong></p>
                <p>Total Value: <strong className="text-emerald-400">{formatCurrency(totalSummaryAmount)}</strong></p>
              </div>
            </div>

            {/* CATEGORY BREAKDOWN TABLE (IF APPLICABLE) */}
            {categoryBreakdown.length > 0 && selectedCategory === 'all' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-[var(--foreground)] uppercase tracking-wider flex items-center space-x-1.5">
                    <PieChart className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Category Summary Breakdown (ক্যাটাগরি বিশ্লেষণ)</span>
                  </h4>
                </div>
                <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[var(--accent)] text-[var(--muted-foreground)] border-b border-[var(--border)] font-bold">
                        <th className="py-2.5 px-3">Category Name</th>
                        <th className="py-2.5 px-3 text-center">Record Count</th>
                        <th className="py-2.5 px-3 text-right">Total Amount</th>
                        <th className="py-2.5 px-3 text-right">Percentage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {categoryBreakdown.map((c) => {
                        const percent = totalSummaryAmount > 0 
                          ? ((c.totalAmount / totalSummaryAmount) * 100).toFixed(1) 
                          : '0';
                        return (
                          <tr key={c.category} className="hover:bg-[var(--accent)]/50 transition-colors">
                            <td className="py-2.5 px-3 font-bold text-[var(--foreground)] flex items-center space-x-2">
                              <span className="w-2 h-2 rounded-full bg-indigo-500" />
                              <span>{c.category}</span>
                            </td>
                            <td className="py-2.5 px-3 text-center text-[var(--muted-foreground)]">{c.count}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-[var(--foreground)]">{formatCurrency(c.totalAmount)}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-indigo-400">{percent}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* DETAILED DATA TABLE */}
            <div className="space-y-2">
              <h4 className="text-xs font-black text-[var(--foreground)] uppercase tracking-wider flex items-center space-x-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                <span>Detailed Transaction Records ({filteredData.length} records)</span>
              </h4>

              {filteredData.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-xl">
                  নির্বাচিত ক্যাটাগরি বা তারিখ অনুযায়ী কোনো রেকর্ড পাওয়া যায়নি।
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[var(--accent)] text-[var(--muted-foreground)] border-b border-[var(--border)] font-bold">
                        <th className="py-2.5 px-3 text-center w-12">SL</th>
                        
                        {/* Table Columns based on reportType */}
                        {reportType === 'expense' && (
                          <>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Category</th>
                            <th className="py-2.5 px-3">Description</th>
                            <th className="py-2.5 px-3">Paid By</th>
                            <th className="py-2.5 px-3 text-right">Amount (TK)</th>
                          </>
                        )}

                        {reportType === 'collection' && (
                          <>
                            <th className="py-2.5 px-3">Receipt No</th>
                            <th className="py-2.5 px-3">Member Name</th>
                            <th className="py-2.5 px-3">Month</th>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Method</th>
                            <th className="py-2.5 px-3 text-right">Fine</th>
                            <th className="py-2.5 px-3 text-right">Total (TK)</th>
                          </>
                        )}

                        {reportType === 'member_collection' && (
                          <>
                            <th className="py-2.5 px-3">Member ID</th>
                            <th className="py-2.5 px-3">Member Name</th>
                            <th className="py-2.5 px-3">Phone</th>
                            <th className="py-2.5 px-3 text-right">Monthly Fee</th>
                            <th className="py-2.5 px-3 text-center">Paid Months</th>
                            <th className="py-2.5 px-3">Paid Months Breakdown</th>
                            <th className="py-2.5 px-3">Latest Receipt & Date</th>
                            <th className="py-2.5 px-3">Payment Method</th>
                            <th className="py-2.5 px-3 text-right">Total Paid (TK)</th>
                          </>
                        )}

                        {reportType === 'due' && (
                          <>
                            <th className="py-2.5 px-3">Member ID</th>
                            <th className="py-2.5 px-3">Member Name</th>
                            <th className="py-2.5 px-3">Phone</th>
                            <th className="py-2.5 px-3 text-right">Monthly Fee</th>
                            <th className="py-2.5 px-3 text-center">Due Months</th>
                            <th className="py-2.5 px-3">Unpaid Months</th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                            <th className="py-2.5 px-3 text-right">Total Due (TK)</th>
                            <th className="py-2.5 px-3 text-center no-print">Action</th>
                          </>
                        )}

                        {reportType === 'investment' && (
                          <>
                            <th className="py-2.5 px-3">Provider</th>
                            <th className="py-2.5 px-3">Category</th>
                            <th className="py-2.5 px-3 text-right">Principal</th>
                            <th className="py-2.5 px-3 text-center">Rate</th>
                            <th className="py-2.5 px-3">Maturity Date</th>
                            <th className="py-2.5 px-3 text-right">Returns</th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                          </>
                        )}

                        {reportType === 'loan' && (
                          <>
                            <th className="py-2.5 px-3">Loan No</th>
                            <th className="py-2.5 px-3">Borrower</th>
                            <th className="py-2.5 px-3">Type</th>
                            <th className="py-2.5 px-3 text-right">Principal</th>
                            <th className="py-2.5 px-3 text-right">Total Payable</th>
                            <th className="py-2.5 px-3 text-right">Repaid</th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                          </>
                        )}

                        {reportType === 'ledger' && (
                          <>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Account</th>
                            <th className="py-2.5 px-3">Category</th>
                            <th className="py-2.5 px-3">Description</th>
                            <th className="py-2.5 px-3 text-right">Debit</th>
                            <th className="py-2.5 px-3 text-right">Credit</th>
                          </>
                        )}

                        {reportType === 'user_collection' && (
                          <>
                            <th className="py-2.5 px-3">Collector / User</th>
                            <th className="py-2.5 px-3 text-center">Count</th>
                            <th className="py-2.5 px-3 text-right">Cash</th>
                            <th className="py-2.5 px-3 text-right">Bank</th>
                            <th className="py-2.5 px-3 text-right">MFS</th>
                            <th className="py-2.5 px-3 text-right">Late Fine</th>
                            <th className="py-2.5 px-3">Last Date</th>
                            <th className="py-2.5 px-3 text-right">Total (TK)</th>
                          </>
                        )}

                        {reportType === 'daily_collection' && (
                          <>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3 text-center">Count</th>
                            <th className="py-2.5 px-3 text-right">Cash</th>
                            <th className="py-2.5 px-3 text-right">Bank</th>
                            <th className="py-2.5 px-3 text-right">MFS</th>
                            <th className="py-2.5 px-3 text-right">Late Fine</th>
                            <th className="py-2.5 px-3">Collectors</th>
                            <th className="py-2.5 px-3 text-right">Total (TK)</th>
                          </>
                        )}

                        {reportType === 'received_transaction' && (
                          <>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Reference</th>
                            <th className="py-2.5 px-3">Account</th>
                            <th className="py-2.5 px-3">Category</th>
                            <th className="py-2.5 px-3">Received From</th>
                            <th className="py-2.5 px-3">Description</th>
                            <th className="py-2.5 px-3 text-right">Amount (TK)</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {(filteredData as any[]).map((row, idx) => (
                        <tr key={row.id || idx} className="hover:bg-[var(--accent)]/40 transition-colors">
                          <td className="py-2.5 px-3 text-center font-mono text-[11px] text-[var(--muted-foreground)] font-bold">
                            {idx + 1}
                          </td>

                          {/* EXPENSE ROW */}
                          {reportType === 'expense' && (
                            <>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)]">{row.date}</td>
                              <td className="py-2.5 px-3 font-bold text-[var(--foreground)]">
                                <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-300 border border-rose-500/20 text-[11px]">
                                  {row.category}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-[var(--foreground)]">{row.description}</td>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)] capitalize">{row.paidBy}</td>
                              <td className="py-2.5 px-3 text-right font-black text-rose-400">
                                {formatCurrency(row.amount)}
                              </td>
                            </>
                          )}

                          {/* COLLECTION ROW */}
                          {reportType === 'collection' && (
                            <>
                              <td className="py-2.5 px-3 font-mono text-zinc-400">{row.receiptNo}</td>
                              <td className="py-2.5 px-3 font-bold text-[var(--foreground)]">{row.memberName}</td>
                              <td className="py-2.5 px-3 text-indigo-400 font-semibold">{row.month}</td>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)]">{row.date}</td>
                              <td className="py-2.5 px-3 text-xs uppercase font-bold text-zinc-300">{row.paymentType || 'Cash'}</td>
                              <td className="py-2.5 px-3 text-right text-rose-400">
                                {row.lateFine > 0 ? `${row.lateFine} TK` : '-'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-black text-emerald-400">
                                {formatCurrency((row.amount || 0) + (row.lateFine || 0))}
                              </td>
                            </>
                          )}

                          {/* MEMBER COLLECTION ROW */}
                          {reportType === 'member_collection' && (
                            <>
                              <td className="py-2.5 px-3 font-mono text-zinc-400 font-bold">{row.id}</td>
                              <td className="py-2.5 px-3 font-bold text-[var(--foreground)]">{row.name}</td>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)] font-mono">{row.phone || '-'}</td>
                              <td className="py-2.5 px-3 text-right font-medium text-zinc-300">
                                {formatCurrency(row.monthlyFee)}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                  row.collectionsCount > 0 
                                    ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30' 
                                    : 'bg-zinc-800 text-zinc-400'
                                }`}>
                                  {row.collectionsCount} মাস
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-zinc-300 max-w-xs">
                                {row.paidMonths.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {row.paidMonths.map((pm: string) => (
                                      <span key={pm} className="px-1.5 py-0.2 rounded bg-indigo-500/10 text-indigo-300 text-[10px] font-mono border border-indigo-500/20">
                                        {pm}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-zinc-500 italic text-[11px]">কোনো আদায় নেই</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-xs">
                                {row.lastReceiptNo !== '-' ? (
                                  <div>
                                    <span className="font-mono text-indigo-400 font-bold">{row.lastReceiptNo}</span>
                                    <span className="block text-[10px] text-zinc-500">{row.lastPaymentDate}</span>
                                  </div>
                                ) : (
                                  <span className="text-zinc-500">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-[11px] text-zinc-400 font-semibold">{row.paymentMethods}</td>
                              <td className="py-2.5 px-3 text-right font-black text-emerald-400">
                                {formatCurrency(row.totalPaidAmount)}
                              </td>
                            </>
                          )}

                          {/* MEMBER DUE ROW */}
                          {reportType === 'due' && (
                            <>
                              <td className="py-2.5 px-3 font-mono text-zinc-400 font-bold">{row.id}</td>
                              <td className="py-2.5 px-3 font-bold text-[var(--foreground)]">{row.name}</td>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)] font-mono">{row.phone || '-'}</td>
                              <td className="py-2.5 px-3 text-right font-medium text-zinc-300">
                                {formatCurrency(row.monthlyFee)}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                  row.unpaidCount === 0 
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' 
                                    : row.hasOverdue
                                    ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                }`}>
                                  {row.unpaidCount} মাস
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-zinc-300 max-w-xs">
                                {row.unpaidMonths.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {row.unpaidMonths.map((um: string) => (
                                      <span key={um} className="px-1.5 py-0.2 rounded bg-rose-500/10 text-rose-300 text-[10px] font-mono border border-rose-500/20">
                                        {um}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-emerald-400 font-semibold text-[11px]">সব পরিশোধিত</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                                  row.dueStatus === 'cleared'
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                    : row.dueStatus === 'overdue'
                                    ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                    : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                }`}>
                                  {row.dueStatus}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-black text-amber-400">
                                {formatCurrency(row.totalDueAmount)}
                              </td>
                              <td className="py-2.5 px-3 text-center no-print">
                                {row.unpaidCount > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => handleSendDueReminder(row)}
                                    disabled={remindingMemberId === row.id}
                                    className="px-2.5 py-1 rounded-lg bg-orange-600/20 hover:bg-orange-600/30 text-orange-300 border border-orange-500/30 text-[10px] font-bold transition-all inline-flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                                    title="সদস্যকে বকেয়া পরিশোধের তাগিদ নোটিফিকেশন পাঠান"
                                  >
                                    {remindingMemberId === row.id ? (
                                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                    ) : (
                                      <Send className="w-2.5 h-2.5" />
                                    )}
                                    <span>তাগিদ দিন</span>
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-emerald-400 font-bold flex items-center justify-center space-x-1">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>ক্লিয়ার</span>
                                  </span>
                                )}
                              </td>
                            </>
                          )}

                          {/* INVESTMENT ROW */}
                          {reportType === 'investment' && (
                            <>
                              <td className="py-2.5 px-3 font-bold text-[var(--foreground)]">{row.provider}</td>
                              <td className="py-2.5 px-3">
                                <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-bold text-[10px]">
                                  {row.type}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[var(--foreground)]">
                                {formatCurrency(row.principalAmount)}
                              </td>
                              <td className="py-2.5 px-3 text-center text-[var(--muted-foreground)]">{row.interestRate}%</td>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)]">{row.maturityDate}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-400">
                                {formatCurrency(row.interestReceived)}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded bg-[var(--accent)] text-indigo-400">
                                  {row.status}
                                </span>
                              </td>
                            </>
                          )}

                          {/* LOAN ROW */}
                          {reportType === 'loan' && (
                            <>
                              <td className="py-2.5 px-3 font-mono text-zinc-400">{row.loanNo}</td>
                              <td className="py-2.5 px-3 font-bold text-[var(--foreground)]">{row.memberName}</td>
                              <td className="py-2.5 px-3">
                                <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 font-bold text-[10px] uppercase">
                                  {row.loanType}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[var(--foreground)]">
                                {formatCurrency(row.principalAmount)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-indigo-400">
                                {formatCurrency(row.totalPayable)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-400">
                                {formatCurrency(row.totalRepaid)}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded bg-[var(--accent)] text-zinc-300">
                                  {row.status}
                                </span>
                              </td>
                            </>
                          )}

                          {/* LEDGER ROW */}
                          {reportType === 'ledger' && (
                            <>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)]">{row.date}</td>
                              <td className="py-2.5 px-3 font-bold capitalize text-[var(--foreground)]">{row.account}</td>
                              <td className="py-2.5 px-3 text-indigo-400 font-semibold">{row.category}</td>
                              <td className="py-2.5 px-3 text-[var(--foreground)] max-w-xs truncate">{row.description}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-rose-400">
                                {row.type === 'debit' ? formatCurrency(row.amount) : '-'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-400">
                                {row.type === 'credit' ? formatCurrency(row.amount) : '-'}
                              </td>
                            </>
                          )}

                          {/* USER COLLECTION ROW */}
                          {reportType === 'user_collection' && (
                            <>
                              <td className="py-2.5 px-3 font-bold text-[var(--foreground)]">{row.collector}</td>
                              <td className="py-2.5 px-3 text-center font-bold text-sky-400">{row.count}</td>
                              <td className="py-2.5 px-3 text-right text-amber-400 font-semibold">{formatCurrency(row.cashAmount)}</td>
                              <td className="py-2.5 px-3 text-right text-sky-400 font-semibold">{formatCurrency(row.bankAmount)}</td>
                              <td className="py-2.5 px-3 text-right text-purple-400 font-semibold">{formatCurrency(row.mfsAmount)}</td>
                              <td className="py-2.5 px-3 text-right text-rose-400">{row.lateFine > 0 ? formatCurrency(row.lateFine) : '-'}</td>
                              <td className="py-2.5 px-3 font-mono text-[var(--muted-foreground)]">{row.lastDate}</td>
                              <td className="py-2.5 px-3 text-right font-black text-emerald-400">{formatCurrency(row.totalAmount)}</td>
                            </>
                          )}

                          {/* DAILY COLLECTION ROW */}
                          {reportType === 'daily_collection' && (
                            <>
                              <td className="py-2.5 px-3 font-mono font-bold text-[var(--foreground)]">{row.date}</td>
                              <td className="py-2.5 px-3 text-center font-bold text-sky-400">{row.count}</td>
                              <td className="py-2.5 px-3 text-right text-amber-400 font-semibold">{formatCurrency(row.cashAmount)}</td>
                              <td className="py-2.5 px-3 text-right text-sky-400 font-semibold">{formatCurrency(row.bankAmount)}</td>
                              <td className="py-2.5 px-3 text-right text-purple-400 font-semibold">{formatCurrency(row.mfsAmount)}</td>
                              <td className="py-2.5 px-3 text-right text-rose-400">{row.lateFine > 0 ? formatCurrency(row.lateFine) : '-'}</td>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)] max-w-xs truncate" title={row.collectorsText}>{row.collectorsText}</td>
                              <td className="py-2.5 px-3 text-right font-black text-emerald-400">{formatCurrency(row.totalAmount)}</td>
                            </>
                          )}

                          {/* RECEIVED TRANSACTION ROW */}
                          {reportType === 'received_transaction' && (
                            <>
                              <td className="py-2.5 px-3 font-mono text-[var(--muted-foreground)]">{row.date}</td>
                              <td className="py-2.5 px-3 font-mono text-indigo-400 font-semibold">{row.referenceId || row.id}</td>
                              <td className="py-2.5 px-3 uppercase font-bold text-[var(--foreground)]">{row.account}</td>
                              <td className="py-2.5 px-3 text-teal-400 font-semibold">{row.category}</td>
                              <td className="py-2.5 px-3 text-[var(--foreground)]">{row.receivedFrom || '-'}</td>
                              <td className="py-2.5 px-3 text-[var(--muted-foreground)] max-w-xs truncate" title={row.description}>{row.description}</td>
                              <td className="py-2.5 px-3 text-right font-black text-emerald-400">{formatCurrency(row.amount)}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>

                    {/* Table Footer Totals */}
                    <tfoot>
                      <tr className="bg-[var(--accent)] border-t-2 border-[var(--border)] font-black text-xs">
                        <td colSpan={
                          reportType === 'collection' ? 6 :
                          reportType === 'member_collection' ? 8 :
                          reportType === 'user_collection' ? 8 :
                          reportType === 'daily_collection' ? 8 :
                          reportType === 'received_transaction' ? 7 :
                          reportType === 'due' ? 7 :
                          reportType === 'expense' ? 4 : 3
                        } className="py-3 px-3 text-right uppercase tracking-wider text-[var(--foreground)]">
                          Total Amount:
                        </td>
                        <td className="py-3 px-3 text-right text-emerald-400 font-black text-sm">
                          {formatCurrency(totalSummaryAmount)}
                        </td>
                        {reportType === 'due' && <td className="no-print" />}
                        {reportType === 'investment' && <td colSpan={3} />}
                        {reportType === 'loan' && <td colSpan={3} />}
                        {reportType === 'ledger' && <td />}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {/* Official Signatures Line for Print & PDF */}
            <div className="pt-12 grid grid-cols-3 gap-6 text-center text-xs text-[var(--muted-foreground)] border-t border-[var(--border)] mt-8">
              <div>
                <div className="border-t border-dashed border-[var(--muted-foreground)]/50 pt-2 w-36 mx-auto" />
                <p className="font-bold text-[var(--foreground)]">Prepared By</p>
                <p className="text-[10px]">Accountant / Officer</p>
              </div>

              <div>
                <div className="border-t border-dashed border-[var(--muted-foreground)]/50 pt-2 w-36 mx-auto" />
                <p className="font-bold text-[var(--foreground)]">Audited / Checked By</p>
                <p className="text-[10px]">Internal Audit Committee</p>
              </div>

              <div>
                <div className="border-t border-dashed border-[var(--muted-foreground)]/50 pt-2 w-36 mx-auto" />
                <p className="font-bold text-[var(--foreground)]">Authorized Signature</p>
                <p className="text-[10px]">President / General Secretary</p>
              </div>
            </div>

          </div>

        </div>

      </div>
    </DashboardLayout>
  );
}
