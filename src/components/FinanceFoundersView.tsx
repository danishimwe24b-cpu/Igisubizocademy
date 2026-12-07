import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Landmark,
  PiggyBank,
  Plus,
  Printer,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ExpenseRecord,
  formatRWF,
  FounderTransaction,
  getCurrentMonthKey,
  getMonthLabel,
  getTodayDateStr,
  PAYMENT_METHODS,
  PAYMENT_MONTHS,
  PaymentMethod,
  PaymentRecord,
  SavingsTransaction,
  SchoolConfig,
  slugId,
} from '../types';
import {
  deleteFounderTransaction,
  deleteSavingsTransaction,
  saveFounderTransaction,
  saveSavingsTransaction,
} from '../services/schoolData';

interface FinanceFoundersViewProps {
  uid: string;
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  savingsTransactions: SavingsTransaction[];
  founderTransactions: FounderTransaction[];
  schoolConfig: SchoolConfig;
}

export const FinanceFoundersView: React.FC<FinanceFoundersViewProps> = ({
  uid,
  payments,
  expenses,
  savingsTransactions,
  founderTransactions,
  schoolConfig,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [subTab, setSubTab] = useState<'overview' | 'savings' | 'founders'>(
    'overview',
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Savings Room Form
  const [savType, setSavType] = useState<SavingsTransaction['txType']>('Deposit');
  const [savAmount, setSavAmount] = useState<number>(0);
  const [savDate, setSavDate] = useState<string>(getTodayDateStr());
  const [savNotes, setSavNotes] = useState<string>('');

  // Founders Transaction Form (Dan & Co-Founder Shyaka)
  const [fndTarget, setFndTarget] = useState<'Dan' | 'Shyaka'>('Dan');
  const [fndTxType, setFndTxType] =
    useState<FounderTransaction['txType']>('Profit Distribution');
  const [fndAmount, setFndAmount] = useState<number>(0);
  const [fndDate, setFndDate] = useState<string>(getTodayDateStr());
  const [fndMethod, setFndMethod] = useState<PaymentMethod>('Mobile Money');
  const [fndNotes, setFndNotes] = useState<string>('');
  const [founderFilter, setFounderFilter] = useState<'ALL' | 'Dan' | 'Shyaka'>('ALL');

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

  // Monthly financial waterfall across every month with activity (plus selectedMonth)
  const monthlySummaryMap = useMemo(() => {
    const keys = new Set<string>([selectedMonth]);
    for (const p of payments) keys.add(p.monthKey);
    for (const e of expenses) keys.add(e.monthKey);
    for (const s of savingsTransactions) keys.add(s.monthKey);
    for (const f of founderTransactions) keys.add(f.monthKey);

    const rows = Array.from(keys)
      .sort((a, b) => b.localeCompare(a))
      .map((monthKey) => {
        const revenue = payments
          .filter((p) => p.monthKey === monthKey)
          .reduce((sum, p) => sum + p.amount, 0);
        const totalExpenses = expenses
          .filter((e) => e.monthKey === monthKey)
          .reduce((sum, e) => sum + e.amount, 0);
        const netOperating = revenue - totalExpenses;
        const savingFivePct =
          netOperating > 0 ? Math.round(netOperating * 0.05) : 0;
        const distributablePool =
          netOperating > 0 ? netOperating - savingFivePct : 0;
        const danShare = Math.round(distributablePool / 2);
        const shyakaShare = distributablePool - danShare;

        const autoSavingRecorded = savingsTransactions.some(
          (s) => s.monthKey === monthKey && s.txType === 'Auto 5% Allocation',
        );

        return {
          monthKey,
          revenue,
          totalExpenses,
          netOperating,
          savingFivePct,
          distributablePool,
          danShare,
          shyakaShare,
          autoSavingRecorded,
        };
      });

    return rows;
  }, [payments, expenses, savingsTransactions, founderTransactions, selectedMonth]);

  const currentMonthCalc = useMemo(
    () =>
      monthlySummaryMap.find((r) => r.monthKey === selectedMonth) || {
        monthKey: selectedMonth,
        revenue: 0,
        totalExpenses: 0,
        netOperating: 0,
        savingFivePct: 0,
        distributablePool: 0,
        danShare: 0,
        shyakaShare: 0,
        autoSavingRecorded: false,
      },
    [monthlySummaryMap, selectedMonth],
  );

  // General Savings Room balance & sorted ledger
  const savingsStats = useMemo(() => {
    const sorted = [...savingsTransactions].sort((a, b) =>
      b.txDate.localeCompare(a.txDate),
    );
    let balance = 0;
    let totalIn = 0;
    let totalOut = 0;
    for (const tx of savingsTransactions) {
      if (tx.txType === 'Withdrawal') {
        balance -= tx.amount;
        totalOut += tx.amount;
      } else {
        balance += tx.amount;
        totalIn += tx.amount;
      }
    }
    return { sorted, balance, totalIn, totalOut };
  }, [savingsTransactions]);

  // Founders cumulative & selected-month balances
  const founderStats = useMemo(() => {
    const totalDanEntitled = monthlySummaryMap.reduce(
      (sum, r) => sum + r.danShare,
      0,
    );
    const totalShyakaEntitled = monthlySummaryMap.reduce(
      (sum, r) => sum + r.shyakaShare,
      0,
    );

    const danPaidAll = founderTransactions
      .filter((t) => t.founder === 'Dan')
      .reduce((sum, t) => sum + t.amount, 0);
    const shyakaPaidAll = founderTransactions
      .filter((t) => t.founder === 'Shyaka')
      .reduce((sum, t) => sum + t.amount, 0);

    const danPaidMonth = founderTransactions
      .filter((t) => t.founder === 'Dan' && t.monthKey === selectedMonth)
      .reduce((sum, t) => sum + t.amount, 0);
    const shyakaPaidMonth = founderTransactions
      .filter((t) => t.founder === 'Shyaka' && t.monthKey === selectedMonth)
      .reduce((sum, t) => sum + t.amount, 0);

    const filteredTx = founderTransactions
      .filter((t) => founderFilter === 'ALL' || t.founder === founderFilter)
      .sort((a, b) => b.txDate.localeCompare(a.txDate));

    return {
      totalDanEntitled,
      totalShyakaEntitled,
      danPaidAll,
      shyakaPaidAll,
      danRemainingAll: totalDanEntitled - danPaidAll,
      shyakaRemainingAll: totalShyakaEntitled - shyakaPaidAll,
      danPaidMonth,
      shyakaPaidMonth,
      danRemainingMonth: currentMonthCalc.danShare - danPaidMonth,
      shyakaRemainingMonth: currentMonthCalc.shyakaShare - shyakaPaidMonth,
      filteredTx,
    };
  }, [monthlySummaryMap, founderTransactions, selectedMonth, founderFilter, currentMonthCalc]);

  const handleRecordAuto5PctSaving = async () => {
    if (currentMonthCalc.savingFivePct <= 0) return;
    const id = slugId('sav_5pct', selectedMonth);
    await saveSavingsTransaction(
      {
        id,
        monthKey: selectedMonth,
        txType: 'Auto 5% Allocation',
        amount: currentMonthCalc.savingFivePct,
        txDate: getTodayDateStr(),
        referenceNo: `SAV-${selectedMonth.replace('-', '')}-5PCT`,
        notes: `5% school reserve from ${getMonthLabel(selectedMonth)} net operating surplus (${formatRWF(currentMonthCalc.netOperating)})`,
        recordedByUid: uid,
      },
      true,
    );
    notify(
      `Allocated ${formatRWF(currentMonthCalc.savingFivePct)} (5% saving) for ${getMonthLabel(selectedMonth)} into General Savings Room.`,
    );
  };

  const handleAddSavingsTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savAmount <= 0) return;
    const id = slugId('sav', selectedMonth, savType, String(Date.now()).slice(-5));
    await saveSavingsTransaction(
      {
        id,
        monthKey: selectedMonth,
        txType: savType,
        amount: Number(savAmount),
        txDate: savDate,
        referenceNo: `SAV-${selectedMonth.replace('-', '')}-${String(Date.now()).slice(-4)}`,
        notes: savNotes.trim() || `${savType} transaction`,
        recordedByUid: uid,
      },
      true,
    );
    setSavAmount(0);
    setSavNotes('');
    notify(`Recorded ${savType} of ${formatRWF(savAmount)} in General Savings Room.`);
  };

  const handleAddFounderTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fndAmount <= 0) return;
    const id = slugId('fnd', fndTarget, selectedMonth, String(Date.now()).slice(-5));
    await saveFounderTransaction(
      {
        id,
        monthKey: selectedMonth,
        founder: fndTarget,
        txType: fndTxType,
        amount: Number(fndAmount),
        txDate: fndDate,
        paymentMethod: fndMethod,
        referenceNo: `FND-${fndTarget.toUpperCase()}-${String(Date.now()).slice(-4)}`,
        notes:
          fndNotes.trim() ||
          `${getMonthLabel(selectedMonth)} ${fndTxType} for ${fndTarget}`,
        recordedByUid: uid,
      },
      true,
    );
    setFndAmount(0);
    setFndNotes('');
    notify(
      `Recorded ${formatRWF(fndAmount)} payout transaction to ${fndTarget} for ${getMonthLabel(selectedMonth)}.`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Month Selector */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              School Finance, 5% Savings Room &amp; Founders Profit Split (Dan &amp; Shyaka)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Monthly Waterfall: Revenue − Expenses = Net Surplus → 5% General Savings Reserve → Remaining 95% split 50/50 between Dan &amp; Co-Founder Shyaka
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
            >
              {PAYMENT_MONTHS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Financial Statement
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'overview', label: 'Monthly Revenue & Net Waterfall' },
                { id: 'savings', label: 'General Savings Room (5%)' },
                { id: 'founders', label: 'Founders Ledger (Dan & Shyaka 50/50)' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  subTab === t.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {notice && (
            <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
              {notice}
            </span>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:flex items-center justify-between pb-4 border-b border-slate-300">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/z_5b4a2848.png"
            alt="Igisubizo Academy"
            className="h-12 w-12 object-contain"
          />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {schoolConfig.schoolName} — Monthly Finance, Savings &amp; Founders Statement
            </h2>
            <p className="text-xs text-slate-600">
              {schoolConfig.district} · {schoolConfig.phone} · Period: {getMonthLabel(selectedMonth)}
            </p>
          </div>
        </div>
      </div>

      {/* Selected Month Waterfall Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-medium text-slate-500">
            1. Monthly Revenue
          </span>
          <p className="mt-1.5 text-lg font-bold text-slate-900 font-mono-nums">
            {formatRWF(currentMonthCalc.revenue)}
          </p>
          <span className="text-[11px] text-slate-500">Tuition fees collected</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-medium text-slate-500">
            2. Monthly Expenses
          </span>
          <p className="mt-1.5 text-lg font-bold text-rose-700 font-mono-nums">
            − {formatRWF(currentMonthCalc.totalExpenses)}
          </p>
          <span className="text-[11px] text-slate-500">Operational costs</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-medium text-slate-500">
            3. Net Balance
          </span>
          <p
            className={`mt-1.5 text-lg font-bold font-mono-nums ${
              currentMonthCalc.netOperating >= 0
                ? 'text-emerald-800'
                : 'text-rose-700'
            }`}
          >
            {formatRWF(currentMonthCalc.netOperating)}
          </p>
          <span className="text-[11px] text-slate-500">Revenue − Expenses</span>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <span className="text-[11px] font-semibold text-amber-900">
            4. 5% School Saving
          </span>
          <p className="mt-1.5 text-lg font-bold text-amber-900 font-mono-nums">
            {formatRWF(currentMonthCalc.savingFivePct)}
          </p>
          <span className="text-[11px] text-amber-800">
            {currentMonthCalc.autoSavingRecorded
              ? 'Recorded in Savings Room'
              : 'Pending transfer to Savings'}
          </span>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <span className="text-[11px] font-semibold text-emerald-900">
            5. Dan (50% Remaining)
          </span>
          <p className="mt-1.5 text-lg font-bold text-emerald-900 font-mono-nums">
            {formatRWF(currentMonthCalc.danShare)}
          </p>
          <span className="text-[11px] text-emerald-800 font-mono-nums">
            Paid: {formatRWF(founderStats.danPaidMonth)}
          </span>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <span className="text-[11px] font-semibold text-emerald-900">
            6. Shyaka (50% Remaining)
          </span>
          <p className="mt-1.5 text-lg font-bold text-emerald-900 font-mono-nums">
            {formatRWF(currentMonthCalc.shyakaShare)}
          </p>
          <span className="text-[11px] text-emerald-800 font-mono-nums">
            Paid: {formatRWF(founderStats.shyakaPaidMonth)}
          </span>
        </div>
      </div>

      {/* TAB 1: OVERVIEW WATERFALL HISTORY */}
      {subTab === 'overview' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Monthly Net Distribution Schedule (Revenue − Expenses → 5% Saving → 50/50 Split)
                </h3>
                <p className="text-xs text-slate-500">
                  Every month&apos;s surplus automatically deducts 5% into the General Savings Room before dividing equally between Dan and Co-Founder Shyaka
                </p>
              </div>
            </div>

            {currentMonthCalc.savingFivePct > 0 &&
              !currentMonthCalc.autoSavingRecorded && (
                <button
                  type="button"
                  onClick={handleRecordAuto5PctSaving}
                  className="no-print inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap cursor-pointer"
                >
                  <PiggyBank className="w-4 h-4" />
                  Transfer {getMonthLabel(selectedMonth)} 5% Saving ({formatRWF(currentMonthCalc.savingFivePct)})
                </button>
              )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">Month</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Revenue</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Expenses</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Net Balance</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">5% Saving</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">95% Distributable</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Dan (50%)</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Shyaka (50%)</th>
                  <th className="py-2.5 text-right font-semibold">Saving Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlySummaryMap.map((row) => (
                  <tr
                    key={row.monthKey}
                    className={
                      row.monthKey === selectedMonth
                        ? 'bg-emerald-50/40 font-medium'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {getMonthLabel(row.monthKey)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-nums text-slate-800">
                      {formatRWF(row.revenue)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-nums text-rose-700">
                      {formatRWF(row.totalExpenses)}
                    </td>
                    <td
                      className={`py-2.5 pr-3 text-right font-mono-nums font-bold ${
                        row.netOperating >= 0 ? 'text-emerald-800' : 'text-rose-700'
                      }`}
                    >
                      {formatRWF(row.netOperating)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-nums text-amber-800 font-semibold">
                      {formatRWF(row.savingFivePct)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-nums text-slate-900">
                      {formatRWF(row.distributablePool)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-nums font-semibold text-emerald-900">
                      {formatRWF(row.danShare)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-nums font-semibold text-emerald-900">
                      {formatRWF(row.shyakaShare)}
                    </td>
                    <td className="py-2.5 text-right text-[11px]">
                      {row.savingFivePct <= 0 ? (
                        <span className="text-slate-400">No Surplus</span>
                      ) : row.autoSavingRecorded ? (
                        <span className="font-semibold text-emerald-800">Saved</span>
                      ) : (
                        <span className="font-semibold text-amber-700">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: GENERAL SAVINGS ROOM (5%) */}
      {subTab === 'savings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5">
              <div className="flex items-center justify-between text-amber-900">
                <span className="text-xs font-semibold">General Savings Reserve Balance</span>
                <PiggyBank className="w-4 h-4" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-950 font-mono-nums">
                {formatRWF(savingsStats.balance)}
              </p>
              <p className="text-xs text-amber-800 mt-1">
                Available school reserve fund
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-medium">Total Saved &amp; Deposited</span>
                <ArrowUpRight className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-800 font-mono-nums">
                {formatRWF(savingsStats.totalIn)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Includes 5% monthly allocations &amp; deposits
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-medium">Total Withdrawn</span>
                <ArrowDownRight className="w-4 h-4 text-rose-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-rose-700 font-mono-nums">
                {formatRWF(savingsStats.totalOut)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Approved reserve utilizations
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="no-print space-y-4">
              {currentMonthCalc.savingFivePct > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5">
                  <p className="text-xs font-bold text-amber-950">
                    {getMonthLabel(selectedMonth)} Auto 5% Allocation
                  </p>
                  <p className="text-xs text-amber-900">
                    5% of {formatRWF(currentMonthCalc.netOperating)} net surplus ={' '}
                    <strong className="font-mono-nums">
                      {formatRWF(currentMonthCalc.savingFivePct)}
                    </strong>
                  </p>
                  <button
                    type="button"
                    disabled={currentMonthCalc.autoSavingRecorded}
                    onClick={handleRecordAuto5PctSaving}
                    className="w-full rounded-lg bg-amber-800 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-900 disabled:opacity-50 cursor-pointer"
                  >
                    {currentMonthCalc.autoSavingRecorded
                      ? 'Already Recorded for Selected Month'
                      : 'Record 5% Saving into Savings Room'}
                  </button>
                </div>
              )}

              <form
                onSubmit={handleAddSavingsTx}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <PiggyBank className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Record Savings Transaction
                  </h3>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Transaction Type
                  </label>
                  <select
                    value={savType}
                    onChange={(e) =>
                      setSavType(e.target.value as SavingsTransaction['txType'])
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Deposit">Manual Savings Deposit (+)</option>
                    <option value="Withdrawal">Savings Withdrawal (−)</option>
                    <option value="Auto 5% Allocation">5% Monthly Reserve Allocation (+)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Amount (RWF)
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={savAmount || ''}
                      onChange={(e) => setSavAmount(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={savDate}
                      onChange={(e) => setSavDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purpose / Notes
                  </label>
                  <textarea
                    rows={2}
                    value={savNotes}
                    onChange={(e) => setSavNotes(e.target.value)}
                    placeholder="e.g., Building maintenance reserve or emergency repair"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Save to Savings Room
                </button>
              </form>
            </div>

            <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900 pb-4 border-b border-slate-100">
                General Savings Room Transaction Ledger ({savingsStats.sorted.length})
              </h3>
              {savingsStats.sorted.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No savings transactions recorded yet. Record the selected month&apos;s 5% saving or add a transaction on the left.
                </p>
              ) : (
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Date</th>
                        <th className="py-2 pr-3 font-semibold">Month</th>
                        <th className="py-2 pr-3 font-semibold">Type</th>
                        <th className="py-2 pr-3 font-semibold">Ref &amp; Notes</th>
                        <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                        <th className="no-print py-2 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {savingsStats.sorted.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-mono-nums text-slate-700">
                            {tx.txDate}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">
                            {getMonthLabel(tx.monthKey)}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold">
                            <span
                              className={
                                tx.txType === 'Withdrawal'
                                  ? 'text-rose-700'
                                  : 'text-emerald-800'
                              }
                            >
                              {tx.txType}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">
                            <span className="font-mono-nums text-[11px] text-slate-500">
                              {tx.referenceNo}
                            </span>
                            {tx.notes ? ` · ${tx.notes}` : ''}
                          </td>
                          <td
                            className={`py-2.5 pr-3 text-right font-mono-nums font-bold ${
                              tx.txType === 'Withdrawal'
                                ? 'text-rose-700'
                                : 'text-emerald-800'
                            }`}
                          >
                            {tx.txType === 'Withdrawal' ? '− ' : '+ '}
                            {formatRWF(tx.amount)}
                          </td>
                          <td className="no-print py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => deleteSavingsTransaction(tx.id)}
                              className="text-rose-600 hover:text-rose-800 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FOUNDERS TAB (DAN & CO-FOUNDER SHYAKA) */}
      {subTab === 'founders' && (
        <div className="space-y-6">
          {/* Dan & Shyaka Side-by-Side Balance Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-emerald-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-emerald-800">
                    Founder (50% Remaining Pool)
                  </p>
                  <h3 className="text-base font-bold text-slate-900">Dan</h3>
                </div>
                <Wallet className="w-5 h-5 text-emerald-700" />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500">All-Time Share</span>
                  <p className="font-mono-nums font-bold text-slate-900 mt-0.5">
                    {formatRWF(founderStats.totalDanEntitled)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Total Paid</span>
                  <p className="font-mono-nums font-bold text-emerald-800 mt-0.5">
                    {formatRWF(founderStats.danPaidAll)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Remaining Due</span>
                  <p className="font-mono-nums font-bold text-amber-800 mt-0.5">
                    {formatRWF(founderStats.danRemainingAll)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 font-mono-nums">
                {getMonthLabel(selectedMonth)}: Share {formatRWF(currentMonthCalc.danShare)} · Paid {formatRWF(founderStats.danPaidMonth)} · Balance {formatRWF(founderStats.danRemainingMonth)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-600">
                    Co-Founder (50% Remaining Pool)
                  </p>
                  <h3 className="text-base font-bold text-slate-900">Shyaka</h3>
                </div>
                <Users className="w-5 h-5 text-slate-700" />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500">All-Time Share</span>
                  <p className="font-mono-nums font-bold text-slate-900 mt-0.5">
                    {formatRWF(founderStats.totalShyakaEntitled)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Total Paid</span>
                  <p className="font-mono-nums font-bold text-emerald-800 mt-0.5">
                    {formatRWF(founderStats.shyakaPaidAll)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Remaining Due</span>
                  <p className="font-mono-nums font-bold text-amber-800 mt-0.5">
                    {formatRWF(founderStats.shyakaRemainingAll)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 font-mono-nums">
                {getMonthLabel(selectedMonth)}: Share {formatRWF(currentMonthCalc.shyakaShare)} · Paid {formatRWF(founderStats.shyakaPaidMonth)} · Balance {formatRWF(founderStats.shyakaRemainingMonth)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Dan's Transaction Entry Form */}
            <form
              onSubmit={handleAddFounderTx}
              className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <Wallet className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Dan&apos;s Founder Payout Recorder
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Founder Recipient
                  </label>
                  <select
                    value={fndTarget}
                    onChange={(e) =>
                      setFndTarget(e.target.value as 'Dan' | 'Shyaka')
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white font-semibold"
                  >
                    <option value="Dan">Dan (Founder)</option>
                    <option value="Shyaka">Shyaka (Co-Founder)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Transaction Type
                  </label>
                  <select
                    value={fndTxType}
                    onChange={(e) =>
                      setFndTxType(
                        e.target.value as FounderTransaction['txType'],
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Profit Distribution">Profit Distribution</option>
                    <option value="Advance">Advance</option>
                    <option value="Reimbursement">Reimbursement</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (RWF)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={fndAmount || ''}
                    onChange={(e) => setFndAmount(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Transaction Date
                  </label>
                  <input
                    type="date"
                    required
                    value={fndDate}
                    onChange={(e) => setFndDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={fndMethod}
                  onChange={(e) => setFndMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes / Reference
                </label>
                <textarea
                  rows={2}
                  value={fndNotes}
                  onChange={(e) => setFndNotes(e.target.value)}
                  placeholder="e.g., December 2026 50% founder share payout via MoMo"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Record Transaction to {fndTarget}
              </button>
            </form>

            {/* Founders Ledger Table */}
            <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  Founders Payout &amp; Transaction Ledger ({founderStats.filteredTx.length})
                </h3>
                <div className="no-print flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['ALL', 'Dan', 'Shyaka'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFounderFilter(f)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        founderFilter === f
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {f === 'ALL' ? 'Both Founders' : f}
                    </button>
                  ))}
                </div>
              </div>

              {founderStats.filteredTx.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No transactions recorded to Dan or Co-Founder Shyaka yet.
                </p>
              ) : (
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Date</th>
                        <th className="py-2 pr-3 font-semibold">Founder</th>
                        <th className="py-2 pr-3 font-semibold">Month</th>
                        <th className="py-2 pr-3 font-semibold">Type &amp; Method</th>
                        <th className="py-2 pr-3 font-semibold">Notes</th>
                        <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                        <th className="no-print py-2 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {founderStats.filteredTx.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-mono-nums text-slate-700">
                            {tx.txDate}
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-slate-900">
                            {tx.founder}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">
                            {getMonthLabel(tx.monthKey)}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700">
                            {tx.txType} · {tx.paymentMethod}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-500 max-w-[200px]">
                            {tx.notes || tx.referenceNo}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono-nums font-bold text-emerald-800">
                            {formatRWF(tx.amount)}
                          </td>
                          <td className="no-print py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => deleteFounderTransaction(tx.id)}
                              className="text-rose-600 hover:text-rose-800 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
