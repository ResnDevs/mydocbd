import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription, requireRole } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';
import { accountsByCode, ensureChart, postEntry } from '../lib/ledger.js';
import { annualTax, DEFAULT_TAX_RULES, TAX_CATEGORIES, taxYearMonths, type TaxRules } from '../lib/tax.js';
import { gratuityEarned, gratuityRules } from '../lib/gratuity.js';
import { branchForCreate, branchWhere, ownBranchesWhere, requireWholeClinic } from '../lib/branch-scope.js';

/**
 * Human resources: employees, attendance, leave and monthly payroll.
 *
 * Leave is requested by the employee (or by HR on their behalf) and decided by
 * someone else: nobody approves their own. Payroll is prepared as a draft and
 * approved by someone other than whoever prepared it; approval posts the
 * salary cost to the ledger and makes that month's attendance and leave final.
 * Every write that touches a month takes that month's lock, so an attendance
 * change cannot slip in while the month's payroll is being approved.
 *
 * Paid leave is drawn from a yearly allowance per kind; a request or an
 * approval that would overdraw it is refused. Payroll withholds provident fund
 * (a percent of the basic earned) and income tax (a monthly amount HR sets),
 * and posts them to their own payable accounts.
 *
 * The monthly tax can be worked out from the year's projected salary under the
 * clinic's tax rules (lib/tax.ts), and set from that. An approved payroll
 * gives the bank transfer file the bank pays salaries from; account numbers
 * appear in full only there, to whoever approves payroll, and each download is
 * written to the audit log.
 */

const STATUSES = ['present', 'absent', 'half_day', 'leave', 'holiday'] as const;
const LEAVE_KINDS = ['casual', 'sick', 'earned', 'maternity', 'unpaid'] as const;
/** Days a year under the Bangladesh Labour Act 2006 (earned leave approximated at 20), until a clinic sets its own. */
const DEFAULT_LEAVE: Record<Exclude<(typeof LEAVE_KINDS)[number], 'unpaid'>, number> = { casual: 10, sick: 14, earned: 20, maternity: 112 };
export const STAFF = ['doctor', 'assistant', 'admin', 'lab_tech', 'org_owner'] as const;
export const DAY = 86_400_000;

export const conflict = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
export const badRequest = (message: string) => Object.assign(new Error(message), { statusCode: 400 });
export const forbidden = (message: string) => Object.assign(new Error(message), { statusCode: 403 });
export const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { statusCode: 404 });

export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
export const toDate = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
const monthOf = (d: Date) => ymd(d).slice(0, 7);
export const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });
const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

export function monthBounds(period: string) {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 0));
  return { start, end, days: end.getUTCDate() };
}
const daysBetween = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / DAY) + 1;
function monthsCovered(from: Date, to: Date) {
  const out = new Set<string>();
  for (let t = from.getTime(); t <= to.getTime(); t += DAY) out.add(monthOf(new Date(t)));
  return [...out].sort();
}

export async function todayIn(orgId: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } });
  return toDate(new Intl.DateTimeFormat('en-CA', { timeZone: org?.timezone || 'Asia/Dhaka' }).format(new Date()));
}

/**
 * Takes each month's lock, in order so two writers never wait on each other.
 * Payroll approval takes the same lock before it freezes the month.
 */
