/**
 * Permission resolution, layered over requireRole rather than replacing it.
 *
 * Effective permissions for a caller are the union of:
 *   1. the preset attached to their UserRole (what they can do today), and
 *   2. every unexpired UserAccessRole grant.
 *
 * Because (1) is seeded as a superset of what requireRole already allows,
 * introducing this cannot revoke access that currently works. Routes migrate
 * from requireRole to requirePermission one at a time.
 *
 * Resolution hits the database, so it is memoised per request: a route with
 * several guards must not issue several identical queries.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';
import { requireAuth } from './auth-guard.js';

const CACHE = Symbol('effectivePermissions');

interface Scoped {
  permissions: Set<string>;
  /** Grants that are narrowed to a department or ward, by permission key. */
  scopes: Map<string, Array<{ departmentId: string | null; wardId: string | null }>>;
}

export async function effectivePermissions(request: FastifyRequest): Promise<Scoped> {
  const cached = (request as unknown as Record<symbol, Scoped>)[CACHE];
  if (cached) return cached;
  const resolved = await effectivePermissionsFor(request.user);
  (request as unknown as Record<symbol, Scoped>)[CACHE] = resolved;
  return resolved;
}

/**
 * The same resolution for any user, not only the caller -- for showing an
 * administrator what a member of staff can actually do. Uncached: it is
 * called once per lookup, not once per guard.
 */
export async function effectivePermissionsFor(user: { sub: string; role: string }): Promise<Scoped> {
  const request = { user } as unknown as FastifyRequest;
  const permissions = new Set<string>();
  const scopes = new Map<string, Array<{ departmentId: string | null; wardId: string | null }>>();

  // The preset for the caller's identity role. A missing preset is not an
  // error: it means the seed has not run, and the legacy requireRole guards
  // are still the thing protecting the route.
  const legacy = await prisma.accessRole.findFirst({
    where: { preset: true, slug: `legacy_${request.user.role}` },
    select: { permissions: { select: { permission: { select: { key: true } } } } },
  });
  // Keys held without any ward or department narrowing, from the preset or from
  // an unscoped grant. A key held unscoped anywhere applies everywhere, so its
  // scoped entries are discarded at the end. Before this set existed, a key
  // held unscoped by the preset *and* ward-scoped by a grant was treated as
  // ward-scoped -- permittedHere narrowed a user below what their own identity
  // already gave them.
  const unscoped = new Set<string>();
  for (const rp of legacy?.permissions ?? []) {
    permissions.add(rp.permission.key);
    unscoped.add(rp.permission.key);
  }

  const grants = await prisma.userAccessRole.findMany({
    where: {
      userId: request.user.sub,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      role: { active: true },
    },
    select: {
      departmentId: true,
      wardId: true,
      role: { select: { permissions: { select: { permission: { select: { key: true } } } } } },
    },
  });

  for (const g of grants) {
    for (const rp of g.role.permissions) {
      const key = rp.permission.key;
      permissions.add(key);
      if (g.departmentId || g.wardId) {
        const list = scopes.get(key) ?? [];
        list.push({ departmentId: g.departmentId, wardId: g.wardId });
        scopes.set(key, list);
      } else {
        unscoped.add(key);
      }
    }
  }
  for (const key of unscoped) scopes.delete(key);

  // Platform authority needs the platform *identity* as well as the permission.
  // The identity role is the one thing a tenant cannot give itself -- clinic
  // user management writes only name, email and active -- while a permission
  // arrives through grants, which role:administer controls. Without this, a
  // clinic administrator could grant themselves the System Owner preset, or a
  // facility role containing platform:administer, and reach every tenant: the
  // platform console, the database export, other clinics' patients. Dropping
  // platform:* here, at the point of use, also neutralises any such grant made
  // before the grant path was fixed.
  if (request.user.role !== 'backend_admin') {
    for (const key of [...permissions]) {
      if (key.startsWith('platform:')) {
        permissions.delete(key);
        scopes.delete(key);
      }
    }
  }

  return { permissions, scopes };
}

/**
 * Require every listed permission. Deny by default: an unknown permission key
 * is held by nobody, so a typo fails closed rather than opening a route.
 */
export function requirePermission(...needed: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await requireAuth(request, reply);
    if (reply.sent) return;

    const { permissions } = await effectivePermissions(request);
    const missing = needed.filter((k) => !permissions.has(k));
    if (missing.length) {
      return reply.status(403).send({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to do that.',
          // Naming the permission helps an administrator grant the right role;
          // it reveals nothing about the record being protected.
          required: missing,
        },
      });
    }
  };
}

/** Require at least one of the listed permissions. */
export function requireAnyPermission(...accepted: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await requireAuth(request, reply);
    if (reply.sent) return;

    const { permissions } = await effectivePermissions(request);
    if (!accepted.some((k) => permissions.has(k))) {
      return reply.status(403).send({
        error: { code: 'FORBIDDEN', message: 'You do not have permission to do that.', required: accepted },
      });
    }
  };
}

export async function hasPermission(request: FastifyRequest, key: string): Promise<boolean> {
  const { permissions } = await effectivePermissions(request);
  return permissions.has(key);
}

/**
 * True when the caller holds `key` without any department/ward narrowing, or
 * holds it for the ward or department given. Call this inside a handler once
 * the target record is known — a preHandler cannot see which ward is involved.
 */
export async function permittedHere(
  request: FastifyRequest,
  key: string,
  where: { departmentId?: string | null; wardId?: string | null },
): Promise<boolean> {
  const { permissions, scopes } = await effectivePermissions(request);
  if (!permissions.has(key)) return false;
  const narrowed = scopes.get(key);
  // Held unscoped somewhere, so it applies everywhere.
  if (!narrowed?.length) return true;
  return narrowed.some(
    (s) =>
      (s.wardId && where.wardId && s.wardId === where.wardId) ||
      (s.departmentId && where.departmentId && s.departmentId === where.departmentId),
  );
}
