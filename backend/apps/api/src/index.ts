import Fastify from 'fastify';
import { ZodError } from 'zod';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import crypto from 'node:crypto';
import { loadEnv } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { authRoutes } from './routes/auth.js';
import { cmsRoutes } from './routes/cms.js';
import { patientRoutes } from './routes/patients.js';
import { queueRoutes } from './routes/queue.js';
import { appointmentRoutes } from './routes/appointments.js';
import { reviewRoutes } from './routes/reviews.js';
import { intakeRoutes } from './routes/intake.js';
import { meRoutes } from './routes/me.js';
import { patientHealthRoutes } from './routes/patient-health.js';
import { availabilityRoutes } from './routes/availability.js';
import { doctorChamberRoutes } from './routes/doctor-chambers.js';
import { assistantRoutes } from './routes/assistants.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { notificationRoutes } from './routes/notifications.js';
import { drugRoutes } from './routes/drugs.js';
import { aiRoutes } from './routes/ai.js';
import { adminMgmtRoutes } from './routes/admin-mgmt.js';
import { prescriptionRoutes } from './routes/prescriptions.js';
import { paymentRoutes } from './routes/payments.js';
import { platformRoutes } from './routes/platform.js';
import { orgRoutes } from './routes/org.js';
import { hospitalRoutes } from './routes/hospital.js';
import { roleRoutes } from './routes/roles.js';
import { integrationRoutes } from './routes/integrations.js';
import { deskRoutes } from './routes/desk.js';
import { messageRoutes } from './routes/messages.js';
import { pushRoutes } from './routes/push.js';
import { clinicalDocsRoutes } from './routes/clinical-docs.js';
import { recordShareRoutes } from './routes/record-share.js';
import { searchRoutes } from './routes/search.js';
import { bloodSupportRoutes } from './routes/blood-support.js';
import { labOrderRoutes } from './routes/lab-orders.js';
import { inventoryRoutes } from './routes/inventory.js';
import { equipmentRoutes } from './routes/equipment.js';
import { workOrderRoutes } from './routes/work-orders.js';
import { incidentRoutes } from './routes/incidents.js';
import { imagingRoutes } from './routes/imaging.js';
import { ledgerRoutes } from './routes/ledger.js';
import { hrRoutes } from './routes/hr.js';
import { hrLoanRoutes } from './routes/hr-loans.js';
import { hrRosterRoutes } from './routes/hr-roster.js';
import { bloodBankRoutes } from './routes/blood-bank.js';
import { bloodColdChainRoutes } from './routes/blood-cold-chain.js';
import { theatreRoutes } from './routes/theatre.js';
import { observationRoutes } from './routes/observations.js';
import { clinicalNoteRoutes } from './routes/clinical-notes.js';
import { cashierRoutes } from './routes/cashier.js';
import { patientMergeRoutes } from './routes/patient-merge.js';
import { procurementRoutes } from './routes/procurement.js';
import { pharmacyRoutes } from './routes/pharmacy.js';
import { vaccinationRoutes } from './routes/vaccinations.js';
import { setupRoutes } from './routes/setup.js';
import { cronRoutes } from './routes/cron.js';
import { outboxRoutes } from './routes/outbox.js';
import { branchRoutes } from './routes/branches.js';
import { interopRoutes } from './routes/interop.js';
import { fhirRoutes } from './routes/fhir.js';
import { queueSocketRoutes } from './routes/queue-socket.js';
import { checkinRoutes } from './routes/checkin.js';
import { reportExtractionRoutes } from './routes/report-extraction.js';
import { labRoutes } from './routes/lab.js';
import { labQcRoutes } from './routes/lab-qc.js';
import { billingRoutes } from './routes/billing.js';
import { jitsiJwtConfigured } from './lib/jitsi-jwt.js';
import { assessProductionSecurity, logProductionWarnings } from './lib/production-security.js';
import { getIntegrationSettings, getPlatformOrgId } from './services/integrations.js';
import { storageUsableHere } from './services/storage.js';
import { runAppointmentReminders, runMedicineReminders } from './services/reminders.js';
import { runPlatformBackup, shouldRunScheduledBackup } from './services/backups.js';
import { requireAuth } from './plugins/auth-guard.js';
import { ipBlockPlugin } from './plugins/ip-block.js';
import { userPayload } from './services/auth.js';
import { trackRequest } from './lib/ddos-protection.js';
import { getRedis, ensureAuthOtpTable } from './lib/redis.js';
import { ensureDrugCatalog } from './lib/drug-catalog.js';
import { ensureBloodDonorSchema } from './lib/blood-donor-schema.js';
import { ensureAssistantInviteSchema } from './lib/assistant-invite-schema.js';
import { ensureLabInventorySchema } from './lib/lab-inventory-schema.js';
import { ensureClinicOpsSchema } from './lib/clinic-ops-schema.js';
import { ensurePack5Schema } from './lib/pack5-schema.js';
import { buildCorsOriginConfig } from './lib/cors-origins.js';

