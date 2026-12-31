'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import DashboardLayout from '../../components/dashboard-layout';
import ConfirmModal from '../../components/confirm-modal';
import { PageSizeSelector, DataTablePagination, usePagination } from '../../components/pagination';
import { useStore } from '../../contexts/store-context';
import { useAuth } from '../../contexts/auth-context';
import { Transaction } from '../../types';
import { exportToExcel } from '../../lib/excel-export';
import { exportTableToPDF } from '../../lib/pdf-export';
import {
  ArrowDownLeft,
  Plus,
  Search,
  FileSpreadsheet,
  FileText,
  Trash2,
  X,
  Wallet,
  Building2,
  CheckCircle2,
  BarChart3,
  Calendar,
} from 'lucide-react';

const RECEIVED_CATEGORIES: Transaction['category'][] = [
  'Collection',
  'Interest Income',
  'Investment Return',
  'Loan Repayment',
  'Donation',
  'Fine',
  'Transfer',
  'Other',
];

export default function ReceivedTransactionsPage() {
  const { transactions, addReceivedTransaction, deleteTransaction, members } = useStore();
  const { user, hasPermission } = useAuth();

  const canCreate =
    user?.role === 'super_admin' ||
    hasPermission('accounting', 'create') ||
    hasPermission('collections', 'create');
  const canDelete =
    user?.role === 'super_admin' || hasPermission('accounting', 'delete');

  // Filters
  const [accountFilter, setAccountFilter] = useState<'all' | 'cash' | 'bank' | 'investment'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal state for recording new received transaction
  const [modalOpen, setModalOpen] = useState(false);
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txAccount, setTxAccount] = useState<'cash' | 'bank'>('cash');
  const [txMethod, setTxMethod] = useState<'cash' | 'bank' | 'bkash' | 'nagad' | 'rocket'>('cash');
  const [txCategory, setTxCategory] = useState<Transaction['category']>('Collection');
  const [txAmount, setTxAmount] = useState<string>('');
  const [txReceivedFrom, setTxReceivedFrom] = useState<string>('');
  const [txReference, setTxReference] = useState<string>('');
  const [txDescription, setTxDescription] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-BD', {
      style: 'currency',
      currency: 'BDT',
      maximumFractionDigits: 0,
    }).format(val || 0);

  // All incoming (credit) transactions
  const receivedTransactions = useMemo(() => {
    return transactions
      .filter((t) => t.type === 'credit')
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receivedTransactions.filter((t) => {
      if (accountFilter !== 'all' && t.account !== accountFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;
      if (q) {
        const matchDesc = t.description?.toLowerCase().includes(q);
        const matchRef = t.referenceId?.toLowerCase().includes(q);
        const matchFrom = t.receivedFrom?.toLowerCase().includes(q);
        const matchBy = t.receivedBy?.toLowerCase().includes(q);
        const matchCat = t.category?.toLowerCase().includes(q);
        if (!matchDesc && !matchRef && !matchFrom && !matchBy && !matchCat) return false;
      }
      return true;
    });
  }, [receivedTransactions, accountFilter, categoryFilter, dateFrom, dateTo, searchQuery]);

  const metrics = useMemo(() => {
    const totalAmount = filtered.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const cashAmount = filtered
      .filter((t) => t.account === 'cash')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const bankAmount = filtered
      .filter((t) => t.account === 'bank')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const todayStr = new Date().toISOString().split('T')[0];
    const todayAmount = receivedTransactions
      .filter((t) => t.date === todayStr)
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    return {
      totalCount: filtered.length,
      totalAmount,
      cashAmount,
      bankAmount,
      todayAmount,
    };
  }, [filtered, receivedTransactions]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems,
    paginatedItems,
  } = usePagination(filtered, 20);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(txAmount);
    if (!numericAmount || numericAmount <= 0) {
      alert('Please enter a valid positive amount.');
      return;
    }
    if (!txDescription.trim()) {
      alert('Please enter a description for this transaction.');
      return;
    }

    addReceivedTransaction({
      date: txDate,
      account: txAccount,
      amount: numericAmount,
      category: txCategory,
      description: txDescription.trim(),
      referenceId: txReference.trim() || undefined,
      receivedFrom: txReceivedFrom.trim() || undefined,
      receivedBy: user?.name || 'Admin',
      paymentMethod: txMethod,
    });

    setModalOpen(false);
    setTxAmount('');
    setTxReceivedFrom('');
    setTxReference('');
    setTxDescription('');
    showToast(`Received transaction of ${formatCurrency(numericAmount)} recorded successfully!`);
  };

  const handleExportExcel = () => {
    const rows: Record<string, any>[] = filtered.map((t, idx) => ({
      SL: idx + 1,
      Date: t.date,
      'Reference ID': t.referenceId || t.id,
      Account: (t.account || '').toUpperCase(),
      Method: (t.paymentMethod || t.account || '').toUpperCase(),
      Category: t.category,
      'Received From': t.receivedFrom || '-',
      'Received By': t.receivedBy || '-',
      Description: t.description,
      'Amount (BDT)': Number(t.amount) || 0,
    }));
    rows.push({
      SL: '',
      Date: 'TOTAL',
      'Reference ID': '',
      Account: '',
      Method: '',
      Category: '',
      'Received From': '',
      'Received By': '',
      Description: `Total ${filtered.length} Received Transactions`,
      'Amount (BDT)': metrics.totalAmount,
    });
    exportToExcel(
      rows,
      `FDC_RECEIVED_TRANSACTIONS_${new Date().toISOString().split('T')[0]}`,
      'Received_Transactions'
    );
  };

  const handleExportPDF = () => {
    const columns = [
      { key: 'sl', label: 'SL', align: 'center' as const, widthRatio: 0.7 },
      { key: 'date', label: 'Date', widthRatio: 1.5 },
      { key: 'ref', label: 'Reference', widthRatio: 1.8 },
      { key: 'account', label: 'Account', widthRatio: 1.2 },
      { key: 'category', label: 'Category', widthRatio: 1.8 },
      { key: 'receivedFrom', label: 'Received From', widthRatio: 2.2 },
      { key: 'description', label: 'Description', widthRatio: 3.0 },
      { key: 'amountText', label: 'Amount (BDT)', align: 'right' as const, widthRatio: 2.0 },
    ];
    const rows = filtered.map((t, idx) => ({
      sl: idx + 1,
      date: t.date,
      ref: t.referenceId || t.id,
      account: (t.account || '').toUpperCase(),
      category: t.category,
      receivedFrom: t.receivedFrom || '-',
      description: t.description,
      amountText: `${(Number(t.amount) || 0).toLocaleString()} TK`,
    }));
    exportTableToPDF(
      rows,
      columns,
      'RECEIVED TRANSACTIONS STATEMENT',
      `FDC_RECEIVED_TRANSACTIONS_${new Date().toISOString().split('T')[0]}`,
      {
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        period: dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : 'All Time',
        totalRecords: filtered.length,
        totalAmountText: formatCurrency(metrics.totalAmount),
      }
    );
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[var(--foreground)] tracking-tight">
                Received Transactions
              </h1>
              <p className="text-xs text-[var(--muted-foreground)]">
                Record, track, and manage all incoming cash, bank, and mobile banking receipts
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <Link
              href="/reports?type=received_transaction"
              className="px-3.5 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-400 border border-indigo-500/30 text-xs font-bold inline-flex items-center space-x-1.5 transition-all"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>View Report</span>
            </Link>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filtered.length === 0}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={filtered.length === 0}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Received Transaction</span>
              </button>
            )}
          </div>
        </div>

        {/* Toast */}
        {toastMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm">
            <span className="text-[11px] font-bold text-[var(--muted-foreground)] uppercase">Total Received</span>
            <p className="text-xl font-black text-emerald-400 mt-1">{formatCurrency(metrics.totalAmount)}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">{metrics.totalCount} transaction(s)</p>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[var(--muted-foreground)] uppercase">Cash Received</span>
              <Wallet className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-xl font-black text-amber-400 mt-1">{formatCurrency(metrics.cashAmount)}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">Cash drawer inflows</p>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[var(--muted-foreground)] uppercase">Bank Received</span>
              <Building2 className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-xl font-black text-sky-400 mt-1">{formatCurrency(metrics.bankAmount)}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">Bank / MFS deposits</p>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[var(--muted-foreground)] uppercase">Today&apos;s Received</span>
              <Calendar className="w-4 h-4 text-indigo-400" />
            </div>
            <p className="text-xl font-black text-indigo-400 mt-1">{formatCurrency(metrics.todayAmount)}</p>
            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">Incoming today</p>
          </div>
        </div>

        {/* Filters */}
        <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-[var(--muted-foreground)] font-bold mb-1">Account</label>
            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value as any)}
              className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl font-semibold text-[var(--foreground)] cursor-pointer"
            >
              <option value="all">All Accounts</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="investment">Investment</option>
            </select>
          </div>
          <div>
            <label className="block text-[var(--muted-foreground)] font-bold mb-1">Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl font-semibold text-[var(--foreground)] cursor-pointer"
            >
              <option value="all">All Categories</option>
              {RECEIVED_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[var(--muted-foreground)] font-bold mb-1">Date From</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
            />
          </div>
          <div>
            <label className="block text-[var(--muted-foreground)] font-bold mb-1">Date To</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
            />
          </div>
          <div>
            <label className="block text-[var(--muted-foreground)] font-bold mb-1">Search</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Ref, sender, description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="rounded-2xl bg-[var(--card)] border border-[var(--border)] overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--secondary)]/40 text-[11px] font-black uppercase text-[var(--muted-foreground)] tracking-wider">
                  <th className="py-3 px-4 w-12 text-center">SL</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Account / Method</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Received From</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Received By</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  {canDelete && <th className="py-3 px-4 text-center">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-xs">
                {paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={canDelete ? 10 : 9} className="py-12 text-center text-[var(--muted-foreground)]">
                      No received transactions found.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((tx, idx) => {
                    const sl = pageSize === -1 ? idx + 1 : (currentPage - 1) * pageSize + idx + 1;
                    return (
                      <tr key={tx.id} className="hover:bg-[var(--accent)]/40 transition-colors">
                        <td className="py-3 px-4 text-center font-mono text-[var(--muted-foreground)]">{sl}</td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap text-[var(--muted-foreground)]">{tx.date}</td>
                        <td className="py-3 px-4 font-mono text-indigo-400 font-semibold whitespace-nowrap">
                          {tx.referenceId || tx.id}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                            tx.account === 'cash'
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                              : 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                          }`}>
                            {tx.account}
                          </span>
                          {tx.paymentMethod && tx.paymentMethod !== tx.account && (
                            <span className="ml-1 text-[10px] uppercase text-[var(--muted-foreground)] font-semibold">
                              ({tx.paymentMethod})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[var(--foreground)] whitespace-nowrap">
                          {tx.category}
                        </td>
                        <td className="py-3 px-4 text-[var(--foreground)]">
                          {tx.receivedFrom || '-'}
                        </td>
                        <td className="py-3 px-4 text-[var(--muted-foreground)] max-w-xs truncate" title={tx.description}>
                          {tx.description}
                        </td>
                        <td className="py-3 px-4 text-[var(--muted-foreground)] whitespace-nowrap">
                          {tx.receivedBy || '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-emerald-400 whitespace-nowrap">
                          {formatCurrency(tx.amount)}
                        </td>
                        {canDelete && (
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(tx)}
                              className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                              title="Delete Transaction"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <PageSizeSelector pageSize={pageSize} onPageSizeChange={setPageSize} />
            <DataTablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              totalItems={totalItems}
              pageSize={pageSize}
            />
          </div>
        </div>
      </div>

      {/* Add Received Transaction Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-[var(--border)]">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                  <ArrowDownLeft className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-[var(--foreground)]">Record Received Transaction</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--accent)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[var(--foreground)] mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[var(--foreground)] mb-1">Amount (BDT) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="e.g. 5000"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)] font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[var(--foreground)] mb-1">Account *</label>
                  <select
                    value={txAccount}
                    onChange={(e) => {
                      const val = e.target.value as 'cash' | 'bank';
                      setTxAccount(val);
                      if (val === 'cash') setTxMethod('cash');
                      else if (txMethod === 'cash') setTxMethod('bank');
                    }}
                    className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl font-semibold text-[var(--foreground)] cursor-pointer"
                  >
                    <option value="cash">Cash Account</option>
                    <option value="bank">Bank Account</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[var(--foreground)] mb-1">Payment Method</label>
                  <select
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value as any)}
                    className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl font-semibold text-[var(--foreground)] cursor-pointer"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="rocket">Rocket</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[var(--foreground)] mb-1">Category *</label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value as Transaction['category'])}
                    className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl font-semibold text-[var(--foreground)] cursor-pointer"
                  >
                    {RECEIVED_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[var(--foreground)] mb-1">Reference / Receipt No</label>
                  <input
                    type="text"
                    placeholder="Optional reference ID"
                    value={txReference}
                    onChange={(e) => setTxReference(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[var(--foreground)] mb-1">Received From</label>
                <input
                  type="text"
                  list="fdc-members-datalist"
                  placeholder="Member name, bank, or donor..."
                  value={txReceivedFrom}
                  onChange={(e) => setTxReceivedFrom(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                />
                <datalist id="fdc-members-datalist">
                  {members.map((m) => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block font-bold text-[var(--foreground)] mb-1">Description *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Details about this received payment..."
                  value={txDescription}
                  onChange={(e) => setTxDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)] resize-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--secondary)] text-[var(--foreground)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                >
                  Save Transaction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Received Transaction"
        message={`Are you sure you want to delete this received transaction (${deleteTarget ? formatCurrency(deleteTarget.amount) : ''} — ${deleteTarget?.description || ''})?`}
        confirmText="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteTransaction(deleteTarget.id);
            showToast('Received transaction deleted.');
            setDeleteTarget(null);
          }
        }}
      />
    </DashboardLayout>
  );
}
