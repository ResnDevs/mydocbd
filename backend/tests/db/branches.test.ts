import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { branchRoutes } from '../../apps/api/src/routes/branches.js';
import { inventoryRoutes } from '../../apps/api/src/routes/inventory.js';
import { equipmentRoutes } from '../../apps/api/src/routes/equipment.js';
import { hospitalRoutes } from '../../apps/api/src/routes/hospital.js';
import { theatreRoutes } from '../../apps/api/src/routes/theatre.js';
import { cashierRoutes } from '../../apps/api/src/routes/cashier.js';
import { hrRoutes } from '../../apps/api/src/routes/hr.js';
import { hrLoanRoutes } from '../../apps/api/src/routes/hr-loans.js';
import { hrRosterRoutes } from '../../apps/api/src/routes/hr-roster.js';
import { adminMgmtRoutes } from '../../apps/api/src/routes/admin-mgmt.js';
import { dashboardRoutes } from '../../apps/api/src/routes/dashboard.js';
import { queueRoutes } from '../../apps/api/src/routes/queue.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Branches: two branches in one clinic, a member of staff confined to one of
 * them, and every list and board that carries a branch. The confined user sees
 * their branch only, cannot pick the other one, cannot reach its records by id
 * and cannot create into it; someone who works everywhere sees both and can
 * pick either. The database gives an unbranched row the default branch and
 * refuses another clinic's.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
const stamp = `${Date.now()}`;
let seq = 0;
let orgId = '';
let otherOrgId = '';
let branchA = '';
let branchB = '';
let otherBranch = '';
const tokens: Record<'whole' | 'restA' | 'owner', string> = { whole: '', restA: '', owner: '' };
const users: Record<'whole' | 'restA' | 'owner' | 'clerk', string> = { whole: '', restA: '', owner: '', clerk: '' };
/** One row of each branched kind in each branch; the name carries the branch. */
const rows = {} as Record<'itemA' | 'itemB' | 'wardA' | 'wardB' | 'theatreA' | 'theatreB' | 'equipA' | 'equipB' | 'empA' | 'empB' | 'chamberA' | 'chamberB', string>;
const mark = (k: string) => `${k}-${stamp}`;

