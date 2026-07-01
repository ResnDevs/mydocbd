import crypto from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';
import { getCache, setCache, delCache } from '../lib/redis.js';
import { isEmailContact } from '@connected-care/backend-shared';
import {
  forgotPasswordSchema,
  loginSchema,
  otpSendSchema,
  otpVerifySchema,
  pnvLoginSchema,
  resetPasswordSchema,
  changePasswordSchema,
  updateContactSchema,
  registerAssistantSchema,
  registerDoctorSchema,
  registerPatientSchema,
  registerSendOtpSchema,
  registerVerifyOtpSchema,
  registerPnvVerifySchema,
} from '@connected-care/backend-shared';
import {
  logLoginAttempt,
  loginWithPassword,
  loginWithVerifiedPhone,
  requestPasswordReset,
  resetPasswordWithToken,
  changePassword,
  updateUserContact,
  roleHome,
  sendOtp,
  signToken,
  userPayload,
  verifyOtp,
} from '../services/auth.js';
import {
  getInvitePreview,
  registerAssistant,
  registerDoctor,
  registerPatient,
  registerSendOtp,
  verifySignupOtp,
  verifySignupPnv,
} from '../services/register.js';
import {
  disableTwoFactor,
  enableTwoFactor,
  getTwoFactorStatus,
  isTwoFactorRequired,
  startTwoFactorSetup,
  verifyTwoFactorLogin,
} from '../services/two-factor.js';
import { fpnvConfigured, fpnvPrimaryVerification, normalizeFpnvPhone, verifyFpnvToken } from '../lib/fpnv.js';
import { getIntegrationSettings, getPlatformOrgId } from '../services/integrations.js';
import { loadEnv } from '@connected-care/backend-shared';

function clientMeta(request: FastifyRequest) {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent']?.slice(0, 255),
  };
}

function normalizeContact(contact: string) {
  return isEmailContact(contact) ? contact.trim().toLowerCase() : contact.replace(/\s/g, '');
}

export async function authRoutes(app: FastifyInstance) {
  const env = loadEnv();
  const authLimit =
    env.NODE_ENV === 'test'
      ? { config: { rateLimit: { max: 100, timeWindow: '1 minute' } } }
      : { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } };

  app.post('/auth/otp/send', authLimit, async (request, reply) => {
    const body = otpSendSchema.parse(request.body);
    const contact = normalizeContact(body.contact);
    const result = await sendOtp(contact);
    return reply.send(result);
  });

  app.post('/auth/otp/verify', authLimit, async (request, reply) => {
    const body = otpVerifySchema.parse(request.body);
    const contact = normalizeContact(body.contact);
    const meta = clientMeta(request);
    try {
      const { user } = await verifyOtp(contact, body.code, body.role, body.orgSlug, body.userId);
      await logLoginAttempt({
        phone: user.phone,
        success: true,
        userId: user.id,
        organizationId: user.organizationId,
        role: user.role,
        ...meta,
      });
      const accessToken = signToken(app, user);
      return reply.send({
        accessToken,
        user: userPayload(user, user.organization),
        home: roleHome(user.role),
      });
    } catch (e) {
      const err = e as Error & { statusCode?: number; code?: string; accounts?: unknown };
      await logLoginAttempt({ phone: contact, success: false, role: body.role, ...meta });
      if (err.statusCode === 409 && err.code === 'MULTIPLE_ACCOUNTS') {
        return reply.status(409).send({ error: { code: 'MULTIPLE_ACCOUNTS', message: err.message }, accounts: err.accounts });
      }
      throw e;
    }
  });

