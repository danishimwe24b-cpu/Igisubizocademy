import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAILS,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogleWithDrive,
} from './firebase';
import {
  AiGeneralReport,
  CLASSES,
  ConductRecord,
  ExpenseRecord,
  FounderTransaction,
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
  SUBJECTS,
  SuccessStory,
  Teacher,
  TeacherAttendance,
  TimetableSlot,
  WeeklyStaffReport,
} from './types';
import {
  createPasswordResetRequest,
  DEFAULT_SCHOOL_CONFIG,
  findTeacherByEmail,
  seedSampleSchoolData,
  subscribeLocalWorkspaceChanges,
} from './services/schoolData';
import {
  AuthStatusResponse,
  changeCredentialPassword,
  claimAdminCredentials,
  CredentialUser,
  fetchAuthStatus,
  fetchWorkspaceSnapshot,
  loginWithCredentials,
  setApiSessionToken,
} from './services/apiClient';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { DashboardView } from './components/DashboardView';
import { AdminRoomView } from './components/AdminRoomView';
import { TeacherPortalView } from './components/TeacherPortalView';
import { FinanceFoundersView } from './components/FinanceFoundersView';
import { PaymentRecordView } from './components/PaymentRecordView';
import { ProgressDisciplineView } from './components/ProgressDisciplineView';
import { DropoutRegistryView } from './components/DropoutRegistryView';
import { CamisReportView } from './components/CamisReportView';

type NavTab =
  | 'dashboard'
  | 'admin'
  | 'teacher'
  | 'finance'
  | 'payments'
  | 'progress'
  | 'dropouts'
  | 'reports';

const ADMIN_ONLY_TABS: NavTab[] = [
  'dashboard',
  'admin',
  'finance',
  'payments',
  'dropouts',
];