async function call(who: keyof typeof tokens, opts: InjectOptions & { branch?: string }) {
  const headers: Record<string, string> = { authorization: `Bearer ${tokens[who]}` };
  if (opts.branch) headers['x-branch-id'] = opts.branch;
  return app.inject({ ...opts, url: `/api/v1${opts.url}`, headers });
}

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    if ((err as { issues?: unknown }).issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: err.message });
  });
  await app.register(
    async (api) => {
      for (const r of [branchRoutes, inventoryRoutes, equipmentRoutes, hospitalRoutes, theatreRoutes, cashierRoutes, hrRoutes, hrLoanRoutes, hrRosterRoutes, adminMgmtRoutes, dashboardRoutes, queueRoutes]) await r(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `br-${stamp}`, name: 'Branch Clinic', timezone: 'Asia/Dhaka' } })).id;
  otherOrgId = (await prisma.organization.create({ data: { slug: `br-other-${stamp}`, name: 'Other Branch Clinic', timezone: 'Asia/Dhaka' } })).id;
  branchA = (await prisma.branch.create({ data: { organizationId: orgId, name: 'Uttara', isDefault: true } })).id;
  branchB = (await prisma.branch.create({ data: { organizationId: orgId, name: 'Dhanmondi' } })).id;
  otherBranch = (await prisma.branch.create({ data: { organizationId: otherOrgId, name: 'Elsewhere' } })).id;

  const grants = ['hr_manager', 'biomedical_engineer', 'cashier', 'accountant'];
  for (const k of ['whole', 'restA', 'owner', 'clerk'] as const) {
    const role = k === 'owner' ? 'org_owner' : k === 'clerk' ? 'assistant' : 'admin';
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `0177${stamp.slice(-6)}${++seq}`, role: role as never, name: k } });
    users[k] = u.id;
    if (k === 'whole' || k === 'restA') {
      for (const slug of grants) {
        await prisma.userAccessRole.create({ data: { userId: u.id, roleId: (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } })).id } });
      }
    }
    if (k !== 'clerk') tokens[k] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: k });
  }
  await prisma.userBranch.create({ data: { userId: users.restA, branchId: branchA } });

  for (const [b, id] of [['A', branchA], ['B', branchB]] as const) {
    rows[`item${b}`] = (await prisma.inventoryItem.create({ data: { organizationId: orgId, branchId: id, name: mark(`item${b}`), quantity: 5 } })).id;
    rows[`ward${b}`] = (await prisma.ward.create({ data: { organizationId: orgId, branchId: id, name: mark(`ward${b}`) } })).id;
    rows[`theatre${b}`] = (await prisma.theatre.create({ data: { organizationId: orgId, branchId: id, name: mark(`theatre${b}`) } })).id;
    rows[`equip${b}`] = (await prisma.equipment.create({ data: { organizationId: orgId, branchId: id, name: mark(`equip${b}`) } })).id;
    rows[`emp${b}`] = (await prisma.employee.create({ data: { organizationId: orgId, branchId: id, name: mark(`emp${b}`), designation: 'Nurse', joinedAt: new Date('2025-01-01'), basicBdt: 20000 } })).id;
    rows[`chamber${b}`] = (await prisma.chamber.create({ data: { organizationId: orgId, branchId: id, name: mark(`chamber${b}`), city: 'Dhaka', address: 'x', schedule: 'x' } })).id;
    await prisma.bed.create({ data: { organizationId: orgId, wardId: rows[`ward${b}`], label: mark(`bed${b}`) } });
    await prisma.cashierShift.create({ data: { organizationId: orgId, branchId: id, cashierId: users.whole, cashierName: mark(`till${b}`), openingFloatBdt: 0, closedAt: new Date(), expectedCashBdt: 0, countedCashBdt: 0 } });
    await prisma.shiftRoster.create({ data: { organizationId: orgId, employeeId: rows[`emp${b}`], date: new Date(), shift: 'morning', note: mark(`roster${b}`), createdById: users.whole } });
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  if (otherOrgId) await deleteOrganization(otherOrgId);
  await prisma.$disconnect();
});

describe('the database keeps every row in a branch of its own clinic', () => {
  it('gives a row written without a branch the clinic default, creating it once', async () => {
    const fresh = await prisma.organization.create({ data: { slug: `br-fresh-${stamp}`, name: 'Fresh', timezone: 'Asia/Dhaka' } });
    try {
      const a = await prisma.inventoryItem.create({ data: { organizationId: fresh.id, name: 'gauze' } });
      const b = await prisma.ward.create({ data: { organizationId: fresh.id, name: 'General' } });
      const defaults = await prisma.branch.findMany({ where: { organizationId: fresh.id } });
      expect(defaults).toHaveLength(1);
      expect(defaults[0].isDefault).toBe(true);
      expect(a.branchId).toBe(defaults[0].id);
      expect(b.branchId).toBe(defaults[0].id);
    } finally {
      await deleteOrganization(fresh.id);
    }
  });

  it("refuses another clinic's branch, on insert and on update", async () => {
    await expect(prisma.equipment.create({ data: { organizationId: orgId, branchId: otherBranch, name: 'x' } })).rejects.toThrow(/not in clinic/);
    await expect(prisma.equipment.update({ where: { id: rows.equipA }, data: { branchId: otherBranch } })).rejects.toThrow(/not in clinic/);
  });

  it("refuses to place a member of staff at another clinic's branch", async () => {
    await expect(prisma.userBranch.create({ data: { userId: users.clerk, branchId: otherBranch } })).rejects.toThrow(/not in the clinic/);
  });
});

