/**
 * Runtime proof that migrating a domain from requireRole to requirePermission
 * preserved access, role by role and endpoint by endpoint.
 *
 * check-guard-parity.ts compares the mapping against the seeded presets, which
 * is a statement about data. This drives the real guards over HTTP and compares
 * the outcome against the role tiers as they were before the migration, which
 * is a statement about behaviour. Both are worth having: the first is fast and
 * catches a bad mapping before any code changes, the second catches a guard
 * wired to the wrong permission.
 *
 *   DATABASE_URL=... JWT_SECRET=test npx tsx scripts/check-hospital-guards.ts
 */
import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { hospitalRoutes } from '../apps/api/src/routes/hospital.js';
import { labRoutes } from '../apps/api/src/routes/lab.js';
import { billingRoutes } from '../apps/api/src/routes/billing.js';
import { patientRoutes } from '../apps/api/src/routes/patients.js';
import { appointmentRoutes } from '../apps/api/src/routes/appointments.js';
import { queueRoutes } from '../apps/api/src/routes/queue.js';
import { checkinRoutes } from '../apps/api/src/routes/checkin.js';
import { prescriptionRoutes } from '../apps/api/src/routes/prescriptions.js';
import { clinicalDocsRoutes } from '../apps/api/src/routes/clinical-docs.js';
import { orgRoutes } from '../apps/api/src/routes/org.js';
import { adminMgmtRoutes } from '../apps/api/src/routes/admin-mgmt.js';
import { deskRoutes } from '../apps/api/src/routes/desk.js';
import { dashboardRoutes } from '../apps/api/src/routes/dashboard.js';
import { bloodSupportRoutes } from '../apps/api/src/routes/blood-support.js';
import { assistantRoutes } from '../apps/api/src/routes/assistants.js';
import { inventoryRoutes } from '../apps/api/src/routes/inventory.js';
import { pharmacyRoutes } from '../apps/api/src/routes/pharmacy.js';
import { reportExtractionRoutes } from '../apps/api/src/routes/report-extraction.js';
import { intakeRoutes } from '../apps/api/src/routes/intake.js';
import { reviewRoutes } from '../apps/api/src/routes/reviews.js';
import { vaccinationRoutes } from '../apps/api/src/routes/vaccinations.js';
import { messageRoutes } from '../apps/api/src/routes/messages.js';
import { recordShareRoutes } from '../apps/api/src/routes/record-share.js';
import { paymentRoutes } from '../apps/api/src/routes/payments.js';

const prisma = new PrismaClient();
let failures = 0;

/**
 * The tiers as hospital.ts defined them before the migration — with one
 * wrinkle. The old requireRole carried a superuser clause:
 *
 *   role === 'backend_admin' && roles.includes('admin')
 *
 * so backend_admin reached every admin-gated route without being listed. A
 * tier table that ignores that understates the old access and makes a correct
 * migration look like a regression, which is exactly what it did on the first
 * run of this check. `withSuperuser` restores it.
 */
const withSuperuser = (roles: string[]) =>
  roles.includes('admin') && !roles.includes('backend_admin') ? [...roles, 'backend_admin'] : roles;

const STRUCTURE = withSuperuser(['org_owner', 'admin']);
const FLOOR_WRITE = withSuperuser(['org_owner', 'admin', 'assistant', 'doctor']);
const FLOOR_READ = withSuperuser(['org_owner', 'admin', 'assistant', 'doctor', 'lab_tech', 'backend_admin']);
const ALL = ['org_owner', 'admin', 'assistant', 'doctor', 'lab_tech', 'backend_admin', 'patient'];

