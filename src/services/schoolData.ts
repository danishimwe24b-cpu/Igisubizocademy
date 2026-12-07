import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ATTACHED_REGISTERED_STUDENTS,
  csvRowsToStudents,
} from '../data/registeredStudents';
import {
  getApiSessionToken,
  mutateWorkspace,
  WorkspaceMutationOp,
} from './apiClient';
import {
  AiGeneralReport,
  ConductRecord,
  ExpenseRecord,
  FounderTransaction,
  generateInviteCode,
  getCurrentMonthKey,
  getTodayDateStr,
  GradeRecord,
  LearningMaterial,
  LessonPlan,
  PasswordResetRequest,
  PaymentRecord,
  ReportMeta,
  SavingsTransaction,
  SchoolClass,
  SchoolConfig,
  SchoolSubject,
  slugId,
  StaffPosition,
  StaffTask,
  Student,
  StudentAttendance,
  SubjectConfig,
  SuccessStory,
  Teacher,
  TeacherAttendance,
  TimetableSlot,
  WeeklyStaffReport,
} from '../types';

export const DEFAULT_SCHOOL_CONFIG: SchoolConfig = {
  schoolName: 'IGISUBIZO ACADEMY',
  schoolCode: '311202',
  district: 'Karongi, Rwanda · Kiziba Camp',
  email: 'igisubizoacademy@gmail.com',
  phone: '0791242928 / 0783043094',
  headteacher: 'BYABAGABO NZOYIBONA Claude',
  academicYear: '2026-2027',
  currentTerm: 'Term 1',
  defaultMonthlyFee: 25000,
  weeklySchoolGoal:
    'Complete Unit 4 assessments across P2B, P4A, and P4B and maintain 95%+ daily attendance.',
  weeklyGoalProgress: 74,
};

type WorkspaceListener = () => void;
const workspaceListeners = new Set<WorkspaceListener>();

export function subscribeLocalWorkspaceChanges(fn: WorkspaceListener): () => void {
  workspaceListeners.add(fn);
  return () => {
    workspaceListeners.delete(fn);
  };
}

function emitLocalWorkspaceChange() {
  for (const fn of workspaceListeners) {
    fn();
  }
}

async function persistOps(ops: WorkspaceMutationOp[]): Promise<void> {
  if (getApiSessionToken()) {
    await mutateWorkspace(ops);
    emitLocalWorkspaceChange();
  }
}

function hasFirebaseUser(): boolean {
  return Boolean(auth.currentUser);
}

