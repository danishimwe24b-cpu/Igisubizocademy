import React, { useMemo, useState } from 'react';
import { RotateCcw, UserMinus } from 'lucide-react';
import { getTodayDateStr, Student } from '../types';
import { markStudentDropout, reactivateStudent } from '../services/schoolData';

interface DropoutRegistryViewProps {
  isAdmin: boolean;
  students: Student[];
}

export const DropoutRegistryView: React.FC<DropoutRegistryViewProps> = ({
  isAdmin,
  students,
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [dropoutDate, setDropoutDate] = useState<string>(getTodayDateStr());
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'active'),
    [students],
  );

  const inactiveStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'inactive')
        .filter(
          (s) =>
            !search.trim() ||
            s.fullName.toLowerCase().includes(search.toLowerCase()) ||
            s.uniqueIdentifier.toLowerCase().includes(search.toLowerCase()),
        ),
    [students, search],
  );

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleRecordDropout = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedStudentId || activeStudents[0]?.id;
    const target = activeStudents.find((s) => s.id === targetId);
    if (!target) return;
    await markStudentDropout(target, reason, dropoutDate);
    setSelectedStudentId('');
    setReason('');
    showNotice(
      `${target.fullName} marked inactive and removed from Student and Payment lists.`,
    );
  };

  const handleReactivate = async (s: Student) => {
    await reactivateStudent(s, getTodayDateStr());
    showNotice(
      `${s.fullName} marked active and restored to Student and Payment lists.`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {isAdmin && (
          <form
            onSubmit={handleRecordDropout}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <UserMinus className="w-4 h-4 text-rose-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Record Student Dropout
                </h3>
                <p className="text-[11px] text-slate-500">
                  Marks student inactive and removes them from active & payment lists
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Select Active Student
              </label>
              <select
                value={selectedStudentId || activeStudents[0]?.id || ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {activeStudents.length === 0 ? (
                  <option value="">No active students</option>
                ) : (
                  activeStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.className})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dropout Date
              </label>
              <input
                type="date"
                required
                value={dropoutDate}
                onChange={(e) => setDropoutDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dropout Reason
              </label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Family relocated, transfer, financial..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={activeStudents.length === 0}
              className="w-full rounded-lg bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
            >
              Mark Inactive & Remove from Active Lists
            </button>
          </form>
        )}

        <div
          className={`${
            isAdmin ? 'xl:col-span-2' : 'xl:col-span-3'
          } rounded-xl border border-slate-200 bg-white p-5`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Removed / Dropped-Out Students ({inactiveStudents.length})
              </h3>
              <p className="text-xs text-slate-500">
                Students here are inactive; click Mark Active when a student returns
              </p>
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dropped-out student..."
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-56"
            />
          </div>

          {notice && (
            <p className="mt-3 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {notice}
            </p>
          )}

          {inactiveStudents.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No dropped-out or inactive students recorded.
            </p>
          ) : (
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Student Name</th>
                    <th className="py-2 pr-3 font-semibold">Unique ID</th>
                    <th className="py-2 pr-3 font-semibold">Class</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 pr-3 font-semibold">Dropout Date</th>
                    <th className="py-2 pr-3 font-semibold">Reason</th>
                    {isAdmin && (
                      <th className="py-2 text-right font-semibold">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inactiveStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">
                        {s.fullName}
                      </td>
                      <td className="py-2.5 pr-3 font-mono-nums text-slate-500">
                        {s.uniqueIdentifier}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-700">
                        {s.className}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-rose-700">
                        Inactive
                      </td>
                      <td className="py-2.5 pr-3 font-mono-nums text-slate-600">
                        {s.dropoutDate || '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 max-w-xs">
                        {s.dropoutReason || '—'}
                      </td>
                      {isAdmin && (
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleReactivate(s)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Mark Active
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
