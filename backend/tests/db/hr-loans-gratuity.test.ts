import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { hrRoutes } from '../../apps/api/src/routes/hr.js';
import { hrLoanRoutes } from '../../apps/api/src/routes/hr-loans.js';
import { hrRosterRoutes } from '../../apps/api/src/routes/hr-roster.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';
import { DEFAULT_GRATUITY, gratuityEarned, gratuityOwedOnLeaving } from '../../apps/api/src/lib/gratuity.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Staff loans recovered through payroll, gratuity accrued at each payroll and
 * settled on leaving, and shift rosters.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
const who = ['hr', 'hr2', 'payroll', 'admin', 'nurse'] as const;
type Who = (typeof who)[number];
const tokens = {} as Record<Who, string>;
const users = {} as Record<Who, string>;
const stamp = `${Date.now()}`;
let seq = 0;
const DAY = 86_400_000;

const monthsAgo = (n: number) => {
  const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date()).split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7);
};
const monthEnd = (period: string) => new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0));
const [P1, P2, P3] = [monthsAgo(1), monthsAgo(2), monthsAgo(3)];
const todayDhaka = () => new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date())}T00:00:00.000Z`);

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    const issues = (err as { issues?: unknown[] }).issues;
    if (issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: 'Internal Server Error', message: err.message });
  });
  await app.register(
    async (api) => {
      await hrRoutes(api);
      await hrLoanRoutes(api);
      await hrRosterRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `hrx-${stamp}`, name: 'HR Extras Clinic', timezone: 'Asia/Dhaka' } })).id;
  // Two HR managers record and approve; the payroll officer prepares payroll
  // and may not approve a loan; the administrator keeps wards and so rosters.
  const roles: Record<Who, [string, string?]> = { hr: ['admin', 'hr_manager'], hr2: ['admin', 'hr_manager'], payroll: ['assistant', 'payroll_officer'], admin: ['admin'], nurse: ['assistant'] };
  for (const key of who) {
    const [role, preset] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `016${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    if (preset) await prisma.userAccessRole.create({ data: { userId: u.id, roleId: (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } })).id } });
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
    users[key] = u.id;
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: Who, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const employee = async (extra: Record<string, unknown> = {}) =>
  (await prisma.employee.create({ data: { organizationId: orgId, name: `Staff ${++seq}`, designation: 'Nurse', joinedAt: new Date(Date.UTC(2020, 0, 1)), basicBdt: 30_000, ...extra } })).id;
/** A payroll prepared by one HR manager and approved by the other. */
const payroll = async (period: string) => {
  const made = await call('POST', '/hr/payroll/runs', 'payroll', { period });
  expect(made.statusCode, made.body).toBe(201);
  const ok = await call('POST', `/hr/payroll/runs/${made.json().id}/approve`, 'hr');
  expect(ok.statusCode, ok.body).toBe(200);
  return made.json().id as string;
};
const loan = async (body: Record<string, unknown>, as: Who = 'hr') => call('POST', '/hr/loans', as, { reason: 'Family medical costs', ...body });
const clearPayroll = async () => {
  await prisma.payrollRun.deleteMany({ where: { organizationId: orgId } });
  await prisma.employee.updateMany({ where: { organizationId: orgId }, data: { active: false } });
  await prisma.ledgerPeriod.deleteMany({ where: { organizationId: orgId } });
};
const entryFor = (source: string, sourceRef: string) => prisma.journalEntry.findFirstOrThrow({ where: { organizationId: orgId, source, sourceRef }, include: { lines: { include: { account: { select: { code: true } } } } } });
const byCode = (lines: Array<{ debitBdt: number; creditBdt: number; account: { code: string } }>) => Object.fromEntries(lines.map((l) => [l.account.code, l.debitBdt - l.creditBdt]));

