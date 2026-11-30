'use client';

import React, { useState, useEffect, useRef } from 'react';
import DashboardLayout from '../../components/dashboard-layout';
import { useAuth } from '../../contexts/auth-context';
import { useStore } from '../../contexts/store-context';
import {
  Database,
  Download,
  Upload,
  RefreshCw,
  HardDrive,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  FileJson,
  Layers,
  Server,
  ArrowRight,
  Clock,
  Check,
  X,
  FileSpreadsheet,
  Trash2,
  RotateCcw,
  Search,
  Filter,
  ShieldCheck,
  AlertOctagon,
  CheckSquare,
  Square
} from 'lucide-react';

interface BackupSummary {
  [collection: string]: number;
}

interface ParsedBackup {
  app?: string;
  version?: string;
  exportedAt?: string;
  database?: string;
  totalRecords?: number;
  summary?: BackupSummary;
  data: Record<string, any[]>;
}

export default function BackupPage() {
  const { user } = useAuth();
  const {
    members,
    collections,
    investments,
    expenses,
    transactions,
    loans,
    dueDemands,
    users,
    notifications,
    documents,
    trash,
    restoreFromTrash,
    permanentDeleteFromTrash,
    batchDeleteFromTrash,
    batchRestoreFromTrash,
    emptyTrash
  } = useStore();

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active Tab
  const [activeTab, setActiveTab] = useState<'backup' | 'trash'>('backup');

  // States for Trash / Recycle Bin
  const [trashFilter, setTrashFilter] = useState<string>('all');
  const [trashSearch, setTrashSearch] = useState<string>('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedTrashIds, setSelectedTrashIds] = useState<string[]>([]);
  const [trashMessage, setTrashMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive?: boolean;
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  // States for Export
  const [exporting, setExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [selectedColForSingleExport, setSelectedColForSingleExport] = useState<string>('members');

  // States for Restore
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedBackup, setParsedBackup] = useState<ParsedBackup | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [confirmText, setConfirmText] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [restoreSuccess, setRestoreSuccess] = useState<any | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  // Check access permission
  const isSuperAdmin = user?.role === 'super_admin';
  const isPresident = user?.role === 'president';
  const hasAccess = isSuperAdmin || isPresident;

  // Real-time collection counts from current store
  const collectionCounts: Record<string, number> = {
    members: members.length,
    collections: collections.length,
    investments: investments.length,
    expenses: expenses.length,
    transactions: transactions.length,
    loans: loans.length,
    due_demands: dueDemands.length,
    users: users.length,
    notifications: notifications.length,
    documents: documents.length,
    trash: trash.length
  };

  const totalLiveRecords = Object.values(collectionCounts).reduce((a, b) => a + b, 0);

  // Trash & Recycle Bin Handlers
  const filteredTrash = trash.filter(item => {
    const matchesFilter = trashFilter === 'all' || item.entityType === trashFilter;
    const matchesSearch =
      !trashSearch.trim() ||
      item.title.toLowerCase().includes(trashSearch.toLowerCase()) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(trashSearch.toLowerCase()));
    return matchesFilter && matchesSearch;
  });

  const handleRestore = async (trashId: string) => {
    setActionLoading(trashId);
    setTrashMessage(null);
    try {
      const ok = await restoreFromTrash(trashId);
      if (ok) {
        setTrashMessage({ text: '✅ সফলভাবে তথ্য পূর্বাবস্থায় ফিরিয়ে আনা হয়েছে (Restored)!', type: 'success' });
      } else {
        setTrashMessage({ text: '⚠️ তথ্য পুনরুদ্ধার করতে ব্যর্থ হয়েছে।', type: 'error' });
      }
    } finally {
      setActionLoading(null);
    }
  };

  const handlePermanentDelete = (trashId: string, title: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Permanent Delete (স্থায়ী ডিলিট)',
      message: `"${title}" কি ডাটাবেস থেকে চিরতরে মুছে ফেলতে চান? স্থায়ীভাবে ডিলিট করার পর এই তথ্য আর কখনোই ফিরে পাওয়া যাবে না।`,
      confirmLabel: 'স্থায়ীভাবে মুছুন (Permanent Delete)',
      isDestructive: true,
      onConfirm: async () => {
        setActionLoading(trashId);
        setTrashMessage(null);
        try {
          const ok = await permanentDeleteFromTrash(trashId);
          if (ok) {
            setSelectedTrashIds(prev => prev.filter(id => id !== trashId));
            setTrashMessage({ text: `🗑️ "${title}" ডাটাবেস থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।`, type: 'success' });
          } else {
            setTrashMessage({ text: '⚠️ স্থায়ীভাবে ডিলিট করতে ব্যর্থ হয়েছে।', type: 'error' });
          }
        } finally {
          setActionLoading(null);
          setConfirmModal(null);
        }
      }
    });
  };

  const handleEmptyTrash = () => {
    if (trash.length === 0) return;
    setConfirmModal({
      isOpen: true,
      title: 'Empty Recycle Bin (রিসাইকেল বিন সম্পূর্ণ খালি করুন)',
      message: `⚠️ চূড়ান্ত সতর্কতা!\n\nআপনি কি রিসাইকেল বিনের সকল ডাটা (${trash.length}টি রেকর্ড) চিরতরে মুছে ফেলতে চান?\nএই অ্যাকশন সম্পন্ন হলে ডাটাবেস থেকে সকল রেকর্ড স্থায়ীভাবে মুছে যাবে এবং তা আর কখনোই পুনরুদ্ধার করা যাবে না।`,
      confirmLabel: `সব খালি করুন (${trash.length}টি রেকর্ড)`,
      isDestructive: true,
      onConfirm: async () => {
        setActionLoading('empty-trash');
        setTrashMessage(null);
        try {
          const ok = await emptyTrash();
          if (ok) {
            setSelectedTrashIds([]);
            setTrashMessage({ text: '🧹 রিসাইকেল বিন সম্পূর্ণ খালি করা হয়েছে এবং ডাটাবেস থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।', type: 'success' });
          } else {
            setTrashMessage({ text: '⚠️ রিসাইকেল বিন খালি করতে সমস্যা হয়েছে।', type: 'error' });
          }
        } finally {
          setActionLoading(null);
          setConfirmModal(null);
        }
      }
    });
  };

  const handleBatchDeleteSelected = () => {
    if (selectedTrashIds.length === 0) return;
    setConfirmModal({
      isOpen: true,
      title: 'Delete Selected Items (নির্বাচিতগুলো চিরতরে মুছুন)',
      message: `আপনি কি নির্বাচিত ${selectedTrashIds.length}টি রেকর্ড ডাটাবেস থেকে স্থায়ীভাবে মুছে ফেলতে চান? এই রেকর্ডগুলো আর কখনোই পুনরুদ্ধার করা যাবে না।`,
      confirmLabel: `নির্বাচিত (${selectedTrashIds.length}) স্থায়ী ডিলিট`,
      isDestructive: true,
      onConfirm: async () => {
        setActionLoading('batch-delete');
        setTrashMessage(null);
        try {
          const count = selectedTrashIds.length;
          const ok = await batchDeleteFromTrash(selectedTrashIds);
          if (ok) {
            setSelectedTrashIds([]);
            setTrashMessage({ text: `🗑️ ${count}টি নির্বাচিত রেকর্ড ডাটাবেস থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।`, type: 'success' });
          } else {
            setTrashMessage({ text: '⚠️ নির্বাচিত রেকর্ডগুলো ডিলিট করতে সমস্যা হয়েছে।', type: 'error' });
          }
        } finally {
          setActionLoading(null);
          setConfirmModal(null);
        }
      }
    });
  };

  const handleBatchRestoreSelected = async () => {
    if (selectedTrashIds.length === 0) return;
    setActionLoading('batch-restore');
    setTrashMessage(null);
    try {
      const count = selectedTrashIds.length;
      const ok = await batchRestoreFromTrash(selectedTrashIds);
      if (ok) {
        setSelectedTrashIds([]);
        setTrashMessage({ text: `✅ ${count}টি নির্বাচিত রেকর্ড সফলভাবে পুনরুদ্ধার করা হয়েছে!`, type: 'success' });
      } else {
        setTrashMessage({ text: '⚠️ নির্বাচিত রেকর্ড পুনরুদ্ধার করতে ব্যর্থ হয়েছে।', type: 'error' });
      }
    } finally {
      setActionLoading(null);
    }
  };

  const isAllFilteredSelected = filteredTrash.length > 0 && filteredTrash.every(item => selectedTrashIds.includes(item.id));

  const toggleSelectAll = () => {
    if (isAllFilteredSelected) {
      setSelectedTrashIds(prev => prev.filter(id => !filteredTrash.some(item => item.id === id)));
    } else {
      const newIds = Array.from(new Set([...selectedTrashIds, ...filteredTrash.map(item => item.id)]));
      setSelectedTrashIds(newIds);
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedTrashIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  // ─── 1. FULL BACKUP EXPORT ──────────────────────────────────────────
  const handleDownloadFullBackup = async () => {
    setExporting(true);
    setExportSuccess(null);
    try {
      const res = await fetch('/api/db/backup');
      if (!res.ok) {
        throw new Error('Failed to fetch database backup');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = url;
      a.download = `FDC_Database_Backup_${timestamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      setExportSuccess('Full database backup successfully generated and downloaded!');
      setTimeout(() => setExportSuccess(null), 6000);
    } catch (err: any) {
      alert(`Export error: ${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  // ─── 2. SINGLE COLLECTION EXPORT ────────────────────────────────────
  const handleDownloadSingleCollection = async () => {
    setExporting(true);
    try {
      const res = await fetch(`/api/db/${selectedColForSingleExport}`);
      if (!res.ok) throw new Error(`Failed to export ${selectedColForSingleExport}`);
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fdc_${selectedColForSingleExport}_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`Export error: ${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  // ─── 3. FILE SELECTION & PARSING ────────────────────────────────────
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setFileError(null);
    setRestoreSuccess(null);
    setRestoreError(null);
    setConfirmText('');

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);

        // Support both full wrapper format and direct { collection: [] } format
        let structuredData: Record<string, any[]> = {};
        let summary: BackupSummary = {};

        if (parsed.data && typeof parsed.data === 'object') {
          structuredData = parsed.data;
          summary = parsed.summary || {};
          if (Object.keys(summary).length === 0) {
            Object.keys(structuredData).forEach((k) => {
              summary[k] = Array.isArray(structuredData[k]) ? structuredData[k].length : 0;
            });
          }
        } else if (typeof parsed === 'object') {
          structuredData = parsed;
          Object.keys(parsed).forEach((k) => {
            if (Array.isArray(parsed[k])) {
              summary[k] = parsed[k].length;
            }
          });
        } else {
          throw new Error('Unrecognized JSON backup format');
        }

        const totalRecords = Object.values(summary).reduce((a, b) => a + b, 0);

        setParsedBackup({
          app: parsed.app || 'FDC Backup File',
          version: parsed.version || '1.0',
          exportedAt: parsed.exportedAt || new Date(file.lastModified).toISOString(),
          database: parsed.database || 'New-FDC',
          totalRecords,
          summary,
          data: structuredData
        });
      } catch (err: any) {
        setFileError(`Invalid JSON backup file: ${err.message}`);
        setParsedBackup(null);
      }
    };
    reader.readAsText(file);
  };

  // ─── 4. RESTORE EXECUTION ───────────────────────────────────────────
  const handleExecuteRestore = async () => {
    if (!parsedBackup) return;
    if (confirmText.trim().toUpperCase() !== 'RESTORE') {
      alert('Please type RESTORE in the confirmation box to proceed.');
      return;
    }

    setRestoring(true);
    setRestoreError(null);
    setRestoreSuccess(null);

    try {
      const res = await fetch('/api/db/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: restoreMode,
          data: parsedBackup.data,
          restoredBy: user?.name || 'Super Admin'
        })
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || 'Failed to restore database');
      }

      setRestoreSuccess(result);
      setParsedBackup(null);
      setSelectedFile(null);
      setConfirmText('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setRestoreError(err.message || 'An error occurred during restore.');
    } finally {
      setRestoring(false);
    }
  };

  if (!hasAccess) {
    return (
      <DashboardLayout>
        <div className="p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-rose-500/10 text-rose-400 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-[var(--foreground)]">Access Restricted</h3>
          <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
            Database Backup & Restore operations are restricted to <strong>Super Admin</strong> and <strong>President</strong> accounts for system security and integrity.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-[var(--foreground)] tracking-tight flex items-center space-x-2">
              <Database className="w-6 h-6 text-indigo-400" />
              <span>Database Backup & Restore</span>
            </h2>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              Safeguard community records, download point-in-time snapshots, and restore from backups
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 inline-flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>MongoDB Connected</span>
            </span>
          </div>
        </div>

        {/* Database Status Card */}
        <div className="glass-panel p-5 rounded-2xl border border-[var(--border)] relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 blur-3xl rounded-full pointer-events-none"></div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-semibold">Database Engine</span>
              <p className="text-sm font-extrabold text-[var(--foreground)] mt-0.5 flex items-center space-x-1.5">
                <Server className="w-4 h-4 text-emerald-400" />
                <span>MongoDB Atlas</span>
              </p>
              <p className="text-[10px] text-[var(--muted-foreground)]/70 font-mono">Cluster0 · New-FDC</p>
            </div>

            <div>
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-semibold">Total Collections</span>
              <p className="text-sm font-extrabold text-[var(--foreground)] mt-0.5 flex items-center space-x-1.5">
                <Layers className="w-4 h-4 text-indigo-400" />
                <span>{Object.keys(collectionCounts).length} Collections</span>
              </p>
              <p className="text-[10px] text-[var(--muted-foreground)]/70">Relational & Ledger</p>
            </div>

            <div>
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-semibold">Total Documents</span>
              <p className="text-sm font-extrabold text-white mt-0.5 flex items-center space-x-1.5">
                <HardDrive className="w-4 h-4 text-amber-400" />
                <span>{totalLiveRecords.toLocaleString()} Records</span>
              </p>
              <p className="text-[10px] text-[var(--muted-foreground)]/70">Stored in cloud</p>
            </div>

            <div>
              <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-semibold">Security Protocol</span>
              <p className="text-sm font-extrabold text-emerald-400 mt-0.5 flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>TLS Encrypted</span>
              </p>
              <p className="text-[10px] text-[var(--muted-foreground)]/70">Audit logged</p>
            </div>
          </div>
        </div>

        {/* Global Success / Warning Alerts */}
        {exportSuccess && (
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-xs text-emerald-300 flex items-center space-x-2 animate-fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{exportSuccess}</span>
          </div>
        )}

        {restoreSuccess && (
          <div className="p-5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl space-y-3 animate-fade-in">
            <div className="flex items-center space-x-2 text-emerald-400 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{restoreSuccess.message}</span>
            </div>
            <p className="text-xs text-zinc-300">
              Total <strong>{restoreSuccess.totalRestored}</strong> documents restored across all collections. Please refresh your browser to re-sync all live data.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer inline-flex items-center space-x-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh App Now</span>
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex border-b border-[var(--border)] gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`px-4 py-3 text-xs font-bold rounded-t-2xl transition-all flex items-center space-x-2 cursor-pointer ${
              activeTab === 'backup'
                ? 'border-b-2 border-indigo-500 text-indigo-400 bg-indigo-500/10'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Database Backup & Restore</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('trash')}
            className={`px-4 py-3 text-xs font-bold rounded-t-2xl transition-all flex items-center space-x-2 cursor-pointer ${
              activeTab === 'trash'
                ? 'border-b-2 border-rose-500 text-rose-400 bg-rose-500/10'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            <span>🗑️ Recycle Bin / রিসাইকেল বিন</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              trash.length > 0 ? 'bg-rose-500 text-white' : 'bg-zinc-800 text-zinc-400'
            }`}>
              {trash.length}
            </span>
          </button>
        </div>

        {/* Tab 1: Backup & Restore */}
        {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          
          {/* ==================== SECTION 1: EXPORT BACKUP ==================== */}
          <div className="glass-panel p-6 rounded-3xl border border-[var(--border)] space-y-5">
            <div className="flex items-center space-x-3 pb-3 border-b border-[var(--border)]">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--foreground)]">Download Database Backup</h3>
                <p className="text-xs text-[var(--muted-foreground)]">Create a complete offline copy in JSON format</p>
              </div>
            </div>

            <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
              Backing up generates a snapshot containing all members, collection receipts, investments, expenses, general ledger transactions, community loans, and user accounts.
            </p>

            {/* Live Collection Breakdown */}
            <div className="p-4 bg-[var(--secondary)] rounded-2xl space-y-2 border border-[var(--border)] text-xs">
              <span className="text-[10px] text-[var(--muted-foreground)] font-bold uppercase tracking-wider block mb-2">
                Included in Full Snapshot ({Object.keys(collectionCounts).length} Collections)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {Object.entries(collectionCounts).map(([col, count]) => (
                  <div key={col} className="p-2 rounded-xl bg-[var(--background)]/60 border border-[var(--border)] flex justify-between items-center">
                    <span className="capitalize text-zinc-400 text-[11px] truncate">{col.replace('_', ' ')}</span>
                    <span className="font-mono font-bold text-indigo-400 text-[11px] ml-1">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Primary Action Button */}
            <button
              onClick={handleDownloadFullBackup}
              disabled={exporting}
              className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-600/20 active:scale-[0.98] transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              {exporting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Generating Snapshot...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download Full Database (.JSON)</span>
                </>
              )}
            </button>

            {/* Secondary Option: Export Single Collection */}
            <div className="pt-4 border-t border-[var(--border)]">
              <label className="block text-[11px] font-semibold text-[var(--muted-foreground)] mb-1.5">
                Export Single Collection Only
              </label>
              <div className="flex items-center space-x-2">
                <select
                  value={selectedColForSingleExport}
                  onChange={(e) => setSelectedColForSingleExport(e.target.value)}
                  className="flex-1 bg-[var(--secondary)] border border-[var(--border)] rounded-xl p-2 text-xs text-[var(--foreground)] focus:outline-none focus:border-indigo-500 capitalize cursor-pointer"
                >
                  {Object.keys(collectionCounts).map((col) => (
                    <option key={col} value={col}>
                      {col.replace('_', ' ')} ({collectionCounts[col]} records)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleDownloadSingleCollection}
                  disabled={exporting}
                  className="px-3 py-2 bg-[var(--secondary)] hover:bg-[var(--accent)] border border-[var(--border)] text-[var(--foreground)] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Export
                </button>
              </div>
            </div>
          </div>

          {/* ==================== SECTION 2: RESTORE BACKUP ==================== */}
          <div className="glass-panel p-6 rounded-3xl border border-[var(--border)] space-y-5">
            <div className="flex items-center space-x-3 pb-3 border-b border-[var(--border)]">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--foreground)]">Restore from Backup</h3>
                <p className="text-xs text-[var(--muted-foreground)]">Upload a previously exported .json file</p>
              </div>
            </div>

            {/* Hidden File Input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />

            {/* File Dropzone / Picker */}
            {!selectedFile ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="p-8 border-2 border-dashed border-[var(--border)] hover:border-indigo-500/50 rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all hover:bg-indigo-500/5 group text-center"
              >
                <FileJson className="w-10 h-10 text-[var(--muted-foreground)] group-hover:text-indigo-400 transition-colors mb-2" />
                <p className="text-xs font-bold text-[var(--foreground)]">Click to Select Backup JSON File</p>
                <p className="text-[10px] text-[var(--muted-foreground)] mt-1">Accepts official FDC .json backup files</p>
              </div>
            ) : (
              <div className="p-4 bg-[var(--secondary)] border border-[var(--border)] rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5 truncate">
                    <FileJson className="w-5 h-5 text-indigo-400 shrink-0" />
                    <div className="truncate">
                      <p className="text-xs font-bold text-[var(--foreground)] truncate">{selectedFile.name}</p>
                      <p className="text-[10px] text-[var(--muted-foreground)] font-mono">
                        {(selectedFile.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedFile(null);
                      setParsedBackup(null);
                      setFileError(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Parsed summary preview */}
                {parsedBackup && (
                  <div className="pt-3 border-t border-[var(--border)] space-y-2 text-xs">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--muted-foreground)]">Backup Timestamp:</span>
                      <span className="font-mono text-zinc-300">
                        {new Date(parsedBackup.exportedAt || '').toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--muted-foreground)]">Total Documents:</span>
                      <span className="font-bold text-indigo-400">{parsedBackup.totalRecords} records</span>
                    </div>

                    <div className="pt-2">
                      <span className="text-[10px] text-[var(--muted-foreground)] uppercase font-semibold block mb-1.5">
                        Detected Collections:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {parsedBackup.summary &&
                          Object.entries(parsedBackup.summary).map(([k, count]) => (
                            <span
                              key={k}
                              className="px-2 py-0.5 rounded-md bg-[var(--background)] border border-[var(--border)] text-[10px] text-zinc-300"
                            >
                              {k}: <strong className="text-emerald-400">{count}</strong>
                            </span>
                          ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {fileError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{fileError}</span>
              </div>
            )}

            {/* Restore Options (when valid file loaded) */}
            {parsedBackup && (
              <div className="space-y-4 pt-2 border-t border-[var(--border)] animate-fade-in">
                <div>
                  <label className="block text-xs font-semibold text-[var(--foreground)] mb-2">
                    Select Restore Strategy *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setRestoreMode('replace')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        restoreMode === 'replace'
                          ? 'border-rose-500/50 bg-rose-500/10 text-white'
                          : 'border-[var(--border)] bg-[var(--secondary)] text-[var(--muted-foreground)]'
                      }`}
                    >
                      <p className="font-bold flex items-center space-x-1.5">
                        <span>Clean Wipe & Replace</span>
                      </p>
                      <p className="text-[10px] opacity-70 mt-1">
                        Clears existing database and recreates identical snapshot.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRestoreMode('merge')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        restoreMode === 'merge'
                          ? 'border-indigo-500/50 bg-indigo-500/10 text-white'
                          : 'border-[var(--border)] bg-[var(--secondary)] text-[var(--muted-foreground)]'
                      }`}
                    >
                      <p className="font-bold flex items-center space-x-1.5">
                        <span>Merge & Upsert</span>
                      </p>
                      <p className="text-[10px] opacity-70 mt-1">
                        Updates existing by ID and appends new documents.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Safety Confirmation Input */}
                <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-2xl space-y-2">
                  <p className="text-xs text-rose-300 font-semibold flex items-center space-x-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>Safety Confirmation Required</span>
                  </p>
                  <p className="text-[11px] text-zinc-300">
                    Type <strong className="font-mono text-rose-300">RESTORE</strong> in the box below to authorize this database operation:
                  </p>
                  <input
                    type="text"
                    placeholder="Type RESTORE to confirm"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    className="w-full bg-[var(--background)] border border-rose-500/30 rounded-xl p-2 text-xs text-white uppercase placeholder-zinc-500 focus:outline-none focus:border-rose-500 font-mono tracking-widest"
                  />
                </div>

                {restoreError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{restoreError}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleExecuteRestore}
                  disabled={restoring || confirmText.trim().toUpperCase() !== 'RESTORE'}
                  className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-rose-600/20 active:scale-[0.98] transition-all flex items-center justify-center space-x-2 cursor-pointer"
                >
                  {restoring ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Restoring Database Records...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Execute Database Restore</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

        </div>
        )}

        {/* Tab 2: Recycle Bin / Trash */}
        {activeTab === 'trash' && (
          <div className="space-y-6">
            {/* Trash Info Banner */}
            <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-start space-x-3 text-xs">
              <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-amber-300">
                  নিরাপদ দুই স্তরের ডিলিট ব্যবস্থা (Two-Tier Deletion Protection)
                </p>
                <p className="text-[var(--muted-foreground)] leading-relaxed">
                  সদস্য, কালেকশন, খরচ, লোন বা অন্যান্য রেকর্ড মুছে ফেললে তা প্রথমে এই রিসাইকেল বিনে সাময়িকভাবে সুরক্ষিত থাকে। আপনি প্রয়োজনে যেকোনো তথ্য এক ক্লিকে <strong>Restore (পুনরুদ্ধার)</strong> করতে পারবেন। আর যদি নিশ্চিত হন যে তথ্যটি কখনোই লাগবে না, তবে <strong>Permanent Delete (স্থায়ী ডিলিট)</strong> করলে তা ডাটাবেস থেকে চিরতরে মুছে যাবে।
                </p>
              </div>
            </div>

            {/* Trash Notification Alert */}
            {trashMessage && (
              <div className={`p-4 rounded-2xl text-xs flex items-center justify-between animate-fade-in ${
                trashMessage.type === 'success'
                  ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300'
                  : 'bg-rose-500/10 border border-rose-500/20 text-rose-300'
              }`}>
                <div className="flex items-center space-x-2">
                  {trashMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
                  <span>{trashMessage.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setTrashMessage(null)}
                  className="p-1 hover:bg-white/10 rounded-lg text-zinc-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Filter and Search Bar */}
            <div className="glass-panel p-4 rounded-2xl border border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-4">
              {/* Type Filter Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { key: 'all', label: `সব (${trash.length})` },
                  { key: 'member', label: `সদস্য (${trash.filter(t => t.entityType === 'member').length})` },
                  { key: 'collection', label: `কালেকশন (${trash.filter(t => t.entityType === 'collection').length})` },
                  { key: 'expense', label: `খরচ (${trash.filter(t => t.entityType === 'expense').length})` },
                  { key: 'investment', label: `বিনিয়োগ (${trash.filter(t => t.entityType === 'investment').length})` },
                  { key: 'loan', label: `লোন (${trash.filter(t => t.entityType === 'loan').length})` },
                  { key: 'due_demand', label: `বকেয়া (${trash.filter(t => t.entityType === 'due_demand').length})` },
                  { key: 'document', label: `ডকুমেন্ট (${trash.filter(t => t.entityType === 'document').length})` },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setTrashFilter(f.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      trashFilter === f.key
                        ? 'bg-rose-600 text-white shadow-md shadow-rose-600/20'
                        : 'bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Search & Empty Trash Button */}
              <div className="flex items-center space-x-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
                  <input
                    type="text"
                    placeholder="খুঁজুন..."
                    value={trashSearch}
                    onChange={(e) => setTrashSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-rose-500 w-44"
                  />
                </div>

                {trash.length > 0 && (
                  <button
                    type="button"
                    onClick={handleEmptyTrash}
                    disabled={actionLoading === 'empty-trash'}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-rose-500 text-white hover:bg-rose-600 shadow-md shadow-rose-600/20 transition-all cursor-pointer inline-flex items-center space-x-1.5 shrink-0 disabled:opacity-50"
                    title="রিসাইকেল বিনের সকল ডাটা একসাথে চিরতরে মুছে ফেলুন"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{actionLoading === 'empty-trash' ? 'খালি হচ্ছে...' : 'রিসাইকেল বিন খালি করুন'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Batch Selection & Action Toolbar */}
            {filteredTrash.length > 0 && (
              <div className="p-3 bg-[var(--secondary)]/70 border border-[var(--border)] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
                <div className="flex items-center space-x-3">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="flex items-center space-x-2 text-xs font-bold text-[var(--foreground)] hover:text-rose-400 transition-colors cursor-pointer select-none"
                  >
                    {isAllFilteredSelected ? (
                      <CheckSquare className="w-4 h-4 text-rose-500 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-[var(--muted-foreground)] shrink-0" />
                    )}
                    <span>সবগুলো নির্বাচন করুন ({filteredTrash.length})</span>
                  </button>

                  {selectedTrashIds.length > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      {selectedTrashIds.length}টি নির্বাচিত
                    </span>
                  )}
                </div>

                {selectedTrashIds.length > 0 && (
                  <div className="flex items-center space-x-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleBatchRestoreSelected}
                      disabled={actionLoading === 'batch-restore'}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 transition-all cursor-pointer inline-flex items-center space-x-1.5 disabled:opacity-50"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 ${actionLoading === 'batch-restore' ? 'animate-spin' : ''}`} />
                      <span>নির্বাচিতগুলো পুনরুদ্ধার ({selectedTrashIds.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleBatchDeleteSelected}
                      disabled={actionLoading === 'batch-delete'}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/20 transition-all cursor-pointer inline-flex items-center space-x-1.5 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>নির্বাচিতগুলো মুছুন ({selectedTrashIds.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedTrashIds([])}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)] transition-all cursor-pointer"
                    >
                      বাতিল
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Trash Items List */}
            {filteredTrash.length === 0 ? (
              <div className="glass-panel p-12 rounded-3xl border border-[var(--border)] text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-400 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h4 className="text-base font-bold text-[var(--foreground)]">রিসাইকেল বিন সম্পূর্ণ খালি</h4>
                <p className="text-xs text-[var(--muted-foreground)] max-w-sm mx-auto">
                  {trashSearch || trashFilter !== 'all'
                    ? 'ফিল্টারের সাথে মিলে এমন কোনো ডিলিট হওয়া রেকর্ড পাওয়া যায়নি।'
                    : 'বর্তমানে কোনো ডিলিট হওয়া তথ্য নেই। যখন কোনো রেকর্ড ডিলিট করা হবে, তা এখানে সাময়িকভাবে সংরক্ষিত থাকবে।'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTrash.map((item) => {
                  const typeColors: Record<string, { bg: string; text: string; label: string }> = {
                    member: { bg: 'bg-blue-500/10 border-blue-500/20', text: 'text-blue-400', label: '👤 সদস্য' },
                    collection: { bg: 'bg-emerald-500/10 border-emerald-500/20', text: 'text-emerald-400', label: '💵 কালেকশন' },
                    expense: { bg: 'bg-rose-500/10 border-rose-500/20', text: 'text-rose-400', label: '💸 খরচ' },
                    investment: { bg: 'bg-purple-500/10 border-purple-500/20', text: 'text-purple-400', label: '📈 বিনিয়োগ' },
                    loan: { bg: 'bg-amber-500/10 border-amber-500/20', text: 'text-amber-400', label: '🤝 লোন' },
                    due_demand: { bg: 'bg-orange-500/10 border-orange-500/20', text: 'text-orange-400', label: '📑 বকেয়া' },
                    document: { bg: 'bg-cyan-500/10 border-cyan-500/20', text: 'text-cyan-400', label: '📄 ডকুমেন্ট' },
                  };
                  const badge = typeColors[item.entityType] || { bg: 'bg-zinc-500/10 border-zinc-500/20', text: 'text-zinc-400', label: item.entityType };
                  const isProcessing = actionLoading === item.id;
                  const isSelected = selectedTrashIds.includes(item.id);

                  return (
                    <div
                      key={item.id}
                      className={`glass-panel p-4 rounded-2xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                        isSelected 
                          ? 'border-rose-500/50 bg-rose-500/5 shadow-sm' 
                          : 'border-[var(--border)] hover:border-zinc-700/60'
                      }`}
                    >
                      {/* Left: Checkbox + Details */}
                      <div className="flex items-start space-x-3.5 min-w-0">
                        {/* Checkbox for Single Selection */}
                        <button
                          type="button"
                          onClick={() => toggleSelectOne(item.id)}
                          className="mt-1 p-0.5 text-[var(--muted-foreground)] hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                          title={isSelected ? 'Deselect' : 'Select'}
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-rose-500" />
                          ) : (
                            <Square className="w-4 h-4 text-[var(--muted-foreground)]" />
                          )}
                        </button>

                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border shrink-0 ${badge.bg} ${badge.text}`}>
                          {badge.label}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-[var(--foreground)] truncate">
                            {item.title}
                          </p>
                          {item.subtitle && (
                            <p className="text-xs text-[var(--muted-foreground)] truncate">
                              {item.subtitle}
                            </p>
                          )}
                          <p className="text-[10px] text-[var(--muted-foreground)]/70 flex items-center space-x-2 pt-0.5">
                            <Clock className="w-3 h-3 inline" />
                            <span>ডিলিটের তারিখ: {new Date(item.deletedAt).toLocaleString('bn-BD')}</span>
                            {item.deletedBy && <span>• ডিলিট করেছেন: {item.deletedBy}</span>}
                          </p>
                        </div>
                      </div>

                      {/* Right Amount & Actions */}
                      <div className="flex items-center space-x-3 shrink-0 self-end md:self-center">
                        {item.amount !== undefined && (
                          <div className="text-right mr-2">
                            <span className="text-[10px] text-[var(--muted-foreground)] block">পরিমাণ</span>
                            <span className="text-sm font-black text-[var(--foreground)]">
                              ৳{item.amount.toLocaleString()}
                            </span>
                          </div>
                        )}

                        {/* Restore Button */}
                        <button
                          type="button"
                          onClick={() => handleRestore(item.id)}
                          disabled={isProcessing}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30 transition-all cursor-pointer inline-flex items-center space-x-1.5 disabled:opacity-50"
                          title="এই রেকর্ডটি পুনরায় ফিরিয়ে আনুন"
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
                          <span>পুনরুদ্ধার (Restore)</span>
                        </button>

                        {/* Permanent Delete Button */}
                        <button
                          type="button"
                          onClick={() => handlePermanentDelete(item.id, item.title)}
                          disabled={isProcessing}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/30 transition-all cursor-pointer inline-flex items-center space-x-1.5 disabled:opacity-50"
                          title="এই রেকর্ডটি ডাটাবেস থেকে এক ক্লিকে চিরতরে মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>স্থায়ী ডিলিট</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Confirmation Modal */}
        {confirmModal && confirmModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4 animate-in zoom-in-95">
              <div className="flex items-center space-x-3 text-rose-500">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/10 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-rose-400" />
                </div>
                <h3 className="text-base font-black text-[var(--foreground)]">{confirmModal.title}</h3>
              </div>
              <p className="text-xs text-[var(--muted-foreground)] leading-relaxed whitespace-pre-line">
                {confirmModal.message}
              </p>
              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                >
                  বাতিল (Cancel)
                </button>
                <button
                  type="button"
                  onClick={() => confirmModal.onConfirm()}
                  className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md cursor-pointer transition-all ${
                    confirmModal.isDestructive ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/20' : 'bg-indigo-600 hover:bg-indigo-500'
                  }`}
                >
                  {confirmModal.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </DashboardLayout>
  );
}
