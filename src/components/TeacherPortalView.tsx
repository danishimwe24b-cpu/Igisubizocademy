import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Calendar,
  Check,
  ClipboardList,
  Clock,
  Edit3,
  ExternalLink,
  FolderOpen,
  KeyRound,
  LogOut,
  Plus,
  Save,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  CLASSES,
  computeCamisGrade,
  DAYS_OF_WEEK,
  getTodayDateStr,
  GradeRecord,
  LearningMaterial,
  LessonPlan,
  ReportMeta,
  SchoolConfig,
  slugId,
  StaffTask,
  Student,
  StudentAttendance,
  SubjectConfig,
  SubjectName,
  Teacher,
  TeacherAttendance,
  TERMS,
  TermName,
  TimetableSlot,
  WeeklyStaffReport,
} from '../types';
import {
  createPasswordResetRequest,
  deleteLessonPlan,
  deleteWeeklyReport,
  recordTeacherCheckIn,
  recordTeacherCheckOut,
  saveGradesAndAutoReportCards,
  saveLessonPlan,
  saveStudentAttendanceBatch,
  saveSubjectConfig,
  saveWeeklyReport,
  updateStaffTaskStatus,
  updateTeacherGoalProgress,
  updateTeacherPin,
} from '../services/schoolData';

interface TeacherPortalViewProps {
  uid: string;
  isAdmin: boolean;
  currentTeacher: Teacher | null;
  allTeachers: Teacher[];
  students: Student[];
  timetables: TimetableSlot[];
  teacherAttendance: TeacherAttendance[];
  studentAttendance: StudentAttendance[];
  subjectConfigs: SubjectConfig[];
  grades: GradeRecord[];
  reportMeta: ReportMeta[];
  lessonPlans: LessonPlan[];
  learningMaterials: LearningMaterial[];
  staffTasks: StaffTask[];
  weeklyReports: WeeklyStaffReport[];
  availableClasses: string[];
  availableSubjects: string[];
  schoolConfig: SchoolConfig;
  onNavigateToReports?: () => void;
}

const AscendingPercent: React.FC<{ target: number }> = ({ target }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame = 0;
    const steps = 16;
    const timer = window.setInterval(() => {
      frame += 1;
      const next = Math.round((target * frame) / steps);
      setDisplay(Math.min(target, next));
      if (frame >= steps) {
        window.clearInterval(timer);
      }
    }, 18);
    return () => window.clearInterval(timer);
  }, [target]);

  return (
    <div className="flex items-center gap-2 justify-end">
      {/* Vertical bottom-to-up rising gauge */}
      <div
        className="w-2.5 h-6 rounded-sm bg-slate-200 overflow-hidden flex flex-col justify-end"
        title={`Attendance rising from 0% up to ${target}%`}
      >
        <div
          className={`w-full transition-all duration-300 ${
            target >= 80
              ? 'bg-emerald-600'
              : target >= 50
                ? 'bg-amber-500'
                : 'bg-rose-600'
          }`}
          style={{ height: `${display}%` }}
        />
      </div>
      <span className="inline-flex items-center gap-0.5 font-mono-nums font-bold text-slate-900 min-w-[44px] justify-end">
        <ArrowUp className="w-3 h-3 text-emerald-700" />
        {display}%
      </span>
    </div>
  );
};