describe('staff loans and advances', () => {
  it('are approved by someone else, paid out on the ledger, and recovered from pay until repaid', async () => {
    await clearPayroll();
    const id = await employee();
    const made = await loan({ employeeId: id, principalBdt: 9000, instalmentBdt: 4000, payoutMethod: 'bkash' });
    expect(made.statusCode, made.body).toBe(201);
    const loanId = made.json().id as string;
    expect(made.json()).toMatchObject({ status: 'requested', outstandingBdt: 9000 });

    expect((await call('POST', `/hr/loans/${loanId}/approve`, 'hr')).statusCode).toBe(403); // recorded it
    expect((await call('POST', `/hr/loans/${loanId}/approve`, 'payroll')).statusCode).toBe(403); // may not approve
    const ok = await call('POST', `/hr/loans/${loanId}/approve`, 'hr2');
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().status).toBe('active');
    expect((await call('POST', `/hr/loans/${loanId}/approve`, 'hr2')).statusCode).toBe(409);
    expect(byCode((await entryFor('staffLoan', loanId)).lines)).toEqual({ '1300': 9000, '1020': -9000 });

    for (const [period, instalment] of [[P3, 4000], [P2, 4000], [P1, 1000]] as const) {
      const runId = await payroll(period);
      const slip = await prisma.payslip.findFirstOrThrow({ where: { runId, employeeId: id } });
      expect(slip.loanBdt, period).toBe(instalment);
      expect(slip.netBdt).toBe(slip.grossBdt - slip.deductionBdt - slip.pfBdt - slip.taxBdt - instalment);
      const entry = byCode((await entryFor('payroll', runId)).lines);
      expect(entry['1300'], `${period}: the instalment goes back to the loan`).toBe(-instalment);
      expect(Object.values(entry).reduce((a, b) => a + b, 0)).toBe(0);
    }
    const after = (await call('GET', `/hr/loans?employeeId=${id}`, 'hr')).json().loans[0];
    expect(after).toMatchObject({ status: 'repaid', repaidBdt: 9000, outstandingBdt: 0 });
    expect(after.instalments.map((i: { amountBdt: number }) => i.amountBdt)).toEqual([4000, 4000, 1000]);
  });

  it('a draft recalculated keeps one set of instalments, and only approved payroll counts toward the balance', async () => {
    await clearPayroll();
    const id = await employee();
    const loanId = (await loan({ employeeId: id, principalBdt: 6000, instalmentBdt: 2000 })).json().id as string;
    await call('POST', `/hr/loans/${loanId}/approve`, 'hr2');
    const draft = (await call('POST', '/hr/payroll/runs', 'payroll', { period: P2 })).json().id as string;
    for (let i = 0; i < 3; i++) expect((await call('POST', `/hr/payroll/runs/${draft}/recalculate`, 'payroll')).statusCode).toBe(200);
    expect(await prisma.loanRepayment.count({ where: { loanId } })).toBe(1);
    expect((await call('GET', `/hr/loans?employeeId=${id}`, 'hr')).json().loans[0].outstandingBdt).toBe(6000);
    await call('POST', `/hr/payroll/runs/${draft}/approve`, 'hr');
    expect((await call('GET', `/hr/loans?employeeId=${id}`, 'hr')).json().loans[0].outstandingBdt).toBe(4000);
  });

  it("a draft's own earlier instalments do not count against the loan when it is worked out again", async () => {
    await clearPayroll();
    const id = await employee();
    // One instalment repays it all: counting the draft's own would leave nothing to take.
    const loanId = (await loan({ employeeId: id, principalBdt: 2500, instalmentBdt: 2500 })).json().id as string;
    await call('POST', `/hr/loans/${loanId}/approve`, 'hr2');
    const draft = (await call('POST', '/hr/payroll/runs', 'payroll', { period: P2 })).json().id as string;
    await call('POST', `/hr/payroll/runs/${draft}/recalculate`, 'payroll');
    expect((await prisma.payslip.findFirstOrThrow({ where: { runId: draft, employeeId: id } })).loanBdt).toBe(2500);
  });

  it('takes nothing for a loan not yet approved, or rejected', async () => {
    await clearPayroll();
    const id = await employee();
    await loan({ employeeId: id, principalBdt: 3000, instalmentBdt: 1000 });
    const rejected = (await loan({ employeeId: id, principalBdt: 3000, instalmentBdt: 1000 })).json().id as string;
    await call('POST', `/hr/loans/${rejected}/reject`, 'hr2', { note: 'No' });
    const runId = await payroll(P2);
    expect((await prisma.payslip.findFirstOrThrow({ where: { runId, employeeId: id } })).loanBdt).toBe(0);
    expect(await prisma.loanRepayment.count({ where: { loan: { employeeId: id } } })).toBe(0);
  });

  it('never take more than the pay left, and an advance comes back whole', async () => {
    await clearPayroll();
    const id = await employee({ basicBdt: 20_000, monthlyTaxBdt: 1000 });
    const bigId = (await loan({ employeeId: id, principalBdt: 100_000, instalmentBdt: 50_000 })).json().id as string;
    await call('POST', `/hr/loans/${bigId}/approve`, 'hr2');
    const runId = await payroll(P2);
    const slip = await prisma.payslip.findFirstOrThrow({ where: { runId, employeeId: id } });
    expect(slip.loanBdt).toBe(19_000);
    expect(slip.netBdt).toBe(0);

    const adv = await loan({ employeeId: id, kind: 'advance', principalBdt: 3000, instalmentBdt: 1 });
    expect(adv.json()).toMatchObject({ kind: 'advance', instalmentBdt: 3000 });
  });

  it('need a reason and sensible amounts, an active employee of this clinic, and are never approved by the borrower', async () => {
    const id = await employee();
    expect((await loan({ employeeId: id, principalBdt: 1000 })).statusCode).toBe(400); // no instalment
    expect((await loan({ employeeId: id, principalBdt: 1000, instalmentBdt: 2000 })).statusCode).toBe(400);
    expect((await loan({ employeeId: id, principalBdt: 1000, instalmentBdt: 500, reason: ' ' })).statusCode).toBe(400);
    expect((await loan({ employeeId: id, principalBdt: 1000, instalmentBdt: 500 }, 'payroll')).statusCode).toBe(403);
    expect((await loan({ employeeId: await employee({ active: false }), principalBdt: 1000, instalmentBdt: 500 })).statusCode).toBe(409);

    const mine = await employee({ userId: users.hr2 });
    const own = (await loan({ employeeId: mine, principalBdt: 1000, instalmentBdt: 500 })).json().id as string;
    expect((await call('POST', `/hr/loans/${own}/approve`, 'hr2')).statusCode).toBe(403);
    expect((await prisma.employeeLoan.findUniqueOrThrow({ where: { id: own } })).status).toBe('requested');
    // The borrower sees their own.
    expect((await call('GET', '/me/loans', 'hr2')).json()).toMatchObject({ linked: true, loans: [{ id: own, status: 'requested' }] });
  });

  it('are rejected with a reason, by someone else', async () => {
    const id = await employee();
    const loanId = (await loan({ employeeId: id, principalBdt: 1000, instalmentBdt: 500 })).json().id as string;
    expect((await call('POST', `/hr/loans/${loanId}/reject`, 'hr', { note: 'Not mine to' })).statusCode).toBe(403);
    expect((await call('POST', `/hr/loans/${loanId}/reject`, 'hr2', { note: ' ' })).statusCode).toBe(400);
    expect((await call('POST', `/hr/loans/${loanId}/reject`, 'hr2', { note: 'Outstanding advance first' })).json()).toMatchObject({ status: 'rejected', decisionNote: 'Outstanding advance first' });
    expect((await call('POST', `/hr/loans/${loanId}/approve`, 'hr2')).statusCode).toBe(409);
    // Nor is a loan already paid out rejected after the fact.
    const paid = (await loan({ employeeId: id, principalBdt: 1000, instalmentBdt: 500 })).json().id as string;
    await call('POST', `/hr/loans/${paid}/approve`, 'hr2');
    expect((await call('POST', `/hr/loans/${paid}/reject`, 'hr2', { note: 'Changed my mind' })).statusCode).toBe(409);
    expect((await prisma.employeeLoan.findUniqueOrThrow({ where: { id: paid } })).status).toBe('active');
  });

  it('are not paid out into closed books: the approval is refused whole', async () => {
    await clearPayroll();
    const id = await employee();
    const loanId = (await loan({ employeeId: id, principalBdt: 2000, instalmentBdt: 1000 })).json().id as string;
    await prisma.ledgerPeriod.create({ data: { organizationId: orgId, closedThrough: todayDhaka(), closedById: 'x' } });
    expect((await call('POST', `/hr/loans/${loanId}/approve`, 'hr2')).statusCode).toBe(409);
    expect((await prisma.employeeLoan.findUniqueOrThrow({ where: { id: loanId } })).status).toBe('requested');
    await prisma.ledgerPeriod.deleteMany({ where: { organizationId: orgId } });
  });

  it('can be requested by the employee themselves via /me/loans, and approved by someone else', async () => {
    await clearPayroll();
    // Unlinked account gets 404
    expect((await call('POST', '/me/loans', 'nurse', { kind: 'advance', principalBdt: 2000, reason: 'Urgent rent' })).statusCode).toBe(404);
    const empId = await employee({ userId: users.nurse });
    const req = await call('POST', '/me/loans', 'nurse', { kind: 'loan', principalBdt: 5000, instalmentBdt: 2500, reason: 'Medical expense', payoutMethod: 'bkash' });
    expect(req.statusCode, req.body).toBe(201);
    const loanId = req.json().id as string;
    expect(req.json()).toMatchObject({ status: 'requested', principalBdt: 5000, instalmentBdt: 2500, employee: { id: empId } });
    // Borrower cannot approve their own request
    expect((await call('POST', `/hr/loans/${loanId}/approve`, 'nurse')).statusCode).toBe(403);
    // Payroll approver can approve it
    const approved = await call('POST', `/hr/loans/${loanId}/approve`, 'hr2');
    expect(approved.statusCode, approved.body).toBe(200);
    expect(approved.json().status).toBe('active');
    // Inactive employee cannot request
    await prisma.employee.update({ where: { id: empId }, data: { active: false } });
    expect((await call('POST', '/me/loans', 'nurse', { kind: 'advance', principalBdt: 1000, reason: 'After leaving' })).statusCode).toBe(409);
    // Unlink so later tests can link users.nurse cleanly
    await prisma.employee.update({ where: { id: empId }, data: { userId: null } });
  });
});

