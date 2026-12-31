'use client';

import React, { useState } from 'react';
import DashboardLayout from '../../components/dashboard-layout';
import { useStore } from '../../contexts/store-context';
import { useAuth } from '../../contexts/auth-context';
import { Collection, Member } from '../../types';
import { 
  Search, 
  DollarSign, 
  FileSpreadsheet, 
  Trash2, 
  Printer, 
  X,
  CreditCard,
  Percent,
  PlusCircle,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Building2,
  Check,
  ShieldCheck,
  PartyPopper,
  BadgeCheck
} from 'lucide-react';
import PrintableReceipt from '../../components/receipt';
import ExcelImportModal from '../../components/excel-import-modal';
import ConfirmModal from '../../components/confirm-modal';
import { PageSizeSelector, DataTablePagination, usePagination } from '../../components/pagination';

export default function CollectionsPage() {
  const { 
    members, 
    collections, 
    addCollection, 
    approveCollection, 
    rejectCollection, 
    importCollections, 
    deleteCollection, 
    dueDemands,
    stats,
    smsEnabled
  } = useStore();
  const { user, hasPermission } = useAuth();

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'rejected'>('all');

  // Form State
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [targetMonth, setTargetMonth] = useState('2026-07');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentType, setPaymentType] = useState<'cash' | 'bank' | 'bkash' | 'nagad' | 'rocket'>('cash');
  const [amount, setAmount] = useState(1000);
  const [lateFine, setLateFine] = useState(0);
  const [autoFineEnabled, setAutoFineEnabled] = useState(true);
  const [isAdvancePayment, setIsAdvancePayment] = useState(false);
  const [advanceMonthsCount, setAdvanceMonthsCount] = useState(3);
  const [transactionRef, setTransactionRef] = useState('');
  const [notes, setNotes] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [activeReceipt, setActiveReceipt] = useState<Collection | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [collectionToDelete, setCollectionToDelete] = useState<Collection | null>(null);

  // Approval confirmation modal state
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [pendingApprovalCol, setPendingApprovalCol] = useState<Collection | null>(null);
  const [approving, setApproving] = useState(false);

  // Reject confirmation modal state
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [pendingRejectCol, setPendingRejectCol] = useState<Collection | null>(null);
  const [rejectReason, setRejectReason] = useState('Incorrect amount or unverifiable transaction');
  const [rejecting, setRejecting] = useState(false);

  // Approval success popup state
  const [approvalSuccessOpen, setApprovalSuccessOpen] = useState(false);
  const [approvedCollection, setApprovedCollection] = useState<Collection | null>(null);

  const handleDelete = (col: Collection) => {
    setCollectionToDelete(col);
    setConfirmModalOpen(true);
  };

  const handleConfirmDelete = () => {
    if (collectionToDelete) {
      deleteCollection(collectionToDelete.id);
      setConfirmModalOpen(false);
      setCollectionToDelete(null);
    }
  };

  // Resolve logged-in member for member role — most specific first
  const myMember = React.useMemo(() => {
    if (!user) return null;
    // System roles do NOT have member profiles — only 'member' role users do
    if (['super_admin', 'president', 'treasurer', 'collector', 'auditor'].includes(user.role)) return null;
    if (user.memberId) {
      const found = members.find(m => m.id === user.memberId);
      if (found) return found;
    }
    const byId = members.find(m => m.id === user.id || m.id === user.id.replace('u-', 'm-'));
    if (byId) return byId;
    if (user.name) {
      const byName = members.find(m => m.name?.trim().toLowerCase() === user.name?.trim().toLowerCase());
      if (byName) return byName;
    }
    if (user.email) {
      const byEmail = members.find(m => m.email?.toLowerCase() === user.email?.toLowerCase());
      if (byEmail) return byEmail;
    }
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

  React.useEffect(() => {
    if (user?.role === 'member' && myMember?.id) {
      setSelectedMemberId(myMember.id);
    }
  }, [user, myMember]);

  // Compute unpaid due demands for currently selected member
  const effectiveMemberId = user?.role === 'member' ? (myMember?.id || selectedMemberId) : selectedMemberId;
  const selectedMemberUnpaidDues = React.useMemo(() => {
    if (!effectiveMemberId) return [];
    const member = members.find(m => m.id === effectiveMemberId) || myMember;
    if (!member) return [];

    const todayStr = paymentDate || new Date().toISOString().slice(0, 10);

    return dueDemands.map(demand => {
      const isPaid = collections.some(
        c => (c.memberId === effectiveMemberId || 
              (myMember && c.memberId === myMember.id) ||
              (user?.memberId && c.memberId === user.memberId) ||
              (user?.name && c.memberName?.toLowerCase() === user.name.toLowerCase())) && 
             c.month === demand.month && 
             c.status === 'paid'
      );
      if (isPaid) return null;

      const baseFee = demand.amountType === 'fixed' 
        ? (demand.fixedAmount || 1000) 
        : (member.monthlyFee || 1000);

      const cutoffDay = Number(demand.dueDate.split('-')[2] || 10);
      const payDay = Number(todayStr.split('-')[2] || 1);
      const isOverdue = todayStr > demand.dueDate || payDay > cutoffDay;
      const fine = isOverdue ? (demand.lateFine || 50) : 0;
      const totalPayable = baseFee + fine;

      return {
        demand,
        baseFee,
        fine,
        isOverdue,
        totalPayable
      };
    }).filter(Boolean) as {
      demand: typeof dueDemands[0];
      baseFee: number;
      fine: number;
      isOverdue: boolean;
      totalPayable: number;
    }[];
  }, [effectiveMemberId, members, myMember, collections, dueDemands, paymentDate, user]);

  // Handle member selection changes (Auto populate unpaid due months)
  const handleMemberChange = (id: string) => {
    setSelectedMemberId(id);
    const member = members.find(m => m.id === id);
    if (!member) return;

    // Find if member has unpaid dues
    const unpaid = dueDemands.filter(d => {
      return !collections.some(c => c.memberId === id && c.month === d.month && c.status === 'paid');
    }).sort((a, b) => a.month.localeCompare(b.month));

    if (unpaid.length > 0) {
      const oldestDue = unpaid[0];
      setTargetMonth(oldestDue.month);
      const fee = oldestDue.amountType === 'fixed' ? (oldestDue.fixedAmount || 1000) : member.monthlyFee;
      setAmount(fee);
      const day = new Date(paymentDate).getDate();
      setLateFine(day > 10 ? (oldestDue.lateFine || 50) : 0);
    } else {
      setAmount(member.monthlyFee);
      setLateFine(0);
    }
  };

  // Quick select a specific due month
  const handleSelectDueMonth = (dueItem: typeof selectedMemberUnpaidDues[0]) => {
    setTargetMonth(dueItem.demand.month);
    setAmount(dueItem.baseFee);
    setLateFine(dueItem.fine);
  };

  // Adjust late fine if payment date changes
  const handleDateChange = (date: string) => {
    setPaymentDate(date);
    if (effectiveMemberId && autoFineEnabled) {
      const paymentDay = new Date(date).getDate();
      const matchedDue = dueDemands.find(d => d.month === targetMonth);
      const cutoff = matchedDue ? Number(matchedDue.dueDate.split('-')[2] || 10) : 10;
      if (paymentDay > cutoff) {
        setLateFine(matchedDue?.lateFine || 50);
      } else {
        setLateFine(0);
      }
    }
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lines = text.split('\n');
      if (lines.length < 2) {
        alert('CSV file is empty or missing headers');
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
      const emailIdx = headers.findIndex(h => h.includes('email'));
      const phoneIdx = headers.findIndex(h => h.includes('phone'));
      const nameIdx = headers.findIndex(h => h.includes('name'));
      const amountIdx = headers.findIndex(h => h.includes('amount') || h.includes('fee'));
      const monthIdx = headers.findIndex(h => h.includes('month') || h.includes('period'));
      const typeIdx = headers.findIndex(h => h.includes('type') || h.includes('method') || h.includes('payment'));
      const fineIdx = headers.findIndex(h => h.includes('fine') || h.includes('penalty'));

      let importCount = 0;
      let failCount = 0;

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const cols = line.split(',').map(c => c.trim().replace(/^["']|["']$/g, ''));
        const memberEmail = emailIdx !== -1 && cols[emailIdx] ? cols[emailIdx] : '';
        const memberPhone = phoneIdx !== -1 && cols[phoneIdx] ? cols[phoneIdx] : '';
        const memberName = nameIdx !== -1 && cols[nameIdx] ? cols[nameIdx] : '';
        const amountVal = amountIdx !== -1 && cols[amountIdx] ? Number(cols[amountIdx]) : 0;
        const monthVal = monthIdx !== -1 && cols[monthIdx] ? cols[monthIdx] : '2026-07';
        const paymentTypeVal = typeIdx !== -1 && cols[typeIdx] && cols[typeIdx].toLowerCase().includes('bank') ? 'bank' : 'cash';
        const fineVal = fineIdx !== -1 && cols[fineIdx] ? Number(cols[fineIdx]) : 0;

        const member = members.find(m => 
          (memberEmail && m.email.toLowerCase() === memberEmail.toLowerCase()) ||
          (memberPhone && m.phone.replace(/[^0-9]/g, '').includes(memberPhone.replace(/[^0-9]/g, ''))) ||
          (memberName && m.name.toLowerCase() === memberName.toLowerCase())
        );

        if (member && amountVal > 0) {
          addCollection({
            memberId: member.id,
            memberName: member.name,
            amount: amountVal,
            month: monthVal,
            paymentType: paymentTypeVal,
            lateFine: fineVal,
            status: 'paid',
            collectedBy: user?.name || 'Treasurer'
          });
          importCount++;
        } else {
          failCount++;
        }
      }

      alert(`CSV Import Complete!\n\nSuccessfully imported: ${importCount} collections.\nFailed / skipped rows: ${failCount}.`);
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    const memId = user?.role === 'member' ? (myMember?.id || selectedMemberId) : selectedMemberId;
    if (!memId) {
      alert('Please select a member');
      return;
    }

    const member = members.find(m => m.id === memId) || myMember;
    if (!member) return;

    const isMemberRole = user?.role === 'member';
    const expectedPerMonth = member.monthlyFee || 1000;

    // Handle Advance Payment for multiple consecutive months
    if (isAdvancePayment) {
      const [startYear, startMonthNum] = targetMonth.split('-').map(Number);
      let firstColl: Collection | null = null;
      const perMonthAmount = Math.round(amount / advanceMonthsCount) || expectedPerMonth;

      for (let i = 0; i < advanceMonthsCount; i++) {
        const d = new Date(startYear, (startMonthNum - 1) + i, 1);
        const mStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const c = addCollection({
          memberId: member.id,
          memberName: member.name,
          amount: perMonthAmount,
          month: mStr,
          paymentType,
          lateFine: 0,
          date: paymentDate,
          status: isMemberRole ? 'pending' : 'paid',
          collectedBy: isMemberRole ? 'Member Submission' : (user?.name || 'Treasurer'),
          transactionRef: transactionRef.trim() || undefined,
          notes: notes.trim() ? `${notes.trim()} (অগ্রিম চাঁদা ${i + 1}/${advanceMonthsCount})` : `অগ্রিম চাঁদা (${i + 1}/${advanceMonthsCount})`,
          isAdvance: true,
          expectedAmount: expectedPerMonth,
          remainingDue: 0
        });
        if (i === 0) firstColl = c;
      }

      if (isMemberRole) {
        setSuccessMessage(`${advanceMonthsCount} মাসের মোট ${amount} টাকা অগ্রিম পেমেন্ট জমা দেওয়া হয়েছে! অনুমোদনের জন্য অপেক্ষমাণ।`);
        setTimeout(() => setSuccessMessage(''), 6000);
      } else if (firstColl) {
        setActiveReceipt(firstColl);
        setPrintOpen(true);
        setSelectedMemberId('');
      }

      setAmount(1000);
      setLateFine(0);
      setTransactionRef('');
      setNotes('');
      setIsAdvancePayment(false);
      return;
    }

    // Check duplicate payment for single month
    const alreadyPaid = collections.some(c => 
      c.memberId === memId && c.month === targetMonth && c.status === 'paid'
    );
    if (alreadyPaid) {
      if (!confirm(`Warning: ${member.name} has already paid subscription fees for ${targetMonth}. Record another payment?`)) {
        return;
      }
    }

    const isPartial = amount < expectedPerMonth;
    const remainingDue = isPartial ? expectedPerMonth - amount : 0;

    const coll = addCollection({
      memberId: member.id,
      memberName: member.name,
      amount,
      month: targetMonth,
      paymentType,
      lateFine,
      date: paymentDate,
      status: isMemberRole ? 'pending' : 'paid',
      collectedBy: isMemberRole ? 'Member Submission' : (user?.name || 'Treasurer'),
      transactionRef: transactionRef.trim() || undefined,
      notes: notes.trim() || undefined,
      isPartial,
      expectedAmount: expectedPerMonth,
      remainingDue
    });

    if (isMemberRole) {
      setSuccessMessage(`Payment of ${amount + lateFine} TK submitted successfully for ${targetMonth}! It is now pending Admin approval. Dues will remain pending until approved.`);
      setTimeout(() => setSuccessMessage(''), 6000);
    } else {
      setActiveReceipt(coll);
      setPrintOpen(true);
      setSelectedMemberId('');

      // Send Instant Email Receipt to Member if paid directly
      if (smsEnabled && member.email) {
        fetch('/api/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'collection_receipt',
            to: member.email,
            data: {
              memberName: member.name,
              receiptNo: coll.receiptNo,
              month: targetMonth,
              amount: amount + lateFine,
              paymentType,
              collectedBy: user?.name || 'Treasurer'
            }
          })
        }).catch(err => console.warn('Collection email notification error:', err));
      }
    }

    // Reset Form
    setAmount(1000);
    setLateFine(0);
    setTransactionRef('');
    setNotes('');
  };

  // Open approval confirmation modal
  const handleApprove = (col: Collection) => {
    setPendingApprovalCol(col);
    setApprovalModalOpen(true);
  };

  // Confirm and execute approval
  const handleConfirmApprove = async () => {
    if (!pendingApprovalCol) return;
    setApproving(true);
    const approverIdentity = user ? `${user.name} (${user.id || user.role})` : 'Admin';
    const success = await approveCollection(pendingApprovalCol.id, approverIdentity);
    setApproving(false);
    setApprovalModalOpen(false);
    if (success !== false) {
      // Find the updated collection to show in the success popup
      const updatedCol = {
        ...pendingApprovalCol,
        status: 'paid' as const,
        approvedBy: approverIdentity,
      };
      setApprovedCollection(updatedCol);
      setApprovalSuccessOpen(true);

      // Send Email Notification to member
      const member = members.find(m => m.id === pendingApprovalCol.memberId);
      if (smsEnabled && member?.email) {
        fetch('/api/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'approval',
            to: member.email,
            data: {
              memberName: member.name,
              receiptNo: pendingApprovalCol.receiptNo,
              month: pendingApprovalCol.month,
              amount: pendingApprovalCol.amount + (pendingApprovalCol.lateFine || 0),
              approvedBy: user?.name || 'Admin'
            }
          })
        }).catch(err => console.warn('Approval email notification failed:', err));

        // Send Web Push Notification to member phone
        fetch('/api/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: '✅ পেমেন্ট অনুমোদিত হয়েছে!',
            message: `${pendingApprovalCol.month} মাসের ${pendingApprovalCol.amount + (pendingApprovalCol.lateFine || 0)} টাকা পেমেন্ট এডমিন দ্বারা অনুমোদিত হয়েছে। রিসিট নং: ${pendingApprovalCol.receiptNo}`,
            targetUserId: pendingApprovalCol.memberId,
            url: '/members/profile',
          })
        }).catch(err => console.warn('Approval push notification error:', err));
      }
    }
    setPendingApprovalCol(null);
  };

  // Open reject modal
  const handleReject = (col: Collection) => {
    setPendingRejectCol(col);
    setRejectReason('Incorrect amount or unverifiable transaction');
    setRejectModalOpen(true);
  };

  // Confirm and execute rejection
  const handleConfirmReject = async () => {
    if (!pendingRejectCol) return;
    setRejecting(true);
    await rejectCollection(pendingRejectCol.id, rejectReason.trim() || 'Rejected by admin');
    setRejecting(false);
    setRejectModalOpen(false);

    // Send Rejection Email to member
    const member = members.find(m => m.id === pendingRejectCol.memberId);
    if (smsEnabled && member?.email) {
      fetch('/api/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'rejection',
          to: member.email,
          data: {
            memberName: member.name,
            month: pendingRejectCol.month,
            reason: rejectReason.trim() || 'Rejected by admin'
          }
        })
      }).catch(err => console.warn('Rejection email notification failed:', err));
    }

    setPendingRejectCol(null);
  };

  // Filter collections
  const filteredCollections = collections.filter(c => {
    if (user?.role === 'member') {
      const isMine = 
        (myMember && c.memberId === myMember.id) ||
        (user?.memberId && c.memberId === user.memberId) ||
        (user?.id && (c.memberId === user.id || c.memberId === user.id.replace('u-', 'm-'))) ||
        (myMember?.name && c.memberName?.toLowerCase() === myMember.name.toLowerCase()) ||
        (user?.name && c.memberName?.toLowerCase() === user.name.toLowerCase());
      if (!isMine) return false;
    }
    const matchesSearch = c.memberName.toLowerCase().includes(searchQuery.toLowerCase()) || c.receiptNo.includes(searchQuery);
    const matchesMonth = monthFilter === 'all' || c.month === monthFilter;
    const matchesType = paymentTypeFilter === 'all' || c.paymentType === paymentTypeFilter;
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesMonth && matchesType && matchesStatus;
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems,
    paginatedItems: paginatedCollections,
  } = usePagination(filteredCollections, 25);

  const pendingCount = collections.filter(c => c.status === 'pending').length;
  const totalReceived = filteredCollections.filter(c => c.status === 'paid').reduce((sum, c) => sum + c.amount, 0);
  const totalFines = filteredCollections.filter(c => c.status === 'paid').reduce((sum, c) => sum + c.lateFine, 0);
  const canApprove = hasPermission('collections', 'approve');

  return (
    <DashboardLayout>
      <div className="space-y-6">

        {/* ========================================================================= */}
        {/* REQUIREMENT 2: OVERALL COLLECTION & DUE VISIBLE TO ALL USERS */}
        {/* ========================================================================= */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-emerald-600/10 border border-indigo-500/20">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <Building2 className="w-4 h-4 text-indigo-400" />
              <span className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wider">Overall Foundation Status (সার্বিক আদায় ও বকেয়া)</span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/20">
              Visible to All Users
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {/* Card 1: Overall Collection */}
            <div className="p-3 rounded-xl bg-[var(--card)]/90 border border-[var(--border)]">
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-bold block">Overall Total Collections</span>
              <p className="text-lg md:text-xl font-black text-emerald-400 mt-1">{stats.totalCollection.toLocaleString()} TK</p>
              <span className="text-[9px] text-[var(--muted-foreground)]/70">Verified & approved payments</span>
            </div>

            {/* Card 2: Overall Dues */}
            <div className="p-3 rounded-xl bg-[var(--card)]/90 border border-[var(--border)]">
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-bold block">Overall Total Dues</span>
              <p className="text-lg md:text-xl font-black text-amber-400 mt-1">{stats.dueCollection.toLocaleString()} TK</p>
              <span className="text-[9px] text-[var(--muted-foreground)]/70">Across all active members</span>
            </div>

            {/* Card 3: Filtered Received */}
            <div className="p-3 rounded-xl bg-[var(--card)]/90 border border-[var(--border)]">
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-bold block">
                {user?.role === 'member' ? 'My Paid Collections' : 'Filtered Collection'}
              </span>
              <p className="text-lg md:text-xl font-black text-white mt-1">{totalReceived.toLocaleString()} TK</p>
              <span className="text-[9px] text-[var(--muted-foreground)]/70">{filteredCollections.filter(c => c.status === 'paid').length} verified receipts</span>
            </div>

            {/* Card 4: Pending Approvals */}
            <div className={`p-3 rounded-xl bg-[var(--card)]/90 border ${pendingCount > 0 ? 'border-amber-500/40 bg-amber-500/5' : 'border-[var(--border)]'}`}>
              <span className="text-[10px] text-amber-400 uppercase font-bold block">Pending Admin Review</span>
              <p className="text-lg md:text-xl font-black text-amber-400 mt-1">{pendingCount} Submissions</p>
              <span className="text-[9px] text-[var(--muted-foreground)]/70">Awaiting admin verification</span>
            </div>
          </div>
        </div>

        {/* Success Alert */}
        {successMessage && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center space-x-2 animate-fade-in-up">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* ---------------- TWO COLUMN GRID ---------------- */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left Column: Record payment form */}
          <div className="glass-panel p-5 rounded-2xl h-fit">
            <div className="flex items-center space-x-2 mb-4">
              <PlusCircle className="w-4.5 h-4.5 text-indigo-400" />
              <h3 className="text-xs font-bold text-[var(--card-foreground)]">Record Subscription Fees</h3>
            </div>

            {user?.role === 'member' ? (
              /* MEMBER PAYMENT SUBMISSION FORM */
              <form onSubmit={handlePay} className="space-y-4 text-xs">
                
                {/* Member locked profile */}
                <div className="p-3 bg-[var(--secondary)] rounded-xl border border-[var(--border)] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-semibold block">Member Name</span>
                    <span className="font-bold text-[var(--foreground)] text-xs">{myMember?.name || user?.name}</span>
                  </div>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--accent)] text-[var(--foreground)]">
                    {myMember?.id || user?.id}
                  </span>
                </div>

                {/* Unpaid dues notice */}
                {selectedMemberUnpaidDues.length > 0 && (
                  <div className="p-3 bg-[var(--background)]/80 border border-[var(--border)] rounded-xl space-y-2">
                    <span className="text-[11px] font-bold text-[var(--foreground)]/80 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-400" />
                      Unpaid Dues ({selectedMemberUnpaidDues.length} Month{selectedMemberUnpaidDues.length !== 1 ? 's' : ''})
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {selectedMemberUnpaidDues.map((item) => {
                        const isSelected = targetMonth === item.demand.month;
                        return (
                          <button
                            key={item.demand.id || item.demand.month}
                            type="button"
                            onClick={() => handleSelectDueMonth(item)}
                            className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200 ring-1 ring-indigo-500'
                                : 'bg-[var(--secondary)]/70 border-[var(--border)] text-[var(--foreground)]/80 hover:border-indigo-500/50'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs">{item.demand.month}</span>
                              <span className="text-[10px] font-semibold">{item.baseFee} TK</span>
                            </div>
                            {item.fine > 0 && (
                              <span className="text-rose-400 font-bold text-[9px] block mt-0.5">+{item.fine} TK Fine</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Billing Month & Payment Date */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Billing Month *</label>
                    {selectedMemberUnpaidDues.length > 0 ? (
                      <select
                        value={targetMonth}
                        onChange={(e) => {
                          const chosen = e.target.value;
                          setTargetMonth(chosen);
                          const matched = selectedMemberUnpaidDues.find(d => d.demand.month === chosen);
                          if (matched) handleSelectDueMonth(matched);
                        }}
                        className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--foreground)] focus:outline-none focus:border-indigo-500 font-medium"
                      >
                        {selectedMemberUnpaidDues.map((d) => (
                          <option key={d.demand.month} value={d.demand.month}>
                            {d.demand.month} — {d.baseFee} TK {d.fine > 0 ? `(+${d.fine} TK)` : ''}
                          </option>
                        ))}
                        {!selectedMemberUnpaidDues.some(d => d.demand.month === targetMonth) && (
                          <option value={targetMonth}>{targetMonth} (Selected)</option>
                        )}
                      </select>
                    ) : (
                      <input
                        type="month"
                        required
                        value={targetMonth}
                        onChange={(e) => setTargetMonth(e.target.value)}
                        className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--foreground)] focus:outline-none focus:border-indigo-500"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Payment Date *</label>
                    <input
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--foreground)] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Advance Payment Option */}
                <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center space-x-2 cursor-pointer text-xs font-bold text-purple-300">
                      <input
                        type="checkbox"
                        checked={isAdvancePayment}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setIsAdvancePayment(checked);
                          const mem = members.find(m => m.id === effectiveMemberId) || myMember;
                          const monthly = mem?.monthlyFee || 1000;
                          if (checked) {
                            setAmount(advanceMonthsCount * monthly);
                            setLateFine(0);
                          } else {
                            setAmount(monthly);
                          }
                        }}
                        className="rounded border-purple-500 text-purple-600 focus:ring-purple-500 w-4 h-4 cursor-pointer"
                      />
                      <span>অগ্রিম চাঁদা জমা (Advance Payment)</span>
                    </label>
                    {isAdvancePayment && (
                      <span className="text-[10px] text-purple-400 font-semibold">
                        {advanceMonthsCount} মাসের জন্য
                      </span>
                    )}
                  </div>

                  {isAdvancePayment && (
                    <div className="flex items-center space-x-2 pt-1">
                      <span className="text-[11px] text-zinc-300">কত মাসের চাঁদা?</span>
                      <div className="flex items-center space-x-1">
                        {[2, 3, 6, 12].map((mNum) => (
                          <button
                            key={mNum}
                            type="button"
                            onClick={() => {
                              setAdvanceMonthsCount(mNum);
                              const mem = members.find(m => m.id === effectiveMemberId) || myMember;
                              setAmount(mNum * (mem?.monthlyFee || 1000));
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              advanceMonthsCount === mNum
                                ? 'bg-purple-600 text-white shadow-sm'
                                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                            }`}
                          >
                            {mNum} মাস
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Amount & Fine */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Amount (TK) *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={amount}
                      onChange={(e) => setAmount(Number(e.target.value))}
                      className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--card-foreground)] font-bold focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Late Fine (TK)</label>
                    <input
                      type="number"
                      min="0"
                      value={lateFine}
                      onChange={(e) => setLateFine(Number(e.target.value))}
                      className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--card-foreground)] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Partial Payment Notice */}
                {!isAdvancePayment && amount > 0 && amount < ((members.find(m => m.id === effectiveMemberId) || myMember)?.monthlyFee || 1000) && (
                  <p className="text-[11px] text-amber-400 font-medium bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20">
                    ⚠️ আংশিক চাঁদা (Partial Payment): নির্ধারিত ফি ৳{((members.find(m => m.id === effectiveMemberId) || myMember)?.monthlyFee || 1000)}। বাকি থাকবে <strong className="text-amber-300">৳{(((members.find(m => m.id === effectiveMemberId) || myMember)?.monthlyFee || 1000) - amount)}</strong>।
                  </p>
                )}

                {/* Payment Channel */}
                <div>
                  <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Payment Method (মাধ্যম) *</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { key: 'bkash', label: 'bKash' },
                      { key: 'nagad', label: 'Nagad' },
                      { key: 'rocket', label: 'Rocket (DBBL)' },
                      { key: 'bank', label: 'Bank' },
                      { key: 'cash', label: 'Cash' }
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setPaymentType(item.key as any)}
                        className={`p-2 rounded-lg border text-center font-bold text-[11px] transition-all cursor-pointer ${
                          paymentType === item.key 
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-400 ring-1 ring-indigo-500' 
                            : 'border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* TrxID / Slip No */}
                <div>
                  <label className="block text-[var(--muted-foreground)] font-semibold mb-1">TrxID / Reference Note</label>
                  <input
                    type="text"
                    placeholder="e.g. TrxID: 9J4728KA or Bank Slip No"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2 text-[var(--foreground)] focus:outline-none focus:border-indigo-500 font-mono text-[11px]"
                  />
                </div>

                {/* Warning notice: Pending approval */}
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded-xl space-y-1">
                  <div className="flex items-center space-x-1.5 font-bold text-[11px]">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>অপেক্ষমান (Pending) নিয়মাবলী:</span>
                  </div>
                  <p className="text-[10px] leading-relaxed text-[var(--muted-foreground)]">
                    টাকা জমা দেওয়ার পর এটি আপনার অ্যাকাউন্টে <strong>Pending</strong> দেখাবে। <strong>Admin অনুমোদন (Approve) করার পর বকেয়া পরিশোধ গণ্য হবে।</strong>
                  </p>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold rounded-lg shadow-md shadow-indigo-600/20 transition-all cursor-pointer text-center"
                >
                  Submit Payment for Approval ({amount + lateFine} TK)
                </button>

              </form>
            ) : hasPermission('collections', 'create') ? (
              /* ADMIN DIRECT COLLECTION ENTRY FORM */
              <form onSubmit={handlePay} className="space-y-4 text-xs">
                
                <div>
                  <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Select Member *</label>
                  <select
                    required
                    value={selectedMemberId}
                    onChange={(e) => handleMemberChange(e.target.value)}
                    className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--foreground)]/80 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="">-- Choose Member Profile --</option>
                    {members
                      .filter(m => m.status === 'active')
                      .map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))
                    }
                  </select>
                </div>

                {selectedMemberId && selectedMemberUnpaidDues.length > 0 && (
                  <div className="p-3 bg-[var(--background)]/80 border border-[var(--border)]/80 rounded-xl space-y-2">
                    <span className="text-[11px] font-bold text-[var(--foreground)]/80 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-400" />
                      Pending Dues ({selectedMemberUnpaidDues.length} Month{selectedMemberUnpaidDues.length !== 1 ? 's' : ''})
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {selectedMemberUnpaidDues.map((item) => {
                        const isSelected = targetMonth === item.demand.month;
                        return (
                          <button
                            key={item.demand.id || item.demand.month}
                            type="button"
                            onClick={() => handleSelectDueMonth(item)}
                            className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200 ring-1 ring-indigo-500'
                                : 'bg-[var(--secondary)]/70 border-[var(--border)] text-[var(--foreground)]/80 hover:border-indigo-500/50'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs">{item.demand.month}</span>
                              <span className="text-[10px] font-semibold">{item.baseFee} TK</span>
                            </div>
                            {item.fine > 0 && (
                              <span className="text-rose-400 font-bold text-[9px] block mt-0.5">+{item.fine} TK Fine</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Billing Month *</label>
                    <input
                      type="month"
                      required
                      value={targetMonth}
                      onChange={(e) => setTargetMonth(e.target.value)}
                      className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--foreground)] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Payment Date *</label>
                    <input
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--foreground)] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Amount (TK) *</label>
                    <input
                      type="number"
                      required
                      value={amount}
                      onChange={(e) => setAmount(Number(e.target.value))}
                      className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--card-foreground)] focus:outline-none focus:border-indigo-500 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Late Fine (TK)</label>
                    <input
                      type="number"
                      value={lateFine}
                      onChange={(e) => setLateFine(Number(e.target.value))}
                      className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 text-[var(--card-foreground)] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[var(--muted-foreground)] font-semibold mb-1">Payment Method</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentType('cash')}
                      className={`p-2.5 rounded-lg border text-center transition-all ${
                        paymentType === 'cash' 
                          ? 'border-indigo-500 bg-indigo-500/10 text-indigo-400 font-bold' 
                          : 'border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)]'
                      }`}
                    >
                      Cash in Hand
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentType('bank')}
                      className={`p-2.5 rounded-lg border text-center transition-all ${
                        paymentType === 'bank' 
                          ? 'border-indigo-500 bg-indigo-500/10 text-indigo-400 font-bold' 
                          : 'border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)]'
                      }`}
                    >
                      Bank Book
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold rounded-lg shadow-md shadow-indigo-600/10 transition-all cursor-pointer text-center"
                >
                  Pay & Generate Receipt
                </button>

              </form>
            ) : (
              <div className="p-4 bg-[var(--background)] text-[var(--muted-foreground)]/70 rounded-lg text-center">
                Your role does not have permission to record collections.
              </div>
            )}
          </div>

          {/* Right Column: Collections directory logs */}
          <div className="glass-panel p-5 rounded-2xl lg:col-span-2">
            
            {/* Filter headers */}
            <div className="flex flex-col space-y-3 mb-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <h3 className="text-xs font-bold text-[var(--card-foreground)]">Collections History Log</h3>
                  {pendingCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      {pendingCount} Pending Approval
                    </span>
                  )}
                </div>
                
                {hasPermission('collections', 'create') && user?.role !== 'member' && (
                  <button
                    onClick={() => setImportModalOpen(true)}
                    className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border border-emerald-500/20 text-[11px] font-bold rounded-xl cursor-pointer shadow-sm transition-all"
                    title="Import collections via Excel"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Import Excel</span>
                  </button>
                )}
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                
                {/* Search bar */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted-foreground)]/70" />
                  <input
                    type="text"
                    placeholder="Search receipt, member..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-[var(--background)] border border-[var(--border)] rounded-lg text-[11px] text-[var(--card-foreground)] placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="bg-[var(--background)] border border-[var(--border)] rounded-lg px-2 py-1.5 text-[11px] text-[var(--foreground)] focus:outline-none font-medium"
                >
                  <option value="all">All Statuses</option>
                  <option value="paid">✓ Verified (Paid)</option>
                  <option value="pending">⏳ Pending Approval</option>
                  <option value="rejected">✕ Rejected</option>
                </select>

                {/* Billing Month Filter */}
                <select
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="bg-[var(--background)] border border-[var(--border)] rounded-lg px-2 py-1.5 text-[11px] text-[var(--foreground)]/80 focus:outline-none"
                >
                  <option value="all">All Months</option>
                  {dueDemands.map(d => (
                    <option key={d.month} value={d.month}>{d.month}</option>
                  ))}
                  <option value="2026-05">2026-05</option>
                  <option value="2026-06">2026-06</option>
                  <option value="2026-07">2026-07</option>
                </select>

                {/* Cash/Bank Channel Filter */}
                <select
                  value={paymentTypeFilter}
                  onChange={(e) => setPaymentTypeFilter(e.target.value)}
                  className="bg-[var(--background)] border border-[var(--border)] rounded-lg px-2 py-1.5 text-[11px] text-[var(--foreground)]/80 focus:outline-none"
                >
                  <option value="all">All Methods</option>
                  <option value="cash">Cash in Hand</option>
                  <option value="bank">Bank Book</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket (DBBL)</option>
                </select>

              </div>
            </div>

            {/* Top Table Control: Page Size Selector */}
            <div className="flex items-center justify-between pb-3">
              <PageSizeSelector pageSize={pageSize} onPageSizeChange={setPageSize} options={[10, 25, 50, 100]} />
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Total: <strong className="text-[var(--foreground)]">{filteredCollections.length}</strong> records
              </span>
            </div>

            {/* Invoices listings */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                    <th className="pb-2 font-semibold w-12 text-center">SL</th>
                    <th className="pb-2 font-semibold">Receipt No</th>
                    <th className="pb-2 font-semibold">Member</th>
                    <th className="pb-2 font-semibold text-center">Month</th>
                    <th className="pb-2 font-semibold text-right">Amount</th>
                    <th className="pb-2 font-semibold text-center">Status</th>
                    <th className="pb-2 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {paginatedCollections.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[var(--muted-foreground)]/70">No collections matched filters</td>
                    </tr>
                  ) : (
                    paginatedCollections.map((col, idx) => {
                      const serialNo = pageSize === -1 ? idx + 1 : (currentPage - 1) * pageSize + idx + 1;
                      const grandTotal = col.amount + (col.lateFine || 0);
                      const isPending = col.status === 'pending';
                      const isPaid = col.status === 'paid';
                      return (
                        <tr key={col.id} className="hover:bg-[var(--secondary)]/30 transition-colors">
                          <td className="py-2.5 text-center font-mono text-[11px] text-[var(--muted-foreground)] font-bold">
                            {serialNo}
                          </td>
                          <td className="py-2.5 font-medium text-[var(--foreground)]">
                            <span className="font-mono">{col.receiptNo}</span>
                            {col.transactionRef && (
                              <span className="block text-[9px] text-indigo-400 font-mono">Ref: {col.transactionRef}</span>
                            )}
                          </td>
                          <td className="py-2.5">
                            <p className="font-bold text-[var(--card-foreground)]">{col.memberName}</p>
                            <p className="text-[9px] text-[var(--muted-foreground)]/70">
                              {col.date} • <span className="uppercase">{col.paymentType}</span>
                            </p>
                          </td>
                          <td className="py-2.5 text-center">
                            <span className="text-indigo-400 font-semibold">{col.month}</span>
                            {col.isAdvance && (
                              <span className="block mt-0.5 text-[9px] font-extrabold text-purple-400 bg-purple-500/10 px-1 py-0.2 rounded border border-purple-500/20">
                                অগ্রিম
                              </span>
                            )}
                            {col.isPartial && (
                              <span className="block mt-0.5 text-[9px] font-extrabold text-amber-400 bg-amber-500/10 px-1 py-0.2 rounded border border-amber-500/20">
                                আংশিক (বাকি ৳{col.remainingDue})
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-right">
                            <p className={`font-bold ${isPending ? 'text-amber-400' : 'text-emerald-400'}`}>
                              {grandTotal.toLocaleString()} TK
                            </p>
                            {col.lateFine > 0 && <p className="text-[8px] text-rose-400">Fine: {col.lateFine} TK</p>}
                          </td>
                          
                          {/* Status Badge */}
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
                                <XCircle className="w-2.5 h-2.5" />
                                <span>REJECTED</span>
                              </span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-2.5 text-right">
                            <div className="flex items-center justify-end space-x-1">
                              
                              {/* Admin Approve & Reject Buttons for Pending */}
                              {isPending && canApprove && (
                                <>
                                  <button
                                    onClick={() => handleApprove(col)}
                                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold inline-flex items-center space-x-1 transition-all cursor-pointer shadow-sm"
                                    title="Approve this payment submission"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Approve</span>
                                  </button>
                                  <button
                                    onClick={() => handleReject(col)}
                                    className="p-1 text-rose-400 hover:bg-rose-500/10 rounded transition-all cursor-pointer"
                                    title="Reject payment"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}

                              {isPaid && hasPermission('collections', 'print') && (
                                <button
                                  onClick={() => {
                                    setActiveReceipt(col);
                                    setPrintOpen(true);
                                  }}
                                  className="p-1 text-indigo-400 hover:text-indigo-300 hover:bg-[var(--muted)] rounded cursor-pointer"
                                  title="Print Receipt"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {hasPermission('collections', 'delete') && user?.role !== 'member' && (
                                <button
                                  onClick={() => handleDelete(col)}
                                  className="p-1 text-[var(--muted-foreground)]/70 hover:text-rose-400 hover:bg-[var(--muted)] rounded cursor-pointer"
                                  title="Delete Receipt & Reverse Entry"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}

                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Table Controls: Pagination */}
            <DataTablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />

          </div>

        </div>

        {/* ---------------- MODAL: PRINT RECEIPT ---------------- */}
        {printOpen && activeReceipt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
            <div className="bg-[var(--secondary)] border border-[var(--border)] rounded-3xl w-full max-w-2xl shadow-2xl p-4 sm:p-6 relative animate-fade-in-up no-print my-6">
              <button 
                onClick={() => setPrintOpen(false)}
                className="absolute top-4 right-4 p-2 text-[var(--muted-foreground)] hover:text-white rounded-xl hover:bg-[var(--accent)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="mb-4 pr-10">
                <h3 className="text-sm font-bold text-[var(--card-foreground)]">Official Money Receipt Voucher</h3>
                <p className="text-[11px] text-[var(--muted-foreground)]/70">FDC Foundation computerized subscription deposit pad</p>
              </div>

              {/* Printable Wrapper */}
              <div className="bg-[var(--background)] p-4 border border-[var(--border)] rounded-xl">
                <PrintableReceipt collection={activeReceipt} />
              </div>

              <div className="flex items-center justify-end space-x-2 mt-4 pt-3 border-t border-[var(--border)]">
                <button
                  onClick={() => setPrintOpen(false)}
                  className="px-4 py-1.5 bg-[var(--accent)] hover:bg-zinc-700 text-[var(--card-foreground)] hover:text-white border border-[var(--border)] text-xs rounded-lg font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => window.print()}
                  className="flex items-center space-x-1 px-4.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-lg shadow-md shadow-indigo-600/10 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Send to Printer</span>
                </button>
              </div>
            </div>
            
            {/* Real Print Only view in DOM */}
            <div className="print-only fixed inset-0 bg-white text-black p-8 z-50">
              <PrintableReceipt collection={activeReceipt} />
            </div>
          </div>
        )}

        {/* Excel Import Modal */}
        <ExcelImportModal
          isOpen={importModalOpen}
          type="collections"
          title="Import Collections via Excel"
          onClose={() => setImportModalOpen(false)}
          onImportSuccess={async (rows) => {
            await importCollections(rows);
          }}
        />

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={confirmModalOpen}
          title="Delete Collection Invoice"
          message={`Are you sure you want to delete receipt "${collectionToDelete?.receiptNo}" for ${collectionToDelete?.memberName} (${collectionToDelete?.amount} TK)? The associated ledger entry will be reverted.`}
          confirmText="Delete & Reverse"
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setConfirmModalOpen(false);
            setCollectionToDelete(null);
          }}
        />

        {/* ============================================================ */}
        {/* APPROVAL CONFIRMATION MODAL                                  */}
        {/* ============================================================ */}
        {approvalModalOpen && pendingApprovalCol && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-fade-in-up">
              
              {/* Header */}
              <div className="bg-gradient-to-r from-emerald-600/20 to-emerald-500/10 border-b border-emerald-500/20 p-5 flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--foreground)]">Approve Payment</h3>
                  <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">এই পেমেন্ট অনুমোদন করুন</p>
                </div>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4">
                {/* Payment Info */}
                <div className="rounded-xl bg-[var(--secondary)] border border-[var(--border)] p-4 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Member Name</span>
                    <span className="text-xs font-bold text-[var(--foreground)]">{pendingApprovalCol.memberName}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Receipt No</span>
                    <span className="text-xs font-mono text-indigo-400">{pendingApprovalCol.receiptNo}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Billing Month</span>
                    <span className="text-xs font-semibold text-[var(--foreground)]">{pendingApprovalCol.month}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Payment Method</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--accent)] text-[var(--foreground)]/80 uppercase font-mono">{pendingApprovalCol.paymentType}</span>
                  </div>
                  {pendingApprovalCol.transactionRef && (
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Ref / TrxID</span>
                      <span className="text-xs font-mono text-indigo-400">{pendingApprovalCol.transactionRef}</span>
                    </div>
                  )}
                  <div className="border-t border-[var(--border)] pt-2.5 flex justify-between items-center">
                    <span className="text-xs font-bold text-[var(--muted-foreground)]">Total Amount</span>
                    <span className="text-lg font-black text-emerald-400">
                      {(pendingApprovalCol.amount + (pendingApprovalCol.lateFine || 0)).toLocaleString()} TK
                    </span>
                  </div>
                  {(pendingApprovalCol.lateFine || 0) > 0 && (
                    <p className="text-[10px] text-rose-400 text-right">
                      (Base: {pendingApprovalCol.amount} TK + Fine: {pendingApprovalCol.lateFine} TK)
                    </p>
                  )}
                </div>

                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                  <p className="text-[11px] text-emerald-300 leading-relaxed">
                    <strong>Approve</strong> করলে এই সদস্যের <strong>{pendingApprovalCol.month}</strong> মাসের বকেয়া পরিশোধ হয়েছে বলে গণ্য হবে এবং তাদের প্রোফাইলে আপডেট হবে।
                  </p>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="border-t border-[var(--border)] p-4 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setApprovalModalOpen(false);
                    setPendingApprovalCol(null);
                  }}
                  disabled={approving}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] hover:bg-[var(--muted)] text-[var(--foreground)] border border-[var(--border)] transition-all disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmApprove}
                  disabled={approving}
                  className="px-5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50 cursor-pointer inline-flex items-center space-x-1.5"
                >
                  {approving ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Approving...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Approve Payment</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* REJECT CONFIRMATION MODAL                                    */}
        {/* ============================================================ */}
        {rejectModalOpen && pendingRejectCol && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-fade-in-up">
              
              {/* Header */}
              <div className="bg-gradient-to-r from-rose-600/20 to-rose-500/10 border-b border-rose-500/20 p-5 flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--foreground)]">Reject Payment</h3>
                  <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">পেমেন্ট বাতিল করুন</p>
                </div>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4">
                <div className="rounded-xl bg-[var(--secondary)] border border-[var(--border)] p-4 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)]">Member</span>
                    <span className="text-xs font-bold text-[var(--foreground)]">{pendingRejectCol.memberName}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)]">Month</span>
                    <span className="text-xs font-semibold text-[var(--foreground)]">{pendingRejectCol.month}</span>
                  </div>
                  <div className="flex justify-between items-center border-t border-[var(--border)] pt-2">
                    <span className="text-xs font-bold text-[var(--muted-foreground)]">Amount</span>
                    <span className="text-sm font-black text-rose-400">
                      {(pendingRejectCol.amount + (pendingRejectCol.lateFine || 0)).toLocaleString()} TK
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted-foreground)] mb-1.5">
                    Rejection Reason <span className="text-rose-400">*</span>
                  </label>
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    rows={3}
                    className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-3 text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-rose-500 resize-none"
                    placeholder="কারণ লিখুন..."
                  />
                </div>

                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl">
                  <p className="text-[11px] text-rose-300 leading-relaxed">
                    Reject করলে সদস্যের submission বাতিল হবে এবং তাদের নিজস্ব পেমেন্ট হিস্ট্রিতে <strong>Rejected</strong> দেখাবে।
                  </p>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="border-t border-[var(--border)] p-4 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setRejectModalOpen(false);
                    setPendingRejectCol(null);
                  }}
                  disabled={rejecting}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] hover:bg-[var(--muted)] text-[var(--foreground)] border border-[var(--border)] transition-all disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReject}
                  disabled={rejecting || !rejectReason.trim()}
                  className="px-5 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/20 transition-all disabled:opacity-50 cursor-pointer inline-flex items-center space-x-1.5"
                >
                  {rejecting ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Rejecting...</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject Payment</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* APPROVAL SUCCESS POPUP                                       */}
        {/* ============================================================ */}
        {approvalSuccessOpen && approvedCollection && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="bg-[var(--card)] border border-emerald-500/30 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-fade-in-up">
              
              {/* Celebration Header */}
              <div className="relative bg-gradient-to-b from-emerald-600/25 via-emerald-500/10 to-transparent p-8 text-center">
                {/* Animated success icon */}
                <div className="w-20 h-20 mx-auto rounded-full bg-emerald-500/20 border-2 border-emerald-500/40 flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/30 border border-emerald-400/50 flex items-center justify-center">
                    <BadgeCheck className="w-8 h-8 text-emerald-400" />
                  </div>
                </div>
                <h2 className="text-lg font-black text-[var(--foreground)]">Payment Approved! ✓</h2>
                <p className="text-sm text-emerald-400 font-semibold mt-1">পেমেন্ট সফলভাবে অনুমোদিত হয়েছে</p>
              </div>

              {/* Receipt Summary */}
              <div className="px-6 pb-2 space-y-3">
                <div className="rounded-xl bg-gradient-to-r from-emerald-500/10 to-[var(--secondary)] border border-emerald-500/20 p-4 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Member</span>
                    <span className="text-xs font-bold text-[var(--foreground)]">{approvedCollection.memberName}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Receipt No</span>
                    <span className="text-xs font-mono text-indigo-400 font-bold">{approvedCollection.receiptNo}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Month</span>
                    <span className="text-xs font-semibold text-[var(--foreground)]">{approvedCollection.month}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] text-[var(--muted-foreground)] font-medium">Approved By</span>
                    <span className="text-xs font-semibold text-emerald-400">{user?.name || 'Admin'}</span>
                  </div>
                  <div className="border-t border-emerald-500/20 pt-2.5 flex justify-between items-center">
                    <span className="text-sm font-bold text-[var(--foreground)]">Total Collected</span>
                    <span className="text-xl font-black text-emerald-400">
                      {(approvedCollection.amount + (approvedCollection.lateFine || 0)).toLocaleString()} TK
                    </span>
                  </div>
                </div>

                <p className="text-center text-[11px] text-[var(--muted-foreground)] pb-1">
                  সদস্যের প্রোফাইল ও অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে আপডেট হয়েছে।
                </p>
              </div>

              {/* Actions */}
              <div className="border-t border-[var(--border)] p-4 flex items-center space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setApprovalSuccessOpen(false);
                    setApprovedCollection(null);
                  }}
                  className="flex-1 py-2.5 text-xs font-semibold rounded-xl bg-[var(--accent)] hover:bg-[var(--muted)] text-[var(--foreground)] border border-[var(--border)] transition-all cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveReceipt(approvedCollection);
                    setPrintOpen(true);
                    setApprovalSuccessOpen(false);
                    setApprovedCollection(null);
                  }}
                  className="flex-1 py-2.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer inline-flex items-center justify-center space-x-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Receipt</span>
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </DashboardLayout>
  );
}
