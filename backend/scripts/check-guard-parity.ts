/**
 * Proves that replacing a requireRole guard with requirePermission does not
 * revoke anyone's access.
 *
 * Migrating 392 guards is only safe if each swap is a superset of what the role
 * tier allowed. That is easy to get wrong by eye: mapping the hospital read
 * tier onto `ward:read` silently locked `admin` out of the bed board, because
 * the admin identity preset never carried that permission. This check caught
 * it before the code changed, and exists so the next domain cannot repeat it.
 *
 * Add a row per endpoint as it migrates. A row removed from here is a claim
 * nobody is checking any more.
 */
import { LEGACY_ROLE_PRESETS } from '@connected-care/db';

type Row = [endpoint: string, rolesBefore: string[], permissionAfter: string];

// The old requireRole admitted backend_admin to any route listing 'admin',
// via a superuser clause rather than membership. Include it, or the parity
// claim understates what access existed.
const withSuperuser = (roles: string[]) =>
  roles.includes('admin') && !roles.includes('backend_admin') ? [...roles, 'backend_admin'] : roles;

const STRUCTURE = withSuperuser(['org_owner', 'admin']);
const FLOOR_WRITE = withSuperuser(['org_owner', 'admin', 'assistant', 'doctor']);
const FLOOR_READ = withSuperuser(['org_owner', 'admin', 'assistant', 'doctor', 'lab_tech', 'backend_admin']);

/** hospital.ts — migrated 2026-10-22. */
const HOSPITAL: Row[] = [
  ['GET /org/hospital/overview', FLOOR_READ, 'ward:read'],
  ['GET /org/hospital/departments', FLOOR_READ, 'ward:read'],
  ['POST /org/hospital/departments', STRUCTURE, 'ward:administer'],
  ['PATCH /org/hospital/departments/:id', STRUCTURE, 'ward:administer'],
  ['GET /org/hospital/wards', FLOOR_READ, 'ward:read'],
  ['POST /org/hospital/wards', STRUCTURE, 'ward:administer'],
  ['PATCH /org/hospital/wards/:id', STRUCTURE, 'ward:administer'],
  ['GET /org/hospital/beds', FLOOR_READ, 'ward:read'],
  ['POST /org/hospital/beds', STRUCTURE, 'ward:administer'],
  ['PATCH /org/hospital/beds/:id', FLOOR_WRITE, 'bed:update'],
  ['GET /org/hospital/admissions', FLOOR_READ, 'admission:read'],
  ['POST /org/hospital/admissions', FLOOR_WRITE, 'admission:create'],
  ['POST /org/hospital/admissions/:id/transfer', FLOOR_WRITE, 'admission:transfer'],
  ['POST /org/hospital/admissions/:id/discharge', FLOOR_WRITE, 'admission:discharge'],
];

/** lab.ts and lab-orders.ts — candidate mapping, not yet migrated. */
const LAB: Row[] = [
  ['GET /lab/tests', withSuperuser(['lab_tech', 'admin', 'doctor', 'assistant']), 'labtest:read'],
  ['POST /lab/tests', withSuperuser(['lab_tech', 'admin']), 'labtest:administer'],
  ['GET /lab/worklist', withSuperuser(['lab_tech', 'admin']), 'worklist:read'],
  ['POST /lab/orders/:id/specimen', withSuperuser(['lab_tech', 'admin']), 'specimen:receive'],
  ['GET /lab/orders/:id', withSuperuser(['lab_tech', 'admin', 'doctor', 'assistant']), 'result:read'],
  ['PUT /lab/orders/:id/results', withSuperuser(['lab_tech', 'admin']), 'result:enter'],
  // Not withSuperuser: platform staff are deliberately excluded from clinical
  // sign-off, which the handler used to enforce by role and the preset now does.
  ['POST /lab/orders/:id/verify', ['lab_tech', 'admin', 'doctor'], 'result:verify'],
  ['GET /patients/:id/lab-results', withSuperuser(['doctor', 'assistant', 'admin', 'lab_tech']), 'result:read'],
  ['GET /lab-orders', withSuperuser(['doctor', 'assistant', 'admin']), 'laborder:read'],
  ['POST /lab-orders', withSuperuser(['doctor', 'assistant', 'admin']), 'laborder:create'],
  ['PATCH /lab-orders/:id', withSuperuser(['doctor', 'assistant', 'admin']), 'laborder:update'],
];