describe('gratuity', () => {
  it('is accrued at each approved payroll to what has been earned by the month end, on the ledger', async () => {
    await clearPayroll();
    const id = await employee({ joinedAt: new Date(Date.UTC(2023, 0, 1)) });
    const first = await payroll(P3);
    const earned3 = gratuityEarned(30_000, new Date(Date.UTC(2023, 0, 1)), new Date(monthEnd(P3).getTime() + DAY), DEFAULT_GRATUITY);
    expect(await prisma.gratuityAccrual.findFirstOrThrow({ where: { runId: first, employeeId: id } })).toMatchObject({ amountBdt: earned3, earnedToDateBdt: earned3 });
    expect(byCode((await entryFor('gratuity', first)).lines)).toEqual({ '5010': earned3, '2400': -earned3 });

    const second = await payroll(P2);
    const earned2 = gratuityEarned(30_000, new Date(Date.UTC(2023, 0, 1)), new Date(monthEnd(P2).getTime() + DAY), DEFAULT_GRATUITY);
    expect((await prisma.gratuityAccrual.findFirstOrThrow({ where: { runId: second, employeeId: id } })).amountBdt).toBe(earned2 - earned3);
    const view = (await call('GET', '/hr/gratuity', 'hr')).json().employees.find((e: { id: string }) => e.id === id);
    expect(view.provisionBdt).toBe(earned2);

    // A cut in basic releases part of the provision: the entry runs the other way.
    await prisma.employee.update({ where: { id }, data: { basicBdt: 15_000 } });
    const third = await payroll(P1);
    const earned1 = gratuityEarned(15_000, new Date(Date.UTC(2023, 0, 1)), new Date(monthEnd(P1).getTime() + DAY), DEFAULT_GRATUITY);
    expect(earned1).toBeLessThan(earned2);
    expect(byCode((await entryFor('gratuity', third)).lines)).toEqual({ '5010': earned1 - earned2, '2400': earned2 - earned1 });
  });

  it('is settled once on leaving: provision released, what is owed paid, the difference to expense; the employee leaves', async () => {
    await clearPayroll();
    const joined = new Date(Date.UTC(2018, 0, 1));
    const id = await employee({ joinedAt: joined });
    await payroll(P2);
    const provided = (await prisma.gratuityAccrual.aggregate({ where: { employeeId: id }, _sum: { amountBdt: true } }))._sum.amountBdt!;
    const leftOn = todayDhaka().toISOString().slice(0, 10);
    const owed = gratuityOwedOnLeaving(30_000, joined, todayDhaka(), DEFAULT_GRATUITY).owedBdt;

    const res = await call('POST', `/hr/employees/${id}/gratuity/settle`, 'hr', { leftOn, payoutMethod: 'bank' });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ owedBdt: owed, providedBdt: provided });
    const lines = byCode((await entryFor('gratuitySettlement', res.json().id)).lines);
    expect(lines).toEqual({ '2400': provided, '1010': -owed, '5010': owed - provided });
    expect((await prisma.employee.findUniqueOrThrow({ where: { id } })).active).toBe(false);
    expect((await call('POST', `/hr/employees/${id}/gratuity/settle`, 'hr', { leftOn, payoutMethod: 'bank' })).statusCode).toBe(409);
    // No further accrual for someone who has left and been paid.
    expect(await prisma.gratuityAccrual.count({ where: { employeeId: id } })).toBe(1);
  });

  it('pays nothing before the first completed year, and releases what was provided', async () => {
    await clearPayroll();
    const id = await employee({ joinedAt: new Date(todayDhaka().getTime() - 200 * DAY) });
    await payroll(P1);
    const provided = (await prisma.gratuityAccrual.aggregate({ where: { employeeId: id }, _sum: { amountBdt: true } }))._sum.amountBdt ?? 0;
    expect(provided).toBeGreaterThan(0);
    const res = await call('POST', `/hr/employees/${id}/gratuity/settle`, 'hr', { leftOn: todayDhaka().toISOString().slice(0, 10), payoutMethod: 'cash' });
    expect(res.json()).toMatchObject({ owedBdt: 0, completedYears: 0 });
    expect(byCode((await entryFor('gratuitySettlement', res.json().id)).lines)).toEqual({ '2400': provided, '5010': -provided });
  });

  it("is never settled by the one leaving, nor for a future date, nor without authority; and follows the clinic's policy", async () => {
    const mine = await employee({ userId: users.hr });
    expect((await call('POST', `/hr/employees/${mine}/gratuity/settle`, 'hr', { leftOn: todayDhaka().toISOString().slice(0, 10) })).statusCode).toBe(403);
    const other = await employee();
    expect((await call('POST', `/hr/employees/${other}/gratuity/settle`, 'hr', { leftOn: '2099-01-01' })).statusCode).toBe(400);
    expect((await call('POST', `/hr/employees/${other}/gratuity/settle`, 'payroll', { leftOn: todayDhaka().toISOString().slice(0, 10) })).statusCode).toBe(403);

    expect((await call('PUT', '/hr/gratuity-policy', 'hr', { daysPerYear: 400, longServiceYears: 10, longServiceDaysPerYear: 45, minYears: 1 })).statusCode).toBe(400);
    const set = await call('PUT', '/hr/gratuity-policy', 'hr', { daysPerYear: 15, longServiceYears: 10, longServiceDaysPerYear: 30, minYears: 5 });
    expect(set.json().policy).toEqual({ daysPerYear: 15, longServiceYears: 10, longServiceDaysPerYear: 30, minYears: 5 });
    const row = (await call('GET', '/hr/gratuity', 'hr')).json().employees.find((e: { id: string }) => e.id === other);
    expect(row.owedIfLeftTodayBdt).toBe(gratuityOwedOnLeaving(30_000, new Date(Date.UTC(2020, 0, 1)), todayDhaka(), { daysPerYear: 15, longServiceYears: 10, longServiceDaysPerYear: 30, minYears: 5 }).owedBdt);
    await prisma.gratuityPolicy.deleteMany({ where: { organizationId: orgId } });
  });

  it('a settlement and a payroll approval for the same employee do not both act: the approval waits and adds nothing after', async () => {
    await clearPayroll();
    const id = await employee();
    const draft = (await call('POST', '/hr/payroll/runs', 'payroll', { period: P1 })).json().id as string;
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // A settlement in progress: the employee held, settled and made inactive.
    const other = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Employee" WHERE "id" = ${id} FOR UPDATE`;
      await tx.gratuitySettlement.create({ data: { organizationId: orgId, employeeId: id, leftOn: todayDhaka(), completedYears: 1, owedBdt: 0, providedBdt: 0, payoutMethod: 'cash', settledById: 'x', settledByName: 'x' } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await call('POST', `/hr/payroll/runs/${draft}/approve`, 'hr');
    await other;
    expect(res.statusCode, res.body).toBe(200);
    expect(await prisma.gratuityAccrual.count({ where: { employeeId: id } })).toBe(0);
  });
});

