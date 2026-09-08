import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { prisma, UserRole } from '@connected-care/db';
import { isEmailContact, loadEnv } from '@connected-care/backend-shared';
import { delCache, delOtp, getCache, getOtp, otpContactKey, setCache, setOtp } from '../lib/redis.js';
import { fpnvPrimaryVerification } from '../lib/fpnv.js';
import { sendEmail } from './email.js';

const memoryReset = new Map<string, string>();

function generateOtpCode(): string {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') {
    return String(crypto.randomInt(100000, 1000000));
  }
  return env.DEMO_OTP || '123456';
}

export async function sendOtp(contact: string) {
  const code = generateOtpCode();
  const key = otpContactKey(contact);
  await setOtp(key, code);
  const channel = isEmailContact(contact) ? 'email' : 'sms';
  const { renderSmsTemplate } = await import('./sms-templates.js');
  const message = await renderSmsTemplate('otp_verification', { otp: code });
  let smsDemo = false;
  if (channel === 'sms') {
    const { sendSms } = await import('./sms.js');
    const sent = await sendSms(contact.replace(/\s/g, ''), message);
    smsDemo = Boolean((sent as { demo?: boolean }).demo);
  } else {
    await sendEmail(contact.trim().toLowerCase(), 'Connected Care verification code', message);
  }
  const env = loadEnv();
  let debugOtp: string | undefined;
  // Always surface the code when SMS is in demo mode (no real gateway) so web/Android
  // register+login stay usable until SSL Wireless / BulkSMS is connected.
  if (env.DEMO_OTP && !fpnvPrimaryVerification()) debugOtp = env.DEMO_OTP;
  else if (smsDemo) debugOtp = code;
  else if (env.NODE_ENV !== 'production' && channel === 'email') debugOtp = code;
  return { ok: true, expiresIn: 300, channel, ...(debugOtp ? { debugOtp } : {}) };
}

export async function requestPasswordReset(contact: string) {
  const accounts = await findAccountsByContact(contact);
  if (!accounts.length) {
    return { ok: true, message: 'If an account exists, reset instructions were sent.' };
  }
  const token = crypto.randomBytes(32).toString('hex');
  const key = `reset:${token}`;
  memoryReset.set(key, contact);
  await setCache(key, contact, 900);
  const env = loadEnv();
  const resetUrl = `${env.PUBLIC_WEB_URL.replace(/\/$/, '')}/reset-password?token=${token}`;
  const message = `Reset your Connected Care password: ${resetUrl}\nThis link expires in 15 minutes.`;
  if (isEmailContact(contact)) {
    await sendEmail(contact.trim().toLowerCase(), 'Reset your Connected Care password', message);
  } else {
    const { sendSms } = await import('./sms.js');
    await sendSms(contact.replace(/\s/g, ''), message);
  }
  return { ok: true, message: 'If an account exists, reset instructions were sent.' };
}

/**
 * Password material written to the database. Only the bcrypt hash is ever persisted —
 * the plaintext exists for the lifetime of the request and nowhere else.
 */
export async function buildPasswordFields(password: string) {
  return { passwordHash: await bcrypt.hash(password, 12) };
}

export async function setUserPassword(userId: string, password: string) {
  const fields = await buildPasswordFields(password);
  await prisma.user.update({ where: { id: userId }, data: fields });
  return { ok: true };
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.passwordHash) {
    throw Object.assign(new Error('Password not set. Use OTP or complete registration.'), { statusCode: 400 });
  }
  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) throw Object.assign(new Error('Current password is incorrect'), { statusCode: 401 });
  return setUserPassword(userId, newPassword);
}