function fpnvUseTestSession() {
  const env = loadEnv();
  const flag = env.FPNV_USE_TEST_SESSION?.trim().toLowerCase();
  return flag === 'true' || flag === '1';
}

  app.get('/auth/pnv/status', async () => {
    const env = loadEnv();
    const enabled = fpnvConfigured();
    const demoOtpActive = Boolean(env.DEMO_OTP?.trim() && env.DEMO_OTP !== 'false' && env.DEMO_OTP !== '0');
    const useTestSession = fpnvUseTestSession();
    let smsConfigured = false;
    try {
      const platformId = await getPlatformOrgId();
      if (platformId) {
        const s = await getIntegrationSettings(platformId);
        smsConfigured = s.sms.configured;
      }
    } catch {
      /* optional */
    }
    return {
      enabled,
      projectId: env.FIREBASE_PROJECT_ID?.trim() || null,
      testSessionAvailable: useTestSession && Boolean(env.FIREBASE_PNV_TEST_TOKEN?.trim()),
      useTestSession,
      demoOtpActive,
      smsConfigured,
      otpFallback: enabled && (smsConfigured || !fpnvPrimaryVerification()) ? 'sms' : 'pnv',
      primary: enabled ? 'firebase_pnv' : 'sms_otp',
    };
  });

  /** Native apps fetch test-session token only when FPNV_USE_TEST_SESSION=true (dev/CI). */
  app.get('/auth/pnv/test-session', async (_request, reply) => {
    const env = loadEnv();
    if (!fpnvUseTestSession()) {
      return reply.status(404).send({
        error: { code: 'TEST_SESSION_DISABLED', message: 'Test session disabled in production — use real carrier verify' },
      });
    }
    const token = env.FIREBASE_PNV_TEST_TOKEN?.trim();
    if (!token) {
      return reply.status(404).send({ error: { code: 'NOT_CONFIGURED', message: 'FPNV test session token is not set' } });
    }
    return { testSessionToken: token };
  });

  app.post('/auth/pnv/login', authLimit, async (request, reply) => {
    const body = pnvLoginSchema.parse(request.body);
    const meta = clientMeta(request);
    try {
      const payload = await verifyFpnvToken(body.token);
      const contact = normalizeFpnvPhone(payload.sub);
      const { user } = await loginWithVerifiedPhone(contact, body.role, body.orgSlug, body.userId);
      if (await isTwoFactorRequired(user.organizationId, user.id, user.role)) {
        const challengeToken = crypto.randomBytes(24).toString('hex');
        await setCache(`2fa:${challengeToken}`, user.id, 300);
        return reply.send({
          requires2fa: true,
          challengeToken,
          user: userPayload(user, user.organization),
        });
      }
      await logLoginAttempt({
        phone: user.phone,
        success: true,
        userId: user.id,
        organizationId: user.organizationId,
        role: user.role,
        ...meta,
      });
      const accessToken = signToken(app, user);
      return reply.send({
        accessToken,
        user: userPayload(user, user.organization),
        home: roleHome(user.role),
      });
    } catch (e) {
      const err = e as Error & { statusCode?: number; code?: string; accounts?: unknown };
      await logLoginAttempt({ phone: '', success: false, role: body.role, ...meta });
      if (err.statusCode === 409 && err.code === 'MULTIPLE_ACCOUNTS') {
        return reply.status(409).send({ error: { code: 'MULTIPLE_ACCOUNTS', message: err.message }, accounts: err.accounts });
      }
      throw e;
    }
  });

  app.post('/auth/login', authLimit, async (request, reply) => {
    const body = loginSchema.parse(request.body);
    const contact = normalizeContact(body.contact);
    const meta = clientMeta(request);
    try {
      const { user } = await loginWithPassword(contact, body.password, body.role, body.orgSlug, body.userId);
      if (await isTwoFactorRequired(user.organizationId, user.id, user.role)) {
        const challengeToken = crypto.randomBytes(24).toString('hex');
        await setCache(`2fa:${challengeToken}`, user.id, 300);
        return reply.send({
          requires2fa: true,
          challengeToken,
          user: userPayload(user, user.organization),
        });
      }
      await logLoginAttempt({
        phone: user.phone,
        success: true,
        userId: user.id,
        organizationId: user.organizationId,
        role: user.role,
        ...meta,
      });
      const accessToken = signToken(app, user);
      return reply.send({
        accessToken,
        user: userPayload(user, user.organization),
        home: roleHome(user.role),
      });
    } catch (e) {
      const err = e as Error & { statusCode?: number; code?: string; accounts?: unknown };
      await logLoginAttempt({ phone: contact, success: false, role: body.role, ...meta });
      if (err.statusCode === 409 && err.code === 'MULTIPLE_ACCOUNTS') {
        return reply.status(409).send({ error: { code: 'MULTIPLE_ACCOUNTS', message: err.message }, accounts: err.accounts });
      }
      throw e;
    }
  });

  app.post('/auth/register/send-otp', authLimit, async (request, reply) => {
    const body = registerSendOtpSchema.parse(request.body);
    return reply.send(await registerSendOtp(normalizeContact(body.contact)));
  });

  app.post('/auth/register/verify-otp', authLimit, async (request, reply) => {
    const body = registerVerifyOtpSchema.parse(request.body);
    return reply.send(await verifySignupOtp(normalizeContact(body.contact), body.code));
  });

  app.post('/auth/register/pnv-verify', authLimit, async (request, reply) => {
    const body = registerPnvVerifySchema.parse(request.body);
    return reply.send(await verifySignupPnv(body.token));
  });

  app.post('/auth/register/doctor', authLimit, async (request, reply) => {
    const body = registerDoctorSchema.parse(request.body);
    const result = await registerDoctor(app, body);
    return reply.status(201).send({ ...result, home: '/app/dashboard' });
  });

  app.post('/auth/register/patient', authLimit, async (request, reply) => {
    const body = registerPatientSchema.parse(request.body);
    const result = await registerPatient(app, body);
    return reply.status(201).send({ ...result, home: '/patient' });
  });

  app.get('/auth/invite/:token', async (request, reply) => {
    const { token } = request.params as { token: string };
    const preview = await getInvitePreview(token);
    if (!preview) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Invite not found or expired' } });
    return preview;
  });

  app.post('/auth/register/assistant', async (request, reply) => {
    const body = registerAssistantSchema.parse(request.body);
    const result = await registerAssistant(app, body);
    return reply.status(201).send({ ...result, home: '/desk' });
  });

  app.post('/auth/2fa/complete', authLimit, async (request, reply) => {
    const body = request.body as { challengeToken?: string; code?: string };
    if (!body.challengeToken || !body.code) {
      return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'challengeToken and code required' } });
    }
    const userId = (await getCache(`2fa:${body.challengeToken}`)) ?? null;
    if (!userId) return reply.status(401).send({ error: { code: 'EXPIRED', message: '2FA challenge expired' } });
    const user = await prisma.user.findUnique({ where: { id: userId }, include: { organization: true, doctorProfile: true, assistantProfile: { include: { context: true } }, patientProfile: true } });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    await verifyTwoFactorLogin(user.organizationId, user.id, body.code);
    await delCache(`2fa:${body.challengeToken}`);
    await logLoginAttempt({
      phone: user.phone,
      success: true,
      userId: user.id,
      organizationId: user.organizationId,
      role: user.role,
      ...clientMeta(request),
    });
    const accessToken = signToken(app, user);
    return reply.send({
      accessToken,
      user: userPayload(user, user.organization),
      home: roleHome(user.role),
    });
  });

  app.get('/auth/2fa/status', { preHandler: requireRole('doctor', 'admin', 'assistant', 'patient', 'backend_admin', 'org_owner') }, async (request) => {
    return getTwoFactorStatus(request.user.orgId, request.user.sub);
  });

  app.post('/auth/2fa/setup', { preHandler: requireRole('doctor', 'admin', 'assistant', 'patient', 'backend_admin', 'org_owner') }, async (request) => {
    return startTwoFactorSetup(request.user.orgId, request.user.sub, request.user.name);
  });

  app.post('/auth/2fa/enable', { preHandler: requireRole('doctor', 'admin', 'assistant', 'patient', 'backend_admin', 'org_owner') }, async (request) => {
    const { code } = request.body as { code?: string };
    if (!code) throw Object.assign(new Error('Authenticator code required'), { statusCode: 400 });
    return enableTwoFactor(request.user.orgId, request.user.sub, code);
  });

  app.post('/auth/2fa/disable', { preHandler: requireRole('doctor', 'admin', 'assistant', 'patient', 'backend_admin', 'org_owner') }, async (request) => {
    const { code } = request.body as { code?: string };
    if (!code) throw Object.assign(new Error('Authenticator code required'), { statusCode: 400 });
    return disableTwoFactor(request.user.orgId, request.user.sub, code);
  });

  app.post('/auth/logout', async (_request, reply) => {
    return reply.send({ ok: true });
  });

  app.post('/auth/forgot-password', authLimit, async (request, reply) => {
    const body = forgotPasswordSchema.parse(request.body);
    return reply.send(await requestPasswordReset(normalizeContact(body.contact)));
  });

  app.post('/auth/reset-password', async (request, reply) => {
    const body = resetPasswordSchema.parse(request.body);
    return reply.send(await resetPasswordWithToken(body.token, body.password));
  });

  app.post('/auth/change-password', { preHandler: requireAuth }, async (request, reply) => {
    const body = changePasswordSchema.parse(request.body);
    return reply.send(await changePassword(request.user.sub, body.currentPassword, body.newPassword));
  });

  app.patch('/auth/me/contact', { preHandler: requireAuth }, async (request, reply) => {
    const body = updateContactSchema.parse(request.body);
    return reply.send(await updateUserContact(request.user.sub, body));
  });
}
