import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRole } from '@connected-care/db';

export interface JwtUser {
  sub: string;
  orgId: string;
  role: UserRole;
  name: string;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtUser;
    user: JwtUser;
  }
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  }
}

export function requireRole(...roles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await requireAuth(request, reply);
    if (reply.sent) return;
    const role = request.user.role;
    // backend_admin is the platform superuser — it satisfies any admin-gated route too.
    const allowed = roles.includes(role) || (role === 'backend_admin' && roles.includes('admin' as UserRole));
    if (!allowed) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Insufficient role' } });
    }
  };
}

/**
 * Gate paid clinic features behind an active subscription. Run AFTER a role guard.
 * Patients are never gated (their own care must not depend on a clinic's billing).
 * Returns 402 when the org subscription is past_due/cancelled and not within a paid
 * period, so the frontend can show a paywall.
 */
export async function requireActiveSubscription(request: FastifyRequest, reply: FastifyReply) {
  await requireAuth(request, reply);
  if (reply.sent) return;
  if (request.user.role === 'patient') return;
  const { isOrgSubscriptionActive, isDoctorAllowedToPractice } = await import('../lib/subscription.js');
  // Doctors are gated on their own subscription (clinic sub can also cover them);
  // assistants/admins fall back to the clinic (org) subscription.
  const allowed =
    request.user.role === 'doctor'
      ? await isDoctorAllowedToPractice(request.user.sub, request.user.orgId)
      : await isOrgSubscriptionActive(request.user.orgId);
  if (!allowed) {
    return reply.status(402).send({
      error: {
        code: 'SUBSCRIPTION_INACTIVE',
        message:
          request.user.role === 'doctor'
            ? 'Your subscription is inactive. Contact the administrator to reactivate it before prescribing.'
            : 'Your clinic subscription is inactive. Contact your administrator to reactivate.',
      },
    });
  }
}