describe('shift rosters', () => {
  const add = (employeeId: string, date: string, shift: string, extra: Record<string, unknown> = {}, as: Who = 'admin') => call('POST', '/hr/roster', as, { employeeId, date, shift, ...extra });

  it('take shifts, but never a third in a row, counting a night into the next morning', async () => {
    const id = await employee();
    expect((await add(id, '2031-03-10', 'morning')).statusCode).toBe(201);
    expect((await add(id, '2031-03-10', 'evening')).statusCode).toBe(201);
    expect((await add(id, '2031-03-10', 'night')).statusCode).toBe(409);
    expect((await add(id, '2031-03-10', 'morning')).statusCode).toBe(409); // twice

    const other = await employee();
    expect((await add(other, '2031-03-10', 'night')).statusCode).toBe(201);
    expect((await add(other, '2031-03-11', 'morning')).statusCode).toBe(201);
    expect((await add(other, '2031-03-11', 'evening')).statusCode).toBe(409);
    // A gap breaks the run: evening the next day after a free morning is fine.
    expect((await add(other, '2031-03-12', 'evening')).statusCode).toBe(201);
    // Filling a gap that joins two runs into three is refused too.
    expect((await add(other, '2031-03-12', 'morning')).statusCode).toBe(201);
    expect((await add(other, '2031-03-11', 'night')).statusCode).toBe(409);
  });

  it('are refused on approved leave, for someone no longer active, or on another clinic’s ward', async () => {
    const id = await employee();
    await prisma.leaveRequest.create({ data: { organizationId: orgId, employeeId: id, kind: 'casual', fromDate: new Date(Date.UTC(2031, 4, 1)), toDate: new Date(Date.UTC(2031, 4, 3)), days: 3, reason: 'Away', status: 'approved', requestedById: 'x', decidedAt: new Date() } });
    expect((await add(id, '2031-05-02', 'morning')).statusCode).toBe(409);
    expect((await add(await employee({ active: false }), '2031-05-02', 'morning')).statusCode).toBe(409);
    const elsewhere = await prisma.organization.create({ data: { slug: `hrx-other-${stamp}`, name: 'Other', timezone: 'Asia/Dhaka' } });
    try {
      const theirWard = await prisma.ward.create({ data: { organizationId: elsewhere.id, name: 'Their ward' } });
      expect((await add(id, '2031-05-09', 'morning', { wardId: theirWard.id })).statusCode).toBe(404);
    } finally {
      await deleteOrganization(elsewhere.id);
    }
    const ward = await prisma.ward.create({ data: { organizationId: orgId, name: `Ward ${stamp}-${++seq}` } });
    const ok = await add(id, '2031-05-09', 'morning', { wardId: ward.id, note: 'Cover' });
    expect(ok.statusCode, ok.body).toBe(201);
    expect(ok.json()).toMatchObject({ date: '2031-05-09', shift: 'morning', ward: { id: ward.id }, onLeave: false });
  });

  it('are written by whoever keeps wards, read by staff, and show leave approved after the shift was set', async () => {
    const id = await employee({ userId: users.nurse });
    expect((await add(id, '2031-06-01', 'morning', {}, 'nurse')).statusCode).toBe(403);
    const shift = (await add(id, '2031-06-01', 'morning')).json().id as string;
    await prisma.leaveRequest.create({ data: { organizationId: orgId, employeeId: id, kind: 'sick', fromDate: new Date(Date.UTC(2031, 5, 1)), toDate: new Date(Date.UTC(2031, 5, 1)), days: 1, reason: 'Ill', status: 'approved', requestedById: 'x', decidedAt: new Date() } });
    const list = await call('GET', '/hr/roster?from=2031-06-01&to=2031-06-07', 'nurse');
    expect(list.statusCode).toBe(200);
    expect(list.json().shifts.find((s: { id: string }) => s.id === shift)).toMatchObject({ onLeave: true });
    expect((await call('GET', '/hr/roster?from=2031-06-07&to=2031-06-01', 'admin')).statusCode).toBe(400);
    expect((await call('DELETE', `/hr/roster/${shift}`, 'nurse')).statusCode).toBe(403);
    expect((await call('DELETE', `/hr/roster/${shift}`, 'admin')).statusCode).toBe(200);
    expect((await call('DELETE', `/hr/roster/${shift}`, 'admin')).statusCode).toBe(404);
  });

  it('two schedulers adding the shift that would be third: the second waits and is refused', async () => {
    const id = await employee();
    expect((await add(id, '2031-07-01', 'morning')).statusCode).toBe(201);
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const other = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Employee" WHERE "id" = ${id} FOR UPDATE`;
      await tx.shiftRoster.create({ data: { organizationId: orgId, employeeId: id, date: new Date(Date.UTC(2031, 6, 1)), shift: 'evening', createdById: 'x' } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await add(id, '2031-07-01', 'night');
    await other;
    expect(res.statusCode).toBe(409);
    expect(await prisma.shiftRoster.count({ where: { employeeId: id } })).toBe(2);
  });
});