/** billing.ts — candidate mapping, not yet migrated. */
const BILLING = withSuperuser(['assistant', 'admin', 'doctor', 'lab_tech', 'org_owner']);
const BILLING_ADMIN = withSuperuser(['admin', 'org_owner']);

const BILLING_ROWS: Row[] = [
  ['GET /billing/services', BILLING, 'pricelist:read'],
  ['POST /billing/services', BILLING_ADMIN, 'pricelist:administer'],
  ['POST /invoices', BILLING, 'invoice:create'],
  ['POST /invoices/from-lab-order/:id', BILLING, 'invoice:create'],
  ['GET /invoices', BILLING, 'invoice:read'],
  ['GET /invoices/:id', BILLING, 'invoice:read'],
  ['POST /invoices/:id/payments', BILLING, 'payment:record'],
  ['POST /invoices/:id/void', BILLING_ADMIN, 'invoice:void'],
  ['GET /billing/day-end', BILLING, 'report:read'],
  ['GET /billing/dues', BILLING, 'invoice:read'],
];

/**
 * patients.ts — only the routes with a genuine role tier that excludes
 * patients. The rest of that file is deliberately left alone:
 *
 *   - Routes on bare requireAuth do their authorization inside the handler by
 *     scoping to the caller (a patient reads their own record, a doctor reads
 *     their org's). Replacing the guard with a permission would lock patients
 *     out of their own data, which is the narrowing this check exists to stop.
 *   - POST /patients/:id/avatar and /reports include 'patient' in their tier,
 *     so they need self-scoped authority the vocabulary cannot express yet.
 */
const CLINIC_STAFF = withSuperuser(['doctor', 'assistant', 'admin']);

const PATIENT_ROWS: Row[] = [
  ['GET /patients/:id/family', CLINIC_STAFF, 'patient:read'],
  ['POST /patients', CLINIC_STAFF, 'patient:create'],
  ['PATCH /patients/:id', CLINIC_STAFF, 'patient:update'],
  ['GET /vitals/alerts', CLINIC_STAFF, 'vitals:read'],
  ['POST /patients/:id/vitals', CLINIC_STAFF, 'vitals:create'],
  ['DELETE /patients/:id', withSuperuser(['admin']), 'patient:delete'],
  ['POST /patients/:id/purge', withSuperuser(['admin']), 'patient:purge'],
  ['GET /patients/:id/history', withSuperuser(['doctor', 'admin']), 'encounter:read'],
];

/**
 * Scheduling — appointments.ts, queue.ts, availability.ts, checkin.ts.
 *
 * Patient-facing routes are all /me/... under requireRole('patient') and stay
 * that way: they resolve the caller's own record, and the patient preset is
 * deliberately empty.
 *
 * The queue tiers differ per endpoint and are not flattened. Checking a patient
 * in (desk work), calling the next patient (the doctor's own queue) and pausing
 * it are three authorities, not one — mapping them all to queue:update would
 * hand an assistant call-next and an admin pause.
 */
const DESK = withSuperuser(['assistant', 'doctor']);
const CONSULT_ROOM = withSuperuser(['doctor', 'admin']);
const OWN_HOURS = withSuperuser(['doctor', 'assistant']);

