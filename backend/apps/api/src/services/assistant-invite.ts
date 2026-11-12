import crypto from 'node:crypto';
import { loadEnv } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { sendEmail } from './email.js';
import { sendSms } from './sms.js';
import { assertChambersInOrg } from '../lib/chamber-scope.js';

export type AssistantInviteInput = {
  organizationId: string;
  doctorId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  name: string;
  phone?: string;
  email?: string;
  chamberIds: string[];
  perms: string[];
};

export type AssistantInviteResult = {
  status: 'pending';
  inviteToken: string;
  inviteUrl: string;
  expiresAt: string;
  delivery: {
    channel: 'email' | 'sms' | 'link';
    sent: boolean;
    demo?: boolean;
    error?: string;
  };
};

function inviteMessage(name: string, doctorName: string, orgName: string, inviteUrl: string) {
  return `Hello ${name},

${doctorName} invited you to join ${orgName} as an assistant on Connected Care.

Complete your registration (link expires in 7 days):
${inviteUrl}

— Connected Care`;
}

function inviteHtml(name: string, doctorName: string, orgName: string, inviteUrl: string) {
  return `<p>Hello ${name},</p>
<p><strong>${doctorName}</strong> invited you to join <strong>${orgName}</strong> as an assistant on Connected Care.</p>
<p><a href="${inviteUrl}" style="display:inline-block;padding:12px 20px;background:#2563A8;color:#fff;text-decoration:none;border-radius:8px;">Accept invitation</a></p>
<p style="font-size:13px;color:#666;">Or copy this link: ${inviteUrl}</p>
<p style="font-size:13px;color:#666;">This link expires in 7 days.</p>
<p>— Connected Care</p>`;
}

/** Create invite record and deliver via email or SMS when configured. */
export async function createAndSendAssistantInvite(input: AssistantInviteInput): Promise<AssistantInviteResult> {
  const token = `inv_${crypto.randomBytes(16).toString('hex')}`;
  const expiresAt = new Date(Date.now() + 7 * 86400000);
  const phone = input.phone?.replace(/\s/g, '') || null;
  const email = input.email?.trim().toLowerCase() || null;

  // The chambers the assistant will work in came straight from the body, at
  // both routes that invite. Accepting the invite writes them onto the
  // assistant's link to the doctor and makes the first one their working
  // chamber, so an invite naming another clinic's chamber put that chamber in
  // this clinic's assistant's hands. Checked here, where both routes meet.
  await assertChambersInOrg(input.organizationId, input.chamberIds);

  const invite = await prisma.assistantInvite.create({
    data: {
      token,
      organizationId: input.organizationId,
      doctorId: input.doctorId,
      phone,
      email,
      name: input.name,
      chamberIds: input.chamberIds,
      perms: input.perms,
      expiresAt,
    },
  });

  const env = loadEnv();
  const inviteUrl = `${env.PUBLIC_WEB_URL.replace(/\/$/, '')}/register?invite=${token}`;

  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: input.doctorId },
    include: { user: true },
  });
  const org = await prisma.organization.findUnique({ where: { id: input.organizationId } });
  const doctorName = doctor?.user.name ?? 'Your doctor';
  const orgName = org?.name ?? 'your clinic';

  let delivery: AssistantInviteResult['delivery'] = { channel: 'link', sent: false };

  if (email) {
    try {
      const result = await sendEmail(
        email,
        `You're invited to join ${orgName} on Connected Care`,
        inviteMessage(input.name, doctorName, orgName, inviteUrl),
        inviteHtml(input.name, doctorName, orgName, inviteUrl),
      );
      delivery = { channel: 'email', sent: !result.demo, demo: result.demo };
    } catch (e) {
      delivery = {
        channel: 'email',
        sent: false,
        error: e instanceof Error ? e.message : 'Email delivery failed',
      };
    }
  } else if (phone) {
    const smsText = `${doctorName} invited you to ${orgName} on Connected Care. Register: ${inviteUrl}`;
    try {
      const result = await sendSms(phone, smsText);
      delivery = {
        channel: 'sms',
        sent: !result.demo,
        demo: 'demo' in result ? Boolean(result.demo) : false,
      };
    } catch (e) {
      delivery = {
        channel: 'sms',
        sent: false,
        error: e instanceof Error ? e.message : 'SMS delivery failed',
      };
    }
  }

  const contactLabel = email ?? phone ?? input.name;
  await prisma.auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorId: input.actorId,
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: 'assistant.invite',
      target: invite.id,
      detail: `${input.name} · ${contactLabel} · ${delivery.channel}${delivery.sent ? ' sent' : delivery.demo ? ' demo' : ' link-only'} · ${inviteUrl}`,
    },
  });

  return {
    status: 'pending',
    inviteToken: token,
    inviteUrl,
    expiresAt: expiresAt.toISOString(),
    delivery,
  };
}
