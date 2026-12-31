'use client';

import React, { useMemo, useState } from 'react';
import DashboardLayout from '../../../components/dashboard-layout';
import SmsHeaderNav from '../../../components/sms-header-nav';
import { useStore } from '../../../contexts/store-context';
import { useAuth } from '../../../contexts/auth-context';
import {
  Send,
  Users,
  User,
  CheckCircle2,
  AlertTriangle,
  Search,
  CheckSquare,
  Square,
  Mail,
  Ban,
  ShieldAlert,
  Loader2,
} from 'lucide-react';

export default function SmsSendPage() {
  const { user } = useAuth();
  const {
    members,
    collections,
    dueDemands,
    notifications,
    addNotification,
    cancelNotification,
    smsEnabled,
  } = useStore();

  const canManageSms =
    user?.role === 'super_admin' ||
    user?.role === 'president' ||
    user?.role === 'treasurer' ||
    user?.role === 'collector';

  const [targetMode, setTargetMode] = useState<'all' | 'single' | 'multiple' | 'due_members'>('all');
  const [singleMemberId, setSingleMemberId] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [category, setCategory] = useState<'notice' | 'due' | 'payment' | 'loan' | 'general'>('notice');
  const [msgType, setMsgType] = useState<'info' | 'warning' | 'alert' | 'success'>('info');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [alsoSendEmail, setAlsoSendEmail] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  const showToast = (text: string, kind: 'success' | 'error' = 'success') => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 4500);
  };

  // Identify members who currently have unpaid due demands
  const dueMemberIds = useMemo(() => {
    const unpaid = new Set<string>();
    const activeDemands = dueDemands || [];
    if (activeDemands.length === 0) return unpaid;
    members.forEach((m) => {
      const hasUnpaid = activeDemands.some((d) => {
        const paid = collections.some(
          (c) => c.memberId === m.id && c.month === d.month && (c.status === 'paid' || c.status === 'pending')
        );
        return !paid;
      });
      if (hasUnpaid) unpaid.add(m.id);
    });
    return unpaid;
  }, [members, collections, dueDemands]);

  const filteredMembersForPicker = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.phone && m.phone.toLowerCase().includes(q))
    );
  }, [members, memberSearch]);

  const recentSent = useMemo(() => {
    return notifications
      .filter((n) => n.smsStatus !== 'cancelled' && n.channel !== 'push')
      .slice(0, 8);
  }, [notifications]);

  const toggleMember = (id: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const allSelected =
      filteredMembersForPicker.length > 0 &&
      filteredMembersForPicker.every((m) => selectedMemberIds.includes(m.id));
    if (allSelected) {
      setSelectedMemberIds((prev) =>
        prev.filter((id) => !filteredMembersForPicker.some((m) => m.id === id))
      );
    } else {
      const next = Array.from(
        new Set([...selectedMemberIds, ...filteredMembersForPicker.map((m) => m.id)])
      );
      setSelectedMemberIds(next);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsEnabled) {
      showToast('SMS & Notification System is currently OFF. Turn it ON first.', 'error');
      return;
    }
    if (!title.trim() || !body.trim()) {
      showToast('Please enter both message title and message body.', 'error');
      return;
    }

    let targets: string[] = [];
    if (targetMode === 'all') {
      targets = ['all'];
    } else if (targetMode === 'single') {
      if (!singleMemberId) {
        showToast('Please select a member.', 'error');
        return;
      }
      targets = [singleMemberId];
    } else if (targetMode === 'multiple') {
      if (selectedMemberIds.length === 0) {
        showToast('Please select at least one member.', 'error');
        return;
      }
      targets = selectedMemberIds;
    } else if (targetMode === 'due_members') {
      targets = Array.from(dueMemberIds);
      if (targets.length === 0) {
        showToast('No members with unpaid dues found.', 'error');
        return;
      }
    }

    setSending(true);
    try {
      let sentCount = 0;
      let emailCount = 0;

      for (const targetId of targets) {
        await addNotification({
          userId: targetId,
          title: title.trim(),
          message: body.trim(),
          type: msgType,
          category,
          channel: targetId === 'all' ? 'broadcast' : 'sms',
          link: category === 'due' ? '/dues' : category === 'loan' ? '/loans' : '/dashboard',
          smsStatus: 'sent',
        });
        sentCount++;

        if (alsoSendEmail && targetId !== 'all') {
          const m = members.find((mem) => mem.id === targetId);
          if (m?.email) {
            fetch('/api/email/send', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                type: 'due_reminder',
                to: m.email,
                data: {
                  memberName: m.name,
                  month: title.trim(),
                  amount: m.monthlyFee || 0,
                  dueDate: new Date().toISOString().split('T')[0],
                  lateFine: 0,
                },
              }),
            }).catch(() => {});
            emailCount++;
          }
        }
      }

      const recipientText =
        targetMode === 'all'
          ? 'all members'
          : `${sentCount} member${sentCount > 1 ? 's' : ''}`;
      showToast(
        emailCount > 0
          ? `SMS sent to ${recipientText} (+${emailCount} email alert${emailCount > 1 ? 's' : ''}).`
          : `SMS sent successfully to ${recipientText}!`
      );
      setTitle('');
      setBody('');
      if (targetMode === 'multiple') setSelectedMemberIds([]);
    } catch (err) {
      console.error(err);
      showToast('Failed to send SMS. Please try again.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleQuickCancel = async (id: string, msgTitle: string) => {
    const reason = window.prompt(`Cancel reason for "${msgTitle}"?`, 'Cancelled by admin');
    if (reason === null) return;
    const ok = await cancelNotification(id, reason.trim() || 'Cancelled by admin', user?.name || 'Admin');
    if (ok) {
      showToast('Message moved to SMS Cancelled.');
    } else {
      showToast('Failed to cancel message.', 'error');
    }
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
            Only Super Admin, President, Treasurer, or Collector accounts can send SMS messages.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-12">
        <SmsHeaderNav
          title="SMS Send"
          subtitle="Compose and send SMS & in-app messages to all, single, selected, or due members"
          icon={<Send className="w-5 h-5" />}
          onStatusChange={(msg) => showToast(msg, msg.includes('OFF') ? 'error' : 'success')}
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Compose Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-2 p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm space-y-5"
          >
            <div>
              <h2 className="text-sm font-black text-[var(--foreground)]">Compose New SMS</h2>
              <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                Messages are dispatched as in-app notifications and Web Push alerts when the master SMS switch is ON.
              </p>
            </div>

            {/* Recipient Mode */}
            <div>
              <label className="block text-xs font-bold text-[var(--foreground)] mb-2">
                Recipient Mode
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: 'all', label: 'All Members', icon: Users },
                  { key: 'single', label: 'Single Member', icon: User },
                  { key: 'multiple', label: 'Select Multiple', icon: CheckSquare },
                  { key: 'due_members', label: `Due Members (${dueMemberIds.size})`, icon: AlertTriangle },
                ].map((mode) => {
                  const Icon = mode.icon;
                  const active = targetMode === mode.key;
                  return (
                    <button
                      key={mode.key}
                      type="button"
                      onClick={() => setTargetMode(mode.key as any)}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center space-x-1.5 ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-[var(--secondary)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Single Member Selector */}
            {targetMode === 'single' && (
              <div>
                <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                  Select Member *
                </label>
                <select
                  value={singleMemberId}
                  onChange={(e) => setSingleMemberId(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="">-- Choose Member --</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Multiple Members Picker */}
            {targetMode === 'multiple' && (
              <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search members..."
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 bg-[var(--card)] border border-[var(--border)] rounded-lg text-xs text-[var(--foreground)] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={toggleSelectAllFiltered}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[var(--secondary)] hover:bg-[var(--accent)] text-[var(--foreground)] cursor-pointer"
                    >
                      Select / Deselect All
                    </button>
                    <span className="text-[11px] font-bold text-indigo-400">
                      {selectedMemberIds.length} selected
                    </span>
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                  {filteredMembersForPicker.map((m) => {
                    const checked = selectedMemberIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMember(m.id)}
                        className={`p-2 rounded-lg border text-left text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer ${
                          checked
                            ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                            : 'bg-[var(--card)] border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--accent)]'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                        )}
                        <span className="truncate">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Category & Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="notice">Notice</option>
                  <option value="due">Due Reminder</option>
                  <option value="payment">Payment Update</option>
                  <option value="loan">Loan Alert</option>
                  <option value="general">General</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                  Priority / Type
                </label>
                <select
                  value={msgType}
                  onChange={(e) => setMsgType(e.target.value as any)}
                  className="w-full px-3 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="alert">Urgent Alert</option>
                  <option value="success">Confirmation</option>
                </select>
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                SMS Subject / Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Monthly Subscription Reminder"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-medium text-[var(--foreground)] focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Body */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-[var(--foreground)]">
                  Message Body *
                </label>
                <span className="text-[10px] text-[var(--muted-foreground)] font-mono">
                  {body.length} chars
                </span>
              </div>
              <textarea
                rows={5}
                required
                placeholder="Type your SMS message here..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-medium text-[var(--foreground)] focus:outline-none focus:border-indigo-500 resize-none leading-relaxed"
              />
            </div>

            {/* Optional Email Copy */}
            {targetMode !== 'all' && (
              <label className="flex items-center space-x-2 text-xs font-semibold text-[var(--muted-foreground)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={alsoSendEmail}
                  onChange={(e) => setAlsoSendEmail(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--border)] accent-indigo-600"
                />
                <Mail className="w-3.5 h-3.5 text-indigo-400" />
                <span>Also send an email copy if the member has a registered email</span>
              </label>
            )}

            <div className="pt-2 border-t border-[var(--border)] flex justify-end">
              <button
                type="submit"
                disabled={sending || !smsEnabled}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white text-xs font-bold shadow-md shadow-indigo-600/20 inline-flex items-center space-x-2 cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{sending ? 'Sending...' : 'Send SMS'}</span>
              </button>
            </div>
          </form>

          {/* Recent Sent SMS Panel */}
          <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-black text-[var(--foreground)]">Recent Sent SMS</h2>
              <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                Quickly cancel a message to move it to SMS Cancelled
              </p>
            </div>

            {recentSent.length === 0 ? (
              <p className="text-xs text-[var(--muted-foreground)] py-8 text-center">
                No sent messages yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {recentSent.map((n) => {
                  const recipient =
                    n.userId === 'all'
                      ? 'All Members'
                      : members.find((m) => m.id === n.userId)?.name || n.userId || 'System';
                  return (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[var(--foreground)] truncate">
                          {n.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleQuickCancel(n.id, n.title)}
                          className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 inline-flex items-center space-x-1 shrink-0 cursor-pointer"
                          title="Cancel this SMS"
                        >
                          <Ban className="w-2.5 h-2.5" />
                          <span>Cancel</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[var(--muted-foreground)] line-clamp-2">
                        {n.message}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-[var(--muted-foreground)]/80 pt-0.5">
                        <span className="truncate font-semibold">{recipient}</span>
                        <span className="font-mono shrink-0">{n.date}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