export async function updateUserContact(
  userId: string,
  data: { phone?: string; email?: string; currentPassword: string },
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.passwordHash) {
    throw Object.assign(new Error('Set a password before changing contact details'), { statusCode: 400 });
  }
  const ok = await bcrypt.compare(data.currentPassword, user.passwordHash);
  if (!ok) throw Object.assign(new Error('Current password is incorrect'), { statusCode: 401 });

  const update: { phone?: string; email?: string | null } = {};
  if (data.phone) {
    const phone = data.phone.replace(/\s/g, '');
    const conflict = await prisma.user.findFirst({
      where: { organizationId: user.organizationId, phone, role: user.role, id: { not: userId } },
    });
    if (conflict) {
      throw Object.assign(new Error('This phone number is already in use for your role'), { statusCode: 409 });
    }
    update.phone = phone;
  }
  if (data.email) {
    update.email = data.email.trim().toLowerCase();
  }
  const updated = await prisma.user.update({ where: { id: userId }, data: update });
  return { ok: true, phone: updated.phone, email: updated.email };
}

export async function resetPasswordWithToken(token: string, password: string) {
  const key = `reset:${token}`;
  const contact = (await getCache(key)) ?? memoryReset.get(key);
  if (!contact) throw Object.assign(new Error('Reset link expired or invalid'), { statusCode: 400 });
  const accounts = await findAccountsByContact(contact);
  if (!accounts.length) throw Object.assign(new Error('Account not found'), { statusCode: 404 });
  const fields = await buildPasswordFields(password);
  await prisma.user.updateMany({
    where: { id: { in: accounts.map((a) => a.id) } },
    data: fields,
  });
  memoryReset.delete(key);
  await delCache(key);
  return { ok: true };
}

export async function adminResetUserPassword(userId: string, password: string) {
  return setUserPassword(userId, password);
}

export async function logLoginAttempt(opts: {
  phone: string;
  success: boolean;
  userId?: string;
  organizationId?: string;
  role?: string;
  ip?: string;
  userAgent?: string;
}) {
  try {
    await prisma.loginLog.create({ data: opts });
  } catch {
    /* non-blocking */
  }
}

export async function findAccountsByContact(contact: string) {
  const normalized = contact.trim();
  const where = isEmailContact(normalized)
    ? { email: { equals: normalized, mode: 'insensitive' as const }, active: true }
    : { phone: normalized.replace(/\s/g, ''), active: true };
  return prisma.user.findMany({
    where,
    include: {
      organization: { select: { id: true, name: true, slug: true } },
      doctorProfile: true,
      assistantProfile: { include: { context: true } },
      patientProfile: true,
    },
    orderBy: { createdAt: 'asc' },
  });
}

function accountLabel(user: Awaited<ReturnType<typeof findAccountsByContact>>[0]) {
  if (user.role === UserRole.doctor) return `Dr. ${user.name} · ${user.organization.name}`;
  if (user.role === UserRole.assistant) return `Assistant · ${user.organization.name}`;
  if (user.role === UserRole.admin) return `Admin · ${user.organization.name}`;
  return `Patient · ${user.name}`;
}

export function accountsPayload(users: Awaited<ReturnType<typeof findAccountsByContact>>) {
  return users.map((u) => ({
    userId: u.id,
    role: u.role,
    name: u.name,
    phone: u.phone,
    email: u.email,
    organizationName: u.organization.name,
    label: accountLabel(u),
  }));
}

async function pickUser(contact: string, userId?: string, role?: UserRole) {
  const accounts = await findAccountsByContact(contact);
  if (!accounts.length) return null;
  if (userId) return accounts.find((a) => a.id === userId) ?? null;
  if (role) return accounts.find((a) => a.role === role) ?? null;
  if (accounts.length === 1) return accounts[0];
  return null;
}

async function pickAccount(
  contact: string,
  role?: UserRole,
  orgSlug?: string,
  userId?: string,
) {
  let accounts = await findAccountsByContact(contact);
  if (orgSlug) accounts = accounts.filter((a) => a.organization.slug === orgSlug);
  if (role) accounts = accounts.filter((a) => a.role === role);
  if (userId) accounts = accounts.filter((a) => a.id === userId);

  if (!accounts.length) throw Object.assign(new Error('No account found for this phone'), { statusCode: 404 });
  if (accounts.length > 1 && !userId && !role) {
    throw Object.assign(new Error('Multiple accounts'), {
      statusCode: 409,
      code: 'MULTIPLE_ACCOUNTS',
      accounts: accountsPayload(accounts),
    });
  }

  const user = accounts[0];
  return { user, org: user.organization };
}