export const TeacherPortalView: React.FC<TeacherPortalViewProps> = ({
  uid,
  isAdmin,
  currentTeacher,
  allTeachers,
  students,
  timetables,
  teacherAttendance,
  studentAttendance,
  subjectConfigs,
  grades,
  reportMeta,
  lessonPlans,
  learningMaterials,
  staffTasks,
  weeklyReports,
  availableClasses: propAvailableClasses,
  availableSubjects: propAvailableSubjects,
  schoolConfig,
  onNavigateToReports,
}) => {
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    currentTeacher?.id || allTeachers[0]?.id || '',
  );
  const [portalTab, setPortalTab] = useState<
    | 'overview'
    | 'timetable'
    | 'lesson-plans'
    | 'materials'
    | 'teacher-att'
    | 'student-att'
    | 'grades'
    | 'weekly-report'
  >('overview');
  const [notice, setNotice] = useState<string | null>(null);
  const [autoReportReady, setAutoReportReady] = useState<boolean>(false);

  const activeTeacher = useMemo(() => {
    if (!isAdmin && currentTeacher) return currentTeacher;
    return (
      allTeachers.find((t) => t.id === selectedTeacherId) ||
      currentTeacher ||
      allTeachers[0] ||
      null
    );
  }, [isAdmin, currentTeacher, allTeachers, selectedTeacherId]);

  const availableClasses = useMemo(() => {
    if (isAdmin) {
      return propAvailableClasses.length > 0 ? propAvailableClasses : [...CLASSES];
    }
    if (activeTeacher && activeTeacher.assignedClasses.length > 0) {
      return activeTeacher.assignedClasses;
    }
    const fromStudents = Array.from(
      new Set(students.filter((s) => s.status === 'active').map((s) => s.className)),
    );
    return fromStudents.length > 0 ? fromStudents : propAvailableClasses;
  }, [isAdmin, activeTeacher, students, propAvailableClasses]);

  const availableSubjects = useMemo(() => {
    if (isAdmin) {
      return propAvailableSubjects;
    }
    if (activeTeacher && activeTeacher.assignedSubjects.length > 0) {
      return activeTeacher.assignedSubjects;
    }
    return propAvailableSubjects;
  }, [isAdmin, activeTeacher, propAvailableSubjects]);

  const [selectedClass, setSelectedClass] = useState<string>(
    availableClasses[0] || 'P4A',
  );
  const [attDate, setAttDate] = useState<string>(getTodayDateStr());
  const [sortAttAscending, setSortAttAscending] = useState<boolean>(true);

  const [gradeSubject, setGradeSubject] = useState<SubjectName>(
    availableSubjects[0] || 'Mathematics',
  );
  const [gradeTerm, setGradeTerm] = useState<TermName>(schoolConfig.currentTerm);

  // Local editable states
  const [attDraft, setAttDraft] = useState<
    Record<string, 'Present' | 'Absent' | 'Late'>
  >({});
  const [euMax, setEuMax] = useState<number>(30);
  const [paMax, setPaMax] = useState<number>(20);
  const [etMax, setEtMax] = useState<number>(50);
  const [totalUnits, setTotalUnits] = useState<number>(12);
  const [unitsCovered, setUnitsCovered] = useState<number>(0);

  const [gradeDraft, setGradeDraft] = useState<
    Record<string, { eu: number; pa: number; et: number }>
  >({});

  // Weekly Lesson Plan state
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [lpClass, setLpClass] = useState<string>(availableClasses[0] || 'P4A');
  const [lpSubject, setLpSubject] = useState<SubjectName>(
    availableSubjects[0] || 'Mathematics',
  );
  const [lpWeekStart, setLpWeekStart] = useState<string>(getTodayDateStr());
  const [lpUnitTitle, setLpUnitTitle] = useState('');
  const [lpObjectives, setLpObjectives] = useState('');
  const [lpActivities, setLpActivities] = useState('');
  const [lpMaterials, setLpMaterials] = useState('');
  const [lpStatus, setLpStatus] = useState<'Draft' | 'Submitted'>('Submitted');

  // Materials filter state
  const [matFilterSubject, setMatFilterSubject] = useState<string>('ALL');
  const [matFilterClass, setMatFilterClass] = useState<string>('ALL');

  // Account PIN & Reset Request modal state
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [newPin, setNewPin] = useState(activeTeacher?.accessPin || '');
  const [resetReason, setResetReason] = useState('');

  // Task notes draft + Weekly Report state
  const [taskNotesDraft, setTaskNotesDraft] = useState<Record<string, string>>({});
  const [editingWrId, setEditingWrId] = useState<string | null>(null);
  const [wrWeekStart, setWrWeekStart] = useState<string>(getTodayDateStr());
  const [wrAccomplishments, setWrAccomplishments] = useState<string>('');
  const [wrChallenges, setWrChallenges] = useState<string>('');
  const [wrNextPlan, setWrNextPlan] = useState<string>('');
  const [wrAttendanceHighlight, setWrAttendanceHighlight] = useState<string>('');

  const [liveClock, setLiveClock] = useState<string>(
    new Date().toLocaleTimeString('en-GB', { hour12: false }),
  );
  const [goalSlider, setGoalSlider] = useState<number>(
    activeTeacher?.weeklyGoalProgress || 0,
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setLiveClock(new Date().toLocaleTimeString('en-GB', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (activeTeacher) {
      setGoalSlider(activeTeacher.weeklyGoalProgress);
      setNewPin(activeTeacher.accessPin || '');
    }
  }, [activeTeacher]);

  useEffect(() => {
    if (!availableClasses.includes(selectedClass) && availableClasses[0]) {
      setSelectedClass(availableClasses[0]);
      setLpClass(availableClasses[0]);
    }
  }, [availableClasses, selectedClass]);

  useEffect(() => {
    if (!availableSubjects.includes(gradeSubject) && availableSubjects[0]) {
      setGradeSubject(availableSubjects[0]);
      setLpSubject(availableSubjects[0]);
    }
  }, [availableSubjects, gradeSubject]);

  const classActiveStudents = useMemo(
    () =>
      students.filter(
        (s) => s.status === 'active' && s.className === selectedClass,
      ),
    [students, selectedClass],
  );

  useEffect(() => {
    const map: Record<string, 'Present' | 'Absent' | 'Late'> = {};
    for (const s of classActiveStudents) {
      const existing = studentAttendance.find(
        (a) => a.studentId === s.id && a.date === attDate,
      );
      map[s.id] = existing ? existing.status : 'Present';
    }
    setAttDraft(map);
  }, [classActiveStudents, studentAttendance, attDate]);

  useEffect(() => {
    const cfgId = slugId(selectedClass, gradeSubject, gradeTerm);
    const cfg = subjectConfigs.find((c) => c.id === cfgId);
    setEuMax(cfg?.euMax ?? 30);
    setPaMax(cfg?.paMax ?? 20);
    setEtMax(cfg?.etMax ?? 50);
    setTotalUnits(cfg?.totalUnits ?? 12);
    setUnitsCovered(cfg?.unitsCovered ?? 0);

    const gMap: Record<string, { eu: number; pa: number; et: number }> = {};
    for (const s of classActiveStudents) {
      const rec = grades.find(
        (g) =>
          g.studentId === s.id &&
          g.subject === gradeSubject &&
          g.term === gradeTerm,
      );
      gMap[s.id] = {
        eu: rec?.euScore ?? 0,
        pa: rec?.paScore ?? 0,
        et: rec?.etScore ?? 0,
      };
    }
    setGradeDraft(gMap);
  }, [selectedClass, gradeSubject, gradeTerm, subjectConfigs, grades, classActiveStudents]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const myTimetable = useMemo(() => {
    if (!activeTeacher) return [];
    return timetables
      .filter((t) => t.teacherId === activeTeacher.id)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [timetables, activeTeacher]);

  const myAttendanceLogs = useMemo(() => {
    if (!activeTeacher) return [];
    return teacherAttendance
      .filter((r) => r.teacherId === activeTeacher.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [teacherAttendance, activeTeacher]);

  const todayTeacherAtt = useMemo(() => {
    const today = getTodayDateStr();
    return myAttendanceLogs.find((r) => r.date === today);
  }, [myAttendanceLogs]);

  const myLessonPlans = useMemo(() => {
    if (!activeTeacher) return [];
    return lessonPlans
      .filter((lp) => lp.teacherId === activeTeacher.id)
      .sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate));
  }, [lessonPlans, activeTeacher]);

  const myWeeklyReports = useMemo(() => {
    if (!activeTeacher) return [];
    return weeklyReports
      .filter((r) => r.teacherId === activeTeacher.id)
      .sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate));
  }, [weeklyReports, activeTeacher]);

  const myTasks = useMemo(() => {
    if (!activeTeacher) return staffTasks;
    return staffTasks.filter((t) => t.assignedToTeacherId === activeTeacher.id);
  }, [staffTasks, activeTeacher]);

  const visibleMaterials = useMemo(() => {
    return learningMaterials.filter((m) => {
      if (matFilterSubject !== 'ALL' && m.subject !== matFilterSubject) {
        return false;
      }
      if (
        matFilterClass !== 'ALL' &&
        m.className !== 'ALL' &&
        m.className !== matFilterClass
      ) {
        return false;
      }
      return true;
    });
  }, [learningMaterials, matFilterSubject, matFilterClass]);

  const handleTeacherCheckIn = async () => {
    if (!activeTeacher) return;
    const now = new Date();
    const today = getTodayDateStr();
    const timeStr = now.toLocaleTimeString('en-GB', { hour12: false });
    const status: 'Present' | 'Late' = timeStr > '08:15:00' ? 'Late' : 'Present';
    const id = slugId('tatt', activeTeacher.id, today);
    await recordTeacherCheckIn({
      id,
      teacherId: activeTeacher.id,
      teacherName: activeTeacher.fullName,
      date: today,
      checkInTime: timeStr,
      status,
      note: 'Auto-recorded from Teacher Portal',
      recordedByUid: uid,
    });
    showNotice(`Checked in automatically at ${timeStr} on ${today}.`);
  };

  const handleTeacherCheckOut = async () => {
    if (!todayTeacherAtt) return;
    const timeStr = new Date().toLocaleTimeString('en-GB', { hour12: false });
    await recordTeacherCheckOut(todayTeacherAtt.id, timeStr);
    showNotice(`Checked out automatically at ${timeStr}.`);
  };

  const studentAttendanceRows = useMemo(() => {
    const rows = classActiveStudents.map((s) => {
      const logs = studentAttendance.filter((a) => a.studentId === s.id);
      const totalDays = logs.length;
      const presentDays = logs.filter(
        (a) => a.status === 'Present' || a.status === 'Late',
      ).length;
      const pct = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 0;
      return {
        student: s,
        totalDays,
        presentDays,
        pct,
      };
    });
    if (sortAttAscending) {
      return [...rows].sort((a, b) => a.pct - b.pct);
    }
    return rows;
  }, [classActiveStudents, studentAttendance, sortAttAscending]);

  const handleSaveStudentAttendance = async () => {
    const monthKey = attDate.slice(0, 7);
    const entries: StudentAttendance[] = classActiveStudents.map((s) => ({
      id: slugId('satt', attDate, s.id),
      studentId: s.id,
      studentName: s.fullName,
      className: s.className,
      date: attDate,
      monthKey,
      status: attDraft[s.id] || 'Present',
      teacherId: activeTeacher?.id || '',
      recordedByUid: uid,
    }));
    await saveStudentAttendanceBatch(entries);
    showNotice(`Attendance saved for ${selectedClass} on ${attDate}.`);
  };

  const handleSaveMaxAndUnits = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeTotal = Math.max(1, Number(totalUnits) || 1);
    const safeCovered = Math.min(safeTotal, Math.max(0, Number(unitsCovered) || 0));
    await saveSubjectConfig({
      id: slugId(selectedClass, gradeSubject, gradeTerm),
      className: selectedClass,
      subject: gradeSubject,
      term: gradeTerm,
      euMax: Math.max(0, Number(euMax) || 0),
      paMax: Math.max(0, Number(paMax) || 0),
      etMax: Math.max(0, Number(etMax) || 0),
      totalUnits: safeTotal,
      unitsCovered: safeCovered,
      updatedByUid: uid,
    });
    showNotice(`Maximum marks and units covered saved for ${selectedClass} ${gradeSubject}.`);
  };

  const handleSaveGrades = async () => {
    const entries: GradeRecord[] = classActiveStudents.map((s) => {
      const draft = gradeDraft[s.id] || { eu: 0, pa: 0, et: 0 };
      return {
        id: slugId(s.id, gradeSubject, gradeTerm),
        studentId: s.id,
        studentName: s.fullName,
        className: s.className,
        subject: gradeSubject,
        term: gradeTerm,
        euScore: Math.min(euMax, Math.max(0, Number(draft.eu) || 0)),
        paScore: Math.min(paMax, Math.max(0, Number(draft.pa) || 0)),
        etScore: Math.min(etMax, Math.max(0, Number(draft.et) || 0)),
        recordedByUid: uid,
      };
    });
    await saveGradesAndAutoReportCards(
      entries,
      grades,
      subjectConfigs,
      reportMeta,
      schoolConfig,
      uid,
    );
    setAutoReportReady(true);
    showNotice(
      `Grades saved for ${selectedClass} · ${gradeSubject} (${gradeTerm}) & CAMIS Report Cards automatically updated!`,
    );
  };

  const handleSaveWeeklyReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeacher || !wrAccomplishments.trim() || !wrNextPlan.trim()) return;
    const isNew = !editingWrId;
    const id =
      editingWrId ||
      slugId('wr', activeTeacher.id, wrWeekStart, String(Date.now()).slice(-4));
    await saveWeeklyReport(
      {
        id,
        teacherId: activeTeacher.id,
        teacherName: activeTeacher.fullName,
        positionTitle: activeTeacher.positionTitle || 'Teacher',
        weekStartDate: wrWeekStart,
        accomplishments: wrAccomplishments.trim(),
        challenges: wrChallenges.trim(),
        nextWeekPlan: wrNextPlan.trim(),
        attendanceHighlight: wrAttendanceHighlight.trim(),
        submittedAt: new Date().toISOString(),
        recordedByUid: uid,
      },
      isNew,
    );
    setEditingWrId(null);
    setWrAccomplishments('');
    setWrChallenges('');
    setWrNextPlan('');
    setWrAttendanceHighlight('');
    showNotice(
      isNew
        ? 'Weekly staff report submitted to Administration & AI Executive Summary.'
        : 'Weekly report updated.',
    );
  };

  const handleSaveGoal = async () => {
    if (!activeTeacher) return;
    await updateTeacherGoalProgress(activeTeacher.id, goalSlider);
    showNotice('Weekly goal progress updated.');
  };

  const handleSaveLessonPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeacher || !lpUnitTitle.trim()) return;
    const isNew = !editingPlanId;
    const id =
      editingPlanId ||
      slugId('lp', activeTeacher.id, lpClass, lpSubject, lpWeekStart, String(Date.now()).slice(-4));
    await saveLessonPlan(
      {
        id,
        teacherId: activeTeacher.id,
        teacherName: activeTeacher.fullName,
        className: lpClass,
        subject: lpSubject,
        weekStartDate: lpWeekStart,
        unitTitle: lpUnitTitle.trim(),
        objectives: lpObjectives.trim(),
        activities: lpActivities.trim(),
        materialsNeeded: lpMaterials.trim(),
        status: lpStatus,
        recordedByUid: uid,
      },
      isNew,
    );
    setEditingPlanId(null);
    setLpUnitTitle('');
    setLpObjectives('');
    setLpActivities('');
    setLpMaterials('');
    showNotice(isNew ? 'Weekly lesson plan saved.' : 'Lesson plan updated.');
  };

  const handleEditLessonPlan = (lp: LessonPlan) => {
    setEditingPlanId(lp.id);
    setLpClass(lp.className);
    setLpSubject(lp.subject);
    setLpWeekStart(lp.weekStartDate);
    setLpUnitTitle(lp.unitTitle);
    setLpObjectives(lp.objectives);
    setLpActivities(lp.activities);
    setLpMaterials(lp.materialsNeeded || '');
    setLpStatus(lp.status === 'Draft' ? 'Draft' : 'Submitted');
  };

  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeacher || !newPin.trim()) return;
    await updateTeacherPin(activeTeacher.id, newPin.trim());
    showNotice('Access PIN updated.');
    setShowAccountModal(false);
  };

  const handleRequestCredentialReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeacher) return;
    const id = slugId('pwr', activeTeacher.id, String(Date.now()).slice(-6));
    await createPasswordResetRequest({
      id,
      teacherId: activeTeacher.id,
      teacherName: activeTeacher.fullName,
      teacherEmail: activeTeacher.email,
      reason: resetReason.trim() || 'Requested password / credential reset',
      status: 'Pending',
      requestedByUid: uid,
    });
    setResetReason('');
    setShowAccountModal(false);
    showNotice('Password / credential reset request sent to Administration Room.');
  };

  if (!activeTeacher && allTeachers.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <h3 className="text-base font-bold text-slate-900">
          No Teacher Accounts Available
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Ask the Administration Room to create a teacher account and assign classes and subjects first.
        </p>
      </div>
    );
  }

  const totalMax = (Number(euMax) || 0) + (Number(paMax) || 0) + (Number(etMax) || 0);

  return (
    <div className="space-y-6">
      {/* Top Teacher / Staff Workspace Context Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Staff / Teacher Workspace · {activeTeacher?.positionTitle || 'Teaching Staff'} ·{' '}
            {activeTeacher?.assignedSubjects.join(', ') || 'All Subjects'}
          </p>
          <h2 className="text-base font-bold text-slate-900 mt-0.5">
            {activeTeacher?.fullName || (isAdmin ? 'Admin Staff Workspace' : 'Staff Portal')}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Assigned Classes: {activeTeacher?.assignedClasses.join(', ') || 'All'} · Weekly Goal: {activeTeacher?.weeklyGoal || 'Manage school excellence'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && allTeachers.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="select-teacher-portal" className="text-xs font-medium text-slate-600">
                Teacher Account
              </label>
              <select
                id="select-teacher-portal"
                value={activeTeacher?.id || ''}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              >
                {allTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
            <span className="text-slate-600">Goal:</span>
            <input
              type="range"
              min={0}
              max={100}
              value={goalSlider}
              onChange={(e) => setGoalSlider(Number(e.target.value))}
              className="w-20 accent-emerald-700"
            />
            <span className="font-mono-nums font-bold text-emerald-800">
              {goalSlider}%
            </span>
            <button
              type="button"
              onClick={handleSaveGoal}
              className="rounded bg-emerald-800 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-900 cursor-pointer"
            >
              Save
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAccountModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
            PIN &amp; Reset Request
          </button>
        </div>
      </div>

      {/* Portal Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'overview', label: `My Dashboard & Tasks (${myTasks.filter((t) => t.status !== 'Completed').length})` },
              { id: 'timetable', label: 'My Timetable' },
              { id: 'lesson-plans', label: 'Weekly Lesson Plan' },
              { id: 'materials', label: 'Learning Materials' },
              { id: 'teacher-att', label: 'Staff Attendance' },
              { id: 'student-att', label: 'Student Attendance' },
              { id: 'grades', label: 'Grades & Max Marks' },
              { id: 'weekly-report', label: `Weekly Report (${myWeeklyReports.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPortalTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                portalTab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {notice && (
          <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {notice}
          </p>
        )}
      </div>

      {/* TAB 0: PERSONAL STAFF / TEACHER DASHBOARD & ASSIGNED TASKS */}
      {portalTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-xs text-slate-500">Assigned Classes</span>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {activeTeacher?.assignedClasses.length || availableClasses.length} Classes
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {activeTeacher?.assignedClasses.join(', ') || availableClasses.join(', ')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-xs text-slate-500">My Open Tasks</span>
              <p className="mt-1 text-xl font-bold text-amber-800 font-mono-nums">
                {myTasks.filter((t) => t.status !== 'Completed').length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {myTasks.filter((t) => t.status === 'Completed').length} completed
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-xs text-slate-500">Weekly Lesson Plans</span>
              <p className="mt-1 text-xl font-bold text-slate-900 font-mono-nums">
                {myLessonPlans.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {myLessonPlans.filter((p) => p.status === 'Approved').length} approved by Admin
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-xs text-slate-500">Weekly Staff Reports</span>
              <p className="mt-1 text-xl font-bold text-emerald-800 font-mono-nums">
                {myWeeklyReports.length}
              </p>
              <button
                type="button"
                onClick={() => setPortalTab('weekly-report')}
                className="text-[11px] font-semibold text-emerald-800 hover:underline mt-0.5 cursor-pointer"
              >
                Submit This Week&apos;s Report →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 self-start">
              <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                Position &amp; Assigned Responsibilities
              </h3>
              <p className="text-xs font-semibold text-emerald-800">
                {activeTeacher?.positionTitle || 'School Staff Member'}
              </p>
              {activeTeacher?.responsibilities && activeTeacher.responsibilities.length > 0 ? (
                <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700">
                  {activeTeacher.responsibilities.map((resp, idx) => (
                    <li key={idx}>{resp}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">
                  Deliver assigned lessons, record daily attendance, enter CAMIS grades, and submit weekly reports to Administration.
                </p>
              )}
              <div className="pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-500">Weekly Goal:</span>
                <p className="font-medium text-slate-800 mt-0.5">
                  {activeTeacher?.weeklyGoal || 'Maintain high academic & attendance standards'}
                </p>
              </div>
            </div>

            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  Tasks Assigned by Administration ({myTasks.length})
                </h3>
              </div>

              {myTasks.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  No specific tasks assigned by Administration yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {myTasks.map((task) => {
                    const noteVal =
                      taskNotesDraft[task.id] ?? task.completionNotes ?? '';
                    return (
                      <div
                        key={task.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                {task.title}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  task.priority === 'High'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {task.priority}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1">
                              {task.description}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono-nums mt-0.5">
                              Due: {task.dueDate}
                            </p>
                          </div>

                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold shrink-0 ${
                              task.status === 'Completed'
                                ? 'bg-emerald-100 text-emerald-900'
                                : task.status === 'In Progress'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {task.status}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-200/70">
                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) =>
                              setTaskNotesDraft((prev) => ({
                                ...prev,
                                [task.id]: e.target.value,
                              }))
                            }
                            placeholder="Progress or completion note..."
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div className="flex items-center gap-1.5">
                            {(['Pending', 'In Progress', 'Completed'] as const).map(
                              (st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={async () => {
                                    await updateStaffTaskStatus(task, st, noteVal);
                                    showNotice(`Task "${task.title}" marked ${st}.`);
                                  }}
                                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold border cursor-pointer ${
                                    task.status === st
                                      ? 'bg-emerald-800 text-white border-emerald-800'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  {st}
                                </button>
                              ),
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: PERSONAL TIMETABLE */}
      {portalTab === 'timetable' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100">
            <Calendar className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Weekly Teaching Timetable — {activeTeacher?.fullName}
            </h3>
          </div>

          {myTimetable.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No timetable periods assigned to {activeTeacher?.fullName} yet.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 md:grid-cols-5 gap-4">
              {DAYS_OF_WEEK.map((day) => {
                const daySlots = myTimetable.filter((s) => s.dayOfWeek === day);
                return (
                  <div
                    key={day}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5"
                  >
                    <h4 className="text-xs font-bold text-slate-900 pb-2 border-b border-slate-200">
                      {day}
                    </h4>
                    {daySlots.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-400">No periods</p>
                    ) : (
                      <div className="mt-2.5 space-y-2.5">
                        {daySlots.map((slot) => (
                          <div
                            key={slot.id}
                            className="rounded-lg bg-white border border-slate-200 p-2.5 text-xs"
                          >
                            <p className="font-mono-nums font-semibold text-emerald-800">
                              {slot.startTime} - {slot.endTime}
                            </p>
                            <p className="font-bold text-slate-900 mt-0.5">
                              {slot.subject} · {slot.className}
                            </p>
                            <p className="text-slate-500 text-[11px]">
                              {slot.room || 'Classroom'}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WEEKLY LESSON PLANS */}
      {portalTab === 'lesson-plans' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveLessonPlan}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <ClipboardList className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                {editingPlanId ? 'Edit Weekly Lesson Plan' : 'Create Weekly Lesson Plan'}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Class
                </label>
                <select
                  value={lpClass}
                  onChange={(e) => setLpClass(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {availableClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject
                </label>
                <select
                  value={lpSubject}
                  onChange={(e) => setLpSubject(e.target.value as SubjectName)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {availableSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Week Starting
                </label>
                <input
                  type="date"
                  required
                  value={lpWeekStart}
                  onChange={(e) => setLpWeekStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={lpStatus}
                  onChange={(e) =>
                    setLpStatus(e.target.value as 'Draft' | 'Submitted')
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="Submitted">Submit to Admin</option>
                  <option value="Draft">Save as Draft</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Unit &amp; Topic Title
              </label>
              <input
                type="text"
                required
                value={lpUnitTitle}
                onChange={(e) => setLpUnitTitle(e.target.value)}
                placeholder="e.g., Unit 3: Fractions & Word Problems"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Learning Objectives
              </label>
              <textarea
                rows={2}
                required
                value={lpObjectives}
                onChange={(e) => setLpObjectives(e.target.value)}
                placeholder="What learners will achieve by Friday..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Teaching &amp; Learning Activities
              </label>
              <textarea
                rows={3}
                required
                value={lpActivities}
                onChange={(e) => setLpActivities(e.target.value)}
                placeholder="Warm-up, guided practice, group work, assessment..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Materials / Textbooks Needed
              </label>
              <input
                type="text"
                value={lpMaterials}
                onChange={(e) => setLpMaterials(e.target.value)}
                placeholder="e.g., REB Textbook, Charts"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{editingPlanId ? 'Update Lesson Plan' : 'Save Weekly Lesson Plan'}</span>
              </button>
              {editingPlanId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlanId(null);
                    setLpUnitTitle('');
                    setLpObjectives('');
                    setLpActivities('');
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900 pb-4 border-b border-slate-100">
              My Weekly Lesson Plans ({myLessonPlans.length})
            </h3>
            {myLessonPlans.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No weekly lesson plans created yet for {activeTeacher?.fullName}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 mt-2">
                {myLessonPlans.map((lp) => (
                  <div
                    key={lp.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {lp.unitTitle}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            lp.status === 'Approved'
                              ? 'text-emerald-800'
                              : lp.status === 'Submitted'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          · {lp.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Class {lp.className} · {lp.subject} · Week of{' '}
                        <span className="font-mono-nums">{lp.weekStartDate}</span>
                      </p>
                      <p className="text-xs text-slate-700">
                        <strong>Objectives:</strong> {lp.objectives}
                      </p>
                      <p className="text-xs text-slate-700">
                        <strong>Activities:</strong> {lp.activities}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditLessonPlan(lp)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteLessonPlan(lp.id);
                          showNotice('Lesson plan deleted.');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LEARNING MATERIALS LIBRARY */}
      {portalTab === 'materials' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-emerald-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  School Textbooks &amp; Online Learning Materials ({visibleMaterials.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Books and resources uploaded by Administration (Google Drive &amp; online links)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={matFilterSubject}
                onChange={(e) => setMatFilterSubject(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
              >
                <option value="ALL">All Subjects</option>
                {[...propAvailableSubjects, 'General'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={matFilterClass}
                onChange={(e) => setMatFilterClass(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
              >
                <option value="ALL">All Classes</option>
                {propAvailableClasses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {visibleMaterials.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No learning materials published for this filter yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleMaterials.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-200 p-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">{m.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {m.materialType} · {m.subject} ·{' '}
                      {m.className === 'ALL' ? 'All Classes' : `Class ${m.className}`}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {m.storageType}
                      {m.fileSizeLabel ? ` · ${m.fileSizeLabel}` : ''}
                    </p>
                    {m.description && (
                      <p className="text-xs text-slate-600 mt-1">{m.description}</p>
                    )}
                  </div>
                  <a
                    href={m.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TEACHER ATTENDANCE (AUTO DATE & TIME) */}
      {portalTab === 'teacher-att' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Clock className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Automatic Clock-In / Out
              </h3>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-center">
              <p className="text-xs text-slate-500">
                Current Date:{' '}
                <span className="font-mono-nums font-semibold text-slate-800">
                  {getTodayDateStr()}
                </span>
              </p>
              <p className="mt-1 text-3xl font-bold text-slate-900 font-mono-nums">
                {liveClock}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Time and date are recorded automatically on check-in
              </p>
            </div>

            {!todayTeacherAtt ? (
              <button
                type="button"
                onClick={handleTeacherCheckIn}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-3 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                Record Teacher Check-In Now
              </button>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs">
                  <p className="font-semibold text-emerald-900">
                    Checked in today ({todayTeacherAtt.status})
                  </p>
                  <p className="text-emerald-800 font-mono-nums mt-0.5">
                    In: {todayTeacherAtt.checkInTime}
                    {todayTeacherAtt.checkOutTime
                      ? ` · Out: ${todayTeacherAtt.checkOutTime}`
                      : ''}
                  </p>
                </div>
                {!todayTeacherAtt.checkOutTime && (
                  <button
                    type="button"
                    onClick={handleTeacherCheckOut}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Record Check-Out Time
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900 pb-4 border-b border-slate-100">
              Teacher Attendance Log ({myAttendanceLogs.length})
            </h3>
            {myAttendanceLogs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No check-ins recorded yet for {activeTeacher?.fullName}.
              </p>
            ) : (
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Date</th>
                      <th className="py-2 pr-3 font-semibold">Check-In Time</th>
                      <th className="py-2 pr-3 font-semibold">Check-Out Time</th>
                      <th className="py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {myAttendanceLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-3 font-mono-nums font-semibold text-slate-900">
                          {log.date}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-nums text-slate-700">
                          {log.checkInTime}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-nums text-slate-600">
                          {log.checkOutTime || '—'}
                        </td>
                        <td className="py-2.5 font-semibold text-emerald-800">
                          {log.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: STUDENT ATTENDANCE PER CLASS */}
      {portalTab === 'student-att' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Class Student Attendance (Editable)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Record or edit daily attendance; each student shows cumulative percentage counting from 0% up
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              >
                {availableClasses.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-nums text-slate-900"
              />

              <button
                type="button"
                onClick={() => setSortAttAscending((v) => !v)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {sortAttAscending ? 'Order: Down to Up (0% → 100%)' : 'Order: Roster'}
              </button>

              <button
                type="button"
                onClick={handleSaveStudentAttendance}
                disabled={classActiveStudents.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Attendance
              </button>
            </div>
          </div>

          {studentAttendanceRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No active students enrolled in {selectedClass}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Student Name</th>
                    <th className="py-2 pr-3 font-semibold">ID</th>
                    <th className="py-2 pr-3 font-semibold">Status on {attDate}</th>
                    <th className="py-2 pr-3 text-right font-semibold">Sessions</th>
                    <th className="py-2 text-right font-semibold">Attendance % (Up)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentAttendanceRows.map(({ student, totalDays, presentDays, pct }) => {
                    const currentStatus = attDraft[student.id] || 'Present';
                    return (
                      <tr key={student.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {student.fullName}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-nums text-slate-500">
                          {student.uniqueIdentifier}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100">
                            {(['Present', 'Late', 'Absent'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() =>
                                  setAttDraft((prev) => ({
                                    ...prev,
                                    [student.id]: st,
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                  currentStatus === st
                                    ? st === 'Present'
                                      ? 'bg-emerald-700 text-white'
                                      : st === 'Late'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-rose-700 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-nums text-slate-600">
                          {presentDays}/{totalDays}
                        </td>
                        <td className="py-2.5 text-right">
                          <AscendingPercent target={pct} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: GRADES (MAXIMUM "OUT OF" FIRST + EDITABLE STUDENT SCORES) */}
      {portalTab === 'grades' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveMaxAndUnits}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Step 1: Set Maximum (&quot;Out Of&quot;) Marks &amp; Units Covered
                  </h3>
                  <p className="text-xs text-slate-500">
                    Define EU, PA, and ET maximum marks first, then record or edit each student&apos;s scores below
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {availableClasses.map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </select>
                <select
                  value={gradeSubject}
                  onChange={(e) => setGradeSubject(e.target.value as SubjectName)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {availableSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={gradeTerm}
                  onChange={(e) => setGradeTerm(e.target.value as TermName)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  EU Out Of (25%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={euMax}
                  onChange={(e) => setEuMax(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  PA Out Of (25%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={paMax}
                  onChange={(e) => setPaMax(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ET Out Of (50%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={etMax}
                  onChange={(e) => setEtMax(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Units Covered
                </label>
                <input
                  type="number"
                  min={0}
                  max={totalUnits}
                  value={unitsCovered}
                  onChange={(e) => setUnitsCovered(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Units
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={totalUnits}
                  onChange={(e) => setTotalUnits(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Save Max ({totalMax})
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Step 2: Record &amp; Edit Student Scores — {selectedClass} · {gradeSubject} ({gradeTerm})
                </h3>
                <p className="text-xs text-slate-500">
                  Maximum marks: EU /{euMax} · PA /{paMax} · ET /{etMax} · Total /{totalMax}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {autoReportReady && onNavigateToReports && (
                  <button
                    type="button"
                    onClick={onNavigateToReports}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                  >
                    Open Auto-Generated CAMIS Report Cards →
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveGrades}
                  disabled={classActiveStudents.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Grades &amp; Auto-Update CAMIS Reports
                </button>
              </div>
            </div>

            {classActiveStudents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No active students enrolled in {selectedClass}.
              </p>
            ) : (
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Student Name</th>
                      <th className="py-2 pr-3 font-semibold">EU (/ {euMax})</th>
                      <th className="py-2 pr-3 font-semibold">PA (/ {paMax})</th>
                      <th className="py-2 pr-3 font-semibold">ET (/ {etMax})</th>
                      <th className="py-2 pr-3 text-right font-semibold">Total (/ {totalMax})</th>
                      <th className="py-2 pr-3 text-right font-semibold">%</th>
                      <th className="py-2 text-right font-semibold">CAMIS Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classActiveStudents.map((s) => {
                      const d = gradeDraft[s.id] || { eu: 0, pa: 0, et: 0 };
                      const tot = (Number(d.eu) || 0) + (Number(d.pa) || 0) + (Number(d.et) || 0);
                      const pct = totalMax > 0 ? (tot / totalMax) * 100 : 0;
                      const camis = computeCamisGrade(pct);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">
                            {s.fullName}
                          </td>
                          <td className="py-2.5 pr-3">
                            <input
                              type="number"
                              min={0}
                              max={euMax}
                              step="0.5"
                              value={d.eu}
                              onChange={(e) =>
                                setGradeDraft((prev) => ({
                                  ...prev,
                                  [s.id]: { ...d, eu: Number(e.target.value) },
                                }))
                              }
                              className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs font-mono-nums"
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <input
                              type="number"
                              min={0}
                              max={paMax}
                              step="0.5"
                              value={d.pa}
                              onChange={(e) =>
                                setGradeDraft((prev) => ({
                                  ...prev,
                                  [s.id]: { ...d, pa: Number(e.target.value) },
                                }))
                              }
                              className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs font-mono-nums"
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <input
                              type="number"
                              min={0}
                              max={etMax}
                              step="0.5"
                              value={d.et}
                              onChange={(e) =>
                                setGradeDraft((prev) => ({
                                  ...prev,
                                  [s.id]: { ...d, et: Number(e.target.value) },
                                }))
                              }
                              className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs font-mono-nums"
                            />
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono-nums font-bold text-slate-900">
                            {tot}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono-nums text-slate-800">
                            {pct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 text-right font-mono-nums font-bold text-emerald-800">
                            {camis.letter} ({camis.value})
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: WEEKLY STAFF REPORT SUBMISSION */}
      {portalTab === 'weekly-report' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveWeeklyReport}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <ClipboardList className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                {editingWrId ? 'Edit Weekly Report' : 'Submit Weekly Staff Report'}
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Week Starting Date
              </label>
              <input
                type="date"
                required
                value={wrWeekStart}
                onChange={(e) => setWrWeekStart(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Key Accomplishments &amp; Units Taught
              </label>
              <textarea
                rows={3}
                required
                value={wrAccomplishments}
                onChange={(e) => setWrAccomplishments(e.target.value)}
                placeholder="Summarize classes taught, units completed, assessments marked..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Attendance &amp; Student Highlights
              </label>
              <input
                type="text"
                value={wrAttendanceHighlight}
                onChange={(e) => setWrAttendanceHighlight(e.target.value)}
                placeholder="e.g., 95% attendance; P4A students mastered fractions"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Challenges / Resources Needed (Optional)
              </label>
              <textarea
                rows={2}
                value={wrChallenges}
                onChange={(e) => setWrChallenges(e.target.value)}
                placeholder="Any classroom blockers, supplies needed, or student support issues..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Plan for Next Week
              </label>
              <textarea
                rows={2}
                required
                value={wrNextPlan}
                onChange={(e) => setWrNextPlan(e.target.value)}
                placeholder="Upcoming lessons, quizzes, or parent follow-ups..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                {editingWrId ? 'Update Report' : 'Submit Weekly Report to Admin'}
              </button>
              {editingWrId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingWrId(null);
                    setWrAccomplishments('');
                    setWrChallenges('');
                    setWrNextPlan('');
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900 pb-4 border-b border-slate-100">
              My Submitted Weekly Reports ({myWeeklyReports.length})
            </h3>
            {myWeeklyReports.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No weekly reports submitted yet. Submit your weekly accomplishments and next week plan on the left for Admin AI Executive Summary.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 mt-2">
                {myWeeklyReports.map((wr) => (
                  <div key={wr.id} className="py-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        Week of <span className="font-mono-nums">{wr.weekStartDate}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWrId(wr.id);
                            setWrWeekStart(wr.weekStartDate);
                            setWrAccomplishments(wr.accomplishments);
                            setWrChallenges(wr.challenges || '');
                            setWrNextPlan(wr.nextWeekPlan);
                            setWrAttendanceHighlight(wr.attendanceHighlight || '');
                          }}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Edit
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => deleteWeeklyReport(wr.id)}
                            className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-800">
                      <strong>Accomplishments:</strong> {wr.accomplishments}
                    </p>
                    {wr.attendanceHighlight && (
                      <p className="text-emerald-800">
                        <strong>Attendance Highlight:</strong> {wr.attendanceHighlight}
                      </p>
                    )}
                    {wr.challenges && (
                      <p className="text-rose-800">
                        <strong>Challenges:</strong> {wr.challenges}
                      </p>
                    )}
                    <p className="text-slate-700">
                      <strong>Next Week Plan:</strong> {wr.nextWeekPlan}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Account PIN & Reset Request Modal */}
      {showAccountModal && activeTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Teacher Account Security &amp; Reset Request
              </h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <p>
                <strong>Account:</strong> {activeTeacher.fullName}
              </p>
              <p>
                <strong>Registered Email:</strong> {activeTeacher.email}
              </p>
              <p>
                <strong>Current Access PIN:</strong>{' '}
                <span className="font-mono-nums font-bold">
                  {activeTeacher.accessPin || 'Not set'}
                </span>
              </p>
            </div>

            <form onSubmit={handleSaveNewPin} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-800">
                Change My Access PIN
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="Enter new 4-digit PIN"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-nums"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  Save PIN
                </button>
              </div>
            </form>

            <form
              onSubmit={handleRequestCredentialReset}
              className="space-y-3 pt-3 border-t border-slate-100"
            >
              <label className="block text-xs font-semibold text-slate-800">
                Forgot Password / Need Admin Credential Reset?
              </label>
              <input
                type="text"
                value={resetReason}
                onChange={(e) => setResetReason(e.target.value)}
                placeholder="Reason (e.g., Lost password / change login email)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-lg border border-amber-700 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                Send Password / Credential Reset Request to Admin
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