export async function lockMonths(tx: Prisma.TransactionClient, orgId: string, months: string[]) {
  for (const m of [...months].sort()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payroll:${orgId}:${m}`}))`;
}

/** Refuses a change to a month whose payroll is approved. Call under lockMonths. */
async function assertMonthsOpen(tx: Prisma.TransactionClient, orgId: string, months: string[]) {
  const frozen = await tx.payrollRun.findFirst({ where: { organizationId: orgId, period: { in: months }, status: 'approved' }, select: { period: true } });
  if (frozen) throw conflict(`Payroll for ${frozen.period} is approved; its attendance and leave are final`);
}

const employeeBody = z.object({
  name: z.string().trim().min(2).max(120),
  /** The branch they work at. A PATCH naming another branch moves them. */
  branchId: z.string().trim().min(1).optional().nullable(),
  designation: z.string().trim().min(2).max(80),
  department: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(20).optional().nullable(),
  joinedAt: day,
  basicBdt: z.number().int().min(0).max(10_000_000),
  allowancesBdt: z.number().int().min(0).max(10_000_000).default(0),
  pfPercent: z.number().int().min(0).max(50).default(0),
  monthlyTaxBdt: z.number().int().min(0).max(10_000_000).default(0),
  userId: z.string().min(1).optional().nullable(),
  payMethod: z.enum(['bank', 'bkash', 'nagad', 'cash']).default('cash'),
  bankName: z.string().trim().min(2).max(80).optional().nullable(),
  bankBranch: z.string().trim().max(80).optional().nullable(),
  bankAccountName: z.string().trim().min(2).max(120).optional().nullable(),
  bankAccountNumber: z.string().trim().regex(/^[0-9-]{6,24}$/, 'Digits only').optional().nullable(),
  bankRoutingNumber: z.string().trim().regex(/^\d{9}$/, 'Nine digits').optional().nullable(),
  walletNumber: z.string().trim().regex(/^01\d{9}$/, 'An 11-digit mobile number').optional().nullable(),
  taxCategory: z.enum(TAX_CATEGORIES).default('general'),
  annualTaxRebateBdt: z.number().int().min(0).max(10_000_000).default(0),
});
/** Fields a patch may set to null or a value; undefined leaves them alone. */
const PAY_FIELDS = ['payMethod', 'bankName', 'bankBranch', 'bankAccountName', 'bankAccountNumber', 'bankRoutingNumber', 'walletNumber', 'taxCategory', 'annualTaxRebateBdt'] as const;

type EmployeeRow = Prisma.EmployeeGetPayload<{ include: { user: { select: { id: true; name: true; role: true } } } }>;
const serializeEmployee = (e: EmployeeRow) => ({
  id: e.id,
  name: e.name,
  designation: e.designation,
  department: e.department,
  phone: e.phone,
  joinedAt: ymd(e.joinedAt),
  basicBdt: e.basicBdt,
  allowancesBdt: e.allowancesBdt,
  pfPercent: e.pfPercent,
  monthlyTaxBdt: e.monthlyTaxBdt,
  taxCategory: e.taxCategory,
  annualTaxRebateBdt: e.annualTaxRebateBdt,
  // The account number only ever leaves in full in the bank transfer file.
  pay: {
    method: e.payMethod,
    bankName: e.bankName,
    bankBranch: e.bankBranch,
    accountName: e.bankAccountName,
    accountNumberEnding: e.bankAccountNumber ? e.bankAccountNumber.slice(-4) : null,
    routingNumber: e.bankRoutingNumber,
    walletNumber: e.walletNumber,
  },
  active: e.active,
  account: e.user ? { id: e.user.id, name: e.user.name, role: e.user.role } : null,
});

/** A staff account of this clinic, or a 400. Patients are never employees. */
async function assertStaffAccount(orgId: string, userId: string) {
  const user = await prisma.user.findFirst({ where: { id: userId, organizationId: orgId, role: { not: 'patient' } }, select: { id: true } });
  if (!user) throw badRequest("That account is not one of this clinic's staff");
}

type LeaveRow = Prisma.LeaveRequestGetPayload<{ include: { employee: { select: { id: true; name: true; designation: true } } } }>;
const serializeLeave = (l: LeaveRow) => ({
  id: l.id,
  employee: l.employee,
  kind: l.kind,
  fromDate: ymd(l.fromDate),
  toDate: ymd(l.toDate),
  days: l.days,
  reason: l.reason,
  status: l.status,
  decidedByName: l.decidedByName,
  decidedAt: l.decidedAt?.toISOString() ?? null,
  decisionNote: l.decisionNote,
  createdAt: l.createdAt.toISOString(),
});
const leaveInclude = { employee: { select: { id: true, name: true, designation: true } } } as const;
const leaveBody = z.object({
  kind: z.enum(LEAVE_KINDS),
  fromDate: day,
  toDate: day,
  reason: z.string().trim().min(3).max(500),
});

/** The clinic's yearly allowance for each kind of paid leave. */
async function leavePolicy(db: Prisma.TransactionClient, orgId: string) {
  const rows = await db.leavePolicy.findMany({ where: { organizationId: orgId } });
  return { ...DEFAULT_LEAVE, ...Object.fromEntries(rows.map((r) => [r.kind, r.daysPerYear])) } as Record<string, number>;
}

/** Days of [from, to] that fall in `year`. */
const daysInYear = (from: Date, to: Date, year: number) => {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  return from > end || to < start ? 0 : daysBetween(from > start ? from : start, to < end ? to : end);
};

/** What an employee has taken and has left of each kind in a year. */
async function balances(db: Prisma.TransactionClient, orgId: string, employeeId: string, year: number) {
  const policy = await leavePolicy(db, orgId);
  const rows = await db.leaveRequest.findMany({
    where: { employeeId, status: { in: ['approved', 'pending'] }, fromDate: { lte: new Date(Date.UTC(year, 11, 31)) }, toDate: { gte: new Date(Date.UTC(year, 0, 1)) } },
    select: { kind: true, status: true, fromDate: true, toDate: true },
  });
  return Object.entries(policy).map(([kind, allowed]) => {
    const of = (status: string) => rows.filter((r) => r.kind === kind && r.status === status).reduce((t, r) => t + daysInYear(r.fromDate, r.toDate, year), 0);
    const taken = of('approved');
    const pending = of('pending');
    return { kind, allowed, taken, pending, remaining: allowed - taken - pending };
  });
}

/**
 * Refuses leave that would take more of a kind than the year allows, counting
 * the requests in `statuses` (other than `exceptId`). Unpaid leave has no
 * allowance. Each calendar year the request touches is checked on its own.
 */
async function assertAllowance(tx: Prisma.TransactionClient, orgId: string, employeeId: string, kind: string, from: Date, to: Date, statuses: string[], exceptId?: string) {
  if (kind === 'unpaid') return;
  const allowed = (await leavePolicy(tx, orgId))[kind] ?? 0;
  for (let year = from.getUTCFullYear(); year <= to.getUTCFullYear(); year++) {
    const others = await tx.leaveRequest.findMany({
      where: { employeeId, kind, status: { in: statuses }, ...(exceptId && { id: { not: exceptId } }), fromDate: { lte: new Date(Date.UTC(year, 11, 31)) }, toDate: { gte: new Date(Date.UTC(year, 0, 1)) } },
      select: { fromDate: true, toDate: true },
    });
    const used = others.reduce((t, r) => t + daysInYear(r.fromDate, r.toDate, year), 0);
    const wanted = daysInYear(from, to, year);
    if (used + wanted > allowed) throw conflict(`Only ${Math.max(0, allowed - used)} ${kind} day(s) left in ${year}; this asks for ${wanted}`);
  }
}

/** Files a request: the dates make sense, the month is open, and it overlaps nothing pending or approved. */
async function requestLeave(orgId: string, employeeId: string, body: z.infer<typeof leaveBody>, requestedById: string) {
  const from = toDate(body.fromDate);
  const to = toDate(body.toDate);
  if (to < from) throw badRequest('Leave ends before it starts');
  const days = daysBetween(from, to);
  if (days > 180) throw badRequest('A single request covers at most 180 days');
  const months = monthsCovered(from, to);
  return prisma.$transaction(async (tx) => {
    await lockMonths(tx, orgId, months);
    await assertMonthsOpen(tx, orgId, months);
    // One request at a time per employee, so two overlapping requests cannot both pass the check.
    await tx.$executeRaw`SELECT 1 FROM "Employee" WHERE "id" = ${employeeId} FOR UPDATE`;
    const overlap = await tx.leaveRequest.findFirst({
      where: { employeeId, status: { in: ['pending', 'approved'] }, fromDate: { lte: to }, toDate: { gte: from } },
      select: { fromDate: true, toDate: true, status: true },
    });
    if (overlap) throw conflict(`Overlaps ${overlap.status} leave from ${ymd(overlap.fromDate)} to ${ymd(overlap.toDate)}`);
    // Pending requests count against the allowance too, so two requests cannot each pass on what is left.
    await assertAllowance(tx, orgId, employeeId, body.kind, from, to, ['approved', 'pending']);
    return tx.leaveRequest.create({
      data: { organizationId: orgId, employeeId, kind: body.kind, fromDate: from, toDate: to, days, reason: body.reason, requestedById },
      include: leaveInclude,
    });
  });
}

/** Approves or rejects a pending request; never the decider's own. */
async function decideLeave(request: FastifyRequest, orgId: string, decision: 'approved' | 'rejected') {
  const { id } = z.object({ id: z.string() }).parse(request.params);
  const { note } = z.object({ note: z.string().trim().max(300).optional() }).parse(request.body ?? {});
  const leave = await prisma.leaveRequest.findFirst({ where: { id, organizationId: orgId, employee: await ownBranchesWhere(request) }, include: { employee: { select: { userId: true } } } });
  if (!leave) throw notFound('Leave request');
  if (leave.employee.userId === request.user.sub) throw forbidden('You cannot decide your own leave');
  const months = monthsCovered(leave.fromDate, leave.toDate);
  const who = actor(request);
  return prisma.$transaction(async (tx) => {
    await lockMonths(tx, orgId, months);
    if (decision === 'approved') {
      await assertMonthsOpen(tx, orgId, months);
      await tx.$executeRaw`SELECT 1 FROM "Employee" WHERE "id" = ${leave.employeeId} FOR UPDATE`;
      // A policy cut since the request was made is honoured at approval.
      await assertAllowance(tx, orgId, leave.employeeId, leave.kind, leave.fromDate, leave.toDate, ['approved'], leave.id);
    }
    const claimed = await tx.leaveRequest.updateMany({
      where: { id, organizationId: orgId, status: 'pending' },
      data: { status: decision, decidedById: who.id, decidedByName: who.name, decidedAt: new Date(), decisionNote: note ?? null },
    });
    if (claimed.count !== 1) {
      const now = await tx.leaveRequest.findUnique({ where: { id }, select: { status: true } });
      throw conflict(`This request is ${now?.status ?? 'gone'}`);
    }
    if (decision === 'approved') {
      // Approved leave is the day's attendance.
      for (let t = leave.fromDate.getTime(); t <= leave.toDate.getTime(); t += DAY) {
        const date = new Date(t);
        await tx.attendanceRecord.upsert({
          where: { employeeId_date: { employeeId: leave.employeeId, date } },
          create: { organizationId: orgId, employeeId: leave.employeeId, date, status: 'leave', note: `${leave.kind} leave`, recordedById: who.id },
          update: { status: 'leave', note: `${leave.kind} leave`, recordedById: who.id },
        });
      }
    }
    return serializeLeave(await tx.leaveRequest.findUniqueOrThrow({ where: { id }, include: leaveInclude }));
  });
}

/**
 * Works out a month's payslips from salary, attendance and approved unpaid
 * leave. A day's pay is the monthly gross over the days in the month; an
 * absence costs a day, a half day half of one, unpaid leave a day each, and
 * days before the employee joined are not paid.
 */
async function payslipsFor(tx: Prisma.TransactionClient, orgId: string, period: string) {
  const { start, end, days } = monthBounds(period);
  const employees = await tx.employee.findMany({ where: { organizationId: orgId, active: true, joinedAt: { lte: end } }, orderBy: { name: 'asc' } });
  const absences = await tx.attendanceRecord.findMany({
    where: { organizationId: orgId, date: { gte: start, lte: end }, status: { in: ['absent', 'half_day'] } },
    select: { employeeId: true, status: true },
  });
  const unpaidLeave = await tx.leaveRequest.findMany({
    where: { organizationId: orgId, status: 'approved', kind: 'unpaid', fromDate: { lte: end }, toDate: { gte: start } },
    select: { employeeId: true, fromDate: true, toDate: true },
  });
  // Loans being repaid, oldest first, with what approved payrolls have already
  // taken. A draft's own instalments are not counted: they go with its payslips.
  const loans = await tx.employeeLoan.findMany({
    where: { organizationId: orgId, status: 'active' },
    include: { repayments: { where: { payslip: { run: { status: 'approved' } } }, select: { amountBdt: true } } },
    orderBy: { decidedAt: 'asc' },
  });
  return employees.map((e) => {
    const absent = absences.filter((a) => a.employeeId === e.id).reduce((s, a) => s + (a.status === 'half_day' ? 0.5 : 1), 0);
    const unpaid = unpaidLeave
      .filter((l) => l.employeeId === e.id)
      .reduce((s, l) => s + daysBetween(l.fromDate > start ? l.fromDate : start, l.toDate < end ? l.toDate : end), 0);
    const beforeJoining = e.joinedAt > start ? daysBetween(start, e.joinedAt) - 1 : 0;
    const unpaidDays = Math.min(days, absent + unpaid + beforeJoining);
    const grossBdt = e.basicBdt + e.allowancesBdt;
    const deductionBdt = Math.round((grossBdt * unpaidDays) / days);
    // Provident fund on the basic actually earned; tax as HR set it, never more than is left to pay.
    const pfBdt = Math.round((e.basicBdt * (days - unpaidDays) * e.pfPercent) / (days * 100));
    const taxBdt = Math.min(e.monthlyTaxBdt, grossBdt - deductionBdt - pfBdt);
    // Each loan's instalment, never more than is outstanding on it, and never
    // more in all than the pay left after everything else: net is never below nothing.
    let left = grossBdt - deductionBdt - pfBdt - taxBdt;
    const repayments: Array<{ loanId: string; amountBdt: number }> = [];
    for (const loan of loans.filter((l) => l.employeeId === e.id)) {
      const outstanding = loan.principalBdt - loan.repayments.reduce((t, r) => t + r.amountBdt, 0);
      const amount = Math.min(loan.instalmentBdt, outstanding, left);
      if (amount <= 0) continue;
      repayments.push({ loanId: loan.id, amountBdt: amount });
      left -= amount;
    }
    const loanBdt = repayments.reduce((t, r) => t + r.amountBdt, 0);
    return { employeeId: e.id, basicBdt: e.basicBdt, allowancesBdt: e.allowancesBdt, grossBdt, daysInMonth: days, unpaidDays, deductionBdt, pfBdt, taxBdt, loanBdt, netBdt: grossBdt - deductionBdt - pfBdt - taxBdt - loanBdt, repayments };
  });
}

async function writePayslips(tx: Prisma.TransactionClient, orgId: string, runId: string, period: string) {
  const slips = await payslipsFor(tx, orgId, period);
  // The old payslips take their loan instalments with them (a cascade).
  await tx.payslip.deleteMany({ where: { runId } });
  for (const { repayments, ...s } of slips) {
    await tx.payslip.create({ data: { runId, ...s, loanRepayments: { create: repayments } } });
  }
  return tx.payrollRun.update({
    where: { id: runId },
    data: {
      grossBdt: slips.reduce((s, p) => s + p.grossBdt, 0),
      deductionsBdt: slips.reduce((s, p) => s + p.deductionBdt, 0),
      pfBdt: slips.reduce((s, p) => s + p.pfBdt, 0),
      taxBdt: slips.reduce((s, p) => s + p.taxBdt, 0),
      loanBdt: slips.reduce((s, p) => s + p.loanBdt, 0),
      netBdt: slips.reduce((s, p) => s + p.netBdt, 0),
    },
  });
}

/**
 * Brings each paid employee's gratuity provision to what they have earned by
 * the end of the month, and posts the change in one entry: Dr 5010 Gratuity /
 * Cr 2400 Gratuity payable, or the reverse if it fell (a basic cut). Each
 * employee's row is held FOR SHARE, so a settlement (FOR UPDATE) either comes
 * first and this skips them, or waits and sees this accrual.
 */
async function accrueGratuity(tx: Prisma.TransactionClient, orgId: string, run: { id: string; period: string }, who: { id: string; name: string }) {
  const rules = await gratuityRules(tx, orgId);
  const asOf = new Date(monthBounds(run.period).end.getTime() + DAY);
  const slips = await tx.payslip.findMany({ where: { runId: run.id }, select: { employeeId: true } });
  let net = 0;
  for (const { employeeId } of slips) {
    await tx.$executeRaw`SELECT 1 FROM "Employee" WHERE "id" = ${employeeId} FOR SHARE`;
    const e = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, include: { gratuitySettlement: { select: { id: true } } } });
    if (e.gratuitySettlement) continue;
    const earned = gratuityEarned(e.basicBdt, e.joinedAt, asOf, rules);
    const provided = (await tx.gratuityAccrual.aggregate({ where: { employeeId }, _sum: { amountBdt: true } }))._sum.amountBdt ?? 0;
    const change = earned - provided;
    if (change === 0) continue;
    await tx.gratuityAccrual.create({ data: { organizationId: orgId, employeeId, runId: run.id, amountBdt: change, earnedToDateBdt: earned } });
    net += change;
  }
  if (net === 0) return;
  // A clinic set up before these accounts existed gets them here; a month in
  // which nobody earned any salary would otherwise find none.
  await ensureChart(orgId, tx);
  const account = await accountsByCode(tx, orgId, ['5010', '2400']);
  const [debit, credit] = net > 0 ? [account['5010']!, account['2400']!] : [account['2400']!, account['5010']!];
  await postEntry(
    tx,
    orgId,
    {
      entryDate: monthBounds(run.period).end,
      memo: `Gratuity provision for ${run.period}`,
      source: 'gratuity',
      sourceRef: run.id,
      lines: [
        { accountId: debit, debitBdt: Math.abs(net), creditBdt: 0 },
        { accountId: credit, debitBdt: 0, creditBdt: Math.abs(net) },
      ],
    },
    who,
  );
}

