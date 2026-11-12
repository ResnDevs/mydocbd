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

/**
 * Every chamber in a list, inside the organisation, or refuse the whole list.
 * One query for the lot; the same 404 whether an id is unknown or another
 * clinic's.
 */
export async function assertChambersInOrg(orgId: string, chamberIds: string[]) {
  const ids = [...new Set(chamberIds.map((c) => c.trim()).filter(Boolean))];
  if (ids.length === 0) return;
  const found = await prisma.chamber.count({ where: { id: { in: ids }, organizationId: orgId } });
  if (found !== ids.length) {
    throw Object.assign(new Error('Chamber not found'), { statusCode: 404 });
  }
}

/** A doctor inside the caller's organisation, or refuse. 404 for the same reason. */
export async function assertDoctorInOrg(orgId: string, doctorId: string | undefined | null) {
  const id = doctorId?.trim();
  if (!id) {
    throw Object.assign(new Error('doctorId is required'), { statusCode: 400 });
  }
  const doctor = await prisma.doctorProfile.findFirst({
    where: { id, user: { organizationId: orgId } },
    select: { id: true },
  });
  if (!doctor) {
    throw Object.assign(new Error('Doctor not found'), { statusCode: 404 });
  }
  return doctor.id;
}

/**
 * Verify every *optional* reference a request names before it is written.
 *
 * The recurring shape this exists for: a handler verifies its primary record --
 * the patient on an appointment request, the chamber on a PATCH -- and then
 * writes a secondary `doctorId` or `chamberId` straight from the body. Eight
 * routes did that. Each one let a record in this organisation be linked to
 * another organisation's doctor or chamber, which corrupts both sides and
 * outlives the request.
 *
 * `null` and `undefined` are passed through untouched: they mean "clear it" and
 * "leave it alone", and neither names a foreign record.
 */
export async function assertRefsInOrg(
  orgId: string,
  refs: { doctorId?: string | null; chamberId?: string | null; departmentId?: string | null },
) {
  if (refs.doctorId) await assertDoctorInOrg(orgId, refs.doctorId);
  if (refs.chamberId) await assertChamberInOrg(orgId, refs.chamberId);
  if (refs.departmentId) await assertDepartmentInOrg(orgId, refs.departmentId);
}

/**
 * Drugs a prescription line may name: the shared catalogue, which belongs to
 * no organisation, and this organisation's own. Lines took drugId from the
 * body, so a prescription in one clinic could point at another clinic's
 * private catalogue entry.
 */
export async function assertDrugsUsable(orgId: string, drugIds: Array<string | null | undefined>) {
  const ids = [...new Set(drugIds.filter((d): d is string => Boolean(d)))];
  if (!ids.length) return;
  const usable = await prisma.drug.count({
    where: { id: { in: ids }, OR: [{ organizationId: null }, { organizationId: orgId }] },
  });
  if (usable !== ids.length) {
    throw Object.assign(new Error('Drug not found'), { statusCode: 404 });
  }
}

/** A department inside the caller's organisation, or refuse. */
export async function assertDepartmentInOrg(orgId: string, departmentId: string) {
  const department = await prisma.department.findFirst({
    where: { id: departmentId.trim(), organizationId: orgId },
    select: { id: true },
  });
  if (!department) {
    throw Object.assign(new Error('Department not found'), { statusCode: 404 });
  }
  return department.id;
}
