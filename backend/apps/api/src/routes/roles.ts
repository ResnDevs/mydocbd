/**
 * Role administration: the catalogue, role definitions, and grants.
 *
 * Gated on `role:administer`, which the identity presets give to admin,
 * org_owner and backend_admin — so this is reachable the moment it deploys,
 * without anyone needing a grant to hand out grants.
 *
 * Three rules shape the write paths:
 *   - A preset is global and read-only. A facility clones it instead.
 *   - A role may only hold permissions that exist in the catalogue, so a typo
 *     cannot create a permission by accident.
 *   - Every grant and revocation is audited, with the reason when one is given,
 *     because "who could do this, and since when" is the question asked after
 *     an incident.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma, PERMISSIONS } from '@connected-care/db';
import { requireAuth } from '../plugins/auth-guard.js';
import { requirePermission, effectivePermissions, effectivePermissionsFor } from '../plugins/permissions.js';

const ADMIN = requirePermission('role:administer');

const roleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional(),
  permissions: z.array(z.string().trim()).default([]),
});

const grantSchema = z.object({
  roleId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1).optional(),
  wardId: z.string().trim().min(1).optional(),
  reason: z.string().trim().max(400).optional(),
  /** ISO timestamp. A time-boxed grant lapses without anyone revoking it. */
  expiresAt: z.coerce.date().optional(),
});

async function audit(
  request: { user: { orgId: string; sub: string; name: string; role: string } },
  action: string,
  target: string,
  detail: string,
) {
  await prisma.auditLog.create({
    data: {
      organizationId: request.user.orgId,
      actorId: request.user.sub,
      actorName: request.user.name,
      actorRole: request.user.role,
      action,
      target,
      detail,
    },
  });
}

/** Catalogue ids for the given keys, rejecting anything not in the catalogue. */
/**
 * What role:administer may and may not confer.
 *
 * It is authority to staff the facility: an administrator assigning a nurse,
 * a cashier or a pathologist their role is the point of it, and those roles
 * carry permissions the administrator need not hold. A rule of "only what you
 * hold" was tried first and would have blocked 49 of the 83 job presets for a
 * clinic administrator and 68 for an owner -- closing the hole by making the
 * role system unusable.
 *
 * What it must never be is a way to *escalate*, and two lines hold that:
 *
 *  1. Nothing under `platform:` is conferred by anyone without platform
 *     authority. Before this, a clinic administrator could grant the System
 *     Owner preset, or a role they had just created with platform:administer,
 *     and reach every tenant. (effectivePermissions also refuses platform:*
 *     to anyone without the platform identity, so even a grant made before
 *     this check cannot be used.)
 *  2. Nobody raises their *own* authority. Granting a role to yourself, or
 *     editing a role you already hold, may only confer what you already hold
 *     unscoped -- a ward-confined result:verify cannot be widened to the whole
 *     facility by granting it to oneself.
 *
 * Two administrators granting each other what neither holds is not stopped
 * here. Every grant is audited with its grantor; see docs/decisions/0010.
 */
async function assertDelegable(request: FastifyRequest, keys: string[], opts: { toSelf: boolean }) {
  const { permissions, scopes } = await effectivePermissions(request);
  const platformKeys = keys.filter((k) => k.startsWith('platform:'));
  if (platformKeys.length && !permissions.has('platform:administer')) {
    throw Object.assign(
      new Error(`Platform permissions cannot be conferred by a facility: ${platformKeys.join(', ')}`),
      { statusCode: 403, code: 'NOT_DELEGABLE' },
    );
  }
  if (opts.toSelf) {
    const notHeld = keys.filter((k) => !permissions.has(k) || (scopes.get(k)?.length ?? 0) > 0);
    if (notHeld.length) {
      throw Object.assign(
        new Error(`You cannot raise your own permissions: ${notHeld.join(', ')}`),
        { statusCode: 403, code: 'NOT_DELEGABLE' },
      );
    }
  }
}

