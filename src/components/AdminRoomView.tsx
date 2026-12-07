import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Copy,
  DollarSign,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FolderUp,
  KeyRound,
  Layers,
  Link2,
  ListTodo,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  authorizeDriveAccount,
  getDriveAccountEmail,
  getDriveAccessToken,
} from '../firebase';
import {
  ATTACHED_REGISTERED_STUDENTS,
  csvRowsToStudents,
  parseStudentCsv,
} from '../data/registeredStudents';
import {
  deleteStaffCredential,
  generateAiWeeklyReportSummary,
  getApiSessionToken,
  upsertStaffCredential,
} from '../services/apiClient';
import {
  deleteFileFromGoogleDrive,
  uploadMaterialToGoogleDrive,
} from '../services/googleDrive';
import { generateConflictFreeTimetable } from '../services/timetableGenerator';
import {
  AiGeneralReport,
  DAYS_OF_WEEK,
  DayOfWeek,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ExpenseRecord,
  formatRWF,
  generateInviteCode,
  getCurrentMonthKey,
  getMonthLabel,
  getTodayDateStr,
  LearningMaterial,
  LessonPlan,
  MaterialSubjectName,
  PasswordResetRequest,
  PAYMENT_MONTHS,
  SchoolClass,
  SchoolConfig,
  SchoolSubject,
  slugId,
  StaffPosition,
  StaffTask,
  Student,
  SubjectName,
  Teacher,
  TERMS,
  TermName,
  TimetableSlot,
  WeeklyStaffReport,
} from '../types';
import {
  DEFAULT_SCHOOL_CONFIG,
  deleteAiGeneralReport,
  deleteExpenseRecord,
  deleteLearningMaterial,
  deleteLessonPlan,
  deleteSchoolClass,
  deleteSchoolSubject,
  deleteStaffPosition,
  deleteStaffTask,
  deleteStudent,
  deleteTeacher,
  deleteTimetableSlot,
  deleteWeeklyReport,
  importAttachedStudentsAndSampleTeacher,
  importStudentsRoster,
  markStudentDropout,
  resolvePasswordResetRequest,
  saveAiGeneralReport,
  saveExpenseRecord,
  saveGeneratedTimetable,
  saveLearningMaterial,
  saveLessonPlan,
  saveSchoolClass,
  saveSchoolConfig,
  saveSchoolSubject,
  saveStaffPosition,
  saveStaffTask,
  saveTimetableSlot,
  upsertStudent,
  upsertTeacher,
} from '../services/schoolData';

interface AdminRoomViewProps {
  uid: string;
  adminName: string;
  students: Student[];
  teachers: Teacher[];
  timetables: TimetableSlot[];
  expenses: ExpenseRecord[];
  lessonPlans: LessonPlan[];
  learningMaterials: LearningMaterial[];
  passwordResetRequests: PasswordResetRequest[];
  schoolClasses: SchoolClass[];
  schoolSubjects: SchoolSubject[];
  staffPositions: StaffPosition[];
  staffTasks: StaffTask[];
  weeklyReports: WeeklyStaffReport[];
  aiGeneralReports: AiGeneralReport[];
  availableClasses: string[];
  availableSubjects: string[];
  schoolConfig: SchoolConfig;
}