const serializeRun = (r: Prisma.PayrollRunGetPayload<object>) => ({
  id: r.id,
  period: r.period,
  status: r.status,
  grossBdt: r.grossBdt,
  deductionsBdt: r.deductionsBdt,
  pfBdt: r.pfBdt,
  taxBdt: r.taxBdt,
  loanBdt: r.loanBdt,
  netBdt: r.netBdt,
  preparedByName: r.preparedByName,
  approvedByName: r.approvedByName,
  approvedAt: r.approvedAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
});

export async function hrRoutes(app: FastifyInstance) {
  // ---- Employees ----------------------------------------------------------

  app.get('/hr/employees', { preHandler: [requirePermission('employee:read'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ includeInactive: z.enum(['1', 'true']).optional() }).parse(request.query);
    const rows = await prisma.employee.findMany({
      where: { organizationId: request.user.orgId, ...(await branchWhere(request)), ...(q.includeInactive ? {} : { active: true }) },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { name: 'asc' },
    });
    return { employees: rows.map(serializeEmployee) };
  });

  app.post('/hr/employees', { preHandler: [requirePermission('employee:administer'), requireActiveSubscription] }, async (request, reply) => {
    const body = employeeBody.parse(request.body);
    if (body.userId) await assertStaffAccount(request.user.orgId, body.userId);
    try {
      const e = await prisma.employee.create({
        data: {
          organizationId: request.user.orgId,
          branchId: await branchForCreate(request, body.branchId),
          userId: body.userId ?? null,
          name: body.name,
          designation: body.designation,
          department: body.department ?? null,
          phone: body.phone ?? null,
          joinedAt: toDate(body.joinedAt),
          basicBdt: body.basicBdt,
          allowancesBdt: body.allowancesBdt,
          pfPercent: body.pfPercent,
          monthlyTaxBdt: body.monthlyTaxBdt,
          ...Object.fromEntries(PAY_FIELDS.map((k) => [k, body[k] ?? null])),
          payMethod: body.payMethod,
          taxCategory: body.taxCategory,
          annualTaxRebateBdt: body.annualTaxRebateBdt,
        },
        include: { user: { select: { id: true, name: true, role: true } } },
      });
      return reply.status(201).send(serializeEmployee(e));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('That account is already linked to an employee');
      throw err;
    }
  });

  app.patch('/hr/employees/:id', { preHandler: [requirePermission('employee:administer'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    // .partial() drops the defaults, so a field the patch does not name stays as it is.
    const body = employeeBody.partial().extend({ active: z.boolean().optional() }).parse(request.body);
    const existing = await prisma.employee.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) }, select: { id: true } });
    if (!existing) throw notFound('Employee');
    if (body.userId) await assertStaffAccount(request.user.orgId, body.userId);
    try {
      const e = await prisma.employee.update({
        where: { id: existing.id },
        data: {
          ...(body.name !== undefined && { name: body.name }),
          ...(body.branchId && { branchId: await branchForCreate(request, body.branchId) }),
          ...(body.designation !== undefined && { designation: body.designation }),
          ...(body.department !== undefined && { department: body.department }),
          ...(body.phone !== undefined && { phone: body.phone }),
          ...(body.joinedAt !== undefined && { joinedAt: toDate(body.joinedAt) }),
          ...(body.basicBdt !== undefined && { basicBdt: body.basicBdt }),
          ...(body.allowancesBdt !== undefined && { allowancesBdt: body.allowancesBdt }),
          ...(body.pfPercent !== undefined && { pfPercent: body.pfPercent }),
          ...(body.monthlyTaxBdt !== undefined && { monthlyTaxBdt: body.monthlyTaxBdt }),
          ...(body.userId !== undefined && { userId: body.userId }),
          ...(body.active !== undefined && { active: body.active }),
          ...Object.fromEntries(PAY_FIELDS.filter((k) => body[k] !== undefined).map((k) => [k, body[k]])),
        },
        include: { user: { select: { id: true, name: true, role: true } } },
      });
      return serializeEmployee(e);
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('That account is already linked to an employee');
      throw err;
    }
  });

  /** Staff accounts not yet linked to an employee: what HR may link a new record to. */
  app.get('/hr/staff-accounts', { preHandler: [requirePermission('employee:administer'), requireActiveSubscription] }, async (request) => {
    const rows = await prisma.user.findMany({
      where: { organizationId: request.user.orgId, role: { not: 'patient' }, employee: null },
      select: { id: true, name: true, role: true },
      orderBy: { name: 'asc' },
      take: 500,
    });
    return { accounts: rows };
  });

  // ---- Attendance ---------------------------------------------------------

  /** The day's sheet: everyone employed on that date, with what was recorded. */
  app.get('/hr/attendance', { preHandler: [requirePermission('attendance:read'), requireActiveSubscription] }, async (request) => {
    const { date } = z.object({ date: day }).parse(request.query);
    const d = toDate(date);
    const [employees, records] = await Promise.all([
      prisma.employee.findMany({ where: { organizationId: request.user.orgId, ...(await branchWhere(request)), active: true, joinedAt: { lte: d } }, orderBy: { name: 'asc' } }),
      prisma.attendanceRecord.findMany({ where: { organizationId: request.user.orgId, date: d } }),
    ]);
    const byEmployee = new Map(records.map((r) => [r.employeeId, r]));
    return {
      date,
      rows: employees.map((e) => ({ employeeId: e.id, name: e.name, designation: e.designation, status: byEmployee.get(e.id)?.status ?? null, note: byEmployee.get(e.id)?.note ?? null })),
    };
  });

  /** Record a day for many employees at once. Not the future, and not a month whose payroll is approved. */
  app.put('/hr/attendance', { preHandler: [requirePermission('attendance:update'), requireActiveSubscription] }, async (request) => {
    const body = z
      .object({
        date: day,
        entries: z.array(z.object({ employeeId: z.string().min(1), status: z.enum(STATUSES), note: z.string().trim().max(200).optional().nullable() })).min(1).max(500),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const date = toDate(body.date);
    if (date > (await todayIn(orgId))) throw badRequest('Attendance cannot be recorded ahead of the day');
    const ids = [...new Set(body.entries.map((e) => e.employeeId))];
    if ((await prisma.employee.count({ where: { id: { in: ids }, organizationId: orgId, ...(await ownBranchesWhere(request)) } })) !== ids.length) throw badRequest("An entry names someone who is not this clinic's employee");
    await prisma.$transaction(async (tx) => {
      await lockMonths(tx, orgId, [monthOf(date)]);
      await assertMonthsOpen(tx, orgId, [monthOf(date)]);
      for (const e of body.entries) {
        await tx.attendanceRecord.upsert({
          where: { employeeId_date: { employeeId: e.employeeId, date } },
          create: { organizationId: orgId, employeeId: e.employeeId, date, status: e.status, note: e.note ?? null, recordedById: request.user.sub },
          update: { status: e.status, note: e.note ?? null, recordedById: request.user.sub },
        });
      }
    });
    return { saved: body.entries.length };
  });

  app.get('/hr/employees/:id/attendance', { preHandler: [requirePermission('attendance:read'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { month: period } = z.object({ month }).parse(request.query);
    const employee = await prisma.employee.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) }, select: { id: true, name: true } });
    if (!employee) throw notFound('Employee');
    const { start, end } = monthBounds(period);
    const records = await prisma.attendanceRecord.findMany({ where: { employeeId: employee.id, date: { gte: start, lte: end } }, orderBy: { date: 'asc' } });
    const count = (s: string) => records.filter((r) => r.status === s).length;
    return {
      employee,
      month: period,
      days: records.map((r) => ({ date: ymd(r.date), status: r.status, note: r.note })),
      summary: { present: count('present'), absent: count('absent'), halfDay: count('half_day'), leave: count('leave'), holiday: count('holiday') },
    };
  });

  // ---- Leave --------------------------------------------------------------

  app.get('/hr/leave-policy', { preHandler: [requireAnyPermission('leave:approve', 'employee:read'), requireActiveSubscription] }, async (request) => {
    const policy = await leavePolicy(prisma, request.user.orgId);
    return { policy: Object.entries(policy).map(([kind, daysPerYear]) => ({ kind, daysPerYear, default: DEFAULT_LEAVE[kind as keyof typeof DEFAULT_LEAVE] })) };
  });

  /** Set the yearly allowance of one or more kinds. Requests already approved stand. */
  app.put('/hr/leave-policy', { preHandler: [requirePermission('employee:administer'), requireActiveSubscription] }, async (request) => {
    const body = z
      .object({ policy: z.array(z.object({ kind: z.enum(['casual', 'sick', 'earned', 'maternity']), daysPerYear: z.number().int().min(0).max(366) })).min(1).max(4) })
      .parse(request.body);
    const orgId = request.user.orgId;
    await prisma.$transaction(
      body.policy.map((p) =>
        prisma.leavePolicy.upsert({ where: { organizationId_kind: { organizationId: orgId, kind: p.kind } }, create: { organizationId: orgId, ...p }, update: { daysPerYear: p.daysPerYear } }),
      ),
    );
    return { policy: Object.entries(await leavePolicy(prisma, orgId)).map(([kind, daysPerYear]) => ({ kind, daysPerYear })) };
  });

  app.get('/hr/employees/:id/leave-balance', { preHandler: [requireAnyPermission('leave:approve', 'employee:read'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { year } = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() }).parse(request.query);
    const employee = await prisma.employee.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) }, select: { id: true, name: true } });
    if (!employee) throw notFound('Employee');
    const y = year ?? new Date().getUTCFullYear();
    return { employee, year: y, balances: await balances(prisma, request.user.orgId, employee.id, y) };
  });

  app.get('/hr/leave', { preHandler: [requireAnyPermission('leave:approve', 'employee:read'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional() }).parse(request.query);
    const rows = await prisma.leaveRequest.findMany({
      where: { organizationId: request.user.orgId, employee: await branchWhere(request), ...(q.status && { status: q.status }) },
      include: leaveInclude,
      orderBy: [{ status: 'asc' }, { fromDate: 'desc' }],
      take: 300,
    });
    return { requests: rows.map(serializeLeave) };
  });

  /** HR files leave on an employee's behalf. */
  app.post('/hr/leave', { preHandler: [requirePermission('leave:submit'), requireActiveSubscription] }, async (request, reply) => {
    const body = leaveBody.extend({ employeeId: z.string().min(1) }).parse(request.body);
    const employee = await prisma.employee.findFirst({ where: { id: body.employeeId, organizationId: request.user.orgId, active: true, ...(await ownBranchesWhere(request)) }, select: { id: true } });
    if (!employee) throw notFound('Employee');
    return reply.status(201).send(serializeLeave(await requestLeave(request.user.orgId, employee.id, body, request.user.sub)));
  });

  app.post('/hr/leave/:id/approve', { preHandler: [requirePermission('leave:approve'), requireActiveSubscription] }, (request) => decideLeave(request, request.user.orgId, 'approved'));
  app.post('/hr/leave/:id/reject', { preHandler: [requirePermission('leave:approve'), requireActiveSubscription] }, (request) => decideLeave(request, request.user.orgId, 'rejected'));

  /** The caller's own employee record, from the session. Never an id in the request. */
  const myEmployee = async (request: FastifyRequest) => {
    const e = await prisma.employee.findFirst({ where: { userId: request.user.sub, organizationId: request.user.orgId }, select: { id: true, active: true } });
    if (!e) throw Object.assign(new Error('No employee record is linked to your account'), { statusCode: 404 });
    return e;
  };

  app.get('/me/leave', { preHandler: requireRole(...STAFF) }, async (request) => {
    const e = await prisma.employee.findFirst({ where: { userId: request.user.sub, organizationId: request.user.orgId }, select: { id: true } });
    if (!e) return { linked: false, requests: [] };
    const rows = await prisma.leaveRequest.findMany({ where: { employeeId: e.id }, include: leaveInclude, orderBy: { fromDate: 'desc' }, take: 100 });
    return { linked: true, requests: rows.map(serializeLeave) };
  });

  app.get('/me/leave-balance', { preHandler: requireRole(...STAFF) }, async (request) => {
    const e = await prisma.employee.findFirst({ where: { userId: request.user.sub, organizationId: request.user.orgId }, select: { id: true } });
    const year = new Date().getUTCFullYear();
    if (!e) return { linked: false, year, balances: [] };
    return { linked: true, year, balances: await balances(prisma, request.user.orgId, e.id, year) };
  });

  app.post('/me/leave', { preHandler: requireRole(...STAFF) }, async (request, reply) => {
    const body = leaveBody.parse(request.body);
    const e = await myEmployee(request);
    if (!e.active) throw forbidden('Your employee record is not active');
    return reply.status(201).send(serializeLeave(await requestLeave(request.user.orgId, e.id, body, request.user.sub)));
  });

  /** Withdraw one's own request while it is still pending. */
  app.post('/me/leave/:id/cancel', { preHandler: requireRole(...STAFF) }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const e = await myEmployee(request);
    const claimed = await prisma.leaveRequest.updateMany({ where: { id, employeeId: e.id, status: 'pending' }, data: { status: 'cancelled' } });
    if (claimed.count !== 1) {
      const mine = await prisma.leaveRequest.findFirst({ where: { id, employeeId: e.id }, select: { status: true } });
      if (!mine) throw notFound('Leave request');
      throw conflict(`This request is ${mine.status}`);
    }
    return serializeLeave(await prisma.leaveRequest.findUniqueOrThrow({ where: { id }, include: leaveInclude }));
  });

  // ---- Payroll ------------------------------------------------------------

  const PAYROLL_READ = [requireAnyPermission('payroll:run', 'payroll:approve'), requireActiveSubscription, requireWholeClinic];

  app.get('/hr/payroll/runs', { preHandler: PAYROLL_READ }, async (request) => {
    const rows = await prisma.payrollRun.findMany({ where: { organizationId: request.user.orgId }, orderBy: { period: 'desc' }, take: 36 });
    return { runs: rows.map(serializeRun) };
  });

  app.get('/hr/payroll/runs/:id', { preHandler: PAYROLL_READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const run = await prisma.payrollRun.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { payslips: { include: { employee: { select: { id: true, name: true, designation: true } } }, orderBy: { employee: { name: 'asc' } } } },
    });
    if (!run) throw notFound('Payroll run');
    return {
      ...serializeRun(run),
      payslips: run.payslips.map((p) => ({
        employee: p.employee,
        basicBdt: p.basicBdt,
        allowancesBdt: p.allowancesBdt,
        grossBdt: p.grossBdt,
        daysInMonth: p.daysInMonth,
        unpaidDays: p.unpaidDays,
        deductionBdt: p.deductionBdt,
        pfBdt: p.pfBdt,
        taxBdt: p.taxBdt,
        loanBdt: p.loanBdt,
        netBdt: p.netBdt,
      })),
    };
  });

  /** Prepare a month's payroll as a draft. One per month, and not for a month that has not begun. */
  app.post('/hr/payroll/runs', { preHandler: [requirePermission('payroll:run'), requireActiveSubscription, requireWholeClinic] }, async (request, reply) => {
    const { period } = z.object({ period: month }).parse(request.body);
    const orgId = request.user.orgId;
    if (period > monthOf(await todayIn(orgId))) throw badRequest('That month has not begun');
    const who = actor(request);
    try {
      const run = await prisma.$transaction(async (tx) => {
        await lockMonths(tx, orgId, [period]);
        const created = await tx.payrollRun.create({ data: { organizationId: orgId, period, preparedById: who.id, preparedByName: who.name } });
        return writePayslips(tx, orgId, created.id, period);
      });
      return reply.status(201).send(serializeRun(run));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(`Payroll for ${period} already exists`);
      throw err;
    }
  });

  /** Work a draft out again after attendance or salaries changed. */
  app.post('/hr/payroll/runs/:id/recalculate', { preHandler: [requirePermission('payroll:run'), requireActiveSubscription, requireWholeClinic] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const found = await prisma.payrollRun.findFirst({ where: { id, organizationId: orgId }, select: { period: true } });
    if (!found) throw notFound('Payroll run');
    const run = await prisma.$transaction(async (tx) => {
      await lockMonths(tx, orgId, [found.period]);
      const current = await tx.payrollRun.findUniqueOrThrow({ where: { id } });
      if (current.status !== 'draft') throw conflict(`Payroll for ${current.period} is ${current.status}`);
      return writePayslips(tx, orgId, id, current.period);
    });
    return serializeRun(run);
  });

  /**
   * Approve a draft: by someone other than whoever prepared it, once, and only
   * if the salary cost can be posted to the ledger on the month's last day.
   */
  app.post('/hr/payroll/runs/:id/approve', { preHandler: [requirePermission('payroll:approve'), requireActiveSubscription, requireWholeClinic] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const found = await prisma.payrollRun.findFirst({ where: { id, organizationId: orgId }, select: { period: true, preparedById: true } });
    if (!found) throw notFound('Payroll run');
    if (found.preparedById === request.user.sub) throw forbidden('You prepared this payroll; someone else must approve it');
    const who = actor(request);
    const run = await prisma.$transaction(async (tx) => {
      // The month's lock: no attendance or leave change lands between the
      // figures being read here and the month becoming final.
      await lockMonths(tx, orgId, [found.period]);
      const claimed = await tx.payrollRun.updateMany({
        where: { id, organizationId: orgId, status: 'draft' },
        data: { status: 'approved', approvedById: who.id, approvedByName: who.name, approvedAt: new Date() },
      });
      if (claimed.count !== 1) throw conflict(`Payroll for ${found.period} is already approved`);
      const approved = await tx.payrollRun.findUniqueOrThrow({ where: { id } });
      // The cost is what was earned; it is owed partly to staff, partly to the fund and the tax office.
      const cost = approved.grossBdt - approved.deductionsBdt;
      if (cost > 0) {
        await ensureChart(orgId, tx);
        const account = await accountsByCode(tx, orgId, ['5000', '2100', '2200', '2300', '1300']);
        await postEntry(
          tx,
          orgId,
          {
            entryDate: monthBounds(approved.period).end,
            memo: `Salaries for ${approved.period}`,
            source: 'payroll',
            sourceRef: approved.id,
            lines: [
              { accountId: account['5000']!, debitBdt: cost, creditBdt: 0 },
              ...(
                [
                  ['2100', approved.netBdt],
                  ['2200', approved.pfBdt],
                  ['2300', approved.taxBdt],
                  // Loan instalments: the money comes back to the loan, not to the employee.
                  ['1300', approved.loanBdt],
                ] as const
              )
                .filter(([, amount]) => amount > 0)
                .map(([code, amount]) => ({ accountId: account[code]!, debitBdt: 0, creditBdt: amount })),
            ],
          },
          who,
        );
      }
      // A loan whose approved instalments now reach its principal is repaid.
      const touched = await tx.loanRepayment.findMany({ where: { payslip: { runId: id } }, select: { loanId: true } });
      for (const loanId of new Set(touched.map((t) => t.loanId))) {
        const loan = await tx.employeeLoan.findUniqueOrThrow({ where: { id: loanId }, include: { repayments: { where: { payslip: { run: { status: 'approved' } } }, select: { amountBdt: true } } } });
        if (loan.repayments.reduce((t, r) => t + r.amountBdt, 0) >= loan.principalBdt) {
          await tx.employeeLoan.updateMany({ where: { id: loanId, status: 'active' }, data: { status: 'repaid', repaidAt: new Date() } });
        }
      }
      await accrueGratuity(tx, orgId, approved, who);
      return approved;
    });
    return serializeRun(run);
  });

  /**
   * The bank transfer file of an approved payroll: who is paid by bank, into
   * which account, how much. Employees paid by bank whose details are not
   * complete are listed as missing, and left out of the file.
   */
  app.get('/hr/payroll/runs/:id/bank-transfer', { preHandler: [requirePermission('payroll:approve'), requireActiveSubscription, requireWholeClinic] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { format } = z.object({ format: z.enum(['json', 'csv']).default('json') }).parse(request.query);
    const run = await prisma.payrollRun.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { payslips: { where: { netBdt: { gt: 0 } }, include: { employee: true }, orderBy: { employee: { name: 'asc' } } } },
    });
    if (!run) throw notFound('Payroll run');
    if (run.status !== 'approved') throw conflict('Salaries are paid from an approved payroll');
    const complete = (e: (typeof run.payslips)[number]['employee']) => Boolean(e.bankName && e.bankAccountName && e.bankAccountNumber && e.bankRoutingNumber);
    const byBank = run.payslips.filter((p) => p.employee.payMethod === 'bank');
    const bank = byBank.filter((p) => complete(p.employee)).map((p) => ({
      employeeId: p.employee.id,
      employee: p.employee.name,
      accountName: p.employee.bankAccountName!,
      bankName: p.employee.bankName!,
      branch: p.employee.bankBranch,
      routingNumber: p.employee.bankRoutingNumber!,
      accountNumber: p.employee.bankAccountNumber!,
      amountBdt: p.netBdt,
    }));
    await prisma.auditLog.create({
      data: { organizationId: request.user.orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Staff', actorRole: request.user.role, action: 'payroll.bank_file', target: run.id, detail: `${run.period} ${format} (${bank.length} accounts)` },
    });
    if (format === 'csv') {
      const cell = (v: string | number | null) => {
        const t = v === null ? '' : String(v);
        // Quote everything; a leading = + - @ would be a formula to a spreadsheet.
        return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
      };
      const rows = [
        ['Sl', 'Account name', 'Account number', 'Bank', 'Branch', 'Routing number', 'Amount (BDT)', 'Reference'],
        ...bank.map((b, i) => [i + 1, b.accountName, b.accountNumber, b.bankName, b.branch, b.routingNumber, b.amountBdt, `Salary ${run.period}`]),
      ];
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="salary-${run.period}-bank.csv"`)
        .send(rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n');
    }
    const other = (method: string) => run.payslips.filter((p) => p.employee.payMethod === method).map((p) => ({ employeeId: p.employee.id, employee: p.employee.name, walletNumber: p.employee.walletNumber, amountBdt: p.netBdt }));
    return {
      period: run.period,
      bank,
      bankTotalBdt: bank.reduce((s, b) => s + b.amountBdt, 0),
      missingBankDetails: byBank.filter((p) => !complete(p.employee)).map((p) => ({ employeeId: p.employee.id, employee: p.employee.name, amountBdt: p.netBdt })),
      bkash: other('bkash'),
      nagad: other('nagad'),
      cash: other('cash'),
    };
  });

  // ---- Income tax -----------------------------------------------------------

  const TAX_READ = [requireAnyPermission('payroll:run', 'payroll:approve', 'employee:administer'), requireActiveSubscription, requireWholeClinic];
  const taxRules = async (orgId: string): Promise<TaxRules & { custom: boolean }> => {
    const p = await prisma.taxPolicy.findUnique({ where: { organizationId: orgId } });
    if (!p) return { ...DEFAULT_TAX_RULES, custom: false };
    return {
      exemptDivisor: p.exemptDivisor,
      exemptCapBdt: p.exemptCapBdt,
      thresholds: { general: p.generalThresholdBdt, female_or_senior: p.femaleSeniorThresholdBdt, disabled: p.disabledThresholdBdt, freedom_fighter: p.freedomFighterThresholdBdt },
      bands: p.bands as TaxRules['bands'],
      minimumTaxBdt: p.minimumTaxBdt,
      custom: true,
    };
  };

  app.get('/hr/tax-policy', { preHandler: TAX_READ }, async (request) => ({ policy: await taxRules(request.user.orgId), defaults: DEFAULT_TAX_RULES }));

  /** Set the clinic's tax rules, as the latest Finance Act has them. */
  app.put('/hr/tax-policy', { preHandler: [requirePermission('employee:administer'), requireActiveSubscription] }, async (request) => {
    const band = z.object({ widthBdt: z.number().int().min(1).max(1_000_000_000).nullable(), ratePercent: z.number().min(0).max(100) });
    const body = z
      .object({
        exemptDivisor: z.number().int().min(0).max(100),
        exemptCapBdt: z.number().int().min(0).max(100_000_000),
        thresholds: z.object(Object.fromEntries(TAX_CATEGORIES.map((c) => [c, z.number().int().min(0).max(100_000_000)])) as Record<(typeof TAX_CATEGORIES)[number], z.ZodNumber>),
        bands: z.array(band).min(1).max(12),
        minimumTaxBdt: z.number().int().min(0).max(10_000_000),
      })
      // Only the top band runs on without end, and it must be there.
      .refine((x) => x.bands.every((b, i) => (b.widthBdt === null) === (i === x.bands.length - 1)), 'Every band has a width except the last, which has none')
      .parse(request.body);
    const orgId = request.user.orgId;
    const data = {
      exemptDivisor: body.exemptDivisor,
      exemptCapBdt: body.exemptCapBdt,
      generalThresholdBdt: body.thresholds.general,
      femaleSeniorThresholdBdt: body.thresholds.female_or_senior,
      disabledThresholdBdt: body.thresholds.disabled,
      freedomFighterThresholdBdt: body.thresholds.freedom_fighter,
      bands: body.bands,
      minimumTaxBdt: body.minimumTaxBdt,
      updatedById: request.user.sub,
    };
    await prisma.taxPolicy.upsert({ where: { organizationId: orgId }, create: { organizationId: orgId, ...data }, update: data });
    return { policy: await taxRules(orgId) };
  });

  /**
   * Each active employee's tax for the year: salary approved so far, every
   * other month of their employment projected at today's pay, the tax on it,
   * what has been withheld, and the monthly amount that would settle the rest
   * over the payrolls still to come. A past month with no payroll here counts
   * as income but cannot withhold any more.
   */
  const computeTax = async (orgId: string, startYear: number) => {
    const rules = await taxRules(orgId);
    const months = taxYearMonths(startYear);
    const thisMonth = monthOf(await todayIn(orgId));
    const approvedRuns = await prisma.payrollRun.findMany({ where: { organizationId: orgId, period: { in: months }, status: 'approved' }, select: { id: true, period: true } });
    const approvedPeriods = new Set(approvedRuns.map((r) => r.period));
    const employees = await prisma.employee.findMany({ where: { organizationId: orgId, active: true }, orderBy: { name: 'asc' } });
    const slips = await prisma.payslip.findMany({ where: { runId: { in: approvedRuns.map((r) => r.id) }, employeeId: { in: employees.map((e) => e.id) } } });
    return {
      taxYear: `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`,
      customRules: rules.custom,
      employees: employees.map((e) => {
        const mine = slips.filter((p) => p.employeeId === e.id);
        const earnedBdt = mine.reduce((s, p) => s + p.grossBdt - p.deductionBdt, 0);
        const withheldBdt = mine.reduce((s, p) => s + p.taxBdt, 0);
        const joined = monthOf(e.joinedAt);
        const unpaid = months.filter((m) => !approvedPeriods.has(m) && m >= joined);
        const remainingMonths = unpaid.filter((m) => m >= thisMonth).length;
        const projectedBdt = earnedBdt + (e.basicBdt + e.allowancesBdt) * unpaid.length;
        const working = annualTax(projectedBdt, e.taxCategory as (typeof TAX_CATEGORIES)[number], e.annualTaxRebateBdt, rules);
        const leftBdt = Math.max(0, working.taxBdt - withheldBdt);
        return {
          employee: { id: e.id, name: e.name, designation: e.designation, taxCategory: e.taxCategory },
          earnedBdt,
          remainingMonths,
          projectedBdt,
          working,
          withheldBdt,
          leftBdt,
          suggestedMonthlyBdt: remainingMonths > 0 ? Math.ceil(leftBdt / remainingMonths) : 0,
          currentMonthlyBdt: e.monthlyTaxBdt,
        };
      }),
    };
  };
  const taxYearQuery = z.object({ year: z.coerce.number().int().min(2000).max(2100) });

  app.get('/hr/tax/computation', { preHandler: TAX_READ }, async (request) => computeTax(request.user.orgId, taxYearQuery.parse(request.query).year));

  /** Set each named employee's monthly withholding to the computed amount. */
  app.post('/hr/tax/apply', { preHandler: [requirePermission('employee:administer'), requireActiveSubscription, requireWholeClinic] }, async (request) => {
    const body = taxYearQuery.extend({ employeeIds: z.array(z.string().min(1)).min(1).max(1000) }).parse(request.body);
    const orgId = request.user.orgId;
    const computed = await computeTax(orgId, body.year);
    const wanted = new Set(body.employeeIds);
    const rows = computed.employees.filter((r) => wanted.has(r.employee.id));
    if (rows.length !== wanted.size) throw badRequest('An employee named is not an active employee of this clinic');
    await prisma.$transaction(rows.map((r) => prisma.employee.updateMany({ where: { id: r.employee.id, organizationId: orgId }, data: { monthlyTaxBdt: r.suggestedMonthlyBdt } })));
    return { updated: rows.map((r) => ({ employeeId: r.employee.id, monthlyTaxBdt: r.suggestedMonthlyBdt })) };
  });

  /**
   * The salary and tax deducted certificate for a tax year: each approved
   * month's pay and the tax withheld from it, as the employee files with
   * their return. Built from approved payroll only.
   */
  const taxCertificate = async (orgId: string, employeeId: string, startYear: number) => {
    const months = taxYearMonths(startYear);
    const [org, employee, slips] = await Promise.all([
      prisma.organization.findUniqueOrThrow({ where: { id: orgId }, select: { name: true } }),
      prisma.employee.findFirstOrThrow({ where: { id: employeeId, organizationId: orgId }, select: { id: true, name: true, designation: true, department: true, joinedAt: true, taxCategory: true } }),
      prisma.payslip.findMany({ where: { employeeId, run: { organizationId: orgId, status: 'approved', period: { in: months } } }, include: { run: { select: { period: true } } } }),
    ]);
    const rows = slips
      .map((p) => ({ period: p.run.period, grossBdt: p.grossBdt, deductionBdt: p.deductionBdt, earnedBdt: p.grossBdt - p.deductionBdt, pfBdt: p.pfBdt, taxBdt: p.taxBdt, netBdt: p.netBdt }))
      .sort((a, b) => a.period.localeCompare(b.period));
    const sum = (k: 'earnedBdt' | 'pfBdt' | 'taxBdt' | 'netBdt') => rows.reduce((t, r) => t + r[k], 0);
    return {
      taxYear: `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`,
      employer: org.name,
      employee: { ...employee, joinedAt: ymd(employee.joinedAt) },
      months: rows,
      totals: { earnedBdt: sum('earnedBdt'), pfBdt: sum('pfBdt'), taxBdt: sum('taxBdt'), netBdt: sum('netBdt') },
      issuedAt: new Date().toISOString(),
    };
  };

  /**
   * The employer's statement of tax deducted from salaries for a tax year:
   * each approved month, each employee, what was earned and what was withheld.
   * It is the figures a withholding return is filled in from, not the return.
   */
  app.get('/hr/tax/withholding', { preHandler: [requirePermission('payroll:approve'), requireActiveSubscription, requireWholeClinic] }, async (request, reply) => {
    const { year, format } = taxYearQuery.extend({ format: z.enum(['json', 'csv']).default('json') }).parse(request.query);
    const orgId = request.user.orgId;
    const months = taxYearMonths(year);
    const slips = await prisma.payslip.findMany({
      where: { run: { organizationId: orgId, status: 'approved', period: { in: months } } },
      include: { run: { select: { period: true } }, employee: { select: { id: true, name: true, designation: true } } },
    });
    const rows = slips
      .map((p) => ({ period: p.run.period, employee: p.employee, earnedBdt: p.grossBdt - p.deductionBdt, taxBdt: p.taxBdt }))
      .sort((a, b) => a.period.localeCompare(b.period) || a.employee.name.localeCompare(b.employee.name));
    const byMonth = months
      .map((period) => {
        const mine = rows.filter((r) => r.period === period);
        return { period, employees: mine.length, earnedBdt: mine.reduce((t, r) => t + r.earnedBdt, 0), taxBdt: mine.reduce((t, r) => t + r.taxBdt, 0) };
      })
      .filter((m) => m.employees > 0);
    if (format === 'csv') {
      const cell = (v: string | number) => {
        const t = String(v);
        return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
      };
      const lines = [['Month', 'Employee', 'Designation', 'Salary earned (BDT)', 'Tax deducted (BDT)'], ...rows.map((r) => [r.period, r.employee.name, r.employee.designation, r.earnedBdt, r.taxBdt])];
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="tax-withheld-${year}-${String((year + 1) % 100).padStart(2, '0')}.csv"`)
        .send(lines.map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n');
    }
    return {
      taxYear: `${year}-${String((year + 1) % 100).padStart(2, '0')}`,
      months: byMonth,
      rows,
      totals: { earnedBdt: rows.reduce((t, r) => t + r.earnedBdt, 0), taxBdt: rows.reduce((t, r) => t + r.taxBdt, 0) },
    };
  });

  app.get('/hr/employees/:id/tax-certificate', { preHandler: TAX_READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { year } = taxYearQuery.parse(request.query);
    const e = await prisma.employee.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) }, select: { id: true } });
    if (!e) throw notFound('Employee');
    return taxCertificate(request.user.orgId, e.id, year);
  });

  /** The caller's own certificate, through the employee record linked to their account. */
  app.get('/me/tax-certificate', { preHandler: requireRole(...STAFF) }, async (request) => {
    const { year } = taxYearQuery.parse(request.query);
    const e = await prisma.employee.findFirst({ where: { userId: request.user.sub, organizationId: request.user.orgId }, select: { id: true } });
    if (!e) throw notFound('Employee record');
    return taxCertificate(request.user.orgId, e.id, year);
  });

  /** The caller's own payslips, from approved payroll only. */
  app.get('/me/payslips', { preHandler: requireRole(...STAFF) }, async (request) => {
    const e = await prisma.employee.findFirst({ where: { userId: request.user.sub, organizationId: request.user.orgId }, select: { id: true } });
    if (!e) return { linked: false, payslips: [] };
    const rows = await prisma.payslip.findMany({
      where: { employeeId: e.id, run: { status: 'approved' } },
      include: { run: { select: { period: true, approvedAt: true } } },
      orderBy: { run: { period: 'desc' } },
      take: 36,
    });
    return {
      linked: true,
      payslips: rows.map((p) => ({
        period: p.run.period,
        grossBdt: p.grossBdt,
        basicBdt: p.basicBdt,
        allowancesBdt: p.allowancesBdt,
        unpaidDays: p.unpaidDays,
        deductionBdt: p.deductionBdt,
        pfBdt: p.pfBdt,
        taxBdt: p.taxBdt,
        loanBdt: p.loanBdt,
        netBdt: p.netBdt,
      })),
    };
  });
}
