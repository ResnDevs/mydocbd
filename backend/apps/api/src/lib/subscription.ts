import { prisma } from '@connected-care/db';

/** Statuses that grant full access. Trial counts as active until cancelled/past_due. */
const ACTIVE_STATUSES = new Set(['active', 'trialing']);

export type SubscriptionState = {
  active: boolean;
  status: string;
  planName: string | null;
  renewsAt: string | null;
  note: string | null;
};

/** A clinic org has access when its subscription is active/trialing, or its paid
 *  period (renewsAt) is still in the future even if the status lags behind. */
export async function getOrgSubscriptionState(orgId: string): Promise<SubscriptionState> {
  const sub = await prisma.organizationSubscription.findUnique({
    where: { organizationId: orgId },
    include: { plan: { select: { name: true } } },
  });
  if (!sub) {
    // No subscription row yet — treat as trialing so brand-new orgs aren't locked out.
    return { active: true, status: 'trialing', planName: null, renewsAt: null, note: null };
  }
  // Explicit status is authoritative — an admin who sets `cancelled`/`past_due`
  // (e.g. for non-payment) must suspend access even if a renewal date is in the future.
  const active = ACTIVE_STATUSES.has(sub.status);
  return {
    active,
    status: sub.status,
    planName: sub.plan?.name ?? null,
    renewsAt: sub.renewsAt?.toISOString() ?? null,
    note: sub.note ?? null,
  };
}

export async function isOrgSubscriptionActive(orgId: string): Promise<boolean> {
  return (await getOrgSubscriptionState(orgId)).active;
}

/** Per-doctor subscription state, keyed by DoctorProfile id. */
export async function getDoctorSubscriptionState(doctorProfileId: string): Promise<SubscriptionState> {
  const sub = await prisma.doctorSubscription.findUnique({
    where: { doctorId: doctorProfileId },
    include: { plan: { select: { name: true } } },
  });
  if (!sub) {
    // No row yet — new doctors start on trial so they aren't locked out before the
    // admin sets up billing. Admin can revoke (cancelled/past_due) to suspend.
    return { active: true, status: 'trialing', planName: null, renewsAt: null, note: null };
  }
  return {
    active: ACTIVE_STATUSES.has(sub.status),
    status: sub.status,
    planName: sub.plan?.name ?? null,
    renewsAt: sub.renewsAt?.toISOString() ?? null,
    note: sub.note ?? null,
  };
}

/** True when an org has an EXPLICIT clinic subscription that is active. Unlike
 *  isOrgSubscriptionActive, a missing row is NOT treated as active — so the implicit
 *  trial of a single-doctor org never silently overrides a revoked doctor. Clinic
 *  plans (50-doctor) land later; this is the hook they'll use to cover member doctors. */
async function hasActiveClinicPlan(orgId: string): Promise<boolean> {
  const sub = await prisma.organizationSubscription.findUnique({ where: { organizationId: orgId } });
  return !!sub && ACTIVE_STATUSES.has(sub.status);
}

/** Whether a doctor (by user id) may practice/prescribe.
 *  - A doctor's OWN active subscription always grants access.
 *  - Clinic (org.kind='org') members are additionally covered by the clinic's
 *    subscription — active clinic plan ⇒ every member doctor may practice.
 *  - Solo doctors (private org.kind='solo') are gated on their own subscription only. */
export async function isDoctorAllowedToPractice(userId: string, orgId: string): Promise<boolean> {
  const profile = await prisma.doctorProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) return isOrgSubscriptionActive(orgId);
  if ((await getDoctorSubscriptionState(profile.id)).active) return true;
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { kind: true } });
  if (org?.kind === 'org') return hasActiveClinicPlan(orgId);
  return false;
}

/** Effective subscription state shown to a logged-in doctor — own subscription first,
 *  then clinic coverage for clinic (kind='org') members. */
export async function getDoctorEffectiveState(userId: string, orgId: string): Promise<SubscriptionState & { source: 'doctor' | 'clinic' }> {
  const profile = await prisma.doctorProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) return { ...(await getOrgSubscriptionState(orgId)), source: 'clinic' };
  const own = await getDoctorSubscriptionState(profile.id);
  if (own.active) return { ...own, source: 'doctor' };
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { kind: true } });
  if (org?.kind === 'org' && (await hasActiveClinicPlan(orgId))) {
    return { ...(await getOrgSubscriptionState(orgId)), source: 'clinic' };
  }
  return { ...own, source: 'doctor' };
}
