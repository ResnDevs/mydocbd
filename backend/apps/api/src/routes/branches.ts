import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription, requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { assertBranchInOrg, branchScope } from '../lib/branch-scope.js';

/**
 * Branches of a clinic, and who works at which.
 *
 * Managing either is for staff who work at every branch. A branch-restricted
 * administrator renaming or closing another branch, or assigning staff to one,
 * would be reaching outside the part of the clinic they were confined to; and
 * one able to edit their own assignment could lift their own restriction
 * (docs/decisions/0010: nobody raises their own authority).
 */

const err = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

async function refuseRestricted(request: FastifyRequest) {
  if ((await branchScope(request)).restricted) {
    throw err(403, 'Only staff who work at every branch can manage branches');
  }
}

const shape = (b: { id: string; name: string; code: string | null; address: string | null; isDefault: boolean; active: boolean }) => ({
  id: b.id, name: b.name, code: b.code, address: b.address, isDefault: b.isDefault, active: b.active,
});

const STAFF = ['admin', 'org_owner', 'doctor', 'assistant', 'lab_tech', 'backend_admin'] as const;

export async function branchRoutes(app: FastifyInstance) {
  /**
   * The branches the caller may pick in the switcher: their own when they are
   * restricted, every branch of the clinic otherwise. Identity-scoped -- it
   * answers for the caller only -- so it needs no permission.
   */
  app.get('/branches/mine', { preHandler: requireRole(...STAFF) }, async (request) => {
    const scope = await branchScope(request);
    const rows = await prisma.branch.findMany({
      where: {
        organizationId: request.user.orgId,
        active: true,
        ...(scope.restricted && { id: { in: scope.ids } }),
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return { restricted: scope.restricted, branches: rows.map(shape) };
  });

  app.get('/branches', { preHandler: requirePermission('org:read') }, async (request) => {
    const scope = await branchScope(request);
    const rows = await prisma.branch.findMany({
      where: { organizationId: request.user.orgId, ...(scope.restricted && { id: { in: scope.ids } }) },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      include: {
        _count: {
          select: { members: true, chambers: true, wards: true, theatres: true, inventoryItems: true, equipment: true, employees: true },
        },
      },
    });
    return { branches: rows.map((b) => ({ ...shape(b), counts: b._count })) };
  });

  const body = z.object({
    name: z.string().trim().min(1).max(80),
    code: z.string().trim().max(20).nullish(),
    address: z.string().trim().max(300).nullish(),
  });

  app.post('/branches', { preHandler: [requirePermission('org:administer'), requireActiveSubscription] }, async (request, reply) => {
    await refuseRestricted(request);
    const b = body.parse(request.body);
    try {
      // A clinic's first branch is its default: rows written without a branch
      // go there, and a clinic with branches but no default would refuse them.
      const hasDefault = await prisma.branch.count({ where: { organizationId: request.user.orgId, isDefault: true } });
      const created = await prisma.branch.create({
        data: { organizationId: request.user.orgId, name: b.name, code: b.code || null, address: b.address || null, isDefault: hasDefault === 0 },
      });
      return reply.status(201).send(shape(created));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw err(409, `${b.name} already exists`);
      throw e;
    }
  });

  app.patch('/branches/:id', { preHandler: [requirePermission('org:administer'), requireActiveSubscription] }, async (request) => {
    await refuseRestricted(request);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const b = body.partial().extend({ active: z.boolean().optional(), isDefault: z.literal(true).optional() }).parse(request.body);
    const orgId = request.user.orgId;
    const updated = await prisma.$transaction(async (tx) => {
      const found = await tx.branch.findFirst({ where: { id, organizationId: orgId } });
      if (!found) throw err(404, 'Branch not found');
      // The default branch is where rows written without one go; it cannot be
      // closed, and stops being the default only when another one becomes it.
      if (b.active === false && found.isDefault) throw err(409, 'The default branch cannot be closed; make another branch the default first');
      if (b.isDefault && !(b.active ?? found.active)) throw err(409, 'A closed branch cannot be the default');
      if (b.isDefault && !found.isDefault) {
        await tx.branch.updateMany({ where: { organizationId: orgId, isDefault: true }, data: { isDefault: false } });
      }
      try {
        return await tx.branch.update({
          where: { id: found.id },
          data: {
            ...(b.name !== undefined && { name: b.name }),
            ...(b.code !== undefined && { code: b.code || null }),
            ...(b.address !== undefined && { address: b.address || null }),
            ...(b.active !== undefined && { active: b.active }),
            ...(b.isDefault && { isDefault: true }),
          },
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw err(409, `${b.name} already exists`);
        throw e;
      }
    });
    return shape(updated);
  });

  /** Who works where, for the whole clinic: one row per assignment. Staff with none work everywhere. */
  app.get('/branches/assignments', { preHandler: requirePermission('role:administer') }, async (request) => {
    const rows = await prisma.userBranch.findMany({
      where: { branch: { organizationId: request.user.orgId }, user: { organizationId: request.user.orgId } },
      select: { userId: true, branchId: true },
    });
    return { assignments: rows };
  });

  /** A member of staff's branches. None means every branch. */
  app.get('/users/:userId/branches', { preHandler: requirePermission('role:administer') }, async (request) => {
    const { userId } = z.object({ userId: z.string().min(1) }).parse(request.params);
    const user = await prisma.user.findFirst({ where: { id: userId, organizationId: request.user.orgId }, select: { id: true } });
    if (!user) throw err(404, 'User not found');
    const rows = await prisma.userBranch.findMany({ where: { userId: user.id }, select: { branchId: true } });
    return { userId: user.id, branchIds: rows.map((r) => r.branchId), everyBranch: rows.length === 0 };
  });

  /** Replace a member of staff's branches. An empty list means every branch. */
  app.put('/users/:userId/branches', { preHandler: [requirePermission('role:administer'), requireActiveSubscription] }, async (request) => {
    await refuseRestricted(request);
    const { userId } = z.object({ userId: z.string().min(1) }).parse(request.params);
    const { branchIds } = z.object({ branchIds: z.array(z.string().min(1)).max(50) }).parse(request.body);
    const orgId = request.user.orgId;
    const user = await prisma.user.findFirst({ where: { id: userId, organizationId: orgId }, select: { id: true, role: true } });
    if (!user) throw err(404, 'User not found');
    // A patient works nowhere; the owner of the clinic sees all of it.
    if (user.role === 'patient' || user.role === 'org_owner' || user.role === 'backend_admin') {
      throw err(400, 'Only clinic staff are assigned to branches');
    }
    const ids = [...new Set(branchIds)];
    for (const id of ids) await assertBranchInOrg(orgId, id);
    await prisma.$transaction(async (tx) => {
      await tx.userBranch.deleteMany({ where: { userId: user.id } });
      if (ids.length) await tx.userBranch.createMany({ data: ids.map((branchId) => ({ userId: user.id, branchId })) });
      await tx.auditLog.create({
        data: {
          organizationId: orgId,
          actorId: request.user.sub,
          actorName: request.user.name ?? 'Staff',
          actorRole: request.user.role,
          action: 'user.branches_set',
          target: user.id,
          detail: ids.length ? ids.join(',') : 'every branch',
        },
      });
    });
    return { userId: user.id, branchIds: ids, everyBranch: ids.length === 0 };
  });
}
