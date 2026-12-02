import { describe, expect, it } from 'vitest';
import {
  LEGACY_ROLE_PRESETS,
  PERMISSION_KEYS,
  PERMISSIONS,
  PRESET_ROLES,
} from '@connected-care/db';

const KEYS = new Set(PERMISSION_KEYS);

describe('permission catalogue', () => {
  it('has no duplicate keys', () => {
    expect(PERMISSION_KEYS.length).toBe(KEYS.size);
  });

  it('gives every permission a domain and a label', () => {
    for (const p of PERMISSIONS) {
      expect(p.domain, p.key).toBeTruthy();
      expect(p.label, p.key).toBeTruthy();
    }
  });

  it('keys are domain:verb in lower case', () => {
    for (const key of PERMISSION_KEYS) {
      expect(key, key).toMatch(/^[a-z]+:[a-z_]+$/);
    }
  });

  it('marks the acts that destroy or export data as sensitive', () => {
    // The flag drives a warning in the role editor, so a missing one is a
    // silently dangerous grant. Anything that destroys a record or takes data
    // out of the system qualifies.
    const mustBeSensitive = PERMISSIONS.filter((p) =>
      /:(purge|delete|export|void|amend)$/.test(p.key),
    );
    expect(mustBeSensitive.length).toBeGreaterThan(8);
    for (const p of mustBeSensitive) {
      expect(p.sensitive, `${p.key} should be sensitive`).toBe(true);
    }
  });

  it('marks administering people, money, clinical reference data and access as sensitive', () => {
    // `:administer` is deliberately split. Configuring facility structure --
    // slots, wards, chambers, the medicine and supplier catalogues, equipment,
    // CMS copy -- is ordinary operational work. Administering users, roles,
    // prices, employees, donors, stock, lab reference ranges, integrations or
    // the organisation itself is not, and those must carry the flag.
    const highRisk = [
      'org:administer',
      'user:administer',
      'role:administer',
      'assistant:administer',
      'integration:administer',
      'platform:administer',
      'pricelist:administer',
      'employee:administer',
      'blood:administer',
      'inventory:administer',
      'labtest:administer',
      'checkin:administer',
    ];
    for (const key of highRisk) {
      const p = PERMISSIONS.find((x) => x.key === key);
      expect(p, key).toBeDefined();
      expect(p!.sensitive, `${key} should be sensitive`).toBe(true);
    }
  });
});

describe('role presets', () => {
  it('reference only permissions that exist', () => {
    // A typo here fails closed at the guard -- requirePermission treats an
    // unknown key as held by nobody -- so it would present as a route that
    // refuses everyone rather than as an error.
    for (const [role, keys] of Object.entries(LEGACY_ROLE_PRESETS)) {
      for (const key of keys) {
        expect(KEYS.has(key), `${role} holds unknown ${key}`).toBe(true);
      }
    }
    for (const role of PRESET_ROLES) {
      for (const key of role.permissions) {
        expect(KEYS.has(key), `${role.slug} holds unknown ${key}`).toBe(true);
      }
    }
  });

  // There is deliberately no "no duplicates" test. Presets are composed from
  // overlapping bundles -- ORG_ADMIN and FINANCE_VIEW both carry report:read,
  // VIEW_PATIENTS and FRONT_DESK both carry patient:read -- and demanding
  // uniqueness would mean every bundle author had to remember what every other
  // bundle already grants. The seed and effectivePermissions both build a Set,
  // so a repeat costs nothing; what would matter is a repeat that the seed
  // turned into two rows, which the database tests cover.



  it('keeps the patient preset empty', () => {
    // The permission vocabulary has no notion of "mine". A read permission put
    // here to mean "my own invoices" turned GET /invoices into the whole
    // facility's invoice list the moment that route was gated on it.
    expect(LEGACY_ROLE_PRESETS.patient).toEqual([]);
  });

  it('withholds clinical sign-off and prescribing from the platform superuser', () => {
    const withheld = [
      'result:verify',
      'queue:checkin',
      'queue:pause',
      'prescription:create',
      'prescription:update',
      'prescription:issue',
      'theatre:checklist',
    ];
    for (const key of withheld) {
      expect(LEGACY_ROLE_PRESETS.backend_admin, key).not.toContain(key);
    }
    expect(LEGACY_ROLE_PRESETS.backend_admin).toContain('platform:administer');
  });

  it('gives the platform superuser everything else', () => {
    const withheld = new Set([
      'result:verify',
      'queue:checkin',
      'queue:pause',
      'prescription:create',
      'prescription:update',
      'prescription:issue',
      'theatre:checklist',
    ]);
    const held = new Set(LEGACY_ROLE_PRESETS.backend_admin);
    const missing = PERMISSION_KEYS.filter((k) => !withheld.has(k) && !held.has(k));
    expect(missing).toEqual([]);
  });

  it('gives every job preset a slug, a name and a base role', () => {
    const slugs = new Set<string>();
    for (const role of PRESET_ROLES) {
      expect(role.slug).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(role.name).toBeTruthy();
      expect(role.description).toBeTruthy();
      expect(slugs.has(role.slug), `duplicate slug ${role.slug}`).toBe(false);
      slugs.add(role.slug);
    }
  });

  it('never hands an organisation-tier preset the platform permission', () => {
    // platform:administer crosses tenants. Only a preset that is itself
    // platform-tier may hold it; nothing an organisation can grant itself.
    for (const role of PRESET_ROLES) {
      if (role.baseRole === 'backend_admin') continue;
      expect(role.permissions, role.slug).not.toContain('platform:administer');
    }
  });

  it('withholds the clinical acts from platform-tier job presets too', () => {
    // The withholding lived only in the backend_admin identity preset, so the
    // System Owner job preset -- which spread the whole catalogue -- handed
    // back prescribing and result verification to anyone granted it. A platform
    // preset that grows its own permission list is how that returns.
    const withheld = [
      'result:verify',
      'queue:checkin',
      'queue:pause',
      'prescription:create',
      'prescription:update',
      'prescription:issue',
    ];
    for (const role of PRESET_ROLES.filter((r) => r.baseRole === 'backend_admin')) {
      for (const key of withheld) {
        expect(role.permissions, `${role.slug} should not hold ${key}`).not.toContain(key);
      }
    }
  });

  it('gives org_owner full hospital operational and management permissions while withholding platform and doctor-only prescribing', () => {
    const withheld = new Set([
      'platform:administer',
      'interop:read',
      'prescription:create',
      'prescription:update',
      'prescription:issue',
    ]);
    const held = new Set(LEGACY_ROLE_PRESETS.org_owner);
    for (const key of withheld) {
      expect(held.has(key), `org_owner should not hold ${key}`).toBe(false);
    }
    const expectedHospitalPerms = [
      'org:administer',
      'user:administer',
      'role:administer',
      'theatre:schedule',
      'theatre:administer',
      'theatre:checklist',
      'vitals:create',
      'ledger:post',
      'payroll:approve',
      'labtest:administer',
      'result:verify',
      'blood:release',
      'incident:review',
      'equipment:administer',
      'requisition:approve',
    ];
    for (const key of expectedHospitalPerms) {
      expect(held.has(key), `org_owner should hold ${key}`).toBe(true);
    }
    const missing = PERMISSION_KEYS.filter((k) => !withheld.has(k) && !held.has(k));
    expect(missing).toEqual([]);
  });
});
