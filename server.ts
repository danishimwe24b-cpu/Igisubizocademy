import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const DB_FILE = path.join(DATA_DIR, 'school-db.json');

// Ephemeral fallback secret per server boot if SESSION_SECRET is unset (never hardcoded)
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StaffAuthEntry {
  id: string;
  username: string;
  displayName: string;
  teacherId?: string;
  positionTitle?: string;
  role: 'teacher' | 'staff';
  passHash: string;
  active: boolean;
  createdAt: string;
}

interface AuthStore {
  adminUsername: string;
  adminPassHash: string | null;
  staff: StaffAuthEntry[];
}

interface SessionPayload {
  uid: string;
  username: string;
  displayName: string;
  role: 'admin' | 'teacher';
  teacherId?: string;
  positionTitle?: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  session?: SessionPayload;
}

const DEFAULT_ADMIN_USERNAME = 'Dan';

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readAuthStore(): AuthStore {
  ensureDataDir();
  if (!fs.existsSync(AUTH_FILE)) {
    const initial: AuthStore = {
      adminUsername: DEFAULT_ADMIN_USERNAME,
      adminPassHash: null,
      staff: [],
    };
    fs.writeFileSync(AUTH_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const raw = fs.readFileSync(AUTH_FILE, 'utf8');
  const parsed = JSON.parse(raw) as AuthStore;
  return {
    adminUsername: parsed.adminUsername || DEFAULT_ADMIN_USERNAME,
    adminPassHash: parsed.adminPassHash || null,
    staff: Array.isArray(parsed.staff) ? parsed.staff : [],
  };
}

function writeAuthStore(store: AuthStore) {
  ensureDataDir();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!constantTimeStringEqual(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as SessionPayload;
    if (!decoded || typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

type WorkspaceStore = {
  schoolConfig: Record<string, unknown> | null;
  schoolClasses: Record<string, Record<string, unknown>>;
  schoolSubjects: Record<string, Record<string, unknown>>;
  staffPositions: Record<string, Record<string, unknown>>;
  staffTasks: Record<string, Record<string, unknown>>;
  teachers: Record<string, Record<string, unknown>>;
  students: Record<string, Record<string, unknown>>;
  timetables: Record<string, Record<string, unknown>>;
  teacherAttendance: Record<string, Record<string, unknown>>;
  studentAttendance: Record<string, Record<string, unknown>>;
  subjectConfigs: Record<string, Record<string, unknown>>;
  grades: Record<string, Record<string, unknown>>;
  payments: Record<string, Record<string, unknown>>;
  expenses: Record<string, Record<string, unknown>>;
  reportMeta: Record<string, Record<string, unknown>>;
  lessonPlans: Record<string, Record<string, unknown>>;
  learningMaterials: Record<string, Record<string, unknown>>;
  passwordResetRequests: Record<string, Record<string, unknown>>;
  weeklyReports: Record<string, Record<string, unknown>>;
  aiGeneralReports: Record<string, Record<string, unknown>>;
  savingsTransactions: Record<string, Record<string, unknown>>;
  founderTransactions: Record<string, Record<string, unknown>>;
  conductRecords: Record<string, Record<string, unknown>>;
  successStories: Record<string, Record<string, unknown>>;
};

const WORKSPACE_COLLECTIONS = [
  'schoolClasses',
  'schoolSubjects',
  'staffPositions',
  'staffTasks',
  'teachers',
  'students',
  'timetables',
  'teacherAttendance',
  'studentAttendance',
  'subjectConfigs',
  'grades',
  'payments',
  'expenses',
  'reportMeta',
  'lessonPlans',
  'learningMaterials',
  'passwordResetRequests',
  'weeklyReports',
  'aiGeneralReports',
  'savingsTransactions',
  'founderTransactions',
  'conductRecords',
  'successStories',
] as const;

type WorkspaceCollection = (typeof WORKSPACE_COLLECTIONS)[number];

const ADMIN_ONLY_READ_COLLECTIONS = new Set<string>([
  'payments',
  'expenses',
  'savingsTransactions',
  'founderTransactions',
  'passwordResetRequests',
  'aiGeneralReports',
]);

const STAFF_WRITABLE_COLLECTIONS = new Set<string>([
  'teacherAttendance',
  'studentAttendance',
  'subjectConfigs',
  'grades',
  'reportMeta',
  'lessonPlans',
  'weeklyReports',
  'conductRecords',
  'successStories',
  'passwordResetRequests',
]);

function createEmptyWorkspace(): WorkspaceStore {
  return {
    schoolConfig: null,
    schoolClasses: {},
    schoolSubjects: {},
    staffPositions: {},
    staffTasks: {},
    teachers: {},
    students: {},
    timetables: {},
    teacherAttendance: {},
    studentAttendance: {},
    subjectConfigs: {},
    grades: {},
    payments: {},
    expenses: {},
    reportMeta: {},
    lessonPlans: {},
    learningMaterials: {},
    passwordResetRequests: {},
    weeklyReports: {},
    aiGeneralReports: {},
    savingsTransactions: {},
    founderTransactions: {},
    conductRecords: {},
    successStories: {},
  };
}

function readWorkspace(): WorkspaceStore {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const empty = createEmptyWorkspace();
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const parsed = JSON.parse(raw) as Partial<WorkspaceStore>;
  const base = createEmptyWorkspace();
  for (const key of WORKSPACE_COLLECTIONS) {
    if (parsed[key] && typeof parsed[key] === 'object') {
      base[key] = parsed[key] as Record<string, Record<string, unknown>>;
    }
  }
  if (parsed.schoolConfig && typeof parsed.schoolConfig === 'object') {
    base.schoolConfig = parsed.schoolConfig;
  }
  return base;
}

function writeWorkspace(dbState: WorkspaceStore) {
  ensureDataDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(dbState, null, 2), 'utf8');
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  req.session = payload;
  next();
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!req.session || req.session.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // 1. Auth Status & Credential Routes
  app.get('/api/auth/status', (_req, res) => {
    const store = readAuthStore();
    res.json({
      adminUsername: store.adminUsername || DEFAULT_ADMIN_USERNAME,
      adminClaimed: Boolean(store.adminPassHash),
      hasEnvAdminPasscode: false,
      staffCount: store.staff.length,
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    const store = readAuthStore();
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (username.toLowerCase() !== store.adminUsername.toLowerCase()) {
      res.status(400).json({
        error: `Admin username must be "${store.adminUsername}".`,
      });
      return;
    }

    if (store.adminPassHash) {
      if (verifyPassword(password, store.adminPassHash)) {
        const session: SessionPayload = {
          uid: 'admin_dan',
          username: store.adminUsername,
          displayName: `${store.adminUsername} (Administrator)`,
          role: 'admin',
          positionTitle: 'School Administrator & Co-Founder',
          exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
        };
        res.json({ token: signToken(session), user: session });
        return;
      }
      res.status(409).json({
        error: 'Administrator password is already configured. Please sign in.',
      });
      return;
    }

    if (password.length < 4) {
      res.status(400).json({
        error: 'Password must be at least 4 characters.',
      });
      return;
    }

    store.adminPassHash = hashPassword(password);
    writeAuthStore(store);

    const session: SessionPayload = {
      uid: 'admin_dan',
      username: store.adminUsername,
      displayName: `${store.adminUsername} (Administrator)`,
      role: 'admin',
      positionTitle: 'School Administrator & Co-Founder',
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    };
    const token = signToken(session);
    res.json({ token, user: session });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const store = readAuthStore();
    if (username.toLowerCase() === store.adminUsername.toLowerCase()) {
      if (!store.adminPassHash) {
        res.status(403).json({
          error:
            'Administrator password has not been set up yet. Complete first-time Admin Setup first.',
        });
        return;
      }

      if (!verifyPassword(password, store.adminPassHash)) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      const session: SessionPayload = {
        uid: 'admin_dan',
        username: store.adminUsername,
        displayName: `${store.adminUsername} (Administrator)`,
        role: 'admin',
        positionTitle: 'School Administrator & Co-Founder',
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      };
      res.json({ token: signToken(session), user: session });
      return;
    }

    // Staff / Teacher login check
    const staffEntry = store.staff.find(
      (s) =>
        s.active &&
        s.username.toLowerCase() === username.toLowerCase(),
    );
    if (!staffEntry || !verifyPassword(password, staffEntry.passHash)) {
      res.status(401).json({ error: 'Invalid staff username or password.' });
      return;
    }

    const session: SessionPayload = {
      uid: `staff_${staffEntry.id}`,
      username: staffEntry.username,
      displayName: staffEntry.displayName,
      role: 'teacher',
      teacherId: staffEntry.teacherId,
      positionTitle: staffEntry.positionTitle,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    };
    res.json({ token: signToken(session), user: session });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.session });
  });

  app.post(
    '/api/auth/staff',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const id = String(req.body?.id || '').trim();
      const username = String(req.body?.username || '').trim();
      const displayName = String(req.body?.displayName || '').trim();
      const password = req.body?.password ? String(req.body.password) : '';
      const teacherId = req.body?.teacherId ? String(req.body.teacherId) : undefined;
      const positionTitle = req.body?.positionTitle
        ? String(req.body.positionTitle)
        : undefined;
      const active = req.body?.active !== false;

      if (!id || !username || !displayName) {
        res
          .status(400)
          .json({ error: 'id, username, and displayName are required.' });
        return;
      }

      const store = readAuthStore();
      if (username.toLowerCase() === store.adminUsername.toLowerCase()) {
        res.status(400).json({ error: 'Username is reserved for Administrator.' });
        return;
      }

      const conflict = store.staff.find(
        (s) =>
          s.id !== id && s.username.toLowerCase() === username.toLowerCase(),
      );
      if (conflict) {
        res
          .status(409)
          .json({ error: 'Another staff account already uses this username.' });
        return;
      }

      const existingIdx = store.staff.findIndex((s) => s.id === id);
      if (existingIdx >= 0) {
        const existing = store.staff[existingIdx];
        store.staff[existingIdx] = {
          ...existing,
          username,
          displayName,
          teacherId,
          positionTitle,
          active,
          passHash: password.length >= 4 ? hashPassword(password) : existing.passHash,
        };
      } else {
        if (password.length < 4) {
          res.status(400).json({
            error: 'Initial staff password must be at least 4 characters.',
          });
          return;
        }
        store.staff.push({
          id,
          username,
          displayName,
          teacherId,
          positionTitle,
          role: 'teacher',
          passHash: hashPassword(password),
          active,
          createdAt: new Date().toISOString(),
        });
      }

      writeAuthStore(store);
      res.json({ ok: true });
    },
  );

  app.delete(
    '/api/auth/staff/:id',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id || '');
      const store = readAuthStore();
      store.staff = store.staff.filter((s) => s.id !== id && s.teacherId !== id);
      writeAuthStore(store);
      res.json({ ok: true });
    },
  );

  app.post(
    '/api/auth/change-password',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 4) {
        res.status(400).json({ error: 'New password must be at least 4 characters.' });
        return;
      }
      const store = readAuthStore();
      const session = req.session!;

      if (session.role === 'admin' && req.body?.targetStaffId) {
        const targetId = String(req.body.targetStaffId);
        const idx = store.staff.findIndex(
          (s) => s.id === targetId || s.teacherId === targetId,
        );
        if (idx < 0) {
          res.status(404).json({ error: 'Staff credential record not found.' });
          return;
        }
        store.staff[idx].passHash = hashPassword(newPassword);
        writeAuthStore(store);
        res.json({ ok: true });
        return;
      }

      if (session.role === 'admin') {
        store.adminPassHash = hashPassword(newPassword);
        writeAuthStore(store);
        res.json({ ok: true });
        return;
      }

      const idx = store.staff.findIndex(
        (s) => s.username.toLowerCase() === session.username.toLowerCase(),
      );
      if (idx < 0) {
        res.status(404).json({ error: 'Staff account not found.' });
        return;
      }
      store.staff[idx].passHash = hashPassword(newPassword);
      writeAuthStore(store);
      res.json({ ok: true });
    },
  );

  // 2. Local Workspace Persistence Routes (role-filtered!)
  app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    const dbState = readWorkspace();
    const isAdmin = req.session?.role === 'admin';
    if (isAdmin) {
      res.json(dbState);
      return;
    }
    const sanitized = { ...dbState };
    for (const col of ADMIN_ONLY_READ_COLLECTIONS) {
      (sanitized as Record<string, unknown>)[col] = {};
    }
    res.json(sanitized);
  });

  app.post(
    '/api/workspace/mutate',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const operations = Array.isArray(req.body?.operations)
        ? req.body.operations
        : [];
      if (operations.length === 0) {
        res.status(400).json({ error: 'No operations provided.' });
        return;
      }

      const isAdmin = req.session?.role === 'admin';
      const dbState = readWorkspace();

      for (const op of operations) {
        const type = String(op?.type || '');
        const col = String(op?.collection || '');
        const docId = op?.id ? String(op.id) : '';

        if (col === 'schoolConfig') {
          if (!isAdmin) {
            res
              .status(403)
              .json({ error: 'Only Admin can modify schoolConfig.' });
            return;
          }
          if (type === 'set') {
            dbState.schoolConfig = (op.data || {}) as Record<string, unknown>;
          }
          continue;
        }

        if (!WORKSPACE_COLLECTIONS.includes(col as WorkspaceCollection)) {
          res.status(400).json({ error: `Invalid collection: ${col}` });
          return;
        }

        const isAllowedForStaff =
          STAFF_WRITABLE_COLLECTIONS.has(col) ||
          (col === 'staffTasks' && type === 'set') ||
          (col === 'teachers' && type === 'patch');

        if (!isAdmin && !isAllowedForStaff) {
          res
            .status(403)
            .json({ error: `Admin access required to modify ${col}.` });
          return;
        }

        const bucket = dbState[col as WorkspaceCollection];
        if (!docId) {
          res.status(400).json({ error: `Document id required for ${col}.` });
          return;
        }

        if (type === 'set') {
          bucket[docId] = {
            ...(bucket[docId] || {}),
            ...(op.data as Record<string, unknown>),
          };
        } else if (type === 'patch') {
          if (bucket[docId]) {
            bucket[docId] = {
              ...bucket[docId],
              ...(op.data as Record<string, unknown>),
            };
          } else {
            bucket[docId] = (op.data || {}) as Record<string, unknown>;
          }
        } else if (type === 'delete') {
          if (!isAdmin && col !== 'lessonPlans') {
            res
              .status(403)
              .json({ error: `Only Admin can delete from ${col}.` });
            return;
          }
          delete bucket[docId];
        }
      }

      writeWorkspace(dbState);
      res.json({ ok: true });
    },
  );

  // 3. Gemini AI Endpoints (Server-Side Only, gemini-4-hydrogen)
  app.post(
    '/api/ai/weekly-report-summary',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ai = getGenAiClient();
        const weekLabel = String(req.body?.weekLabel || 'Current Week');
        const schoolName = String(req.body?.schoolName || 'Igisubizo Academy');
        const reports = Array.isArray(req.body?.reports) ? req.body.reports : [];
        const metrics = req.body?.metrics || {};

        if (reports.length === 0) {
          res.status(400).json({
            error: 'Submit at least one teacher or staff weekly report first before generating an AI summary.',
          });
          return;
        }

        const prompt = `
You are preparing the official Weekly Executive General Report for the School Administrator (Dan) at ${schoolName} (Karongi, Rwanda · Kiziba Camp).
Period: ${weekLabel}
School Snapshot: Active Students: ${metrics.activeStudents ?? 'N/A'}, Staff Count: ${metrics.staffCount ?? 'N/A'}, Completed Tasks: ${metrics.completedTasks ?? 0}/${metrics.totalTasks ?? 0}.

Submitted Staff & Teacher Weekly Reports (${reports.length}):
${JSON.stringify(reports, null, 2)}

Write a clear, structured executive summary for the School Administrator covering:
1. Executive Overview & Key Wins This Week
2. Curriculum & Teaching Progress by Class/Subject
3. Student Attendance, Conduct & Academic Support Needs
4. Operational Challenges & Blockers Raised by Staff
5. Recommended Action Plan for Next Week (prioritized bullet points)

Keep the tone professional, specific to the actual names, classes, and details reported above, and ready for official school record-keeping and download.
`.trim();

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction:
              'You are a senior academic operations analyst summarizing real Rwandan primary/secondary school weekly staff reports concisely and accurately without inventing figures.',
          },
        });

        const summaryText = response.text;
        if (!summaryText) {
          res.status(502).json({ error: 'AI returned an empty summary response.' });
          return;
        }

        res.json({
          summaryText,
          generatedAt: new Date().toISOString(),
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to generate AI weekly report summary.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.post(
    '/api/ai/success-story',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ai = getGenAiClient();
        const studentName = String(req.body?.studentName || '').trim();
        const className = String(req.body?.className || '').trim();
        const academicAverage = req.body?.academicAverage;
        const attendancePct = req.body?.attendancePct;
        const conductScore = req.body?.conductScore;
        const highlights = String(req.body?.highlights || '').trim();
        const tone = String(req.body?.tone || 'Inspiring Donor & Parent Newsletter');

        if (!studentName) {
          res.status(400).json({ error: 'Student name or milestone title is required.' });
          return;
        }

        const prompt = `
Write a compelling, authentic school Success Story for Igisubizo Academy (Karongi, Rwanda · Kiziba Camp).
Tone/Audience: ${tone}
Subject / Student: ${studentName} (${className || 'Igisubizo Academy'})
Verified School Data:
- Academic Average: ${academicAverage !== undefined && academicAverage !== null ? `${academicAverage}%` : 'Steady progress'}
- Attendance Rate: ${attendancePct !== undefined && attendancePct !== null ? `${attendancePct}%` : 'Consistent'}
- Conduct & Discipline Score: ${conductScore !== undefined && conductScore !== null ? `${conductScore}/40` : 'Exemplary'}
- Teacher / Admin Highlights & Context: ${highlights || 'Consistent improvement in class participation, teamwork, and weekly assessments.'}

Return JSON with two string fields: "title" (max 12 words, inspiring headline) and "storyText" (3–4 well-crafted paragraphs celebrating real progress, character/conduct, community impact in Kiziba Camp / Karongi, and outlook).
`.trim();

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            systemInstruction:
              'You are the communications director for Igisubizo Academy in Karongi, Rwanda. Write dignified, uplifting, fact-grounded student and school success stories.',
          },
        });

        const rawText = response.text || '';
        let parsed: { title?: string; storyText?: string } = {};
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = {
            title: `${studentName} — Success Story at Igisubizo Academy`,
            storyText: rawText,
          };
        }

        if (!parsed.storyText) {
          res.status(502).json({ error: 'AI returned an empty story response.' });
          return;
        }

        res.json({
          title: parsed.title || `${studentName} — Success Story`,
          storyText: parsed.storyText,
          generatedAt: new Date().toISOString(),
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to generate AI success story.';
        res.status(500).json({ error: msg });
      }
    },
  );

  // 4. Vite Dev Middleware OR Production Static Serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Igisubizo Academy server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
