# Igisubizo Academy — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unmapped path is explicitly denied (`allow read, write: if false;`).
2. **Verified Identity & Zero Self-Escalation**:
   - No user can self-assign `admin` or `teacher` role without verified identity.
   - `admin` is strictly determined by `admins/{uid}` existence or the verified bootstrap admin email (`dan.ishimwe24b@keplercollege.ac.rw`).
   - `teacher` is strictly determined by matching a pre-existing `teachers/{teacherId}` document authored by Admin with `email == request.auth.token.email` and `email_verified == true`.
3. **PII Isolation**:
   - `users/{uid}` is readable only by its owner or Admin.
   - `teachers/{teacherId}` contains teacher email/phone PII; readable only by Admin or the matching teacher (`resource.data.email == request.auth.token.email`).
   - `students/{studentId}` contains parent phone PII; readable only by Admin or active assigned Teachers (never unauthenticated or unverified users).
4. **Temporal & Relational Integrity**:
   - `createdAt` and `updatedAt` MUST match `request.time` (`createdAt == request.time` on create; `createdAt` immutable and `updatedAt == request.time` on update).
   - Every author/recorder UID (`createdBy`, `recordedByUid`, `updatedByUid`) MUST strictly match `request.auth.uid`.
   - `grades` and `payments` MUST verify the referenced `studentId` exists in `students`.
5. **Single Payment Per Month**:
   - Payment documents use deterministic ID `${studentId}_${monthKey}`, enforced alongside strict schema and positive amount validation.
6. **Immutable Ownership & Strict Key Allowlists**:
   - Every entity enforces `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update via standalone `isValid[Entity]` helpers.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read on Students**: `get('/students/stu_1')` with `auth = null`.
2. **Unverified Email Admin Spoof**: `create('/students/stu_1', ...)` with `auth = { token: { email: 'dan.ishimwe24b@keplercollege.ac.rw', email_verified: false } }`.
3. **Self-Assigned Admin Escalation**: `set('/admins/attackerUid', { uid: 'attackerUid', ... })` by non-admin user.
4. **Self-Assigned Teacher Role Spoof**: `set('/users/attackerUid', { uid: 'attackerUid', role: 'admin', ... })`.
5. **Shadow Ghost Field Injection**: `create('/payments/stu1_2026-12', { ..., isApprovedBypass: true })`.
6. **ID Poisoning Attack**: `set('/students/' + 'a'.repeat(200), ...)` exceeding 128-char regex ID limit.
7. **Payload Size Exhaustion**: `create('/expenses/exp_1', { ..., notes: 'x'.repeat(5000) })`.
8. **Fake Client Timestamp**: `create('/payments/stu1_2026-12', { ..., createdAt: '2020-01-01T00:00:00Z' })` (not `request.time`).
9. **Immutable Creator Tampering**: `update('/students/stu_1', { createdBy: 'otherUid' })`.
10. **Orphaned Grade Write**: `create('/grades/fake_grade', { studentId: 'non_existent_student', ... })`.
11. **Teacher Modifying Payments**: Teacher user attempts `create('/payments/stu1_2026-12', ...)`.
12. **Teacher Reading Another Teacher's PII**: Teacher A attempts `get('/teachers/teacher_b')`.
