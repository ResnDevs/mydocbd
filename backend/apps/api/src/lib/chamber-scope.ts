import { prisma } from '@connected-care/db';

/**
 * Resolve a chamber inside the caller's organisation, or refuse.
 *
 * The queue routes take `chamberId` from a query string or a request body and
 * passed it straight to the queue service, which has no organisation parameter
 * at all. Any authenticated caller -- a patient included, since the read routes
 * carry only requireAuth -- could name another clinic's chamber and receive its
 * waiting list, patient records attached, or advance, skip and pause that
 * clinic's queue.
 *
 * 404 rather than 403 on purpose: a clinic's chamber ids are not the caller's
 * business, so the answer must not distinguish "exists elsewhere" from "does
 * not exist".
 */
export async function assertChamberInOrg(orgId: string, chamberId: string | undefined | null) {
  const id = chamberId?.trim();
  if (!id) {
    throw Object.assign(new Error('chamberId is required'), { statusCode: 400 });
  }
  const chamber = await prisma.chamber.findFirst({
    where: { id, organizationId: orgId },
    select: { id: true },
  });
  if (!chamber) {
    throw Object.assign(new Error('Chamber not found'), { statusCode: 404 });
  }
  return chamber.id;
}