const SCHEDULING_ROWS: Row[] = [
  ['GET /appointments/requests', CLINIC_STAFF, 'appointment:read'],
  ['POST /appointments/requests', CLINIC_STAFF, 'appointment:create'],
  ['POST /appointments/requests/:id/approve', CLINIC_STAFF, 'appointment:update'],
  ['POST /appointments/requests/:id/decline', CLINIC_STAFF, 'appointment:update'],
  ['POST /appointments/:id/cancel', CLINIC_STAFF, 'appointment:cancel'],
  ['POST /appointments/:id/complete', CLINIC_STAFF, 'appointment:update'],
  ['POST /appointments/:id/no-show', CLINIC_STAFF, 'appointment:update'],
  ['POST /appointments/:id/reschedule', CLINIC_STAFF, 'appointment:update'],
  ['POST /appointment-slots', CONSULT_ROOM, 'slot:administer'],
  ['DELETE /appointment-slots/:id', CONSULT_ROOM, 'slot:administer'],
  ['POST /queue/check-in', DESK, 'queue:checkin'],
  ['PATCH /queue/entries/:id/diagnosis', DESK, 'queue:checkin'],
  ['POST /queue/call-next', CONSULT_ROOM, 'queue:update'],
  ['POST /queue/complete', CONSULT_ROOM, 'queue:update'],
  ['POST /queue/skip', CONSULT_ROOM, 'queue:update'],
  ['POST /queue/pause', ['doctor'], 'queue:pause'],
  ['GET /me/availability', OWN_HOURS, 'availability:manage'],
  ['PUT /me/availability', OWN_HOURS, 'availability:manage'],
  ['GET /me/day-overrides', OWN_HOURS, 'availability:manage'],
  ['PUT /me/day-overrides', OWN_HOURS, 'availability:manage'],
  ['DELETE /me/day-overrides/:id', OWN_HOURS, 'availability:manage'],
  ['GET /chambers/:id/checkin-code', CONSULT_ROOM, 'checkin:administer'],
  ['POST /chambers/:id/checkin-code', CONSULT_ROOM, 'checkin:administer'],
];

/**
 * prescriptions.ts and clinical-docs.ts — candidate mapping.
 *
 * GET /prescriptions/:id stays on requireAuth: it serves a patient their own
 * prescription and staff the org's, scoped inside the handler.
 *
 * The void handler keeps its `request.user.role === 'admin'` check, which is
 * identity scoping rather than authority — a doctor voids only their own
 * prescriptions, an admin any in the organisation. A grant alone therefore
 * cannot make a non-doctor void one, and that is correct: owning a
 * prescription requires a doctor profile.
 */
const DOCTOR_ONLY = withSuperuser(['doctor']);
const DOCTOR_ADMIN = withSuperuser(['doctor', 'admin']);

const CLINICAL_ROWS: Row[] = [
  ['POST /prescriptions', DOCTOR_ONLY, 'prescription:create'],
  ['PUT /prescriptions/:id', DOCTOR_ONLY, 'prescription:update'],
  ['POST /prescriptions/:id/issue', DOCTOR_ONLY, 'prescription:issue'],
  ['POST /prescriptions/:id/void', DOCTOR_ADMIN, 'prescription:void'],
  ['POST /prescriptions/:id/resend-sms', DOCTOR_ADMIN, 'prescription:resend'],
  ['GET /patients/:patientId/prescriptions/draft', DOCTOR_ONLY, 'prescription:read'],
  ['GET /refills', CLINIC_STAFF, 'refill:read'],
  ['POST /refills/:id/approve', CLINIC_STAFF, 'refill:approve'],
  ['POST /refills/:id/decline', CLINIC_STAFF, 'refill:approve'],
  ['GET /patients/:id/referrals', DOCTOR_ADMIN, 'referral:read'],
  ['POST /patients/:id/referrals', DOCTOR_ADMIN, 'referral:create'],
  ['GET /patients/:id/referrals/:referralId/receipt', DOCTOR_ADMIN, 'referral:read'],
  ['GET /patients/:id/consents', DOCTOR_ADMIN, 'consent:read'],
  ['POST /patients/:id/consents', DOCTOR_ADMIN, 'consent:create'],
  ['GET /patients/:id/certificates', DOCTOR_ADMIN, 'certificate:read'],
  ['POST /patients/:id/certificates', DOCTOR_ADMIN, 'certificate:create'],
  ['GET /patients/:id/certificates/:certId/receipt', DOCTOR_ADMIN, 'certificate:read'],
];

/**
 * platform.ts and org.ts.
 *
 * platform.ts is uniform: every route sits behind
 * [requireRole('backend_admin'), assertBackendIpAllowlist]. The file's own
 * comment is explicit that the platform-staff `admin` role is excluded on
 * purpose — it uses /admin/* instead — so this maps to platform:administer,
 * which only the backend_admin identity preset and the System Owner job role
 * hold. The IP allowlist stays alongside the permission; it is a network
 * control, not an authority.
 */
const PLATFORM_ONLY = ['backend_admin'];
const OWNER_ONLY = ['org_owner'];

