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

const ROWS: Row[] = [...HOSPITAL];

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

// backend_admin holds everything, so it can never be the cause of a gap; if it
// ever shows up as missing, the superset seed itself is broken.
const superuser = new Set(LEGACY_ROLE_PRESETS.backend_admin ?? []);
const unheld = ROWS.map((r) => r[2]).filter((p) => !superuser.has(p));
if (unheld.length) {
  console.log(`  GAP   backend_admin is missing: ${[...new Set(unheld)].join(', ')}`);
  gaps++;
}

console.log(
  gaps
    ? `\n${gaps} mapping(s) would revoke access — widen the identity preset before migrating`
    : `\nall ${ROWS.length} mappings preserve access`,
);
process.exit(gaps ? 1 : 0);
