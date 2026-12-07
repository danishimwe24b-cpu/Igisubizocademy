import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Database,
  DollarSign,
  Target,
  TrendingUp,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  ExpenseRecord,
  formatRWF,
  getCurrentMonthKey,
  getMonthLabel,
  GradeRecord,
  PAYMENT_MONTHS,
  PaymentRecord,
  SavingsTransaction,
  SchoolConfig,
  StaffTask,
  Student,
  SubjectConfig,
  SubjectName,
  Teacher,
  WeeklyStaffReport,
} from '../types';

interface DashboardViewProps {
  students: Student[];
  teachers: Teacher[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  subjectConfigs: SubjectConfig[];
  grades: GradeRecord[];
  schoolConfig: SchoolConfig;
  availableSubjects: string[];
  availableClasses: string[];
  staffTasks: StaffTask[];
  savingsTransactions: SavingsTransaction[];
  weeklyReports: WeeklyStaffReport[];
  isAdmin: boolean;
  onSeedSampleData: () => Promise<void>;
  onNavigate: (
    tab:
      | 'admin'
      | 'payments'
      | 'dropouts'
      | 'teacher'
      | 'reports'
      | 'finance'
      | 'progress',
  ) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  students,
  teachers,
  payments,
  expenses,
  subjectConfigs,
  grades,
  schoolConfig,
  availableSubjects,
  availableClasses,
  staffTasks,
  savingsTransactions,
  weeklyReports,
  isAdmin,
  onSeedSampleData,
  onNavigate,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [selectedSubject, setSelectedSubject] = useState<SubjectName>('Mathematics');
  const [academicTab, setAcademicTab] = useState<'units' | 'progress'>('units');
  const [seeding, setSeeding] = useState(false);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'active'),
    [students],
  );
  const droppedStudents = useMemo(
    () => students.filter((s) => s.status === 'inactive'),
    [students],
  );

  // Payment stats for selectedMonth
  const paymentStats = useMemo(() => {
    const eligibleStudents = activeStudents.filter(
      (s) => s.registeredMonth <= selectedMonth,
    );
    const newlyRegistered = activeStudents.filter(
      (s) => s.registeredMonth === selectedMonth,
    );
    const monthPayments = payments.filter((p) => p.monthKey === selectedMonth);
    const paidStudentIds = new Set(monthPayments.map((p) => p.studentId));

    const paidCount = eligibleStudents.filter((s) =>
      paidStudentIds.has(s.id),
    ).length;
    const unpaidCount = Math.max(0, eligibleStudents.length - paidCount);
    const collectedAmount = monthPayments.reduce((sum, p) => sum + p.amount, 0);
    const unpaidAmount = eligibleStudents
      .filter((s) => !paidStudentIds.has(s.id))
      .reduce((sum, s) => sum + s.monthlyFee, 0);

    // Late total payments: payments recorded for an earlier month (isLatePayment or paidMonthKey > monthKey)
    const allLatePayments = payments.filter(
      (p) => p.isLatePayment || p.paidMonthKey > p.monthKey,
    );
    const latePaymentsForMonth = monthPayments.filter(
      (p) => p.isLatePayment || p.paidMonthKey > p.monthKey,
    );
    const totalLateAmount = allLatePayments.reduce((sum, p) => sum + p.amount, 0);

    return {
      registeredInMonth: eligibleStudents.length,
      newlyRegisteredCount: newlyRegistered.length,
      paidCount,
      unpaidCount,
      collectedAmount,
      unpaidAmount,
      allLateCount: allLatePayments.length,
      totalLateAmount,
      lateForSelectedMonthCount: latePaymentsForMonth.length,
      allLatePayments,
    };
  }, [activeStudents, payments, selectedMonth]);

  // Monthly expenses for selectedMonth
  const monthlyExpenseStats = useMemo(() => {
    const monthExpenses = expenses.filter((e) => e.monthKey === selectedMonth);
    const total = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
    const byCategory = monthExpenses.reduce<Record<string, number>>((acc, e) => {
      acc[e.category] = (acc[e.category] || 0) + e.amount;
      return acc;
    }, {});
    return { items: monthExpenses, total, byCategory };
  }, [expenses, selectedMonth]);

  // Unit coverage for selectedSubject
  const unitCoverageRows = useMemo(() => {
    const configs = subjectConfigs.filter(
      (c) =>
        c.subject === selectedSubject &&
        c.term === schoolConfig.currentTerm,
    );
    const totalUnits = configs.reduce((sum, c) => sum + c.totalUnits, 0);
    const coveredUnits = configs.reduce((sum, c) => sum + c.unitsCovered, 0);
    const pct = totalUnits > 0 ? Math.round((coveredUnits / totalUnits) * 100) : 0;
    return { configs, totalUnits, coveredUnits, pct };
  }, [subjectConfigs, selectedSubject, schoolConfig.currentTerm]);

  // Class average per subject (across active students' recorded grades)
  const classSubjectAverages = useMemo(() => {
    const activeClasses = availableClasses.filter((cls) =>
      activeStudents.some((s) => s.className === cls),
    );
    return activeClasses.map((cls) => {
      const subjectAverages: Record<SubjectName, number | null> = {};

      for (const subj of availableSubjects) {
        subjectAverages[subj] = null;
        const cfg = subjectConfigs.find(
          (c) =>
            c.className === cls &&
            c.subject === subj &&
            c.term === schoolConfig.currentTerm,
        );
        const maxTotal = cfg ? cfg.euMax + cfg.paMax + cfg.etMax : 100;
        const classGrades = grades.filter(
          (g) =>
            g.className === cls &&
            g.subject === subj &&
            g.term === schoolConfig.currentTerm,
        );
        if (classGrades.length > 0 && maxTotal > 0) {
          const avgPct =
            classGrades.reduce(
              (sum, g) =>
                sum + ((g.euScore + g.paScore + g.etScore) / maxTotal) * 100,
              0,
            ) / classGrades.length;
          subjectAverages[subj] = Math.round(avgPct * 10) / 10;
        }
      }

      return { className: cls, subjectAverages };
    });
  }, [
    availableClasses,
    availableSubjects,
    activeStudents,
    grades,
    subjectConfigs,
    schoolConfig.currentTerm,
  ]);

  const financialAndOpsStats = useMemo(() => {
    const netSurplus =
      paymentStats.collectedAmount - monthlyExpenseStats.total;
    const fivePctSaving = netSurplus > 0 ? Math.round(netSurplus * 0.05) : 0;
    const founderHalf = netSurplus > 0 ? Math.round((netSurplus - fivePctSaving) / 2) : 0;
    const savingsBalance = savingsTransactions.reduce(
      (sum, tx) => (tx.txType === 'Withdrawal' ? sum - tx.amount : sum + tx.amount),
      0,
    );
    const pendingTasks = staffTasks.filter((t) => t.status !== 'Completed').length;
    return {
      netSurplus,
      fivePctSaving,
      founderHalf,
      savingsBalance,
      pendingTasks,
      reportsCount: weeklyReports.length,
    };
  }, [
    paymentStats.collectedAmount,
    monthlyExpenseStats.total,
    savingsTransactions,
    staffTasks,
    weeklyReports.length,
  ]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSampleData();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Empty database welcome banner */}
      {students.length === 0 && teachers.length === 0 && isAdmin && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Welcome to Igisubizo Academy · Karongi, Kiziba Camp
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Your database is ready. Load all 45 registered students (P2B, P4A, P4B), sample teachers, timetables, and Karongi / Kiziba CAMIS headers in one click, or manage records in the Administration Room.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            <span>
              {seeding
                ? 'Registering 45 Students & Sample Data...'
                : 'Load 45 CSV Students & Sample School Data'}
            </span>
          </button>
        </div>
      )}

      {/* Top 4 KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Active Students</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-nums">
            {activeStudents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {paymentStats.newlyRegisteredCount} new in {getMonthLabel(selectedMonth)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Dropouts (Inactive)</span>
            <UserMinus className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-nums">
            {droppedStudents.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('dropouts')}
            className="mt-1 text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
          >
            Manage Dropout Registry
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Monthly Expenses</span>
            <DollarSign className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-nums">
            {formatRWF(monthlyExpenseStats.total)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {monthlyExpenseStats.items.length} entries · {getMonthLabel(selectedMonth)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Weekly School Goal</span>
            <Target className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-nums">
            {schoolConfig.weeklyGoalProgress}%
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-700 transition-all"
              style={{ width: `${schoolConfig.weeklyGoalProgress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Executive Waterfall, Savings Room, Staff Tasks & Weekly Reports Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <span className="text-xs font-medium text-emerald-900">
            Net Monthly Surplus ({getMonthLabel(selectedMonth)})
          </span>
          <p className="mt-1 text-xl font-bold text-emerald-950 font-mono-nums">
            {formatRWF(financialAndOpsStats.netSurplus)}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="mt-1 text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer"
          >
            Dan / Shyaka Split: {formatRWF(financialAndOpsStats.founderHalf)} each →
          </button>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <span className="text-xs font-medium text-amber-900">
            5% General Savings Reserve
          </span>
          <p className="mt-1 text-xl font-bold text-amber-950 font-mono-nums">
            {formatRWF(financialAndOpsStats.savingsBalance)}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="mt-1 text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
          >
            This month 5%: {formatRWF(financialAndOpsStats.fivePctSaving)} · Open Savings →
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-600">
            Staff Tasks &amp; Accountability
          </span>
          <p className="mt-1 text-xl font-bold text-slate-900 font-mono-nums">
            {financialAndOpsStats.pendingTasks} Pending
          </p>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="mt-1 text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer"
          >
            {staffTasks.length} total tasks · Assign in Admin →
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-600">
            Weekly Staff Reports &amp; Progress
          </span>
          <p className="mt-1 text-xl font-bold text-slate-900 font-mono-nums">
            {financialAndOpsStats.reportsCount} Submitted
          </p>
          <div className="mt-1 flex items-center gap-3 text-[11px] font-semibold text-emerald-800">
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="hover:underline cursor-pointer"
            >
              AI Summary →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="hover:underline cursor-pointer"
            >
              Progress &amp; Stories →
            </button>
          </div>
        </div>
      </div>

      {/* Section 1: Payment Status Per Month + Late Total Payment */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Monthly Fee Payment Status
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track registered, paid, unpaid, new registrations, and late previous-month payments
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label htmlFor="dash-month" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Select Month
            </label>
            <select
              id="dash-month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              {PAYMENT_MONTHS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Payments
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
            <span className="text-xs text-slate-500">Registered Students</span>
            <p className="mt-1 text-xl font-bold text-slate-900 font-mono-nums">
              {paymentStats.registeredInMonth}
            </p>
            <span className="text-[11px] text-slate-500">
              Active by {getMonthLabel(selectedMonth)}
            </span>
          </div>

          <div className="rounded-lg bg-emerald-50/60 p-4 border border-emerald-100">
            <span className="text-xs text-emerald-800 font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Paid
            </span>
            <p className="mt-1 text-xl font-bold text-emerald-900 font-mono-nums">
              {paymentStats.paidCount}
            </p>
            <span className="text-[11px] text-emerald-800 font-mono-nums">
              {formatRWF(paymentStats.collectedAmount)}
            </span>
          </div>

          <div className="rounded-lg bg-rose-50/60 p-4 border border-rose-100">
            <span className="text-xs text-rose-700 font-medium flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5" />
              Not Paid
            </span>
            <p className="mt-1 text-xl font-bold text-rose-900 font-mono-nums">
              {paymentStats.unpaidCount}
            </p>
            <span className="text-[11px] text-rose-700 font-mono-nums">
              {formatRWF(paymentStats.unpaidAmount)} due
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
            <span className="text-xs text-slate-500">New Students This Month</span>
            <p className="mt-1 text-xl font-bold text-slate-900 font-mono-nums">
              {paymentStats.newlyRegisteredCount}
            </p>
            <span className="text-[11px] text-slate-500">
              Registered in {selectedMonth}
            </span>
          </div>

          <div className="rounded-lg bg-amber-50/70 p-4 border border-amber-200 col-span-2 lg:col-span-1">
            <span className="text-xs text-amber-800 font-medium flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Late Total Payment
            </span>
            <p className="mt-1 text-xl font-bold text-amber-900 font-mono-nums">
              {formatRWF(paymentStats.totalLateAmount)}
            </p>
            <span className="text-[11px] text-amber-800">
              {paymentStats.allLateCount} total late · {paymentStats.lateForSelectedMonthCount} in {selectedMonth}
            </span>
          </div>
        </div>

        {paymentStats.allLatePayments.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700 mb-2">
              Recent Late Previous-Month Payments Recorded
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Student</th>
                    <th className="py-2 pr-3 font-medium">Class</th>
                    <th className="py-2 pr-3 font-medium">For Month</th>
                    <th className="py-2 pr-3 font-medium">Paid On</th>
                    <th className="py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paymentStats.allLatePayments.slice(0, 5).map((lp) => (
                    <tr key={lp.id}>
                      <td className="py-2 pr-3 font-medium text-slate-900">
                        {lp.studentName}
                      </td>
                      <td className="py-2 pr-3 text-slate-600">{lp.className}</td>
                      <td className="py-2 pr-3 text-amber-800 font-medium">
                        {getMonthLabel(lp.monthKey)}
                      </td>
                      <td className="py-2 pr-3 text-slate-600 font-mono-nums">
                        {lp.paidDate}
                      </td>
                      <td className="py-2 text-right font-mono-nums font-semibold text-slate-900">
                        {formatRWF(lp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Unit Covered & Class Progress per Subject */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setAcademicTab('units')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                academicTab === 'units'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Units Covered by Subject
            </button>
            <button
              type="button"
              onClick={() => setAcademicTab('progress')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                academicTab === 'progress'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Class Average per Subject
            </button>
          </div>

          {academicTab === 'units' && (
            <div className="flex items-center gap-3">
              <label htmlFor="dash-subject" className="text-xs font-medium text-slate-600">
                Subject
              </label>
              <select
                id="dash-subject"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value as SubjectName)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                {availableSubjects.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {academicTab === 'units' ? (
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                <span className="text-sm font-semibold text-slate-900">
                  {selectedSubject} · {schoolConfig.currentTerm}
                </span>
              </div>
              <div className="text-xs text-slate-600 font-mono-nums">
                {unitCoverageRows.coveredUnits} / {unitCoverageRows.totalUnits} units covered ({unitCoverageRows.pct}%)
              </div>
            </div>

            {unitCoverageRows.configs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center">
                <p className="text-sm text-slate-600">
                  No syllabus unit targets logged yet for {selectedSubject} in {schoolConfig.currentTerm}.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('teacher')}
                  className="mt-2 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                >
                  Record units in Teacher Portal
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {unitCoverageRows.configs.map((cfg) => {
                  const pct =
                    cfg.totalUnits > 0
                      ? Math.round((cfg.unitsCovered / cfg.totalUnits) * 100)
                      : 0;
                  return (
                    <div
                      key={cfg.id}
                      className="rounded-lg border border-slate-200 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          Class {cfg.className}
                        </span>
                        <span className="text-xs font-mono-nums text-emerald-800 font-semibold">
                          {cfg.unitsCovered}/{cfg.totalUnits} units
                        </span>
                      </div>
                      <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-emerald-700"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 font-mono-nums">
                        <span>{pct}% complete</span>
                        <span>Max: {cfg.euMax + cfg.paMax + cfg.etMax} pts</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-5">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                Student Progress — Class Average (%) per Subject ({schoolConfig.currentTerm})
              </h3>
            </div>
            {classSubjectAverages.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Add active students and record subject grades to view class averages.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4 font-semibold">Class</th>
                      {availableSubjects.map((subj) => (
                        <th key={subj} className="py-2.5 px-3 text-right font-semibold">
                          {subj}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classSubjectAverages.map((row) => (
                      <tr key={row.className} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-4 font-bold text-slate-900">
                          {row.className}
                        </td>
                        {availableSubjects.map((subj) => {
                          const val = row.subjectAverages[subj] ?? null;
                          return (
                            <td
                              key={subj}
                              className="py-2.5 px-3 text-right font-mono-nums"
                            >
                              {val === null ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <span
                                  className={`font-semibold ${
                                    val >= 70
                                      ? 'text-emerald-700'
                                      : val >= 50
                                        ? 'text-amber-700'
                                        : 'text-rose-700'
                                  }`}
                                >
                                  {val.toFixed(1)}%
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 3: Monthly Expenses + Weekly Goals (School & Each Teacher) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Expenses */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Monthly Expenses · {getMonthLabel(selectedMonth)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Total spent: <span className="font-mono-nums font-semibold text-slate-900">{formatRWF(monthlyExpenseStats.total)}</span>
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Add Expense
              </button>
            )}
          </div>

          {monthlyExpenseStats.items.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No expenses recorded for {getMonthLabel(selectedMonth)}.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {monthlyExpenseStats.items.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{ex.title}</p>
                    <p className="text-slate-500">
                      {ex.category} · {ex.expenseDate}
                    </p>
                  </div>
                  <span className="font-mono-nums font-semibold text-slate-900">
                    {formatRWF(ex.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Weekly School Goal & Each Teacher's Weekly Goals */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">
              Weekly Goals & Teacher Targets
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              School Goal: {schoolConfig.weeklySchoolGoal}
            </p>
          </div>

          {teachers.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No teacher accounts created yet.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {teachers.map((t) => (
                <div key={t.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900">
                        {t.fullName}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-500">
                        {t.assignedSubjects.join(', ')}
                      </span>
                    </div>
                    <span className="font-mono-nums font-semibold text-emerald-800">
                      {t.weeklyGoalProgress}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{t.weeklyGoal}</p>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-700"
                      style={{ width: `${t.weeklyGoalProgress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
