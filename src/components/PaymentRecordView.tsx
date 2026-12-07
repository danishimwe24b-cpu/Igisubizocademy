import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Printer,
  Receipt,
  Trash2,
  Users,
} from 'lucide-react';
import {
  formatRWF,
  getCurrentMonthKey,
  getMonthLabel,
  getTodayDateStr,
  PAYMENT_METHODS,
  PAYMENT_MONTHS,
  PaymentMethod,
  PaymentRecord,
  SchoolConfig,
  Student,
} from '../types';
import { deletePaymentRecord, savePaymentRecord } from '../services/schoolData';

interface PaymentRecordViewProps {
  uid: string;
  students: Student[];
  payments: PaymentRecord[];
  availableClasses: string[];
  schoolConfig: SchoolConfig;
}

interface ReceiptViewData {
  receiptNo: string;
  title: string;
  parentName?: string;
  parentPhone?: string;
  monthKey: string;
  paidDate: string;
  paymentMethod: PaymentMethod;
  items: Array<{
    studentName: string;
    uniqueIdentifier: string;
    className: string;
    amount: number;
    isLate: boolean;
  }>;
  totalAmount: number;
}

function normalizeParentKey(s: Student): string {
  const name = (s.parentName || '').trim().toLowerCase();
  const phone = (s.parentPhone || '').replace(/\s+/g, '').trim();
  if (!name && !phone) return '';
  return `${name}|${phone}`;
}