const PLATFORM_ROWS: Row[] = [
  ['ALL /platform/* (43 routes)', PLATFORM_ONLY, 'platform:administer'],
  ['GET /org/overview', OWNER_ONLY, 'org:read'],
  ['GET /org/activity', OWNER_ONLY, 'report:read'],
  ['POST /org/announcements', OWNER_ONLY, 'org:administer'],
  ['POST /org/logo', OWNER_ONLY, 'org:administer'],
  ['GET /org/billing', OWNER_ONLY, 'ledger:read'],
  ['GET /org/doctors', OWNER_ONLY, 'user:read'],
  ['POST /org/doctors', OWNER_ONLY, 'user:administer'],
  ['PATCH /org/doctors/:id/active', OWNER_ONLY, 'user:administer'],
];

/** admin-mgmt.ts — the clinic admin console. */
const CLINIC_ADMIN = withSuperuser(['admin', 'backend_admin']);
const ADMIN_OR_DOCTOR = withSuperuser(['admin', 'doctor']);

const ADMIN_MGMT_ROWS: Row[] = [
  ['GET /admin/organization', CLINIC_ADMIN, 'org:read'],
  ['PATCH /admin/organization', CLINIC_ADMIN, 'org:administer'],
  ['POST /admin/doctors', CLINIC_ADMIN, 'user:administer'],
  ['POST /admin/staff', CLINIC_ADMIN, 'user:administer'],
  ['POST /admin/staff/invites', CLINIC_ADMIN, 'user:administer'],
  ['PATCH /admin/doctors/:id', CLINIC_ADMIN, 'user:administer'],
  ['DELETE /admin/doctors/:id', CLINIC_ADMIN, 'user:administer'],
  ['GET /admin/doctors', CLINIC_ADMIN, 'user:read'],
  ['PATCH /admin/doctors/:id/subscription', CLINIC_ADMIN, 'org:administer'],
  ['PATCH /admin/users/:id', CLINIC_ADMIN, 'user:administer'],
  ['GET /admin/prescriptions', ADMIN_OR_DOCTOR, 'prescription:read'],
  ['GET /admin/chambers', ADMIN_OR_DOCTOR, 'chamber:read'],
  ['POST /admin/chambers', CLINIC_ADMIN, 'chamber:administer'],
  ['PATCH /admin/chambers/:id', CLINIC_ADMIN, 'chamber:administer'],
  ['DELETE /admin/chambers/:id', CLINIC_ADMIN, 'chamber:administer'],
  ['GET /admin/export/patients.csv', CLINIC_ADMIN, 'patient:export'],
  ['GET /admin/export/prescriptions.csv', CLINIC_ADMIN, 'report:export'],
  ['POST /admin/drugs', CLINIC_ADMIN, 'medicine:administer'],
  ['PATCH /admin/drugs/:id', CLINIC_ADMIN, 'medicine:administer'],
  ['DELETE /admin/drugs/:id', CLINIC_ADMIN, 'medicine:administer'],
  ['GET /admin/api-map', CLINIC_ADMIN, 'org:read'],
];

/** desk.ts and the org-wide route in dashboard.ts. */
const DESK_BILLING = withSuperuser(['assistant', 'admin']);
const DESK_PLUS_DOCTOR = withSuperuser(['assistant', 'admin', 'doctor']);

const DESK_ROWS: Row[] = [
  ['GET /desk/billing', DESK_BILLING, 'invoice:read'],
  ['POST /desk/billing', DESK_BILLING, 'invoice:create'],
  ['PATCH /desk/billing/:appointmentId', DESK_BILLING, 'payment:record'],
  ['GET /desk/billing/:appointmentId/receipt', DESK_PLUS_DOCTOR, 'invoice:read'],
  ['GET /desk/billing/day-end', DESK_PLUS_DOCTOR, 'report:read'],
  ['GET /admin/staff', withSuperuser(['admin']), 'user:read'],
];

/**
 * cms.ts and blood-support.ts — both uniformly requireRole('admin'), so the
 * gain is per-authority granularity rather than a change in who can reach them.
 * Editing public content and reverting it are separated from reading it, and
 * the donor register's write operations from its reads.
 */
const ADMIN_TIER = withSuperuser(['admin']);

