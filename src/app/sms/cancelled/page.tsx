'use client';

import React, { useMemo, useState } from 'react';
import DashboardLayout from '../../../components/dashboard-layout';
import SmsHeaderNav from '../../../components/sms-header-nav';
import { useStore } from '../../../contexts/store-context';
import { useAuth } from '../../../contexts/auth-context';
import {
  Ban,
  Search,
  RotateCcw,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldAlert,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';

export default function SmsCancelledPage() {
  const { user } = useAuth();
  const {
    notifications,
    members,
    restoreCancelledNotification,
    smsEnabled,
  } = useStore();

  const canManageSms =
    user?.role === 'super_admin' ||
    user?.role === 'president' ||
    user?.role === 'treasurer' ||
    user?.role === 'collector';

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  const showToast = (text: string, kind: 'success' | 'error' = 'success') => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 4000);
  };

  const cancelledList = useMemo(() => {
    return notifications.filter((n) => n.smsStatus === 'cancelled');
  }, [notifications]);

  const filtered = useMemo(() => {
    return cancelledList.filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const recipient =
          n.userId === 'all'
            ? 'all members'
            : (members.find((m) => m.id === n.userId)?.name || n.userId || '').toLowerCase();
        return (
          n.title.toLowerCase().includes(q) ||
          n.message.toLowerCase().includes(q) ||
          recipient.includes(q) ||
          (n.cancelReason || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [cancelledList, categoryFilter, searchQuery, members]);

  const todayStr = new Date().toISOString().split('T')[0];
  const cancelledToday = cancelledList.filter(
    (n) => (n.cancelledAt || n.date || '').startsWith(todayStr)
  ).length;

  const handleRestore = async (id: string) => {
    if (!smsEnabled) {
      showToast('SMS & Notification System is currently OFF. Turn it ON to restore and resend.', 'error');
      return;
    }
    setRestoringId(id);
    try {
      const ok = await restoreCancelledNotification(id);
      if (ok) {
        showToast('Cancelled SMS restored and resent successfully!');
      } else {
        showToast('Failed to restore SMS.', 'error');
      }
    } finally {
      setRestoringId(null);
    }
  };

  const handleExport = () => {
    const rows = filtered.map((n, idx) => ({
      SL: idx + 1,
      Date: n.date,
      Recipient:
        n.userId === 'all'
          ? 'All Members'
          : members.find((m) => m.id === n.userId)?.name || n.userId || 'System',
      Category: n.category || 'general',
      Title: n.title,
      Message: n.message,
      'Cancel Reason': n.cancelReason || '-',
      'Cancelled By': n.cancelledBy || '-',
      'Cancelled At': n.cancelledAt ? new Date(n.cancelledAt).toLocaleString() : '-',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cancelled_SMS');
    XLSX.writeFile(wb, `FDC_Cancelled_SMS_${todayStr}.xlsx`);
  };

  if (!canManageSms) {
    return (
      <DashboardLayout>
        <div className="p-8 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-400 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-base font-bold text-[var(--foreground)]">Access Restricted</h2>
          <p className="text-xs text-[var(--muted-foreground)] max-w-sm mx-auto">
            Only Super Admin, President, Treasurer, or Collector accounts can manage cancelled SMS records.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-12">
        <SmsHeaderNav
          title="SMS Cancelled"
          subtitle="Review cancelled SMS messages, reasons, and restore & resend them anytime"
          icon={<Ban className="w-5 h-5 text-rose-400" />}
          onStatusChange={(msg) => showToast(msg, msg.includes('OFF') ? 'error' : 'success')}
          rightActions={
            <button
              type="button"
              onClick={handleExport}
              className="px-3.5 py-2 rounded-xl bg-[var(--secondary)] hover:bg-[var(--accent)] text-[var(--foreground)] text-xs font-bold border border-[var(--border)] inline-flex items-center space-x-1.5 cursor-pointer shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>Export Excel</span>
            </button>
          }
        />

        {toast && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold flex items-center space-x-2.5 border ${
              toast.kind === 'error'
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
            }`}
          >
            {toast.kind === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm">
            <span className="text-xs font-bold text-rose-400">Total Cancelled</span>
            <p className="text-2xl font-black text-rose-400 mt-1">{cancelledList.length}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">All cancelled messages</p>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm">
            <span className="text-xs font-bold text-amber-400">Cancelled Today</span>
            <p className="text-2xl font-black text-amber-400 mt-1">{cancelledToday}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">Cancelled on {todayStr}</p>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm">
            <span className="text-xs font-bold text-[var(--muted-foreground)]">Filtered Results</span>
            <p className="text-2xl font-black text-[var(--foreground)] mt-1">{filtered.length}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">Matching current filter</p>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by title, message, recipient, or cancel reason..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="all">All Categories</option>
            <option value="notice">Notice</option>
            <option value="due">Due Reminder</option>
            <option value="payment">Payment</option>
            <option value="loan">Loan</option>
            <option value="general">General</option>
          </select>
        </div>

        {/* Cancelled Table */}
        <div className="rounded-2xl bg-[var(--card)] border border-[var(--border)] overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--secondary)]/40 text-[11px] font-black uppercase text-[var(--muted-foreground)] tracking-wider">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4">Message</th>
                  <th className="py-3 px-4">Cancel Reason</th>
                  <th className="py-3 px-4">Cancelled By</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-xs">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[var(--muted-foreground)]">
                      <Ban className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      <p className="font-semibold text-xs">No cancelled SMS records found</p>
                      <p className="text-[11px] mt-1 opacity-80">
                        You can cancel any message from SMS Send or SMS History.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filtered.map((n) => {
                    const recipient =
                      n.userId === 'all'
                        ? 'All Members'
                        : members.find((m) => m.id === n.userId)?.name || n.userId || 'System';
                    return (
                      <tr key={n.id} className="hover:bg-[var(--accent)]/40 transition-colors">
                        <td className="py-3 px-4 font-mono text-[11px] text-[var(--muted-foreground)] whitespace-nowrap">
                          {n.date}
                          {n.cancelledAt && (
                            <span className="flex items-center space-x-1 text-[10px] text-rose-400 mt-0.5">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{new Date(n.cancelledAt).toLocaleDateString()}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-[var(--foreground)] whitespace-nowrap">
                          {recipient}
                        </td>
                        <td className="py-3 px-4 max-w-sm">
                          <p className="font-bold text-[var(--foreground)] truncate">{n.title}</p>
                          <p className="text-[11px] text-[var(--muted-foreground)] truncate mt-0.5">
                            {n.message}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-rose-400 font-medium">
                          {n.cancelReason || 'Cancelled by admin'}
                        </td>
                        <td className="py-3 px-4 text-[var(--muted-foreground)] whitespace-nowrap">
                          {n.cancelledBy || 'Admin'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleRestore(n.id)}
                            disabled={restoringId === n.id || !smsEnabled}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <RotateCcw className={`w-3 h-3 ${restoringId === n.id ? 'animate-spin' : ''}`} />
                            <span>{restoringId === n.id ? 'Restoring...' : 'Restore & Resend'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