export const PaymentRecordView: React.FC<PaymentRecordViewProps> = ({
  uid,
  students,
  payments,
  availableClasses,
  schoolConfig,
}) => {
  const currentCalendarMonth = getCurrentMonthKey();
  const [selectedMonth, setSelectedMonth] = useState<string>(currentCalendarMonth);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [search, setSearch] = useState('');
  const [methodModalStudent, setMethodModalStudent] = useState<Student | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Mobile Money');
  const [paidAmount, setPaidAmount] = useState<number>(25000);
  const [paidDate, setPaidDate] = useState<string>(getTodayDateStr());
  const [notice, setNotice] = useState<string | null>(null);

  // Same-parent combined payment modal
  const [parentBatchModal, setParentBatchModal] = useState<{
    parentKey: string;
    parentName: string;
    parentPhone: string;
    siblings: Student[];
  } | null>(null);
  const [selectedSiblingIds, setSelectedSiblingIds] = useState<string[]>([]);
  const [siblingAmounts, setSiblingAmounts] = useState<Record<string, number>>({});

  // Official Receipt Modal
  const [activeReceipt, setActiveReceipt] = useState<ReceiptViewData | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'active'),
    [students],
  );

  // Group siblings by normalized parent key (only where >= 2 active students share parent)
  const siblingGroupsMap = useMemo(() => {
    const groups = new Map<string, Student[]>();
    for (const s of activeStudents) {
      const key = normalizeParentKey(s);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(s);
    }
    return groups;
  }, [activeStudents]);

  const monthPaymentsMap = useMemo(() => {
    const map = new Map<string, PaymentRecord>();
    for (const p of payments) {
      if (p.monthKey === selectedMonth) {
        map.set(p.studentId, p);
      }
    }
    return map;
  }, [payments, selectedMonth]);

  const rows = useMemo(() => {
    return activeStudents
      .filter((s) => {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (
          search.trim() &&
          !s.fullName.toLowerCase().includes(search.toLowerCase()) &&
          !s.uniqueIdentifier.toLowerCase().includes(search.toLowerCase()) &&
          !(s.parentName || '').toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }
        const paid = monthPaymentsMap.has(s.id);
        if (statusFilter === 'PAID' && !paid) return false;
        if (statusFilter === 'UNPAID' && paid) return false;
        return true;
      })
      .map((s) => {
        const key = normalizeParentKey(s);
        const siblings = key ? siblingGroupsMap.get(key) || [s] : [s];
        return {
          student: s,
          payment: monthPaymentsMap.get(s.id) || null,
          siblings,
          hasSiblings: siblings.length > 1,
        };
      });
  }, [activeStudents, classFilter, search, statusFilter, monthPaymentsMap, siblingGroupsMap]);

  const multiChildParents = useMemo(() => {
    const list: Array<{
      key: string;
      parentName: string;
      parentPhone: string;
      siblings: Student[];
    }> = [];
    for (const [key, sibs] of siblingGroupsMap.entries()) {
      if (sibs.length > 1) {
        list.push({
          key,
          parentName: sibs[0].parentName || 'Parent / Guardian',
          parentPhone: sibs[0].parentPhone || '',
          siblings: sibs,
        });
      }
    }
    return list;
  }, [siblingGroupsMap]);

  const isPreviousMonthSelected = selectedMonth < currentCalendarMonth;
  const isFutureMonthSelected = selectedMonth > currentCalendarMonth;

  const openRecordModal = (s: Student) => {
    setMethodModalStudent(s);
    setPaidAmount(s.monthlyFee);
    setPaidDate(getTodayDateStr());
    setPaymentMethod('Mobile Money');
  };

  const openParentBatchModal = (
    parentKey: string,
    parentName: string,
    parentPhone: string,
    siblings: Student[],
  ) => {
    const unpaidSiblings = siblings.filter((sib) => !monthPaymentsMap.has(sib.id));
    const initialIds =
      unpaidSiblings.length > 0
        ? unpaidSiblings.map((s) => s.id)
        : siblings.map((s) => s.id);
    const amts: Record<string, number> = {};
    for (const sib of siblings) {
      amts[sib.id] = sib.monthlyFee;
    }
    setParentBatchModal({ parentKey, parentName, parentPhone, siblings });
    setSelectedSiblingIds(initialIds);
    setSiblingAmounts(amts);
    setPaidDate(getTodayDateStr());
    setPaymentMethod('Mobile Money');
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!methodModalStudent) return;
    const paidMonthKey = paidDate.slice(0, 7);
    const isLatePayment = selectedMonth < paidMonthKey;
    const docId = `${methodModalStudent.id}_${selectedMonth}`;
    const receiptNo = `IG-${selectedMonth.replace('-', '')}-${String(Date.now()).slice(-4)}`;
    const amt = Number(paidAmount) || methodModalStudent.monthlyFee;

    await savePaymentRecord({
      id: docId,
      studentId: methodModalStudent.id,
      studentName: methodModalStudent.fullName,
      className: methodModalStudent.className,
      monthKey: selectedMonth,
      amount: amt,
      paidDate,
      paidMonthKey,
      isLatePayment,
      paymentMethod,
      receiptNo,
      parentName: methodModalStudent.parentName || '',
      recordedByUid: uid,
    });

    // Automatically open official receipt!
    setActiveReceipt({
      receiptNo,
      title: 'OFFICIAL TUITION FEE RECEIPT',
      parentName: methodModalStudent.parentName,
      parentPhone: methodModalStudent.parentPhone,
      monthKey: selectedMonth,
      paidDate,
      paymentMethod,
      items: [
        {
          studentName: methodModalStudent.fullName,
          uniqueIdentifier: methodModalStudent.uniqueIdentifier,
          className: methodModalStudent.className,
          amount: amt,
          isLate: isLatePayment,
        },
      ],
      totalAmount: amt,
    });

    setNotice(
      `Recorded ${getMonthLabel(selectedMonth)} payment for ${methodModalStudent.fullName} & generated Receipt ${receiptNo}.`,
    );
    setTimeout(() => setNotice(null), 5000);
    setMethodModalStudent(null);
  };

  const handleConfirmParentCombinedPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentBatchModal || selectedSiblingIds.length === 0) return;

    const paidMonthKey = paidDate.slice(0, 7);
    const isLatePayment = selectedMonth < paidMonthKey;
    const parentReceiptNo = `IG-FAM-${selectedMonth.replace('-', '')}-${String(Date.now()).slice(-4)}`;
    const chosenStudents = parentBatchModal.siblings.filter((s) =>
      selectedSiblingIds.includes(s.id),
    );

    const receiptItems: ReceiptViewData['items'] = [];
    let totalAmount = 0;

    for (const s of chosenStudents) {
      const amt = Number(siblingAmounts[s.id]) || s.monthlyFee;
      totalAmount += amt;
      await savePaymentRecord({
        id: `${s.id}_${selectedMonth}`,
        studentId: s.id,
        studentName: s.fullName,
        className: s.className,
        monthKey: selectedMonth,
        amount: amt,
        paidDate,
        paidMonthKey,
        isLatePayment,
        paymentMethod,
        receiptNo: parentReceiptNo,
        parentName: parentBatchModal.parentName,
        parentReceiptNo,
        recordedByUid: uid,
      });
      receiptItems.push({
        studentName: s.fullName,
        uniqueIdentifier: s.uniqueIdentifier,
        className: s.className,
        amount: amt,
        isLate: isLatePayment,
      });
    }

    setActiveReceipt({
      receiptNo: parentReceiptNo,
      title: 'COMBINED FAMILY / PARENT FEE RECEIPT',
      parentName: parentBatchModal.parentName,
      parentPhone: parentBatchModal.parentPhone,
      monthKey: selectedMonth,
      paidDate,
      paymentMethod,
      items: receiptItems,
      totalAmount,
    });

    setNotice(
      `Recorded combined parent payment (${chosenStudents.length} students) for ${parentBatchModal.parentName} — Receipt ${parentReceiptNo}.`,
    );
    setTimeout(() => setNotice(null), 5000);
    setParentBatchModal(null);
  };

  const openExistingReceipt = (student: Student, payment: PaymentRecord) => {
    setActiveReceipt({
      receiptNo: payment.receiptNo,
      title: 'OFFICIAL TUITION FEE RECEIPT',
      parentName: payment.parentName || student.parentName,
      parentPhone: student.parentPhone,
      monthKey: payment.monthKey,
      paidDate: payment.paidDate,
      paymentMethod: payment.paymentMethod,
      items: [
        {
          studentName: student.fullName,
          uniqueIdentifier: student.uniqueIdentifier,
          className: student.className,
          amount: payment.amount,
          isLate: payment.isLatePayment,
        },
      ],
      totalAmount: payment.amount,
    });
  };

  const openCombinedParentReceiptFromExisting = (siblings: Student[]) => {
    const paidSibs = siblings
      .map((s) => ({ s, p: monthPaymentsMap.get(s.id) }))
      .filter((x): x is { s: Student; p: PaymentRecord } => Boolean(x.p));
    if (paidSibs.length === 0) return;
    const first = paidSibs[0];
    setActiveReceipt({
      receiptNo:
        first.p.parentReceiptNo ||
        `IG-FAM-${selectedMonth.replace('-', '')}-${first.p.receiptNo.slice(-4)}`,
      title: 'COMBINED FAMILY / PARENT FEE RECEIPT',
      parentName:
        first.s.parentName || first.p.parentName || 'Parent / Guardian',
      parentPhone: first.s.parentPhone,
      monthKey: selectedMonth,
      paidDate: first.p.paidDate,
      paymentMethod: first.p.paymentMethod,
      items: paidSibs.map(({ s, p }) => ({
        studentName: s.fullName,
        uniqueIdentifier: s.uniqueIdentifier,
        className: s.className,
        amount: p.amount,
        isLate: p.isLatePayment,
      })),
      totalAmount: paidSibs.reduce((sum, x) => sum + x.p.amount, 0),
    });
  };

  const handleDownloadReceipt = () => {
    if (!activeReceipt || !receiptRef.current) return;
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Receipt ${activeReceipt.receiptNo}</title>
<style>
  body { font-family: Arial, sans-serif; margin: 24px; color: #0f172a; }
  .box { max-width: 680px; margin: 0 auto; border: 2px solid #0f3d2e; padding: 24px; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
  th { background: #f1f5f9; }
  .right { text-align: right; }
</style>
</head>
<body>
<div class="box">${receiptRef.current.innerHTML}</div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Igisubizo_Receipt_${activeReceipt.receiptNo}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const totalCollected = useMemo(() => {
    let sum = 0;
    for (const p of monthPaymentsMap.values()) {
      sum += p.amount;
    }
    return sum;
  }, [monthPaymentsMap]);

  return (
    <div className="space-y-6">
      {/* Controls & Month Selector */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Monthly Fee Payment Record &amp; Automatic Receipts (Dec 2026 – Dec 2030)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Generates official printable receipts automatically on payment · Supports combined single receipts for siblings sharing a parent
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
              Print Payment List
            </button>
          </div>
        </div>

        {/* Multi-Child Parent Quick Banner */}
        {multiChildParents.length > 0 && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
              <Users className="w-4 h-4 text-emerald-700" />
              Same-Parent Combined Fee Payment &amp; Single Parent Receipt ({multiChildParents.length} families)
            </div>
            <div className="flex flex-wrap gap-2">
              {multiChildParents.slice(0, 8).map((fam) => {
                const paidCount = fam.siblings.filter((s) =>
                  monthPaymentsMap.has(s.id),
                ).length;
                return (
                  <button
                    key={fam.key}
                    type="button"
                    onClick={() =>
                      openParentBatchModal(
                        fam.key,
                        fam.parentName,
                        fam.parentPhone,
                        fam.siblings,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                    <span>
                      {fam.parentName} ({fam.siblings.length} kids · {paidCount}/{fam.siblings.length} paid)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-4 text-slate-600">
            <span>
              Selected: <strong className="text-slate-900">{getMonthLabel(selectedMonth)}</strong>
            </span>
            <span>
              Collected: <strong className="font-mono-nums text-emerald-800">{formatRWF(totalCollected)}</strong>
            </span>
            <span>
              Paid: <strong className="font-mono-nums text-slate-900">{monthPaymentsMap.size}</strong> / {activeStudents.length} active students
            </span>
          </div>

          {isPreviousMonthSelected && (
            <span className="inline-flex items-center gap-1.5 text-amber-800 font-semibold">
              <Clock className="w-3.5 h-3.5" />
              Recording for a previous month automatically logs as Late Payment on Dashboard
            </span>
          )}
          {isFutureMonthSelected && (
            <span className="text-emerald-800 font-semibold">
              Advance / Future Month Payment Recording Mode
            </span>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, ID, or parent name..."
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-56"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="ALL">All Classes</option>
            {availableClasses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'PAID', 'UNPAID'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                {st === 'ALL' ? 'All' : st === 'PAID' ? 'Paid' : 'Unpaid'}
              </button>
            ))}
          </div>
          {notice && (
            <span className="text-xs font-semibold text-emerald-800 ml-auto">
              {notice}
            </span>
          )}
        </div>
      </div>

      {/* Printable & Interactive Payment Table */}
      <div className={`rounded-xl border border-slate-200 bg-white p-5 ${activeReceipt ? 'no-print' : ''}`}>
        <div className="hidden print:flex items-center justify-between pb-4 mb-4 border-b border-slate-300">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/z_5b4a2848.png"
              alt="Igisubizo Academy"
              className="h-12 w-12 object-contain"
              referrerPolicy="no-referrer"
            />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                IGISUBIZO ACADEMY — Monthly Payment Register
              </h2>
              <p className="text-xs text-slate-600">
                Month: {getMonthLabel(selectedMonth)} · Total Collected: {formatRWF(totalCollected)}
              </p>
            </div>
          </div>
        </div>

        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No active students match the selected filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">Student</th>
                  <th className="py-2.5 pr-3 font-semibold">Class</th>
                  <th className="py-2.5 pr-3 font-semibold">Parent / Guardian</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Monthly Fee</th>
                  <th className="py-2.5 pr-3 font-semibold">Status</th>
                  <th className="py-2.5 pr-3 font-semibold">Receipt / Date</th>
                  <th className="no-print py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ student, payment, siblings, hasSiblings }) => (
                  <tr key={student.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {student.fullName}
                      <span className="ml-1.5 text-[11px] font-mono-nums text-slate-400">
                        #{student.uniqueIdentifier}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-slate-800">
                      {student.className}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {student.parentName || '—'}
                      {hasSiblings && (
                        <span className="ml-1.5 text-[11px] font-semibold text-emerald-800">
                          ({siblings.length} children)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-nums text-slate-800">
                      {formatRWF(payment ? payment.amount : student.monthlyFee)}
                    </td>
                    <td className="py-2.5 pr-3">
                      {payment ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Paid{payment.isLatePayment ? ' (Late)' : ''}
                        </span>
                      ) : (
                        <span className="font-semibold text-rose-700">Not Paid</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-nums text-slate-600">
                      {payment
                        ? `${payment.receiptNo} · ${payment.paidDate} (${payment.paymentMethod})`
                        : '—'}
                    </td>
                    <td className="no-print py-2.5 text-right whitespace-nowrap space-x-2">
                      {payment ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openExistingReceipt(student, payment)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-emerald-700" />
                            Receipt
                          </button>
                          {hasSiblings && (
                            <button
                              type="button"
                              onClick={() => openCombinedParentReceiptFromExisting(siblings)}
                              className="inline-flex items-center gap-1 rounded border border-emerald-700 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Users className="w-3.5 h-3.5" />
                              Parent Receipt
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deletePaymentRecord(payment.id)}
                            className="inline-flex items-center gap-1 text-rose-700 hover:text-rose-900 font-medium cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Undo
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openRecordModal(student)}
                            className="rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                          >
                            Record Payment
                          </button>
                          {hasSiblings && (
                            <button
                              type="button"
                              onClick={() =>
                                openParentBatchModal(
                                  normalizeParentKey(student),
                                  student.parentName || 'Parent / Guardian',
                                  student.parentPhone || '',
                                  siblings,
                                )
                              }
                              className="rounded-lg border border-emerald-700 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                            >
                              Pay All Siblings
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Single Student Payment Entry Modal */}
      {methodModalStudent && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              Record Payment — {getMonthLabel(selectedMonth)}
            </h3>
            <p className="text-xs text-slate-600">
              Student: <strong className="text-slate-900">{methodModalStudent.fullName}</strong> ({methodModalStudent.className})
              {methodModalStudent.parentName ? ` · Parent: ${methodModalStudent.parentName}` : ''}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Amount (RWF)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {selectedMonth < paidDate.slice(0, 7) && (
              <p className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
                This payment is for an earlier month than the payment date and will be counted under <strong>Late Total Payment</strong> on the Dashboard.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMethodModalStudent(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                Confirm &amp; Generate Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Same-Parent Combined Siblings Payment Modal */}
      {parentBatchModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleConfirmParentCombinedPayment}
            className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900">
              Combined Parent Payment &amp; Single Receipt — {getMonthLabel(selectedMonth)}
            </h3>
            <p className="text-xs text-slate-600">
              Parent / Guardian: <strong className="text-slate-900">{parentBatchModal.parentName}</strong>
              {parentBatchModal.parentPhone ? ` · ${parentBatchModal.parentPhone}` : ''}
            </p>

            <div className="space-y-2 border border-slate-200 rounded-lg p-3 bg-slate-50">
              <p className="text-xs font-semibold text-slate-800">
                Select Children Included on One Parent Receipt:
              </p>
              {parentBatchModal.siblings.map((sib) => {
                const checked = selectedSiblingIds.includes(sib.id);
                const alreadyPaid = monthPaymentsMap.has(sib.id);
                return (
                  <div
                    key={sib.id}
                    className="flex items-center justify-between gap-2 bg-white rounded-md border border-slate-200 p-2.5 text-xs"
                  >
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedSiblingIds((prev) => [...prev, sib.id]);
                          } else {
                            setSelectedSiblingIds((prev) =>
                              prev.filter((id) => id !== sib.id),
                            );
                          }
                        }}
                      />
                      <span className="font-semibold text-slate-900">
                        {sib.fullName}
                      </span>
                      <span className="text-slate-500">({sib.className})</span>
                      {alreadyPaid && (
                        <span className="text-[11px] text-emerald-700 font-semibold">
                          Already Paid
                        </span>
                      )}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={siblingAmounts[sib.id] ?? sib.monthlyFee}
                      onChange={(e) =>
                        setSiblingAmounts((prev) => ({
                          ...prev,
                          [sib.id]: Number(e.target.value),
                        }))
                      }
                      className="w-24 rounded border border-slate-300 px-2 py-1 text-right font-mono-nums"
                    />
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 flex items-center justify-between text-xs font-bold text-emerald-950">
              <span>Combined Receipt Total ({selectedSiblingIds.length} students):</span>
              <span className="font-mono-nums text-sm">
                {formatRWF(
                  parentBatchModal.siblings
                    .filter((s) => selectedSiblingIds.includes(s.id))
                    .reduce(
                      (sum, s) => sum + (Number(siblingAmounts[s.id]) || s.monthlyFee),
                      0,
                    ),
                )}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setParentBatchModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={selectedSiblingIds.length === 0}
                className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                Confirm &amp; Generate Combined Parent Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Official Automatic Receipt Modal (Printable & Downloadable) */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 print:static print:bg-transparent print:p-0">
          <div className="w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl border border-slate-200 space-y-5 print:shadow-none print:border-2 print:border-black">
            <div ref={receiptRef} className="space-y-4 text-xs text-slate-900">
              <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-emerald-900">
                <div className="flex items-center gap-3">
                  <img
                    src="/assets/aistudio/z_5b4a2848.png"
                    alt="Igisubizo Academy"
                    className="h-14 w-14 object-contain"
                  />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {schoolConfig.schoolName}
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      {schoolConfig.district} · Tel: {schoolConfig.phone}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {schoolConfig.email}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-bold uppercase text-emerald-900">
                    {activeReceipt.title}
                  </p>
                  <p className="font-mono-nums font-bold text-sm mt-1">
                    {activeReceipt.receiptNo}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-nums">
                    Date: {activeReceipt.paidDate}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 border border-slate-200">
                <div>
                  <span className="text-[11px] text-slate-500">Received From (Parent / Guardian):</span>
                  <p className="font-bold text-slate-900">
                    {activeReceipt.parentName || activeReceipt.items[0]?.studentName}
                  </p>
                  {activeReceipt.parentPhone && (
                    <p className="text-[11px] text-slate-600 font-mono-nums">
                      Tel: {activeReceipt.parentPhone}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-500">Fee Period &amp; Method:</span>
                  <p className="font-bold text-slate-900">
                    {getMonthLabel(activeReceipt.monthKey)}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Paid via {activeReceipt.paymentMethod}
                  </p>
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="border border-slate-300 p-2 text-left">Student Name</th>
                    <th className="border border-slate-300 p-2 text-left">ID</th>
                    <th className="border border-slate-300 p-2 text-left">Class</th>
                    <th className="border border-slate-300 p-2 text-right">Tuition Fee</th>
                  </tr>
                </thead>
                <tbody>
                  {activeReceipt.items.map((item, idx) => (
                    <tr key={`${item.uniqueIdentifier}_${idx}`}>
                      <td className="border border-slate-300 p-2 font-semibold">
                        {item.studentName}
                        {item.isLate ? ' (Late)' : ''}
                      </td>
                      <td className="border border-slate-300 p-2 font-mono-nums">
                        {item.uniqueIdentifier}
                      </td>
                      <td className="border border-slate-300 p-2">{item.className}</td>
                      <td className="border border-slate-300 p-2 text-right font-mono-nums font-semibold">
                        {formatRWF(item.amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-emerald-50 font-bold">
                    <td colSpan={3} className="border border-slate-300 p-2 text-right">
                      TOTAL AMOUNT PAID
                    </td>
                    <td className="border border-slate-300 p-2 text-right font-mono-nums text-emerald-900">
                      {formatRWF(activeReceipt.totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="flex items-center justify-between pt-4 text-[11px] text-slate-600">
                <span>Authorized Bursar / Administration Signature: __________________</span>
                <span>Thank you for supporting {schoolConfig.schoolName}</span>
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Receipt
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