const CMS_BLOOD_ROWS: Row[] = [
  ['GET /admin/content', ADMIN_TIER, 'content:read'],
  ['PUT /admin/content/:key', ADMIN_TIER, 'content:administer'],
  ['GET /admin/content/:key/history', ADMIN_TIER, 'content:read'],
  ['POST /admin/content/:key/revert', ADMIN_TIER, 'content:administer'],
  ['GET /admin/settings', ADMIN_TIER, 'org:read'],
  ['PUT /admin/settings', ADMIN_TIER, 'org:administer'],
  ['GET /admin/theme', ADMIN_TIER, 'org:read'],
  ['PUT /admin/theme', ADMIN_TIER, 'org:administer'],
  ['GET /admin/feature-flags', ADMIN_TIER, 'org:read'],
  ['PUT /admin/feature-flags', ADMIN_TIER, 'org:administer'],
  ['GET /admin/blood/donors', ADMIN_TIER, 'blood:read'],
  ['POST /admin/blood/donors', ADMIN_TIER, 'blood:administer'],
  ['PATCH /admin/blood/donors/:id', ADMIN_TIER, 'blood:administer'],
  ['DELETE /admin/blood/donors/:id', ADMIN_TIER, 'blood:administer'],
  ['GET /admin/blood/requests', ADMIN_TIER, 'blood:read'],
  ['PATCH /admin/blood/requests/:id', ADMIN_TIER, 'blood:administer'],
  ['GET /admin/blood/contacts', ADMIN_TIER, 'blood:read'],
  ['GET /admin/blood/email-logs', ADMIN_TIER, 'blood:read'],
  // Exporting the donor register is personal data leaving the system, not a read.
  ['GET /admin/blood/donors/export', ADMIN_TIER, 'report:export'],
];

/** assistants.ts and inventory.ts — migrated 2026-10-27. */
const DELEGATION = withSuperuser(['doctor', 'admin']);
const STOCK = withSuperuser(['doctor', 'assistant', 'admin', 'org_owner']);

const STAFF_STOCK_ROWS: Row[] = [
  ['GET /assistants', DELEGATION, 'assistant:read'],
  ['POST /assistants/invites', DELEGATION, 'assistant:administer'],
  // Doctor-only before: requireRole('doctor') never triggered the superuser
  // clause, so neither admin nor platform staff reached it.
  ['POST /assistants/:id/revoke', ['doctor'], 'assistant:administer'],
  ['GET /audit', ADMIN_OR_DOCTOR, 'audit:read'],
  // The route requires audit:read as well; the row above is the claim for it.
  ['GET /audit/export.csv', ADMIN_OR_DOCTOR, 'audit:export'],
  ['GET /inventory', STOCK, 'inventory:read'],
  ['POST /inventory', STOCK, 'inventory:administer'],
  ['PATCH /inventory/:id', STOCK, 'inventory:adjust'],
  ['DELETE /inventory/:id', STOCK, 'inventory:administer'],
  ['GET /pharmacy/orders', CLINIC_STAFF, 'pharmacy:read'],
  // The handler additionally demands inventory:adjust, but only when the
  // body asks to deduct stock, so it is not a guard claim.
  ['PATCH /pharmacy/orders/:id', CLINIC_STAFF, 'pharmacy:dispense'],
  // One shared guard over 16 endpoints in integrations.ts, POST
  // /billing/verify included. The IP allowlist still applies on top, and so
  // does platformOrgGuard, which since 2026-10-28 refuses a clinic `admin`:
  // the permission claim below is unchanged, but that narrowing is deliberate
  // (tests/db/privilege-escalation.test.ts) and must not be "restored".
  ['* /integrations/* (16 endpoints)', ['admin', 'backend_admin'], 'integration:administer'],
];

/** report-extraction.ts, intake.ts, reviews.ts, vaccinations.ts, messages.ts
 *  — migrated 2026-10-27. */
