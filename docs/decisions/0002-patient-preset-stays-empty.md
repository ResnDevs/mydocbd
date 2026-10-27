# 0002 — The patient preset holds no permissions

**Context.** Patients use the same API as staff. It is tempting to give the
patient preset `invoice:read` so a patient can read their invoices.

**Decision.** The patient preset is empty, and a test asserts it
(`backend/tests/unit/rbac-catalog.test.ts`).

**Why.** The permission vocabulary has no notion of "mine". `invoice:read` means
"read invoices in this organisation". It was briefly added to the patient
preset to mean "my own", and the moment `GET /invoices` was gated on it, every
patient could read the whole facility's invoice list. The per-role HTTP check
caught it.

**Consequences.** Patient-facing routes stay on `requireRole('patient')` and
resolve their subject from the session. Routes that admit staff **or** the
patient the record belongs to keep a role guard and resolve ownership in the
handler, through `backend/apps/api/src/lib/record-access.ts`.

**Commit.** `8d44f1b`.