const CATALOGUE = withSuperuser(['lab_tech', 'admin', 'doctor', 'assistant']);
const ORDERING = withSuperuser(['doctor', 'assistant', 'admin']);
const BENCH = withSuperuser(['lab_tech', 'admin']);
const BILLING = withSuperuser(['assistant', 'admin', 'doctor', 'lab_tech', 'org_owner']);
const BILLING_ADMIN = withSuperuser(['admin', 'org_owner']);
const CLINIC_STAFF = withSuperuser(['doctor', 'assistant', 'admin']);
const ADMIN_ONLY = withSuperuser(['admin']);
const DESK = withSuperuser(['assistant', 'doctor']);
const CONSULT_ROOM = withSuperuser(['doctor', 'admin']);
const DOCTOR_ONLY = withSuperuser(['doctor']);
// org.ts was org_owner-only; no superuser clause applied, its tier had no 'admin'.
const OWNER_ONLY = ['org_owner'];
const CLINIC_ADMIN = withSuperuser(['admin', 'backend_admin']);
const ADMIN_OR_DOCTOR = withSuperuser(['admin', 'doctor']);
const DESK_BILLING = withSuperuser(['assistant', 'admin']);
const DESK_PLUS_DOCTOR = withSuperuser(['assistant', 'admin', 'doctor']);
const DELEGATION = withSuperuser(['doctor', 'admin']);
const STOCK = withSuperuser(['doctor', 'assistant', 'admin', 'org_owner']);

/** Reads only — a write would need valid bodies and would mutate state. */
const READS: Array<[string, string[]]> = [
  ['/org/hospital/overview', FLOOR_READ],
  ['/org/hospital/departments', FLOOR_READ],
  ['/org/hospital/wards', FLOOR_READ],
  ['/org/hospital/beds', FLOOR_READ],
  ['/org/hospital/admissions', FLOOR_READ],
  ['/lab/tests', CATALOGUE],
  ['/lab/worklist', BENCH],
  ['/billing/services', BILLING],
  ['/invoices', BILLING],
  ['/billing/dues', BILLING],
  ['/billing/day-end', BILLING],
  ['/vitals/alerts', CLINIC_STAFF],
  ['/appointments/requests', CLINIC_STAFF],
  ['/chambers/00000000-0000-0000-0000-000000000000/checkin-code', CONSULT_ROOM],
  ['/refills', CLINIC_STAFF],
  ['/patients/00000000-0000-0000-0000-000000000000/referrals', CONSULT_ROOM],
  ['/patients/00000000-0000-0000-0000-000000000000/consents', CONSULT_ROOM],
  ['/patients/00000000-0000-0000-0000-000000000000/certificates', CONSULT_ROOM],
  ['/org/overview', OWNER_ONLY],
  ['/org/billing', OWNER_ONLY],
  ['/org/doctors', OWNER_ONLY],
  ['/admin/organization', CLINIC_ADMIN],
  ['/admin/doctors', CLINIC_ADMIN],
  ['/admin/chambers', ADMIN_OR_DOCTOR],
  ['/admin/export/patients.csv', CLINIC_ADMIN],
  ['/desk/billing', DESK_BILLING],
  ['/desk/billing/day-end', DESK_PLUS_DOCTOR],
  ['/admin/staff', CLINIC_ADMIN],
  ['/admin/blood/donors', withSuperuser(['admin'])],
  ['/admin/blood/requests', withSuperuser(['admin'])],
  ['/assistants', DELEGATION],
  ['/audit/export.csv', ADMIN_OR_DOCTOR],
  ['/audit', ADMIN_OR_DOCTOR],
  // The subscription guard runs after the permission guard, so an allowed
  // role on an unsubscribed fixture org gets 402 — still not 403.
  ['/inventory', STOCK],
  ['/pharmacy/orders', CLINIC_STAFF],
  ['/reports/00000000-0000-0000-0000-000000000000/extraction', CLINIC_STAFF],
  ['/patients/00000000-0000-0000-0000-000000000000/report-values', CLINIC_STAFF],
  ['/patients/00000000-0000-0000-0000-000000000000/intake', CLINIC_STAFF],
  ['/vaccinations', CLINIC_STAFF],
  ['/messages/inbox', CLINIC_STAFF],
  ['/admin/reviews', ADMIN_ONLY],
  // Narrowed, not migrated: this route still carries requireAuth and the
  // permission is checked inside the handler, so lab_tech and org_owner are
  // expected to be refused where they were formerly admitted. The patient
  // branch is not proven here — the fixture patient has no PatientProfile,
  // so they are refused for want of ownership rather than permission.
  ['/patients/00000000-0000-0000-0000-000000000000/messages', CLINIC_STAFF],
  ['/patients/00000000-0000-0000-0000-000000000000/record-shares', ADMIN_OR_DOCTOR],
  ['/record-shares/lookup', ADMIN_OR_DOCTOR],
  ['/billing/gateway', ADMIN_ONLY],
  // integrations.ts is not probed here: its guard chain also asserts a
  // backend IP allowlist and a platform-org check, so a 403 would not tell
  // you which of the three refused. Its one permission claim is in
  // check-guard-parity.ts instead.
];