describe('a confined member of staff sees their own branch only', () => {
  const lists: Array<[string, string, 'A' | 'B']> = [];
  const LISTS: Array<[string, string]> = [
    ['/inventory', 'item'],
    ['/org/hospital/wards', 'ward'],
    ['/org/hospital/beds', 'bed'],
    ['/org/hospital/overview', 'ward'],
    ['/theatres', 'theatre'],
    ['/equipment', 'equip'],
    ['/hr/employees', 'emp'],
    ['/hr/gratuity', 'emp'],
    ['/hr/attendance?date=' + new Date().toISOString().slice(0, 10), 'emp'],
    ['/hr/roster?from=' + new Date(Date.now() - 86_400_000).toISOString().slice(0, 10) + '&to=' + new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), 'roster'],
    ['/cashier/shifts', 'till'],
    ['/admin/chambers', 'chamber'],
  ];
  void lists;

  for (const [url, kind] of LISTS) {
    it(`${url}: whole clinic sees both, the confined one sees A, the switcher narrows`, async () => {
      const whole = await call('whole', { method: 'GET', url });
      expect(whole.statusCode, whole.body).toBe(200);
      expect(whole.body).toContain(mark(`${kind}A`));
      expect(whole.body).toContain(mark(`${kind}B`));

      const conf = await call('restA', { method: 'GET', url });
      expect(conf.statusCode, conf.body).toBe(200);
      expect(conf.body).toContain(mark(`${kind}A`));
      expect(conf.body).not.toContain(mark(`${kind}B`));

      const picked = await call('whole', { method: 'GET', url, branch: branchB });
      expect(picked.statusCode, picked.body).toBe(200);
      expect(picked.body).toContain(mark(`${kind}B`));
      expect(picked.body).not.toContain(mark(`${kind}A`));

      expect((await call('restA', { method: 'GET', url, branch: branchB })).statusCode).toBe(404);
      expect((await call('whole', { method: 'GET', url, branch: otherBranch })).statusCode).toBe(404);
    });
  }

  it('theatre utilisation counts only the branch in view', async () => {
    const conf = await call('restA', { method: 'GET', url: '/theatre/utilisation' });
    expect(conf.statusCode, conf.body).toBe(200);
    expect(conf.body).toContain(mark('theatreA'));
    expect(conf.body).not.toContain(mark('theatreB'));
    const whole = await call('whole', { method: 'GET', url: '/theatre/utilisation' });
    expect(whole.body).toContain(mark('theatreB'));
  });

  it('a deactivated branch leaves its staff with nothing, not with everything', async () => {
    await prisma.branch.update({ where: { id: branchA }, data: { active: false } });
    try {
      const conf = await call('restA', { method: 'GET', url: '/inventory' });
      expect(conf.statusCode).toBe(200);
      expect(conf.body).not.toContain(mark('itemA'));
      expect(conf.body).not.toContain(mark('itemB'));
    } finally {
      await prisma.branch.update({ where: { id: branchA }, data: { active: true } });
    }
  });
});

describe("the other branch's records are not found by id", () => {
  it('stock item, equipment, ward, theatre and employee', async () => {
    const cases: Array<[string, string, Record<string, unknown>]> = [
      ['PATCH', `/inventory/${rows.itemB}`, { reorderAt: 3 }],
      ['GET', `/inventory/${rows.itemB}/movements`, {}],
      ['GET', `/equipment/${rows.equipB}`, {}],
      ['PATCH', `/equipment/${rows.equipB}`, { notes: 'x' }],
      ['PATCH', `/org/hospital/wards/${rows.wardB}`, { floor: '2' }],
      ['PATCH', `/theatres/${rows.theatreB}`, { name: 'x' }],
      ['PATCH', `/hr/employees/${rows.empB}`, { designation: 'Matron' }],
      ['GET', `/hr/employees/${rows.empB}/attendance?month=2026-10`, {}],
    ];
    for (const [method, url, payload] of cases) {
      const res = await call('restA', { method: method as never, url, ...(method !== 'GET' && { payload }) });
      expect(res.statusCode, `${method} ${url}: ${res.body}`).toBe(404);
      // The same request reaches the record for someone who works everywhere,
      // so the 404 above is the branch, not a bad request.
      const ok = await call('whole', { method: method as never, url, ...(method !== 'GET' && { payload }) });
      expect(ok.statusCode, `${method} ${url} whole: ${ok.body}`).toBe(200);
    }
  });

  it("a queue at the other branch's chamber", async () => {
    expect((await call('restA', { method: 'GET', url: `/queue?chamberId=${rows.chamberB}` })).statusCode).toBe(404);
    expect((await call('restA', { method: 'GET', url: `/queue?chamberId=${rows.chamberA}` })).statusCode).toBe(200);
  });

  it('stock moves out only from a branch the caller works at', async () => {
    const res = await call('restA', { method: 'POST', url: '/inventory/transfers', payload: { fromItemId: rows.itemB, toItemId: rows.itemA, quantity: 1 } });
    expect(res.statusCode, res.body).toBe(404);
  });
});

