import type { FastifyInstance } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription, requireRole } from '../plugins/auth-guard.js';
import { requireAnyPermission } from '../plugins/permissions.js';
import { branchWhere, ownBranchesWhere } from '../lib/branch-scope.js';
import { badRequest, conflict, day, DAY, notFound, STAFF, toDate, todayIn, ymd } from './hr.js';

/**
 * Shift rosters: who works which shift on which day, optionally on a ward.
 *
 *   morning 08:00-14:00 · evening 14:00-20:00 · night 20:00-08:00
 *
 * Refused: an employee no longer active, a day they are on approved leave, the
 * same shift twice, and a third shift in a row -- more than sixteen hours on
 * end, counting a night into the next morning. Each change takes the
 * employee's row lock, so two schedulers cannot each add the shift that makes
 * the other's the third.
 */

const SHIFTS = ['morning', 'evening', 'night'] as const;
const WRITE = [requireAnyPermission('ward:administer', 'employee:administer'), requireActiveSubscription];
const READ = [requireAnyPermission('employee:read', 'ward:read', 'ward:administer'), requireActiveSubscription];
/** A shift's place in an unbroken sequence: three a day. */
const slot = (date: Date, shift: string) => Math.round(date.getTime() / DAY) * 3 + SHIFTS.indexOf(shift as (typeof SHIFTS)[number]);

type Row = Prisma.ShiftRosterGetPayload<{ include: { employee: { select: { id: true; name: true; designation: true } }; ward: { select: { id: true; name: true } } } }>;
const include = { employee: { select: { id: true, name: true, designation: true } }, ward: { select: { id: true, name: true } } } as const;

async function withLeave(rows: Row[]) {
  if (rows.length === 0) return [];
  const dates = rows.map((r) => r.date.getTime());
  const leave = await prisma.leaveRequest.findMany({
    where: { employeeId: { in: [...new Set(rows.map((r) => r.employeeId))] }, status: 'approved', fromDate: { lte: new Date(Math.max(...dates)) }, toDate: { gte: new Date(Math.min(...dates)) } },
    select: { employeeId: true, fromDate: true, toDate: true },
  });
  return rows.map((r) => ({
    id: r.id,
    employee: r.employee,
    ward: r.ward,
    date: ymd(r.date),
    shift: r.shift,
    note: r.note,
    // Leave approved after the shift was set: shown, for whoever covers it.
    onLeave: leave.some((l) => l.employeeId === r.employeeId && l.fromDate <= r.date && l.toDate >= r.date),
  }));
}

export async function hrRosterRoutes(app: FastifyInstance) {
  app.get('/hr/roster', { preHandler: READ }, async (request) => {
    const q = z.object({ from: day, to: day, wardId: z.string().optional(), employeeId: z.string().optional() }).parse(request.query);
    const from = toDate(q.from);
    const to = toDate(q.to);
    if (to < from) throw badRequest('The range ends before it starts');
    if ((to.getTime() - from.getTime()) / DAY > 62) throw badRequest('At most two months at a time');
    const rows = await prisma.shiftRoster.findMany({
      where: { organizationId: request.user.orgId, employee: await branchWhere(request), date: { gte: from, lte: to }, ...(q.wardId && { wardId: q.wardId }), ...(q.employeeId && { employeeId: q.employeeId }) },
      include,
      orderBy: [{ date: 'asc' }, { shift: 'asc' }, { employee: { name: 'asc' } }],
      take: 2000,
    });
    return { shifts: await withLeave(rows) };
  });

  app.post('/hr/roster', { preHandler: WRITE }, async (request, reply) => {
    const body = z
      .object({ employeeId: z.string().min(1), date: day, shift: z.enum(SHIFTS), wardId: z.string().min(1).optional().nullable(), note: z.string().trim().max(200).optional().nullable() })
      .parse(request.body);
    const orgId = request.user.orgId;
    const date = toDate(body.date);
    if (body.wardId) {
      const ward = await prisma.ward.findFirst({ where: { id: body.wardId, organizationId: orgId }, select: { id: true } });
      if (!ward) throw notFound('Ward');
    }
    // Read before the transaction: it goes through the global client.
    const own = await ownBranchesWhere(request);
    const created = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Employee" WHERE "id" = ${body.employeeId} AND "organizationId" = ${orgId} FOR UPDATE`;
      const employee = await tx.employee.findFirst({ where: { id: body.employeeId, organizationId: orgId, ...own }, select: { id: true, name: true, active: true } });
      if (!employee) throw notFound('Employee');
      if (!employee.active) throw conflict(`${employee.name} is no longer active`);
      const onLeave = await tx.leaveRequest.findFirst({ where: { employeeId: employee.id, status: 'approved', fromDate: { lte: date }, toDate: { gte: date } }, select: { kind: true } });
      if (onLeave) throw conflict(`${employee.name} is on approved ${onLeave.kind} leave that day`);
      const near = await tx.shiftRoster.findMany({
        where: { employeeId: employee.id, date: { gte: new Date(date.getTime() - DAY), lte: new Date(date.getTime() + DAY) } },
        select: { date: true, shift: true },
      });
      const taken = new Set(near.map((r) => slot(r.date, r.shift)));
      const s = slot(date, body.shift);
      if (taken.has(s)) throw conflict(`${employee.name} already works that shift`);
      // The run of shifts this one would join, before and after it.
      let run = 1;
      for (let k = s - 1; taken.has(k); k--) run++;
      for (let k = s + 1; taken.has(k); k++) run++;
      if (run > 2) throw conflict(`That would be ${run} shifts in a row for ${employee.name}: more than sixteen hours on end`);
      return tx.shiftRoster.create({
        data: { organizationId: orgId, employeeId: employee.id, wardId: body.wardId ?? null, date, shift: body.shift, note: body.note ?? null, createdById: request.user.sub },
        include,
      });
    });
    return reply.status(201).send((await withLeave([created]))[0]);
  });

  app.delete('/hr/roster/:id', { preHandler: WRITE }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const gone = await prisma.shiftRoster.deleteMany({ where: { id, organizationId: request.user.orgId } });
    if (gone.count !== 1) throw notFound('Shift');
    return { ok: true };
  });

  /** The caller's own shifts for the next four weeks. */
  app.get('/me/roster', { preHandler: requireRole(...STAFF) }, async (request) => {
    const e = await prisma.employee.findFirst({ where: { userId: request.user.sub, organizationId: request.user.orgId }, select: { id: true } });
    if (!e) return { linked: false, shifts: [] };
    const today = await todayIn(request.user.orgId);
    const rows = await prisma.shiftRoster.findMany({ where: { employeeId: e.id, date: { gte: today, lte: new Date(today.getTime() + 28 * DAY) } }, include, orderBy: [{ date: 'asc' }, { shift: 'asc' }] });
    return { linked: true, shifts: await withLeave(rows) };
  });
}