export async function loginWithVerifiedPhone(
  contact: string,
  role?: UserRole,
  orgSlug?: string,
  userId?: string,
) {
  return pickAccount(contact, role, orgSlug, userId);
}

export async function verifyOtp(
  contact: string,
  code: string,
  role?: UserRole,
  orgSlug?: string,
  userId?: string,
) {
  const env = loadEnv();
  const key = otpContactKey(contact);
  const stored = await getOtp(key);
  const privilegedRoles: UserRole[] = [
    UserRole.doctor,
    UserRole.assistant,
    UserRole.admin,
    UserRole.org_owner,
    UserRole.backend_admin,
  ];
  const demoAllowed =
    env.NODE_ENV !== 'production' &&
    env.DEMO_OTP &&
    !fpnvPrimaryVerification() &&
    code === env.DEMO_OTP &&
    !(role && privilegedRoles.includes(role));
  if (code !== stored && !demoAllowed) {
    throw Object.assign(new Error('Invalid OTP'), { statusCode: 401 });
  }
  await delOtp(key);

  const result = await pickAccount(contact, role, orgSlug, userId);
  if (code !== stored && privilegedRoles.includes(result.user.role)) {
    throw Object.assign(new Error('Invalid OTP'), { statusCode: 401 });
  }
  return result;
}

export async function loginWithPassword(
  contact: string,
  password: string,
  role?: UserRole,
  orgSlug?: string,
  userId?: string,
) {
  let accounts = await findAccountsByContact(contact);
  if (orgSlug) accounts = accounts.filter((a) => a.organization.slug === orgSlug);
  if (role) accounts = accounts.filter((a) => a.role === role);
  if (userId) accounts = accounts.filter((a) => a.id === userId);

  if (!accounts.length) throw Object.assign(new Error('No account found'), { statusCode: 404 });
  if (accounts.length > 1 && !userId && !role) {
    throw Object.assign(new Error('Multiple accounts'), {
      statusCode: 409,
      code: 'MULTIPLE_ACCOUNTS',
      accounts: accountsPayload(accounts),
    });
  }

  const user = accounts[0];
  if (!user.passwordHash) throw Object.assign(new Error('Password not set. Use OTP or complete registration.'), { statusCode: 401 });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 });

  return { user, org: user.organization };
}

export function userPayload(
  user: {
    id: string;
    organizationId: string;
    role: UserRole;
    name: string;
    phone: string;
    email?: string | null;
    assistantProfile?: { context: { doctorId: string; chamberId: string } | null } | null;
  },
  org?: { name: string; slug: string },
) {
  return {
    id: user.id,
    orgId: user.organizationId,
    orgSlug: org?.slug,
    organizationName: org?.name,
    role: user.role,
    name: user.name,
    phone: user.phone,
    email: user.email ?? undefined,
    context: user.assistantProfile?.context
      ? {
          doctorId: user.assistantProfile.context.doctorId,
          chamberId: user.assistantProfile.context.chamberId,
        }
      : undefined,
  };
}

export function signToken(app: FastifyInstance, user: { id: string; organizationId: string; role: UserRole; name: string }) {
  return app.jwt.sign({
    sub: user.id,
    orgId: user.organizationId,
    role: user.role,
    name: user.name,
  });
}

export function roleHome(role: UserRole) {
  switch (role) {
    case 'doctor':
      return '/app/dashboard';
    case 'assistant':
      return '/desk';
    case 'patient':
      return '/patient';
    case 'admin':
      return '/admin';
    case 'org_owner':
      return '/org';
    case 'backend_admin':
      return '/backend';
    default:
      return '/';
  }
}
