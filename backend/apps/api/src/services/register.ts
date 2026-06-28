import { buildPasswordFields } from './auth.js';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { prisma, UserRole, type Prisma } from '@connected-care/db';
import { isEmailContact, loadEnv } from '@connected-care/backend-shared';
import { delCache, getCache, getOtp, setCache } from '../lib/redis.js';
import { generatePatientId } from '../lib/patient-id.js';
import { sendWelcomeEmail } from './email.js';
import { dispatchWebhook } from './webhooks.js';
import { sendOtp } from './auth.js';
import { signToken, userPayload } from './auth.js';
import { fpnvPrimaryVerification } from '../lib/fpnv.js';

const memorySignup = new Map<string, string>();
const memoryOtp = new Map<string, string>();

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

async function issueSignupToken(phone: string) {
  const token = crypto.randomBytes(24).toString('hex');
  const key = `signup:${token}`;
  memorySignup.set(key, phone);
  await setCache(key, phone, 900);
  return token;
}

function otpKey(contact: string) {
  return isEmailContact(contact) ? `email:${contact}` : contact;
}

export async function verifySignupOtp(contact: string, code: string) {
  const env = loadEnv();
  const key = otpKey(contact);
  const stored = (await getOtp(key)) ?? memoryOtp.get(key);
  const demoAllowed = env.DEMO_OTP && !fpnvPrimaryVerification() && code === env.DEMO_OTP;
  if (code !== stored && !demoAllowed) {
    throw Object.assign(new Error('Invalid OTP'), { statusCode: 401 });
  }
  const existing = isEmailContact(contact)
    ? await prisma.user.findFirst({ where: { email: { equals: contact, mode: 'insensitive' }, active: true } })
    : await prisma.user.findFirst({ where: { phone: contact, active: true } });
  if (existing) {
    throw Object.assign(new Error('An account with this contact already exists. Please sign in.'), { statusCode: 409 });
  }
  const signupToken = await issueSignupToken(contact);
  return { signupToken, contact };
}

export async function registerDoctor(
  app: FastifyInstance,
  data: {
    signupToken: string;
    name: string;
    email?: string;
    phone?: string;
    password: string;
    clinicName: string;
    specialty: string;
    bmdc?: string;
  },
) {
  const contact = await resolveSignupPhone(data.signupToken);
  const phone = data.phone ?? (isEmailContact(contact) ? '' : contact);
  if (!phone) throw Object.assign(new Error('Mobile number is required for doctor account'), { statusCode: 400 });
  const slugBase = slugify(data.clinicName);
  let slug = slugBase || `clinic-${Date.now()}`;
  let n = 1;
  while (await prisma.organization.findUnique({ where: { slug } })) {
    slug = `${slugBase}-${n++}`;
  }

  const plan = await prisma.subscriptionPlan.findFirst({ where: { active: true }, orderBy: { priceBdt: 'asc' } });
  if (!plan) throw Object.assign(new Error('No subscription plan configured'), { statusCode: 500 });

  const pwd = await buildPasswordFields(data.password);
  const init = data.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const org = await prisma.organization.create({
    data: {
      slug,
      name: data.clinicName,
      subscription: {
        create: {
          planId: plan.id,
          status: 'trialing',
          renewsAt: new Date(Date.now() + 14 * 86400000),
        },
      },
    },
  });

  const user = await prisma.user.create({
    data: {
      organizationId: org.id,
      phone,
      ...pwd,
      role: UserRole.doctor,
      name: data.name,
      email: data.email ?? (isEmailContact(contact) ? contact : undefined),
      doctorProfile: {
        create: {
          spec: data.specialty,
          bmdc: data.bmdc,
          init,
          grad: 'linear-gradient(135deg, #8CB9F3, #252B60)',
        },
      },
    },
    include: { doctorProfile: true },
  });

  const chamber = await prisma.chamber.create({
    data: {
      organizationId: org.id,
      name: `${data.clinicName} — Main`,
      city: 'Dhaka',
      address: 'To be updated',
      schedule: 'Sat–Thu 9:00–21:00',
      doctorId: user.doctorProfile!.id,
    },
  });
  await prisma.queueState.create({ data: { chamberId: chamber.id } });

  await prisma.auditLog.create({
    data: {
      organizationId: org.id,
      actorId: user.id,
      actorName: user.name,
      actorRole: 'doctor',
      action: 'org.created',
      target: org.id,
      detail: data.clinicName,
    },
  });

  if (user.email) {
    await sendWelcomeEmail(user.email, user.name, 'doctor').catch(() => undefined);
  }

  await delCache(`signup:${data.signupToken}`);
  memorySignup.delete(`signup:${data.signupToken}`);
  const accessToken = signToken(app, user);
  return { accessToken, user: userPayload(user, { name: org.name, slug: org.slug }) };
}

