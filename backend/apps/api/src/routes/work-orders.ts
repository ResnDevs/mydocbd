import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

/**
 * Facility work orders: something in the building that needs fixing, on a
 * registered item or not -- a leaking tap, a door that will not lock, a dead
 * suction pump.
 *
 *   reported -> assigned -> in_progress -> done -> closed
 *                                          done -> in_progress (reopened)
 *   reported | assigned -> cancelled
 *
 * Reported by anyone who can see the equipment register (equipment:read): the
 * nurse who finds it is not the engineer who fixes it. Assigned, worked and
 * marked done by maintenance (equipment:administer); closed by someone other
 * than whoever marked it done, so a job is checked before it disappears.
 * Every step is a claim on the status it leaves.
 */

const READ = [requirePermission('equipment:read'), requireActiveSubscription];
const MAINTAIN = [requirePermission('equipment:administer'), requireActiveSubscription];
const PRIORITIES = ['low', 'normal', 'urgent'] as const;
const STATUSES = ['reported', 'assigned', 'in_progress', 'done', 'closed', 'cancelled'] as const;
const OPEN = ['reported', 'assigned', 'in_progress', 'done'];

const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });
type Row = Prisma.WorkOrderGetPayload<{ include: { equipment: { select: { id: true; name: true } } } }>;
const include = { equipment: { select: { id: true, name: true } } } as const;
const serialize = (w: Row) => ({
  id: w.id,
  number: w.seq,
  title: w.title,
  location: w.location,
  description: w.description,
  priority: w.priority,
  equipment: w.equipment,
  status: w.status,
  reportedByName: w.reportedByName,
  assignedToName: w.assignedToName,
  doneByName: w.doneByName,
  doneAt: w.doneAt?.toISOString() ?? null,
  doneNote: w.doneNote,
  closedByName: w.closedByName,
  closedAt: w.closedAt?.toISOString() ?? null,
  createdAt: w.createdAt.toISOString(),
});

/** Moves an order of this clinic out of one of `from`, or says why not. */
async function claim(orgId: string, id: string, from: string[], data: Prisma.WorkOrderUncheckedUpdateManyInput) {
  const moved = await prisma.workOrder.updateMany({ where: { id, organizationId: orgId, status: { in: from } }, data });
  if (moved.count === 1) return serialize(await prisma.workOrder.findUniqueOrThrow({ where: { id }, include }));
  const now = await prisma.workOrder.findFirst({ where: { id, organizationId: orgId }, select: { status: true } });
  if (!now) throw fail(404, 'Work order not found');
  throw fail(409, `This work order is ${now.status.replace('_', ' ')}`);
}

export async function workOrderRoutes(app: FastifyInstance) {
  app.get('/work-orders', { preHandler: READ }, async (request) => {
    const q = z.object({ status: z.enum([...STATUSES, 'open']).default('open') }).parse(request.query);
    const rows = await prisma.workOrder.findMany({
      where: { organizationId: request.user.orgId, status: q.status === 'open' ? { in: OPEN } : q.status },
      include,
      // Urgent first, then oldest: what has waited longest at each priority.
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      take: 300,
    });
    const rank = { urgent: 0, normal: 1, low: 2 } as Record<string, number>;
    return { workOrders: rows.sort((a, b) => rank[a.priority]! - rank[b.priority]! || a.createdAt.getTime() - b.createdAt.getTime()).map(serialize) };
  });

  app.post('/work-orders', { preHandler: READ }, async (request, reply) => {
    const body = z
      .object({
        title: z.string().trim().min(3).max(120),
        location: z.string().trim().min(2).max(120),
        description: z.string().trim().min(3).max(2000),
        priority: z.enum(PRIORITIES).default('normal'),
        equipmentId: z.string().min(1).optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    if (body.equipmentId) {
      const item = await prisma.equipment.findFirst({ where: { id: body.equipmentId, organizationId: orgId }, select: { id: true } });
      if (!item) throw fail(404, 'Equipment not found');
    }
    const who = actor(request);
    const created = await prisma.workOrder.create({
      data: { organizationId: orgId, title: body.title, location: body.location, description: body.description, priority: body.priority, equipmentId: body.equipmentId ?? null, reportedById: who.id, reportedByName: who.name },
      include,
    });
    return reply.status(201).send(serialize(created));
  });

  app.post('/work-orders/:id/assign', { preHandler: MAINTAIN }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { to } = z.object({ to: z.string().trim().min(2).max(120) }).parse(request.body);
    return claim(request.user.orgId, id, ['reported', 'assigned'], { status: 'assigned', assignedToName: to });
  });

  app.post('/work-orders/:id/start', { preHandler: MAINTAIN }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    return claim(request.user.orgId, id, ['reported', 'assigned'], { status: 'in_progress' });
  });

  app.post('/work-orders/:id/done', { preHandler: MAINTAIN }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { note } = z.object({ note: z.string().trim().min(3).max(1000) }).parse(request.body);
    const who = actor(request);
    return claim(request.user.orgId, id, ['assigned', 'in_progress'], { status: 'done', doneById: who.id, doneByName: who.name, doneAt: new Date(), doneNote: note });
  });

  /** Close a finished job -- never by whoever marked it done -- or send it back. */
  app.post('/work-orders/:id/close', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const w = await prisma.workOrder.findFirst({ where: { id, organizationId: orgId }, select: { doneById: true } });
    if (!w) throw fail(404, 'Work order not found');
    if (w.doneById === request.user.sub) throw fail(403, 'You marked this done; someone else must check and close it');
    const who = actor(request);
    return claim(orgId, id, ['done'], { status: 'closed', closedById: who.id, closedByName: who.name, closedAt: new Date() });
  });

  app.post('/work-orders/:id/reopen', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { note } = z.object({ note: z.string().trim().min(3).max(1000) }).parse(request.body);
    const w = await prisma.workOrder.findFirst({ where: { id, organizationId: request.user.orgId }, select: { description: true } });
    if (!w) throw fail(404, 'Work order not found');
    return claim(request.user.orgId, id, ['done'], { status: 'in_progress', doneById: null, doneByName: null, doneAt: null, doneNote: null, description: `${w.description}\n\nReopened: ${note}`.slice(0, 4000) });
  });

  /** Withdrawn before anyone started on it. Cancelling work already begun would hide it. */
  app.post('/work-orders/:id/cancel', { preHandler: MAINTAIN }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    return claim(request.user.orgId, id, ['reported', 'assigned'], { status: 'cancelled' });
  });
}
