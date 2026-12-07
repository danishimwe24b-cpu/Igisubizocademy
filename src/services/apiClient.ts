// In-memory Bearer session client (never persisted to localStorage/sessionStorage)

export interface AuthStatusResponse {
  adminUsername: string;
  adminClaimed: boolean;
  hasEnvAdminPasscode: boolean;
  staffCount: number;
}

export interface CredentialUser {
  uid: string;
  username: string;
  displayName: string;
  role: 'admin' | 'teacher';
  teacherId?: string;
  positionTitle?: string;
  exp: number;
}

let inMemorySessionToken: string | null = null;

export function setApiSessionToken(token: string | null) {
  inMemorySessionToken = token;
}

export function getApiSessionToken(): string | null {
  return inMemorySessionToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemorySessionToken) {
    headers.Authorization = `Bearer ${inMemorySessionToken}`;
  }
  const resp = await fetch(url, {
    ...options,
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return apiFetch<AuthStatusResponse>('/api/auth/status');
}

export async function claimAdminCredentials(
  username: string,
  password: string,
): Promise<{ token: string; user: CredentialUser }> {
  const res = await apiFetch<{ token: string; user: CredentialUser }>(
    '/api/auth/claim-admin',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
  );
  setApiSessionToken(res.token);
  return res;
}

export async function loginWithCredentials(
  username: string,
  password: string,
): Promise<{ token: string; user: CredentialUser }> {
  const res = await apiFetch<{ token: string; user: CredentialUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
  );
  setApiSessionToken(res.token);
  return res;
}

export async function upsertStaffCredential(payload: {
  id: string;
  username: string;
  displayName: string;
  password?: string;
  teacherId?: string;
  positionTitle?: string;
  active?: boolean;
}): Promise<void> {
  await apiFetch('/api/auth/staff', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteStaffCredential(staffId: string): Promise<void> {
  await apiFetch(`/api/auth/staff/${encodeURIComponent(staffId)}`, {
    method: 'DELETE',
  });
}

export async function changeCredentialPassword(
  newPassword: string,
  targetStaffId?: string,
): Promise<void> {
  await apiFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ newPassword, targetStaffId }),
  });
}

export interface WorkspaceMutationOp {
  type: 'set' | 'patch' | 'delete';
  collection: string;
  id?: string;
  data?: unknown;
}

export async function fetchWorkspaceSnapshot(): Promise<Record<string, unknown>> {
  return apiFetch<Record<string, unknown>>('/api/workspace');
}

export async function mutateWorkspace(
  operations: WorkspaceMutationOp[],
): Promise<void> {
  if (!inMemorySessionToken || operations.length === 0) return;
  await apiFetch('/api/workspace/mutate', {
    method: 'POST',
    body: JSON.stringify({ operations }),
  });
}

export async function generateAiWeeklyReportSummary(payload: {
  weekLabel: string;
  schoolName: string;
  reports: Array<{
    teacherName: string;
    positionTitle?: string;
    weekStartDate: string;
    accomplishments: string;
    challenges?: string;
    nextWeekPlan: string;
    attendanceHighlight?: string;
  }>;
  metrics: {
    activeStudents: number;
    staffCount: number;
    completedTasks: number;
    totalTasks: number;
  };
}): Promise<{ summaryText: string; generatedAt: string }> {
  return apiFetch('/api/ai/weekly-report-summary', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function generateAiSuccessStory(payload: {
  studentName: string;
  className?: string;
  academicAverage?: number | null;
  attendancePct?: number | null;
  conductScore?: number | null;
  highlights: string;
  tone: string;
}): Promise<{ title: string; storyText: string; generatedAt: string }> {
  return apiFetch('/api/ai/success-story', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
