import type { FastifyInstance } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription, requireRole } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';
import { accountsByCode, ensureChart, postEntry } from '../lib/ledger.js';
import { DEFAULT_GRATUITY, gratuityEarned, gratuityOwedOnLeaving, gratuityRules } from '../lib/gratuity.js';
import { branchWhere, ownBranchesWhere } from '../lib/branch-scope.js';
import { actor, badRequest, conflict, day, DAY, forbidden, notFound, STAFF, toDate, todayIn, ymd } from './hr.js';

/**
 * Staff loans and advances, and gratuity.
 *
 * A loan is recorded by HR and approved by someone else who may approve
 * payroll -- never whoever recorded it, never the borrower. Approval pays it
 * out (Dr 1300 Staff loans and advances / Cr cash, bank or mobile money), and
 * each approved payroll after takes an instalment back (routes/hr.ts). An
 * advance is a loan of one instalment.
 *
 * Gratuity is accrued at each approved payroll (routes/hr.ts) and paid once,
 * on leaving, here: the provision released, what is owed paid out, and any
 * difference taken to expense. lib/gratuity.ts has the arithmetic and the
 * reading of the Labour Act it rests on.
 */

const PAY_ACCOUNT: Record<string, string> = { cash: '1000', bank: '1010', bkash: '1020', nagad: '1020' };
const METHODS = ['cash', 'bank', 'bkash', 'nagad'] as const;

type LoanRow = Prisma.EmployeeLoanGetPayload<{ include: { employee: { select: { id: true; name: true; designation: true } }; repayments: { select: { amountBdt: true; payslip: { select: { run: { select: { status: true; period: true } } } } } } } }>;
const loanInclude = {
  employee: { select: { id: true, name: true, designation: true } },
  repayments: { select: { amountBdt: true, payslip: { select: { run: { select: { status: true, period: true } } } } } },
} as const;
const serializeLoan = (l: LoanRow) => {
  const repaid = l.repayments.filter((r) => r.payslip.run.status === 'approved').reduce((t, r) => t + r.amountBdt, 0);
  return {
    id: l.id,
    employee: l.employee,
    kind: l.kind,
    principalBdt: l.principalBdt,
    instalmentBdt: l.instalmentBdt,
    repaidBdt: repaid,
    outstandingBdt: l.principalBdt - repaid,
    reason: l.reason,
    status: l.status,
    payoutMethod: l.payoutMethod,
    requestedByName: l.requestedByName,
    decidedByName: l.decidedByName,
    decidedAt: l.decidedAt?.toISOString() ?? null,
    decisionNote: l.decisionNote,
    repaidAt: l.repaidAt?.toISOString() ?? null,
    instalments: l.repayments
      .filter((r) => r.payslip.run.status === 'approved')
      .map((r) => ({ period: r.payslip.run.period, amountBdt: r.amountBdt }))
      .sort((a, b) => a.period.localeCompare(b.period)),
    createdAt: l.createdAt.toISOString(),
  };
};

