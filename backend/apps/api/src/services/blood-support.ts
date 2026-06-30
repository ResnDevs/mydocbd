import { prisma } from '@connected-care/db';
import { sendEmail } from './email.js';

const DEFAULT_ORG_SLUG = 'popular-diagnostics';

export async function resolveBloodOrgId(orgSlug?: string) {
  const slug = orgSlug?.trim() || DEFAULT_ORG_SLUG;
  const org = await prisma.organization.findUnique({ where: { slug } });
  if (!org) throw Object.assign(new Error('Organization not found'), { statusCode: 404 });
  return org.id;
}

async function getAdminEmails(organizationId: string) {
  const admins = await prisma.user.findMany({
    where: { organizationId, role: 'admin', active: true, email: { not: null } },
    select: { email: true },
  });
  return admins.map((a) => a.email!).filter(Boolean);
}

async function logEmail(
  organizationId: string,
  kind: string,
  toAddress: string,
  subject: string,
  status: string,
  relatedId?: string,
  error?: string,
) {
  await prisma.bloodEmailLog.create({
    data: { organizationId, kind, toAddress, subject, status, relatedId, error },
  });
}

export async function notifyBloodAdmins(
  organizationId: string,
  subject: string,
  text: string,
  kind: string,
  relatedId?: string,
) {
  const admins = await getAdminEmails(organizationId);
  const targets = admins.length > 0 ? admins : ['admin@connectedcare.bd'];
  for (const to of targets) {
    try {
      const result = await sendEmail(to, subject, text);
      await logEmail(organizationId, kind, to, subject, result.demo ? 'demo' : 'sent', relatedId);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'send failed';
      await logEmail(organizationId, kind, to, subject, 'failed', relatedId, message);
    }
  }
}

export async function notifyRequester(email: string | undefined, subject: string, text: string, organizationId: string, relatedId: string) {
  if (!email) return;
  try {
    const result = await sendEmail(email, subject, text);
    await logEmail(organizationId, 'requester_confirm', email, subject, result.demo ? 'demo' : 'sent', relatedId);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'send failed';
    await logEmail(organizationId, 'requester_confirm', email, subject, 'failed', relatedId, message);
  }
}

export function donorToPublic(donor: {
  id: string;
  name: string;
  bloodGroup: string;
  area: string | null;
  district: string | null;
  division: string | null;
  availability: string;
  lastDonationAt: Date | null;
  donationCount?: number;
}) {
  return {
    id: donor.id,
    name: donor.name,
    bloodGroup: donor.bloodGroup,
    area: donor.area,
    district: donor.district,
    division: donor.division,
    availability: donor.availability,
    lastDonationAt: donor.lastDonationAt?.toISOString() ?? null,
    donationCount: donor.donationCount ?? 0,
  };
}

export type SyncBloodDonorInput = {
  orgSlug?: string;
  name: string;
  mobile: string;
  bloodGroup: string;
  district?: string | null;
  area?: string | null;
  isBloodDonor: boolean;
  lastDonationAt?: Date | null;
  donationCount?: number;
};

/** Upsert or deactivate a BloodDonor row when staff/patient opts in or out. */
export async function syncBloodDonorFromUser(input: SyncBloodDonorInput) {
  const orgId = await resolveBloodOrgId(input.orgSlug);
  const mobile = input.mobile.replace(/\s/g, '');
  const existing = await prisma.bloodDonor.findFirst({
    where: { organizationId: orgId, mobile },
  });

  if (!input.isBloodDonor) {
    if (existing) {
      await prisma.bloodDonor.update({
        where: { id: existing.id },
        data: { active: false, availability: 'unavailable' },
      });
    }
    return null;
  }

  const data = {
    name: input.name,
    mobile,
    bloodGroup: input.bloodGroup,
    district: input.district?.trim() || null,
    area: input.area?.trim() || null,
    active: true,
    availability: 'available' as const,
    ...(input.lastDonationAt !== undefined && { lastDonationAt: input.lastDonationAt }),
    ...(input.donationCount !== undefined && { donationCount: input.donationCount }),
  };

  if (existing) {
    return prisma.bloodDonor.update({ where: { id: existing.id }, data });
  }
  return prisma.bloodDonor.create({ data: { organizationId: orgId, ...data } });
}

export async function recordBloodDonationForDonor(mobile: string, orgSlug?: string) {
  const orgId = await resolveBloodOrgId(orgSlug);
  const normalized = mobile.replace(/\s/g, '');
  const donor = await prisma.bloodDonor.findFirst({
    where: { organizationId: orgId, mobile: normalized },
  });
  if (!donor) return null;
  const now = new Date();
  return prisma.bloodDonor.update({
    where: { id: donor.id },
    data: {
      lastDonationAt: now,
      donationCount: { increment: 1 },
      active: true,
      availability: 'available',
    },
  });
}