describe('new rows go to a branch the caller may use', () => {
  it('a confined caller creates into their own branch, and cannot name another', async () => {
    const own = await call('restA', { method: 'POST', url: '/equipment', payload: { name: mark('new-equip') } });
    expect(own.statusCode, own.body).toBe(201);
    expect((await prisma.equipment.findUniqueOrThrow({ where: { id: own.json().id } })).branchId).toBe(branchA);

    expect((await call('restA', { method: 'POST', url: '/equipment', payload: { name: 'x', branchId: branchB } })).statusCode).toBe(404);
    expect((await call('restA', { method: 'POST', url: '/theatres', payload: { name: 'x', branchId: branchB } })).statusCode).toBe(404);
  });

  it('the whole-clinic caller creates where the switcher points', async () => {
    const res = await call('whole', { method: 'POST', url: '/theatres', payload: { name: mark('new-theatre') }, branch: branchB });
    expect(res.statusCode, res.body).toBe(201);
    expect((await prisma.theatre.findUniqueOrThrow({ where: { id: res.json().id } })).branchId).toBe(branchB);
  });

  it("another clinic's branch in the body is not found", async () => {
    expect((await call('whole', { method: 'POST', url: '/equipment', payload: { name: 'x', branchId: otherBranch } })).statusCode).toBe(404);
  });

  it("a clinic's first branch becomes its default, later ones do not", async () => {
    const fresh = await prisma.organization.create({ data: { slug: `br-first-${stamp}`, name: 'First', timezone: 'Asia/Dhaka' } });
    try {
      const owner = await prisma.user.create({ data: { organizationId: fresh.id, phone: `0178${stamp.slice(-6)}${++seq}`, role: 'admin', name: 'o' } });
      const token = app.jwt.sign({ sub: owner.id, orgId: fresh.id, role: 'admin' as never, name: 'o' });
      const post = (name: string) => app.inject({ method: 'POST', url: '/api/v1/branches', headers: { authorization: `Bearer ${token}` }, payload: { name } });
      expect((await post('One')).json().isDefault).toBe(true);
      expect((await post('Two')).json().isDefault).toBe(false);
    } finally {
      await deleteOrganization(fresh.id);
    }
  });

  it('a closed branch takes nothing new', async () => {
    const closed = await prisma.branch.create({ data: { organizationId: orgId, name: mark('closed'), active: false } });
    expect((await call('whole', { method: 'POST', url: '/equipment', payload: { name: 'x', branchId: closed.id } })).statusCode).toBe(409);
  });
});