async function dualUpsert(
  col: string,
  id: string,
  data: Record<string, unknown>,
  isNew: boolean,
  updateFields?: Record<string, unknown>,
): Promise<void> {
  await persistOps([
    {
      type: isNew ? 'set' : 'patch',
      collection: col,
      id,
      data: isNew ? data : updateFields || data,
    },
  ]);

  if (!hasFirebaseUser()) return;
  const path = `${col}/${id}`;
  try {
    const ref = doc(db, col, id);
    if (isNew) {
      await setDoc(ref, {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          ...(updateFields || data),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function dualDelete(col: string, id: string): Promise<void> {
  await persistOps([{ type: 'delete', collection: col, id }]);
  if (!hasFirebaseUser()) return;
  const path = `${col}/${id}`;
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSchoolConfig(config: SchoolConfig): Promise<void> {
  await persistOps([{ type: 'set', collection: 'schoolConfig', data: config }]);
  if (!hasFirebaseUser()) return;
  const path = 'schoolConfig/main';
  try {
    const ref = doc(db, 'schoolConfig', 'main');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...config,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...config,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Dynamic Classes
export async function saveSchoolClass(
  cls: SchoolClass,
  isNew: boolean,
): Promise<void> {
  const { id: _id, createdBy: _cb, ...updatable } = cls;
  await dualUpsert(
    'schoolClasses',
    cls.id,
    cls as unknown as Record<string, unknown>,
    isNew,
    updatable,
  );
}

export async function deleteSchoolClass(classId: string): Promise<void> {
  await dualDelete('schoolClasses', classId);
}

// Dynamic Subjects
export async function saveSchoolSubject(
  subj: SchoolSubject,
  isNew: boolean,
): Promise<void> {
  const { id: _id, createdBy: _cb, ...updatable } = subj;
  await dualUpsert(
    'schoolSubjects',
    subj.id,
    subj as unknown as Record<string, unknown>,
    isNew,
    updatable,
  );
}

export async function deleteSchoolSubject(subjectId: string): Promise<void> {
  await dualDelete('schoolSubjects', subjectId);
}

// Staff Positions & Tasks
export async function saveStaffPosition(
  pos: StaffPosition,
  isNew: boolean,
): Promise<void> {
  const { id: _id, createdBy: _cb, ...updatable } = pos;
  await dualUpsert(
    'staffPositions',
    pos.id,
    pos as unknown as Record<string, unknown>,
    isNew,
    updatable,
  );
}

export async function deleteStaffPosition(positionId: string): Promise<void> {
  await dualDelete('staffPositions', positionId);
}

export async function saveStaffTask(
  task: StaffTask,
  isNew: boolean,
): Promise<void> {
  const { id: _id, assignedBy: _ab, ...updatable } = task;
  await dualUpsert(
    'staffTasks',
    task.id,
    task as unknown as Record<string, unknown>,
    isNew,
    updatable,
  );
}

export async function updateStaffTaskStatus(
  task: StaffTask,
  status: StaffTask['status'],
  completionNotes?: string,
): Promise<void> {
  const updated: StaffTask = {
    ...task,
    status,
    completionNotes: completionNotes ?? task.completionNotes ?? '',
  };
  await dualUpsert(
    'staffTasks',
    task.id,
    updated as unknown as Record<string, unknown>,
    false,
    {
      status,
      completionNotes: updated.completionNotes,
    },
  );
}

export async function deleteStaffTask(taskId: string): Promise<void> {
  await dualDelete('staffTasks', taskId);
}

// Students
export async function upsertStudent(
  student: Omit<Student, 'createdBy'>,
  uid: string,
  isNew: boolean,
): Promise<void> {
  const fullData = { ...student, createdBy: uid };
  const { id: _id, ...updatable } = student;
  await dualUpsert('students', student.id, fullData, isNew, updatable);
}

export async function deleteStudent(studentId: string): Promise<void> {
  await dualDelete('students', studentId);
}

export async function importStudentsRoster(
  studentsToSave: Student[],
): Promise<void> {
  await persistOps(
    studentsToSave.map((s) => ({
      type: 'set',
      collection: 'students',
      id: s.id,
      data: s,
    })),
  );
  if (!hasFirebaseUser()) return;
  const path = 'students/importRoster';
  try {
    const chunkSize = 200;
    for (let i = 0; i < studentsToSave.length; i += chunkSize) {
      const chunk = studentsToSave.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const s of chunk) {
        batch.set(doc(db, 'students', s.id), {
          ...s,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markStudentDropout(
  student: Student,
  reason: string,
  dropoutDate: string,
): Promise<void> {
  const updatable = {
    status: 'inactive' as const,
    dropoutReason: reason.trim() || 'Dropped out',
    dropoutDate,
  };
  await dualUpsert(
    'students',
    student.id,
    { ...student, ...updatable },
    false,
    updatable,
  );
}

export async function reactivateStudent(
  student: Student,
  reactivatedDate: string,
): Promise<void> {
  const updatable = {
    status: 'active' as const,
    reactivatedDate,
  };
  await dualUpsert(
    'students',
    student.id,
    { ...student, ...updatable },
    false,
    updatable,
  );
}

// Teachers
export async function upsertTeacher(
  teacher: Omit<Teacher, 'createdBy'>,
  uid: string,
  isNew: boolean,
): Promise<void> {
  const fullData: Teacher = {
    ...teacher,
    inviteToken: teacher.inviteToken || generateInviteCode(),
    accessPin:
      teacher.accessPin || String(1000 + Math.floor(Math.random() * 9000)),
    createdBy: uid,
  };
  const { id: _id, ...updatable } = teacher;
  await dualUpsert(
    'teachers',
    teacher.id,
    fullData as unknown as Record<string, unknown>,
    isNew,
    updatable,
  );
}

export async function deleteTeacher(teacherId: string): Promise<void> {
  await dualDelete('teachers', teacherId);
}

export async function updateTeacherGoalProgress(
  teacherId: string,
  weeklyGoalProgress: number,
): Promise<void> {
  const clamped = Math.max(0, Math.min(100, weeklyGoalProgress));
  await persistOps([
    {
      type: 'patch',
      collection: 'teachers',
      id: teacherId,
      data: { weeklyGoalProgress: clamped },
    },
  ]);
  if (!hasFirebaseUser()) return;
  const path = `teachers/${teacherId}`;
  try {
    await updateDoc(doc(db, 'teachers', teacherId), {
      weeklyGoalProgress: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTeacherPin(
  teacherId: string,
  accessPin: string,
): Promise<void> {
  const clean = accessPin.trim();
  await persistOps([
    {
      type: 'patch',
      collection: 'teachers',
      id: teacherId,
      data: { accessPin: clean },
    },
  ]);
  if (!hasFirebaseUser()) return;
  const path = `teachers/${teacherId}`;
  try {
    await updateDoc(doc(db, 'teachers', teacherId), {
      accessPin: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Timetables
export async function saveTimetableSlot(
  slot: Omit<TimetableSlot, 'createdBy'>,
  uid: string,
  isNew: boolean,
): Promise<void> {
  const fullData = { ...slot, createdBy: uid };
  const { id: _id, ...updatable } = slot;
  await dualUpsert('timetables', slot.id, fullData, isNew, updatable);
}

export async function deleteTimetableSlot(slotId: string): Promise<void> {
  await dualDelete('timetables', slotId);
}

export async function saveGeneratedTimetable(
  newSlots: TimetableSlot[],
  replaceClasses: boolean,
  targetClasses: string[],
  existingSlots: TimetableSlot[],
): Promise<void> {
  const toDelete = replaceClasses
    ? existingSlots.filter((s) => targetClasses.includes(s.className))
    : [];

  const ops: WorkspaceMutationOp[] = [
    ...toDelete.map((s) => ({
      type: 'delete' as const,
      collection: 'timetables',
      id: s.id,
    })),
    ...newSlots.map((slot) => ({
      type: 'set' as const,
      collection: 'timetables',
      id: slot.id,
      data: slot,
    })),
  ];
  await persistOps(ops);

  if (!hasFirebaseUser()) return;
  const path = 'timetables/autoGenerate';
  try {
    const chunkSize = 200;
    for (let i = 0; i < toDelete.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const s of toDelete.slice(i, i + chunkSize)) {
        batch.delete(doc(db, 'timetables', s.id));
      }
      await batch.commit();
    }

    for (let i = 0; i < newSlots.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const slot of newSlots.slice(i, i + chunkSize)) {
        batch.set(doc(db, 'timetables', slot.id), {
          ...slot,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Lesson Plans
export async function saveLessonPlan(
  plan: LessonPlan,
  isNew: boolean,
): Promise<void> {
  await dualUpsert(
    'lessonPlans',
    plan.id,
    plan as unknown as Record<string, unknown>,
    isNew,
    {
      className: plan.className,
      subject: plan.subject,
      weekStartDate: plan.weekStartDate,
      unitTitle: plan.unitTitle,
      objectives: plan.objectives,
      activities: plan.activities,
      materialsNeeded: plan.materialsNeeded || '',
      status: plan.status,
    },
  );
}

export async function deleteLessonPlan(planId: string): Promise<void> {
  await dualDelete('lessonPlans', planId);
}

// Learning Materials
export async function saveLearningMaterial(
  material: LearningMaterial,
  isNew: boolean,
): Promise<void> {
  const { id: _id, uploadedByUid: _u, uploadedByName: _n, ...updatable } = material;
  await dualUpsert(
    'learningMaterials',
    material.id,
    material as unknown as Record<string, unknown>,
    isNew,
    updatable,
  );
}

export async function deleteLearningMaterial(materialId: string): Promise<void> {
  await dualDelete('learningMaterials', materialId);
}

// Password Reset Requests
export async function createPasswordResetRequest(
  req: PasswordResetRequest,
): Promise<void> {
  const payload = { ...req, status: 'Pending' as const };
  await dualUpsert('passwordResetRequests', req.id, payload, true);
}

export async function resolvePasswordResetRequest(reqId: string): Promise<void> {
  await persistOps([
    {
      type: 'patch',
      collection: 'passwordResetRequests',
      id: reqId,
      data: { status: 'Resolved' },
    },
  ]);
  if (!hasFirebaseUser()) return;
  const path = `passwordResetRequests/${reqId}`;
  try {
    await updateDoc(doc(db, 'passwordResetRequests', reqId), {
      status: 'Resolved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Teacher Attendance
export async function recordTeacherCheckIn(
  record: TeacherAttendance,
): Promise<void> {
  await dualUpsert(
    'teacherAttendance',
    record.id,
    record as unknown as Record<string, unknown>,
    true,
  );
}

export async function recordTeacherCheckOut(
  recordId: string,
  checkOutTime: string,
  note?: string,
): Promise<void> {
  const patch = {
    checkOutTime,
    ...(note !== undefined ? { note } : {}),
  };
  await persistOps([
    {
      type: 'patch',
      collection: 'teacherAttendance',
      id: recordId,
      data: patch,
    },
  ]);
  if (!hasFirebaseUser()) return;
  const path = `teacherAttendance/${recordId}`;
  try {
    await updateDoc(doc(db, 'teacherAttendance', recordId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Student Attendance
export async function saveStudentAttendanceBatch(
  entries: StudentAttendance[],
): Promise<void> {
  await persistOps(
    entries.map((entry) => ({
      type: 'set',
      collection: 'studentAttendance',
      id: entry.id,
      data: entry,
    })),
  );
  if (!hasFirebaseUser()) return;
  const path = 'studentAttendance';
  try {
    const batch = writeBatch(db);
    for (const entry of entries) {
      const ref = doc(db, 'studentAttendance', entry.id);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        batch.update(ref, {
          status: entry.status,
          teacherId: entry.teacherId || '',
          recordedByUid: entry.recordedByUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...entry,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Subject Configs & Grades + Automatic Report Card Meta Update
export async function saveSubjectConfig(config: SubjectConfig): Promise<void> {
  await dualUpsert(
    'subjectConfigs',
    config.id,
    config as unknown as Record<string, unknown>,
    false,
    {
      euMax: config.euMax,
      paMax: config.paMax,
      etMax: config.etMax,
      totalUnits: config.totalUnits,
      unitsCovered: config.unitsCovered,
      updatedByUid: config.updatedByUid,
    },
  );
}

export async function saveGradesBatch(records: GradeRecord[]): Promise<void> {
  await persistOps(
    records.map((rec) => ({
      type: 'set',
      collection: 'grades',
      id: rec.id,
      data: rec,
    })),
  );
  if (!hasFirebaseUser()) return;
  const path = 'grades';
  try {
    const batch = writeBatch(db);
    for (const rec of records) {
      const ref = doc(db, 'grades', rec.id);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        batch.update(ref, {
          euScore: rec.euScore,
          paScore: rec.paScore,
          etScore: rec.etScore,
          studentName: rec.studentName,
          className: rec.className,
          recordedByUid: rec.recordedByUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...rec,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveGradesAndAutoReportCards(
  records: GradeRecord[],
  allGrades: GradeRecord[],
  subjectConfigs: SubjectConfig[],
  existingReportMeta: ReportMeta[],
  schoolConfig: SchoolConfig,
  uid: string,
): Promise<void> {
  await saveGradesBatch(records);

  // Merge newly saved records into allGrades to recompute auto CAMIS ReportMeta
  const mergedMap = new Map<string, GradeRecord>();
  for (const g of allGrades) mergedMap.set(g.id, g);
  for (const g of records) mergedMap.set(g.id, g);
  const mergedGrades = Array.from(mergedMap.values());

  const touchedStudentIds = Array.from(new Set(records.map((r) => r.studentId)));
  const metaUpdates: ReportMeta[] = [];

  for (const studentId of touchedStudentIds) {
    const stuGrades = mergedGrades.filter((g) => g.studentId === studentId);
    const t1 = stuGrades.filter((g) => g.term === 'Term 1');
    const t2 = stuGrades.filter((g) => g.term === 'Term 2');

    const computeAvgPct = (list: GradeRecord[]): number | null => {
      if (list.length === 0) return null;
      let earned = 0;
      let maxSum = 0;
      for (const item of list) {
        const cfg = subjectConfigs.find(
          (c) =>
            c.className === item.className &&
            c.subject === item.subject &&
            c.term === item.term,
        );
        earned += item.euScore + item.paScore + item.etScore;
        maxSum += cfg ? cfg.euMax + cfg.paMax + cfg.etMax : 100;
      }
      return maxSum > 0 ? (earned / maxSum) * 100 : 0;
    };

    const pctT1 = computeAvgPct(t1);
    const pctT2 = computeAvgPct(t2);
    const pctOverall = computeAvgPct(stuGrades) ?? 0;

    const remarkFor = (pct: number | null): string => {
      if (pct === null) return 'Good';
      if (pct >= 80) return 'Excellent';
      if (pct >= 70) return 'Very Good';
      if (pct >= 50) return 'Good';
      return 'Needs Improvement';
    };

    const existing = existingReportMeta.find(
      (m) =>
        m.studentId === studentId &&
        m.academicYear === schoolConfig.academicYear,
    );

    metaUpdates.push({
      id: existing?.id || slugId(studentId, schoolConfig.academicYear),
      studentId,
      academicYear: schoolConfig.academicYear,
      term1Conduct: existing?.term1Conduct ?? 36,
      term2Conduct: existing?.term2Conduct ?? 36,
      term1Comment: remarkFor(pctT1),
      term2Comment: remarkFor(pctT2),
      annualComment: remarkFor(pctOverall),
      finalDecision: pctOverall >= 50 ? 'Promoted' : 'Pending',
      updatedByUid: uid,
    });
  }

  for (const meta of metaUpdates) {
    await saveReportMeta(meta);
  }
}

// Payments & Expenses
export async function savePaymentRecord(
  payment: PaymentRecord,
): Promise<void> {
  await dualUpsert(
    'payments',
    payment.id,
    payment as unknown as Record<string, unknown>,
    false,
    {
      amount: payment.amount,
      paidDate: payment.paidDate,
      paidMonthKey: payment.paidMonthKey,
      isLatePayment: payment.isLatePayment,
      paymentMethod: payment.paymentMethod,
      receiptNo: payment.receiptNo,
      parentName: payment.parentName || '',
      parentReceiptNo: payment.parentReceiptNo || '',
      recordedByUid: payment.recordedByUid,
    },
  );
}

export async function deletePaymentRecord(paymentId: string): Promise<void> {
  await dualDelete('payments', paymentId);
}

export async function saveExpenseRecord(
  expense: ExpenseRecord,
  isNew: boolean,
): Promise<void> {
  await dualUpsert(
    'expenses',
    expense.id,
    expense as unknown as Record<string, unknown>,
    isNew,
    {
      title: expense.title,
      category: expense.category,
      amount: expense.amount,
      monthKey: expense.monthKey,
      expenseDate: expense.expenseDate,
      notes: expense.notes || '',
      recordedByUid: expense.recordedByUid,
    },
  );
}

export async function deleteExpenseRecord(expenseId: string): Promise<void> {
  await dualDelete('expenses', expenseId);
}

// CAMIS Report Meta
export async function saveReportMeta(meta: ReportMeta): Promise<void> {
  await dualUpsert(
    'reportMeta',
    meta.id,
    meta as unknown as Record<string, unknown>,
    false,
    {
      term1Conduct: meta.term1Conduct,
      term2Conduct: meta.term2Conduct,
      term1Comment: meta.term1Comment || '',
      term2Comment: meta.term2Comment || '',
      annualComment: meta.annualComment || '',
      finalDecision: meta.finalDecision,
      updatedByUid: meta.updatedByUid,
    },
  );
}

// Weekly Staff Reports & AI General Executive Reports
export async function saveWeeklyReport(
  report: WeeklyStaffReport,
  isNew: boolean,
): Promise<void> {
  await dualUpsert(
    'weeklyReports',
    report.id,
    report as unknown as Record<string, unknown>,
    isNew,
    {
      weekStartDate: report.weekStartDate,
      accomplishments: report.accomplishments,
      challenges: report.challenges || '',
      nextWeekPlan: report.nextWeekPlan,
      attendanceHighlight: report.attendanceHighlight || '',
      submittedAt: report.submittedAt,
    },
  );
}

export async function deleteWeeklyReport(reportId: string): Promise<void> {
  await dualDelete('weeklyReports', reportId);
}

export async function saveAiGeneralReport(
  report: AiGeneralReport,
): Promise<void> {
  await dualUpsert(
    'aiGeneralReports',
    report.id,
    report as unknown as Record<string, unknown>,
    true,
  );
}

export async function deleteAiGeneralReport(reportId: string): Promise<void> {
  await dualDelete('aiGeneralReports', reportId);
}

// 5% Savings Room & Founder Transactions (Dan & Co-Founder Shyaka)
export async function saveSavingsTransaction(
  tx: SavingsTransaction,
  isNew: boolean,
): Promise<void> {
  const { id: _id, ...updatable } = tx;
  await dualUpsert(
    'savingsTransactions',
    tx.id,
    tx as unknown as Record<string, unknown>,
    isNew,
    updatable,
  );
}

export async function deleteSavingsTransaction(txId: string): Promise<void> {
  await dualDelete('savingsTransactions', txId);
}

export async function saveFounderTransaction(
  tx: FounderTransaction,
  isNew: boolean,
): Promise<void> {
  const { id: _id, ...updatable } = tx;
  await dualUpsert(
    'founderTransactions',
    tx.id,
    tx as unknown as Record<string, unknown>,
    isNew,
    updatable,
  );
}

export async function deleteFounderTransaction(txId: string): Promise<void> {
  await dualDelete('founderTransactions', txId);
}

// Student Conduct / Discipline & AI Success Stories
export async function saveConductRecord(
  rec: ConductRecord,
  existingReportMeta: ReportMeta[],
  academicYear: string,
): Promise<void> {
  await dualUpsert(
    'conductRecords',
    rec.id,
    rec as unknown as Record<string, unknown>,
    true,
  );

  // Sync conduct adjustment directly to CAMIS ReportMeta
  const metaId = slugId(rec.studentId, academicYear);
  const currentMeta = existingReportMeta.find((m) => m.id === metaId) || {
    id: metaId,
    studentId: rec.studentId,
    academicYear,
    term1Conduct: 36,
    term2Conduct: 36,
    term1Comment: 'Good',
    term2Comment: 'Very Good',
    annualComment: 'Very Good',
    finalDecision: 'Promoted' as const,
    updatedByUid: rec.recordedByUid,
  };

  const clamp40 = (v: number) => Math.max(0, Math.min(40, v));
  const updatedMeta: ReportMeta =
    rec.term === 'Term 2'
      ? {
          ...currentMeta,
          term2Conduct: clamp40(currentMeta.term2Conduct + rec.pointsDelta),
          updatedByUid: rec.recordedByUid,
        }
      : {
          ...currentMeta,
          term1Conduct: clamp40(currentMeta.term1Conduct + rec.pointsDelta),
          updatedByUid: rec.recordedByUid,
        };

  await saveReportMeta(updatedMeta);
}

export async function deleteConductRecord(recordId: string): Promise<void> {
  await dualDelete('conductRecords', recordId);
}

export async function saveSuccessStory(story: SuccessStory): Promise<void> {
  await dualUpsert(
    'successStories',
    story.id,
    story as unknown as Record<string, unknown>,
    true,
  );
}

export async function deleteSuccessStory(storyId: string): Promise<void> {
  await dualDelete('successStories', storyId);
}

export async function findTeacherByEmail(email: string): Promise<Teacher | null> {
  if (!hasFirebaseUser()) return null;
  const path = 'teachers';
  try {
    const q = query(
      collection(db, 'teachers'),
      where('email', '==', email),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data() as Teacher;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function importAttachedStudentsAndSampleTeacher(
  uid: string,
  defaultMonthlyFee = 25000,
  registeredMonth = getCurrentMonthKey(),
): Promise<{ studentCount: number }> {
  const roster = csvRowsToStudents(
    ATTACHED_REGISTERED_STUDENTS,
    uid,
    defaultMonthlyFee,
    registeredMonth,
  );

  const sampleTeacher: Teacher = {
    id: 'tch_sample_mugisha',
    fullName: 'Mugisha Jean Pierre (Sample Teacher)',
    email: 'mugisha.pierre@igisubizoacademy.rw',
    username: 'mugisha',
    phone: '0788412210',
    positionTitle: 'Senior Primary Teacher',
    responsibilities: [
      'Deliver Mathematics & SET lessons for P2B, P4A, and P4B',
      'Record daily attendance and submit Friday weekly reports',
    ],
    assignedClasses: ['P2B', 'P4A', 'P4B'],
    assignedSubjects: ['Mathematics', 'English', 'Kinyarwanda', 'SET', 'SST'],
    weeklyGoal:
      'Complete Unit 3 Multiplication & Reading Fluency for P2B, P4A, and P4B',
    weeklyGoalProgress: 65,
    inviteToken: generateInviteCode(),
    accessPin: '4821',
    status: 'active',
    createdBy: uid,
  };

  const sampleLessonPlan: LessonPlan = {
    id: slugId('lp', sampleTeacher.id, 'P4A', 'Mathematics'),
    teacherId: sampleTeacher.id,
    teacherName: sampleTeacher.fullName,
    className: 'P4A',
    subject: 'Mathematics',
    weekStartDate: getTodayDateStr(),
    unitTitle: 'Unit 3: Multi-digit Multiplication & Division',
    objectives:
      'Learners solve 2-digit by 2-digit multiplication problems and check answers using estimation.',
    activities:
      'Warm-up mental math (10 min), worked examples on board (15 min), group worksheet practice (15 min).',
    materialsNeeded: 'Mathematics P4 Learner Book, Chalkboard, Practice Cards',
    status: 'Submitted',
    recordedByUid: uid,
  };

  await persistOps([
    {
      type: 'set',
      collection: 'teachers',
      id: sampleTeacher.id,
      data: sampleTeacher,
    },
    ...roster.map((s) => ({
      type: 'set' as const,
      collection: 'students',
      id: s.id,
      data: s,
    })),
    {
      type: 'set',
      collection: 'lessonPlans',
      id: sampleLessonPlan.id,
      data: sampleLessonPlan,
    },
  ]);

  if (!hasFirebaseUser()) {
    return { studentCount: roster.length };
  }

  const path = 'importAttachedStudentsAndSampleTeacher';
  try {
    const batch1 = writeBatch(db);
    batch1.set(doc(db, 'teachers', sampleTeacher.id), {
      ...sampleTeacher,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const s of roster) {
      batch1.set(doc(db, 'students', s.id), {
        ...s,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();

    const batch2 = writeBatch(db);
    batch2.set(doc(db, 'lessonPlans', sampleLessonPlan.id), {
      ...sampleLessonPlan,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch2.commit();
    return { studentCount: roster.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedSampleSchoolData(uid: string): Promise<void> {
  const teachers: Teacher[] = [
    {
      id: 'tch_sample_mugisha',
      fullName: 'Mugisha Jean Pierre (Sample Teacher)',
      email: 'mugisha.pierre@igisubizoacademy.rw',
      username: 'mugisha',
      phone: '0788412210',
      positionTitle: 'Senior Mathematics & SET Teacher',
      responsibilities: [
        'Teach Mathematics & SET across P2B, P4A, and P4B',
        'Conduct weekly unit assessments and mark CAMIS registers',
      ],
      assignedClasses: ['P2B', 'P4A', 'P4B'],
      assignedSubjects: ['Mathematics', 'SET'],
      weeklyGoal:
        'Complete Multiplication & Science Lab units across P2B, P4A, and P4B',
      weeklyGoalProgress: 78,
      inviteToken: 'IGISUBIZO1',
      accessPin: '4821',
      status: 'active',
      createdBy: uid,
    },
    {
      id: 'tch_mukamana',
      fullName: 'Mukamana Aline',
      email: 'mukamana.aline@igisubizoacademy.rw',
      username: 'aline',
      phone: '0788455219',
      positionTitle: 'Languages Teacher (English & Kinyarwanda)',
      responsibilities: [
        'Lead literacy & reading fluency sessions',
        'Submit weekly lesson plans and conduct progress logs',
      ],
      assignedClasses: ['P2B', 'P4A', 'P4B'],
      assignedSubjects: ['English', 'Kinyarwanda'],
      weeklyGoal: 'Complete Reading Comprehension Unit 5 & Oral Fluency',
      weeklyGoalProgress: 76,
      inviteToken: 'IGISUBIZO2',
      accessPin: '3519',
      status: 'active',
      createdBy: uid,
    },
    {
      id: 'tch_habimana',
      fullName: 'Habimana Emmanuel',
      email: 'habimana.emmanuel@igisubizoacademy.rw',
      username: 'habimana',
      phone: '0788612890',
      positionTitle: 'Social Studies & Discipline Patron',
      responsibilities: [
        'Teach SST and coordinate student conduct & discipline mentorship',
      ],
      assignedClasses: ['P2B', 'P4A', 'P4B'],
      assignedSubjects: ['SST'],
      weeklyGoal: 'Finish Karongi District Geography & Community History',
      weeklyGoalProgress: 68,
      inviteToken: 'IGISUBIZO3',
      accessPin: '7204',
      status: 'active',
      createdBy: uid,
    },
  ];

  const students = csvRowsToStudents(
    ATTACHED_REGISTERED_STUDENTS,
    uid,
    DEFAULT_SCHOOL_CONFIG.defaultMonthlyFee,
    '2026-12',
  );

  const defaultClasses: SchoolClass[] = [
    'P1A',
    'P1B',
    'P2A',
    'P2B',
    'P3A',
    'P3B',
    'P4A',
    'P4B',
    'P5A',
    'P5B',
    'P6A',
    'P6B',
  ].map((name) => ({
    id: slugId('cls', name),
    name,
    level: 'Primary',
    section: name.slice(-1),
    createdBy: uid,
  }));

  const defaultSubjects: SchoolSubject[] = [
    { id: 'subj_math', name: 'Mathematics', code: 'MATH', createdBy: uid },
    { id: 'subj_eng', name: 'English', code: 'ENG', createdBy: uid },
    { id: 'subj_kin', name: 'Kinyarwanda', code: 'KIN', createdBy: uid },
    { id: 'subj_set', name: 'SET', code: 'SET', createdBy: uid },
    { id: 'subj_sst', name: 'SST', code: 'SST', createdBy: uid },
  ];

  const timetable: TimetableSlot[] = [
    {
      id: 'tt_mon_p4a_1',
      dayOfWeek: 'Monday',
      startTime: '08:00',
      endTime: '08:45',
      className: 'P4A',
      subject: 'Mathematics',
      teacherId: 'tch_sample_mugisha',
      teacherName: 'Mugisha Jean Pierre (Sample Teacher)',
      room: 'Room P4A',
      createdBy: uid,
    },
    {
      id: 'tt_mon_p4b_1',
      dayOfWeek: 'Monday',
      startTime: '08:45',
      endTime: '09:30',
      className: 'P4B',
      subject: 'English',
      teacherId: 'tch_mukamana',
      teacherName: 'Mukamana Aline',
      room: 'Room P4B',
      createdBy: uid,
    },
    {
      id: 'tt_tue_p2b_1',
      dayOfWeek: 'Tuesday',
      startTime: '08:00',
      endTime: '08:45',
      className: 'P2B',
      subject: 'SET',
      teacherId: 'tch_sample_mugisha',
      teacherName: 'Mugisha Jean Pierre (Sample Teacher)',
      room: 'Room P2B',
      createdBy: uid,
    },
    {
      id: 'tt_wed_p4a_1',
      dayOfWeek: 'Wednesday',
      startTime: '09:50',
      endTime: '10:35',
      className: 'P4A',
      subject: 'SST',
      teacherId: 'tch_habimana',
      teacherName: 'Habimana Emmanuel',
      room: 'Room P4A',
      createdBy: uid,
    },
    {
      id: 'tt_thu_p4b_1',
      dayOfWeek: 'Thursday',
      startTime: '08:00',
      endTime: '08:45',
      className: 'P4B',
      subject: 'Kinyarwanda',
      teacherId: 'tch_mukamana',
      teacherName: 'Mukamana Aline',
      room: 'Room P4B',
      createdBy: uid,
    },
  ];

  const subjectConfigs: SubjectConfig[] = [
    {
      id: slugId('P4A', 'Mathematics', 'Term 1'),
      className: 'P4A',
      subject: 'Mathematics',
      term: 'Term 1',
      euMax: 30,
      paMax: 20,
      etMax: 50,
      totalUnits: 12,
      unitsCovered: 8,
      updatedByUid: uid,
    },
    {
      id: slugId('P4A', 'English', 'Term 1'),
      className: 'P4A',
      subject: 'English',
      term: 'Term 1',
      euMax: 30,
      paMax: 20,
      etMax: 50,
      totalUnits: 10,
      unitsCovered: 7,
      updatedByUid: uid,
    },
    {
      id: slugId('P4A', 'Kinyarwanda', 'Term 1'),
      className: 'P4A',
      subject: 'Kinyarwanda',
      term: 'Term 1',
      euMax: 30,
      paMax: 20,
      etMax: 50,
      totalUnits: 10,
      unitsCovered: 8,
      updatedByUid: uid,
    },
    {
      id: slugId('P4A', 'SET', 'Term 1'),
      className: 'P4A',
      subject: 'SET',
      term: 'Term 1',
      euMax: 30,
      paMax: 20,
      etMax: 50,
      totalUnits: 11,
      unitsCovered: 6,
      updatedByUid: uid,
    },
    {
      id: slugId('P4A', 'SST', 'Term 1'),
      className: 'P4A',
      subject: 'SST',
      term: 'Term 1',
      euMax: 30,
      paMax: 20,
      etMax: 50,
      totalUnits: 9,
      unitsCovered: 6,
      updatedByUid: uid,
    },
    {
      id: slugId('P4B', 'Mathematics', 'Term 1'),
      className: 'P4B',
      subject: 'Mathematics',
      term: 'Term 1',
      euMax: 30,
      paMax: 20,
      etMax: 50,
      totalUnits: 12,
      unitsCovered: 7,
      updatedByUid: uid,
    },
    {
      id: slugId('P2B', 'Mathematics', 'Term 1'),
      className: 'P2B',
      subject: 'Mathematics',
      term: 'Term 1',
      euMax: 30,
      paMax: 20,
      etMax: 50,
      totalUnits: 10,
      unitsCovered: 7,
      updatedByUid: uid,
    },
  ];

  const firstP4A = students.find((s) => s.className === 'P4A')!;
  const secondP4A = students.filter((s) => s.className === 'P4A')[1]!;
  const firstP4B = students.find((s) => s.className === 'P4B')!;
  const firstP2B = students.find((s) => s.className === 'P2B')!;

  const grades: GradeRecord[] = [
    {
      id: slugId(firstP4A.id, 'Mathematics', 'Term 1'),
      studentId: firstP4A.id,
      studentName: firstP4A.fullName,
      className: firstP4A.className,
      subject: 'Mathematics',
      term: 'Term 1',
      euScore: 26,
      paScore: 17,
      etScore: 42,
      recordedByUid: uid,
    },
    {
      id: slugId(firstP4A.id, 'English', 'Term 1'),
      studentId: firstP4A.id,
      studentName: firstP4A.fullName,
      className: firstP4A.className,
      subject: 'English',
      term: 'Term 1',
      euScore: 24,
      paScore: 16,
      etScore: 39,
      recordedByUid: uid,
    },
    {
      id: slugId(firstP4A.id, 'Kinyarwanda', 'Term 1'),
      studentId: firstP4A.id,
      studentName: firstP4A.fullName,
      className: firstP4A.className,
      subject: 'Kinyarwanda',
      term: 'Term 1',
      euScore: 27,
      paScore: 18,
      etScore: 44,
      recordedByUid: uid,
    },
    {
      id: slugId(firstP4A.id, 'SET', 'Term 1'),
      studentId: firstP4A.id,
      studentName: firstP4A.fullName,
      className: firstP4A.className,
      subject: 'SET',
      term: 'Term 1',
      euScore: 25,
      paScore: 17,
      etScore: 41,
      recordedByUid: uid,
    },
    {
      id: slugId(firstP4A.id, 'SST', 'Term 1'),
      studentId: firstP4A.id,
      studentName: firstP4A.fullName,
      className: firstP4A.className,
      subject: 'SST',
      term: 'Term 1',
      euScore: 23,
      paScore: 16,
      etScore: 40,
      recordedByUid: uid,
    },
    {
      id: slugId(secondP4A.id, 'Mathematics', 'Term 1'),
      studentId: secondP4A.id,
      studentName: secondP4A.fullName,
      className: secondP4A.className,
      subject: 'Mathematics',
      term: 'Term 1',
      euScore: 24,
      paScore: 16,
      etScore: 38,
      recordedByUid: uid,
    },
    {
      id: slugId(firstP4B.id, 'Mathematics', 'Term 1'),
      studentId: firstP4B.id,
      studentName: firstP4B.fullName,
      className: firstP4B.className,
      subject: 'Mathematics',
      term: 'Term 1',
      euScore: 27,
      paScore: 17,
      etScore: 43,
      recordedByUid: uid,
    },
    {
      id: slugId(firstP2B.id, 'Mathematics', 'Term 1'),
      studentId: firstP2B.id,
      studentName: firstP2B.fullName,
      className: firstP2B.className,
      subject: 'Mathematics',
      term: 'Term 1',
      euScore: 25,
      paScore: 18,
      etScore: 41,
      recordedByUid: uid,
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: `${firstP4A.id}_2026-12`,
      studentId: firstP4A.id,
      studentName: firstP4A.fullName,
      className: firstP4A.className,
      monthKey: '2026-12',
      amount: 25000,
      paidDate: '2026-12-04',
      paidMonthKey: '2026-12',
      isLatePayment: false,
      paymentMethod: 'Mobile Money',
      receiptNo: 'IG-202612-001',
      parentName: firstP4A.parentName || '',
      recordedByUid: uid,
    },
    {
      id: `${firstP4B.id}_2026-12`,
      studentId: firstP4B.id,
      studentName: firstP4B.fullName,
      className: firstP4B.className,
      monthKey: '2026-12',
      amount: 25000,
      paidDate: '2026-12-05',
      paidMonthKey: '2026-12',
      isLatePayment: false,
      paymentMethod: 'Bank Transfer',
      receiptNo: 'IG-202612-002',
      parentName: firstP4B.parentName || '',
      recordedByUid: uid,
    },
    {
      id: `${firstP2B.id}_2026-11`,
      studentId: firstP2B.id,
      studentName: firstP2B.fullName,
      className: firstP2B.className,
      monthKey: '2026-11',
      amount: 25000,
      paidDate: '2026-12-06',
      paidMonthKey: '2026-12',
      isLatePayment: true,
      paymentMethod: 'Cash',
      receiptNo: 'IG-202611-L01',
      parentName: firstP2B.parentName || '',
      recordedByUid: uid,
    },
  ];

  const expenses: ExpenseRecord[] = [
    {
      id: 'exp_2026_12_salaries',
      title: 'December Teaching Staff Payroll',
      category: 'Salaries',
      amount: 20000,
      monthKey: '2026-12',
      expenseDate: '2026-12-02',
      notes: 'Monthly allowance installment',
      recordedByUid: uid,
    },
    {
      id: 'exp_2026_12_supplies',
      title: 'Chalk, Exercise Books & Lab Kits',
      category: 'Supplies',
      amount: 10000,
      monthKey: '2026-12',
      expenseDate: '2026-12-05',
      notes: 'Term 1 classroom supplies',
      recordedByUid: uid,
    },
  ];

  const sampleLessonPlan: LessonPlan = {
    id: slugId('lp', 'tch_sample_mugisha', 'P4A', 'Mathematics'),
    teacherId: 'tch_sample_mugisha',
    teacherName: 'Mugisha Jean Pierre (Sample Teacher)',
    className: 'P4A',
    subject: 'Mathematics',
    weekStartDate: getTodayDateStr(),
    unitTitle: 'Unit 3: Multi-digit Multiplication & Division',
    objectives: 'Learners solve 2-digit multiplication word problems accurately.',
    activities: 'Mental warm-up, chalkboard demonstration, group exercises.',
    materialsNeeded: 'REB P4 Mathematics Textbook, Chalkboard',
    status: 'Submitted',
    recordedByUid: uid,
  };

  const sampleReportMeta: ReportMeta = {
    id: slugId(firstP4A.id, '2026-2027'),
    studentId: firstP4A.id,
    academicYear: '2026-2027',
    term1Conduct: 38,
    term2Conduct: 39,
    term1Comment: 'Very Good',
    term2Comment: 'Excellent',
    annualComment: 'Very Good',
    finalDecision: 'Promoted',
    updatedByUid: uid,
  };

  const sampleWeeklyReport: WeeklyStaffReport = {
    id: slugId('wr', 'tch_sample_mugisha', '2026-12-07'),
    teacherId: 'tch_sample_mugisha',
    teacherName: 'Mugisha Jean Pierre (Sample Teacher)',
    positionTitle: 'Senior Mathematics & SET Teacher',
    weekStartDate: getTodayDateStr(),
    accomplishments:
      'Completed Unit 3 Multiplication in P4A & P4B with 85% homework completion and conducted SET water filtration lab in P2B.',
    challenges: 'Need 10 extra P4A graph notebooks for next week geometry unit.',
    nextWeekPlan:
      'Introduce division word problems and review mid-unit quiz results with lower-scoring learners.',
    attendanceHighlight: '96% attendance in P4A, 94% in P4B.',
    submittedAt: new Date().toISOString(),
    recordedByUid: uid,
  };

  const sampleTask: StaffTask = {
    id: 'task_sample_p4_quiz',
    title: 'Prepare P4A & P4B Mid-Term Mathematics Assessment',
    description:
      'Compile EU & PA question papers and update CAMIS grade sheets by Friday.',
    assignedToTeacherId: 'tch_sample_mugisha',
    assignedToName: 'Mugisha Jean Pierre (Sample Teacher)',
    assignedBy: uid,
    dueDate: getTodayDateStr(),
    priority: 'High',
    status: 'In Progress',
  };

  await persistOps([
    { type: 'set', collection: 'schoolConfig', data: DEFAULT_SCHOOL_CONFIG },
    ...defaultClasses.map((c) => ({
      type: 'set' as const,
      collection: 'schoolClasses',
      id: c.id,
      data: c,
    })),
    ...defaultSubjects.map((s) => ({
      type: 'set' as const,
      collection: 'schoolSubjects',
      id: s.id,
      data: s,
    })),
    ...teachers.map((t) => ({
      type: 'set' as const,
      collection: 'teachers',
      id: t.id,
      data: t,
    })),
    ...students.map((s) => ({
      type: 'set' as const,
      collection: 'students',
      id: s.id,
      data: s,
    })),
    ...timetable.map((slot) => ({
      type: 'set' as const,
      collection: 'timetables',
      id: slot.id,
      data: slot,
    })),
    ...subjectConfigs.map((cfg) => ({
      type: 'set' as const,
      collection: 'subjectConfigs',
      id: cfg.id,
      data: cfg,
    })),
    ...grades.map((g) => ({
      type: 'set' as const,
      collection: 'grades',
      id: g.id,
      data: g,
    })),
    ...payments.map((p) => ({
      type: 'set' as const,
      collection: 'payments',
      id: p.id,
      data: p,
    })),
    ...expenses.map((ex) => ({
      type: 'set' as const,
      collection: 'expenses',
      id: ex.id,
      data: ex,
    })),
    {
      type: 'set',
      collection: 'lessonPlans',
      id: sampleLessonPlan.id,
      data: sampleLessonPlan,
    },
    {
      type: 'set',
      collection: 'reportMeta',
      id: sampleReportMeta.id,
      data: sampleReportMeta,
    },
    {
      type: 'set',
      collection: 'weeklyReports',
      id: sampleWeeklyReport.id,
      data: sampleWeeklyReport,
    },
    {
      type: 'set',
      collection: 'staffTasks',
      id: sampleTask.id,
      data: sampleTask,
    },
  ]);

  if (!hasFirebaseUser()) return;

  const path = 'seedSampleSchoolData';
  try {
    const batch1 = writeBatch(db);
    batch1.set(doc(db, 'schoolConfig', 'main'), {
      ...DEFAULT_SCHOOL_CONFIG,
      updatedAt: serverTimestamp(),
    });
    for (const c of defaultClasses) {
      batch1.set(doc(db, 'schoolClasses', c.id), {
        ...c,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const s of defaultSubjects) {
      batch1.set(doc(db, 'schoolSubjects', s.id), {
        ...s,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const t of teachers) {
      batch1.set(doc(db, 'teachers', t.id), {
        ...t,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const s of students) {
      batch1.set(doc(db, 'students', s.id), {
        ...s,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();

    const batch2 = writeBatch(db);
    for (const slot of timetable) {
      batch2.set(doc(db, 'timetables', slot.id), {
        ...slot,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const cfg of subjectConfigs) {
      batch2.set(doc(db, 'subjectConfigs', cfg.id), {
        ...cfg,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const g of grades) {
      batch2.set(doc(db, 'grades', g.id), {
        ...g,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const p of payments) {
      batch2.set(doc(db, 'payments', p.id), {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const ex of expenses) {
      batch2.set(doc(db, 'expenses', ex.id), {
        ...ex,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch2.set(doc(db, 'lessonPlans', sampleLessonPlan.id), {
      ...sampleLessonPlan,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'reportMeta', sampleReportMeta.id), {
      ...sampleReportMeta,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'weeklyReports', sampleWeeklyReport.id), {
      ...sampleWeeklyReport,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'staffTasks', sampleTask.id), {
      ...sampleTask,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