function mapToArray<T>(raw: unknown): T[] {
  if (!raw || typeof raw !== 'object') return [];
  if (Array.isArray(raw)) return raw as T[];
  return Object.values(raw as Record<string, T>);
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authStatusReady, setAuthStatusReady] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);

  // Credential session state (in-memory Bearer token via apiClient.ts)
  const [credentialUser, setCredentialUser] = useState<CredentialUser | null>(
    null,
  );

  // Firebase Google auth state
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<'admin' | 'teacher' | 'unassigned' | null>(
    null,
  );
  const [linkedTeacherId, setLinkedTeacherId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // First-launch Credential Login / First-time Admin Claim form state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [claimConfirmPassword, setClaimConfirmPassword] = useState('');
  const [forceLoginMode, setForceLoginMode] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  // Change Password Modal for credential users
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmNewPassInput, setConfirmNewPassInput] = useState('');
  const [passNotice, setPassNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');

  // Invite & Forgot Credential UI state
  const [inviteParams, setInviteParams] = useState<{
    teacherId: string;
    code: string;
  } | null>(null);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [forgotName, setForgotName] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [resetSubmittedMsg, setResetSubmittedMsg] = useState<string | null>(
    null,
  );

  // School Collections State
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig>(
    DEFAULT_SCHOOL_CONFIG,
  );
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [timetables, setTimetables] = useState<TimetableSlot[]>([]);
  const [teacherAttendance, setTeacherAttendance] = useState<
    TeacherAttendance[]
  >([]);
  const [studentAttendance, setStudentAttendance] = useState<
    StudentAttendance[]
  >([]);
  const [subjectConfigs, setSubjectConfigs] = useState<SubjectConfig[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [reportMeta, setReportMeta] = useState<ReportMeta[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([]);
  const [learningMaterials, setLearningMaterials] = useState<
    LearningMaterial[]
  >([]);
  const [passwordResetRequests, setPasswordResetRequests] = useState<
    PasswordResetRequest[]
  >([]);

  // Phase 3 Collections
  const [schoolClasses, setSchoolClasses] = useState<SchoolClass[]>([]);
  const [schoolSubjects, setSchoolSubjects] = useState<SchoolSubject[]>([]);
  const [staffPositions, setStaffPositions] = useState<StaffPosition[]>([]);
  const [staffTasks, setStaffTasks] = useState<StaffTask[]>([]);
  const [weeklyReports, setWeeklyReports] = useState<WeeklyStaffReport[]>([]);
  const [aiGeneralReports, setAiGeneralReports] = useState<AiGeneralReport[]>(
    [],
  );
  const [savingsTransactions, setSavingsTransactions] = useState<
    SavingsTransaction[]
  >([]);
  const [founderTransactions, setFounderTransactions] = useState<
    FounderTransaction[]
  >([]);
  const [conductRecords, setConductRecords] = useState<ConductRecord[]>([]);
  const [successStories, setSuccessStories] = useState<SuccessStory[]>([]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const inv = sp.get('invite');
      const code = sp.get('code');
      if (inv && code) {
        setInviteParams({ teacherId: inv, code });
      }
    }
  }, []);

  // Fetch Server Credential Status on Boot
  const loadAuthStatus = useCallback(async () => {
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
      if (!status.adminClaimed) {
        setLoginUsername((prev) => prev || status.adminUsername || 'Dan');
      }
    } catch {
      setAuthStatus(null);
    } finally {
      setAuthStatusReady(true);
    }
  }, []);

  useEffect(() => {
    loadAuthStatus();
    const onFocus = () => {
      if (!credentialUser) {
        void loadAuthStatus();
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadAuthStatus, credentialUser]);

  const applyWorkspaceSnapshot = useCallback(
    (snap: Record<string, unknown>) => {
      if (snap.schoolConfig && typeof snap.schoolConfig === 'object') {
        setSchoolConfig({
          ...DEFAULT_SCHOOL_CONFIG,
          ...(snap.schoolConfig as Partial<SchoolConfig>),
        });
      }
      setTeachers(mapToArray<Teacher>(snap.teachers));
      setStudents(mapToArray<Student>(snap.students));
      setTimetables(mapToArray<TimetableSlot>(snap.timetables));
      setTeacherAttendance(
        mapToArray<TeacherAttendance>(snap.teacherAttendance),
      );
      setStudentAttendance(
        mapToArray<StudentAttendance>(snap.studentAttendance),
      );
      setSubjectConfigs(mapToArray<SubjectConfig>(snap.subjectConfigs));
      setGrades(mapToArray<GradeRecord>(snap.grades));
      setPayments(mapToArray<PaymentRecord>(snap.payments));
      setExpenses(mapToArray<ExpenseRecord>(snap.expenses));
      setReportMeta(mapToArray<ReportMeta>(snap.reportMeta));
      setLessonPlans(mapToArray<LessonPlan>(snap.lessonPlans));
      setLearningMaterials(
        mapToArray<LearningMaterial>(snap.learningMaterials),
      );
      setPasswordResetRequests(
        mapToArray<PasswordResetRequest>(snap.passwordResetRequests),
      );
      setSchoolClasses(mapToArray<SchoolClass>(snap.schoolClasses));
      setSchoolSubjects(mapToArray<SchoolSubject>(snap.schoolSubjects));
      setStaffPositions(mapToArray<StaffPosition>(snap.staffPositions));
      setStaffTasks(mapToArray<StaffTask>(snap.staffTasks));
      setWeeklyReports(mapToArray<WeeklyStaffReport>(snap.weeklyReports));
      setAiGeneralReports(mapToArray<AiGeneralReport>(snap.aiGeneralReports));
      setSavingsTransactions(
        mapToArray<SavingsTransaction>(snap.savingsTransactions),
      );
      setFounderTransactions(
        mapToArray<FounderTransaction>(snap.founderTransactions),
      );
      setConductRecords(mapToArray<ConductRecord>(snap.conductRecords));
      setSuccessStories(mapToArray<SuccessStory>(snap.successStories));
    },
    [],
  );

  // Sync Workspace Store when Credential Session is Active
  useEffect(() => {
    if (!credentialUser) return;
    let active = true;
    const refresh = () => {
      fetchWorkspaceSnapshot()
        .then((snap) => {
          if (active) applyWorkspaceSnapshot(snap);
        })
        .catch(() => {
          // Keep current state if transient
        });
    };
    refresh();
    const unsub = subscribeLocalWorkspaceChanges(refresh);
    return () => {
      active = false;
      unsub();
    };
  }, [credentialUser, applyWorkspaceSnapshot]);

  // 1. Firebase Google Auth & Role Bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (!currentUser) {
        setRole(null);
        setLinkedTeacherId(null);
        setAuthReady(true);
        return;
      }

      try {
        const email = (currentUser.email || '').toLowerCase();
        const isBootstrap = BOOTSTRAP_ADMIN_EMAILS.some(
          (adminEmail) => adminEmail.toLowerCase() === email,
        );

        let isAdminUser = isBootstrap;
        if (!isAdminUser) {
          const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
          if (adminSnap.exists()) {
            isAdminUser = true;
          }
        }

        if (isAdminUser) {
          try {
            if (isBootstrap) {
              const adminRef = doc(db, 'admins', currentUser.uid);
              const adminSnap = await getDoc(adminRef);
              if (!adminSnap.exists()) {
                await setDoc(adminRef, {
                  uid: currentUser.uid,
                  email,
                  displayName: currentUser.displayName || 'School Administrator',
                  createdAt: serverTimestamp(),
                });
              }
            }
            const userRef = doc(db, 'users', currentUser.uid);
            const userSnap = await getDoc(userRef);
            if (!userSnap.exists()) {
              await setDoc(userRef, {
                uid: currentUser.uid,
                email,
                displayName: currentUser.displayName || 'School Administrator',
                role: 'admin',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Bootstrap admin still retains role even if metadata doc already exists or fails transiently
          }
          setRole('admin');
          setAuthReady(true);
          return;
        }

        const userRef = doc(db, 'users', currentUser.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const uData = userSnap.data() as {
            role: 'admin' | 'teacher';
            teacherId?: string;
          };
          setRole(uData.role);
          setLinkedTeacherId(uData.teacherId || null);
          if (uData.role === 'teacher') {
            setActiveTab('teacher');
          }
          setAuthReady(true);
          return;
        }

        const matchedTeacher = await findTeacherByEmail(email);
        if (matchedTeacher) {
          await setDoc(userRef, {
            uid: currentUser.uid,
            email,
            displayName: matchedTeacher.fullName,
            role: 'teacher',
            teacherId: matchedTeacher.id,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setRole('teacher');
          setLinkedTeacherId(matchedTeacher.id);
          setActiveTab('teacher');
          setAuthReady(true);
          return;
        }

        setRole('unassigned');
        setAuthReady(true);
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Failed to initialize account.',
        );
        setAuthReady(true);
      }
    });

    return unsub;
  }, []);

  // 2. Live Firestore Listeners (when authenticated via Firebase Google Auth)
  useEffect(() => {
    if (!authReady || !user || (role !== 'admin' && role !== 'teacher')) {
      return;
    }

    const unsubscribers: Array<() => void> = [];

    unsubscribers.push(
      onSnapshot(
        doc(db, 'schoolConfig', 'main'),
        (snap) => {
          if (snap.exists()) {
            setSchoolConfig(snap.data() as SchoolConfig);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'schoolConfig/main'),
      ),
    );

    const teachersQuery =
      role === 'admin'
        ? query(collection(db, 'teachers'), limit(100))
        : query(
            collection(db, 'teachers'),
            where('email', '==', (user.email || '').toLowerCase()),
            limit(5),
          );
    unsubscribers.push(
      onSnapshot(
        teachersQuery,
        (snap) => {
          setTeachers(snap.docs.map((d) => d.data() as Teacher));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'teachers'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'students'), limit(400)),
        (snap) => {
          setStudents(snap.docs.map((d) => d.data() as Student));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'students'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'timetables'), limit(300)),
        (snap) => {
          setTimetables(snap.docs.map((d) => d.data() as TimetableSlot));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'timetables'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'lessonPlans'), limit(300)),
        (snap) => {
          setLessonPlans(snap.docs.map((d) => d.data() as LessonPlan));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'lessonPlans'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'learningMaterials'), limit(300)),
        (snap) => {
          setLearningMaterials(
            snap.docs.map((d) => d.data() as LearningMaterial),
          );
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, 'learningMaterials'),
      ),
    );

    const tAttQuery =
      role === 'admin'
        ? query(collection(db, 'teacherAttendance'), limit(300))
        : query(
            collection(db, 'teacherAttendance'),
            where('recordedByUid', '==', user.uid),
            limit(100),
          );
    unsubscribers.push(
      onSnapshot(
        tAttQuery,
        (snap) => {
          setTeacherAttendance(snap.docs.map((d) => d.data() as TeacherAttendance));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'teacherAttendance'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'studentAttendance'), limit(500)),
        (snap) => {
          setStudentAttendance(snap.docs.map((d) => d.data() as StudentAttendance));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'studentAttendance'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'subjectConfigs'), limit(200)),
        (snap) => {
          setSubjectConfigs(snap.docs.map((d) => d.data() as SubjectConfig));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'subjectConfigs'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'grades'), limit(500)),
        (snap) => {
          setGrades(snap.docs.map((d) => d.data() as GradeRecord));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'grades'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'reportMeta'), limit(400)),
        (snap) => {
          setReportMeta(snap.docs.map((d) => d.data() as ReportMeta));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'reportMeta'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'schoolClasses'), limit(100)),
        (snap) => {
          setSchoolClasses(snap.docs.map((d) => d.data() as SchoolClass));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'schoolClasses'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'schoolSubjects'), limit(100)),
        (snap) => {
          setSchoolSubjects(snap.docs.map((d) => d.data() as SchoolSubject));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'schoolSubjects'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'staffPositions'), limit(100)),
        (snap) => {
          setStaffPositions(snap.docs.map((d) => d.data() as StaffPosition));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'staffPositions'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'staffTasks'), limit(300)),
        (snap) => {
          setStaffTasks(snap.docs.map((d) => d.data() as StaffTask));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'staffTasks'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'weeklyReports'), limit(300)),
        (snap) => {
          setWeeklyReports(snap.docs.map((d) => d.data() as WeeklyStaffReport));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'weeklyReports'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'conductRecords'), limit(400)),
        (snap) => {
          setConductRecords(snap.docs.map((d) => d.data() as ConductRecord));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'conductRecords'),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'successStories'), limit(200)),
        (snap) => {
          setSuccessStories(snap.docs.map((d) => d.data() as SuccessStory));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'successStories'),
      ),
    );

    if (role === 'admin') {
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'payments'), limit(500)),
          (snap) => {
            setPayments(snap.docs.map((d) => d.data() as PaymentRecord));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'payments'),
        ),
      );
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'expenses'), limit(300)),
          (snap) => {
            setExpenses(snap.docs.map((d) => d.data() as ExpenseRecord));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'expenses'),
        ),
      );
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'passwordResetRequests'), limit(100)),
          (snap) => {
            setPasswordResetRequests(
              snap.docs.map((d) => d.data() as PasswordResetRequest),
            );
          },
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              'passwordResetRequests',
            ),
        ),
      );
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'aiGeneralReports'), limit(100)),
          (snap) => {
            setAiGeneralReports(
              snap.docs.map((d) => d.data() as AiGeneralReport),
            );
          },
          (err) =>
            handleFirestoreError(err, OperationType.LIST, 'aiGeneralReports'),
        ),
      );
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'savingsTransactions'), limit(300)),
          (snap) => {
            setSavingsTransactions(
              snap.docs.map((d) => d.data() as SavingsTransaction),
            );
          },
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              'savingsTransactions',
            ),
        ),
      );
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'founderTransactions'), limit(300)),
          (snap) => {
            setFounderTransactions(
              snap.docs.map((d) => d.data() as FounderTransaction),
            );
          },
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              'founderTransactions',
            ),
        ),
      );
    }

    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [authReady, user, role]);

  // Effective Authenticated Session Resolution
  const hasGoogleStaffSession = Boolean(
    user && (role === 'admin' || role === 'teacher'),
  );
  const isAuthenticated = Boolean(credentialUser || hasGoogleStaffSession);
  const effectiveRole: 'admin' | 'teacher' | null = credentialUser
    ? credentialUser.role
    : hasGoogleStaffSession
      ? (role as 'admin' | 'teacher')
      : null;
  const isAdmin = effectiveRole === 'admin';

  // Enforce Role-Separated Tabs: non-admin can NEVER view admin-only tabs (incl. General Dashboard)
  useEffect(() => {
    if (isAuthenticated && !isAdmin && ADMIN_ONLY_TABS.includes(activeTab)) {
      setActiveTab('teacher');
    }
  }, [isAuthenticated, isAdmin, activeTab]);

  // Computed Dynamic Classes & Subjects
  const availableClasses = useMemo(() => {
    const merged = [
      ...CLASSES,
      ...schoolClasses.map((c) => c.name),
      ...students.map((s) => s.className).filter(Boolean),
    ];
    return Array.from(new Set(merged));
  }, [schoolClasses, students]);

  const availableSubjects = useMemo(() => {
    const merged = [...SUBJECTS, ...schoolSubjects.map((s) => s.name)];
    return Array.from(new Set(merged));
  }, [schoolSubjects]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (loginPassword.length < 4) {
      setAuthError('Password must be at least 4 characters.');
      return;
    }
    if (loginPassword !== claimConfirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setLoggingIn(true);
    const targetUsername =
      loginUsername.trim() || authStatus?.adminUsername || 'Dan';
    try {
      const res = await claimAdminCredentials(targetUsername, loginPassword);
      setCredentialUser(res.user);
      setActiveTab('dashboard');
      setLoginPassword('');
      setClaimConfirmPassword('');
      await loadAuthStatus();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to initialize Administrator.';
      if (msg.toLowerCase().includes('already configured')) {
        try {
          const loginRes = await loginWithCredentials(
            targetUsername,
            loginPassword,
          );
          setCredentialUser(loginRes.user);
          setActiveTab(loginRes.user.role === 'admin' ? 'dashboard' : 'teacher');
          setLoginPassword('');
          setClaimConfirmPassword('');
          await loadAuthStatus();
          return;
        } catch {
          setForceLoginMode(true);
          setClaimConfirmPassword('');
          await loadAuthStatus();
          setAuthError(
            'Administrator password is already configured. Switched to Sign In — enter your password (or ADMIN_PASSCODE secret) below.',
          );
          return;
        }
      }
      setAuthError(msg);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoggingIn(true);
    try {
      const res = await loginWithCredentials(
        loginUsername.trim(),
        loginPassword,
      );
      setCredentialUser(res.user);
      setActiveTab(res.user.role === 'admin' ? 'dashboard' : 'teacher');
      setLoginPassword('');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Invalid username or password.',
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogleWithDrive();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in failed.',
      );
    }
  };

  const handleSignOut = async () => {
    setApiSessionToken(null);
    setCredentialUser(null);
    setShowChangePassword(false);
    if (auth.currentUser) {
      await signOut(auth);
    }
    setActiveTab('dashboard');
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassNotice(null);
    if (newPassInput.length < 4) {
      setPassNotice('Password must be at least 4 characters.');
      return;
    }
    if (newPassInput !== confirmNewPassInput) {
      setPassNotice('Passwords do not match.');
      return;
    }
    try {
      await changeCredentialPassword(newPassInput);
      setNewPassInput('');
      setConfirmNewPassInput('');
      setPassNotice('Password updated successfully.');
      window.setTimeout(() => {
        setShowChangePassword(false);
        setPassNotice(null);
      }, 1500);
    } catch (err) {
      setPassNotice(
        err instanceof Error ? err.message : 'Failed to update password.',
      );
    }
  };

  const handleUnassignedResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const id = slugId('pwr', user.uid, String(Date.now()).slice(-6));
    await createPasswordResetRequest({
      id,
      teacherId: inviteParams?.teacherId || 'pending_lookup',
      teacherName: forgotName.trim() || user.displayName || 'Teacher',
      teacherEmail: (forgotEmail.trim() || user.email || '').toLowerCase(),
      reason:
        forgotReason.trim() ||
        'Signed in but account not linked / forgot registered credential',
      status: 'Pending',
      requestedByUid: user.uid,
    });
    setResetSubmittedMsg(
      'Your credential reset request has been sent to Igisubizo Academy Administration.',
    );
    setForgotReason('');
  };

  if (!authReady || !authStatusReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <img
            src="/assets/aistudio/z_5b4a2848.png"
            alt="Igisubizo Academy"
            className="h-16 w-16 mx-auto object-contain"
            referrerPolicy="no-referrer"
          />
          <p className="text-sm font-medium text-slate-600">
            Loading Igisubizo Academy...
          </p>
        </div>
      </div>
    );
  }

  // Signed in via Google, but email not assigned as Admin or Teacher (and no credential session)
  if (!credentialUser && user && role === 'unassigned') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-7 text-center space-y-4">
          <img
            src="/assets/aistudio/z_5b4a2848.png"
            alt="Igisubizo Academy"
            className="h-20 w-20 mx-auto object-contain"
            referrerPolicy="no-referrer"
          />
          <h2 className="text-lg font-bold text-slate-900">
            Staff Account Activation / Reset Request
          </h2>
          <p className="text-sm text-slate-600">
            Signed in as <strong>{user.email}</strong>. Ask School Administrator (Dan) to register this email under Administration Room → Staff &amp; Positions, or submit a credential reset request below.
          </p>

          {resetSubmittedMsg ? (
            <p className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-800">
              {resetSubmittedMsg}
            </p>
          ) : (
            <form
              onSubmit={handleUnassignedResetSubmit}
              className="text-left space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4"
            >
              <p className="text-xs font-bold text-slate-800">
                Request Staff Account Link / Credential Reset
              </p>
              <input
                type="text"
                required
                value={forgotName}
                onChange={(e) => setForgotName(e.target.value)}
                placeholder="Your Full Name"
                className="w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={forgotReason}
                onChange={(e) => setForgotReason(e.target.value)}
                placeholder="Message (e.g., Please link my email or issue staff username)"
                className="w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                Send Reset / Activation Request to Admin
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out &amp; Return to Login
          </button>
        </div>
      </div>
    );
  }

  // First-Launch / Unauthenticated Credential Login Gate
  if (!isAuthenticated) {
    const needsAdminClaim =
      !forceLoginMode && Boolean(authStatus && !authStatus.adminClaimed);
    const mailtoHref = `mailto:igisubizoacademy@gmail.com?subject=${encodeURIComponent(
      'Igisubizo Academy Staff Password / Credential Reset Request',
    )}&body=${encodeURIComponent(
      `Staff Name: ${forgotName || '[Your Name]'}\nUsername or Email: ${
        forgotEmail || '[Your Username / Email]'
      }\nDetails: ${
        forgotReason || 'Please reset my staff login username/password.'
      }`,
    )}`;

    return (
      <div className="min-h-screen flex flex-col justify-between bg-slate-50 p-6">
        <header className="flex items-center justify-between max-w-6xl w-full mx-auto">
          <span className="text-base font-bold text-slate-900 whitespace-nowrap">
            Igisubizo Academy
          </span>
          <PWAInstallButton />
        </header>

        <main className="max-w-md w-full mx-auto rounded-xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm space-y-5">
          <div className="text-center">
            <img
              src="/assets/aistudio/z_5b4a2848.png"
              alt="Igisubizo Academy Crest"
              className="h-20 w-20 mx-auto object-contain"
              referrerPolicy="no-referrer"
            />
            <h1 className="mt-2 text-xl font-bold text-slate-900">
              Igisubizo Academy School Manager
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Karongi, Rwanda · Kiziba Camp · 0791242928 / 0783043094
            </p>
          </div>

          {inviteParams && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-left text-xs text-emerald-900 space-y-1">
              <p className="font-bold">Staff Account Invite Detected</p>
              <p>
                Invite Code:{' '}
                <span className="font-mono-nums font-bold">
                  {inviteParams.code}
                </span>
              </p>
              <p>
                Sign in with the username and password created by Administrator (Dan), or use your registered Google email below.
              </p>
            </div>
          )}

          {authError && (
            <p className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 text-left">
              {authError}
            </p>
          )}

          {needsAdminClaim ? (
            <form onSubmit={handleClaimAdmin} className="space-y-3 text-left">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">
                  First-Time Administrator Setup ({authStatus?.adminUsername || 'Dan'})
                </p>
                <p className="mt-0.5">
                  Set your secure Administrator password for{' '}
                  <strong>{authStatus?.adminUsername || 'Dan'}</strong> to unlock the Executive Dashboard and configure staff accounts.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Administrator Username
                </label>
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-slate-50 font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Set Administrator Password (min 4 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter new Administrator password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Administrator Password
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={claimConfirmPassword}
                  onChange={(e) => setClaimConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {loggingIn
                  ? 'Configuring Admin Account...'
                  : 'Complete Admin Setup & Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setForceLoginMode(true);
                }}
                className="w-full text-center text-xs font-semibold text-slate-600 hover:text-emerald-800 cursor-pointer pt-1"
              >
                Already configured? Switch to Sign In →
              </button>
            </form>
          ) : (
            <form onSubmit={handleCredentialLogin} className="space-y-3 text-left">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Dan (Admin) or staff username"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {loggingIn ? 'Signing In...' : 'Sign In with Credentials'}
              </button>
              {authStatus && !authStatus.adminClaimed && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setForceLoginMode(false);
                  }}
                  className="w-full text-center text-xs font-semibold text-emerald-800 hover:underline cursor-pointer pt-1"
                >
                  First time opening? Set up Admin (Dan) password →
                </button>
              )}
            </form>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-[11px] font-medium text-slate-400">
              OR GOOGLE WORKSPACE
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4 text-emerald-700" />
            Sign in with Google Workspace
          </button>

          <div className="pt-2 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => setShowForgotHelp((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Forgot Password or Staff Credential?
            </button>

            {showForgotHelp && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-left text-xs space-y-2.5">
                <p className="text-slate-700">
                  Teachers &amp; staff who forgot their login username or password can contact Administrator (<strong>Dan</strong>) to reset their credentials in Administration Room → Staff &amp; Positions, or email a reset request below:
                </p>
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={forgotName}
                    onChange={(e) => setForgotName(e.target.value)}
                    placeholder="Your Full Name"
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Your Username or Email"
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={forgotReason}
                    onChange={(e) => setForgotReason(e.target.value)}
                    placeholder="Issue (e.g., Forgot password / need staff login)"
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <a
                    href={mailtoHref}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Email Reset Request to Administration
                  </a>
                  <p className="text-[11px] text-slate-500">
                    Admin Contact: igisubizoacademy@gmail.com · 0791242928 / 0783043094
                  </p>
                </div>
              </div>
            )}
          </div>
        </main>

        <footer className="text-center text-xs text-slate-500">
          Igisubizo Academy · Karongi, Rwanda · Installable Mobile &amp; Desktop Web App
        </footer>
        <OfflineIndicator />
      </div>
    );
  }

  // Authenticated Active Shell
  const effectiveUid = credentialUser?.uid || user?.uid || 'admin_dan';
  const effectiveDisplayName =
    credentialUser?.displayName ||
    user?.displayName ||
    user?.email ||
    'Administrator';
  const effectiveSubtitle = credentialUser
    ? `@${credentialUser.username}${
        credentialUser.positionTitle ? ` · ${credentialUser.positionTitle}` : ''
      }`
    : user?.email || '';

  const currentTeacher =
    teachers.find(
      (t) =>
        (linkedTeacherId && t.id === linkedTeacherId) ||
        (credentialUser?.teacherId && t.id === credentialUser.teacherId),
    ) ||
    teachers.find(
      (t) =>
        (credentialUser?.username &&
          t.username?.toLowerCase() === credentialUser.username.toLowerCase()) ||
        (user?.email && t.email.toLowerCase() === user.email.toLowerCase()),
    ) ||
    null;

  const navItems: Array<{
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }> = [
    {
      id: 'dashboard',
      label: 'General Dashboard',
      shortLabel: 'Home',
      icon: LayoutDashboard,
      adminOnly: true,
    },
    {
      id: 'admin',
      label: 'Administration Room',
      shortLabel: 'Admin',
      icon: ShieldCheck,
      adminOnly: true,
    },
    {
      id: 'teacher',
      label: isAdmin ? 'Teacher & Staff Portal' : 'My Staff Workspace',
      shortLabel: isAdmin ? 'Teacher' : 'My Work',
      icon: ClipboardCheck,
    },
    {
      id: 'finance',
      label: 'Finance, 5% Savings & Founders',
      shortLabel: 'Finance',
      icon: Landmark,
      adminOnly: true,
    },
    {
      id: 'payments',
      label: 'Payments & Receipts',
      shortLabel: 'Fees',
      icon: CreditCard,
      adminOnly: true,
    },
    {
      id: 'progress',
      label: 'Progress, Conduct & Stories',
      shortLabel: 'Progress',
      icon: TrendingUp,
    },
    {
      id: 'dropouts',
      label: 'Dropout Registry',
      shortLabel: 'Dropouts',
      icon: UserMinus,
      adminOnly: true,
    },
    {
      id: 'reports',
      label: 'CAMIS Report Cards',
      shortLabel: 'Reports',
      icon: FileSpreadsheet,
    },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin);
  const currentTitle =
    visibleNav.find((n) => n.id === activeTab)?.label ||
    visibleNav[0]?.label ||
    'Igisubizo Academy';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200 bg-white">
        <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
          <img
            src="/assets/aistudio/z_5b4a2848.png"
            alt="Igisubizo Academy"
            className="h-11 w-11 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">
              Igisubizo Academy
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold truncate">
              {isAdmin
                ? 'Administrator (Full Access)'
                : currentTeacher?.positionTitle ||
                  credentialUser?.positionTitle ||
                  'Staff / Teacher Account'}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">
              {effectiveDisplayName}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {effectiveSubtitle}
            </p>
          </div>
          {credentialUser && (
            <button
              type="button"
              onClick={() => {
                setPassNotice(null);
                setShowChangePassword(true);
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Change Password
            </button>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Bar (3-zone contract) */}
        <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/aistudio/z_5b4a2848.png"
              alt="Igisubizo Academy"
              className="h-8 w-8 object-contain lg:hidden shrink-0"
              referrerPolicy="no-referrer"
            />
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate whitespace-nowrap">
              {currentTitle}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-slate-500 whitespace-nowrap">
            <span>{schoolConfig.academicYear}</span>
            <span aria-hidden="true">·</span>
            <span>{schoolConfig.currentTerm}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
              <UserCheck className="w-3.5 h-3.5" />
              {isAdmin ? 'Admin' : 'Staff'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {credentialUser && (
              <button
                type="button"
                onClick={() => {
                  setPassNotice(null);
                  setShowChangePassword(true);
                }}
                className="lg:hidden rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                Password
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && isAdmin && (
            <DashboardView
              students={students}
              teachers={teachers}
              payments={payments}
              expenses={expenses}
              subjectConfigs={subjectConfigs}
              grades={grades}
              schoolConfig={schoolConfig}
              availableSubjects={availableSubjects}
              availableClasses={availableClasses}
              staffTasks={staffTasks}
              savingsTransactions={savingsTransactions}
              weeklyReports={weeklyReports}
              isAdmin={isAdmin}
              onSeedSampleData={() => seedSampleSchoolData(effectiveUid)}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'admin' && isAdmin && (
            <AdminRoomView
              uid={effectiveUid}
              adminName={effectiveDisplayName}
              students={students}
              teachers={teachers}
              timetables={timetables}
              expenses={expenses}
              lessonPlans={lessonPlans}
              learningMaterials={learningMaterials}
              passwordResetRequests={passwordResetRequests}
              schoolClasses={schoolClasses}
              schoolSubjects={schoolSubjects}
              staffPositions={staffPositions}
              staffTasks={staffTasks}
              weeklyReports={weeklyReports}
              aiGeneralReports={aiGeneralReports}
              availableClasses={availableClasses}
              availableSubjects={availableSubjects}
              schoolConfig={schoolConfig}
            />
          )}

          {activeTab === 'teacher' && (
            <TeacherPortalView
              uid={effectiveUid}
              isAdmin={isAdmin}
              currentTeacher={currentTeacher}
              allTeachers={teachers}
              students={students}
              timetables={timetables}
              teacherAttendance={teacherAttendance}
              studentAttendance={studentAttendance}
              subjectConfigs={subjectConfigs}
              grades={grades}
              reportMeta={reportMeta}
              lessonPlans={lessonPlans}
              learningMaterials={learningMaterials}
              staffTasks={staffTasks}
              weeklyReports={weeklyReports}
              availableClasses={availableClasses}
              availableSubjects={availableSubjects}
              schoolConfig={schoolConfig}
              onNavigateToReports={() => setActiveTab('reports')}
            />
          )}

          {activeTab === 'finance' && isAdmin && (
            <FinanceFoundersView
              uid={effectiveUid}
              payments={payments}
              expenses={expenses}
              savingsTransactions={savingsTransactions}
              founderTransactions={founderTransactions}
              schoolConfig={schoolConfig}
            />
          )}

          {activeTab === 'payments' && isAdmin && (
            <PaymentRecordView
              uid={effectiveUid}
              students={students}
              payments={payments}
              availableClasses={availableClasses}
              schoolConfig={schoolConfig}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressDisciplineView
              uid={effectiveUid}
              isAdmin={isAdmin}
              userName={effectiveDisplayName}
              students={students}
              grades={grades}
              studentAttendance={studentAttendance}
              subjectConfigs={subjectConfigs}
              reportMeta={reportMeta}
              conductRecords={conductRecords}
              successStories={successStories}
              availableClasses={availableClasses}
              availableSubjects={availableSubjects}
              schoolConfig={schoolConfig}
            />
          )}

          {activeTab === 'dropouts' && isAdmin && (
            <DropoutRegistryView isAdmin={isAdmin} students={students} />
          )}

          {activeTab === 'reports' && (
            <CamisReportView
              uid={effectiveUid}
              students={students}
              grades={grades}
              subjectConfigs={subjectConfigs}
              reportMeta={reportMeta}
              schoolConfig={schoolConfig}
              availableClasses={availableClasses}
              availableSubjects={availableSubjects}
            />
          )}
        </main>
      </div>

      {/* Change Password Modal */}
      {showChangePassword && credentialUser && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Change Password (@{credentialUser.username})
              </h2>
              <button
                type="button"
                onClick={() => setShowChangePassword(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangeOwnPassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password (min 4 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={newPassInput}
                  onChange={(e) => setNewPassInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={confirmNewPassInput}
                  onChange={(e) => setConfirmNewPassInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {passNotice && (
                <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                  {passNotice}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowChangePassword(false)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 flex items-center justify-around h-16 px-1 overflow-x-auto"
      >
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-1.5 rounded-lg text-[10px] font-semibold whitespace-nowrap ${
                active ? 'text-emerald-800' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="mt-0.5">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
}
