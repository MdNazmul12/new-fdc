'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Send,
  Ban,
  BellRing,
  History,
  Power,
  BellOff,
} from 'lucide-react';
import { useStore } from '../contexts/store-context';
import { useAuth } from '../contexts/auth-context';

interface SmsHeaderNavProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  rightActions?: React.ReactNode;
  onStatusChange?: (message: string) => void;
}

export default function SmsHeaderNav({
  title,
  subtitle,
  icon,
  rightActions,
  onStatusChange,
}: SmsHeaderNavProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { smsEnabled, toggleSmsEnabled, notifications } = useStore();
  const [toggling, setToggling] = useState(false);

  const canToggleSms =
    user?.role === 'super_admin' ||
    user?.role === 'president' ||
    user?.role === 'treasurer';

  const canManageSms = canToggleSms || user?.role === 'collector';

  const cancelledCount = notifications.filter(n => n.smsStatus === 'cancelled').length;
  const pushCount = notifications.filter(n => n.channel === 'push').length;

  const tabs = [
    {
      label: 'SMS Send',
      href: '/sms/send',
      icon: Send,
      show: canManageSms,
    },
    {
      label: 'SMS Cancelled',
      href: '/sms/cancelled',
      icon: Ban,
      count: cancelledCount,
      show: canManageSms,
    },
    {
      label: 'Push SMS',
      href: '/sms/push',
      icon: BellRing,
      count: pushCount,
      show: canManageSms,
    },
    {
      label: 'SMS History',
      href: '/messages',
      icon: History,
      show: true,
    },
  ].filter(t => t.show);

  const handleToggle = async () => {
    if (!canToggleSms || toggling) return;
    setToggling(true);
    try {
      const next = !smsEnabled;
      const ok = await toggleSmsEnabled(next, user?.name || user?.role || 'Admin');
      if (ok && onStatusChange) {
        onStatusChange(
          next
            ? 'SMS & Notification System turned ON. Outgoing messages and alerts are now active.'
            : 'SMS & Notification System turned OFF. No outgoing messages, push alerts, or emails will be sent.'
        );
      } else if (!ok && onStatusChange) {
        onStatusChange('Failed to update SMS setting. Please try again.');
      }
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-2.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center shadow-sm shrink-0">
            {icon}
          </div>
          <div>
            <h1 className="text-xl font-black text-[var(--foreground)] tracking-tight">
              {title}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)]">{subtitle}</p>
          </div>
        </div>

        {/* Right Controls: Master Toggle + Custom Page Actions */}
        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={handleToggle}
            disabled={!canToggleSms || toggling}
            title={
              !canToggleSms
                ? 'Only Super Admin, President, or Treasurer can change this setting'
                : smsEnabled
                ? 'Click to turn OFF all outgoing SMS, push notifications, and emails'
                : 'Click to turn ON all outgoing SMS, push notifications, and emails'
            }
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all border inline-flex items-center space-x-2 shadow-sm ${
              canToggleSms ? 'cursor-pointer' : 'cursor-not-allowed opacity-80'
            } ${
              smsEnabled
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border-emerald-500/40'
                : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border-rose-500/40'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{toggling ? 'Updating...' : smsEnabled ? 'SMS: ON' : 'SMS: OFF'}</span>
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                smsEnabled ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                  smsEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
          {rightActions}
        </div>
      </div>

      {/* Submenu Navigation Tabs */}
      <div className="flex items-center gap-1.5 flex-wrap p-1.5 bg-[var(--card)] border border-[var(--border)] rounded-2xl w-fit">
        {tabs.map((tab) => {
          const TabIcon = tab.icon;
          const isActive = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all inline-flex items-center space-x-1.5 ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)]'
              }`}
            >
              <TabIcon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--secondary)] text-[var(--muted-foreground)]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Master Switch OFF Warning Banner */}
      {!smsEnabled && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start space-x-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
              <BellOff className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-rose-400">
                SMS & Notification System is Currently OFF
              </p>
              <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 leading-relaxed">
                No automatic or manual SMS, in-app notifications, push alerts, or emails will be sent for any action while this switch is OFF. Turn it ON whenever you want notifications to resume. (Password reset OTP emails remain active for security.)
              </p>
            </div>
          </div>
          {canToggleSms && (
            <button
              type="button"
              onClick={handleToggle}
              disabled={toggling}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 cursor-pointer transition-all"
            >
              {toggling ? 'Turning ON...' : 'Turn ON Now'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