export async function registerPatient(
  app: FastifyInstance,
  data: {
    signupToken: string;
    name: string;
    nameBn?: string;
    email?: string;
    phone?: string;
    password: string;
    age: number;
    sex: string;
    blood: string;
  },
) {
  const contact = await resolveSignupPhone(data.signupToken);
  const phone = data.phone ?? (isEmailContact(contact) ? '' : contact);
  const email = data.email ?? (isEmailContact(contact) ? contact : undefined);
  if (!phone) throw Object.assign(new Error('Mobile number is required for patient records'), { statusCode: 400 });
  const env = loadEnv();
  const org =
    (await prisma.organization.findFirst({ where: { slug: env.PLATFORM_ORG_SLUG } })) ??
    (await prisma.organization.findFirst({ where: { slug: 'popular-diagnostics' } }));
  if (!org) throw Object.assign(new Error('Platform organization not found'), { statusCode: 500 });

  const pwd = await buildPasswordFields(data.password);
  const patientId = await generatePatientId();
  const init = data.name.charAt(0).toUpperCase();

  const user = await prisma.user.create({
    data: {
      organizationId: org.id,
      phone,
      ...pwd,
      role: UserRole.patient,
      name: data.name,
      email,
    },
  });

  await prisma.patient.create({
    data: {
      id: patientId,
      organizationId: org.id,
      name: data.name,
      nameBn: data.nameBn,
      init,
      age: data.age,
      sex: data.sex,
      blood: data.blood,
      phone,
    },
  });

  await prisma.patientProfile.create({
    data: { userId: user.id, patientId },
  });

  await prisma.consentLog.create({
    data: {
      organizationId: org.id,
      patientId,
      consentType: 'registration',
      version: 'v1',
      agreed: true,
      recordedById: user.id,
      recordedByName: data.name,
    },
  });

  if (email) {
    await sendWelcomeEmail(email, data.name, 'patient').catch(() => undefined);
  }

  void dispatchWebhook(org.id, 'patient.registered', { patientId, userId: user.id, name: data.name });

  await delCache(`signup:${data.signupToken}`);
  memorySignup.delete(`signup:${data.signupToken}`);
  const fullUser = await prisma.user.findUnique({
    where: { id: user.id },
    include: { patientProfile: true },
  });
  const accessToken = signToken(app, fullUser!);
  return { accessToken, user: userPayload(fullUser!, { name: org.name, slug: org.slug }) };
}

