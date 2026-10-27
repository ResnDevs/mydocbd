import type { FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';

/**
 * Helpers for the routes that admit clinical staff **or** the patient the
 * record belongs to, in one guard.
 *
 * A permission cannot express "or the subject of this record" -- the vocabulary
 * has no notion of "mine", and putting a read permission in the patient preset
 * to mean "my own" turns the route into a facility-wide one for every patient.
 * So these routes keep a role guard and resolve ownership here.
 *
 * The one rule that matters: the caller's patient identity comes from
 * `request.user.sub` through the database, never from the path, the query or
 * the body. A client-supplied `patientId` is an assertion, not an identity.
 */

/** The caller's own patient id, or null when they have no patient profile. */
export async function callerPatientId(request: FastifyRequest): Promise<string | null> {
  const profile = await prisma.patientProfile.findUnique({
    where: { userId: request.user.sub },
    select: { patientId: true },
  });
  return profile?.patientId ?? null;
}

/**
 * The patient id a query must be narrowed to, or `null` when the caller is
 * staff and the organisation scope is the whole restriction.
 *
 * Use this when the route's id names something *other* than a patient -- an
 * appointment, a vaccination record -- so ownership has to be expressed as an
 * extra condition on the lookup rather than compared to the path parameter.
 *
 * A patient with no profile is refused rather than treated as staff.
 */
export async function ownPatientNarrowing(request: FastifyRequest): Promise<string | null> {
  if (request.user.role !== 'patient') return null;
  const own = await callerPatientId(request);
  if (!own) {
    throw Object.assign(new Error('Patient profile not found'), { statusCode: 404 });
  }
  return own;
}

/**
 * Refuse unless the caller is staff, or is the patient named by `patientId`.
 *
 * Use this when the route's id *is* the patient id. 403 rather than 404,
 * matching the one route that already did this by hand: the caller is allowed
 * to know the record exists, they are simply not its subject.
 */
export async function assertOwnPatientOrStaff(
  request: FastifyRequest,
  patientId: string,
): Promise<void> {
  if (request.user.role !== 'patient') return;
  const own = await callerPatientId(request);
  if (!own || own !== patientId) {
    throw Object.assign(new Error('Cannot act on another patient record'), { statusCode: 403 });
  }
}
