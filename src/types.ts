export const SUBJECTS = [
  'Mathematics',
  'English',
  'Kinyarwanda',
  'SET',
  'SST',
] as const;

export type SubjectName = string;

export const MATERIAL_SUBJECTS = [...SUBJECTS, 'General'] as const;
export type MaterialSubjectName = string;

export const CLASSES = [
  'N1',
  'N2',
  'N3',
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
  'P1',
  'P2',
  'P3',
  'P4',
  'P5',
  'P6',
  'S1',
  'S2',
  'S3',
  'S4',
  'S5',
  'S6',
] as const;

export const TERMS = ['Term 1', 'Term 2', 'Term 3'] as const;
export type TermName = (typeof TERMS)[number];

export const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const EXPENSE_CATEGORIES = [
  'Salaries',
  'Utilities',
  'Supplies',
  'Maintenance',
  'Meals',
  'Other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const PAYMENT_METHODS = ['Cash', 'Mobile Money', 'Bank Transfer'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface MonthOption {
  key: string; // YYYY-MM
  label: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function generatePaymentMonths(): MonthOption[] {
  const list: MonthOption[] = [];
  list.push({ key: '2026-11', label: 'November 2026' });
  for (let year = 2026; year <= 2030; year++) {
    const startMonth = year === 2026 ? 12 : 1;
    const endMonth = 12;
    for (let m = startMonth; m <= endMonth; m++) {
      const mm = String(m).padStart(2, '0');
      list.push({
        key: `${year}-${mm}`,
        label: `${MONTH_NAMES[m - 1]} ${year}`,
      });
    }
  }
  return list;
}

export const PAYMENT_MONTHS: MonthOption[] = generatePaymentMonths();

export function getMonthLabel(monthKey: string): string {
  const found = PAYMENT_MONTHS.find((m) => m.key === monthKey);
  if (found) return found.label;
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  if (!Number.isNaN(idx) && MONTH_NAMES[idx]) {
    return `${MONTH_NAMES[idx]} ${y}`;
  }
  return monthKey;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const key = `${y}-${m}`;
  if (key < '2026-11') return '2026-12';
  if (key > '2030-12') return '2030-12';
  return key;
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function slugId(...parts: string[]): string {
  return parts
    .map((p) => p.trim().replace(/[^a-zA-Z0-9_-]/g, '_'))
    .join('_')
    .slice(0, 120);
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function formatRWF(amount: number): string {
  return `RWF ${Math.round(amount).toLocaleString('en-US')}`;
}

export interface CamisGradeResult {
  letter: 'A' | 'B' | 'C' | 'D' | 'E' | 'S' | 'F';
  value: number;
}

export function computeCamisGrade(percentage: number): CamisGradeResult {
  if (percentage >= 80) return { letter: 'A', value: 6 };
  if (percentage >= 75) return { letter: 'B', value: 5 };
  if (percentage >= 70) return { letter: 'C', value: 4 };
  if (percentage >= 65) return { letter: 'D', value: 3 };
  if (percentage >= 60) return { letter: 'E', value: 2 };
  if (percentage >= 50) return { letter: 'S', value: 1 };
  return { letter: 'F', value: 0 };
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'teacher';
  teacherId?: string;
}

export interface SchoolConfig {
  schoolName: string;
  schoolCode: string;
  district: string;
  email?: string;
  phone?: string;
  headteacher: string;
  academicYear: string;
  currentTerm: TermName;
  defaultMonthlyFee: number;
  weeklySchoolGoal: string;
  weeklyGoalProgress: number;
}

export interface SchoolClass {
  id: string;
  name: string;
  level: 'Nursery' | 'Primary' | 'Secondary';
  section?: string;
  createdBy: string;
}

export interface SchoolSubject {
  id: string;
  name: string;
  code?: string;
  createdBy: string;
}

export interface StaffPosition {
  id: string;
  title: string;
  responsibilities: string;
  permissions: string[];
  createdBy: string;
}

export interface StaffTask {
  id: string;
  title: string;
  description: string;
  assignedToTeacherId: string;
  assignedToName: string;
  assignedBy: string;
  dueDate: string;
  priority: 'Normal' | 'High';
  status: 'Pending' | 'In Progress' | 'Completed';
  completionNotes?: string;
}

export interface Teacher {
  id: string;
  fullName: string;
  email: string;
  username?: string;
  phone?: string;
  positionTitle?: string;
  responsibilities?: string[];
  assignedClasses: string[];
  assignedSubjects: SubjectName[];
  weeklyGoal: string;
  weeklyGoalProgress: number;
  inviteToken?: string;
  accessPin?: string;
  status: 'active' | 'inactive';
  createdBy: string;
}

export interface Student {
  id: string;
  fullName: string;
  uniqueIdentifier: string;
  className: string;
  gender: 'M' | 'F';
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string;
  monthlyFee: number;
  registeredMonth: string;
  status: 'active' | 'inactive';
  dropoutReason?: string;
  dropoutDate?: string;
  reactivatedDate?: string;
  createdBy: string;
}

export interface TimetableSlot {
  id: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  className: string;
  subject: SubjectName;
  teacherId: string;
  teacherName: string;
  room?: string;
  createdBy: string;
}

export interface LessonPlan {
  id: string;
  teacherId: string;
  teacherName: string;
  className: string;
  subject: SubjectName;
  weekStartDate: string;
  unitTitle: string;
  objectives: string;
  activities: string;
  materialsNeeded?: string;
  status: 'Draft' | 'Submitted' | 'Approved';
  recordedByUid: string;
}

export interface LearningMaterial {
  id: string;
  title: string;
  description?: string;
  subject: MaterialSubjectName;
  className: string;
  materialType: 'Textbook' | 'Notes' | 'Worksheet' | 'Online Link';
  storageType: 'Google Drive' | 'External Link';
  fileUrl: string;
  driveFileId?: string;
  fileName?: string;
  fileSizeLabel?: string;
  driveAccount?: string;
  uploadedByUid: string;
  uploadedByName: string;
}

export interface PasswordResetRequest {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string;
  reason?: string;
  status: 'Pending' | 'Resolved';
  requestedByUid: string;
}

export interface TeacherAttendance {
  id: string;
  teacherId: string;
  teacherName: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string;
  status: 'Present' | 'Late';
  note?: string;
  recordedByUid: string;
}

export interface StudentAttendance {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  date: string;
  monthKey: string;
  status: 'Present' | 'Absent' | 'Late';
  teacherId?: string;
  recordedByUid: string;
}

export interface SubjectConfig {
  id: string;
  className: string;
  subject: SubjectName;
  term: TermName;
  euMax: number;
  paMax: number;
  etMax: number;
  totalUnits: number;
  unitsCovered: number;
  updatedByUid: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  subject: SubjectName;
  term: TermName;
  euScore: number;
  paScore: number;
  etScore: number;
  recordedByUid: string;
}

export interface PaymentRecord {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  monthKey: string;
  amount: number;
  paidDate: string;
  paidMonthKey: string;
  isLatePayment: boolean;
  paymentMethod: PaymentMethod;
  receiptNo: string;
  parentName?: string;
  parentReceiptNo?: string;
  recordedByUid: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  monthKey: string;
  expenseDate: string;
  notes?: string;
  recordedByUid: string;
}

export interface ReportMeta {
  id: string;
  studentId: string;
  academicYear: string;
  term1Conduct: number;
  term2Conduct: number;
  term1Comment?: string;
  term2Comment?: string;
  annualComment?: string;
  finalDecision: 'Promoted' | 'Repeat' | 'Pending';
  updatedByUid: string;
}

export interface WeeklyStaffReport {
  id: string;
  teacherId: string;
  teacherName: string;
  positionTitle?: string;
  weekStartDate: string;
  accomplishments: string;
  challenges?: string;
  nextWeekPlan: string;
  attendanceHighlight?: string;
  submittedAt: string;
  recordedByUid: string;
}

export interface AiGeneralReport {
  id: string;
  weekLabel: string;
  summaryText: string;
  reportCount: number;
  generatedBy: string;
  generatedAt: string;
}

export interface SavingsTransaction {
  id: string;
  monthKey: string;
  txType: 'Auto 5% Allocation' | 'Deposit' | 'Withdrawal';
  amount: number;
  txDate: string;
  referenceNo: string;
  notes?: string;
  recordedByUid: string;
}

export interface FounderTransaction {
  id: string;
  monthKey: string;
  founder: 'Dan' | 'Shyaka';
  txType: 'Profit Distribution' | 'Advance' | 'Reimbursement';
  amount: number;
  txDate: string;
  paymentMethod: PaymentMethod;
  referenceNo: string;
  notes?: string;
  recordedByUid: string;
}

export interface ConductRecord {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  term: TermName;
  category: 'Commendation' | 'Discipline' | 'Counseling';
  title: string;
  notes: string;
  pointsDelta: number;
  recordDate: string;
  recordedByName: string;
  recordedByUid: string;
}

export interface SuccessStory {
  id: string;
  studentId?: string;
  studentName: string;
  className?: string;
  title: string;
  storyText: string;
  highlights?: string;
  tone: string;
  generatedAt: string;
  recordedByUid: string;
}
