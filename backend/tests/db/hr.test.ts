import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { hrRoutes } from '../../apps/api/src/routes/hr.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';
import { annualTax, taxYearMonths } from '../../apps/api/src/lib/tax.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Human resources as the people who use it: HR keeps the register and the
 * attendance, staff ask for their own leave and someone else decides it, one
 * person prepares payroll and another approves it, and approval posts to the
 * ledger and makes the month final.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
const who = ['hr', 'hr2', 'payroll', 'headNurse', 'nurse', 'admin'] as const;
const tokens = {} as Record<(typeof who)[number], string>;
const users = {} as Record<(typeof who)[number], string>;
const stamp = `${Date.now()}`;
let seq = 0;

// Months as the clinic sees them (Asia/Dhaka): payroll judges "this month" there,
// and by UTC the month turns six hours late.
const monthsAgo = (n: number) => {
  const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date()).split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7);
};
const on = (period: string, dayOfMonth: number) => `${period}-${String(dayOfMonth).padStart(2, '0')}`;
const daysIn = (period: string) => new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate();
const [P1, P2, P3] = [monthsAgo(1), monthsAgo(2), monthsAgo(3)];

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
  await app.register(async (api) => hrRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `hr-${stamp}`, name: 'HR Clinic', timezone: 'Asia/Dhaka' } })).id;
  const roles: Record<(typeof who)[number], [string, string?]> = {
    hr: ['admin', 'hr_manager'],
    hr2: ['admin', 'hr_manager'],
    payroll: ['assistant', 'payroll_officer'],
    headNurse: ['assistant', 'head_nurse'],
    nurse: ['assistant'],
    admin: ['admin'],
  };
  for (const key of who) {
    const [role, preset] = roles[key];
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `017${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    if (preset) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    users[key] = u.id;
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: (typeof who)[number], payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const mark = (as: (typeof who)[number], date: string, employeeId: string, status: string) => call('PUT', '/hr/attendance', as, { date, entries: [{ employeeId, status }] });

describe('human resources and payroll', () => {
  const emp = {} as Record<'nurse' | 'head' | 'cleaner', string>;
  let nurseLeave: string;
  let run: string;

  it('keeps an employee register, linked to staff accounts and only by HR', async () => {
    const add = (body: Record<string, unknown>) => call('POST', '/hr/employees', 'hr', body);
    const nurse = await add({ name: 'Nurse Nila', designation: 'Staff nurse', joinedAt: '2020-01-01', basicBdt: 30_000, userId: users.nurse });
    expect(nurse.statusCode, nurse.body).toBe(201);
    emp.nurse = nurse.json().id;
    emp.head = (await add({ name: 'Head Nurse Hena', designation: 'Head nurse', joinedAt: '2019-01-01', basicBdt: 40_000, allowancesBdt: 5_000, userId: users.headNurse })).json().id;
    // Joined on the 11th of last month: the first ten days are not paid.
    emp.cleaner = (await add({ name: 'Cleaner Kamal', designation: 'Cleaner', joinedAt: on(P1, 11), basicBdt: 12_000 })).json().id;

    expect((await add({ name: 'Twice', designation: 'Nurse', joinedAt: '2020-01-01', basicBdt: 1, userId: users.nurse })).statusCode).toBe(409);
    const patient = await prisma.user.create({ data: { organizationId: orgId, phone: `015${stamp.slice(-6)}${++seq}`, role: 'patient' as never, name: 'Pat' } });
    expect((await add({ name: 'A patient', designation: 'None', joinedAt: '2020-01-01', basicBdt: 1, userId: patient.id })).statusCode).toBe(400);
    expect((await call('POST', '/hr/employees', 'admin', { name: 'No', designation: 'No', joinedAt: '2020-01-01', basicBdt: 1 })).statusCode).toBe(403);
  });

  it('records attendance by day, never ahead of the day', async () => {
    for (const [d, s] of [[3, 'absent'], [4, 'absent'], [5, 'half_day']] as const) expect((await mark('hr', on(P1, d), emp.nurse, s)).statusCode).toBe(200);
    const ahead = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    expect((await mark('hr', ahead, emp.nurse, 'present')).statusCode).toBe(400);
    expect((await mark('hr', on(P1, 3), 'not-an-employee', 'present')).statusCode).toBe(400);
    const sheet = (await call('GET', `/hr/attendance?date=${on(P1, 3)}`, 'payroll')).json();
    expect(sheet.rows.find((r: { employeeId: string }) => r.employeeId === emp.nurse).status).toBe('absent');
  });

  it('lets staff ask for their own leave, and someone else decide it', async () => {
    const mine = await call('POST', '/me/leave', 'nurse', { kind: 'unpaid', fromDate: on(P1, 10), toDate: on(P1, 11), reason: 'Family wedding' });
    expect(mine.statusCode, mine.body).toBe(201);
    expect(mine.json()).toMatchObject({ days: 2, status: 'pending' });
    nurseLeave = mine.json().id;
    expect((await call('POST', '/me/leave', 'nurse', { kind: 'casual', fromDate: on(P1, 11), toDate: on(P1, 12), reason: 'Overlaps' })).statusCode).toBe(409);
    // No employee record, no leave.
    expect((await call('POST', '/me/leave', 'admin', { kind: 'casual', fromDate: on(P1, 1), toDate: on(P1, 1), reason: 'Not employed' })).statusCode).toBe(404);

    const heads = (await call('POST', '/me/leave', 'headNurse', { kind: 'casual', fromDate: on(P1, 20), toDate: on(P1, 20), reason: 'Errand' })).json().id;
    expect((await call('POST', `/hr/leave/${heads}/approve`, 'headNurse')).statusCode).toBe(403);
    expect((await call('POST', `/hr/leave/${nurseLeave}/approve`, 'nurse')).statusCode).toBe(403);
    expect((await call('POST', `/hr/leave/${heads}/approve`, 'hr')).statusCode).toBe(200);

    const both = await Promise.all([call('POST', `/hr/leave/${nurseLeave}/approve`, 'headNurse'), call('POST', `/hr/leave/${nurseLeave}/approve`, 'hr')]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const day10 = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.nurse, date: new Date(`${on(P1, 10)}T00:00:00.000Z`) } } });
    expect(day10?.status).toBe('leave');
    expect((await call('POST', `/me/leave/${nurseLeave}/cancel`, 'nurse')).statusCode).toBe(409);
  });

  it('works out payroll from salary, absences, unpaid leave and the joining date', async () => {
    const created = await call('POST', '/hr/payroll/runs', 'payroll', { period: P1 });
    expect(created.statusCode, created.body).toBe(201);
    run = created.json().id;
    expect((await call('POST', '/hr/payroll/runs', 'payroll', { period: P1 })).statusCode).toBe(409);
    expect((await call('POST', '/hr/payroll/runs', 'payroll', { period: monthsAgo(-1) })).statusCode).toBe(400);

    const slips = async () =>
      Object.fromEntries(
        ((await call('GET', `/hr/payroll/runs/${run}`, 'payroll')).json().payslips as Array<{ employee: { id: string }; unpaidDays: number; deductionBdt: number; netBdt: number }>).map((p) => [p.employee.id, p]),
      );
    const days = daysIn(P1);
    let s = await slips();
    // Two absences, a half day and two days of unpaid leave.
    expect(s[emp.nurse]).toMatchObject({ unpaidDays: 4.5, deductionBdt: Math.round((30_000 * 4.5) / days) });
    expect(s[emp.cleaner]).toMatchObject({ unpaidDays: 10, deductionBdt: Math.round((12_000 * 10) / days) });
    // Casual leave is paid.
    expect(s[emp.head]).toMatchObject({ unpaidDays: 0, netBdt: 45_000 });

    // A late correction, then the draft is worked out again.
    expect((await mark('hr', on(P1, 6), emp.nurse, 'absent')).statusCode).toBe(200);
    expect((await call('POST', `/hr/payroll/runs/${run}/recalculate`, 'payroll')).statusCode).toBe(200);
    s = await slips();
    expect(s[emp.nurse]).toMatchObject({ unpaidDays: 5.5, deductionBdt: Math.round((30_000 * 5.5) / days) });
  });

  it('is approved by someone else, posts the cost to the ledger, and makes the month final', async () => {
    expect((await call('POST', `/hr/payroll/runs/${run}/approve`, 'payroll')).statusCode).toBe(403);
    const approved = await call('POST', `/hr/payroll/runs/${run}/approve`, 'hr');
    expect(approved.statusCode, approved.body).toBe(200);
    const net = approved.json().netBdt as number;

    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { organizationId: orgId, source: 'payroll', sourceRef: run }, include: { lines: { include: { account: true } } } });
    expect(entry.lines.map((l) => [l.account.code, l.debitBdt, l.creditBdt]).sort()).toEqual([
      ['2100', 0, net],
      ['5000', net, 0],
    ]);

    expect((await call('POST', `/hr/payroll/runs/${run}/approve`, 'hr2')).statusCode).toBe(409);
    expect((await call('POST', `/hr/payroll/runs/${run}/recalculate`, 'payroll')).statusCode).toBe(409);
    expect((await mark('hr', on(P1, 7), emp.nurse, 'absent')).statusCode).toBe(409);
    expect((await call('POST', '/me/leave', 'nurse', { kind: 'sick', fromDate: on(P1, 25), toDate: on(P1, 25), reason: 'Retroactive' })).statusCode).toBe(409);
  });

  it('is never approved by whoever prepared it, nor into closed books', async () => {
    const mine = (await call('POST', '/hr/payroll/runs', 'hr', { period: P2 })).json().id;
    expect((await call('POST', `/hr/payroll/runs/${mine}/approve`, 'hr')).statusCode).toBe(403);

    await prisma.ledgerPeriod.create({ data: { organizationId: orgId, closedThrough: new Date(`${on(P2, daysIn(P2))}T00:00:00.000Z`), closedById: users.hr } });
    expect((await call('POST', `/hr/payroll/runs/${mine}/approve`, 'hr2')).statusCode).toBe(409);
    expect((await prisma.payrollRun.findUniqueOrThrow({ where: { id: mine } })).status).toBe('draft');
    expect(await prisma.journalEntry.count({ where: { sourceRef: mine } })).toBe(0);
  });

  it('shows each employee their own approved payslips and nobody else\'s', async () => {
    const nurse = (await call('GET', '/me/payslips', 'nurse')).json();
    expect(nurse.payslips.map((p: { period: string }) => p.period)).toEqual([P1]);
    expect(nurse.payslips[0].netBdt).toBe(30_000 - Math.round((30_000 * 5.5) / daysIn(P1)));
    expect((await call('GET', '/me/payslips', 'headNurse')).json().payslips[0].netBdt).toBe(45_000);
    expect((await call('GET', '/me/payslips', 'admin')).json()).toEqual({ linked: false, payslips: [] });
  });

  it('makes an attendance change wait for an approval in progress, then refuses it', async () => {
    // Approve P3 while holding its month lock. An attendance write that does not
    // take the lock reads the month as open and goes through.
    const draft = (await call('POST', '/hr/payroll/runs', 'hr2', { period: P3 })).json().id;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    const approving = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payroll:${orgId}:${P3}`}))`;
      await tx.payrollRun.update({ where: { id: draft }, data: { status: 'approved' } });
      locked();
      await held;
    });
    await lockTaken;
    const pending = mark('hr', on(P3, 5), emp.nurse, 'absent');
    await new Promise((r) => setTimeout(r, 300));
    release();
    await approving;
    expect((await pending).statusCode).toBe(409);
  });
});

describe('leave allowances and statutory deductions', () => {
  let clerk: string;
  let intern: string;
  const ask = (fromDate: string, toDate: string, kind = 'casual') => call('POST', '/me/leave', 'admin', { kind, fromDate, toDate, reason: 'Allowance check' });

  it('lets HR set the yearly allowance, defaulting to the Labour Act', async () => {
    const before = (await call('GET', '/hr/leave-policy', 'hr')).json().policy as Array<{ kind: string; daysPerYear: number }>;
    expect(Object.fromEntries(before.map((p) => [p.kind, p.daysPerYear]))).toEqual({ casual: 10, sick: 14, earned: 20, maternity: 112 });
    expect((await call('PUT', '/hr/leave-policy', 'payroll', { policy: [{ kind: 'casual', daysPerYear: 3 }] })).statusCode).toBe(403);
    expect((await call('PUT', '/hr/leave-policy', 'hr', { policy: [{ kind: 'casual', daysPerYear: 3 }] })).statusCode).toBe(200);

    clerk = (await call('POST', '/hr/employees', 'hr', { name: 'Clerk Kona', designation: 'Clerk', joinedAt: '2020-01-01', basicBdt: 20_000, allowancesBdt: 10_000, pfPercent: 10, monthlyTaxBdt: 1500, userId: users.admin })).json().id;
    intern = (await call('POST', '/hr/employees', 'hr', { name: 'Intern Imon', designation: 'Intern', joinedAt: '2020-01-01', basicBdt: 5000, monthlyTaxBdt: 9000 })).json().id;
    expect(clerk && intern).toBeTruthy();
  });

  it('refuses paid leave beyond the allowance, counting what is pending', async () => {
    expect((await ask('2030-03-02', '2030-03-03')).statusCode).toBe(201);
    expect((await ask('2030-03-10', '2030-03-10')).statusCode).toBe(201);
    const over = await ask('2030-04-01', '2030-04-01');
    expect(over.statusCode).toBe(409);
    expect(over.json().error).toContain('Only 0 casual day(s) left in 2030');
    // Unpaid leave has no allowance; a request across the new year is checked year by year.
    expect((await ask('2030-05-01', '2030-05-10', 'unpaid')).statusCode).toBe(201);
    expect((await ask('2030-12-31', '2031-01-01')).statusCode).toBe(409);

    const bal = (await call('GET', `/hr/employees/${clerk}/leave-balance?year=2030`, 'hr')).json().balances as Array<{ kind: string; taken: number; pending: number; remaining: number }>;
    expect(bal.find((b) => b.kind === 'casual')).toMatchObject({ taken: 0, pending: 3, remaining: 0 });
  });

  it('checks the allowance again at approval, after the policy has been cut', async () => {
    const requests = (await call('GET', '/hr/leave?status=pending', 'hr')).json().requests as Array<{ id: string; employee: { id: string }; days: number; kind: string }>;
    const twoDays = requests.find((r) => r.employee.id === clerk && r.kind === 'casual' && r.days === 2)!;
    await call('PUT', '/hr/leave-policy', 'hr', { policy: [{ kind: 'casual', daysPerYear: 1 }] });
    expect((await call('POST', `/hr/leave/${twoDays.id}/approve`, 'hr')).statusCode).toBe(409);
    await call('PUT', '/hr/leave-policy', 'hr', { policy: [{ kind: 'casual', daysPerYear: 3 }] });
    expect((await call('POST', `/hr/leave/${twoDays.id}/approve`, 'hr')).statusCode).toBe(200);
    expect((await call('GET', '/me/leave-balance', 'admin')).json().balances.find((b: { kind: string }) => b.kind === 'casual')).toMatchObject({ allowed: 3 });
  });

  it('withholds provident fund and tax, and posts each to its own payable', async () => {
    const P0 = monthsAgo(0);
    const run = (await call('POST', '/hr/payroll/runs', 'payroll', { period: P0 })).json().id as string;
    const slips = Object.fromEntries(
      ((await call('GET', `/hr/payroll/runs/${run}`, 'hr')).json().payslips as Array<{ employee: { id: string }; pfBdt: number; taxBdt: number; netBdt: number }>).map((p) => [p.employee.id, p]),
    );
    // 10% of a 20,000 basic; 1,500 tax; of 30,000 gross.
    expect(slips[clerk]).toMatchObject({ pfBdt: 2000, taxBdt: 1500, netBdt: 26_500 });
    // Tax never takes more than is left to pay.
    expect(slips[intern]).toMatchObject({ pfBdt: 0, taxBdt: 5000, netBdt: 0 });

    const approved = await call('POST', `/hr/payroll/runs/${run}/approve`, 'hr');
    expect(approved.statusCode, approved.body).toBe(200);
    const r = approved.json();
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { sourceRef: run }, include: { lines: { include: { account: true } } } });
    const by = Object.fromEntries(entry.lines.map((l) => [l.account.code, l.debitBdt || -l.creditBdt]));
    expect(by['5000']).toBe(r.grossBdt - r.deductionsBdt);
    expect([by['2100'], by['2200'], by['2300']]).toEqual([-r.netBdt, -r.pfBdt, -r.taxBdt]);
    expect(r.pfBdt).toBe(2000);
    expect(r.taxBdt).toBe(6500);
    expect(entry.lines.reduce((t, l) => t + l.debitBdt - l.creditBdt, 0)).toBe(0);

    expect((await call('GET', '/me/payslips', 'admin')).json().payslips[0]).toMatchObject({ period: P0, pfBdt: 2000, taxBdt: 1500, netBdt: 26_500 });
  });
});

describe('salary by bank, and income tax for the year', () => {
  const P4 = monthsAgo(4);
  const startYear = Number(P4.slice(5, 7)) >= 7 ? Number(P4.slice(0, 4)) : Number(P4.slice(0, 4)) - 1;
  const emp = {} as Record<'bina' | 'wasi' | 'half' | 'tania' | 'formula', string>;
  let run: string;
  const add = (body: Record<string, unknown>) => call('POST', '/hr/employees', 'hr', { designation: 'Staff', joinedAt: '2020-01-01', ...body });
  const bank = { payMethod: 'bank', bankName: 'Sonali Bank', bankBranch: 'Motijheel', bankAccountName: 'BINA AKTER', bankAccountNumber: '0123456789012', bankRoutingNumber: '200274950' };

  it('keeps bank details, and shows the account number only by its ending', async () => {
    expect((await add({ name: 'Bad routing', basicBdt: 1, ...bank, bankRoutingNumber: '12345' })).statusCode).toBe(400);
    emp.bina = (await add({ name: 'Banker Bina', basicBdt: 20_000, ...bank })).json().id;
    emp.wasi = (await add({ name: 'Wallet Wasi', basicBdt: 10_000, payMethod: 'bkash', walletNumber: '01712345678' })).json().id;
    emp.half = (await add({ name: 'Half Hasan', basicBdt: 10_000, payMethod: 'bank', bankName: 'Janata Bank' })).json().id;
    emp.formula = (await add({ name: 'Formula Farid', basicBdt: 10_000, ...bank, bankAccountName: '=HYPERLINK("x")', bankAccountNumber: '5555666677' })).json().id;
    emp.tania = (await add({ name: 'Taxed Tania', basicBdt: 200_000, allowancesBdt: 50_000 })).json().id;

    const list = await call('GET', '/hr/employees', 'hr');
    expect(list.body).not.toContain('0123456789012');
    expect(list.json().employees.find((e: { id: string }) => e.id === emp.bina).pay).toMatchObject({ method: 'bank', accountNumberEnding: '9012', routingNumber: '200274950' });
    // A patch that does not name the pay fields leaves them as they were.
    expect((await call('PATCH', `/hr/employees/${emp.bina}`, 'hr', { designation: 'Senior staff' })).json()).toMatchObject({ designation: 'Senior staff', pay: { method: 'bank', accountNumberEnding: '9012' }, taxCategory: 'general' });
  });

  it('gives the bank transfer file of an approved payroll, to its approvers only', async () => {
    // An earlier test closed the books through two months ago; this month is older still.
    await prisma.ledgerPeriod.deleteMany({ where: { organizationId: orgId } });
    run = (await call('POST', '/hr/payroll/runs', 'payroll', { period: P4 })).json().id;
    expect((await call('GET', `/hr/payroll/runs/${run}/bank-transfer`, 'hr')).statusCode).toBe(409);
    expect((await call('POST', `/hr/payroll/runs/${run}/approve`, 'hr')).statusCode).toBe(200);
    expect((await call('GET', `/hr/payroll/runs/${run}/bank-transfer`, 'payroll')).statusCode).toBe(403);

    const file = (await call('GET', `/hr/payroll/runs/${run}/bank-transfer`, 'hr')).json();
    const net = Object.fromEntries((await prisma.payslip.findMany({ where: { runId: run } })).map((p) => [p.employeeId, p.netBdt]));
    expect(file.bank).toEqual(
      expect.arrayContaining([expect.objectContaining({ employeeId: emp.bina, accountNumber: '0123456789012', routingNumber: '200274950', amountBdt: net[emp.bina] })]),
    );
    expect(file.bank.map((b: { employeeId: string }) => b.employeeId).sort()).toEqual([emp.bina, emp.formula].sort());
    expect(file.missingBankDetails).toEqual([expect.objectContaining({ employeeId: emp.half })]);
    expect(file.bkash).toEqual([expect.objectContaining({ employeeId: emp.wasi, walletNumber: '01712345678' })]);
    expect(file.bankTotalBdt).toBe(net[emp.bina]! + net[emp.formula]!);

    const csv = await call('GET', `/hr/payroll/runs/${run}/bank-transfer?format=csv`, 'hr');
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body).toContain('"0123456789012"');
    expect(csv.body).not.toContain('Half Hasan');
    // A cell that opens with = is text to a spreadsheet, not a formula.
    expect(csv.body).toContain(`"'=HYPERLINK(""x"")"`);
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'payroll.bank_file', target: run } })).toBe(2);
  });

  it("works out each employee's tax for the year and sets the monthly withholding from it", async () => {
    const months = taxYearMonths(startYear);
    const approvedPeriods = new Set((await prisma.payrollRun.findMany({ where: { organizationId: orgId, status: 'approved', period: { in: months } }, select: { period: true } })).map((r) => r.period));
    // Every month without an approved payroll is projected as income; only those still to come can withhold.
    const unpaid = months.filter((m) => !approvedPeriods.has(m));
    const remaining = unpaid.filter((m) => m >= monthsAgo(0)).length;
    const perMonth = (tax: number) => (remaining > 0 ? Math.ceil(tax / remaining) : 0);
    const row = async () => ((await call('GET', `/hr/tax/computation?year=${startYear}`, 'payroll')).json().employees as Array<{ employee: { id: string } } & Record<string, unknown>>).find((r) => r.employee.id === emp.tania)!;

    // One month of 250,000 approved, the rest projected at 250,000: well past the minimum tax.
    const projected = 250_000 + 250_000 * unpaid.length;
    const expected = annualTax(projected, 'general', 0).taxBdt;
    expect(await row()).toMatchObject({ earnedBdt: 250_000, remainingMonths: remaining, projectedBdt: projected, withheldBdt: 0, working: expect.objectContaining({ taxBdt: expected }), suggestedMonthlyBdt: perMonth(expected), currentMonthlyBdt: 0 });

    // A rebate and a category come off the year's tax.
    await call('PATCH', `/hr/employees/${emp.tania}`, 'hr', { taxCategory: 'female_or_senior', annualTaxRebateBdt: 2_000 });
    const lower = annualTax(projected, 'female_or_senior', 2_000).taxBdt;
    expect(lower).toBeLessThan(expected);
    expect(((await row()).working as { taxBdt: number }).taxBdt).toBe(lower);

    expect((await call('POST', '/hr/tax/apply', 'payroll', { year: startYear, employeeIds: [emp.tania] })).statusCode).toBe(403);
    expect((await call('POST', '/hr/tax/apply', 'hr', { year: startYear, employeeIds: [emp.tania, 'not-an-employee'] })).statusCode).toBe(400);
    const applied = await call('POST', '/hr/tax/apply', 'hr', { year: startYear, employeeIds: [emp.tania] });
    expect(applied.json().updated).toEqual([{ employeeId: emp.tania, monthlyTaxBdt: perMonth(lower) }]);
    expect((await prisma.employee.findUniqueOrThrow({ where: { id: emp.tania } })).monthlyTaxBdt).toBe(perMonth(lower));
  });

  it("follows the clinic's own tax rules once HR sets them", async () => {
    const flat = { exemptDivisor: 0, exemptCapBdt: 0, thresholds: { general: 0, female_or_senior: 0, disabled: 0, freedom_fighter: 0 }, bands: [{ widthBdt: null, ratePercent: 10 }], minimumTaxBdt: 0 };
    expect((await call('PUT', '/hr/tax-policy', 'payroll', flat)).statusCode).toBe(403);
    expect((await call('PUT', '/hr/tax-policy', 'hr', { ...flat, bands: [{ widthBdt: null, ratePercent: 10 }, { widthBdt: null, ratePercent: 20 }] })).statusCode).toBe(400);
    expect((await call('PUT', '/hr/tax-policy', 'hr', flat)).json().policy).toMatchObject({ custom: true, minimumTaxBdt: 0 });
    const r = ((await call('GET', `/hr/tax/computation?year=${startYear}`, 'hr')).json().employees as Array<{ employee: { id: string }; projectedBdt: number; working: { taxBdt: number } }>).find((x) => x.employee.id === emp.tania)!;
    // 10% of everything, less the 2,000 rebate.
    expect(r.working.taxBdt).toBe(Math.round(r.projectedBdt / 10) - 2_000);
  });
});


describe('the tax deducted certificate', () => {
  it("lists each approved month's pay and tax for the year, to payroll and to the employee themselves", async () => {
    const nurse = await prisma.employee.findFirstOrThrow({ where: { organizationId: orgId, userId: users.nurse } });
    const slips = await prisma.payslip.findMany({ where: { employeeId: nurse.id, run: { status: 'approved' } }, include: { run: { select: { period: true } } } });
    expect(slips.length).toBeGreaterThan(0);
    const period = slips[0]!.run.period;
    const startYear = Number(period.slice(5, 7)) >= 7 ? Number(period.slice(0, 4)) : Number(period.slice(0, 4)) - 1;
    const inYear = slips.filter((p) => taxYearMonths(startYear).includes(p.run.period));

    expect((await call('GET', `/hr/employees/${nurse.id}/tax-certificate?year=${startYear}`, 'nurse')).statusCode).toBe(403);
    const cert = await call('GET', `/hr/employees/${nurse.id}/tax-certificate?year=${startYear}`, 'payroll');
    expect(cert.statusCode, cert.body).toBe(200);
    const c = cert.json();
    expect(c).toMatchObject({ employer: 'HR Clinic', employee: { id: nurse.id, name: 'Nurse Nila' } });
    expect(c.months.map((m: { period: string }) => m.period)).toEqual(inYear.map((p) => p.run.period).sort());
    expect(c.totals).toEqual({
      earnedBdt: inYear.reduce((t, p) => t + p.grossBdt - p.deductionBdt, 0),
      pfBdt: inYear.reduce((t, p) => t + p.pfBdt, 0),
      taxBdt: inYear.reduce((t, p) => t + p.taxBdt, 0),
      netBdt: inYear.reduce((t, p) => t + p.netBdt, 0),
    });
    // The employee reads the same certificate as their own, and nobody else's.
    expect((await call('GET', `/me/tax-certificate?year=${startYear}`, 'nurse')).json()).toMatchObject({ employee: { id: nurse.id }, totals: c.totals });
    expect((await call('GET', `/me/tax-certificate?year=${startYear}`, 'hr2')).statusCode).toBe(404);
  });

  it('counts approved payroll only', async () => {
    const draft = await prisma.payrollRun.findFirst({ where: { organizationId: orgId, status: 'draft' }, include: { payslips: { take: 1 } } });
    // The run for two months ago was left a draft by an earlier test.
    expect(draft?.payslips[0]).toBeDefined();
    if (!draft?.payslips[0]) return;
    const startYear = Number(draft.period.slice(5, 7)) >= 7 ? Number(draft.period.slice(0, 4)) : Number(draft.period.slice(0, 4)) - 1;
    const cert = (await call('GET', `/hr/employees/${draft.payslips[0].employeeId}/tax-certificate?year=${startYear}`, 'hr')).json();
    expect(cert.months.map((m: { period: string }) => m.period)).not.toContain(draft.period);
  });
});

describe("the employer's statement of tax withheld", () => {
  it('totals each approved month for the year, for payroll approvers, as figures or a file', async () => {
    const approved = await prisma.payrollRun.findMany({ where: { organizationId: orgId, status: 'approved' }, include: { payslips: true } });
    const period = approved[0]!.period;
    const startYear = Number(period.slice(5, 7)) >= 7 ? Number(period.slice(0, 4)) : Number(period.slice(0, 4)) - 1;
    const inYear = approved.filter((r) => taxYearMonths(startYear).includes(r.period));
    expect((await call('GET', `/hr/tax/withholding?year=${startYear}`, 'payroll')).statusCode).toBe(403);
    const st = (await call('GET', `/hr/tax/withholding?year=${startYear}`, 'hr')).json();
    expect(st.months.map((m: { period: string }) => m.period)).toEqual(inYear.map((r) => r.period).sort());
    expect(st.totals.taxBdt).toBe(inYear.reduce((t, r) => t + r.taxBdt, 0));
    expect(st.totals.earnedBdt).toBe(inYear.reduce((t, r) => t + r.grossBdt - r.deductionsBdt, 0));
    // A draft month is not in it.
    const draft = await prisma.payrollRun.findFirstOrThrow({ where: { organizationId: orgId, status: 'draft' } });
    expect(st.months.map((m: { period: string }) => m.period)).not.toContain(draft.period);
    const csv = await call('GET', `/hr/tax/withholding?year=${startYear}&format=csv`, 'hr');
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body.split('\r\n').filter(Boolean)).toHaveLength(st.rows.length + 1);
  });
});