export async function hrLoanRoutes(app: FastifyInstance) {
  // ---- Loans and advances ---------------------------------------------------

  app.get('/hr/loans', { preHandler: [requireAnyPermission('employee:read', 'payroll:approve'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ employeeId: z.string().optional(), status: z.enum(['requested', 'active', 'repaid', 'rejected']).optional() }).parse(request.query);
    const rows = await prisma.employeeLoan.findMany({
      where: { organizationId: request.user.orgId, employee: await branchWhere(request), ...(q.employeeId && { employeeId: q.employeeId }), ...(q.status && { status: q.status }) },
      include: loanInclude,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { loans: rows.map(serializeLoan) };
  });

  app.post('/hr/loans', { preHandler: [requirePermission('employee:administer'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({
        employeeId: z.string().min(1),
        kind: z.enum(['loan', 'advance']).default('loan'),
        principalBdt: z.number().int().min(1).max(10_000_000),
        instalmentBdt: z.number().int().min(1).max(10_000_000).optional(),
        reason: z.string().trim().min(3).max(300),
        payoutMethod: z.enum(METHODS).default('cash'),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const employee = await prisma.employee.findFirst({ where: { id: body.employeeId, organizationId: orgId, ...(await ownBranchesWhere(request)) }, select: { id: true, active: true } });
    if (!employee) throw notFound('Employee');
    if (!employee.active) throw conflict('This employee is no longer active');
    // An advance comes back whole from the next pay; a loan in instalments no larger than itself.
    const instalment = body.kind === 'advance' ? body.principalBdt : body.instalmentBdt;
    if (!instalment) throw badRequest('Say how much is repaid each month');
    if (instalment > body.principalBdt) throw badRequest('The instalment is larger than the loan');
    const who = actor(request);
    const loan = await prisma.employeeLoan.create({
      data: { organizationId: orgId, employeeId: employee.id, kind: body.kind, principalBdt: body.principalBdt, instalmentBdt: instalment, reason: body.reason, payoutMethod: body.payoutMethod, requestedById: who.id, requestedByName: who.name },
      include: loanInclude,
    });
    return reply.status(201).send(serializeLoan(loan));
  });

  /** Approve and pay out: by someone else, once, posted to the ledger in the same transaction. */
  app.post('/hr/loans/:id/approve', { preHandler: [requirePermission('payroll:approve'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const found = await prisma.employeeLoan.findFirst({ where: { id, organizationId: orgId, employee: await ownBranchesWhere(request) }, include: { employee: { select: { userId: true, name: true } } } });
    if (!found) throw notFound('Loan');
    if (found.requestedById === request.user.sub) throw forbidden('You recorded this loan; someone else must approve it');
    if (found.employee.userId === request.user.sub) throw forbidden('You cannot approve a loan to yourself');
    const who = actor(request);
    const entryDate = await todayIn(orgId);
    const loan = await prisma.$transaction(async (tx) => {
      const claimed = await tx.employeeLoan.updateMany({ where: { id, organizationId: orgId, status: 'requested' }, data: { status: 'active', decidedById: who.id, decidedByName: who.name, decidedAt: new Date() } });
      if (claimed.count !== 1) throw conflict(`This loan is ${(await tx.employeeLoan.findUnique({ where: { id }, select: { status: true } }))?.status ?? 'gone'}`);
      await ensureChart(orgId, tx);
      const cash = PAY_ACCOUNT[found.payoutMethod] ?? '1000';
      const account = await accountsByCode(tx, orgId, ['1300', cash]);
      // Refused whole if the books are closed for today: the loan is not paid out unrecorded.
      await postEntry(
        tx,
        orgId,
        {
          entryDate,
          memo: `${found.kind === 'advance' ? 'Salary advance' : 'Staff loan'} to ${found.employee.name}: ${found.reason}`.slice(0, 300),
          source: 'staffLoan',
          sourceRef: id,
          lines: [
            { accountId: account['1300']!, debitBdt: found.principalBdt, creditBdt: 0 },
            { accountId: account[cash]!, debitBdt: 0, creditBdt: found.principalBdt },
          ],
        },
        who,
      );
      return tx.employeeLoan.findUniqueOrThrow({ where: { id }, include: loanInclude });
    });
    return serializeLoan(loan);
  });

  app.post('/hr/loans/:id/reject', { preHandler: [requirePermission('payroll:approve'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { note } = z.object({ note: z.string().trim().min(3).max(300) }).parse(request.body);
    const orgId = request.user.orgId;
    const found = await prisma.employeeLoan.findFirst({ where: { id, organizationId: orgId, employee: await ownBranchesWhere(request) }, select: { requestedById: true } });
    if (!found) throw notFound('Loan');
    if (found.requestedById === request.user.sub) throw forbidden('You recorded this loan; someone else must decide it');
    const who = actor(request);
    const moved = await prisma.employeeLoan.updateMany({ where: { id, organizationId: orgId, status: 'requested' }, data: { status: 'rejected', decidedById: who.id, decidedByName: who.name, decidedAt: new Date(), decisionNote: note } });
    if (moved.count !== 1) throw conflict('This loan was already decided');
    return serializeLoan(await prisma.employeeLoan.findUniqueOrThrow({ where: { id }, include: loanInclude }));
  });

  /** The caller's own loans, through the employee record linked to their account. */
  app.get('/me/loans', { preHandler: requireRole(...STAFF) }, async (request) => {
    const e = await prisma.employee.findFirst({ where: { userId: request.user.sub, organizationId: request.user.orgId }, select: { id: true } });
    if (!e) return { linked: false, loans: [] };
    const rows = await prisma.employeeLoan.findMany({ where: { employeeId: e.id }, include: loanInclude, orderBy: { createdAt: 'desc' }, take: 50 });
    return { linked: true, loans: rows.map(serializeLoan) };
  });

  /** An employee requests a loan or salary advance for themselves; someone else approves and pays it out. */
  app.post('/me/loans', { preHandler: [requireRole(...STAFF), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({
        kind: z.enum(['loan', 'advance']).default('loan'),
        principalBdt: z.number().int().min(1).max(10_000_000),
        instalmentBdt: z.number().int().min(1).max(10_000_000).optional(),
        reason: z.string().trim().min(3).max(300),
        payoutMethod: z.enum(METHODS).default('cash'),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const employee = await prisma.employee.findFirst({ where: { userId: request.user.sub, organizationId: orgId }, select: { id: true, active: true } });
    if (!employee) throw notFound('Employee record');
    if (!employee.active) throw conflict('Your employee record is no longer active');
    const instalment = body.kind === 'advance' ? body.principalBdt : body.instalmentBdt;
    if (!instalment) throw badRequest('Say how much is repaid each month');
    if (instalment > body.principalBdt) throw badRequest('The instalment is larger than the loan');
    const who = actor(request);
    const loan = await prisma.employeeLoan.create({
      data: { organizationId: orgId, employeeId: employee.id, kind: body.kind, principalBdt: body.principalBdt, instalmentBdt: instalment, reason: body.reason, payoutMethod: body.payoutMethod, requestedById: who.id, requestedByName: who.name },
      include: loanInclude,
    });
    return reply.status(201).send(serializeLoan(loan));
  });

  // ---- Gratuity ---------------------------------------------------------------

  app.get('/hr/gratuity-policy', { preHandler: [requireAnyPermission('employee:read', 'payroll:approve'), requireActiveSubscription] }, async (request) => ({
    policy: await gratuityRules(prisma, request.user.orgId),
    defaults: DEFAULT_GRATUITY,
  }));

  app.put('/hr/gratuity-policy', { preHandler: [requirePermission('employee:administer'), requireActiveSubscription] }, async (request) => {
    const body = z
      .object({ daysPerYear: z.number().int().min(0).max(365), longServiceYears: z.number().int().min(1).max(60), longServiceDaysPerYear: z.number().int().min(0).max(365), minYears: z.number().int().min(0).max(60) })
      .parse(request.body);
    const orgId = request.user.orgId;
    await prisma.gratuityPolicy.upsert({ where: { organizationId: orgId }, create: { organizationId: orgId, ...body, updatedById: request.user.sub }, update: { ...body, updatedById: request.user.sub } });
    return { policy: await gratuityRules(prisma, orgId) };
  });

  /** Each employee's provision, what they have earned, and what they would be paid if they left today. */
  app.get('/hr/gratuity', { preHandler: [requireAnyPermission('employee:read', 'payroll:approve'), requireActiveSubscription] }, async (request) => {
    const orgId = request.user.orgId;
    const rules = await gratuityRules(prisma, orgId);
    const today = await todayIn(orgId);
    const employees = await prisma.employee.findMany({
      where: { organizationId: orgId, ...(await branchWhere(request)) },
      include: { gratuitySettlement: true },
      orderBy: { name: 'asc' },
      take: 1000,
    });
    const sums = await prisma.gratuityAccrual.groupBy({ by: ['employeeId'], where: { organizationId: orgId }, _sum: { amountBdt: true } });
    const provided = new Map(sums.map((s) => [s.employeeId, s._sum.amountBdt ?? 0]));
    return {
      policy: rules,
      employees: employees.map((e) => {
        const settled = e.gratuitySettlement;
        const ifLeft = gratuityOwedOnLeaving(e.basicBdt, e.joinedAt, today, rules);
        return {
          id: e.id,
          name: e.name,
          designation: e.designation,
          joinedAt: ymd(e.joinedAt),
          active: e.active,
          basicBdt: e.basicBdt,
          provisionBdt: settled ? 0 : (provided.get(e.id) ?? 0),
          earnedTodayBdt: settled ? 0 : gratuityEarned(e.basicBdt, e.joinedAt, new Date(today.getTime() + DAY), rules),
          completedYears: ifLeft.completedYears,
          owedIfLeftTodayBdt: settled ? 0 : ifLeft.owedBdt,
          settlement: settled ? { leftOn: ymd(settled.leftOn), owedBdt: settled.owedBdt, providedBdt: settled.providedBdt, settledByName: settled.settledByName, payoutMethod: settled.payoutMethod } : null,
        };
      }),
    };
  });

  /**
   * Gratuity on leaving. Once per employee, by someone who may approve payroll
   * and is not the one leaving. The employee is made inactive. Ledger: the
   * provision is released (Dr 2400), what is owed is paid (Cr cash), and the
   * difference -- more owed than provided, or less -- goes to Gratuity (5010).
   * Under the employee's row lock, which payroll approval also takes, so no
   * accrual lands after the settlement.
   */
  app.post('/hr/employees/:id/gratuity/settle', { preHandler: [requirePermission('payroll:approve'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ leftOn: day, payoutMethod: z.enum(METHODS).default('bank') }).parse(request.body);
    const orgId = request.user.orgId;
    const found = await prisma.employee.findFirst({ where: { id, organizationId: orgId, ...(await ownBranchesWhere(request)) }, select: { id: true, userId: true } });
    if (!found) throw notFound('Employee');
    if (found.userId === request.user.sub) throw forbidden('You cannot settle your own gratuity');
    const leftOn = toDate(body.leftOn);
    // Read before the transaction: the pool holds one connection, and a
    // global query inside it waits on the transaction's own until it times out.
    const today = await todayIn(orgId);
    if (leftOn > today) throw badRequest('That date has not come yet');
    const who = actor(request);
    const rules = await gratuityRules(prisma, orgId);
    const settlement = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Employee" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
      const e = await tx.employee.findUniqueOrThrow({ where: { id }, include: { gratuitySettlement: { select: { id: true } } } });
      if (e.gratuitySettlement) throw conflict('Gratuity was already settled for this employee');
      if (leftOn < e.joinedAt) throw badRequest('That is before they joined');
      const { completedYears, owedBdt } = gratuityOwedOnLeaving(e.basicBdt, e.joinedAt, leftOn, rules);
      const providedBdt = (await tx.gratuityAccrual.aggregate({ where: { employeeId: id }, _sum: { amountBdt: true } }))._sum.amountBdt ?? 0;
      const created = await tx.gratuitySettlement.create({
        data: { organizationId: orgId, employeeId: id, leftOn, completedYears, owedBdt, providedBdt: Math.max(0, providedBdt), payoutMethod: body.payoutMethod, settledById: who.id, settledByName: who.name },
      });
      await tx.employee.update({ where: { id }, data: { active: false } });
      const provided = Math.max(0, providedBdt);
      if (owedBdt > 0 || provided > 0) {
        await ensureChart(orgId, tx);
        const cash = PAY_ACCOUNT[body.payoutMethod] ?? '1000';
        const account = await accountsByCode(tx, orgId, ['2400', '5010', cash]);
        const diff = owedBdt - provided;
        const lines = [
          ...(provided > 0 ? [{ accountId: account['2400']!, debitBdt: provided, creditBdt: 0 }] : []),
          ...(owedBdt > 0 ? [{ accountId: account[cash]!, debitBdt: 0, creditBdt: owedBdt }] : []),
          ...(diff > 0 ? [{ accountId: account['5010']!, debitBdt: diff, creditBdt: 0 }] : diff < 0 ? [{ accountId: account['5010']!, debitBdt: 0, creditBdt: -diff }] : []),
        ];
        await postEntry(tx, orgId, { entryDate: today, memo: `Gratuity settled for ${e.name}, left ${body.leftOn}`, source: 'gratuitySettlement', sourceRef: created.id, lines }, who);
      }
      return created;
    });
    return reply.status(201).send({ id: settlement.id, leftOn: ymd(settlement.leftOn), completedYears: settlement.completedYears, owedBdt: settlement.owedBdt, providedBdt: settlement.providedBdt });
  });
}