export const AdminRoomView: React.FC<AdminRoomViewProps> = ({
  uid,
  adminName,
  students,
  teachers,
  timetables,
  expenses,
  lessonPlans,
  learningMaterials,
  passwordResetRequests,
  schoolClasses,
  schoolSubjects,
  staffPositions,
  staffTasks,
  weeklyReports,
  aiGeneralReports,
  availableClasses,
  availableSubjects,
  schoolConfig,
}) => {
  const [activeTab, setActiveTab] = useState<
    | 'students'
    | 'classes-subjects'
    | 'teachers'
    | 'timetables'
    | 'materials'
    | 'lesson-plans'
    | 'weekly-ai'
    | 'expenses'
  >('students');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Student form state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [stuName, setStuName] = useState('');
  const [stuUid, setStuUid] = useState('');
  const [stuClass, setStuClass] = useState<string>('P4A');
  const [stuGender, setStuGender] = useState<'M' | 'F'>('F');
  const [stuParentName, setStuParentName] = useState('');
  const [stuParentPhone, setStuParentPhone] = useState('');
  const [stuParentEmail, setStuParentEmail] = useState('');
  const [stuFee, setStuFee] = useState<number>(schoolConfig.defaultMonthlyFee);
  const [stuRegMonth, setStuRegMonth] = useState<string>(getCurrentMonthKey());
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [stuSearch, setStuSearch] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  // Confirm delete modals
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<Student | null>(null);
  const [deleteTeacherTarget, setDeleteTeacherTarget] = useState<Teacher | null>(null);
  const [deleteMaterialTarget, setDeleteMaterialTarget] =
    useState<LearningMaterial | null>(null);

  // Dropout modal state
  const [dropoutTarget, setDropoutTarget] = useState<Student | null>(null);
  const [dropoutReason, setDropoutReason] = useState('');
  const [dropoutDate, setDropoutDate] = useState(getTodayDateStr());

  // Teacher / Staff form state
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [tchName, setTchName] = useState('');
  const [tchEmail, setTchEmail] = useState('');
  const [tchUsername, setTchUsername] = useState('');
  const [tchPassword, setTchPassword] = useState('');
  const [tchPhone, setTchPhone] = useState('');
  const [tchPosition, setTchPosition] = useState('Teacher');
  const [tchResponsibilitiesText, setTchResponsibilitiesText] = useState('');
  const [tchClasses, setTchClasses] = useState<string[]>(['P2B', 'P4A', 'P4B']);
  const [tchSubjects, setTchSubjects] = useState<SubjectName[]>(['Mathematics']);
  const [tchGoal, setTchGoal] = useState('');
  const [tchGoalProgress, setTchGoalProgress] = useState<number>(50);
  const [tchAccessPin, setTchAccessPin] = useState<string>('1234');
  const [copiedTeacherId, setCopiedTeacherId] = useState<string | null>(null);

  // Classes & Subjects manager state
  const [newClassName, setNewClassName] = useState('');
  const [newClassLevel, setNewClassLevel] =
    useState<SchoolClass['level']>('Primary');
  const [newClassSection, setNewClassSection] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');

  // Staff Positions & Tasks state
  const [posTitle, setPosTitle] = useState('');
  const [posResponsibilities, setPosResponsibilities] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskTeacherId, setTaskTeacherId] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(getTodayDateStr());
  const [taskPriority, setTaskPriority] = useState<'Normal' | 'High'>('Normal');

  // Weekly AI Summary state
  const [aiWeekLabel, setAiWeekLabel] = useState(`Week of ${getTodayDateStr()}`);
  const [generatingAiSummary, setGeneratingAiSummary] = useState(false);

  // Timetable manual + auto-generator state
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [ttDay, setTtDay] = useState<DayOfWeek>('Monday');
  const [ttStart, setTtStart] = useState('08:00');
  const [ttEnd, setTtEnd] = useState('08:45');
  const [ttClass, setTtClass] = useState('P4A');
  const [ttSubject, setTtSubject] = useState<SubjectName>('Mathematics');
  const [ttTeacherId, setTtTeacherId] = useState('');
  const [ttRoom, setTtRoom] = useState('Room P4A');
  const [ttClassFilter, setTtClassFilter] = useState('ALL');

  const [autoClasses, setAutoClasses] = useState<string[]>(['P2B', 'P4A', 'P4B']);
  const [autoStartTime, setAutoStartTime] = useState('08:00');
  const [autoPeriodMins, setAutoPeriodMins] = useState(45);
  const [autoPeriodsPerDay, setAutoPeriodsPerDay] = useState(5);
  const [autoBreakAfter, setAutoBreakAfter] = useState(2);
  const [autoBreakMins, setAutoBreakMins] = useState(20);
  const [autoReplaceExisting, setAutoReplaceExisting] = useState(true);
  const [generatingTt, setGeneratingTt] = useState(false);

  // Materials / Google Drive state
  const [matMode, setMatMode] = useState<'drive' | 'link'>('drive');
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matSubject, setMatSubject] = useState<MaterialSubjectName>('Mathematics');
  const [matClass, setMatClass] = useState('ALL');
  const [matType, setMatType] =
    useState<LearningMaterial['materialType']>('Textbook');
  const [matUrl, setMatUrl] = useState('');
  const [matFile, setMatFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadingMat, setUploadingMat] = useState(false);
  const [driveConnectedEmail, setDriveConnectedEmail] = useState<string | null>(
    getDriveAccountEmail(),
  );

  // Expense & School Config state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Supplies');
  const [expAmount, setExpAmount] = useState<number>(0);
  const [expMonth, setExpMonth] = useState<string>(getCurrentMonthKey());
  const [expDate, setExpDate] = useState<string>(getTodayDateStr());
  const [expNotes, setExpNotes] = useState('');
  const [cfgForm, setCfgForm] = useState<SchoolConfig>(schoolConfig);

  useEffect(() => {
    setCfgForm(schoolConfig);
  }, [schoolConfig]);

  const notify = (msg: string) => {
    setErrorMsg(null);
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 5000);
  };

  const notifyError = (msg: string) => {
    setStatusMessage(null);
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(null), 6000);
  };

  const activeStudents = students.filter((s) => s.status === 'active');
  const filteredStudents = activeStudents.filter((s) => {
    if (classFilter !== 'ALL' && s.className !== classFilter) return false;
    if (
      stuSearch.trim() &&
      !s.fullName.toLowerCase().includes(stuSearch.toLowerCase()) &&
      !s.uniqueIdentifier.toLowerCase().includes(stuSearch.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const pendingResets = useMemo(
    () => passwordResetRequests.filter((r) => r.status === 'Pending'),
    [passwordResetRequests],
  );

  const filteredTimetable = useMemo(() => {
    const list =
      ttClassFilter === 'ALL'
        ? timetables
        : timetables.filter((t) => t.className === ttClassFilter);
    const dayRank: Record<string, number> = {
      Monday: 1,
      Tuesday: 2,
      Wednesday: 3,
      Thursday: 4,
      Friday: 5,
    };
    return [...list].sort(
      (a, b) =>
        (dayRank[a.dayOfWeek] || 9) - (dayRank[b.dayOfWeek] || 9) ||
        a.startTime.localeCompare(b.startTime) ||
        a.className.localeCompare(b.className),
    );
  }, [timetables, ttClassFilter]);

  // Student CRUD
  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stuName.trim() || !stuUid.trim()) return;
    const isNew = !editingStudentId;
    const id =
      editingStudentId ||
      slugId('stu', stuClass, stuUid, String(Date.now()).slice(-4));
    await upsertStudent(
      {
        id,
        fullName: stuName.trim(),
        uniqueIdentifier: stuUid.trim(),
        className: stuClass,
        gender: stuGender,
        parentName: stuParentName.trim(),
        parentPhone: stuParentPhone.trim(),
        parentEmail: stuParentEmail.trim(),
        monthlyFee: Number(stuFee) || 0,
        registeredMonth: stuRegMonth,
        status: 'active',
      },
      uid,
      isNew,
    );
    setEditingStudentId(null);
    setStuName('');
    setStuUid('');
    setStuParentName('');
    setStuParentPhone('');
    setStuParentEmail('');
    notify(isNew ? 'New student registered.' : 'Student record updated.');
  };

  const handleEditStudent = (s: Student) => {
    setEditingStudentId(s.id);
    setStuName(s.fullName);
    setStuUid(s.uniqueIdentifier);
    setStuClass(s.className);
    setStuGender(s.gender);
    setStuParentName(s.parentName || '');
    setStuParentPhone(s.parentPhone || '');
    setStuParentEmail(s.parentEmail || '');
    setStuFee(s.monthlyFee);
    setStuRegMonth(s.registeredMonth);
  };

  const handleConfirmDeleteStudent = async () => {
    if (!deleteStudentTarget) return;
    await deleteStudent(deleteStudentTarget.id);
    notify(`Deleted student record: ${deleteStudentTarget.fullName}.`);
    setDeleteStudentTarget(null);
  };

  const handleConfirmDropout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dropoutTarget) return;
    await markStudentDropout(dropoutTarget, dropoutReason, dropoutDate);
    notify(`${dropoutTarget.fullName} marked inactive and moved to Dropout Registry.`);
    setDropoutTarget(null);
    setDropoutReason('');
  };

  const handleImportAttached45 = async () => {
    setImportingCsv(true);
    try {
      const res = await importAttachedStudentsAndSampleTeacher(
        uid,
        schoolConfig.defaultMonthlyFee,
        getCurrentMonthKey(),
      );
      notify(
        `Registered ${res.studentCount} students (P2B, P4A, P4B) and created sample teacher Mugisha Jean Pierre.`,
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to import students.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingCsv(true);
    try {
      const text = await file.text();
      const rows = parseStudentCsv(text);
      if (rows.length === 0) {
        notifyError('No valid student rows found in CSV file.');
        return;
      }
      const mapped = csvRowsToStudents(
        rows,
        uid,
        schoolConfig.defaultMonthlyFee,
        getCurrentMonthKey(),
      );
      await importStudentsRoster(mapped);
      notify(`Imported ${mapped.length} students from ${file.name}.`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setImportingCsv(false);
      e.target.value = '';
    }
  };

  // Teacher CRUD + Invite & Reset
  const toggleTeacherClass = (cls: string) => {
    setTchClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls],
    );
  };

  const toggleTeacherSubject = (subj: SubjectName) => {
    setTchSubjects((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj],
    );
  };

  const buildInviteLink = (t: Teacher) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const code = t.inviteToken || 'INVITE';
    return `${origin}/?invite=${encodeURIComponent(t.id)}&code=${encodeURIComponent(code)}`;
  };

  const handleCopyInviteLink = async (t: Teacher) => {
    const link = buildInviteLink(t);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedTeacherId(t.id);
      notify(`Invite link copied for ${t.fullName}.`);
      setTimeout(() => setCopiedTeacherId(null), 2500);
    } catch {
      notify(`Invite Link: ${link}`);
    }
  };

  const handleRegenerateInviteAndPin = async (t: Teacher) => {
    const newCode = generateInviteCode();
    const newPin = String(1000 + Math.floor(Math.random() * 9000));
    await upsertTeacher(
      {
        ...t,
        inviteToken: newCode,
        accessPin: newPin,
      },
      uid,
      false,
    );
    notify(`Generated new invite link & reset PIN (${newPin}) for ${t.fullName}.`);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tchName.trim() || !tchEmail.trim()) return;
    const isNew = !editingTeacherId;
    const existing = teachers.find((t) => t.id === editingTeacherId);
    const id =
      editingTeacherId || slugId('tch', tchName, String(Date.now()).slice(-4));
    const derivedUsername = (
      tchUsername.trim() || tchName.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14)
    ).toLowerCase();
    const responsibilitiesList = tchResponsibilitiesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (getApiSessionToken() && (tchPassword.trim().length >= 4 || !isNew)) {
        if (isNew || tchPassword.trim().length >= 4 || tchUsername.trim()) {
          await upsertStaffCredential({
            id,
            username: derivedUsername,
            displayName: tchName.trim(),
            password: tchPassword.trim() || undefined,
            teacherId: id,
            positionTitle: tchPosition.trim() || 'Teacher',
            active: true,
          });
        }
      }
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : 'Failed to save staff login credentials.',
      );
      return;
    }

    await upsertTeacher(
      {
        id,
        fullName: tchName.trim(),
        email: tchEmail.trim().toLowerCase(),
        username: derivedUsername,
        phone: tchPhone.trim(),
        positionTitle: tchPosition.trim() || 'Teacher',
        responsibilities: responsibilitiesList,
        assignedClasses: tchClasses.slice(0, 20),
        assignedSubjects: tchSubjects,
        weeklyGoal:
          tchGoal.trim() || 'Complete weekly lesson units and assessments',
        weeklyGoalProgress: Number(tchGoalProgress) || 0,
        inviteToken: existing?.inviteToken || generateInviteCode(),
        accessPin:
          tchAccessPin.trim() ||
          existing?.accessPin ||
          String(1000 + Math.floor(Math.random() * 9000)),
        status: 'active',
      },
      uid,
      isNew,
    );
    setEditingTeacherId(null);
    setTchName('');
    setTchEmail('');
    setTchUsername('');
    setTchPassword('');
    setTchPhone('');
    setTchPosition('Teacher');
    setTchResponsibilitiesText('');
    setTchGoal('');
    notify(
      isNew
        ? `Staff / Teacher account created (Username: ${derivedUsername}) with invite link & access PIN.`
        : 'Staff / Teacher account updated.',
    );
  };

  const handleEditTeacher = (t: Teacher) => {
    setEditingTeacherId(t.id);
    setTchName(t.fullName);
    setTchEmail(t.email);
    setTchUsername(t.username || '');
    setTchPassword('');
    setTchPhone(t.phone || '');
    setTchPosition(t.positionTitle || 'Teacher');
    setTchResponsibilitiesText((t.responsibilities || []).join('\n'));
    setTchClasses(t.assignedClasses);
    setTchSubjects(t.assignedSubjects);
    setTchGoal(t.weeklyGoal);
    setTchGoalProgress(t.weeklyGoalProgress);
    setTchAccessPin(t.accessPin || '1234');
  };

  const handleConfirmDeleteTeacher = async () => {
    if (!deleteTeacherTarget) return;
    await deleteTeacher(deleteTeacherTarget.id);
    if (getApiSessionToken()) {
      await deleteStaffCredential(deleteTeacherTarget.id).catch(() => undefined);
    }
    notify(`Deleted staff account: ${deleteTeacherTarget.fullName}.`);
    setDeleteTeacherTarget(null);
  };

  // Classes, Subjects, Positions, Tasks & AI Weekly Summary Handlers
  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newClassName.trim().toUpperCase();
    if (!clean) return;
    await saveSchoolClass(
      {
        id: slugId('cls', clean),
        name: clean,
        level: newClassLevel,
        section: newClassSection.trim().toUpperCase(),
        createdBy: uid,
      },
      true,
    );
    setNewClassName('');
    setNewClassSection('');
    notify(`Added class "${clean}" (${newClassLevel}). Now available everywhere.`);
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSubjectName.trim();
    if (!clean) return;
    await saveSchoolSubject(
      {
        id: slugId('subj', clean),
        name: clean,
        code: newSubjectCode.trim().toUpperCase() || clean.slice(0, 4).toUpperCase(),
        createdBy: uid,
      },
      true,
    );
    setNewSubjectName('');
    setNewSubjectCode('');
    notify(`Added subject "${clean}". Reflected in Grades, Timetables & CAMIS Report Cards.`);
  };

  const handleAddStaffPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!posTitle.trim()) return;
    await saveStaffPosition(
      {
        id: slugId('pos', posTitle, String(Date.now()).slice(-4)),
        title: posTitle.trim(),
        responsibilities: posResponsibilities.trim() || 'Core school duties',
        permissions: ['attendance', 'grades', 'lesson-plans', 'weekly-report'],
        createdBy: uid,
      },
      true,
    );
    setPosTitle('');
    setPosResponsibilities('');
    notify('Staff position & responsibilities saved.');
  };

  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenId = taskTeacherId || teachers[0]?.id;
    const staff = teachers.find((t) => t.id === chosenId);
    if (!staff || !taskTitle.trim()) return;
    await saveStaffTask(
      {
        id: slugId('task', staff.id, String(Date.now()).slice(-5)),
        title: taskTitle.trim(),
        description: taskDesc.trim() || taskTitle.trim(),
        assignedToTeacherId: staff.id,
        assignedToName: staff.fullName,
        assignedBy: adminName,
        dueDate: taskDueDate,
        priority: taskPriority,
        status: 'Pending',
      },
      true,
    );
    setTaskTitle('');
    setTaskDesc('');
    notify(`Assigned task to ${staff.fullName}.`);
  };

  const handleGenerateAiWeeklySummary = async () => {
    if (weeklyReports.length === 0) {
      notifyError('No staff weekly reports submitted yet to summarize.');
      return;
    }
    setGeneratingAiSummary(true);
    setErrorMsg(null);
    try {
      const completedTasks = staffTasks.filter((t) => t.status === 'Completed').length;
      const res = await generateAiWeeklyReportSummary({
        weekLabel: aiWeekLabel.trim() || `Week of ${getTodayDateStr()}`,
        schoolName: schoolConfig.schoolName,
        reports: weeklyReports.map((r) => ({
          teacherName: r.teacherName,
          positionTitle: r.positionTitle,
          weekStartDate: r.weekStartDate,
          accomplishments: r.accomplishments,
          challenges: r.challenges,
          nextWeekPlan: r.nextWeekPlan,
          attendanceHighlight: r.attendanceHighlight,
        })),
        metrics: {
          activeStudents: activeStudents.length,
          staffCount: teachers.length,
          completedTasks,
          totalTasks: staffTasks.length,
        },
      });

      await saveAiGeneralReport({
        id: slugId('airep', String(Date.now()).slice(-7)),
        weekLabel: aiWeekLabel.trim() || `Week of ${getTodayDateStr()}`,
        summaryText: res.summaryText,
        reportCount: weeklyReports.length,
        generatedBy: adminName,
        generatedAt: res.generatedAt,
      });
      notify(
        `AI Executive General Report generated from ${weeklyReports.length} staff reports and saved.`,
      );
    } catch (err) {
      notifyError(
        err instanceof Error
          ? err.message
          : 'Failed to generate AI weekly summary.',
      );
    } finally {
      setGeneratingAiSummary(false);
    }
  };

  const handleDownloadAiReport = (rep: AiGeneralReport, format: 'txt' | 'html') => {
    if (format === 'txt') {
      const text = `${schoolConfig.schoolName} (${schoolConfig.district})\nWEEKLY EXECUTIVE GENERAL REPORT — ${rep.weekLabel}\nGenerated: ${rep.generatedAt.slice(0, 16)} by ${rep.generatedBy} (From ${rep.reportCount} staff reports)\n\n${rep.summaryText}\n`;
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Weekly_Executive_Report_${rep.weekLabel.replace(/\s+/g, '_')}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Executive Report - ${rep.weekLabel}</title>
<style>
  body { font-family: Arial, sans-serif; margin: 32px; color: #0f172a; line-height: 1.55; max-width: 820px; }
  h1 { color: #064e3b; margin-bottom: 4px; font-size: 20px; }
  .meta { color: #475569; font-size: 12px; border-bottom: 2px solid #064e3b; padding-bottom: 10px; margin-bottom: 18px; }
  pre { white-space: pre-wrap; font-family: Arial, sans-serif; font-size: 13px; }
</style>
</head>
<body>
  <h1>${schoolConfig.schoolName} — Weekly General Executive Report</h1>
  <div class="meta">${schoolConfig.district} · ${schoolConfig.phone}<br/>Period: ${rep.weekLabel} · Compiled from ${rep.reportCount} staff reports · Generated by ${rep.generatedBy}</div>
  <pre>${rep.summaryText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Weekly_Executive_Report_${rep.weekLabel.replace(/\s+/g, '_')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleResolveResetRequest = async (req: PasswordResetRequest) => {
    const targetTeacher =
      teachers.find((t) => t.id === req.teacherId) ||
      teachers.find(
        (t) => t.email.toLowerCase() === req.teacherEmail.toLowerCase(),
      );
    let newPin = '';
    if (targetTeacher) {
      newPin = String(1000 + Math.floor(Math.random() * 9000));
      const newToken = generateInviteCode();
      await upsertTeacher(
        {
          ...targetTeacher,
          inviteToken: newToken,
          accessPin: newPin,
        },
        uid,
        false,
      );
    }
    await resolvePasswordResetRequest(req.id);
    notify(
      targetTeacher
        ? `Reset resolved for ${req.teacherName}. New PIN: ${newPin} & new invite link ready.`
        : `Marked reset request for ${req.teacherName} as resolved.`,
    );
  };

  // Timetable Manual & Auto-Generation
  const handleAddOrUpdateTimetable = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenTeacherId = ttTeacherId || teachers[0]?.id;
    const teacherObj = teachers.find((t) => t.id === chosenTeacherId);
    if (!teacherObj) {
      notifyError('Please create a teacher account first.');
      return;
    }
    const isNew = !editingSlotId;
    const id =
      editingSlotId ||
      slugId('tt', ttDay, ttClass, ttStart, String(Date.now()).slice(-4));
    await saveTimetableSlot(
      {
        id,
        dayOfWeek: ttDay,
        startTime: ttStart,
        endTime: ttEnd,
        className: ttClass,
        subject: ttSubject,
        teacherId: teacherObj.id,
        teacherName: teacherObj.fullName,
        room: ttRoom.trim() || `Room ${ttClass}`,
      },
      uid,
      isNew,
    );
    setEditingSlotId(null);
    notify(isNew ? 'Timetable slot added.' : 'Timetable slot updated.');
  };

  const handleEditSlot = (slot: TimetableSlot) => {
    setEditingSlotId(slot.id);
    setTtDay(slot.dayOfWeek);
    setTtStart(slot.startTime);
    setTtEnd(slot.endTime);
    setTtClass(slot.className);
    setTtSubject(slot.subject);
    setTtTeacherId(slot.teacherId);
    setTtRoom(slot.room || `Room ${slot.className}`);
  };

  const toggleAutoClass = (cls: string) => {
    setAutoClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls],
    );
  };

  const handleAutoGenerateTimetable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (teachers.length === 0) {
      notifyError('Please create at least one teacher before auto-generating a timetable.');
      return;
    }
    if (autoClasses.length === 0) {
      notifyError('Select at least one class to generate periods for.');
      return;
    }
    setGeneratingTt(true);
    try {
      const slots = generateConflictFreeTimetable(
        {
          targetClasses: autoClasses,
          subjects: availableSubjects,
          startTime: autoStartTime,
          periodMinutes: Number(autoPeriodMins) || 45,
          periodsPerDay: Number(autoPeriodsPerDay) || 5,
          breakAfterPeriod: Number(autoBreakAfter) || 2,
          breakMinutes: Number(autoBreakMins) || 20,
        },
        teachers,
        timetables,
        autoReplaceExisting,
        uid,
      );
      await saveGeneratedTimetable(
        slots,
        autoReplaceExisting,
        autoClasses,
        timetables,
      );
      notify(
        `Automatically generated ${slots.length} conflict-free timetable periods across ${autoClasses.join(', ')}.`,
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Auto-generation failed.');
    } finally {
      setGeneratingTt(false);
    }
  };

  // Learning Materials & Google Drive
  const handleConnectDrive = async () => {
    try {
      const res = await authorizeDriveAccount();
      setDriveConnectedEmail(res.email || 'igisubizoacademy@gmail.com');
      notify(`Connected Google Drive (${res.email || 'igisubizoacademy@gmail.com'}).`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Google Drive connection failed.');
    }
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matTitle.trim()) return;
    setUploadingMat(true);
    setUploadProgress(5);
    try {
      const id = slugId('mat', matClass, matTitle, String(Date.now()).slice(-4));
      if (matMode === 'drive') {
        if (!matFile) {
          notifyError('Select a PDF, book, or document file to upload to Google Drive.');
          setUploadingMat(false);
          return;
        }
        const driveRes = await uploadMaterialToGoogleDrive(
          matFile,
          setUploadProgress,
        );
        setDriveConnectedEmail(driveRes.accountEmail);
        await saveLearningMaterial(
          {
            id,
            title: matTitle.trim(),
            description: matDesc.trim(),
            subject: matSubject,
            className: matClass,
            materialType: matType,
            storageType: 'Google Drive',
            fileUrl: driveRes.webViewLink,
            driveFileId: driveRes.fileId,
            fileName: driveRes.fileName,
            fileSizeLabel: driveRes.fileSizeLabel,
            driveAccount: driveRes.accountEmail,
            uploadedByUid: uid,
            uploadedByName: adminName,
          },
          true,
        );
        notify(`Uploaded "${matTitle}" to Google Drive (${driveRes.accountEmail}).`);
      } else {
        if (!matUrl.trim()) {
          notifyError('Enter a valid URL link for the online material.');
          setUploadingMat(false);
          return;
        }
        await saveLearningMaterial(
          {
            id,
            title: matTitle.trim(),
            description: matDesc.trim(),
            subject: matSubject,
            className: matClass,
            materialType: matType,
            storageType: 'External Link',
            fileUrl: matUrl.trim(),
            uploadedByUid: uid,
            uploadedByName: adminName,
          },
          true,
        );
        notify(`Saved online learning material "${matTitle}".`);
      }
      setMatTitle('');
      setMatDesc('');
      setMatUrl('');
      setMatFile(null);
      setUploadProgress(0);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to upload learning material.');
    } finally {
      setUploadingMat(false);
    }
  };

  const handleConfirmDeleteMaterial = async () => {
    if (!deleteMaterialTarget) return;
    try {
      if (
        deleteMaterialTarget.storageType === 'Google Drive' &&
        deleteMaterialTarget.driveFileId
      ) {
        await deleteFileFromGoogleDrive(deleteMaterialTarget.driveFileId);
      }
      await deleteLearningMaterial(deleteMaterialTarget.id);
      notify(`Deleted material "${deleteMaterialTarget.title}".`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to delete material.');
    } finally {
      setDeleteMaterialTarget(null);
    }
  };

  // Expenses & School Config
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || expAmount <= 0) return;
    const id = slugId('exp', expMonth, expTitle, String(Date.now()).slice(-4));
    await saveExpenseRecord(
      {
        id,
        title: expTitle.trim(),
        category: expCategory,
        amount: Number(expAmount),
        monthKey: expMonth,
        expenseDate: expDate,
        notes: expNotes.trim(),
        recordedByUid: uid,
      },
      true,
    );
    setExpTitle('');
    setExpAmount(0);
    setExpNotes('');
    notify('Monthly expense recorded.');
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSchoolConfig(cfgForm);
    notify('School settings and weekly goal saved.');
  };

  const handleApplyKizibaDefaults = async () => {
    const updated: SchoolConfig = {
      ...cfgForm,
      district: DEFAULT_SCHOOL_CONFIG.district,
      email: DEFAULT_SCHOOL_CONFIG.email,
      phone: DEFAULT_SCHOOL_CONFIG.phone,
    };
    setCfgForm(updated);
    await saveSchoolConfig(updated);
    notify('Updated CAMIS header to Karongi, Rwanda · Kiziba Camp (0791242928 / 0783043094).');
  };

  return (
    <div className="space-y-6">
      {/* Admin Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'students', label: 'Students' },
              { id: 'classes-subjects', label: 'Classes & Subjects' },
              {
                id: 'teachers',
                label:
                  pendingResets.length > 0
                    ? `Staff, Logins & Tasks (${pendingResets.length})`
                    : 'Staff, Logins & Tasks',
              },
              { id: 'timetables', label: 'Timetables' },
              { id: 'materials', label: 'Materials (Drive)' },
              { id: 'lesson-plans', label: 'Lesson Plans' },
              { id: 'weekly-ai', label: `Weekly & AI Reports (${weeklyReports.length})` },
              { id: 'expenses', label: 'Expenses & School Profile' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {statusMessage && (
          <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {statusMessage}
          </p>
        )}
        {errorMsg && (
          <p className="text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}
      </div>

      {/* TAB 1: STUDENTS */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          {/* Quick Roster Registration Bar */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Bulk Student Registration &amp; CSV Roster Import
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Register all {ATTACHED_REGISTERED_STUDENTS.length} attached students (P2B, P4A, P4B) plus a sample teacher in one click, or upload any CSV roster.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={importingCsv}
                onClick={handleImportAttached45}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>
                  {importingCsv
                    ? 'Registering...'
                    : `Register ${ATTACHED_REGISTERED_STUDENTS.length} Attached Students + Sample Teacher`}
                </span>
              </button>

              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4" />
                <span>Upload Student CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <form
              onSubmit={handleSaveStudent}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <UserPlus className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  {editingStudentId ? 'Edit Student' : 'Add New Student'}
                </h3>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Student Full Name
                </label>
                <input
                  type="text"
                  required
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="e.g., Berwa Berene"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Student / CAMIS ID
                  </label>
                  <input
                    type="text"
                    required
                    value={stuUid}
                    onChange={(e) => setStuUid(e.target.value)}
                    placeholder="e.g., 29"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Class
                  </label>
                  <select
                    value={stuClass}
                    onChange={(e) => setStuClass(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {availableClasses.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Gender
                  </label>
                  <select
                    value={stuGender}
                    onChange={(e) => setStuGender(e.target.value as 'M' | 'F')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="F">Female (F)</option>
                    <option value="M">Male (M)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Monthly Fee (RWF)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={stuFee}
                    onChange={(e) => setStuFee(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Registration Month
                </label>
                <select
                  value={stuRegMonth}
                  onChange={(e) => setStuRegMonth(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {PAYMENT_MONTHS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Parent / Guardian
                  </label>
                  <input
                    type="text"
                    value={stuParentName}
                    onChange={(e) => setStuParentName(e.target.value)}
                    placeholder="Parent name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Parent Phone
                  </label>
                  <input
                    type="text"
                    value={stuParentPhone}
                    onChange={(e) => setStuParentPhone(e.target.value)}
                    placeholder="078..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Parent Email (Optional)
                </label>
                <input
                  type="email"
                  value={stuParentEmail}
                  onChange={(e) => setStuParentEmail(e.target.value)}
                  placeholder="parent@example.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{editingStudentId ? 'Update Student' : 'Register Student'}</span>
                </button>
                {editingStudentId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStudentId(null);
                      setStuName('');
                      setStuUid('');
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Active Student Directory ({filteredStudents.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Edit, mark dropout, or permanently delete student records
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="search"
                    value={stuSearch}
                    onChange={(e) => setStuSearch(e.target.value)}
                    placeholder="Search name or ID..."
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-44"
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
                </div>
              </div>

              {filteredStudents.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No active students match your filter.
                </p>
              ) : (
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Student Name</th>
                        <th className="py-2 pr-3 font-semibold">ID</th>
                        <th className="py-2 pr-3 font-semibold">Class</th>
                        <th className="py-2 pr-3 font-semibold">Parent &amp; Phone</th>
                        <th className="py-2 pr-3 text-right font-semibold">Fee</th>
                        <th className="py-2 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">
                            {s.fullName}
                          </td>
                          <td className="py-2.5 pr-3 font-mono-nums text-slate-600">
                            {s.uniqueIdentifier}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-slate-800">
                            {s.className}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-500">
                            {s.parentName || '—'}
                            {s.parentPhone ? ` · ${s.parentPhone}` : ''}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono-nums text-slate-800">
                            {formatRWF(s.monthlyFee)}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => handleEditStudent(s)}
                              className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900 font-medium cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDropoutTarget(s)}
                              className="inline-flex items-center gap-1 text-amber-700 hover:text-amber-900 font-medium cursor-pointer"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              Dropout
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteStudentTarget(s)}
                              className="inline-flex items-center gap-1 text-rose-700 hover:text-rose-900 font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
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

      {/* TAB 1B: DYNAMIC CLASSES & SUBJECTS */}
      {activeTab === 'classes-subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Classes Manager */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Layers className="w-4 h-4 text-emerald-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Manage School Classes ({availableClasses.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Add classes like P1A, P1B, N1, S1 — immediately available across Students, Attendance, Grades &amp; Report Cards
                </p>
              </div>
            </div>

            <form onSubmit={handleAddClass} className="grid grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Class Name
                </label>
                <input
                  type="text"
                  required
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="e.g., P1A"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Level
                </label>
                <select
                  value={newClassLevel}
                  onChange={(e) =>
                    setNewClassLevel(e.target.value as SchoolClass['level'])
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  <option value="Nursery">Nursery</option>
                  <option value="Primary">Primary</option>
                  <option value="Secondary">Secondary</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Class
              </button>
            </form>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Active School Classes
              </p>
              <div className="flex flex-wrap gap-2">
                {availableClasses.map((clsName) => {
                  const customDoc = schoolClasses.find(
                    (c) => c.name.toUpperCase() === clsName.toUpperCase(),
                  );
                  return (
                    <span
                      key={clsName}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      <span>{clsName}</span>
                      {customDoc && (
                        <button
                          type="button"
                          onClick={() => deleteSchoolClass(customDoc.id)}
                          className="text-rose-600 hover:text-rose-800 cursor-pointer"
                          title={`Delete custom class ${clsName}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Subjects Manager */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Manage School Subjects ({availableSubjects.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Add subjects like French, ICT, Creative Arts — automatically synced to Timetables, Grades &amp; CAMIS Report Cards
                </p>
              </div>
            </div>

            <form onSubmit={handleAddSubject} className="grid grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject Name
                </label>
                <input
                  type="text"
                  required
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  placeholder="e.g., French"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Code
                </label>
                <input
                  type="text"
                  value={newSubjectCode}
                  onChange={(e) => setNewSubjectCode(e.target.value)}
                  placeholder="e.g., FRE"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase font-mono-nums"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Subject
              </button>
            </form>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Active Curriculum Subjects
              </p>
              <div className="flex flex-wrap gap-2">
                {availableSubjects.map((subjName) => {
                  const customDoc = schoolSubjects.find(
                    (s) => s.name.toLowerCase() === subjName.toLowerCase(),
                  );
                  return (
                    <span
                      key={subjName}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-900"
                    >
                      <span>{subjName}</span>
                      {customDoc && (
                        <button
                          type="button"
                          onClick={() => deleteSchoolSubject(customDoc.id)}
                          className="text-rose-600 hover:text-rose-800 cursor-pointer"
                          title={`Delete custom subject ${subjName}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STAFF ACCOUNTS, POSITIONS, LOGIN CREDENTIALS & TASKS */}
      {activeTab === 'teachers' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveTeacher}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Users className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                {editingTeacherId ? 'Edit Staff / Teacher Account' : 'Create Staff / Teacher Account & Login'}
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={tchName}
                onChange={(e) => setTchName(e.target.value)}
                placeholder="e.g., Mugisha Jean Pierre"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Login Username
                </label>
                <input
                  type="text"
                  required
                  value={tchUsername}
                  onChange={(e) => setTchUsername(e.target.value)}
                  placeholder="e.g., mugisha"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {editingTeacherId ? 'New Password (optional)' : 'Initial Password'}
                </label>
                <input
                  type="password"
                  required={!editingTeacherId && Boolean(getApiSessionToken())}
                  minLength={4}
                  value={tchPassword}
                  onChange={(e) => setTchPassword(e.target.value)}
                  placeholder="Min 4 chars"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Staff Email
              </label>
              <input
                type="email"
                required
                value={tchEmail}
                onChange={(e) => setTchEmail(e.target.value)}
                placeholder="teacher@igisubizoacademy.rw"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Position / Role Title
                </label>
                <input
                  type="text"
                  list="staff-positions-list"
                  value={tchPosition}
                  onChange={(e) => setTchPosition(e.target.value)}
                  placeholder="e.g., Senior Teacher / Bursar"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <datalist id="staff-positions-list">
                  {staffPositions.map((p) => (
                    <option key={p.id} value={p.title} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={tchPhone}
                  onChange={(e) => setTchPhone(e.target.value)}
                  placeholder="078..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Key Responsibilities (One per line)
              </label>
              <textarea
                rows={2}
                value={tchResponsibilitiesText}
                onChange={(e) => setTchResponsibilitiesText(e.target.value)}
                placeholder={'Teach P4A Mathematics\nSubmit Friday weekly report'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Assign Classes
              </label>
              <div className="flex flex-wrap gap-1.5">
                {availableClasses.map((cls) => {
                  const selected = tchClasses.includes(cls);
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => toggleTeacherClass(cls)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                        selected
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {cls}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Assign Subjects
              </label>
              <div className="flex flex-wrap gap-1.5">
                {availableSubjects.map((subj) => {
                  const selected = tchSubjects.includes(subj);
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => toggleTeacherSubject(subj)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                        selected
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Weekly Goal
              </label>
              <input
                type="text"
                value={tchGoal}
                onChange={(e) => setTchGoal(e.target.value)}
                placeholder="Complete Unit 4 & submit lesson plans"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Goal Progress ({tchGoalProgress}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={tchGoalProgress}
                onChange={(e) => setTchGoalProgress(Number(e.target.value))}
                className="w-full accent-emerald-700"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                {editingTeacherId ? 'Update Staff Account' : 'Create Staff Login & Account'}
              </button>
              {editingTeacherId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTeacherId(null);
                    setTchName('');
                    setTchEmail('');
                    setTchUsername('');
                    setTchPassword('');
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="xl:col-span-2 space-y-6">
            {/* Password / Credential Reset Requests Box */}
            {passwordResetRequests.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-5">
                <div className="flex items-center gap-2 pb-3 border-b border-amber-200">
                  <KeyRound className="w-4 h-4 text-amber-800" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Staff Password &amp; Credential Reset Requests ({pendingResets.length} Pending)
                  </h3>
                </div>
                <div className="divide-y divide-amber-200/70 mt-2">
                  {passwordResetRequests.map((req) => (
                    <div
                      key={req.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {req.teacherName} ({req.teacherEmail})
                        </p>
                        <p className="text-slate-600 mt-0.5">
                          Reason: {req.reason || 'Forgot login credential / PIN reset requested'}
                        </p>
                      </div>
                      {req.status === 'Pending' ? (
                        <button
                          type="button"
                          onClick={() => handleResolveResetRequest(req)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Issue New PIN &amp; Resolve
                        </button>
                      ) : (
                        <span className="text-emerald-800 font-semibold">Resolved</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Staff Positions & Tasks Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Create Staff Position */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <Briefcase className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Staff Positions ({staffPositions.length})
                  </h3>
                </div>
                <form onSubmit={handleAddStaffPosition} className="space-y-2">
                  <input
                    type="text"
                    required
                    value={posTitle}
                    onChange={(e) => setPosTitle(e.target.value)}
                    placeholder="Position title (e.g., Discipline Patron)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={posResponsibilities}
                    onChange={(e) => setPosResponsibilities(e.target.value)}
                    placeholder="Core responsibilities summary"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Add Position Template
                  </button>
                </form>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {staffPositions.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-start justify-between gap-2 rounded bg-slate-50 border border-slate-200 p-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">{p.title}</p>
                        <p className="text-[11px] text-slate-500">{p.responsibilities}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteStaffPosition(p.id)}
                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Assign Task to Staff */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <ListTodo className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Assign Task to Staff ({staffTasks.length})
                  </h3>
                </div>
                <form onSubmit={handleAssignTask} className="space-y-2">
                  <input
                    type="text"
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Task title (e.g., Grade Term 1 Science)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={taskTeacherId || teachers[0]?.id || ''}
                      onChange={(e) => setTaskTeacherId(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-nums"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={taskDesc}
                      onChange={(e) => setTaskDesc(e.target.value)}
                      placeholder="Instructions..."
                      className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={taskPriority}
                      onChange={(e) =>
                        setTaskPriority(e.target.value as 'Normal' | 'High')
                      }
                      className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                    >
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={teachers.length === 0}
                    className="w-full rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                  >
                    Assign Task
                  </button>
                </form>
              </div>
            </div>

            {/* Assigned Tasks Progress Tracker */}
            {staffTasks.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
                  Staff Task Accountability Tracker ({staffTasks.length})
                </h3>
                <div className="divide-y divide-slate-100 mt-1">
                  {staffTasks.map((tk) => (
                    <div
                      key={tk.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {tk.title}{' '}
                          <span className="font-normal text-slate-500">
                            → {tk.assignedToName} (Due {tk.dueDate})
                          </span>
                        </p>
                        {tk.completionNotes && (
                          <p className="text-slate-600 mt-0.5">
                            Staff Note: {tk.completionNotes}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            tk.status === 'Completed'
                              ? 'bg-emerald-100 text-emerald-900'
                              : tk.status === 'In Progress'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {tk.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteStaffTask(tk.id)}
                          className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Teacher / Staff Accounts List */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900 pb-4 border-b border-slate-100">
                Staff &amp; Teacher Accounts ({teachers.length})
              </h3>
              {teachers.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No staff accounts created yet. Create one on the left or register the attached sample students &amp; teacher under the Students tab.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {teachers.map((t) => (
                    <div
                      key={t.id}
                      className="py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">
                            {t.fullName}
                          </p>
                          {t.positionTitle && (
                            <span className="rounded-full bg-emerald-100 text-emerald-900 px-2 py-0.5 text-[11px] font-semibold">
                              {t.positionTitle}
                            </span>
                          )}
                          {t.username && (
                            <span className="text-[11px] font-mono-nums text-slate-600">
                              User: <strong>{t.username}</strong>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {t.email} · {t.phone || 'No phone'} · Access PIN:{' '}
                          <span className="font-mono-nums font-semibold text-slate-800">
                            {t.accessPin || '—'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-700">
                          Classes:{' '}
                          <span className="font-semibold">
                            {t.assignedClasses.join(', ') || 'None'}
                          </span>
                          <span className="mx-2 text-slate-300">/</span>
                          Subjects:{' '}
                          <span className="font-semibold">
                            {t.assignedSubjects.join(', ') || 'None'}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 truncate font-mono-nums">
                          Invite Link: {buildInviteLink(t)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyInviteLink(t)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {copiedTeacherId === t.id ? 'Copied' : 'Copy Invite Link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRegenerateInviteAndPin(t)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          title="Reset invite token and access PIN"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Reset PIN
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditTeacher(t)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit / Set Password
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTeacherTarget(t)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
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
        </div>
      )}

      {/* TAB 3: TIMETABLES (AUTO-GENERATOR + MANUAL EDIT/DELETE) */}
      {activeTab === 'timetables' && (
        <div className="space-y-6">
          {/* Automatic Timetable Generator */}
          <form
            onSubmit={handleAutoGenerateTimetable}
            className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-emerald-200/70">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-800" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Automatic Conflict-Free Timetable Generator
                  </h3>
                  <p className="text-xs text-slate-600">
                    Assign your daily class schedule times and let the app build a conflict-free Monday–Friday timetable automatically
                  </p>
                </div>
              </div>
              <button
                type="submit"
                disabled={generatingTt}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {generatingTt ? 'Generating...' : 'Auto-Generate Timetable'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  First Period Start
                </label>
                <input
                  type="time"
                  value={autoStartTime}
                  onChange={(e) => setAutoStartTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Period Length (min)
                </label>
                <input
                  type="number"
                  min={20}
                  max={120}
                  value={autoPeriodMins}
                  onChange={(e) => setAutoPeriodMins(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Periods / Day
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={autoPeriodsPerDay}
                  onChange={(e) => setAutoPeriodsPerDay(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Break After Period #
                </label>
                <input
                  type="number"
                  min={0}
                  max={8}
                  value={autoBreakAfter}
                  onChange={(e) => setAutoBreakAfter(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Break Duration (min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={autoBreakMins}
                  onChange={(e) => setAutoBreakMins(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-700 mr-1">
                  Target Classes:
                </span>
                {availableClasses.map((cls) => {
                    const selected = autoClasses.includes(cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => toggleAutoClass(cls)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                          selected
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {cls}
                      </button>
                    );
                  })}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={autoReplaceExisting}
                  onChange={(e) => setAutoReplaceExisting(e.target.checked)}
                  className="accent-emerald-800"
                />
                <span>Replace existing slots for selected classes</span>
              </label>
            </div>
          </form>

          {/* Manual Slot Editor + Master Timetable Table */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddOrUpdateTimetable}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <CalendarPlus className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  {editingSlotId ? 'Edit Timetable Slot' : 'Add Manual Period'}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Day
                  </label>
                  <select
                    value={ttDay}
                    onChange={(e) => setTtDay(e.target.value as DayOfWeek)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Class
                  </label>
                  <select
                    value={ttClass}
                    onChange={(e) => setTtClass(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {availableClasses.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={ttStart}
                    onChange={(e) => setTtStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    required
                    value={ttEnd}
                    onChange={(e) => setTtEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject
                </label>
                <select
                  value={ttSubject}
                  onChange={(e) => setTtSubject(e.target.value as SubjectName)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {availableSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assign Teacher
                </label>
                <select
                  value={ttTeacherId || teachers[0]?.id || ''}
                  onChange={(e) => setTtTeacherId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Room
                </label>
                <input
                  type="text"
                  value={ttRoom}
                  onChange={(e) => setTtRoom(e.target.value)}
                  placeholder="Room P4A"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  {editingSlotId ? 'Update Slot' : 'Add to Timetable'}
                </button>
                {editingSlotId && (
                  <button
                    type="button"
                    onClick={() => setEditingSlotId(null)}
                    className="rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  Master School Timetable ({filteredTimetable.length} periods)
                </h3>
                <select
                  value={ttClassFilter}
                  onChange={(e) => setTtClassFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                >
                  <option value="ALL">All Classes</option>
                  {availableClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {filteredTimetable.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No timetable slots configured yet. Use the Auto-Generator above or add slots manually.
                </p>
              ) : (
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Day</th>
                        <th className="py-2 pr-3 font-semibold">Time</th>
                        <th className="py-2 pr-3 font-semibold">Class</th>
                        <th className="py-2 pr-3 font-semibold">Subject</th>
                        <th className="py-2 pr-3 font-semibold">Teacher</th>
                        <th className="py-2 pr-3 font-semibold">Room</th>
                        <th className="py-2 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTimetable.map((slot) => (
                        <tr key={slot.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">
                            {slot.dayOfWeek}
                          </td>
                          <td className="py-2.5 pr-3 font-mono-nums text-slate-700">
                            {slot.startTime} - {slot.endTime}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-emerald-800">
                            {slot.className}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-800">
                            {slot.subject}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">
                            {slot.teacherName}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-500">
                            {slot.room || '—'}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => handleEditSlot(slot)}
                              className="text-slate-600 hover:text-slate-900 p-1 cursor-pointer"
                              title="Edit slot"
                            >
                              <Edit3 className="w-3.5 h-3.5 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTimetableSlot(slot.id)}
                              className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                              title="Delete slot"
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

      {/* TAB 4: LEARNING MATERIALS & GOOGLE DRIVE LIBRARY */}
      {activeTab === 'materials' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs">
              <p className="font-bold text-slate-900">
                Google Drive Storage Account: igisubizoacademy@gmail.com
              </p>
              <p className="text-slate-500 mt-0.5">
                {getDriveAccessToken()
                  ? `Connected in this session as ${driveConnectedEmail || 'igisubizoacademy@gmail.com'}`
                  : 'Click Connect Google Drive to authorize uploads directly to igisubizoacademy@gmail.com'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleConnectDrive}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
            >
              <FolderUp className="w-4 h-4" />
              {getDriveAccessToken() ? 'Switch / Re-authorize Drive' : 'Connect Google Drive'}
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <form
              onSubmit={handleSaveMaterial}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Upload Book / Learning Material
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMatMode('drive')}
                  className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    matMode === 'drive'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Google Drive Upload
                </button>
                <button
                  type="button"
                  onClick={() => setMatMode('link')}
                  className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    matMode === 'link'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Online Resource Link
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Book / Material Title
                </label>
                <input
                  type="text"
                  required
                  value={matTitle}
                  onChange={(e) => setMatTitle(e.target.value)}
                  placeholder="e.g., REB P4 Mathematics Textbook"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject
                  </label>
                  <select
                    value={matSubject}
                    onChange={(e) =>
                      setMatSubject(e.target.value as MaterialSubjectName)
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {[...availableSubjects, 'General'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Class
                  </label>
                  <select
                    value={matClass}
                    onChange={(e) => setMatClass(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="ALL">All Classes</option>
                    {availableClasses.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Material Type
                </label>
                <select
                  value={matType}
                  onChange={(e) =>
                    setMatType(e.target.value as LearningMaterial['materialType'])
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="Textbook">Textbook / Large Book</option>
                  <option value="Notes">Lesson Notes</option>
                  <option value="Worksheet">Worksheet / Exam</option>
                  <option value="Online Link">Online Link</option>
                </select>
              </div>

              {matMode === 'drive' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select Book / PDF / File (Resumable Drive Upload)
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-emerald-800 hover:file:bg-emerald-100"
                  />
                  {matFile && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Selected: {matFile.name} ({(matFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Online Book / Drive URL
                  </label>
                  <input
                    type="url"
                    required
                    value={matUrl}
                    onChange={(e) => setMatUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes / Description
                </label>
                <textarea
                  rows={2}
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  placeholder="Optional curriculum chapter or reading notes"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {uploadingMat && uploadProgress > 0 && (
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-700 transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono-nums">
                    Uploading to Google Drive... {uploadProgress}%
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={uploadingMat}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
              >
                {matMode === 'drive' ? (
                  <FolderUp className="w-4 h-4" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                <span>
                  {uploadingMat
                    ? 'Uploading Material...'
                    : matMode === 'drive'
                      ? 'Upload to Drive & Publish'
                      : 'Save Online Material'}
                </span>
              </button>
            </form>

            <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900 pb-4 border-b border-slate-100">
                School Learning Materials &amp; Books ({learningMaterials.length})
              </h3>
              {learningMaterials.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No textbooks or learning materials uploaded yet. Upload files directly to Google Drive or add online links on the left.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {learningMaterials.map((m) => (
                    <div
                      key={m.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {m.title}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {m.materialType} · {m.subject} ·{' '}
                          {m.className === 'ALL' ? 'All Classes' : `Class ${m.className}`}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {m.storageType}
                          {m.driveAccount ? ` (${m.driveAccount})` : ''}
                          {m.fileSizeLabel ? ` · ${m.fileSizeLabel}` : ''}
                        </p>
                        {m.description && (
                          <p className="text-xs text-slate-600 mt-1">{m.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={m.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open
                        </a>
                        <button
                          type="button"
                          onClick={() => setDeleteMaterialTarget(m)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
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
        </div>
      )}

      {/* TAB 5: WEEKLY LESSON PLANS REVIEW */}
      {activeTab === 'lesson-plans' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100">
            <ClipboardList className="w-4 h-4 text-emerald-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Teacher Weekly Lesson Plans ({lessonPlans.length})
              </h3>
              <p className="text-xs text-slate-500">
                Review and approve weekly lesson plans submitted by teachers
              </p>
            </div>
          </div>

          {lessonPlans.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No weekly lesson plans submitted yet. Teachers can create them in the Teacher Portal.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 mt-2">
              {lessonPlans.map((lp) => (
                <div
                  key={lp.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4"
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
                              ? 'text-amber-800'
                              : 'text-slate-500'
                        }`}
                      >
                        · {lp.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {lp.teacherName} · Class {lp.className} · {lp.subject} · Week of{' '}
                      <span className="font-mono-nums">{lp.weekStartDate}</span>
                    </p>
                    <p className="text-xs text-slate-700 mt-1">
                      <strong>Objectives:</strong> {lp.objectives}
                    </p>
                    <p className="text-xs text-slate-700">
                      <strong>Activities:</strong> {lp.activities}
                    </p>
                    {lp.materialsNeeded && (
                      <p className="text-xs text-slate-500">
                        <strong>Materials:</strong> {lp.materialsNeeded}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {lp.status !== 'Approved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await saveLessonPlan({ ...lp, status: 'Approved' }, false);
                          notify(`Approved lesson plan "${lp.unitTitle}".`);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteLessonPlan(lp.id);
                        notify('Lesson plan removed.');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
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
      )}

      {/* TAB 5B: WEEKLY STAFF REPORTS & AI GENERAL EXECUTIVE REPORT */}
      {activeTab === 'weekly-ai' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                AI Executive Weekly Report Synthesizer (Gemini AI)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Reads all submitted teacher &amp; staff weekly reports ({weeklyReports.length}) and generates one downloadable General Executive Report for Administration
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={aiWeekLabel}
                onChange={(e) => setAiWeekLabel(e.target.value)}
                placeholder="Week label (e.g., Week of Dec 7, 2026)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs w-56"
              />
              <button
                type="button"
                disabled={generatingAiSummary || weeklyReports.length === 0}
                onClick={handleGenerateAiWeeklySummary}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {generatingAiSummary
                    ? 'Generating AI Executive Report...'
                    : `Generate AI General Report (${weeklyReports.length} reports)`}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Saved AI General Executive Reports */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
                Generated AI Executive General Reports ({aiGeneralReports.length})
              </h3>
              {aiGeneralReports.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No AI executive reports generated yet. Click Generate AI General Report above once staff submit their weekly reports.
                </p>
              ) : (
                <div className="space-y-4">
                  {[...aiGeneralReports]
                    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))
                    .map((rep) => (
                      <div
                        key={rep.id}
                        className="rounded-lg border border-emerald-200 bg-slate-50 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">
                              {rep.weekLabel}
                            </h4>
                            <p className="text-[11px] text-slate-500 font-mono-nums">
                              Compiled from {rep.reportCount} staff reports · {rep.generatedAt.slice(0, 10)}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadAiReport(rep, 'html')}
                              className="inline-flex items-center gap-1 rounded border border-emerald-700 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              HTML / Print
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadAiReport(rep, 'txt')}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              TXT
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteAiGeneralReport(rep.id)}
                              className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed bg-white rounded-md border border-slate-200 p-3 max-h-96 overflow-y-auto">
                          {rep.summaryText}
                        </pre>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Submitted Individual Staff Weekly Reports */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
                All Submitted Staff &amp; Teacher Weekly Reports ({weeklyReports.length})
              </h3>
              {weeklyReports.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No staff weekly reports submitted yet. Teachers can submit them in their Staff / Teacher Workspace.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {[...weeklyReports]
                    .sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate))
                    .map((wr) => (
                      <div key={wr.id} className="py-3.5 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-sm font-bold text-slate-900">
                              {wr.teacherName}
                            </span>
                            {wr.positionTitle && (
                              <span className="ml-1.5 text-[11px] font-semibold text-emerald-800">
                                ({wr.positionTitle})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-nums text-slate-500">
                              {wr.weekStartDate}
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteWeeklyReport(wr.id)}
                              className="text-rose-600 hover:text-rose-800 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-slate-800">
                          <strong>Accomplishments:</strong> {wr.accomplishments}
                        </p>
                        {wr.attendanceHighlight && (
                          <p className="text-emerald-800">
                            <strong>Attendance:</strong> {wr.attendanceHighlight}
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
        </div>
      )}

      {/* TAB 6: EXPENSES & SCHOOL CONFIG */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="space-y-6">
            <form
              onSubmit={handleAddExpense}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <DollarSign className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Record Monthly Expense
                </h3>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expense Description
                </label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g., Teacher Salaries or Water Bill"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) =>
                      setExpCategory(e.target.value as ExpenseCategory)
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (RWF)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={expAmount || ''}
                    onChange={(e) => setExpAmount(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Billing Month
                  </label>
                  <select
                    value={expMonth}
                    onChange={(e) => setExpMonth(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {PAYMENT_MONTHS.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expense Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                Save Monthly Expense
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
                Recorded Expenses ({expenses.length})
              </h3>
              {expenses.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No expenses logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {expenses.map((ex) => (
                    <div
                      key={ex.id}
                      className="py-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{ex.title}</p>
                        <p className="text-slate-500">
                          {getMonthLabel(ex.monthKey)} · {ex.category} · {ex.expenseDate}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-nums font-bold text-slate-900">
                          {formatRWF(ex.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteExpenseRecord(ex.id)}
                          className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={handleSaveConfig}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 self-start"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Save className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  School Profile, CAMIS Header &amp; Weekly Goal
                </h3>
              </div>
              <button
                type="button"
                onClick={handleApplyKizibaDefaults}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Use Karongi / Kiziba Info
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  School Name
                </label>
                <input
                  type="text"
                  value={cfgForm.schoolName}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, schoolName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  School Code
                </label>
                <input
                  type="text"
                  value={cfgForm.schoolCode}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, schoolCode: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Location / District
                </label>
                <input
                  type="text"
                  value={cfgForm.district}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, district: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Headteacher Name
                </label>
                <input
                  type="text"
                  value={cfgForm.headteacher}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, headteacher: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  School Phone Numbers
                </label>
                <input
                  type="text"
                  value={cfgForm.phone || ''}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, phone: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  School Email
                </label>
                <input
                  type="email"
                  value={cfgForm.email || ''}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, email: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Academic Year
                </label>
                <input
                  type="text"
                  value={cfgForm.academicYear}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, academicYear: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Term
                </label>
                <select
                  value={cfgForm.currentTerm}
                  onChange={(e) =>
                    setCfgForm({
                      ...cfgForm,
                      currentTerm: e.target.value as TermName,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Default Fee (RWF)
                </label>
                <input
                  type="number"
                  value={cfgForm.defaultMonthlyFee}
                  onChange={(e) =>
                    setCfgForm({
                      ...cfgForm,
                      defaultMonthlyFee: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Weekly School Goal
              </label>
              <textarea
                rows={2}
                value={cfgForm.weeklySchoolGoal}
                onChange={(e) =>
                  setCfgForm({ ...cfgForm, weeklySchoolGoal: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                School Weekly Goal Progress ({cfgForm.weeklyGoalProgress}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={cfgForm.weeklyGoalProgress}
                onChange={(e) =>
                  setCfgForm({
                    ...cfgForm,
                    weeklyGoalProgress: Number(e.target.value),
                  })
                }
                className="w-full accent-emerald-700"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
            >
              Save School Configuration
            </button>
          </form>
        </div>
      )}

      {/* Dropout confirmation modal */}
      {dropoutTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleConfirmDropout}
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              Record Student Dropout
            </h3>
            <p className="text-xs text-slate-600">
              Marking <span className="font-semibold">{dropoutTarget.fullName}</span> ({dropoutTarget.className}) as dropped out will set their status to <span className="font-semibold">Inactive</span> and remove them from active Student and Payment lists. You can re-activate them anytime in the Dropout Registry.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dropout Date
              </label>
              <input
                type="date"
                required
                value={dropoutDate}
                onChange={(e) => setDropoutDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reason
              </label>
              <input
                type="text"
                required
                value={dropoutReason}
                onChange={(e) => setDropoutReason(e.target.value)}
                placeholder="e.g., Family relocated / financial / transfer"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDropoutTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
              >
                Mark Inactive (Dropout)
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Student Confirmation Modal */}
      {deleteStudentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Delete Student Record?
            </h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to permanently delete{' '}
              <strong>{deleteStudentTarget.fullName}</strong> (Class{' '}
              {deleteStudentTarget.className}, ID {deleteStudentTarget.uniqueIdentifier})?
              If the student dropped out and may return later, use Dropout instead.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteStudentTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteStudent}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
              >
                Delete Student
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Teacher Confirmation Modal */}
      {deleteTeacherTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Delete Teacher Account?
            </h3>
            <p className="text-xs text-slate-600">
              Permanently remove <strong>{deleteTeacherTarget.fullName}</strong> (
              {deleteTeacherTarget.email}) from Igisubizo Academy teacher accounts?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTeacherTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTeacher}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
              >
                Delete Teacher
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Learning Material / Google Drive File Confirmation Modal */}
      {deleteMaterialTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Delete Learning Material?
            </h3>
            <p className="text-xs text-slate-600">
              Confirm deleting <strong>{deleteMaterialTarget.title}</strong>
              {deleteMaterialTarget.fileName
                ? ` (${deleteMaterialTarget.fileName})`
                : ''}
              .
              {deleteMaterialTarget.storageType === 'Google Drive'
                ? ' This will also remove the uploaded file from Google Drive.'
                : ''}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteMaterialTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteMaterial}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