export async function registerAssistant(
  app: FastifyInstance,
  data: { inviteToken: string; phone: string; code: string; password: string; name: string },
) {
  const env = loadEnv();
  const stored = (await getOtp(data.phone)) ?? memoryOtp.get(data.phone);
  const demoAllowed = env.DEMO_OTP && !fpnvPrimaryVerification() && data.code === env.DEMO_OTP;
  if (data.code !== stored && !demoAllowed) {
    throw Object.assign(new Error('Invalid OTP'), { statusCode: 401 });
  }

  const invite = await prisma.assistantInvite.findFirst({
    where: { token: data.inviteToken, status: 'pending', expiresAt: { gt: new Date() } },
  });
  if (!invite) throw Object.assign(new Error('Invite expired or invalid'), { statusCode: 404 });
  if (invite.phone.replace(/\D/g, '') !== data.phone.replace(/\D/g, '')) {
    throw Object.assign(new Error('Phone does not match invitation'), { statusCode: 400 });
  }

  const existing = await prisma.user.findFirst({
    where: { organizationId: invite.organizationId, phone: data.phone, role: UserRole.assistant },
  });
  if (existing?.passwordHash) {
    throw Object.assign(new Error('Assistant account already exists. Please sign in.'), { statusCode: 409 });
  }

  const pwd = await buildPasswordFields(data.password);
  const init = data.name.slice(0, 2).toUpperCase();

  let userId: string;
  if (!existing) {
    const created = await prisma.user.create({
      data: {
        organizationId: invite.organizationId,
        phone: data.phone,
        ...pwd,
        role: UserRole.assistant,
        name: data.name,
        assistantProfile: {
          create: { init, grad: 'linear-gradient(135deg,#A6CCC1,#3F7A68)' },
        },
      },
    });
    userId = created.id;
  } else {
    await prisma.user.update({
      where: { id: existing.id },
      data: { ...pwd, name: data.name, active: true },
    });
    userId = existing.id;
    const hasProfile = await prisma.assistantProfile.findUnique({ where: { userId: existing.id } });
    if (!hasProfile) {
      await prisma.assistantProfile.create({
        data: { userId: existing.id, init, grad: 'linear-gradient(135deg,#A6CCC1,#3F7A68)' },
      });
    }
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { assistantProfile: true },
  });
  const assistantId = user.assistantProfile!.id;
  const chamberIds = invite.chamberIds as string[];
  const perms = invite.perms as Prisma.InputJsonValue;
  const doctorLink = await prisma.doctorAssistantLink.upsert({
    where: { doctorId_assistantId: { doctorId: invite.doctorId, assistantId } },
    create: {
      doctorId: invite.doctorId,
      assistantId,
      chamberIds,
      perms,
      status: 'active',
    },
    update: { chamberIds, perms, status: 'active' },
  });

  const chamberId = chamberIds[0] ?? (await prisma.chamber.findFirst({ where: { organizationId: invite.organizationId } }))?.id;
  if (chamberId) {
    await prisma.assistantContext.upsert({
      where: { assistantId },
      create: { assistantId, doctorId: invite.doctorId, chamberId },
      update: { doctorId: invite.doctorId, chamberId },
    });
  }

  await prisma.assistantInvite.update({
    where: { id: invite.id },
    data: { status: 'accepted', usedAt: new Date() },
  });

  const fullUser = await prisma.user.findUnique({
    where: { id: user.id },
    include: { assistantProfile: { include: { context: true } }, organization: true },
  });
  const accessToken = signToken(app, fullUser!);
  return {
    accessToken,
    user: userPayload(fullUser!, { name: fullUser!.organization.name, slug: fullUser!.organization.slug }),
    link: doctorLink,
  };
}

export async function getInvitePreview(token: string) {
  const invite = await prisma.assistantInvite.findFirst({
    where: { token, status: 'pending', expiresAt: { gt: new Date() } },
  });
  if (!invite) return null;
  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: invite.doctorId },
    include: { user: true },
  });
  const org = await prisma.organization.findUnique({ where: { id: invite.organizationId } });
  return {
    name: invite.name,
    phone: invite.phone,
    doctorName: doctor?.user.name ?? 'Doctor',
    organizationName: org?.name ?? 'Clinic',
    expiresAt: invite.expiresAt.toISOString(),
  };
}

async function resolveSignupPhone(signupToken: string) {
  const key = `signup:${signupToken}`;
  const phone = memorySignup.get(key) ?? (await getCache(key));
  if (!phone) throw Object.assign(new Error('Signup session expired'), { statusCode: 400 });
  return phone;
}

export async function registerSendOtp(contact: string) {
  const result = await sendOtp(contact);
  const key = otpKey(contact);
  memoryOtp.set(key, (await getOtp(key)) ?? loadEnv().DEMO_OTP);
  return { ok: true, expiresIn: 300, channel: result.channel };
}