/** Whether the caller currently holds this role through a grant. */
async function callerHoldsRole(request: FastifyRequest, roleId: string) {
  const grant = await prisma.userAccessRole.findFirst({
    where: { userId: request.user.sub, roleId, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    select: { id: true },
  });
  return Boolean(grant);
}

async function resolveKeys(keys: string[]): Promise<{ ids: string[]; unknown: string[] }> {
  const wanted = [...new Set(keys)];
  const rows = await prisma.permission.findMany({
    where: { key: { in: wanted }, NOT: { resource: '_meta' } },
    select: { id: true, key: true },
  });
  const found = new Set(rows.map((r) => r.key));
  return { ids: rows.map((r) => r.id), unknown: wanted.filter((k) => !found.has(k)) };
}

export async function roleRoutes(app: FastifyInstance) {
  /** The permission catalogue, for building a matrix in the UI. */
  app.get('/admin/permissions', { preHandler: ADMIN }, async () => {
    const rows = await prisma.permission.findMany({
      where: { NOT: { resource: '_meta' } },
      orderBy: [{ domain: 'asc' }, { key: 'asc' }],
    });
    return rows.map((p) => ({
      key: p.key,
      resource: p.resource,
      action: p.action,
      domain: p.domain,
      label: p.label,
      sensitive: p.sensitive,
    }));
  });

  /** Presets plus this facility's own roles. */
  app.get('/admin/roles', { preHandler: ADMIN }, async (request) => {
    const roles = await prisma.accessRole.findMany({
      where: { OR: [{ preset: true }, { organizationId: request.user.orgId }] },
      include: { _count: { select: { permissions: true, grants: true } } },
      orderBy: [{ preset: 'desc' }, { name: 'asc' }],
    });
    return roles.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      baseRole: r.baseRole,
      preset: r.preset,
      active: r.active,
      permissions: r._count.permissions,
      holders: r._count.grants,
      // A preset is global; editing it would change every facility.
      editable: !r.preset,
    }));
  });

  app.get('/admin/roles/:id', { preHandler: ADMIN }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const role = await prisma.accessRole.findFirst({
      where: { id, OR: [{ preset: true }, { organizationId: request.user.orgId }] },
      include: { permissions: { select: { permission: { select: { key: true, label: true, domain: true } } } } },
    });
    if (!role) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Role not found' } });
    return {
      id: role.id,
      slug: role.slug,
      name: role.name,
      description: role.description,
      baseRole: role.baseRole,
      preset: role.preset,
      active: role.active,
      editable: !role.preset,
      permissions: role.permissions.map((p) => p.permission),
    };
  });

  /** Create a facility role. Cloning a preset means posting its permission keys. */
  app.post('/admin/roles', { preHandler: ADMIN }, async (request, reply) => {
    const body = roleSchema.parse(request.body);
    const { ids, unknown } = await resolveKeys(body.permissions);
    if (unknown.length) {
      return reply.status(400).send({
        error: { code: 'UNKNOWN_PERMISSION', message: `Not in the catalogue: ${unknown.join(', ')}`, unknown },
      });
    }
    // A new role has no holders yet, so only the platform rule applies here;
    // granting it is where self-escalation is checked.
    await assertDelegable(request, body.permissions, { toSelf: false });

    try {
      const role = await prisma.accessRole.create({
        data: {
          organizationId: request.user.orgId,
          name: body.name,
          description: body.description,
          permissions: { create: ids.map((permissionId) => ({ permissionId })) },
        },
      });
      await audit(request, 'role.create', role.id, `${body.name} (${ids.length} permissions)`);
      return reply.status(201).send({ id: role.id, name: role.name, permissions: ids.length });
    } catch (e) {
      // The partial unique index on (organizationId, name).
      if ((e as { code?: string }).code === 'P2002') {
        return reply.status(409).send({ error: { code: 'DUPLICATE', message: 'A role with that name already exists.' } });
      }
      throw e;
    }
  });

  app.patch('/admin/roles/:id', { preHandler: ADMIN }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = roleSchema.partial().extend({ active: z.boolean().optional() }).parse(request.body);

    const role = await prisma.accessRole.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!role) {
      // Either it does not exist or it is a preset; say the same thing for both
      // rather than confirming a preset id to someone probing.
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No editable role with that id' } });
    }

    if (body.permissions) {
      const { ids, unknown } = await resolveKeys(body.permissions);
      if (unknown.length) {
        return reply.status(400).send({
          error: { code: 'UNKNOWN_PERMISSION', message: `Not in the catalogue: ${unknown.join(', ')}`, unknown },
        });
      }
      // Editing a role changes what every holder already has. If the caller is
      // one of them, adding a key is raising their own authority.
      await assertDelegable(request, body.permissions, { toSelf: await callerHoldsRole(request, id) });
      await prisma.$transaction([
        prisma.accessRolePermission.deleteMany({ where: { roleId: id } }),
        prisma.accessRolePermission.createMany({
          data: ids.map((permissionId) => ({ roleId: id, permissionId })),
          skipDuplicates: true,
        }),
      ]);
    }

    const updated = await prisma.accessRole.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.active !== undefined && { active: body.active }),
      },
    });
    await audit(request, 'role.update', id, JSON.stringify(body).slice(0, 300));
    return { id: updated.id, name: updated.name, active: updated.active };
  });

  app.delete('/admin/roles/:id', { preHandler: ADMIN }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const role = await prisma.accessRole.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { _count: { select: { grants: true } } },
    });
    if (!role) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No editable role with that id' } });
    if (role._count.grants > 0) {
      return reply.status(409).send({
        error: {
          code: 'IN_USE',
          message: `${role._count.grants} user(s) hold this role. Revoke it first, or deactivate the role instead.`,
        },
      });
    }
    await prisma.accessRole.delete({ where: { id } });
    await audit(request, 'role.delete', id, role.name);
    return { ok: true };
  });

  /* ── Grants ───────────────────────────────────────────────────────────────── */

  app.get('/admin/users/:userId/roles', { preHandler: ADMIN }, async (request, reply) => {
    const { userId } = request.params as { userId: string };
    const user = await prisma.user.findFirst({
      where: { id: userId, organizationId: request.user.orgId },
      select: { id: true, name: true, role: true },
    });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });

    const grants = await prisma.userAccessRole.findMany({
      where: { userId },
      include: {
        role: { select: { id: true, name: true, slug: true } },
        department: { select: { id: true, name: true } },
        ward: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = Date.now();
    return {
      user,
      grants: grants.map((g) => ({
        id: g.id,
        role: g.role,
        department: g.department,
        ward: g.ward,
        reason: g.reason,
        expiresAt: g.expiresAt?.toISOString() ?? null,
        expired: g.expiresAt ? g.expiresAt.getTime() <= now : false,
        createdAt: g.createdAt.toISOString(),
      })),
    };
  });

  app.post('/admin/users/:userId/roles', { preHandler: ADMIN }, async (request, reply) => {
    const { userId } = request.params as { userId: string };
    const body = grantSchema.parse(request.body);

    const user = await prisma.user.findFirst({ where: { id: userId, organizationId: request.user.orgId } });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });

    const role = await prisma.accessRole.findFirst({
      where: { id: body.roleId, OR: [{ preset: true }, { organizationId: request.user.orgId }] },
      include: { permissions: { select: { permission: { select: { key: true } } } } },
    });
    if (!role) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Role not found' } });
    // Presets are grantable by every facility, which is what made System Owner
    // -- platform:administer and the whole catalogue -- one request away from
    // any clinic administrator.
    await assertDelegable(request, role.permissions.map((p) => p.permission.key), {
      toSelf: userId === request.user.sub,
    });

    // An identity preset describes what a UserRole already implies; granting it
    // explicitly would be misleading, since it is applied automatically.
    if (role.slug?.startsWith('legacy_')) {
      return reply.status(400).send({
        error: { code: 'NOT_GRANTABLE', message: 'Identity presets apply automatically and cannot be granted.' },
      });
    }

    // Scope must belong to this facility, or a grant could reference someone
    // else's ward.
    if (body.departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: body.departmentId, organizationId: request.user.orgId },
      });
      if (!dept) return reply.status(400).send({ error: { code: 'BAD_SCOPE', message: 'Unknown department' } });
    }
    if (body.wardId) {
      const ward = await prisma.ward.findFirst({ where: { id: body.wardId, organizationId: request.user.orgId } });
      if (!ward) return reply.status(400).send({ error: { code: 'BAD_SCOPE', message: 'Unknown ward' } });
    }
    if (body.expiresAt && body.expiresAt.getTime() <= Date.now()) {
      return reply.status(400).send({ error: { code: 'VALIDATION', message: 'expiresAt must be in the future.' } });
    }

    const grant = await prisma.userAccessRole.create({
      data: {
        userId,
        roleId: role.id,
        departmentId: body.departmentId,
        wardId: body.wardId,
        grantedById: request.user.sub,
        reason: body.reason,
        expiresAt: body.expiresAt,
      },
    });

    await audit(
      request,
      'role.grant',
      grant.id,
      [
        `${role.name} to ${user.name}`,
        body.wardId && 'ward-scoped',
        body.departmentId && 'department-scoped',
        body.expiresAt && `until ${body.expiresAt.toISOString()}`,
        body.reason && `reason: ${body.reason}`,
      ]
        .filter(Boolean)
        .join(' · '),
    );

    return reply.status(201).send({ id: grant.id, role: role.name });
  });

  app.delete('/admin/users/:userId/roles/:grantId', { preHandler: ADMIN }, async (request, reply) => {
    const { userId, grantId } = request.params as { userId: string; grantId: string };
    const grant = await prisma.userAccessRole.findFirst({
      where: { id: grantId, userId, user: { organizationId: request.user.orgId } },
      include: { role: { select: { name: true } }, user: { select: { name: true } } },
    });
    if (!grant) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Grant not found' } });

    await prisma.userAccessRole.delete({ where: { id: grantId } });
    await audit(request, 'role.revoke', grantId, `${grant.role.name} from ${grant.user.name}`);
    return { ok: true };
  });

  /**
   * The caller's own effective permissions. Not gated on role:administer —
   * every portal needs this to decide what to render, and it reveals only what
   * the caller can already do.
   */
  /**
   * What a member of staff can actually do: identity preset plus unexpired
   * grants, with platform permissions already removed for anyone who is not
   * platform staff. Answers the question the grant list alone cannot -- a role
   * name says little about which permissions overlap or which are ward-scoped.
   */
  app.get('/admin/users/:userId/permissions', { preHandler: ADMIN }, async (request, reply) => {
    const { userId } = request.params as { userId: string };
    const user = await prisma.user.findFirst({
      where: { id: userId, organizationId: request.user.orgId },
      select: { id: true, name: true, role: true },
    });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    const { permissions, scopes } = await effectivePermissionsFor({ sub: user.id, role: user.role });
    return {
      user,
      permissions: [...permissions].sort(),
      scoped: Object.fromEntries([...scopes].map(([k, v]) => [k, v])),
    };
  });

  app.get('/me/permissions', { preHandler: requireAuth }, async (request) => {
    const { permissions, scopes } = await effectivePermissions(request);
    return {
      role: request.user.role,
      permissions: [...permissions].sort(),
      // Only the narrowed ones; everything else applies facility-wide.
      scoped: Object.fromEntries([...scopes].map(([k, v]) => [k, v])),
      catalogueSize: PERMISSIONS.length,
    };
  });
}
