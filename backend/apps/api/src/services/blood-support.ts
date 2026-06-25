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
  };
}