/** Writes, probed with an empty body: authorization runs before validation, so
 *  403 vs "not 403" is the signal. A permitted caller gets 400 instead. */
const WRITES: Array<[string, string, string[]]> = [
  ['POST', '/org/hospital/departments', STRUCTURE],
  ['POST', '/org/hospital/wards', STRUCTURE],
  ['POST', '/org/hospital/beds', STRUCTURE],
  ['PATCH', '/org/hospital/beds/00000000-0000-0000-0000-000000000000', FLOOR_WRITE],
  ['POST', '/org/hospital/admissions', FLOOR_WRITE],
  ['POST', '/lab/tests', BENCH],
  ['POST', '/lab/orders/00000000-0000-0000-0000-000000000000/specimen', BENCH],
  ['PUT', '/lab/orders/00000000-0000-0000-0000-000000000000/results', BENCH],
  ['POST', '/lab/orders/00000000-0000-0000-0000-000000000000/verify', ['lab_tech', 'admin', 'doctor']],
  ['POST', '/billing/services', BILLING_ADMIN],
  ['POST', '/invoices', BILLING],
  ['POST', '/invoices/00000000-0000-0000-0000-000000000000/payments', BILLING],
  ['POST', '/invoices/00000000-0000-0000-0000-000000000000/void', BILLING_ADMIN],
  ['POST', '/patients', CLINIC_STAFF],
  ['PATCH', '/patients/00000000-0000-0000-0000-000000000000', CLINIC_STAFF],
  ['POST', '/patients/00000000-0000-0000-0000-000000000000/vitals', CLINIC_STAFF],
  ['DELETE', '/patients/00000000-0000-0000-0000-000000000000', ADMIN_ONLY],
  ['POST', '/patients/00000000-0000-0000-0000-000000000000/purge', ADMIN_ONLY],
  ['POST', '/appointments/requests', CLINIC_STAFF],
  ['POST', '/appointments/00000000-0000-0000-0000-000000000000/cancel', CLINIC_STAFF],
  ['POST', '/queue/check-in', DESK],
  ['POST', '/queue/call-next', CONSULT_ROOM],
  ['POST', '/queue/pause', ['doctor']],
  ['DELETE', '/appointment-slots/00000000-0000-0000-0000-000000000000', CONSULT_ROOM],
  ['POST', '/prescriptions', DOCTOR_ONLY],
  ['PUT', '/prescriptions/00000000-0000-0000-0000-000000000000', DOCTOR_ONLY],
  // Not withSuperuser: the handler's isAdmin check is `role === 'admin'`, so
  // backend_admin falls through to a DoctorProfile lookup and is refused —
  // unchanged from before the migration.
  ['POST', '/prescriptions/00000000-0000-0000-0000-000000000000/void', ['doctor', 'admin']],
  ['POST', '/refills/00000000-0000-0000-0000-000000000000/approve', CLINIC_STAFF],
  ['POST', '/patients/00000000-0000-0000-0000-000000000000/consents', CONSULT_ROOM],
  ['POST', '/org/announcements', OWNER_ONLY],
  ['POST', '/org/doctors', OWNER_ONLY],
  ['POST', '/admin/doctors', CLINIC_ADMIN],
  ['POST', '/admin/chambers', CLINIC_ADMIN],
  ['POST', '/admin/drugs', CLINIC_ADMIN],
  ['POST', '/admin/blood/donors', withSuperuser(['admin'])],
  ['POST', '/assistants/invites', DELEGATION],
  ['POST', '/assistants/00000000-0000-0000-0000-000000000000/revoke', DOCTOR_ONLY],
  ['POST', '/inventory', STOCK],
  ['PATCH', '/inventory/00000000-0000-0000-0000-000000000000', STOCK],
  ['DELETE', '/inventory/00000000-0000-0000-0000-000000000000', STOCK],
  ['PATCH', '/pharmacy/orders/00000000-0000-0000-0000-000000000000', CLINIC_STAFF],
  ['POST', '/reports/00000000-0000-0000-0000-000000000000/extraction', CLINIC_STAFF],
  ['PATCH', '/reports/00000000-0000-0000-0000-000000000000/extraction', CLINIC_STAFF],
  ['PATCH', '/patients/00000000-0000-0000-0000-000000000000/intake/00000000-0000-0000-0000-000000000000/reviewed', CLINIC_STAFF],
  ['PATCH', '/admin/reviews/00000000-0000-0000-0000-000000000000', ADMIN_ONLY],
  ['POST', '/patients/00000000-0000-0000-0000-000000000000/messages', CLINIC_STAFF],
  ['POST', '/patients/00000000-0000-0000-0000-000000000000/record-shares', ADMIN_OR_DOCTOR],
  ['DELETE', '/patients/00000000-0000-0000-0000-000000000000/record-shares/00000000-0000-0000-0000-000000000000', ADMIN_OR_DOCTOR],
  ['POST', '/record-shares/import', ADMIN_OR_DOCTOR],
];

