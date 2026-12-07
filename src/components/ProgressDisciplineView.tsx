import React, { useMemo, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Download,
  Printer,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { generateAiSuccessStory } from '../services/apiClient';
import {
  deleteConductRecord,
  deleteSuccessStory,
  saveConductRecord,
  saveSuccessStory,
} from '../services/schoolData';
import {
  computeCamisGrade,
  ConductRecord,
  getTodayDateStr,
  GradeRecord,
  ReportMeta,
  SchoolConfig,
  slugId,
  Student,
  StudentAttendance,
  SubjectConfig,
  SuccessStory,
  TERMS,
  TermName,
} from '../types';

interface ProgressDisciplineViewProps {
  uid: string;
  isAdmin: boolean;
  userName: string;
  students: Student[];
  grades: GradeRecord[];
  studentAttendance: StudentAttendance[];
  subjectConfigs: SubjectConfig[];
  reportMeta: ReportMeta[];
  conductRecords: ConductRecord[];
  successStories: SuccessStory[];
  availableClasses: string[];
  availableSubjects: string[];
  schoolConfig: SchoolConfig;
}

export const ProgressDisciplineView: React.FC<ProgressDisciplineViewProps> = ({
  uid,
  isAdmin,
  userName,
  students,
  grades,
  studentAttendance,
  subjectConfigs,
  reportMeta,
  conductRecords,
  successStories,
  availableClasses,
  availableSubjects,
  schoolConfig,
}) => {
  const [subTab, setSubTab] = useState<'progress' | 'conduct' | 'stories'>('progress');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Progress Room filters
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [termFilter, setTermFilter] = useState<TermName>(schoolConfig.currentTerm);
  const [search, setSearch] = useState<string>('');
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'active'),
    [students],
  );

  // Conduct / Discipline state
  const [cStudentId, setCStudentId] = useState<string>(activeStudents[0]?.id || '');
  const [cTerm, setCTerm] = useState<TermName>(schoolConfig.currentTerm);
  const [cCategory, setCCategory] =
    useState<ConductRecord['category']>('Commendation');
  const [cTitle, setCTitle] = useState<string>('');
  const [cNotes, setCNotes] = useState<string>('');
  const [cPointsDelta, setCPointsDelta] = useState<number>(2);
  const [cDate, setCDate] = useState<string>(getTodayDateStr());
  const [conductSearch, setConductSearch] = useState<string>('');

  // AI Success Story state
  const [sStudentId, setSStudentId] = useState<string>(activeStudents[0]?.id || '');
  const [sTone, setSTone] = useState<string>('Inspiring Donor & Parent Newsletter');
  const [sHighlights, setSHighlights] = useState<string>('');
  const [generatingStory, setGeneratingStory] = useState<boolean>(false);
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftStoryText, setDraftStoryText] = useState<string>('');

  const notify = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const notifyError = (msg: string) => {
    setNotice(null);
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(null), 7000);
  };

  // Compute progress metrics for every active student
  const studentProgressRows = useMemo(() => {
    return activeStudents.map((stu) => {
      const subjectBreakdown = availableSubjects.map((subj) => {
        const cfg = subjectConfigs.find(
          (c) =>
            c.className === stu.className &&
            c.subject === subj &&
            c.term === termFilter,
        );
        const maxTot = cfg ? cfg.euMax + cfg.paMax + cfg.etMax : 100;
        const g = grades.find(
          (gr) =>
            gr.studentId === stu.id &&
            gr.subject === subj &&
            gr.term === termFilter,
        );
        const earned = g ? g.euScore + g.paScore + g.etScore : null;
        const pct =
          earned !== null && maxTot > 0
            ? Math.round((earned / maxTot) * 1000) / 10
            : null;
        return {
          subject: subj,
          earned,
          maxTot,
          pct,
        };
      });

      const recordedSubjects = subjectBreakdown.filter((s) => s.pct !== null);
      const overallPct =
        recordedSubjects.length > 0
          ? Math.round(
              (recordedSubjects.reduce((sum, s) => sum + (s.pct || 0), 0) /
                recordedSubjects.length) *
                10,
            ) / 10
          : null;

      const camisGrade =
        overallPct !== null ? computeCamisGrade(overallPct) : null;

      const attLogs = studentAttendance.filter((a) => a.studentId === stu.id);
      const presentDays = attLogs.filter(
        (a) => a.status === 'Present' || a.status === 'Late',
      ).length;
      const attendancePct =
        attLogs.length > 0 ? Math.round((presentDays / attLogs.length) * 100) : null;

      const meta = reportMeta.find(
        (m) =>
          m.studentId === stu.id && m.academicYear === schoolConfig.academicYear,
      );
      const conductScore =
        termFilter === 'Term 2'
          ? (meta?.term2Conduct ?? 36)
          : (meta?.term1Conduct ?? 36);

      const statusLabel: 'On Track' | 'Satisfactory' | 'Needs Support' | 'No Grades' =
        overallPct === null
          ? 'No Grades'
          : overallPct >= 70
            ? 'On Track'
            : overallPct >= 50
              ? 'Satisfactory'
              : 'Needs Support';

      return {
        student: stu,
        subjectBreakdown,
        overallPct,
        camisGrade,
        attendancePct,
        attSessions: attLogs.length,
        conductScore,
        statusLabel,
      };
    });
  }, [
    activeStudents,
    availableSubjects,
    subjectConfigs,
    grades,
    termFilter,
    studentAttendance,
    reportMeta,
    schoolConfig.academicYear,
  ]);

  const filteredProgressRows = useMemo(() => {
    return studentProgressRows.filter((row) => {
      if (classFilter !== 'ALL' && row.student.className !== classFilter) {
        return false;
      }
      if (
        search.trim() &&
        !row.student.fullName.toLowerCase().includes(search.toLowerCase()) &&
        !row.student.uniqueIdentifier.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [studentProgressRows, classFilter, search]);

  const progressSummary = useMemo(() => {
    const withGrades = filteredProgressRows.filter((r) => r.overallPct !== null);
    const onTrack = withGrades.filter((r) => r.statusLabel === 'On Track').length;
    const needsSupport = withGrades.filter(
      (r) => r.statusLabel === 'Needs Support',
    ).length;
    const classAvg =
      withGrades.length > 0
        ? Math.round(
            (withGrades.reduce((s, r) => s + (r.overallPct || 0), 0) /
              withGrades.length) *
              10,
          ) / 10
        : 0;
    return { total: filteredProgressRows.length, onTrack, needsSupport, classAvg };
  }, [filteredProgressRows]);

  const filteredConductRecords = useMemo(() => {
    return [...conductRecords]
      .filter((r) => {
        if (!conductSearch.trim()) return true;
        const q = conductSearch.toLowerCase();
        return (
          r.studentName.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.className.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.recordDate.localeCompare(a.recordDate));
  }, [conductRecords, conductSearch]);

  const sortedStories = useMemo(
    () =>
      [...successStories].sort((a, b) =>
        b.generatedAt.localeCompare(a.generatedAt),
      ),
    [successStories],
  );

  const selectedStoryStudentRow = useMemo(() => {
    const targetId = sStudentId || activeStudents[0]?.id;
    return studentProgressRows.find((r) => r.student.id === targetId) || null;
  }, [studentProgressRows, sStudentId, activeStudents]);

  const handleSaveConduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetStu =
      activeStudents.find((s) => s.id === (cStudentId || activeStudents[0]?.id)) ||
      null;
    if (!targetStu || !cTitle.trim()) return;

    const id = slugId('cond', targetStu.id, cDate, String(Date.now()).slice(-5));
    await saveConductRecord(
      {
        id,
        studentId: targetStu.id,
        studentName: targetStu.fullName,
        className: targetStu.className,
        term: cTerm,
        category: cCategory,
        title: cTitle.trim(),
        notes: cNotes.trim() || cTitle.trim(),
        pointsDelta: Number(cPointsDelta) || 0,
        recordDate: cDate,
        recordedByName: userName,
        recordedByUid: uid,
      },
      reportMeta,
      schoolConfig.academicYear,
    );

    setCTitle('');
    setCNotes('');
    notify(
      `Recorded ${cCategory} log for ${targetStu.fullName} and updated CAMIS Conduct (/40).`,
    );
  };

  const handleGenerateStory = async () => {
    const targetStu =
      selectedStoryStudentRow?.student || activeStudents[0] || null;
    if (!targetStu) {
      notifyError('Register or select at least one student first.');
      return;
    }
    setGeneratingStory(true);
    setErrorMsg(null);
    try {
      const stuConductNotes = conductRecords
        .filter((c) => c.studentId === targetStu.id)
        .slice(0, 3)
        .map((c) => `${c.category}: ${c.title}`)
        .join('; ');

      const combinedHighlights = [sHighlights.trim(), stuConductNotes]
        .filter(Boolean)
        .join(' | ');

      const res = await generateAiSuccessStory({
        studentName: targetStu.fullName,
        className: targetStu.className,
        academicAverage: selectedStoryStudentRow?.overallPct ?? null,
        attendancePct: selectedStoryStudentRow?.attendancePct ?? null,
        conductScore: selectedStoryStudentRow?.conductScore ?? 36,
        highlights:
          combinedHighlights ||
          'Consistent classroom dedication and positive growth this term.',
        tone: sTone,
      });

      setDraftTitle(res.title);
      setDraftStoryText(res.storyText);
      notify('AI Success Story generated. Review/edit below and click Save Story.');
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : 'Failed to generate AI success story.',
      );
    } finally {
      setGeneratingStory(false);
    }
  };

  const handleSaveStory = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetStu =
      selectedStoryStudentRow?.student || activeStudents[0] || null;
    if (!targetStu || !draftTitle.trim() || !draftStoryText.trim()) return;

    const id = slugId('story', targetStu.id, String(Date.now()).slice(-6));
    await saveSuccessStory({
      id,
      studentId: targetStu.id,
      studentName: targetStu.fullName,
      className: targetStu.className,
      title: draftTitle.trim(),
      storyText: draftStoryText.trim(),
      highlights: sHighlights.trim(),
      tone: sTone,
      generatedAt: new Date().toISOString(),
      recordedByUid: uid,
    });

    setDraftTitle('');
    setDraftStoryText('');
    setSHighlights('');
    notify(`Saved Success Story for ${targetStu.fullName}.`);
  };

  const handleDownloadStory = (story: SuccessStory) => {
    const content = `${schoolConfig.schoolName} — ${schoolConfig.district}\nSTUDENT SUCCESS STORY\n\nTitle: ${story.title}\nStudent: ${story.studentName}${story.className ? ` (${story.className})` : ''}\nTone: ${story.tone}\nDate: ${story.generatedAt.slice(0, 10)}\n\n${story.storyText}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Success_Story_${story.studentName.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation & Status Banner */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Weekly Academic Progress, Conduct &amp; AI Success Stories
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Monitor weekly student academic standing, log conduct/discipline updates synced to CAMIS reports, and generate AI-written success stories
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer self-start lg:self-auto"
          >
            <Printer className="w-3.5 h-3.5" />
            Print View
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'progress', label: 'Weekly Academic Progress Room' },
                { id: 'conduct', label: `Conduct & Discipline (${conductRecords.length})` },
                { id: 'stories', label: `AI Success Stories (${successStories.length})` },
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
          {errorMsg && (
            <span className="text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
              {errorMsg}
            </span>
          )}
        </div>
      </div>

      {/* SUB-TAB 1: WEEKLY ACADEMIC PROGRESS ROOM */}
      {subTab === 'progress' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-xs text-slate-500">Students Tracked</span>
              <p className="mt-1 text-2xl font-bold text-slate-900 font-mono-nums">
                {progressSummary.total}
              </p>
              <span className="text-[11px] text-slate-500">{termFilter}</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-xs text-slate-500">Average Score</span>
              <p className="mt-1 text-2xl font-bold text-emerald-800 font-mono-nums">
                {progressSummary.classAvg.toFixed(1)}%
              </p>
              <span className="text-[11px] text-slate-500">Across graded subjects</span>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <span className="text-xs text-emerald-800 font-medium">
                On Track (&ge; 70%)
              </span>
              <p className="mt-1 text-2xl font-bold text-emerald-900 font-mono-nums">
                {progressSummary.onTrack}
              </p>
              <span className="text-[11px] text-emerald-800">High proficiency</span>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
              <span className="text-xs text-rose-700 font-medium">
                Needs Support (&lt; 50%)
              </span>
              <p className="mt-1 text-2xl font-bold text-rose-900 font-mono-nums">
                {progressSummary.needsSupport}
              </p>
              <span className="text-[11px] text-rose-700">Remedial follow-up</span>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Student Academic Progress Tracker
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student or ID..."
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-44"
                />
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-semibold"
                >
                  <option value="ALL">All Classes</option>
                  {availableClasses.map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </select>
                <select
                  value={termFilter}
                  onChange={(e) => setTermFilter(e.target.value as TermName)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-semibold"
                >
                  {TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredProgressRows.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No active students match the selected class/search filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">Student</th>
                      <th className="py-2.5 pr-3 font-semibold">Class</th>
                      <th className="py-2.5 pr-3 text-right font-semibold">Avg %</th>
                      <th className="py-2.5 pr-3 text-center font-semibold">CAMIS</th>
                      <th className="py-2.5 pr-3 text-right font-semibold">Attendance</th>
                      <th className="py-2.5 pr-3 text-right font-semibold">Conduct /40</th>
                      <th className="py-2.5 pr-3 font-semibold">Status</th>
                      <th className="no-print py-2.5 text-right font-semibold">Subjects</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProgressRows.map((row) => {
                      const isExpanded = expandedStudentId === row.student.id;
                      return (
                        <React.Fragment key={row.student.id}>
                          <tr className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3 font-semibold text-slate-900">
                              {row.student.fullName}
                              <span className="ml-1.5 text-[11px] font-mono-nums text-slate-400">
                                #{row.student.uniqueIdentifier}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 font-medium text-slate-700">
                              {row.student.className}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono-nums font-bold text-slate-900">
                              {row.overallPct !== null ? `${row.overallPct.toFixed(1)}%` : '—'}
                            </td>
                            <td className="py-2.5 pr-3 text-center font-mono-nums font-bold text-emerald-800">
                              {row.camisGrade ? row.camisGrade.letter : '—'}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono-nums text-slate-700">
                              {row.attendancePct !== null
                                ? `${row.attendancePct}% (${row.attSessions}d)`
                                : '—'}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono-nums font-semibold text-slate-800">
                              {row.conductScore}/40
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  row.statusLabel === 'On Track'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : row.statusLabel === 'Satisfactory'
                                      ? 'bg-amber-100 text-amber-900'
                                      : row.statusLabel === 'Needs Support'
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {row.statusLabel}
                              </span>
                            </td>
                            <td className="no-print py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedStudentId(isExpanded ? null : row.student.id)
                                }
                                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                {isExpanded ? (
                                  <>
                                    Hide <ChevronUp className="w-3 h-3" />
                                  </>
                                ) : (
                                  <>
                                    Breakdown <ChevronDown className="w-3 h-3" />
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={8} className="p-3">
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                                  {row.subjectBreakdown.map((sb) => (
                                    <div
                                      key={sb.subject}
                                      className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                                    >
                                      <p className="font-semibold text-slate-800 truncate">
                                        {sb.subject}
                                      </p>
                                      <p className="font-mono-nums font-bold text-slate-900 mt-0.5">
                                        {sb.earned !== null
                                          ? `${sb.earned}/${sb.maxTot} (${sb.pct?.toFixed(1)}%)`
                                          : 'Not graded'}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: CONDUCT & DISCIPLINE LOG */}
      {subTab === 'conduct' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveConduct}
            className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <ShieldAlert className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Record Student Conduct / Discipline
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Student
              </label>
              <select
                required
                value={cStudentId || activeStudents[0]?.id || ''}
                onChange={(e) => setCStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {activeStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.className})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={cCategory}
                  onChange={(e) => {
                    const cat = e.target.value as ConductRecord['category'];
                    setCCategory(cat);
                    setCPointsDelta(
                      cat === 'Commendation' ? 2 : cat === 'Discipline' ? -2 : 0,
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="Commendation">Commendation (+)</option>
                  <option value="Discipline">Discipline Issue (−)</option>
                  <option value="Counseling">Counseling / Follow-Up</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Term
                </label>
                <select
                  value={cTerm}
                  onChange={(e) => setCTerm(e.target.value as TermName)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Conduct Score Change (/40)
                </label>
                <input
                  type="number"
                  min={-20}
                  max={10}
                  value={cPointsDelta}
                  onChange={(e) => setCPointsDelta(Number(e.target.value))}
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
                  value={cDate}
                  onChange={(e) => setCDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Incident / Achievement Title
              </label>
              <input
                type="text"
                required
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                placeholder="e.g., Helped classmates or Late arrival warning"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Observation Notes &amp; Action Taken
              </label>
              <textarea
                rows={3}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="Details recorded for teachers, parents, and CAMIS conduct tracking..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={activeStudents.length === 0}
              className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
            >
              Save Conduct Log &amp; Update Report Card
            </button>
          </form>

          <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                School Conduct &amp; Discipline Register ({filteredConductRecords.length})
              </h3>
              <input
                type="search"
                value={conductSearch}
                onChange={(e) => setConductSearch(e.target.value)}
                placeholder="Search student, class, category..."
                className="no-print rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-52"
              />
            </div>

            {filteredConductRecords.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No conduct or discipline entries recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 mt-2">
                {filteredConductRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {rec.studentName}
                        </span>
                        <span className="text-xs font-semibold text-slate-600">
                          ({rec.className} · {rec.term})
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            rec.category === 'Commendation'
                              ? 'bg-emerald-100 text-emerald-900'
                              : rec.category === 'Discipline'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {rec.category} ({rec.pointsDelta >= 0 ? `+${rec.pointsDelta}` : rec.pointsDelta})
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-800">
                        {rec.title}
                      </p>
                      <p className="text-xs text-slate-600">{rec.notes}</p>
                      <p className="text-[11px] text-slate-400 font-mono-nums">
                        {rec.recordDate} · Recorded by {rec.recordedByName}
                      </p>
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => deleteConductRecord(rec.id)}
                        className="no-print inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: AI SUCCESS STORIES */}
      {subTab === 'stories' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Sparkles className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                AI Success Story Generator
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Select Student
              </label>
              <select
                value={sStudentId || activeStudents[0]?.id || ''}
                onChange={(e) => setSStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {activeStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.className})
                  </option>
                ))}
              </select>
            </div>

            {selectedStoryStudentRow && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1">
                <p className="font-bold text-emerald-950">
                  Verified Student Context ({selectedStoryStudentRow.student.className})
                </p>
                <p className="text-emerald-900 font-mono-nums">
                  Avg:{' '}
                  {selectedStoryStudentRow.overallPct !== null
                    ? `${selectedStoryStudentRow.overallPct.toFixed(1)}%`
                    : 'Steady progress'}{' '}
                  · Attendance:{' '}
                  {selectedStoryStudentRow.attendancePct !== null
                    ? `${selectedStoryStudentRow.attendancePct}%`
                    : 'Consistent'}{' '}
                  · Conduct: {selectedStoryStudentRow.conductScore}/40
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Story Audience / Tone
              </label>
              <select
                value={sTone}
                onChange={(e) => setSTone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Inspiring Donor & Parent Newsletter">
                  Inspiring Donor &amp; Parent Newsletter
                </option>
                <option value="CAMIS Recognition Spotlight">
                  CAMIS Recognition Spotlight
                </option>
                <option value="Community & Refugee Camp Impact">
                  Community &amp; Refugee Camp Impact
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Teacher Highlights &amp; Achievements (Optional)
              </label>
              <textarea
                rows={3}
                value={sHighlights}
                onChange={(e) => setSHighlights(e.target.value)}
                placeholder="e.g., Improved from 52% to 84% in Mathematics, helps peers read English stories..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="button"
              disabled={generatingStory || activeStudents.length === 0}
              onClick={handleGenerateStory}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {generatingStory ? 'Writing Success Story...' : 'Generate AI Success Story'}
              </span>
            </button>

            {(draftTitle || draftStoryText) && (
              <form
                onSubmit={handleSaveStory}
                className="space-y-3 pt-3 border-t border-slate-200"
              >
                <p className="text-xs font-bold text-slate-900">
                  Review &amp; Save Generated Story
                </p>
                <input
                  type="text"
                  required
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                />
                <textarea
                  rows={6}
                  required
                  value={draftStoryText}
                  onChange={(e) => setDraftStoryText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Publish &amp; Save Success Story
                </button>
              </form>
            )}
          </div>

          <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Award className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Published Igisubizo Academy Success Stories ({sortedStories.length})
              </h3>
            </div>

            {sortedStories.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No AI success stories published yet. Select a student on the left and click Generate AI Success Story.
              </p>
            ) : (
              <div className="space-y-4">
                {sortedStories.map((st) => (
                  <article
                    key={st.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          {st.title}
                        </h4>
                        <p className="text-xs text-emerald-800 font-semibold mt-0.5">
                          {st.studentName}
                          {st.className ? ` · Class ${st.className}` : ''} · {st.tone}
                        </p>
                      </div>
                      <div className="no-print flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadStory(st)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                        {(isAdmin || st.recordedByUid === uid) && (
                          <button
                            type="button"
                            onClick={() => deleteSuccessStory(st.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      {st.storyText}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono-nums">
                      Published {st.generatedAt.slice(0, 10)}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