describe('whole-clinic work and branch administration', () => {
  it('a confined caller cannot prepare or read a pay run', async () => {
    expect((await call('restA', { method: 'GET', url: '/hr/payroll/runs' })).statusCode).toBe(403);
    expect((await call('restA', { method: 'POST', url: '/hr/payroll/runs', payload: { period: '2026-01' } })).statusCode).toBe(403);
    expect((await call('whole', { method: 'GET', url: '/hr/payroll/runs' })).statusCode).toBe(200);
  });

  it("lists the clinic's assignments and nobody else's", async () => {
    const elsewhere = await prisma.user.create({ data: { organizationId: otherOrgId, phone: `0179${stamp.slice(-6)}${++seq}`, role: 'assistant', name: 'x' } });
    await prisma.userBranch.create({ data: { userId: elsewhere.id, branchId: otherBranch } });
    const res = await call('whole', { method: 'GET', url: '/branches/assignments' });
    expect(res.statusCode).toBe(200);
    expect(res.json().assignments).toContainEqual({ userId: users.restA, branchId: branchA });
    expect(res.body).not.toContain(otherBranch);
  });

  it('lists the switcher choices', async () => {
    const conf = (await call('restA', { method: 'GET', url: '/branches/mine' })).json();
    expect(conf.restricted).toBe(true);
    expect(conf.branches.map((b: { id: string }) => b.id)).toEqual([branchA]);
    const whole = (await call('whole', { method: 'GET', url: '/branches/mine' })).json();
    expect(whole.restricted).toBe(false);
    expect(whole.branches.map((b: { id: string }) => b.id)).toEqual(expect.arrayContaining([branchA, branchB]));
  });

  it('a confined administrator cannot assign branches or manage them, themselves included', async () => {
    expect((await call('restA', { method: 'PUT', url: `/users/${users.restA}/branches`, payload: { branchIds: [] } })).statusCode).toBe(403);
    expect((await call('restA', { method: 'PUT', url: `/users/${users.clerk}/branches`, payload: { branchIds: [branchB] } })).statusCode).toBe(403);
    expect((await call('restA', { method: 'POST', url: '/branches', payload: { name: 'x' } })).statusCode).toBe(403);
    expect((await call('restA', { method: 'PATCH', url: `/branches/${branchB}`, payload: { active: false } })).statusCode).toBe(403);
    expect(await prisma.userBranch.count({ where: { userId: users.restA } })).toBe(1);
  });

  it('the whole-clinic administrator assigns staff, within the clinic and not the owner', async () => {
    const ok = await call('whole', { method: 'PUT', url: `/users/${users.clerk}/branches`, payload: { branchIds: [branchB] } });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(await prisma.userBranch.findMany({ where: { userId: users.clerk }, select: { branchId: true } })).toEqual([{ branchId: branchB }]);
    expect((await call('whole', { method: 'PUT', url: `/users/${users.clerk}/branches`, payload: { branchIds: [otherBranch] } })).statusCode).toBe(404);
    expect((await call('whole', { method: 'PUT', url: `/users/${users.owner}/branches`, payload: { branchIds: [branchA] } })).statusCode).toBe(400);
    const cleared = await call('whole', { method: 'PUT', url: `/users/${users.clerk}/branches`, payload: { branchIds: [] } });
    expect(cleared.json().everyBranch).toBe(true);
  });

  it('includes lab_tech users in /admin/staff so they can be assigned to branches', async () => {
    const tech = await prisma.user.create({ data: { organizationId: orgId, phone: `0176${stamp.slice(-6)}${++seq}`, role: 'lab_tech', name: mark('labtech') } });
    const otherTech = await prisma.user.create({ data: { organizationId: otherOrgId, phone: `0175${stamp.slice(-6)}${++seq}`, role: 'lab_tech', name: mark('other-labtech') } });
    const res = await call('whole', { method: 'GET', url: '/admin/staff' });
    expect(res.statusCode, res.body).toBe(200);
    const staff = res.json() as Array<{ id: string; role: string }>;
    expect(staff).toContainEqual(expect.objectContaining({ id: tech.id, role: 'lab_tech' }));
    expect(staff.some((s) => s.id === otherTech.id)).toBe(false);
    const assign = await call('whole', { method: 'PUT', url: `/users/${tech.id}/branches`, payload: { branchIds: [branchA] } });
    expect(assign.statusCode, assign.body).toBe(200);
    expect(await prisma.userBranch.findMany({ where: { userId: tech.id }, select: { branchId: true } })).toEqual([{ branchId: branchA }]);
  });

  it('the default branch cannot be closed, and moving the default leaves exactly one', async () => {
    expect((await call('whole', { method: 'PATCH', url: `/branches/${branchA}`, payload: { active: false } })).statusCode).toBe(409);
    const moved = await call('whole', { method: 'PATCH', url: `/branches/${branchB}`, payload: { isDefault: true } });
    expect(moved.statusCode, moved.body).toBe(200);
    expect(await prisma.branch.count({ where: { organizationId: orgId, isDefault: true } })).toBe(1);
    expect((await prisma.branch.findUniqueOrThrow({ where: { id: branchB } })).isDefault).toBe(true);
  });
});