/**
 * Widenings that were reviewed and accepted, rather than silently shipped.
 *
 * A migration can grant access the role tier did not, and the parity check
 * cannot see it — it only asks whether anyone lost access. Anything listed here
 * is a deliberate decision with a reason; anything not listed is a failure.
 */
const ACCEPTED_WIDENINGS: Array<{ role: string; method: string; url: string; why: string }> = [
  {
    role: 'org_owner',
    method: 'POST',
    url: '/patients',
    why: 'patient:create arrives via the front-desk bundle the owner needs for billing. The old tier (assistant, doctor, admin) excluded the owner incidentally, not deliberately: they already read every patient and administer the organisation.',
  },
  {
    role: 'org_owner',
    method: 'PATCH',
    url: '/patients/:id',
    why: 'Same bundle, same reasoning as POST /patients.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/appointments/requests',
    why: 'appointment:read arrives via the front-desk bundle. The old tier (doctor, assistant, admin) left the owner out incidentally; they already read every patient and run the facility, so reading its appointment book follows.',
  },
  {
    role: 'org_owner',
    method: 'POST',
    url: '/appointments/requests',
    why: 'Same bundle and reasoning as the read.',
  },
  {
    role: 'org_owner',
    method: 'POST',
    url: '/appointments/:id/cancel',
    why: 'Same bundle and reasoning as the read.',
  },
  {
    role: 'admin',
    method: 'GET',
    url: '/org/overview',
    why: 'org.ts and admin-mgmt.ts split by PORTAL, not by authority: the owner console and the admin console expose the same acts. admin already holds org:read / user:read / user:administer through /admin/organization and /admin/doctors, so reaching the owner-console equivalent grants nothing new in substance.',
  },
  {
    role: 'admin',
    method: 'GET',
    url: '/org/doctors',
    why: 'org.ts and admin-mgmt.ts split by PORTAL, not by authority: the owner console and the admin console expose the same acts. admin already holds org:read / user:read / user:administer through /admin/organization and /admin/doctors, so reaching the owner-console equivalent grants nothing new in substance.',
  },
  {
    role: 'admin',
    method: 'POST',
    url: '/org/announcements',
    why: 'org.ts and admin-mgmt.ts split by PORTAL, not by authority: the owner console and the admin console expose the same acts. admin already holds org:read / user:read / user:administer through /admin/organization and /admin/doctors, so reaching the owner-console equivalent grants nothing new in substance.',
  },
  {
    role: 'admin',
    method: 'POST',
    url: '/org/doctors',
    why: 'org.ts and admin-mgmt.ts split by PORTAL, not by authority: the owner console and the admin console expose the same acts. admin already holds org:read / user:read / user:administer through /admin/organization and /admin/doctors, so reaching the owner-console equivalent grants nothing new in substance.',
  },
  {
    role: 'backend_admin',
    method: 'GET',
    url: '/org/overview',
    why: 'org.ts and admin-mgmt.ts split by PORTAL, not by authority: the owner console and the admin console expose the same acts. backend_admin already holds org:read / user:read / user:administer through /admin/organization and /admin/doctors, so reaching the owner-console equivalent grants nothing new in substance.',
  },
  {
    role: 'backend_admin',
    method: 'GET',
    url: '/org/doctors',
    why: 'org.ts and admin-mgmt.ts split by PORTAL, not by authority: the owner console and the admin console expose the same acts. backend_admin already holds org:read / user:read / user:administer through /admin/organization and /admin/doctors, so reaching the owner-console equivalent grants nothing new in substance.',
  },
  {
    role: 'backend_admin',
    method: 'POST',
    url: '/org/announcements',
    why: 'org.ts and admin-mgmt.ts split by PORTAL, not by authority: the owner console and the admin console expose the same acts. backend_admin already holds org:read / user:read / user:administer through /admin/organization and /admin/doctors, so reaching the owner-console equivalent grants nothing new in substance.',
  },
  {
    role: 'backend_admin',
    method: 'POST',
    url: '/org/doctors',
    why: 'org.ts and admin-mgmt.ts split by PORTAL, not by authority: the owner console and the admin console expose the same acts. backend_admin already holds org:read / user:read / user:administer through /admin/organization and /admin/doctors, so reaching the owner-console equivalent grants nothing new in substance.',
  },
  {
    role: 'backend_admin',
    method: 'GET',
    url: '/org/billing',
    why: 'Holds ledger:read as the platform superuser. The old tier was org_owner-only with no admin in it, so the superuser clause did not apply; this is accepted rather than withheld because reading a financial summary is not an act on a patient, unlike the six permissions in PLATFORM_WITHHELD.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/admin/organization',
    why: 'The mirror of the org_owner entries above, and the same reasoning in reverse: the two consoles split by portal, not authority. org_owner holds org:read / user:read / user:administer and already does this through /org/*, so reaching the admin-console equivalent grants nothing new. It still lacks chamber:read and patient:export, so the admin console is not wholly open to it.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/admin/doctors',
    why: 'The mirror of the org_owner entries above, and the same reasoning in reverse: the two consoles split by portal, not authority. org_owner holds org:read / user:read / user:administer and already does this through /org/*, so reaching the admin-console equivalent grants nothing new. It still lacks chamber:read and patient:export, so the admin console is not wholly open to it.',
  },
  {
    role: 'org_owner',
    method: 'POST',
    url: '/admin/doctors',
    why: 'The mirror of the org_owner entries above, and the same reasoning in reverse: the two consoles split by portal, not authority. org_owner holds org:read / user:read / user:administer and already does this through /org/*, so reaching the admin-console equivalent grants nothing new. It still lacks chamber:read and patient:export, so the admin console is not wholly open to it.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/desk/billing',
    why: 'invoice:read is held by the five roles billing.ts already granted it to — its BILLING tier was (assistant, admin, doctor, lab_tech, org_owner). /desk/billing is a filtered view of the same invoices, so org_owner sees nothing here it cannot already see via GET /invoices. The narrower desk tier predates the unified billing module.',
  },
  {
    role: 'doctor',
    method: 'GET',
    url: '/desk/billing',
    why: 'invoice:read is held by the five roles billing.ts already granted it to — its BILLING tier was (assistant, admin, doctor, lab_tech, org_owner). /desk/billing is a filtered view of the same invoices, so doctor sees nothing here it cannot already see via GET /invoices. The narrower desk tier predates the unified billing module.',
  },
  {
    role: 'lab_tech',
    method: 'GET',
    url: '/desk/billing',
    why: 'invoice:read is held by the five roles billing.ts already granted it to — its BILLING tier was (assistant, admin, doctor, lab_tech, org_owner). /desk/billing is a filtered view of the same invoices, so lab_tech sees nothing here it cannot already see via GET /invoices. The narrower desk tier predates the unified billing module.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/desk/billing/day-end',
    why: 'report:read, same reasoning: /billing/day-end already exposes the day-end figures to this role.',
  },
  {
    role: 'lab_tech',
    method: 'GET',
    url: '/desk/billing/day-end',
    why: 'report:read, same reasoning: /billing/day-end already exposes the day-end figures to this role.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/admin/staff',
    why: 'Holds user:read via ORG_ADMIN and already lists its own staff through GET /org/doctors. Same portal-not-authority split as the other admin-console entries.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/audit',
    why: 'audit:read arrives via the ORG_ADMIN bundle. The old tier (admin, doctor) left the owner out incidentally: they administer the organisation and its users, so reading its own trail follows. This is the widening parity cannot see, since parity only asks whether the former roles kept access.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/audit/export.csv',
    why: 'Same bundle and reasoning as the read; audit:export was added to ORG_ADMIN alongside audit:read rather than left to report:export.',
  },
  {
    role: 'admin',
    method: 'POST',
    url: '/assistants/:id/revoke',
    why: 'The old guard was requireRole(\'doctor\') alone. The handler still resolves the caller\'s own DoctorProfile and 404s without one, so an administrator reaches the handler and changes nothing — the guard widened, the effective access did not. Revoking another clinician\'s assistant is unimplemented, not newly permitted.',
  },
  {
    role: 'backend_admin',
    method: 'POST',
    url: '/assistants/:id/revoke',
    why: 'Same as admin: platform staff hold assistant:administer but have no DoctorProfile in the tenant, so the handler 404s.',
  },
  {
    role: 'org_owner',
    method: 'GET',
    url: '/billing/gateway',
    why: 'org:read arrives via the ORG_ADMIN bundle. The route reads Organization.settings and whether the gateway is configured; the old guard was admin-only, which left the owner unable to see the payment configuration of the clinic they own.',
  },
];