const CAPTURE_ROWS: Row[] = [
  ['GET /reports/:id/extraction', CLINIC_STAFF, 'extraction:read'],
  ['POST /reports/:id/extraction', CLINIC_STAFF, 'extraction:run'],
  ['PATCH /reports/:id/extraction', CLINIC_STAFF, 'extraction:correct'],
  ['GET /patients/:id/report-values', CLINIC_STAFF, 'extraction:read'],
  ['GET /patients/:id/intake', CLINIC_STAFF, 'intake:read'],
  ['PATCH /patients/:id/intake/:id/reviewed', CLINIC_STAFF, 'intake:review'],
  ['GET /vaccinations', CLINIC_STAFF, 'vaccination:read'],
  ['GET /messages/inbox', CLINIC_STAFF, 'message:read'],
  ['GET /admin/reviews', ADMIN_TIER, 'review:read'],
  ['PATCH /admin/reviews/:id', ADMIN_TIER, 'review:moderate'],
  // Not a migration: GET and POST /patients/:id/messages carried requireAuth
  // alone, so the rows below record a deliberate NARROWING. Any signed-in
  // staff member could read and post into any patient's thread; the staff
  // path now needs the permission, and the patient path is unchanged. Parity
  // holds for the roles the feature is for, and lab_tech and org_owner lose
  // an access nobody intended them to have.
  ['GET /patients/:id/messages (staff path)', CLINIC_STAFF, 'message:read'],
  ['POST /patients/:id/messages (staff path)', CLINIC_STAFF, 'message:reply'],
  // record-share.ts: one shared `doctorGuard` became five permissions.
  ['GET /patients/:id/record-shares', ADMIN_OR_DOCTOR, 'recordshare:read'],
  ['POST /patients/:id/record-shares', ADMIN_OR_DOCTOR, 'recordshare:create'],
  ['DELETE /patients/:id/record-shares/:shareId', ADMIN_OR_DOCTOR, 'recordshare:revoke'],
  ['GET /record-shares/lookup', ADMIN_OR_DOCTOR, 'recordshare:lookup'],
  ['POST /record-shares/import', ADMIN_OR_DOCTOR, 'recordshare:import'],
  // The one route in payments.ts that is about the organisation rather than
  // about whose subscription applies.
  ['GET /billing/gateway', ADMIN_TIER, 'org:read'],
];

const ROWS: Row[] = [...HOSPITAL, ...LAB, ...BILLING_ROWS, ...PATIENT_ROWS, ...SCHEDULING_ROWS, ...CLINICAL_ROWS, ...PLATFORM_ROWS, ...ADMIN_MGMT_ROWS, ...DESK_ROWS, ...CMS_BLOOD_ROWS, ...STAFF_STOCK_ROWS, ...CAPTURE_ROWS];

let gaps = 0;
for (const [endpoint, before, after] of ROWS) {
  const missing = before.filter((role) => !new Set(LEGACY_ROLE_PRESETS[role] ?? []).has(after));
  if (missing.length) {
    console.log(`  GAP   ${endpoint.padEnd(44)} ${after.padEnd(22)} would revoke: ${missing.join(', ')}`);
    gaps++;
  } else {
    console.log(`  ok    ${endpoint.padEnd(44)} ${after}`);
  }
}

/**
 * backend_admin holds everything the platform can do, so a missing permission
 * normally means the superset seed is broken. The exception is deliberate:
 * operating the platform is not authority to sign out a patient's result, and
 * the lab handler used to enforce that by inspecting the role enum. Anything
 * excluded here must be listed, so the exclusion is a decision on the record
 * rather than a gap nobody noticed.
 */
const DELIBERATELY_WITHHELD_FROM_PLATFORM = new Set([
  'result:verify', 'queue:checkin', 'queue:pause',
  'prescription:create', 'prescription:update', 'prescription:issue',
]);

const superuser = new Set(LEGACY_ROLE_PRESETS.backend_admin ?? []);
const unheld = [...new Set(ROWS.map((r) => r[2]))].filter(
  (perm) => !superuser.has(perm) && !DELIBERATELY_WITHHELD_FROM_PLATFORM.has(perm),
);
if (unheld.length) {
  console.log(`  GAP   backend_admin is missing: ${unheld.join(', ')}`);
  gaps++;
}

// A withheld permission that the superuser turns out to hold means the
// exclusion silently stopped applying.
const leaked = [...DELIBERATELY_WITHHELD_FROM_PLATFORM].filter((perm) => superuser.has(perm));
if (leaked.length) {
  console.log(`  GAP   platform superuser should not hold: ${leaked.join(', ')}`);
  gaps++;
}

console.log(
  gaps
    ? `\n${gaps} mapping(s) would revoke access — widen the identity preset before migrating`
    : `\nall ${ROWS.length} mappings preserve access`,
);
process.exit(gaps ? 1 : 0);
