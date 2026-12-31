'use client';

import React, { useState, useEffect, useMemo } from 'react';
import DashboardLayout from '../../components/dashboard-layout';
import { useStore } from '../../contexts/store-context';
import { useAuth } from '../../contexts/auth-context';
import { Collection } from '../../types';
import { 
  Users, 
  TrendingUp, 
  CreditCard, 
  DollarSign, 
  Percent, 
  PiggyBank, 
  Wallet,
  AlertTriangle,
  ArrowUpRight,
  Plus,
  PlusCircle,
  CalendarClock,
  CheckCircle2,
  Receipt,
  UserCheck,
  ChevronRight,
  Printer,
  X,
  FileText,
  Building2,
  Calendar,
  CheckCircle,
  Clock,
  Bell,
  Send,
  Check,
  ExternalLink
} from 'lucide-react';
import Link from 'next/link';
import PaymentSubmitModal from '../../components/payment-submit-modal';
import PrintableReceipt from '../../components/receipt';

// Dynamic Recharts import to avoid SSR issues
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  PieChart, 
  Pie, 
  Cell, 
  Legend 
} from 'recharts';

export default function Dashboard() {
  const { stats, transactions, investments, notifications, members, collections, dueDemands, loans, markNotificationRead, markAllNotificationsRead, resendNotification, smsEnabled } = useStore();
  const { user, hasPermission } = useAuth();
  const [mounted, setMounted] = useState(false);

  // Tab state for member notification / message history
  const [memberNotifTab, setMemberNotifTab] = useState<'all' | 'payment' | 'due' | 'notice'>('all');
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [resendToast, setResendToast] = useState<string | null>(null);

  const handleResendNotification = async (id: string) => {
    if (!smsEnabled) {
      setResendToast('SMS & Notification System is currently OFF. Turn it ON from Message History to resend.');
      setTimeout(() => setResendToast(null), 4000);
      return;
    }
    setResendingId(id);
    try {
      const ok = await resendNotification(id);
      setResendToast(ok ? 'Message resent successfully!' : 'SMS & Notification System is currently OFF.');
      setTimeout(() => setResendToast(null), 3500);
    } catch (e) {
      alert('Failed to resend message.');
    } finally {
      setResendingId(null);
    }
  };

  // Modal state for viewing money receipt
  const [viewReceipt, setViewReceipt] = useState<Collection | null>(null);

  // Modal state for member self-payment submission
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payModalMonth, setPayModalMonth] = useState('');
  const [payModalAmount, setPayModalAmount] = useState(1000);
  const [payModalFine, setPayModalFine] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  const role = user?.role || 'member';

  // Format Currency in BDT
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-BD', { style: 'currency', currency: 'BDT', maximumFractionDigits: 0 }).format(value);
  };

  // Find linked member record for regular member role
  const myMember = useMemo(() => {
    if (!user) return null;
    // System roles do NOT have member profiles — only 'member' role users do
    if (['super_admin', 'president', 'treasurer', 'collector', 'auditor'].includes(user.role)) return null;
    // 1. Exact memberId link (stored at login)
    if (user.memberId) {
      const found = members.find(m => m.id === user.memberId);
      if (found) return found;
    }
    // 2. Direct id match
    const byId = members.find(m => m.id === user.id || m.id === user.id.replace('u-', 'm-'));
    if (byId) return byId;
    // 3. Name match (Highest priority for identity over shared phone numbers)
    if (user.name) {
      const byName = members.find(m => m.name?.trim().toLowerCase() === user.name?.trim().toLowerCase());
      if (byName) return byName;
    }
    // 4. Email match
    if (user.email) {
      const byEmail = members.find(m => m.email?.toLowerCase() === user.email?.toLowerCase());
      if (byEmail) return byEmail;
    }
    // 5. Phone match (Only if real non-dummy phone number)
    if (user.phone) {
      const cleaned = user.phone.replace(/[^0-9]/g, '');
      const isReal = cleaned.length >= 8 && !/^0+$/.test(cleaned) && !/^0170{5,}/.test(cleaned) && !/^880170{5,}/.test(cleaned);
      if (isReal) {
        const byPhone = members.find(m => m.phone === user.phone);
        if (byPhone) return byPhone;
      }
    }
    // No real member record found — return null (system roles already guarded above)
    return null;
  }, [members, user]);

  // Member-specific collections (All, Paid, Pending)
  const myAllCollections = useMemo(() => {
    if (!myMember) return [];
    return collections
      .filter(c => 
        (c.memberId === myMember.id || 
         (user?.memberId && c.memberId === user.memberId) ||
         (user?.id && (c.memberId === user.id || c.memberId === user.id.replace('u-', 'm-'))) ||
         (myMember.name && c.memberName?.toLowerCase() === myMember.name.toLowerCase()) ||
         (user?.name && c.memberName?.toLowerCase() === user.name.toLowerCase()))
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [collections, myMember, user]);

  const myPaidCollections = useMemo(() => {
    return myAllCollections.filter(c => c.status === 'paid');
  }, [myAllCollections]);

  const myPendingCollections = useMemo(() => {
    return myAllCollections.filter(c => c.status === 'pending');
  }, [myAllCollections]);

  const myTotalPaid = useMemo(() => {
    return myPaidCollections.reduce(
      (sum, c) => sum + (c.amount || 0) + (c.lateFine || 0), 0
    );
  }, [myPaidCollections]);

  // Member-specific monthly due breakdown for all generated active demands
  const myDuesBreakdown = useMemo(() => {
    if (!myMember) return [];
    const today = new Date().toISOString().slice(0, 10);

    return dueDemands.map(demand => {
      const paidRecord = collections.find(
        c => (c.memberId === myMember.id || 
              (user?.memberId && c.memberId === user.memberId) ||
              (user?.id && (c.memberId === user.id || c.memberId === user.id.replace('u-', 'm-'))) ||
              (myMember.name && c.memberName?.toLowerCase() === myMember.name.toLowerCase()) ||
              (user?.name && c.memberName?.toLowerCase() === user.name.toLowerCase())) && 
             c.month === demand.month && 
             c.status === 'paid'
      );
      const pendingRecord = collections.find(
        c => (c.memberId === myMember.id || 
              (user?.memberId && c.memberId === user.memberId) ||
              (user?.id && (c.memberId === user.id || c.memberId === user.id.replace('u-', 'm-'))) ||
              (myMember.name && c.memberName?.toLowerCase() === myMember.name.toLowerCase()) ||
              (user?.name && c.memberName?.toLowerCase() === user.name.toLowerCase())) && 
             c.month === demand.month && 
             c.status === 'pending'
      );
      const isPaid = !!paidRecord;
      const isPending = !isPaid && !!pendingRecord;
      const baseFee = demand.amountType === 'fixed' 
        ? (demand.fixedAmount || 0) 
        : (myMember.monthlyFee || 500);
      const isOverdue = !isPaid && !isPending && today > demand.dueDate;
      const fine = isOverdue ? (demand.lateFine || 50) : 0;
      const totalAmount = isPaid 
        ? (paidRecord.amount + (paidRecord.lateFine || 0)) 
        : isPending 
          ? (pendingRecord.amount + (pendingRecord.lateFine || 0))
          : (baseFee + fine);

      return {
        demand,
        paidRecord,
        pendingRecord,
        isPaid,
        isPending,
        isOverdue,
        baseFee,
        fine,
        totalAmount
      };
    }).sort((a, b) => b.demand.month.localeCompare(a.demand.month));
  }, [dueDemands, collections, myMember, user]);

  const myUnpaidDuesList = useMemo(() => {
    return myDuesBreakdown.filter(item => !item.isPaid);
  }, [myDuesBreakdown]);

  const myTotalDueWithFines = useMemo(() => {
    return myUnpaidDuesList.reduce((sum, item) => sum + item.totalAmount, 0);
  }, [myUnpaidDuesList]);

  // Collector-specific metrics
  const currentMonthStr = new Date().toISOString().slice(0, 7);
  const thisMonthCollections = collections.filter(c => c.month === currentMonthStr && c.status === 'paid');
  const thisMonthCollectedAmount = thisMonthCollections.reduce((sum, c) => sum + (c.amount || 0) + (c.lateFine || 0), 0);

  // Chart data for admins / management
  const getChartData = () => {
    const months = ['2026-05', '2026-06', '2026-07'];
    
    return months.map(m => {
      const monthlyIncome = transactions
        .filter(t => t.date.startsWith(m) && (t.category === 'Collection' || t.category === 'Interest Income'))
        .reduce((sum, t) => sum + t.amount, 0);

      const monthlyExpense = transactions
        .filter(t => t.date.startsWith(m) && t.category === 'Expense')
        .reduce((sum, t) => sum + t.amount, 0);

      const monthName = new Date(m + '-01').toLocaleDateString('en-US', { month: 'short' });
      return {
        month: monthName,
        Income: monthlyIncome,
        Expense: monthlyExpense
      };
    });
  };

  const getInvestmentDistribution = () => {
    const distribution: Record<string, number> = {};
    const runningInvs = investments.filter(i => i.status === 'running');
    
    if (runningInvs.length === 0) return [{ name: 'No Investments', value: 1 }];

    runningInvs.forEach(inv => {
      distribution[inv.type] = (distribution[inv.type] || 0) + inv.principalAmount;
    });

    return Object.entries(distribution).map(([name, value]) => ({
      name,
      value
    }));
  };

  const chartData = getChartData();
  const pieData = getInvestmentDistribution();
  const PIE_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6'];

  const recentTransactions = transactions
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  // User-Role Aware Active Alerts & Pending Reminders:
  // - Regular Member: ONLY sees their own personal reminders & actions
  // - Admin / Management: sees overall foundation reminders across all members
  const activeAlerts = useMemo(() => {
    const list: { id: string; title: string; message: string; link?: string }[] = [];

    if (role === 'member') {
      // 1. Personal Unpaid Monthly Dues
      const unpaidDues = myUnpaidDuesList.filter(d => !d.isPending);
      if (unpaidDues.length > 0) {
        const earliest = unpaidDues[unpaidDues.length - 1];
        list.push({
          id: `member-due-${earliest.demand.month}`,
          title: `বকেয়া চাঁদা (${earliest.demand.month})`,
          message: `আপনার ${unpaidDues.length > 1 ? `${unpaidDues.length} টি মাসের মোট` : ''} ৳${myTotalDueWithFines.toLocaleString()} চাঁদা বকেয়া রয়েছে। নির্ধারিত সময়ের মধ্যে পরিশোধ করুন।`,
          link: '/dashboard'
        });
      }

      // 2. Personal Pending Approval Collections
      if (myPendingCollections.length > 0) {
        list.push({
          id: 'member-pending-col',
          title: 'পেমেন্ট অনুমোদনের অপেক্ষায়',
          message: `আপনার জমা দেওয়া ${myPendingCollections.length} টি পেমেন্ট (৳${myPendingCollections.reduce((s, c) => s + c.amount, 0).toLocaleString()}) এডমিনের অনুমোদনের জন্য অপেক্ষমান রয়েছে।`,
          link: '/dashboard'
        });
      }

      // 3. Personal Loans due soon (if applicable)
      const myLoans = loans ? loans.filter(l => 
        (myMember && l.memberId === myMember.id) ||
        (user?.memberId && l.memberId === user.memberId) ||
        (user?.id && (l.memberId === user.id || l.memberId === user.id.replace('u-', 'm-')))
      ) : [];
      const myActiveLoans = myLoans.filter(l => l.status === 'active' || l.status === 'overdue');
      if (myActiveLoans.length > 0) {
        const todayStr = new Date().toISOString().slice(0, 10);
        myActiveLoans.forEach(l => {
          if (l.dueDate && l.dueDate <= todayStr) {
            list.push({
              id: `member-loan-overdue-${l.id}`,
              title: `লোন কিস্তি তাগিদ (${l.loanNo})`,
              message: `আপনার লোন নং ${l.loanNo}-এর কিস্তি পরিশোধের সময় উত্তীর্ণ হয়েছে (শেষ তারিখ: ${l.dueDate})।`,
              link: '/loans'
            });
          }
        });
      }

      // 4. Targeted Urgent Alerts for this Member ONLY (NEVER admin tasks, and NOT paid receipts)
      const memberNotifs = notifications.filter(n => {
        if (n.read) return false;
        // Never show admin tasks to regular members
        if (n.userId === 'admin' || n.link === '/collections') return false;
        if (n.title?.includes('অনুমোদন করুন') || n.message?.includes('অনুমোদন করুন')) return false;
        if (n.title?.includes('নতুন পেমেন্ট জমা') && !n.title?.includes('পেমেন্ট সাবমিট হয়েছে')) return false;
        
        // NEVER show success/paid receipt under "Action Required" (no action required, it's already paid!)
        if (n.type === 'success' || n.title?.includes('জমা গৃহীত') || n.title?.includes('অনুমোদিত')) return false;

        const isDirectlyForMe = (
          (myMember && n.userId === myMember.id) ||
          (user?.memberId && n.userId === user.memberId) ||
          (user?.id && (n.userId === user.id || n.userId === user.id.replace('u-', 'm-')))
        );

        if (isDirectlyForMe) return true;
        // Broadcast urgent alerts/warnings only
        if (n.userId === 'all' && (n.type === 'alert' || n.category === 'notice')) return true;
        return false;
      });

      memberNotifs.slice(0, 3).forEach(n => {
        if (!list.some(item => item.id === n.id)) {
          list.push({ id: n.id, title: n.title, message: n.message, link: n.link });
        }
      });

    } else {
      // ADMIN / MANAGEMENT VIEW (Overall Foundation Reminders across all members)
      // 1. Overall Pending Payment Submissions awaiting Admin Review
      const pendingCount = collections.filter(c => c.status === 'pending').length;
      if (pendingCount > 0) {
        const pendingTotal = collections.filter(c => c.status === 'pending').reduce((s, c) => s + c.amount, 0);
        list.push({
          id: 'admin-pending-collections',
          title: `পেমেন্ট অনুমোদন প্রয়োজন (${pendingCount} টি)`,
          message: `মোট ${pendingCount} জন সদস্যের জমা দেওয়া ৳${pendingTotal.toLocaleString()} চাঁদা/অগ্রিম ভেরিফিকেশন ও অনুমোদনের অপেক্ষায় রয়েছে।`,
          link: '/collections'
        });
      }

      // 2. Overall Due Demands Summary
      if (stats.dueCollection > 0) {
        list.push({
          id: 'admin-overall-dues',
          title: 'সার্বিক বকেয়া চাঁদা তাগিদ',
          message: `বর্তমানে সকল সদস্য মিলিয়ে মোট ৳${stats.dueCollection.toLocaleString()} চাঁদা বকেয়া রয়েছে।`,
          link: '/dues'
        });
      }

      // 3. Overdue Loans across all members
      const todayStr = new Date().toISOString().slice(0, 10);
      const overdueLoans = loans ? loans.filter(l => (l.status === 'active' || l.status === 'overdue') && l.dueDate && l.dueDate < todayStr) : [];
      if (overdueLoans.length > 0) {
        list.push({
          id: 'admin-overdue-loans',
          title: `মেয়াদোত্তীর্ণ লোন কিস্তি (${overdueLoans.length} টি)`,
          message: `${overdueLoans.length} জন সদস্যের লোনের কিস্তির সময়সীমা অতিক্রম করেছে। কিস্তি আদায়ের ব্যবস্থা নিন।`,
          link: '/loans'
        });
      }

      // 4. Admin-directed and Broadcast unread notifications
      const adminNotifs = notifications.filter(n => {
        if (n.read) return false;
        if (!n.userId || n.userId === 'all' || n.userId === 'admin' || n.userId === user?.id) return true;
        return false;
      });

      adminNotifs.slice(0, 3).forEach(n => {
        if (!list.some(item => item.id === n.id)) {
          list.push({ id: n.id, title: n.title, message: n.message, link: n.link });
        }
      });
    }

    return list.slice(0, 4);
  }, [role, myUnpaidDuesList, myTotalDueWithFines, myPendingCollections, myMember, user, loans, notifications, collections, stats.dueCollection]);

  // Complete personal notification and message history for this member
  const myNotificationHistory = useMemo(() => {
    if (role !== 'member') return [];
    return notifications.filter(n => {
      // Never show admin tasks to regular members
      if (n.userId === 'admin' || n.link === '/collections') return false;
      if (n.title?.includes('অনুমোদন করুন') || n.message?.includes('অনুমোদন করুন')) return false;
      if (n.title?.includes('নতুন পেমেন্ট জমা') && !n.title?.includes('পেমেন্ট সাবমিট হয়েছে')) return false;

      // Personal match
      const isForMe = (
        (myMember && n.userId === myMember.id) ||
        (user?.memberId && n.userId === user.memberId) ||
        (user?.id && (n.userId === user.id || n.userId === user.id.replace('u-', 'm-')))
      );
      if (isForMe) return true;

      // General society announcements/notices
      if (n.userId === 'all' && (n.category === 'notice' || n.type === 'info')) return true;

      return false;
    }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [notifications, role, myMember, user]);

  const filteredMemberNotifs = useMemo(() => {
    if (memberNotifTab === 'all') return myNotificationHistory;
    if (memberNotifTab === 'payment') {
      return myNotificationHistory.filter(n => 
        n.category === 'payment' || 
        n.title.includes('পেমেন্ট') || 
        n.title.includes('জমা') || 
        n.message.includes('রশিদ')
      );
    }
    if (memberNotifTab === 'due') {
      return myNotificationHistory.filter(n => 
        n.category === 'due' || 
        n.title.includes('বকেয়া') || 
        n.title.includes('চাঁদা ধার্য')
      );
    }
    if (memberNotifTab === 'notice') {
      return myNotificationHistory.filter(n => 
        n.category === 'notice' || 
        n.title.includes('নোটিশ') || 
        n.title.includes('ঘোষণা')
      );
    }
    return myNotificationHistory;
  }, [myNotificationHistory, memberNotifTab]);

  // All Active Members with Outstanding Dues (for Admin Dashboard Overview)
  const membersWithDues = useMemo(() => {
    if (!['super_admin', 'president', 'treasurer', 'collector', 'auditor'].includes(role)) {
      return [];
    }
    const today = new Date().toISOString().slice(0, 10);
    const activeList = members.filter(m => m.status === 'active');

    return activeList.map(member => {
      const unpaidMonths: { month: string; baseFee: number; fine: number; total: number; isOverdue: boolean }[] = [];

      dueDemands.forEach(demand => {
        const isPaid = collections.some(
          c => (c.memberId === member.id || (member.name && c.memberName?.toLowerCase() === member.name.toLowerCase())) &&
               c.month === demand.month &&
               c.status === 'paid'
        );
        const isPending = collections.some(
          c => (c.memberId === member.id || (member.name && c.memberName?.toLowerCase() === member.name.toLowerCase())) &&
               c.month === demand.month &&
               c.status === 'pending'
        );

        if (!isPaid && !isPending) {
          const baseFee = demand.amountType === 'fixed'
            ? (demand.fixedAmount || 1000)
            : (member.monthlyFee || 1000);
          const isOverdue = today > demand.dueDate;
          const fine = isOverdue ? (demand.lateFine || 50) : 0;
          unpaidMonths.push({
            month: demand.month,
            baseFee,
            fine,
            total: baseFee + fine,
            isOverdue
          });
        }
      });

      const totalDue = unpaidMonths.reduce((sum, item) => sum + item.total, 0);

      return {
        member,
        unpaidMonths,
        unpaidCount: unpaidMonths.length,
        totalDue
      };
    }).filter(item => item.unpaidCount > 0).sort((a, b) => b.totalDue - a.totalDue);
  }, [members, dueDemands, collections, role]);

  const getRoleBadge = (r: string) => {
    switch (r) {
      case 'super_admin':
        return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">Super Admin</span>;
      case 'president':
        return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30">President</span>;
      case 'treasurer':
        return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">Treasurer</span>;
      case 'auditor':
        return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">Auditor</span>;
      case 'collector':
        return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Collection Officer</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Club Member</span>;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        
        {/* Quick welcome bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0">
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-bold text-[var(--foreground)]">Assalamu Alaikum, {user?.name}</h2>
              {getRoleBadge(role)}
            </div>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              {role === 'member' && 'Welcome to your personal member portal. View your user-wise dues, collections, and money receipts.'}
              {role === 'collector' && 'Field collection center. Monitor member subscription dues and record new cash receipts.'}
              {['super_admin', 'president', 'treasurer', 'auditor'].includes(role) && 'Financial command center. Real-time overview of collections, assets, and liquidity.'}
            </p>
          </div>
          
          {/* Role-based Header Quick Actions */}
          <div className="flex items-center space-x-2">
            {role === 'member' && (
              <div className="flex items-center space-x-2">
                <span className="px-3 py-1.5 rounded-xl bg-[var(--secondary)] border border-[var(--border)] text-[var(--foreground)]/80 text-xs font-mono font-medium">
                  ID: {myMember?.id}
                </span>
                <Link 
                  href="/dues"
                  className="flex items-center space-x-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-indigo-600/20 transition-all"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>My Dues</span>
                </Link>
              </div>
            )}

            {role === 'collector' && (
              <>
                <Link 
                  href="/dues"
                  className="flex items-center space-x-1.5 px-3 py-2 bg-[var(--secondary)] border border-[var(--border)] hover:bg-[var(--accent)] text-[var(--card-foreground)] text-xs font-semibold rounded-xl transition-all"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>Due List</span>
                </Link>
                <Link 
                  href="/collections"
                  className="flex items-center space-x-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-emerald-600/20 transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Collect Payment</span>
                </Link>
              </>
            )}

            {['super_admin', 'president', 'treasurer', 'auditor'].includes(role) && (
              <>
                {hasPermission('collections', 'create') && (
                  <Link 
                    href="/dues"
                    className="flex items-center space-x-1.5 px-3 py-2 bg-[var(--secondary)] border border-[var(--border)] hover:bg-[var(--accent)] text-[var(--card-foreground)] text-xs font-semibold rounded-xl transition-all"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>Manage Dues</span>
                  </Link>
                )}
                {hasPermission('collections', 'create') && (
                  <Link 
                    href="/collections"
                    className="flex items-center space-x-1.5 px-3 py-2 bg-[var(--secondary)] border border-[var(--border)] hover:bg-[var(--accent)] text-[var(--card-foreground)] text-xs font-semibold rounded-xl transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Collection</span>
                  </Link>
                )}
                {hasPermission('investments', 'create') && (
                  <Link
                    href="/investments" 
                    className="flex items-center space-x-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-indigo-600/15 transition-all"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>New Investment</span>
                  </Link>
                )}
              </>
            )}
          </div>
        </div>

        {/* Live warnings / notifications bar (User-Role Sensitive) */}
        {activeAlerts.length > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/20 text-amber-400 p-4 rounded-2xl flex items-start space-x-3 shadow-sm">
            <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 animate-pulse text-amber-400" />
            <div className="flex-1">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-bold text-amber-400">
                  {role === 'member' ? 'Action Required: Your Personal Reminders (জরুরি তাগিদ)' : 'Action Required: Foundation Pending Reminders (সার্বিক বকেয়া ও তাগিদ)'}
                </p>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                  {activeAlerts.length} Action{activeAlerts.length > 1 ? 's' : ''}
                </span>
              </div>
              <ul className="list-disc list-inside text-[11px] text-[var(--muted-foreground)] space-y-1.5 mt-1">
                {activeAlerts.map(alert => (
                  <li key={alert.id} className="leading-relaxed">
                    <strong className="text-[var(--foreground)]">{alert.title}:</strong> {alert.message}
                    {alert.link && (
                      <Link href={alert.link} className="ml-1.5 text-indigo-400 hover:underline font-semibold text-[10px]">
                        বিস্তারিত দেখুন →
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* CASE 1: MEMBER DASHBOARD VIEW */}
        {/* ========================================================================= */}
        {role === 'member' && (
          <div className="space-y-6">
            
            {/* ========================================================================= */}
            {/* REQUIREMENT 2: OVERALL FOUNDATION SUMMARY (VISIBLE TO ALL USERS) */}
            {/* ========================================================================= */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-emerald-600/10 border border-indigo-500/20">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <Building2 className="w-4 h-4 text-indigo-400" />
                  <span className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wider">Overall Foundation Summary (সার্বিক হিসাব)</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/20">
                  Visible to All Users
                </span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[var(--card)]/90 border border-[var(--border)]">
                  <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-bold block">Overall Total Collection</span>
                  <p className="text-base lg:text-xl font-black text-emerald-400 mt-1">{formatCurrency(stats.totalCollection)}</p>
                  <span className="text-[9px] text-[var(--muted-foreground)]/70">Verified & approved payments</span>
                </div>
                <div className="p-3 rounded-xl bg-[var(--card)]/90 border border-[var(--border)]">
                  <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-bold block">Overall Total Due</span>
                  <p className="text-base lg:text-xl font-black text-amber-400 mt-1">{formatCurrency(stats.dueCollection)}</p>
                  <span className="text-[9px] text-[var(--muted-foreground)]/70">Across all active members</span>
                </div>
                <div className="p-3 rounded-xl bg-[var(--card)]/90 border border-[var(--border)]">
                  <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-bold block">Total Active Members</span>
                  <p className="text-base lg:text-xl font-black text-[var(--foreground)] mt-1">{stats.activeMembers} Members</p>
                  <span className="text-[9px] text-[var(--muted-foreground)]/70">Registered in foundation</span>
                </div>
                <div className="p-3 rounded-xl bg-[var(--card)]/90 border border-[var(--border)]">
                  <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-bold block">Total Investments</span>
                  <p className="text-base lg:text-xl font-black text-indigo-400 mt-1">{formatCurrency(stats.runningInvestments)}</p>
                  <span className="text-[9px] text-[var(--muted-foreground)]/70">FDR, DPS & Assets</span>
                </div>
              </div>
            </div>

            {/* Member KPI Cards - Personal Account */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Card 1: My Total Paid Collections */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden border border-emerald-500/20">
                <div className="absolute top-0 right-0 w-24 h-24 grad-emerald opacity-10 blur-2xl rounded-full"></div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">My Total Paid</span>
                  <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg"><DollarSign className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{formatCurrency(myTotalPaid)}</p>
                <div className="flex items-center space-x-1 text-[10px] text-emerald-400 mt-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{myPaidCollections.length} verified receipts</span>
                </div>
              </div>

              {/* Card 2: My Outstanding Dues */}
              <div className={`glass-card p-4 rounded-2xl relative overflow-hidden border ${myTotalDueWithFines > 0 ? 'border-amber-500/30' : 'border-[var(--border)]'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">My Outstanding Due</span>
                  <div className={`p-2 rounded-lg ${myTotalDueWithFines > 0 ? 'bg-amber-500/10 text-amber-400' : 'bg-[var(--accent)] text-[var(--muted-foreground)]'}`}>
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                </div>
                <p className={`text-lg lg:text-2xl font-black mt-3 ${myTotalDueWithFines > 0 ? 'text-amber-400' : 'text-white'}`}>
                  {formatCurrency(myTotalDueWithFines)}
                </p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">
                  {myUnpaidDuesList.length > 0 ? `${myUnpaidDuesList.length} month(s) pending payment` : 'All monthly dues are cleared!'}
                </p>
              </div>

              {/* Card 3: Monthly Subscription Fee */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Monthly Subscription</span>
                  <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg"><CalendarClock className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">
                  {formatCurrency(myMember?.monthlyFee || 500)} <span className="text-xs font-normal text-[var(--muted-foreground)]">/ mo</span>
                </p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">Cutoff by 10th of every month</p>
              </div>

              {/* Card 4: Membership Status */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Membership Status</span>
                  <div className="p-2 bg-[var(--accent)] text-[var(--foreground)]/80 rounded-lg"><UserCheck className="w-4 h-4" /></div>
                </div>
                <div className="mt-3 flex items-center space-x-2">
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${
                    myMember?.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-[var(--accent)] text-[var(--muted-foreground)]'
                  }`}>
                    {myMember?.status || 'ACTIVE'}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-2">Member ID: {myMember?.id || 'N/A'}</p>
              </div>

            </div>

            {/* Section 1: User-Wise Monthly Dues Status */}
            <div className="glass-panel p-5 rounded-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-[var(--border)] gap-2">
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-sm font-bold text-[var(--foreground)]">My Monthly Dues Status (User-Wise)</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      {myUnpaidDuesList.length} Unpaid / {myDuesBreakdown.length} Total Demand(s)
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                    Official record of active foundation due demands issued for your membership account
                  </p>
                </div>
                <Link 
                  href="/dues" 
                  className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold flex items-center space-x-1"
                >
                  <span>Detailed Due List</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {myDuesBreakdown.length > 0 ? (
                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                        <th className="pb-3 font-semibold">Billing Month</th>
                        <th className="pb-3 font-semibold">Demand Title</th>
                        <th className="pb-3 font-semibold">Cutoff Date</th>
                        <th className="pb-3 font-semibold">Base Fee</th>
                        <th className="pb-3 font-semibold">Late Fine</th>
                        <th className="pb-3 font-semibold">Total Payable</th>
                        <th className="pb-3 font-semibold text-center">Status</th>
                        <th className="pb-3 font-semibold text-right">Payment Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {myDuesBreakdown.map((item) => (
                        <tr key={item.demand.id} className="hover:bg-[var(--muted)]/40 transition-colors">
                          <td className="py-3 text-[var(--card-foreground)] font-bold font-mono text-xs">{item.demand.month}</td>
                          <td className="py-3 text-[var(--foreground)]/80 text-xs">{item.demand.title}</td>
                          <td className="py-3 text-[var(--muted-foreground)] text-[11px]">
                            <div className="flex items-center space-x-1">
                              <Calendar className="w-3 h-3 text-[var(--muted-foreground)]/70" />
                              <span>{item.demand.dueDate}</span>
                            </div>
                          </td>
                          <td className="py-3 text-[var(--foreground)]/80 text-xs">{formatCurrency(item.baseFee)}</td>
                          <td className="py-3 text-xs">
                            {item.fine > 0 ? (
                              <span className="text-rose-400 font-semibold">+{formatCurrency(item.fine)}</span>
                            ) : (
                              <span className="text-[var(--muted-foreground)]/70">0 TK</span>
                            )}
                          </td>
                          <td className="py-3 font-bold text-xs text-[var(--foreground)]">
                            {formatCurrency(item.totalAmount)}
                          </td>
                          
                          {/* Status */}
                          <td className="py-3 text-center">
                            {item.isPaid ? (
                              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>PAID</span>
                              </span>
                            ) : item.isPending ? (
                              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 animate-pulse">
                                <Clock className="w-3 h-3" />
                                <span>PENDING APPROVAL</span>
                              </span>
                            ) : item.isOverdue ? (
                              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 animate-pulse">
                                <AlertTriangle className="w-3 h-3" />
                                <span>OVERDUE</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                <Clock className="w-3 h-3" />
                                <span>DUE</span>
                              </span>
                            )}
                          </td>

                          {/* Action */}
                          <td className="py-3 text-right">
                            {item.isPaid && item.paidRecord ? (
                              <button
                                type="button"
                                onClick={() => setViewReceipt(item.paidRecord || null)}
                                className="px-2.5 py-1 rounded-lg bg-[var(--accent)] hover:bg-zinc-700 text-[var(--card-foreground)] text-[11px] font-medium transition-all cursor-pointer inline-flex items-center space-x-1"
                              >
                                <Receipt className="w-3 h-3 text-emerald-400" />
                                <span className="font-mono">{item.paidRecord.receiptNo}</span>
                              </button>
                            ) : item.isPending ? (
                              <span className="text-[11px] text-amber-400 font-medium">
                                Awaiting Admin Review
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayModalMonth(item.demand.month);
                                  setPayModalAmount(item.baseFee);
                                  setPayModalFine(item.fine);
                                  setPayModalOpen(true);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition-all cursor-pointer inline-flex items-center space-x-1 shadow-sm"
                              >
                                <CreditCard className="w-3 h-3" />
                                <span>Submit Payment</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-8 text-center text-[var(--muted-foreground)]/70 text-xs">
                  <CalendarClock className="w-8 h-8 mx-auto mb-2 text-zinc-600 opacity-60" />
                  <p>No monthly due demands have been issued yet by administration.</p>
                </div>
              )}
            </div>

            {/* Section 2: User-Wise Collections & Money Receipts History */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Payment Receipts History */}
              <div className="glass-panel p-5 rounded-2xl lg:col-span-2">
                <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--foreground)]">My Collections & Payment Submissions</h3>
                    <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">Verified payment deposits and pending submissions under your account</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    {myPendingCollections.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                        {myPendingCollections.length} Pending
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {myPaidCollections.length} Verified
                    </span>
                  </div>
                </div>

                {myAllCollections.length > 0 ? (
                  <div className="overflow-x-auto mt-4">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                          <th className="pb-2.5 font-semibold">Date</th>
                          <th className="pb-2.5 font-semibold">Month</th>
                          <th className="pb-2.5 font-semibold">Method</th>
                          <th className="pb-2.5 font-semibold">Receipt No</th>
                          <th className="pb-2.5 font-semibold text-center">Status</th>
                          <th className="pb-2.5 font-semibold text-right">Amount</th>
                          <th className="pb-2.5 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {myAllCollections.map((c) => {
                          const isPending = c.status === 'pending';
                          const isPaid = c.status === 'paid';
                          return (
                            <tr key={c.id} className="hover:bg-[var(--muted)]/40 transition-colors">
                              <td className="py-2.5 text-[var(--muted-foreground)] text-[11px]">{c.date}</td>
                              <td className="py-2.5 text-[var(--card-foreground)] font-semibold text-[11px]">{c.month}</td>
                              <td className="py-2.5 text-[11px]">
                                <span className="px-2 py-0.5 rounded bg-[var(--accent)] text-[var(--foreground)]/80 uppercase font-mono text-[10px]">
                                  {c.paymentType}
                                </span>
                              </td>
                              <td className="py-2.5 text-[var(--foreground)]/80 font-mono text-[11px]">
                                {c.receiptNo || `REC-${c.id.slice(-5)}`}
                                {c.transactionRef && (
                                  <span className="block text-[9px] text-indigo-400 font-mono">Ref: {c.transactionRef}</span>
                                )}
                              </td>
                              <td className="py-2.5 text-center">
                                {isPaid ? (
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 inline-flex items-center space-x-1">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    <span>PAID</span>
                                  </span>
                                ) : isPending ? (
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-500/15 text-amber-400 border border-amber-500/30 inline-flex items-center space-x-1 animate-pulse">
                                    <Clock className="w-2.5 h-2.5" />
                                    <span>PENDING</span>
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-500/15 text-rose-400 border border-rose-500/30 inline-flex items-center space-x-1">
                                    <span>REJECTED</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 font-bold text-right text-xs text-emerald-400">
                                {formatCurrency(c.amount + (c.lateFine || 0))}
                              </td>
                              <td className="py-2.5 text-right">
                                {isPaid ? (
                                  <button
                                    type="button"
                                    onClick={() => setViewReceipt(c)}
                                    className="px-2 py-1 rounded bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-400 text-[11px] font-semibold transition-all cursor-pointer inline-flex items-center space-x-1"
                                  >
                                    <Receipt className="w-3 h-3" />
                                    <span>Receipt</span>
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-[var(--muted-foreground)]">
                                    Awaiting Approval
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="py-8 text-center text-[var(--muted-foreground)]/70 text-xs">
                    <Receipt className="w-8 h-8 mx-auto mb-2 text-zinc-600 opacity-60" />
                    <p>No payment records found yet under your account.</p>
                  </div>
                )}
              </div>

              {/* Profile & Nominee Information */}
              <div className="glass-panel p-5 rounded-2xl flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[var(--foreground)] mb-1">My Member Profile</h3>
                  <p className="text-[11px] text-[var(--muted-foreground)] mb-4">Official registered membership & nominee records</p>
                  
                  <div className="space-y-3 text-xs">
                    <div className="p-3 bg-[var(--secondary)]/80 rounded-xl border border-[var(--border)]/80">
                      <span className="text-[10px] text-[var(--muted-foreground)]/70 block uppercase font-bold">Full Name</span>
                      <span className="text-[var(--card-foreground)] font-semibold">{myMember?.name || user?.name}</span>
                    </div>

                    <div className="p-3 bg-[var(--secondary)]/80 rounded-xl border border-[var(--border)]/80">
                      <span className="text-[10px] text-[var(--muted-foreground)]/70 block uppercase font-bold">Contact Phone & Email</span>
                      <span className="text-[var(--card-foreground)] font-medium">{myMember?.phone || user?.phone || 'N/A'}</span>
                      <span className="text-[var(--muted-foreground)] block text-[11px] mt-0.5">{myMember?.email || user?.email}</span>
                    </div>

                    <div className="p-3 bg-[var(--secondary)]/80 rounded-xl border border-[var(--border)]/80">
                      <span className="text-[10px] text-[var(--muted-foreground)]/70 block uppercase font-bold">Nominee Designation</span>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[var(--card-foreground)] font-semibold">{myMember?.nomineeName || 'Not Appointed'}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--accent)] text-[var(--foreground)]/80">{myMember?.nomineeRelation || 'N/A'}</span>
                      </div>
                      <span className="text-[11px] text-[var(--muted-foreground)] block mt-1">Contact: {myMember?.nomineePhone || 'N/A'}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--muted-foreground)]/70">
                  <span>Member ID: {myMember?.id || user?.id}</span>
                  <Link href="/members/profile" className="text-indigo-400 hover:text-indigo-300 font-medium flex items-center space-x-0.5">
                    <span>Edit Profile</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

            </div>

            {/* Section 3: My Notification & Message/SMS History */}
            <div id="message-history" className="glass-panel p-5 rounded-2xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[var(--border)] gap-2">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--foreground)]">
                      মেম্বার মেসেজ ও নোটিফিকেশন হিস্টরি (Messages & Notification History)
                    </h3>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      আপনার অ্যাকাউন্টে পাঠানো সকল রসিদ, বকেয়া তাগিদ ও সমিতির নোটিশের বিস্তারিত তালিকা
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5">
                  {(['all', 'payment', 'due', 'notice'] as const).map(tab => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setMemberNotifTab(tab)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                        memberNotifTab === tab
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-[var(--secondary)] hover:bg-[var(--accent)] text-[var(--muted-foreground)]'
                      }`}
                    >
                      {tab === 'all' && 'সব (All)'}
                      {tab === 'payment' && 'পেমেন্ট রসিদ'}
                      {tab === 'due' && 'বকেয়া তাগিদ'}
                      {tab === 'notice' && 'সমিতি নোটিশ'}
                    </button>
                  ))}
                  {filteredMemberNotifs.some(n => !n.read) && (
                    <button
                      type="button"
                      onClick={() => markAllNotificationsRead()}
                      className="px-2.5 py-1 rounded-lg bg-[var(--accent)] hover:bg-zinc-700 text-indigo-400 text-[11px] font-semibold transition-all cursor-pointer ml-1"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
              </div>

              {resendToast && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl text-xs flex items-center space-x-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{resendToast}</span>
                </div>
              )}

              {filteredMemberNotifs.length > 0 ? (
                <div className="space-y-2.5">
                  {filteredMemberNotifs.map((n) => {
                    const isPayment = n.category === 'payment' || n.title.includes('পেমেন্ট') || n.title.includes('জমা');
                    const isDue = n.category === 'due' || n.title.includes('বকেয়া') || n.title.includes('চাঁদা ধার্য');
                    const isSuccess = n.type === 'success' || n.title.includes('গৃহীত') || n.title.includes('অনুমোদিত');

                    return (
                      <div
                        key={n.id}
                        className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          !n.read 
                            ? 'bg-indigo-500/5 border-indigo-500/30' 
                            : 'bg-[var(--secondary)]/40 border-[var(--border)]'
                        }`}
                      >
                        <div className="flex items-start space-x-3">
                          <div className={`p-2 rounded-xl shrink-0 mt-0.5 ${
                            isSuccess 
                              ? 'bg-emerald-500/10 text-emerald-400' 
                              : isDue 
                                ? 'bg-amber-500/10 text-amber-400' 
                                : 'bg-indigo-500/10 text-indigo-400'
                          }`}>
                            {isSuccess ? <CheckCircle2 className="w-4 h-4" /> : isDue ? <AlertTriangle className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <h4 className="text-xs font-bold text-[var(--foreground)]">{n.title}</h4>
                              <span className={`px-2 py-0.2 rounded-full text-[9px] font-extrabold uppercase ${
                                isSuccess 
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' 
                                  : isDue 
                                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' 
                                    : 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
                              }`}>
                                {isSuccess ? 'PAID / SMS' : isDue ? 'UNPAID / DUE' : 'MESSAGE'}
                              </span>
                              {!n.read && (
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--muted-foreground)] mt-1 leading-relaxed">
                              {n.message}
                            </p>
                            <div className="flex items-center space-x-2 mt-1">
                              <span className="text-[10px] text-[var(--muted-foreground)]/60 font-mono">
                                {n.date}
                              </span>
                              {n.resendCount && n.resendCount > 0 && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-300 font-bold border border-indigo-500/20">
                                  Resent {n.resendCount}x
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2 self-end sm:self-center shrink-0">
                          {n.link && (
                            <Link
                              href={n.link}
                              onClick={() => markNotificationRead(n.id)}
                              className="px-2.5 py-1 rounded-lg bg-[var(--accent)] hover:bg-zinc-700 text-indigo-400 text-[11px] font-semibold transition-all inline-flex items-center space-x-1"
                            >
                              <span>বিস্তারিত দেখুন</span>
                              <ChevronRight className="w-3 h-3" />
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => handleResendNotification(n.id)}
                            disabled={resendingId === n.id}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold transition-all inline-flex items-center space-x-1 cursor-pointer"
                            title="মেসেজ বা নোটিফিকেশন আবার পাঠান"
                          >
                            <Send className="w-2.5 h-2.5" />
                            <span>{resendingId === n.id ? 'পাঠানো হচ্ছে...' : 'আবার পাঠান'}</span>
                          </button>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(n.id)}
                              className="p-1 rounded-lg hover:bg-[var(--accent)] text-[var(--muted-foreground)] hover:text-white transition-all text-[10px]"
                              title="Mark as read"
                            >
                              ✓
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-8 text-center text-[var(--muted-foreground)]/70 text-xs">
                  <Bell className="w-8 h-8 mx-auto mb-2 text-zinc-600 opacity-60" />
                  <p>এই মুহূর্তে আপনার কোনো নোটিফিকেশন বা মেসেজ রেকর্ড নেই।</p>
                </div>
              )}
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* CASE 2: COLLECTOR DASHBOARD VIEW */}
        {/* ========================================================================= */}
        {role === 'collector' && (
          <div className="space-y-6">
            {/* Collector KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Card 1: Total Club Collections */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 grad-primary opacity-5 blur-2xl rounded-full"></div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Total Collections</span>
                  <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg"><DollarSign className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{formatCurrency(stats.totalCollection)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">Cumulative collected funds</p>
              </div>

              {/* Card 2: This Month Collections */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden border border-emerald-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Collected This Month</span>
                  <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg"><TrendingUp className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-emerald-400 mt-3">{formatCurrency(thisMonthCollectedAmount)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">{thisMonthCollections.length} payments recorded in {currentMonthStr}</p>
              </div>

              {/* Card 3: Total Outstanding Dues */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden border border-amber-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Outstanding Dues</span>
                  <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg"><AlertTriangle className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-amber-400 mt-3">{formatCurrency(stats.dueCollection)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">Pending payments across generated demands</p>
              </div>

              {/* Card 4: Active Members to Collect */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Active Member Profiles</span>
                  <div className="p-2 bg-[var(--accent)] text-[var(--foreground)]/80 rounded-lg"><Users className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{stats.activeMembers}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">Out of {stats.totalMembers} total registered</p>
              </div>

            </div>

            {/* Collector Work Queue: Recent Collections & Collection Quick Links */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Recent Collections */}
              <div className="glass-panel p-5 rounded-2xl lg:col-span-2">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-[var(--card-foreground)]">Recent Collections Recorded</h3>
                    <p className="text-[10px] text-[var(--muted-foreground)]/70">Live feed of subscription payments collected</p>
                  </div>
                  <Link 
                    href="/collections" 
                    className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center space-x-1"
                  >
                    <span>View All Collections</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                        <th className="pb-2 font-semibold">Date</th>
                        <th className="pb-2 font-semibold">Member</th>
                        <th className="pb-2 font-semibold">Month</th>
                        <th className="pb-2 font-semibold">Method</th>
                        <th className="pb-2 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {collections.slice(0, 6).map((c) => (
                        <tr key={c.id} className="hover:bg-[var(--muted)]/40 transition-colors">
                          <td className="py-2.5 text-[var(--muted-foreground)] text-[10px]">{c.date}</td>
                          <td className="py-2.5 font-medium text-[var(--card-foreground)] text-[10px]">{c.memberName}</td>
                          <td className="py-2.5 text-[var(--muted-foreground)] text-[10px]">{c.month}</td>
                          <td className="py-2.5 text-[10px]">
                            <span className="px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--foreground)]/80 capitalize">{c.paymentType}</span>
                          </td>
                          <td className="py-2.5 font-bold text-right text-[11px] text-emerald-400">
                            +{formatCurrency(c.amount + (c.lateFine || 0))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Collection Quick Actions & Targets */}
              <div className="glass-panel p-5 rounded-2xl flex flex-col justify-between">
                <div>
                  <h3 className="text-xs font-bold text-[var(--card-foreground)] mb-1">Collection Field Actions</h3>
                  <p className="text-[10px] text-[var(--muted-foreground)]/70 mb-4">Quick shortcuts for member collection rounds</p>

                  <div className="space-y-3">
                    <Link
                      href="/dues"
                      className="block p-3 rounded-xl bg-[var(--secondary)] border border-[var(--border)] hover:border-[var(--border)] transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2.5">
                          <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
                            <CalendarClock className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-[var(--card-foreground)]">Collect Monthly Due</p>
                            <p className="text-[10px] text-[var(--muted-foreground)]">View roster of unpaid members</p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--muted-foreground)]/70" />
                      </div>
                    </Link>

                    <Link
                      href="/collections"
                      className="block p-3 rounded-xl bg-[var(--secondary)] border border-[var(--border)] hover:border-[var(--border)] transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2.5">
                          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                            <DollarSign className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-[var(--card-foreground)]">Direct Payment Entry</p>
                            <p className="text-[10px] text-[var(--muted-foreground)]">Add collection with auto receipt</p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--muted-foreground)]/70" />
                      </div>
                    </Link>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-[var(--border)]">
                  <div className="flex justify-between text-[10px] mb-1.5">
                    <span className="text-[var(--muted-foreground)]">Collection Recovery Ratio</span>
                    <span className="text-[var(--card-foreground)] font-semibold">
                      {Math.round((stats.totalCollection / (stats.totalCollection + stats.dueCollection || 1)) * 100)}%
                    </span>
                  </div>
                  <div className="w-full bg-[var(--accent)] h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                      style={{ width: `${(stats.totalCollection / (stats.totalCollection + stats.dueCollection || 1)) * 100}%` }}
                    ></div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* CASE 3: ADMIN / PRESIDENT / TREASURER / AUDITOR FULL COMMAND VIEW */}
        {/* ========================================================================= */}
        {['super_admin', 'president', 'treasurer', 'auditor'].includes(role) && (
          <>
            {/* ---------------- 8 METRICS CARDS GRID ---------------- */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Card 1: Total Collection */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 grad-primary opacity-5 blur-2xl rounded-full"></div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Total Collections</span>
                  <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg"><DollarSign className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{formatCurrency(stats.totalCollection)}</p>
                <div className="flex items-center space-x-1 text-[10px] text-emerald-400 mt-1">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Verified member deposits</span>
                </div>
              </div>

              {/* Card 2: Total Active Investment */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 grad-emerald opacity-5 blur-2xl rounded-full"></div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Running Portfolios</span>
                  <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg"><TrendingUp className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{formatCurrency(stats.totalInvestment)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">{stats.runningInvestments} active assets running</p>
              </div>

              {/* Card 3: Total Expenses */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 grad-rose opacity-5 blur-2xl rounded-full"></div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Total Expenses</span>
                  <div className="p-2 bg-rose-500/10 text-rose-400 rounded-lg"><CreditCard className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{formatCurrency(stats.totalExpenses)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">Office rents, utilities, logistics</p>
              </div>

              {/* Card 4: Accumulated Interest */}
              <div className="glass-card p-4 rounded-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 grad-amber opacity-5 blur-2xl rounded-full"></div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Interest Income</span>
                  <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg"><Percent className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{formatCurrency(stats.totalInterestEarned)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">FDR/DPS dividends & returns</p>
              </div>

              {/* Card 5: Bank Balance */}
              <div className="glass-card p-4 rounded-2xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Bank Book Balance</span>
                  <div className="p-2 bg-[var(--accent)] text-[var(--foreground)]/80 rounded-lg"><PiggyBank className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{formatCurrency(stats.bankBalance)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">Savings & operational bank accounts</p>
              </div>

              {/* Card 6: Cash In Hand */}
              <div className="glass-card p-4 rounded-2xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Available Cash (Drawer)</span>
                  <div className="p-2 bg-[var(--accent)] text-[var(--foreground)]/80 rounded-lg"><Wallet className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{formatCurrency(stats.availableCash)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">Cash buffer for administrative expenses</p>
              </div>

              {/* Card 7: Outstanding Dues */}
              <div className="glass-card p-4 rounded-2xl border border-amber-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Outstanding Dues</span>
                  <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg"><AlertTriangle className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-amber-400 mt-3">{formatCurrency(stats.dueCollection)}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">Unpaid dues from active generated demands</p>
              </div>

              {/* Card 8: Total Members */}
              <div className="glass-card p-4 rounded-2xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">Total Members</span>
                  <div className="p-2 bg-[var(--accent)] text-[var(--foreground)]/80 rounded-lg"><Users className="w-4 h-4" /></div>
                </div>
                <p className="text-lg lg:text-2xl font-black text-white mt-3">{stats.totalMembers}</p>
                <p className="text-[10px] text-[var(--muted-foreground)]/70 mt-1">{stats.activeMembers} Active Profiles registered</p>
              </div>

            </div>

            {/* ========================================================================= */}
            {/* ALL MEMBERS OUTSTANDING DUES OVERVIEW (ADMIN DASHBOARD) */}
            {/* ========================================================================= */}
            <div className="glass-panel p-5 rounded-2xl border border-amber-500/20">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-[var(--border)] gap-2">
                <div>
                  <div className="flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-[var(--foreground)]">All Members Outstanding Dues (সকল সদস্যের বকেয়া বিবরণী)</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      {membersWithDues.length} Members Pending
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                    বর্তমানে মোট ৳{stats.dueCollection.toLocaleString()} চাঁদা বকেয়া রয়েছে। নিচে বকেয়াযুক্ত সদস্যদের তালিকা দেখুন।
                  </p>
                </div>
                <Link 
                  href="/dues" 
                  className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold flex items-center space-x-1"
                >
                  <span>Manage All in Due Directory</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {membersWithDues.length === 0 ? (
                <div className="py-6 text-center text-xs text-emerald-400 flex items-center justify-center space-x-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All active member subscription dues are cleared! No pending dues.</span>
                </div>
              ) : (
                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                        <th className="pb-2.5 font-semibold w-10 text-center">SL</th>
                        <th className="pb-2.5 font-semibold">Member</th>
                        <th className="pb-2.5 font-semibold">Monthly Fee</th>
                        <th className="pb-2.5 font-semibold text-center">Unpaid Months</th>
                        <th className="pb-2.5 font-semibold">Which Months Due</th>
                        <th className="pb-2.5 font-semibold text-right">Total Due</th>
                        <th className="pb-2.5 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {membersWithDues.slice(0, 8).map((item, idx) => (
                        <tr key={item.member.id} className="hover:bg-[var(--secondary)]/40 transition-colors">
                          <td className="py-2.5 text-center font-mono text-[11px] text-[var(--muted-foreground)] font-bold">
                            {idx + 1}
                          </td>
                          <td className="py-2.5">
                            <div className="flex items-center space-x-2">
                              <div className="w-7 h-7 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                                {item.member.name.charAt(0)}
                              </div>
                              <div>
                                <p className="font-bold text-white text-xs">{item.member.name}</p>
                                <p className="text-[10px] text-[var(--muted-foreground)]/70">{item.member.id} • {item.member.phone}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 font-medium text-[var(--foreground)]/80">
                            {(item.member.monthlyFee || 1000).toLocaleString()} TK
                          </td>
                          <td className="py-2.5 text-center">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              {item.unpaidCount} Month{item.unpaidCount > 1 ? 's' : ''}
                            </span>
                          </td>
                          <td className="py-2.5">
                            <div className="flex items-center flex-wrap gap-1 max-w-xs">
                              {item.unpaidMonths.map(u => (
                                <span key={u.month} className="px-1.5 py-0.5 rounded bg-[var(--secondary)] border border-[var(--border)] font-mono text-[10px] text-amber-300">
                                  {u.month}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-black text-amber-400 text-xs">
                            {item.totalDue.toLocaleString()} TK
                          </td>
                          <td className="py-2.5 text-right">
                            <Link
                              href="/dues"
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-all inline-flex items-center space-x-1 shadow-sm"
                            >
                              <span>Collect / View</span>
                              <ChevronRight className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {membersWithDues.length > 8 && (
                    <div className="pt-3 text-center border-t border-[var(--border)] mt-2">
                      <Link href="/dues" className="text-xs text-indigo-400 hover:underline font-semibold">
                        View all {membersWithDues.length} members with dues in Due Directory →
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ---------------- CHARTS SECTION ---------------- */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Income vs Expenses Chart */}
              <div className="glass-panel p-5 rounded-2xl lg:col-span-2 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-[var(--card-foreground)]">Monthly Cash Inflow vs Expenses</h3>
                    <p className="text-[10px] text-[var(--muted-foreground)]/70">Summary comparison of monthly collected funds against administrative logs</p>
                  </div>
                </div>
                
                <div className="h-64 w-full text-xs">
                  {mounted ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2}/>
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.2}/>
                            <stop offset="95%" stopColor="#f43f5e" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="month" stroke="#71717a" />
                        <YAxis stroke="#71717a" />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', borderRadius: '8px' }}
                          labelStyle={{ color: '#fafafa', fontWeight: 'bold' }}
                        />
                        <Legend />
                        <Area type="monotone" dataKey="Income" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorIncome)" />
                        <Area type="monotone" dataKey="Expense" stroke="#f43f5e" strokeWidth={2} fillOpacity={1} fill="url(#colorExpense)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-[var(--muted-foreground)]/70">Loading Chart...</div>
                  )}
                </div>
              </div>

              {/* Asset Allocation Chart */}
              <div className="glass-panel p-5 rounded-2xl flex flex-col justify-between">
                <div className="mb-4">
                  <h3 className="text-xs font-bold text-[var(--card-foreground)]">Investment Asset Allocation</h3>
                  <p className="text-[10px] text-[var(--muted-foreground)]/70">Breakdown of principal values in running portfolios</p>
                </div>

                <div className="h-48 w-full flex items-center justify-center">
                  {mounted ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                        <Pie
                          data={pieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={70}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {pieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value) => formatCurrency(Number(value))}
                          contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', borderRadius: '8px', color: '#fff' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="text-[var(--muted-foreground)]/70">Loading Chart...</div>
                  )}
                </div>

                {/* Custom Pie Legend */}
                <div className="grid grid-cols-2 gap-2 mt-4 text-[10px]">
                  {pieData.map((entry, idx) => (
                    <div key={entry.name} className="flex items-center space-x-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}></span>
                      <span className="text-[var(--foreground)]/80 truncate">{entry.name}</span>
                      <span className="text-[var(--muted-foreground)]/70 ml-auto">({formatCurrency(entry.value)})</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* ---------------- BOTTOM SEGMENT: TRANSACTIONS & DETAILS ---------------- */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Recent Double Entry Ledgers */}
              <div className="glass-panel p-5 rounded-2xl lg:col-span-2 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-[var(--card-foreground)]">Recent Accounting Ledgers</h3>
                    <p className="text-[10px] text-[var(--muted-foreground)]/70">Double-entry record of capital credits and expenses</p>
                  </div>
                  
                  <Link 
                    href="/accounting"
                    className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300"
                  >
                    View Cash Book
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                        <th className="pb-2 font-semibold">Date</th>
                        <th className="pb-2 font-semibold">Account</th>
                        <th className="pb-2 font-semibold">Category</th>
                        <th className="pb-2 font-semibold">Description</th>
                        <th className="pb-2 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {recentTransactions.map((tx) => {
                        const isCredit = tx.type === 'credit';
                        return (
                          <tr key={tx.id} className="hover:bg-[var(--muted)]/40 transition-colors">
                            <td className="py-2.5 text-[var(--muted-foreground)] text-[10px]">{tx.date}</td>
                            <td className="py-2.5 font-medium text-[var(--foreground)]/80 capitalize text-[10px]">{tx.account}</td>
                            <td className="py-2.5 text-[10px]"><span className="px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--foreground)]/80 font-semibold">{tx.category}</span></td>
                            <td className="py-2.5 text-[var(--muted-foreground)] truncate max-w-[200px] text-[10px]">{tx.description}</td>
                            <td className={`py-2.5 font-bold text-right text-[11px] ${isCredit ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {isCredit ? '+' : '-'}{formatCurrency(tx.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Quick Stats overview */}
              <div className="glass-panel p-5 rounded-2xl flex flex-col justify-between">
                <div>
                  <h3 className="text-xs font-bold text-[var(--card-foreground)]">Portfolio Status</h3>
                  <p className="text-[10px] text-[var(--muted-foreground)]/70">Summary ratios for foundation health check</p>
                </div>

                <div className="space-y-4 my-4">
                  {/* Stat 1: Collections Ratio */}
                  <div>
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="text-[var(--muted-foreground)]">Paid Collections Ratio</span>
                      <span className="text-[var(--card-foreground)] font-semibold">
                        {Math.round((stats.totalCollection / (stats.totalCollection + stats.dueCollection || 1)) * 100)}%
                      </span>
                    </div>
                    <div className="w-full bg-[var(--accent)] h-1.5 rounded-full overflow-hidden">
                      <div 
                        className="bg-indigo-500 h-full rounded-full" 
                        style={{ width: `${(stats.totalCollection / (stats.totalCollection + stats.dueCollection || 1)) * 100}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* Stat 2: Expense to Income Ratio */}
                  <div>
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="text-[var(--muted-foreground)]">Expense-to-Income Ratio</span>
                      <span className="text-[var(--card-foreground)] font-semibold">
                        {Math.min(100, Math.round((stats.totalExpenses / (stats.totalCollection + stats.totalInterestEarned || 1)) * 100))}%
                      </span>
                    </div>
                    <div className="w-full bg-[var(--accent)] h-1.5 rounded-full overflow-hidden">
                      <div 
                        className="bg-rose-500 h-full rounded-full" 
                        style={{ width: `${Math.min(100, (stats.totalExpenses / (stats.totalCollection + stats.totalInterestEarned || 1)) * 100)}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* Stat 3: Investment returns */}
                  <div>
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="text-[var(--muted-foreground)]">Running Investments Principal Ratio</span>
                      <span className="text-[var(--card-foreground)] font-semibold">
                        {Math.round((stats.totalInvestment / (stats.bankBalance + stats.totalInvestment || 1)) * 100)}%
                      </span>
                    </div>
                    <div className="w-full bg-[var(--accent)] h-1.5 rounded-full overflow-hidden">
                      <div 
                        className="bg-emerald-500 h-full rounded-full" 
                        style={{ width: `${(stats.totalInvestment / (stats.bankBalance + stats.totalInvestment || 1)) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
                
                <div className="text-[9px] text-[var(--muted-foreground)]/70 pt-2 border-t border-[var(--border)] text-center">
                  All financial ratios are updated automatically.
                </div>
              </div>

            </div>
          </>
        )}

        {/* ========================================================================= */}
        {/* OFFICIAL MONEY RECEIPT POPUP MODAL */}
        {/* ========================================================================= */}
        {/* VIEW RECEIPT MODAL WITH OFFICIAL FDC RECEIPT PAD */}
        {/* ========================================================================= */}
        {viewReceipt && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-[var(--secondary)] border border-[var(--border)] rounded-2xl max-w-2xl w-full p-4 sm:p-6 relative text-[var(--foreground)] shadow-2xl animate-in zoom-in-95 duration-150 my-6">
              
              {/* Close Button */}
              <button
                type="button"
                onClick={() => setViewReceipt(null)}
                className="absolute top-4 right-4 p-2 rounded-xl bg-[var(--accent)] hover:bg-zinc-700 text-[var(--muted-foreground)] hover:text-white transition-all cursor-pointer z-20"
                title="Close receipt"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="mb-4 pr-10">
                <h3 className="text-sm font-bold text-white">Official Money Receipt Voucher</h3>
                <p className="text-[11px] text-[var(--muted-foreground)]">FDC Foundation computerized subscription deposit pad</p>
              </div>

              {/* Printable Wrapper */}
              <div className="overflow-x-auto max-h-[70vh] overflow-y-auto rounded-xl p-1 bg-zinc-200/50">
                <PrintableReceipt collection={viewReceipt} />
              </div>

              {/* Footer and Print Button */}
              <div className="pt-4 mt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <div className="text-[11px] text-[var(--muted-foreground)]">
                  Receipt Ref: <span className="font-mono text-emerald-400 font-bold">{viewReceipt.receiptNo}</span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all inline-flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Receipt Pad</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewReceipt(null)}
                    className="px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-zinc-700 text-[var(--foreground)]/80 text-xs font-medium transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Member Self-Payment Submission Modal */}
        {payModalOpen && (
          <PaymentSubmitModal
            isOpen={payModalOpen}
            onClose={() => setPayModalOpen(false)}
            memberId={myMember?.id || user?.id || ''}
            memberName={myMember?.name || user?.name || ''}
            defaultMonth={payModalMonth}
            defaultAmount={payModalAmount}
            defaultFine={payModalFine}
            unpaidMonths={myUnpaidDuesList.filter(item => !item.isPending).map(item => ({
              month: item.demand.month,
              fee: item.baseFee,
              fine: item.fine
            }))}
          />
        )}

      </div>
    </DashboardLayout>
  );
}