const accepted = (role: string, method: string, url: string) =>
  ACCEPTED_WIDENINGS.some(
    (w) => w.role === role && w.method === method && w.url === url.replace(/0{8}-[0-9a-f-]+/, ':id'),
  );

function check(name: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  await seedRbac(prisma);

  const app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  await app.register(
    async (api) => {
      await hospitalRoutes(api);
      await labRoutes(api);
      await billingRoutes(api);
      await patientRoutes(api);
      await appointmentRoutes(api);
      await queueRoutes(api);
      await checkinRoutes(api);
      await prescriptionRoutes(api);
      await clinicalDocsRoutes(api);
      await orgRoutes(api);
      await adminMgmtRoutes(api);
      await deskRoutes(api);
      await dashboardRoutes(api);
      await bloodSupportRoutes(api);
      await assistantRoutes(api);
      await inventoryRoutes(api);
      await pharmacyRoutes(api);
      await reportExtractionRoutes(api);
      await intakeRoutes(api);
      await reviewRoutes(api);
      await vaccinationRoutes(api);
      await messageRoutes(api);
      await recordShareRoutes(api);
      await paymentRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  const stamp = Date.now();
  const org = await prisma.organization.create({
    data: { slug: `hosp-guards-${stamp}`, name: 'Guard Check', timezone: 'Asia/Dhaka' },
  });

  const tokens: Record<string, string> = {};
  for (const [i, role] of ALL.entries()) {
    const u = await prisma.user.create({
      data: { organizationId: org.id, phone: `019${stamp % 100000}${i}`, role: role as never, name: `${role} user` },
    });
    tokens[role] = app.jwt.sign({ sub: u.id, orgId: org.id, role: role as never, name: u.name });
    if (role === 'doctor') {
      await prisma.doctorProfile.create({
        data: { userId: u.id, spec: 'General', init: 'DU', grad: 'none' },
      });
    }
  }

  const status = (method: string, url: string, role: string) =>
    app
      .inject({ method: method as never, url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[role]}` } })
      .then((r) => r.statusCode);

  console.log('reads — every role formerly in FLOOR_READ must still be allowed');
  for (const [url, allowed] of READS) {
    for (const role of ALL) {
      const code = await status('GET', url, role);
      const shouldPass = allowed.includes(role) || accepted(role, 'GET', url);
      const note = !allowed.includes(role) && accepted(role, 'GET', url) ? ' (accepted widening)' : '';
      check(
        `${role.padEnd(14)} GET ${url.replace(/0{8}-[0-9a-f-]+/, ':id')}${note}`,
        shouldPass ? code !== 403 : code === 403,
        shouldPass ? `expected not 403, got ${code}` : `expected 403, got ${code}`,
      );
    }
  }

  console.log('\nwrites — authorization runs before body validation, so 403 is the signal');
  for (const [method, url, allowed] of WRITES) {
    for (const role of ALL) {
      const code = await status(method, url, role);
      const shouldPass = allowed.includes(role) || accepted(role, method, url);
      const note = !allowed.includes(role) && accepted(role, method, url) ? ' (accepted widening)' : '';
      check(
        `${role.padEnd(14)} ${method} ${url.replace(/0{8}-[0-9a-f-]+/, ':id')}${note}`,
        shouldPass ? code !== 403 : code === 403,
        shouldPass ? `expected not 403, got ${code}` : `expected 403, got ${code}`,
      );
    }
  }

  // A grant must be able to extend reach beyond the identity role: this is the
  // whole point of the migration, so it is worth asserting rather than assuming.
  console.log('\na grant extends reach beyond the identity role');
  const patient = await prisma.user.findFirstOrThrow({ where: { organizationId: org.id, role: 'patient' } });
  check('patient is refused the ward list', (await status('GET', '/org/hospital/wards', 'patient')) === 403);
  const bedManager = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'bed_manager' } });
  await prisma.userAccessRole.create({ data: { userId: patient.id, roleId: bedManager.id } });
  const after = await app.inject({
    method: 'GET',
    url: '/api/v1/org/hospital/wards',
    headers: { authorization: `Bearer ${tokens.patient}` },
  });
  check('granting Bed Manager admits them', after.statusCode !== 403, `got ${after.statusCode}`);

  // Verification authority must be delegable. Before this migration it was not:
  // the guard allowed a granted verifier through and then a role check inside
  // the handler refused them, so the Pathologist and Lab Verifier presets were
  // decorative. This is the check that would have caught that.
  console.log('\nverification authority is delegable');
  const assistant = await prisma.user.findFirstOrThrow({ where: { organizationId: org.id, role: 'assistant' } });
  const verifyUrl = '/api/v1/lab/orders/00000000-0000-0000-0000-000000000000/verify';
  const beforeGrant = await app.inject({
    method: 'POST',
    url: verifyUrl,
    headers: { authorization: `Bearer ${tokens.assistant}` },
  });
  check('an assistant cannot verify', beforeGrant.statusCode === 403, `got ${beforeGrant.statusCode}`);

  const verifier = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'lab_verifier' } });
  await prisma.userAccessRole.create({ data: { userId: assistant.id, roleId: verifier.id } });
  const afterGrant = await app.inject({
    method: 'POST',
    url: verifyUrl,
    headers: { authorization: `Bearer ${tokens.assistant}` },
  });
  check('granting Lab Verifier admits them', afterGrant.statusCode !== 403, `got ${afterGrant.statusCode}`);

  // And the platform superuser stays out of clinical sign-off.
  const platform = await app.inject({
    method: 'POST',
    url: verifyUrl,
    headers: { authorization: `Bearer ${tokens.backend_admin}` },
  });
  check('platform staff cannot verify', platform.statusCode === 403, `got ${platform.statusCode}`);

  await app.close();
  await prisma.organization.delete({ where: { id: org.id } });
  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
