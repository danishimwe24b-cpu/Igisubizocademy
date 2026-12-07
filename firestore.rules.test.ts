/**
 * Security Rule Adversarial Verification Suite ("Dirty Dozen" Matrix)
 * Validates Firestore security invariants declared in security_spec.md.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update';
  path: string;
  expected: 'PERMISSION_DENIED';
  reason: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated student read',
    operation: 'get',
    path: '/students/stu_1',
    expected: 'PERMISSION_DENIED',
    reason: 'isStaff() requires verified authentication.',
  },
  {
    id: 2,
    name: 'Unverified admin email spoof',
    operation: 'create',
    path: '/students/stu_1',
    expected: 'PERMISSION_DENIED',
    reason: 'isVerified() requires request.auth.token.email_verified == true.',
  },
  {
    id: 3,
    name: 'Self-assigned admin escalation',
    operation: 'create',
    path: '/admins/attackerUid',
    expected: 'PERMISSION_DENIED',
    reason: 'Only bootstrap admin can create their own admins/{uid} entry.',
  },
  {
    id: 4,
    name: 'Self-assigned admin role in users collection',
    operation: 'create',
    path: '/users/attackerUid',
    expected: 'PERMISSION_DENIED',
    reason: 'Non-admin users can only create teacher role linked to an admin-created teacher record matching verified email.',
  },
  {
    id: 5,
    name: 'Shadow ghost field injection on payment',
    operation: 'create',
    path: '/payments/stu_1_2026-12',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidPaymentRecord enforces strict keys().hasOnly allowlist.',
  },
  {
    id: 6,
    name: 'Document ID poisoning (>128 chars)',
    operation: 'create',
    path: `/students/${'a'.repeat(200)}`,
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$.',
  },
  {
    id: 7,
    name: 'Payload size exhaustion on expense notes',
    operation: 'create',
    path: '/expenses/exp_1',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidExpenseRecord enforces notes.size() <= 240.',
  },
  {
    id: 8,
    name: 'Client-forged timestamp on payment',
    operation: 'create',
    path: '/payments/stu_1_2026-12',
    expected: 'PERMISSION_DENIED',
    reason: 'createdAt == request.time and updatedAt == request.time enforced.',
  },
  {
    id: 9,
    name: 'Immutable createdBy tampering on student update',
    operation: 'update',
    path: '/students/stu_1',
    expected: 'PERMISSION_DENIED',
    reason: 'incoming().createdBy == existing().createdBy enforced.',
  },
  {
    id: 10,
    name: 'Orphaned grade record for missing student',
    operation: 'create',
    path: '/grades/missing_Mathematics_Term_1',
    expected: 'PERMISSION_DENIED',
    reason: 'exists(/students/$(incoming().studentId)) enforced.',
  },
  {
    id: 11,
    name: 'Teacher attempting to record school fee payment',
    operation: 'create',
    path: '/payments/stu_1_2026-12',
    expected: 'PERMISSION_DENIED',
    reason: 'payments writes are strictly restricted to isAdmin().',
  },
  {
    id: 12,
    name: 'Teacher reading another teacher PII document',
    operation: 'get',
    path: '/teachers/other_teacher',
    expected: 'PERMISSION_DENIED',
    reason: 'teachers read restricted to isAdmin() or matching verified email.',
  },
];
