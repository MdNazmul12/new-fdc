'use client';

import React, { useMemo, useState } from 'react';
import DashboardLayout from '../../../components/dashboard-layout';
import SmsHeaderNav from '../../../components/sms-header-nav';
import { useStore } from '../../../contexts/store-context';
import { useAuth } from '../../../contexts/auth-context';
import {
  BellRing,
  Send,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Smartphone,
  Loader2,
  Ban,
} from 'lucide-react';

export default function PushSmsPage() {
  const { user } = useAuth();
  const {
    members,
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

  const [audience, setAudience] = useState<'all' | 'admin' | 'member' | 'specific'>('all');
  const [specificMemberId, setSpecificMemberId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetUrl, setTargetUrl] = useState('/dashboard');
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<{
    success: boolean;
    skipped?: boolean;
    sentCount?: number;
    totalAttempted?: number;
    removedExpired?: number;
    message?: string;
  } | null>(null);
  const [toast, setToast] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  const showToast = (text: string, kind: 'success' | 'error' = 'success') => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 4500);
  };

  const pushLogs = useMemo(() => {
    return notifications
      .filter((n) => n.channel === 'push' && n.smsStatus !== 'cancelled')
      .slice(0, 12);
  }, [notifications]);

  const handleDispatchPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsEnabled) {
      showToast('SMS & Notification System is currently OFF. Turn it ON to send Push SMS.', 'error');
      return;
    }
    if (!title.trim() || !message.trim()) {
      showToast('Please enter both push title and message.', 'error');
      return;
    }
    if (audience === 'specific' && !specificMemberId) {
      showToast('Please select a target member.', 'error');
      return;
    }

    setSending(true);
    setLastResult(null);
    try {
      const payload: Record<string, any> = {
        title: title.trim(),
        message: message.trim(),
        url: targetUrl,
      };
      let logUserId = 'all';

      if (audience === 'all') {
        payload.targetUserId = 'all';
        logUserId = 'all';
      } else if (audience === 'admin') {
        payload.targetRole = 'admin';
        logUserId = 'admin';
      } else if (audience === 'member') {
        payload.targetRole = 'member';
        logUserId = 'all';
      } else if (audience === 'specific') {
        payload.targetUserId = specificMemberId;
        logUserId = specificMemberId;
      }

      const res = await fetch('/api/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setLastResult(data);

      if (res.ok && !data.skipped) {
        const delivered = (data.sentCount || 0) > 0;
        await addNotification({
          userId: logUserId,
          title: title.trim(),
          message: message.trim(),
          type: delivered ? 'info' : 'warning',
          category: 'notice',
          channel: 'push',
          link: targetUrl,
          smsStatus: delivered ? 'delivered' : 'failed',
        });
        showToast(
          delivered
            ? `Push SMS delivered to ${data.sentCount} registered device(s)!`
            : 'No active push subscriptions found for the selected target.',
          delivered ? 'success' : 'error'
        );
        setTitle('');
        setMessage('');
      } else if (data.skipped) {
        showToast(data.message || 'SMS system is turned OFF.', 'error');
      } else {
        showToast(data.error || 'Failed to dispatch push notification.', 'error');
      }
    } catch (err: any) {
      console.error(err);
      showToast('Error dispatching push notification.', 'error');
    } finally {
      setSending(false);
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
            Only Super Admin, President, Treasurer, or Collector accounts can send Push SMS alerts.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-12">
        <SmsHeaderNav
          title="Push SMS"
          subtitle="Dispatch instant Web Push alerts directly to members' phones and browsers with real delivery counts"
          icon={<BellRing className="w-5 h-5 text-sky-400" />}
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
          {/* Push Form */}
          <form
            onSubmit={handleDispatchPush}
            className="lg:col-span-2 p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm space-y-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[var(--foreground)]">Send Instant Push SMS</h2>
                <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                  Reaches devices that have allowed push notifications in FDC.
                </p>
              </div>
              <Smartphone className="w-5 h-5 text-sky-400 shrink-0" />
            </div>

            {/* Target Audience */}
            <div>
              <label className="block text-xs font-bold text-[var(--foreground)] mb-2">
                Target Audience
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: 'all', label: 'All Devices' },
                  { key: 'admin', label: 'Committee / Admin' },
                  { key: 'member', label: 'All Members' },
                  { key: 'specific', label: 'Specific Member' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setAudience(opt.key as any)}
                    className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      audience === opt.key
                        ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                        : 'bg-[var(--secondary)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {audience === 'specific' && (
              <div>
                <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                  Select Member *
                </label>
                <select
                  value={specificMemberId}
                  onChange={(e) => setSpecificMemberId(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-sky-500 cursor-pointer"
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

            {/* Open URL */}
            <div>
              <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                Target Page (On Notification Tap)
              </label>
              <select
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="w-full px-3 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-sky-500 cursor-pointer"
              >
                <option value="/dashboard">Dashboard</option>
                <option value="/dues">Due List</option>
                <option value="/collections">Collections</option>
                <option value="/loans">Loans</option>
                <option value="/messages">SMS History</option>
                <option value="/members/profile">Member Profile</option>
              </select>
            </div>

            {/* Push Title */}
            <div>
              <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                Push Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Urgent Meeting Notice"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-medium text-[var(--foreground)] focus:outline-none focus:border-sky-500"
              />
            </div>

            {/* Push Message */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-[var(--foreground)]">
                  Push Message *
                </label>
                <span className="text-[10px] text-[var(--muted-foreground)] font-mono">
                  {message.length} chars
                </span>
              </div>
              <textarea
                rows={4}
                required
                placeholder="Enter the short alert text to display on device screens..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs font-medium text-[var(--foreground)] focus:outline-none focus:border-sky-500 resize-none leading-relaxed"
              />
            </div>

            {/* Real Delivery Result Card */}
            {lastResult && (
              <div
                className={`p-4 rounded-xl border text-xs space-y-1 ${
                  (lastResult.sentCount || 0) > 0
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}
              >
                <p className="font-bold">{lastResult.message}</p>
                {typeof lastResult.totalAttempted === 'number' && (
                  <p className="text-[11px] opacity-90">
                    Delivered: <strong>{lastResult.sentCount || 0}</strong> /{' '}
                    <strong>{lastResult.totalAttempted}</strong> device(s)
                    {lastResult.removedExpired ? ` · Cleaned ${lastResult.removedExpired} expired` : ''}
                  </p>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-[var(--border)] flex justify-end">
              <button
                type="submit"
                disabled={sending || !smsEnabled}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-sky-600/20 inline-flex items-center space-x-2 cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{sending ? 'Dispatching...' : 'Send Push SMS'}</span>
              </button>
            </div>
          </form>

          {/* Recent Push Logs */}
          <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-black text-[var(--foreground)]">Recent Push SMS Logs</h2>
              <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                Live push dispatch history from this console
              </p>
            </div>

            {pushLogs.length === 0 ? (
              <p className="text-xs text-[var(--muted-foreground)] py-8 text-center">
                No Push SMS sent yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pushLogs.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[var(--foreground)] truncate">{n.title}</p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0 border ${
                          n.smsStatus === 'failed'
                            ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                            : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        }`}
                      >
                        {n.smsStatus === 'failed' ? '0 Devices' : 'Delivered'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted-foreground)] line-clamp-2">
                      {n.message}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-[var(--muted-foreground)]/80 pt-0.5">
                      <span className="font-mono">{n.date}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await cancelNotification(n.id, 'Cancelled from Push SMS', user?.name || 'Admin');
                          showToast('Push SMS moved to SMS Cancelled.');
                        }}
                        className="text-rose-400 hover:text-rose-300 font-bold inline-flex items-center space-x-1 cursor-pointer"
                      >
                        <Ban className="w-2.5 h-2.5" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