const env = loadEnv();
logProductionWarnings();
// Fire-and-forget schema/catalog bootstrap — never block cold start (Supabase pooler
// can time out under concurrent ALTER TABLE and mark the whole DB as down).
void Promise.allSettled([
  ensureAuthOtpTable(),
  ensureDrugCatalog(),
  ensureBloodDonorSchema(),
  ensureAssistantInviteSchema(),
  ensureLabInventorySchema(),
  ensureClinicOpsSchema(),
  ensurePack5Schema(),
]).then((results) => {
  for (const r of results) {
    if (r.status === 'rejected') console.warn('[bootstrap]', r.reason);
  }
});

const app = Fastify({ logger: true });

await app.register(cors, { origin: buildCorsOriginConfig(env.CORS_ORIGIN) });
await app.register(jwt, { secret: env.JWT_SECRET, sign: { expiresIn: '7d' } });
await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } });
await app.register(websocket);
await app.register(ipBlockPlugin);

app.addHook('onRequest', async (request, reply) => {
  const requestId = (request.headers['x-request-id'] as string) || crypto.randomUUID();
  request.headers['x-request-id'] = requestId;
  reply.header('X-Request-Id', requestId);
});

app.addHook('onRequest', async (request, reply) => {
  const blocked = await trackRequest(request.ip);
  if (blocked) {
    reply.status(429).send({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' } });
  }
});

app.addHook('onSend', async (_request, reply, payload) => {
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('X-Frame-Options', 'DENY');
  reply.header('X-XSS-Protection', '1; mode=block');
  reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  reply.header('X-Robots-Tag', 'noindex, nofollow');
  if (env.NODE_ENV === 'production') {
    reply.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    reply.header(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "connect-src 'self' https: wss:",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "upgrade-insecure-requests",
      ].join('; '),
    );
  }
  return payload;
});

app.setErrorHandler((err, request, reply) => {
  if (err instanceof ZodError) {
    return reply.status(400).send({
      error: 'Invalid input',
      message: err.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`).join('; '),
    });
  }
  // Errors carrying an explicit statusCode were thrown deliberately -- either by a
  // trusted plugin (rate-limit 429, jwt 401) or by our own code (e.g. a storage
  // misconfiguration) -- and their message is meant to reach the client, unlike an
  // unexpected TypeError/Prisma/fs error which never sets this property.
  if (typeof err.statusCode === 'number') {
    return reply.status(err.statusCode).send({ error: err.name ?? 'Error', message: err.message });
  }
  // Anything else is an unexpected server-side failure (Prisma, fs, etc.) -- log the
  // full detail server-side but never hand the client a raw stack/path/exception string.
  request.log.error(err);
  return reply.status(500).send({ error: 'Internal Server Error', message: 'Something went wrong. Please try again.' });
});

app.get('/', async () => ({
  service: 'Connected Care API',
  version: 'v1',
  docs: 'backend/docs/03-api-contract.md',
  health: '/health',
  api: '/api/v1',
  endpoints: {
    health: 'GET /health',
    auth: 'POST /api/v1/auth/login · POST /api/v1/auth/otp/verify',
    content: 'GET /api/v1/content?locale=en&namespace=patient',
    theme: 'GET /api/v1/theme',
  },
  frontend: 'Run npm run dev for the web app at http://localhost:5173',
}));

await setupRoutes(app);

app.get('/health', async () => {
  let db: 'up' | 'down' = 'down';
  let redis: 'up' | 'down' | 'optional' = 'optional';
  try {
    // Supabase pooler (pgbouncer) often rejects $queryRaw prepared statements; count() works.
    await Promise.race([
      prisma.user.count(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('db health timeout')), 5000),
      ),
    ]);
    db = 'up';
  } catch {
    db = 'down';
  }
  try {
    const r = getRedis();
    if (r) {
      await r.ping();
      redis = 'up';
    }
  } catch {
    redis = 'optional';
  }
  const [patients, users, prescriptions, drugs] = await Promise.all([
    prisma.patient.count().catch(() => 0),
    prisma.user.count().catch(() => 0),
    prisma.prescription.count().catch(() => 0),
    prisma.drug.count({ where: { organizationId: null } }).catch(() => 0),
  ]);
  let integrations: Record<string, boolean> | null = null;
  try {
    const platformId = await getPlatformOrgId();
    if (platformId) {
      const s = await getIntegrationSettings(platformId);
      integrations = {
        sms: s.sms.configured,
        email: s.email.configured,
        payment: s.payment.configured,
        storage: storageUsableHere(s.storage),
        push: s.push.configured,
        bkash: s.bkash.configured,
        nagad: s.nagad.configured,
        rocket: s.rocket?.configured ?? false,
        jitsiJwt: jitsiJwtConfigured(),
      };
    }
  } catch {
    integrations = null;
  }
  if (integrations && integrations.jitsiJwt === undefined) {
    integrations.jitsiJwt = jitsiJwtConfigured();
  }
  return {
    ok: db === 'up',
    service: 'connected-care-api',
    db,
    redis,
    version: 'v1',
    // Which revision is actually serving. Vercel injects VERCEL_GIT_COMMIT_SHA
    // at build time; without it a release could only be confirmed by observing
    // a behaviour change, which says nothing about the commits in between.
    // Seven characters: enough to match a commit, not enough to be a fingerprint
    // worth hiding.
    revision: (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT_SHA ?? 'unknown').slice(0, 7),
    uptimeSec: Math.floor(process.uptime()),
    counts: { patients, users, prescriptions, drugs },
    catalog: { connected: drugs > 0, globalCount: drugs },
    integrations,
    security: assessProductionSecurity(),
  };
});

await app.register(
  async (api) => {
    await api.register(rateLimit, {
      global: true,
      max: 200,
      timeWindow: '1 minute',
    });
    await authRoutes(api);

    api.get('/auth/me', { preHandler: requireAuth }, async (request) => {
      const user = await prisma.user.findUnique({
        where: { id: request.user.sub },
        include: { organization: true, assistantProfile: { include: { context: true } } },
      });
      if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
      return { user: userPayload(user, { name: user.organization.name, slug: user.organization.slug }) };
    });

    await cmsRoutes(api);
    await patientRoutes(api);
    await queueRoutes(api);
    await checkinRoutes(api);
    await reportExtractionRoutes(api);
    await labRoutes(api);
    await labQcRoutes(api);
    await billingRoutes(api);
    await appointmentRoutes(api);
    await reviewRoutes(api);
    await intakeRoutes(api);
    await meRoutes(api);
    await patientHealthRoutes(api);
    await availabilityRoutes(api);
    await doctorChamberRoutes(api);
    await assistantRoutes(api);
    await dashboardRoutes(api);
    await notificationRoutes(api);
    await drugRoutes(api);
    await aiRoutes(api);
    await adminMgmtRoutes(api);
    await prescriptionRoutes(api);
    await paymentRoutes(api);
    await platformRoutes(api);
    await orgRoutes(api);
    await hospitalRoutes(api);
    await roleRoutes(api);
    await integrationRoutes(api);
    await deskRoutes(api);
    await messageRoutes(api);
    await pushRoutes(api);
    await clinicalDocsRoutes(api);
    await recordShareRoutes(api);
    await searchRoutes(api);
    await bloodSupportRoutes(api);
    await labOrderRoutes(api);
    await inventoryRoutes(api);
    await equipmentRoutes(api);
    await workOrderRoutes(api);
    await incidentRoutes(api);
    await imagingRoutes(api);
    await ledgerRoutes(api);
    await hrRoutes(api);
    await hrLoanRoutes(api);
    await hrRosterRoutes(api);
    await bloodBankRoutes(api);
    await bloodColdChainRoutes(api);
    await outboxRoutes(api);
    await branchRoutes(api);
    await interopRoutes(api);
    await fhirRoutes(api);
    await theatreRoutes(api);
    await observationRoutes(api);
    await clinicalNoteRoutes(api);
    await cashierRoutes(api);
    await patientMergeRoutes(api);
    await procurementRoutes(api);
    await pharmacyRoutes(api);
    await vaccinationRoutes(api);
    await cronRoutes(api);

    await queueSocketRoutes(api);
  },
  { prefix: '/api/v1' },
);

const REMINDER_INTERVAL_MS = 30 * 60 * 1000;
const runReminderJobs = () => {
  runAppointmentReminders().catch((err) => app.log.error(err, 'appointment reminder job failed'));
  runMedicineReminders().catch((err) => app.log.error(err, 'medicine reminder job failed'));
  shouldRunScheduledBackup()
    .then((due) => {
      if (due) return runPlatformBackup({ source: 'scheduled', triggeredByName: 'System cron' });
    })
    .catch((err) => app.log.error(err, 'scheduled backup job failed'));
};
// On Vercel (serverless) there is no long-lived process: don't bind a port, and
// don't run in-process cron (use Vercel Cron hitting an endpoint instead). The app
// is exported and driven by the serverless handler in `api/index.ts`.
const SERVERLESS = !!process.env.VERCEL;

if (!SERVERLESS) {
  setInterval(runReminderJobs, REMINDER_INTERVAL_MS);
  void runReminderJobs();

  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' });
    console.log(`API listening on http://localhost:${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

export { app };
