import type { FastifyRequest } from 'fastify';

/** Platform-side staff: the owner (backend_admin) and elevated staff (admin) both
 *  operate across ALL organizations. Org owners / clinic staff stay org-scoped. */
export async function isPlatformAdminUser(request: FastifyRequest): Promise<boolean> {
  return request.user.role === 'backend_admin' || request.user.role === 'admin';
}

/** Platform admin may access patients in any org; clinic staff remain org-scoped. */
export async function patientWhereById(
  request: FastifyRequest,
  patientId: string,
): Promise<{ id: string; organizationId?: string }> {
  if (await isPlatformAdminUser(request)) return { id: patientId };
  return { id: patientId, organizationId: request.user.orgId };
}
