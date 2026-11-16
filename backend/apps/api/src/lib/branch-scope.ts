import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';

/**
 * Branches: which sites of a clinic a caller works at, and which one they are
 * looking at.
 *
 * Restriction belongs to the person (`UserBranch`), not to a grant. Every member
 * of staff also holds their identity preset, whose keys are unscoped, and an
 * unscoped key overrides every narrowed grant of it (`effectivePermissionsFor`)
 * -- so a branch on a grant would have restricted nobody.
 *
 * A user with no `UserBranch` rows works at every branch. A user with rows works
 * only at those, **even when every one of them has been deactivated**: reading
 * "no active branch" as "no restriction" would let deactivating a branch widen
 * everyone who worked there to the whole clinic.
 *
 * Only Chamber, Ward, Theatre, InventoryItem, CashierShift, Equipment and
 * Employee carry a branch. Patients and their records are the clinic's and are
 * seen at every branch.
 */

interface Scope {
  /** True when the caller is confined to `ids`. */
  restricted: boolean;
  /** The caller's active branches; meaningful only when `restricted`. */
  ids: string[];
}

const CACHE = Symbol('branchScope');

function notFound(): Error {
  // 404, as for chambers: another clinic's branch ids, or a branch the caller
  // does not work at, are not the caller's business.
  return Object.assign(new Error('Branch not found'), { statusCode: 404 });
}

export async function branchScope(request: FastifyRequest): Promise<Scope> {
  const held = (request as unknown as Record<symbol, Scope>)[CACHE];
  if (held) return held;
  const rows = await prisma.userBranch.findMany({
    where: { userId: request.user.sub },
    select: { branchId: true, branch: { select: { organizationId: true, active: true } } },
  });
  const scope: Scope = {
    restricted: rows.length > 0,
    ids: rows
      .filter((r) => r.branch.organizationId === request.user.orgId && r.branch.active)
      .map((r) => r.branchId),
  };
  (request as unknown as Record<symbol, Scope>)[CACHE] = scope;
  return scope;
}

/** The branch the caller picked for this request, if any: the switcher's header, or `?branchId`. */
function pickedBranch(request: FastifyRequest): string | undefined {
  const header = request.headers['x-branch-id'];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  const fromQuery = (request.query as Record<string, unknown> | undefined)?.branchId;
  const picked = (typeof fromQuery === 'string' && fromQuery) || fromHeader;
  return picked?.trim() || undefined;
}

export async function assertBranchInOrg(orgId: string, branchId: string, db = prisma) {
  const found = await db.branch.findFirst({ where: { id: branchId, organizationId: orgId }, select: { id: true, active: true } });
  if (!found) throw notFound();
  return found;
}

/**
 * The where-fragment for a list of branched rows. `{}` for a caller who works
 * everywhere and picked nothing; the picked branch, refused with 404 when it is
 * another clinic's or one the caller does not work at; otherwise the caller's
 * own branches. Use it nested for rows reached through a branched parent:
 * `{ ward: await branchWhere(request) }`.
 */
export async function branchWhere(request: FastifyRequest): Promise<{ branchId?: string | { in: string[] } }> {
  const scope = await branchScope(request);
  const picked = pickedBranch(request);
  if (picked) {
    await assertBranchInOrg(request.user.orgId, picked);
    if (scope.restricted && !scope.ids.includes(picked)) throw notFound();
    return { branchId: picked };
  }
  return scope.restricted ? { branchId: { in: scope.ids } } : {};
}

/**
 * The branch a new row goes to: the one asked for (body, else the switcher), if
 * the caller may use it; else a restricted caller's only branch. `undefined`
 * leaves it to the database, which gives the clinic's default branch.
 */
export async function branchForCreate(
  request: FastifyRequest,
  requested?: string | null,
  db = prisma,
): Promise<string | undefined> {
  const scope = await branchScope(request);
  const asked = requested?.trim() || pickedBranch(request);
  if (asked) {
    const found = await assertBranchInOrg(request.user.orgId, asked, db);
    if (scope.restricted && !scope.ids.includes(asked)) throw notFound();
    if (!found.active) throw Object.assign(new Error('That branch is closed'), { statusCode: 409 });
    return asked;
  }
  if (!scope.restricted) return undefined;
  if (scope.ids.length === 1) return scope.ids[0];
  if (scope.ids.length === 0) {
    throw Object.assign(new Error('You are not assigned to an open branch'), { statusCode: 403 });
  }
  throw Object.assign(new Error('branchId is required: you work at more than one branch'), { statusCode: 400 });
}

/** Refuse, as not found, a record in a branch a restricted caller does not work at. */
export async function assertInBranchScope(request: FastifyRequest, branchId: string | null | undefined) {
  const scope = await branchScope(request);
  if (scope.restricted && !(branchId && scope.ids.includes(branchId))) throw notFound();
}

/**
 * The caller's own branches as a where-fragment, ignoring the switcher: for
 * reaching one record by id, where the switcher is a view, not a boundary.
 * A record outside it is then simply not found.
 */
export async function ownBranchesWhere(request: FastifyRequest): Promise<{ branchId?: { in: string[] } }> {
  const scope = await branchScope(request);
  return scope.restricted ? { branchId: { in: scope.ids } } : {};
}

/**
 * A preHandler, after the permission guard: refuse a branch-restricted caller.
 * For what covers the whole clinic at once -- a pay run, the tax year -- which
 * someone confined to one branch must not prepare or read for every branch.
 */
export async function requireWholeClinic(request: FastifyRequest, reply: FastifyReply) {
  if ((await branchScope(request)).restricted) {
    return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'This covers every branch; it is for staff who work at all of them.' } });
  }
}

/** A chamber a branch-restricted caller does not work at is not found, as another clinic's is not. */
export async function assertChamberInBranchScope(request: FastifyRequest, chamberId: string) {
  const scope = await branchScope(request);
  if (!scope.restricted) return;
  const ok = await prisma.chamber.count({ where: { id: chamberId, branchId: { in: scope.ids } } });
  if (!ok) throw Object.assign(new Error('Chamber not found'), { statusCode: 404 });
}
