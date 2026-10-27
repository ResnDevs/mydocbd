import type { FastifyRequest } from 'fastify';
import { hasPermission } from '../plugins/permissions.js';

/**
 * Platform staff operate across every organisation. Exactly one identity does:
 * backend_admin, which holds platform:administer.
 *
 * This used to read `role === 'backend_admin' || role === 'admin'`, on the
 * stated premise that `admin` was "elevated platform staff". It is not: `admin`
 * is the *clinic* administrator. Its preset carries the organisation bundle
 * (org:read, user:administer, audit:read) and deliberately not
 * platform:administer, and every other route in the codebase scopes it to
 * request.user.orgId -- /admin/organization, /admin/doctors and /admin/staff
 * are one clinic's console.
 *
 * With `admin` admitted here, a clinic administrator could read and rename any
 * patient in any other clinic on the platform, download their report files,
 * void their prescriptions, and read platform-wide counts. The cross-tenant
 * test in tests/db/cross-tenant.test.ts is what found it; no authorization
 * suite could, because they all run inside one organisation.
 *
 * Asking for the permission rather than the role also means a granted System
 * Owner resolves correctly, instead of depending on which enum they log in as.
 */
export async function isPlatformAdminUser(request: FastifyRequest): Promise<boolean> {
  return hasPermission(request, 'platform:administer');
}

/** Platform staff may address a patient in any organisation; everyone else is
 *  confined to their own. */
export async function patientWhereById(
  request: FastifyRequest,
  patientId: string,
): Promise<{ id: string; organizationId?: string }> {
  if (await isPlatformAdminUser(request)) return { id: patientId };
  return { id: patientId, organizationId: request.user.orgId };
}
