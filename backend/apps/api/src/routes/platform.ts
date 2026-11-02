import type { FastifyInstance } from 'fastify';
import { ZipArchive } from 'archiver';
import { prisma, UserRole } from '@connected-care/db';
import { loadEnv, planCreateSchema } from '@connected-care/backend-shared';
import { z } from 'zod';
import { requirePermission } from '../plugins/permissions.js';
import { adminResetUserPassword, buildPasswordFields } from '../services/auth.js';
import { sslCommerzConfigured } from '../services/sslcommerz.js';
import { runPlatformBackup } from '../services/backups.js';
import { notifyUser } from '../services/push.js';
import { assertBackendIpAllowlist } from '../lib/ip-allowlist.js';
import { deleteOrganization } from '../lib/organization.js';
import { paymentReceiptHtml } from '../lib/receipt-html.js';
import { importDrugsFromCsv } from '../services/import-drugs-csv.js';
import { getPlatformOrgId } from '../services/integrations.js';
import { parsePagination, paginatedResponse } from '../lib/pagination.js';

// Backend console = platform OWNER only. The `backend_admin` role is the owner;
// the platform-staff `admin` role is intentionally excluded here (it uses /admin/*).
// Backend console = platform OWNER only. platform:administer is held by the
// backend_admin identity preset and the System Owner job role, and by nothing
// else — the platform-staff `admin` role is still excluded on purpose, it uses
// /admin/*. The IP allowlist stays alongside: it is a network control, not an
// authority, and a permission cannot replace it.
const platformGuard = [requirePermission('platform:administer'), assertBackendIpAllowlist];

export async function platformRoutes(app: FastifyInstance) {
  app.get('/platform/overview', { preHandler: platformGuard }, async () => {
    const [orgs, users, payments, logins] = await Promise.all([
      prisma.organization.count(),
      prisma.user.count(),
      prisma.payment.count({ where: { status: 'success' } }),
      prisma.loginLog.count({ where: { success: true } }),
    ]);
    return { organizations: orgs, users, successfulPayments: payments, logins };
  });

  app.get('/platform/organizations', { preHandler: platformGuard }, async () => {
    const orgs = await prisma.organization.findMany({
      include: {
        subscription: { include: { plan: true } },
        _count: { select: { users: true, patients: true, chambers: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return orgs.map((o) => ({
      id: o.id,
      slug: o.slug,
      name: o.name,
      supportPhone: o.supportPhone,
      counts: o._count,
      subscription: o.subscription
        ? {
            planId: o.subscription.planId,
            status: o.subscription.status,
            plan: o.subscription.plan.name,
            renewsAt: o.subscription.renewsAt?.toISOString() ?? null,
            note: o.subscription.note ?? null,
          }
        : null,
      createdAt: o.createdAt.toISOString(),
    }));
  });

  /** Drill-down for one organization: its doctors (with each one's subscription, chambers
   *  and assistants) plus the org's full assistant roster. Lets the platform owner monitor
   *  and control each clinic separately. */
  app.get('/platform/organizations/:id', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const org = await prisma.organization.findUnique({
      where: { id },
      include: {
        subscription: { include: { plan: true } },
        _count: { select: { patients: true, chambers: true } },
      },
    });
    if (!org) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Organization not found' } });

    const doctorUsers = await prisma.user.findMany({
      where: { organizationId: id, role: UserRole.doctor },
      include: {
        doctorProfile: {
          include: {
            subscription: { include: { plan: { select: { name: true } } } },
            chambers: { select: { id: true, name: true } },
            assistantLinks: {
              include: { assistant: { include: { user: { select: { id: true, name: true, phone: true, active: true } } } } },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const assistantUsers = await prisma.user.findMany({
      where: { organizationId: id, role: UserRole.assistant },
      include: {
        assistantProfile: {
          include: { links: { include: { doctor: { include: { user: { select: { name: true } } } } } } },
        },
      },
      orderBy: { name: 'asc' },
    });

    return {
      org: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        kind: org.kind,
        supportPhone: org.supportPhone,
        seatLimit: org.seatLimit,
        pricePerSeatBdt: org.pricePerSeatBdt,
        counts: {
          ...org._count,
          doctors: doctorUsers.length,
          activeDoctors: doctorUsers.filter((u) => u.active).length,
          assistants: assistantUsers.length,
        },
        subscription: org.subscription
          ? {
              planId: org.subscription.planId,
              plan: org.subscription.plan.name,
              status: org.subscription.status,
              renewsAt: org.subscription.renewsAt?.toISOString() ?? null,
              note: org.subscription.note ?? null,
            }
          : null,
      },
      doctors: doctorUsers.map((u) => ({
        userId: u.id,
        doctorId: u.doctorProfile?.id ?? null,
        name: u.name,
        phone: u.phone,
        email: u.email,
        active: u.active,
        spec: u.doctorProfile?.spec ?? '',
        bmdc: u.doctorProfile?.bmdc ?? null,
        chambers: u.doctorProfile?.chambers ?? [],
        subscription: u.doctorProfile?.subscription
          ? { status: u.doctorProfile.subscription.status, plan: u.doctorProfile.subscription.plan?.name ?? null }
          : null,
        assistants: (u.doctorProfile?.assistantLinks ?? []).map((l) => ({
          id: l.assistant.user.id,
          name: l.assistant.user.name,
          phone: l.assistant.user.phone,
          active: l.assistant.user.active,
          status: l.status,
        })),
      })),
      assistants: assistantUsers.map((u) => ({
        userId: u.id,
        name: u.name,
        phone: u.phone,
        active: u.active,
        doctors: (u.assistantProfile?.links ?? []).map((l) => l.doctor.user.name),
      })),
    };
  });

  app.post('/platform/organizations', { preHandler: platformGuard }, async (request, reply) => {
    const body = z
      .object({
        name: z.string().trim().min(2),
        slug: z.string().trim().optional(),
        supportPhone: z.string().trim().optional(),
        seatLimit: z.number().int().min(1).max(1000).optional(),
        pricePerSeatBdt: z.number().int().min(0).optional(),
        // Owner login provisioned with the clinic so it can sign in immediately.
        owner: z.object({
          name: z.string().trim().min(2),
          phone: z.string().trim().min(6),
          password: z.string().min(6),
          email: z.string().email().optional(),
        }),
      })
      .parse(request.body);

    const slug =
      body.slug?.trim() ||
      body.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    if (await prisma.organization.findUnique({ where: { slug } })) {
      return reply.status(409).send({ error: { code: 'DUPLICATE', message: 'An organization with this slug already exists' } });
    }

    const plan = await prisma.subscriptionPlan.findFirst({ where: { active: true }, orderBy: { priceBdt: 'asc' } });
    const pwd = await buildPasswordFields(body.owner.password);

    const org = await prisma.organization.create({
      data: {
        name: body.name,
        slug,
        kind: 'org',
        supportPhone: body.supportPhone,
        ...(body.seatLimit !== undefined && { seatLimit: body.seatLimit }),
        ...(body.pricePerSeatBdt !== undefined && { pricePerSeatBdt: body.pricePerSeatBdt }),
        ...(plan && {
          subscription: { create: { planId: plan.id, status: 'trialing' } },
        }),
        users: {
          create: {
            phone: body.owner.phone,
            email: body.owner.email,
            ...pwd,
            role: UserRole.org_owner,
            name: body.owner.name,
          },
        },
      },
      include: { users: { where: { role: UserRole.org_owner }, select: { id: true, phone: true, name: true } } },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: org.id,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: request.user.role,
        action: 'platform.org.create',
        target: org.id,
        detail: `${org.name} · owner ${body.owner.phone}`,
      },
    });

    return reply.status(201).send({
      id: org.id,
      name: org.name,
      slug: org.slug,
      seatLimit: org.seatLimit,
      pricePerSeatBdt: org.pricePerSeatBdt,
      owner: org.users[0] ?? null,
    });
  });

  app.patch('/platform/organizations/:id', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { name?: string; slug?: string; supportPhone?: string };
    const existing = await prisma.organization.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Organization not found' } });
    if (body.slug && body.slug !== existing.slug) {
      const slugTaken = await prisma.organization.findUnique({ where: { slug: body.slug } });
      if (slugTaken) return reply.status(409).send({ error: { code: 'DUPLICATE', message: 'Slug already in use' } });
    }
    const org = await prisma.organization.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.slug !== undefined && { slug: body.slug }),
        ...(body.supportPhone !== undefined && { supportPhone: body.supportPhone }),
      },
    });
    // Not the whole row: its settings carry the clinic's own credentials.
    return { id: org.id, slug: org.slug, name: org.name, supportPhone: org.supportPhone, timezone: org.timezone };
  });

  app.get('/platform/messages', { preHandler: platformGuard }, async () => {
    const rows = await prisma.directMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        patient: { select: { id: true, name: true, phone: true, organizationId: true } },
        organization: { select: { id: true, name: true, slug: true } },
      },
    });
    const seen = new Set<string>();
    const threads: Array<{
      organizationId: string;
      organizationName: string;
      patientId: string;
      patientName: string;
      patientPhone: string;
      lastMessage: string;
      lastAt: string;
      lastSenderRole: string;
      lastSenderName: string;
    }> = [];
    for (const m of rows) {
      const key = `${m.organizationId}:${m.patientId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      threads.push({
        organizationId: m.organizationId,
        organizationName: m.organization.name,
        patientId: m.patientId,
        patientName: m.patient.name,
        patientPhone: m.patient.phone,
        lastMessage: m.body,
        lastAt: m.createdAt.toISOString(),
        lastSenderRole: m.senderRole,
        lastSenderName: m.senderName,
      });
      if (threads.length >= 80) break;
    }
    return threads;
  });

  app.get('/platform/messages/:organizationId/:patientId', { preHandler: platformGuard }, async (request, reply) => {
    const { organizationId, patientId } = request.params as { organizationId: string; patientId: string };
    const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId } });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Thread not found' } });
    const rows = await prisma.directMessage.findMany({
      where: { organizationId, patientId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    return rows.map((m) => ({
      id: m.id,
      body: m.body,
      senderName: m.senderName,
      senderRole: m.senderRole,
      at: m.createdAt.toISOString(),
    }));
  });

  app.post('/platform/messages/:organizationId/:patientId', { preHandler: platformGuard }, async (request, reply) => {
    const { organizationId, patientId } = request.params as { organizationId: string; patientId: string };
    const body = z.object({ body: z.string().min(1).max(2000) }).parse(request.body);
    const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId } });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Thread not found' } });

    const msg = await prisma.directMessage.create({
      data: {
        organizationId,
        patientId,
        senderUserId: request.user.sub,
        senderRole: 'admin',
        senderName: request.user.name,
        body: body.body.trim(),
      },
    });

    const profile = await prisma.patientProfile.findUnique({ where: { patientId } });
    if (profile) {
      const { notifyUser } = await import('../services/push.js');
      await notifyUser(profile.userId, 'message', `Platform support: ${request.user.name}`, body.body.trim().slice(0, 120));
    }

    return { id: msg.id, at: msg.createdAt.toISOString() };
  });

  app.delete('/platform/organizations/:id', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ confirm: z.string() }).parse(request.body);
    const env = loadEnv();
    const org = await prisma.organization.findUnique({ where: { id } });
    if (!org) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Organization not found' } });
    if (org.slug === env.PLATFORM_ORG_SLUG) {
      return reply.status(400).send({ error: { code: 'FORBIDDEN', message: 'Cannot delete the platform organization' } });
    }
    if (body.confirm !== org.slug) {
      return reply.status(400).send({ error: { code: 'CONFIRM_REQUIRED', message: `Send { confirm: "${org.slug}" } to delete` } });
    }
    await deleteOrganization(id);
    return { ok: true, deleted: org.slug };
  });

  /** Full data export — one downloadable JSON snapshot of every major table.
   *  Password hashes and tokens are stripped. */
  app.get('/platform/export/all.json', { preHandler: platformGuard }, async (_request, reply) => {
    const [organizations, users, doctors, patients, chambers, appointments, prescriptions, plans, orgSubs, doctorSubs, auditLogs] =
      await Promise.all([
        prisma.organization.findMany(),
        prisma.user.findMany({ select: { id: true, name: true, phone: true, email: true, role: true, active: true, organizationId: true, createdAt: true } }),
        prisma.doctorProfile.findMany(),
        prisma.patient.findMany(),
        prisma.chamber.findMany(),
        prisma.appointment.findMany(),
        prisma.prescription.findMany(),
        prisma.subscriptionPlan.findMany(),
        prisma.organizationSubscription.findMany(),
        prisma.doctorSubscription.findMany(),
        prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 5000 }),
      ]);
    const snapshot = {
      exportedAt: new Date().toISOString(),
      counts: {
        organizations: organizations.length,
        users: users.length,
        doctors: doctors.length,
        patients: patients.length,
        appointments: appointments.length,
        prescriptions: prescriptions.length,
      },
      organizations,
      users,
      doctors,
      patients,
      chambers,
      appointments,
      prescriptions,
      subscriptionPlans: plans,
      organizationSubscriptions: orgSubs,
      doctorSubscriptions: doctorSubs,
      auditLogs,
    };
    const date = new Date().toISOString().slice(0, 10);
    return reply
      .header('Content-Type', 'application/json; charset=utf-8')
      .header('Content-Disposition', `attachment; filename=connected-care-export-${date}.json`)
      .send(JSON.stringify(snapshot, null, 2));
  });

  /** Full PostgreSQL dump (pg_dump plain SQL) for a true backup/restore.
   *  Tries the host `pg_dump`; if it's missing or a version mismatch (common in dev
   *  where the host client is older than the server), falls back to running pg_dump
   *  inside the postgres container (PGDUMP_DOCKER_CONTAINER, default backend-postgres-1). */
  app.get('/platform/export/database.sql', { preHandler: platformGuard }, async (_request, reply) => {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const execFileAsync = promisify(execFile);
    const env = loadEnv();
    const dbUrl = env.DATABASE_URL;
    if (!dbUrl) return reply.status(500).send({ error: { code: 'NO_DB_URL', message: 'DATABASE_URL not configured' } });
    const opts = { maxBuffer: 1024 * 1024 * 512 } as const;
    // --clean --if-exists makes the dump self-restoring: it drops+recreates objects,
    // so importing it onto an existing database doesn't collide.
    const args = ['--no-owner', '--no-privileges', '--clean', '--if-exists', '--format=plain'];

    let sql: string | null = null;
    let lastErr = '';
    // 1) Host pg_dump.
    try {
      const { stdout } = await execFileAsync('pg_dump', [dbUrl, ...args], opts);
      sql = stdout;
    } catch (err) {
      lastErr = (err as Error).message;
    }
    // 2) Docker fallback — pg_dump inside the postgres container (matching server version).
    if (sql === null) {
      try {
        const u = new URL(dbUrl);
        const container = process.env.PGDUMP_DOCKER_CONTAINER || 'backend-postgres-1';
        const dbName = u.pathname.replace(/^\//, '');
        const { stdout } = await execFileAsync(
          'docker',
          ['exec', '-e', `PGPASSWORD=${decodeURIComponent(u.password)}`, container, 'pg_dump', '-U', decodeURIComponent(u.username), ...args, dbName],
          opts,
        );
        sql = stdout;
      } catch (err) {
        lastErr = `${lastErr} | docker fallback: ${(err as Error).message}`;
      }
    }
    if (sql === null) {
      return reply.status(500).send({
        error: { code: 'PG_DUMP_FAILED', message: `pg_dump unavailable. Install the postgresql client matching the server, or run via docker. ${lastErr}` },
      });
    }
    const date = new Date().toISOString().slice(0, 10);
    return reply
      .header('Content-Type', 'application/sql; charset=utf-8')
      .header('Content-Disposition', `attachment; filename=connected-care-db-${date}.sql`)
      .send(sql);
  });

  /** Bundle every stored medical file (MRI/X-ray/CT/lab report uploads) into one ZIP,
   *  grouped patients/<patient>/<type>/<file>. Streams; skips files missing from storage. */
  app.get('/platform/export/files.zip', { preHandler: platformGuard }, async (_request, reply) => {
    const { readUpload } = await import('../services/storage.js');
    const uploads = await prisma.reportUpload.findMany({
      include: { patient: { select: { name: true, id: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const date = new Date().toISOString().slice(0, 10);

    const archive = new ZipArchive({ zlib: { level: 6 } });
    const chunks: Buffer[] = [];
    archive.on('warning', () => undefined);
    archive.on('data', (c: Buffer) => chunks.push(c));
    const finished = new Promise<void>((resolve, reject) => {
      archive.on('end', () => resolve());
      archive.on('error', (e) => reject(e));
    });

    const sanitize = (s: string) => s.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80) || 'unknown';
    let added = 0;
    for (const u of uploads) {
      try {
        const buf = await readUpload(u.storageKey);
        const base = u.storageKey.split('/').pop() || `${u.id}`;
        const folder = `patients/${sanitize(u.patient.name)}-${u.patient.id.slice(-6)}/${sanitize(u.type)}`;
        archive.append(buf, { name: `${folder}/${sanitize(base)}` });
        added += 1;
      } catch {
        /* file missing in storage — skip */
      }
    }
    if (added === 0) {
      archive.append('No medical files have been uploaded yet.\n', { name: 'README.txt' });
    }
    await archive.finalize();
    await finished;
    return reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename=connected-care-files-${date}.zip`)
      .send(Buffer.concat(chunks));
  });

  // ----------------------------------------------------------- SMS templates
  app.get('/platform/sms-templates', { preHandler: platformGuard }, async () => {
    const { listSmsTemplates } = await import('../services/sms-templates.js');
    return listSmsTemplates();
  });

  app.put('/platform/sms-templates/:key', { preHandler: platformGuard }, async (request, reply) => {
    const { key } = request.params as { key: string };
    const body = z.object({ body: z.string().max(640) }).parse(request.body);
    const { SMS_TEMPLATES, saveSmsTemplate } = await import('../services/sms-templates.js');
    if (!(key in SMS_TEMPLATES)) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Unknown template' } });
    }
    await saveSmsTemplate(key as keyof typeof SMS_TEMPLATES, body.body);
    return { ok: true };
  });

  /** DESTRUCTIVE restore — load a previously exported SQL dump back into the database.
   *  Upload the .sql file as multipart `file`; confirm with header `x-confirm-restore: RESTORE`.
   *  Runs psql (host, with docker fallback). The dump is generated with --clean --if-exists,
   *  so it drops and recreates objects. Everything currently in the database is overwritten. */
  app.post('/platform/import/database', { preHandler: platformGuard }, async (request, reply) => {
    if (request.headers['x-confirm-restore'] !== 'RESTORE') {
      return reply.status(400).send({ error: { code: 'CONFIRM_REQUIRED', message: 'Send header x-confirm-restore: RESTORE to proceed' } });
    }
    const data = await request.file();
    if (!data) return reply.status(400).send({ error: { code: 'NO_FILE', message: 'Upload a .sql dump as "file"' } });
    const sqlBuffer = await data.toBuffer();
    if (sqlBuffer.length === 0) return reply.status(400).send({ error: { code: 'EMPTY', message: 'Uploaded file is empty' } });

    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const fs = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');
    const execFileAsync = promisify(execFile);
    const dbUrl = loadEnv().DATABASE_URL;
    if (!dbUrl) return reply.status(500).send({ error: { code: 'NO_DB_URL', message: 'DATABASE_URL not configured' } });

    const tmp = path.join(os.tmpdir(), `cc-restore-${Date.now()}.sql`);
    await fs.writeFile(tmp, sqlBuffer);
    const opts = { maxBuffer: 1024 * 1024 * 512 } as const;
    let ok = false;
    let lastErr = '';
    // 1) Host psql.
    try {
      await execFileAsync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-f', tmp], opts);
      ok = true;
    } catch (err) {
      lastErr = (err as Error).message;
    }
    // 2) Docker fallback — copy the file into the postgres container and run psql there.
    if (!ok) {
      try {
        const u = new URL(dbUrl);
        const container = process.env.PGDUMP_DOCKER_CONTAINER || 'backend-postgres-1';
        const dbName = u.pathname.replace(/^\//, '');
        const inner = `/tmp/cc-restore-${Date.now()}.sql`;
        await execFileAsync('docker', ['cp', tmp, `${container}:${inner}`], opts);
        await execFileAsync(
          'docker',
          ['exec', '-e', `PGPASSWORD=${decodeURIComponent(u.password)}`, container, 'psql', '-U', decodeURIComponent(u.username), '-v', 'ON_ERROR_STOP=1', '-f', inner, dbName],
          opts,
        );
        await execFileAsync('docker', ['exec', container, 'rm', '-f', inner]).catch(() => undefined);
        ok = true;
      } catch (err) {
        lastErr = `${lastErr} | docker fallback: ${(err as Error).message}`;
      }
    }
    await fs.unlink(tmp).catch(() => undefined);

    if (!ok) {
      return reply.status(500).send({ error: { code: 'RESTORE_FAILED', message: `Restore failed. ${lastErr.slice(0, 400)}` } });
    }
    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: request.user.role,
        action: 'platform.database.restore',
        target: 'database',
        detail: `Restored ${(sqlBuffer.length / 1024).toFixed(0)} KB SQL dump`,
      },
    }).catch(() => undefined);
    return reply.send({ ok: true, restoredBytes: sqlBuffer.length });
  });

  /** DESTRUCTIVE factory reset — deletes ALL tenant data. The platform organization,
   *  its admin users, and subscription plans are preserved so the operator stays logged
   *  in. Requires body { confirm: "RESET" }. */
  app.post('/platform/reset', { preHandler: platformGuard }, async (request, reply) => {
    const body = z.object({ confirm: z.string() }).parse(request.body);
    if (body.confirm !== 'RESET') {
      return reply.status(400).send({ error: { code: 'CONFIRM_REQUIRED', message: 'Send { confirm: "RESET" } to wipe all data' } });
    }
    const env = loadEnv();
    const platform = await prisma.organization.findUnique({ where: { slug: env.PLATFORM_ORG_SLUG } });

    // Deleting non-platform organizations cascades all of their tenant data
    // (users, doctors, patients, appointments, prescriptions, subscriptions, …).
    const removed = await prisma.organization.deleteMany({ where: { slug: { not: env.PLATFORM_ORG_SLUG } } });

    // Clear platform-level logs/snapshots for a clean slate (keep admin users + plans).
    await prisma.auditLog.deleteMany({}).catch(() => undefined);
    await prisma.backupRun.deleteMany({}).catch(() => undefined);

    await prisma.auditLog.create({
      data: {
        organizationId: platform?.id ?? request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: 'admin',
        action: 'platform.reset',
        detail: `Wiped ${removed.count} organization(s) and all tenant data`,
      },
    }).catch(() => undefined);

    return { ok: true, organizationsRemoved: removed.count };
  });

  app.patch('/platform/organizations/:id/subscription', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { planId?: string; status?: string; renewsAt?: string | null; note?: string | null };
    const org = await prisma.organization.findUnique({ where: { id } });
    if (!org) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Organization not found' } });
    if (body.planId) {
      const plan = await prisma.subscriptionPlan.findUnique({ where: { id: body.planId } });
      if (!plan) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Plan not found' } });
    }
    const prev = await prisma.organizationSubscription.findUnique({
      where: { organizationId: id },
      include: { plan: { select: { name: true } } },
    });
    const data = {
      ...(body.planId !== undefined && { planId: body.planId }),
      ...(body.status !== undefined && { status: body.status }),
      ...(body.renewsAt !== undefined && { renewsAt: body.renewsAt ? new Date(body.renewsAt) : null }),
      ...(body.note !== undefined && { note: body.note || null }),
      updatedById: request.user.sub,
    };
    const sub = await prisma.organizationSubscription.upsert({
      where: { organizationId: id },
      create: {
        organizationId: id,
        planId: body.planId ?? (await prisma.subscriptionPlan.findFirst({ where: { active: true }, orderBy: { priceBdt: 'asc' } }))!.id,
        status: body.status ?? 'trialing',
        note: body.note || null,
        updatedById: request.user.sub,
        ...(body.renewsAt !== undefined && { renewsAt: body.renewsAt ? new Date(body.renewsAt) : null }),
      },
      update: data,
    });

    // Audit the manual override so offline payments / suspensions are traceable.
    const newPlan = body.planId ? await prisma.subscriptionPlan.findUnique({ where: { id: body.planId }, select: { name: true } }) : prev?.plan;
    await prisma.auditLog.create({
      data: {
        organizationId: id,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Platform admin',
        actorRole: 'admin',
        action: 'subscription.override',
        target: org.name,
        detail: [
          `${prev?.status ?? 'none'} → ${sub.status}`,
          newPlan?.name ? `plan: ${newPlan.name}` : null,
          sub.renewsAt ? `renews: ${sub.renewsAt.toISOString().slice(0, 10)}` : null,
          body.note ? `note: ${body.note}` : null,
        ].filter(Boolean).join(' · '),
      },
    });

    return sub;
  });

  // All doctors across every org, with their per-doctor subscription — for the owner to
  // grant/revoke individual (solo) doctor access.
  app.get('/platform/doctors', { preHandler: platformGuard }, async () => {
    const doctors = await prisma.doctorProfile.findMany({
      include: {
        user: { include: { organization: { select: { name: true, kind: true } } } },
        subscription: { include: { plan: { select: { name: true } } } },
      },
      orderBy: { user: { createdAt: 'desc' } },
    });
    return doctors.map((d) => ({
      id: d.id,
      name: d.user.name,
      phone: d.user.phone,
      spec: d.spec,
      active: d.user.active,
      orgName: d.user.organization.name,
      orgKind: d.user.organization.kind,
      subscription: d.subscription
        ? {
            status: d.subscription.status,
            planId: d.subscription.planId,
            plan: d.subscription.plan?.name ?? null,
            renewsAt: d.subscription.renewsAt?.toISOString() ?? null,
            note: d.subscription.note ?? null,
          }
        : null,
    }));
  });

  // Owner grants/revokes a single doctor's subscription (offline pay, comp, suspend).
  app.patch('/platform/doctors/:id/subscription', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { planId?: string | null; status?: string; renewsAt?: string | null; note?: string | null };
    const doctor = await prisma.doctorProfile.findUnique({ where: { id }, include: { user: { select: { name: true, organizationId: true } } } });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found' } });
    if (body.planId) {
      const plan = await prisma.subscriptionPlan.findUnique({ where: { id: body.planId } });
      if (!plan) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Plan not found' } });
    }
    const prev = await prisma.doctorSubscription.findUnique({ where: { doctorId: id }, include: { plan: { select: { name: true } } } });
    const data = {
      ...(body.planId !== undefined && { planId: body.planId || null }),
      ...(body.status !== undefined && { status: body.status }),
      ...(body.renewsAt !== undefined && { renewsAt: body.renewsAt ? new Date(body.renewsAt) : null }),
      ...(body.note !== undefined && { note: body.note || null }),
      updatedById: request.user.sub,
    };
    const sub = await prisma.doctorSubscription.upsert({
      where: { doctorId: id },
      create: {
        doctorId: id,
        planId: body.planId || null,
        status: body.status ?? 'trialing',
        note: body.note || null,
        updatedById: request.user.sub,
        ...(body.renewsAt !== undefined && { renewsAt: body.renewsAt ? new Date(body.renewsAt) : null }),
      },
      update: data,
    });
    const newPlan = body.planId ? await prisma.subscriptionPlan.findUnique({ where: { id: body.planId }, select: { name: true } }) : prev?.plan;
    await prisma.auditLog.create({
      data: {
        organizationId: doctor.user.organizationId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Platform owner',
        actorRole: 'backend_admin',
        action: 'doctor.subscription.override',
        target: doctor.user.name,
        detail: [
          `${prev?.status ?? 'none'} → ${sub.status}`,
          newPlan?.name ? `plan: ${newPlan.name}` : null,
          sub.renewsAt ? `renews: ${sub.renewsAt.toISOString().slice(0, 10)}` : null,
          body.note ? `note: ${body.note}` : null,
        ].filter(Boolean).join(' · '),
      },
    });
    return sub;
  });

  app.get('/platform/users', { preHandler: platformGuard }, async () => {
    const users = await prisma.user.findMany({
      include: { organization: { select: { name: true, slug: true, kind: true } } },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      phone: u.phone,
      email: u.email,
      role: u.role,
      active: u.active,
      organizationName: u.organization.name,
      organizationSlug: u.organization.slug,
      organizationKind: u.organization.kind,
      createdAt: u.createdAt.toISOString(),
    }));
  });

  app.post('/platform/staff', { preHandler: platformGuard }, async (request, reply) => {
    const body = z
      .object({
        name: z.string().trim().min(2),
        phone: z.string().trim().min(10),
        email: z.string().email().optional(),
        password: z.string().min(6),
        role: z.enum(['admin', 'backend_admin']).default('admin'),
      })
      .parse(request.body);

    const platformOrgId = await getPlatformOrgId();
    if (!platformOrgId) {
      return reply.status(500).send({ error: { code: 'CONFIG', message: 'Platform organization not configured' } });
    }

    const phone = body.phone.replace(/\s/g, '');
    const existing = await prisma.user.findFirst({
      where: { organizationId: platformOrgId, phone, role: body.role },
    });
    if (existing) {
      return reply.status(409).send({ error: { code: 'DUPLICATE', message: 'A user with this phone and role already exists' } });
    }

    const pwd = await buildPasswordFields(body.password);
    const user = await prisma.user.create({
      data: {
        organizationId: platformOrgId,
        phone,
        ...pwd,
        role: body.role,
        name: body.name,
        email: body.email,
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: platformOrgId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Platform owner',
        actorRole: 'backend_admin',
        action: 'staff.created',
        target: user.id,
        detail: `${body.role}: ${user.name} (${phone})`,
      },
    });

    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      active: user.active,
    };
  });

  app.get('/platform/patients', { preHandler: platformGuard }, async (request) => {
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string });
    const q = (request.query as { q?: string }).q?.trim();
    const organizationId = (request.query as { organizationId?: string }).organizationId?.trim();
    const where = {
      ...(organizationId ? { organizationId } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { id: { contains: q, mode: 'insensitive' as const } },
              { phone: { contains: q.replace(/\s/g, '') } },
            ],
          }
        : {}),
    };
    const [patients, total] = await Promise.all([
      prisma.patient.findMany({
        where,
        include: { organization: { select: { id: true, name: true, slug: true } } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.patient.count({ where }),
    ]);
    const items = patients.map((p) => ({
      id: p.id,
      name: p.name,
      nameBn: p.nameBn,
      init: p.init,
      age: p.age,
      sex: p.sex,
      blood: p.blood,
      phone: p.phone,
      organizationId: p.organizationId,
      organizationName: p.organization.name,
      organizationSlug: p.organization.slug,
      createdAt: p.createdAt.toISOString(),
    }));
    return paginatedResponse(items, total, limit, offset);
  });

  app.get('/platform/prescriptions', { preHandler: platformGuard }, async (request) => {
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string });
    const organizationId = (request.query as { organizationId?: string }).organizationId?.trim();
    const where = organizationId ? { patient: { organizationId } } : {};
    const [rx, total] = await Promise.all([
      prisma.prescription.findMany({
        where,
        include: {
          patient: {
            select: {
              id: true,
              name: true,
              organizationId: true,
              organization: { select: { name: true, slug: true } },
            },
          },
          lines: true,
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.prescription.count({ where }),
    ]);
    const doctorIds = [...new Set(rx.map((p) => p.doctorId))];
    const doctors = await prisma.doctorProfile.findMany({
      where: { id: { in: doctorIds } },
      include: { user: { select: { name: true } } },
    });
    const doctorById = new Map(doctors.map((d) => [d.id, d.user.name]));
    const items = rx.map((p) => ({
      id: p.id,
      patientId: p.patientId,
      patientName: p.patient.name,
      organizationId: p.patient.organizationId,
      organizationName: p.patient.organization.name,
      organizationSlug: p.patient.organization.slug,
      doctorId: p.doctorId,
      doctorName: doctorById.get(p.doctorId) ?? null,
      dx: p.dx,
      status: p.status,
      shareToken: p.shareToken,
      issuedAt: p.issuedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      lineCount: p.lines.length,
    }));
    return paginatedResponse(items, total, limit, offset);
  });

  app.get('/platform/reports', { preHandler: platformGuard }, async (request) => {
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string });
    const organizationId = (request.query as { organizationId?: string }).organizationId?.trim();
    const where = organizationId ? { patient: { organizationId } } : {};
    const [reports, total] = await Promise.all([
      prisma.reportUpload.findMany({
        where,
        include: {
          patient: {
            select: {
              id: true,
              name: true,
              organizationId: true,
              organization: { select: { name: true, slug: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.reportUpload.count({ where }),
    ]);
    const uploaderIds = [...new Set(reports.map((r) => r.uploadedById))];
    const uploaders = await prisma.user.findMany({
      where: { id: { in: uploaderIds } },
      select: { id: true, name: true },
    });
    const uploaderById = new Map(uploaders.map((u) => [u.id, u.name]));
    const items = reports.map((r) => ({
      id: r.id,
      type: r.type,
      labSource: r.labSource,
      patientId: r.patientId,
      patientName: r.patient.name,
      organizationId: r.patient.organizationId,
      organizationName: r.patient.organization.name,
      organizationSlug: r.patient.organization.slug,
      uploadedById: r.uploadedById,
      uploadedByName: uploaderById.get(r.uploadedById) ?? null,
      createdAt: r.createdAt.toISOString(),
      url: `/api/v1/reports/${r.id}/file`,
    }));
    return paginatedResponse(items, total, limit, offset);
  });

  app.get('/platform/export/patients.csv', { preHandler: platformGuard }, async (request, reply) => {
    const organizationId = (request.query as { organizationId?: string }).organizationId?.trim();
    const where = organizationId ? { organizationId } : {};
    const patients = await prisma.patient.findMany({
      where,
      include: { organization: { select: { name: true } } },
      orderBy: { name: 'asc' },
    });
    const header = 'id,name,phone,age,sex,blood,organization\n';
    const rows = patients
      .map(
        (p) =>
          `${p.id},"${p.name.replace(/"/g, '""')}",${p.phone},${p.age},${p.sex},${p.blood},"${p.organization.name.replace(/"/g, '""')}"`,
      )
      .join('\n');
    const date = new Date().toISOString().slice(0, 10);
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename=platform-patients-${date}.csv`)
      .send('\uFEFF' + header + rows);
  });

  app.get('/platform/export/prescriptions.csv', { preHandler: platformGuard }, async (request, reply) => {
    const organizationId = (request.query as { organizationId?: string }).organizationId?.trim();
    const where = organizationId ? { patient: { organizationId } } : {};
    const rx = await prisma.prescription.findMany({
      where,
      include: {
        patient: { select: { name: true, organization: { select: { name: true } } } },
        lines: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });
    const header = 'id,patient,organization,status,dx,lineCount,issuedAt\n';
    const rows = rx
      .map(
        (r) =>
          `${r.id},"${r.patient.name.replace(/"/g, '""')}","${r.patient.organization.name.replace(/"/g, '""')}",${r.status},"${(r.dx ?? '').replace(/"/g, '""')}",${r.lines.length},${r.issuedAt?.toISOString() ?? ''}`,
      )
      .join('\n');
    const date = new Date().toISOString().slice(0, 10);
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename=platform-prescriptions-${date}.csv`)
      .send('\uFEFF' + header + rows);
  });

  app.patch('/platform/users/:id', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as {
      name?: string;
      email?: string | null;
      phone?: string;
      active?: boolean;
      role?: UserRole;
    };
    const user = await prisma.user.findUnique({
      where: { id },
      include: { doctorProfile: true, assistantProfile: true, patientProfile: true },
    });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    if (body.role !== undefined) {
      const platformRoles: UserRole[] = ['admin', 'backend_admin'];
      const clinicalRoles: UserRole[] = ['doctor', 'assistant', 'admin', 'patient'];
      const allowed = platformRoles.includes(user.role) || clinicalRoles.includes(user.role)
        ? [...new Set([...clinicalRoles, ...platformRoles])]
        : clinicalRoles;
      if (!allowed.includes(body.role)) {
        return reply.status(400).send({ error: { code: 'INVALID_ROLE', message: 'Invalid role' } });
      }
      if (user.doctorProfile && body.role !== 'doctor') {
        return reply.status(400).send({ error: { code: 'ROLE_CONFLICT', message: 'User has a doctor profile; role must stay doctor' } });
      }
      if (user.assistantProfile && body.role !== 'assistant') {
        return reply.status(400).send({ error: { code: 'ROLE_CONFLICT', message: 'User has an assistant profile; role must stay assistant' } });
      }
      if (user.patientProfile && body.role !== 'patient') {
        return reply.status(400).send({ error: { code: 'ROLE_CONFLICT', message: 'User has a patient profile; role must stay patient' } });
      }
    }
    if (body.phone !== undefined) {
      const phone = body.phone.replace(/\s/g, '');
      const role = body.role ?? user.role;
      const clash = await prisma.user.findFirst({
        where: {
          organizationId: user.organizationId,
          phone,
          role,
          NOT: { id: user.id },
        },
      });
      if (clash) {
        return reply.status(409).send({ error: { code: 'DUPLICATE', message: 'Another account already uses this phone for this role' } });
      }
    }
    if (body.active === false && user.id === request.user.sub) {
      return reply.status(400).send({ error: { code: 'FORBIDDEN', message: 'Cannot deactivate your own account' } });
    }
    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.email !== undefined && { email: body.email }),
        ...(body.phone !== undefined && { phone: body.phone.replace(/\s/g, '') }),
        ...(body.active !== undefined && { active: body.active }),
        ...(body.role !== undefined && { role: body.role }),
      },
    });
    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      phone: updated.phone,
      role: updated.role,
      active: updated.active,
    };
  });

  app.post('/platform/users/:id/reset-password', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ password: z.string().min(6) }).parse(request.body);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    await adminResetUserPassword(id, body.password);
    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Platform admin',
        actorRole: 'admin',
        action: 'user.password_reset',
        target: id,
        detail: user.name,
      },
    });
    return { ok: true };
  });

  app.delete('/platform/users/:id', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (id === request.user.sub) {
      return reply.status(400).send({ error: { code: 'FORBIDDEN', message: 'Cannot delete your own account' } });
    }
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    await prisma.user.delete({ where: { id } });
    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Platform admin',
        actorRole: 'admin',
        action: 'user.deleted',
        target: id,
        detail: user.name,
      },
    });
    return { ok: true };
  });

  app.post('/platform/payments/:id/refund', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Payment not found' } });
    if (payment.status === 'refunded') return { ok: true, status: 'refunded', message: 'Already refunded' };

    await prisma.payment.update({
      where: { id },
      data: {
        status: 'refunded',
        gatewayPayload: { ...((payment.gatewayPayload as object) ?? {}), refundedAt: new Date().toISOString() },
      },
    });

    if (payment.planId) {
      await prisma.organizationSubscription.updateMany({
        where: { organizationId: payment.organizationId, planId: payment.planId },
        data: { status: 'cancelled' },
      });
    }

    await prisma.auditLog.create({
      data: {
        organizationId: payment.organizationId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Platform admin',
        actorRole: 'admin',
        action: 'payment.refunded',
        target: payment.tranId,
        detail: `৳${payment.amountBdt}`,
      },
    });

    return { ok: true, status: 'refunded', message: 'Payment marked refunded — process gateway refund separately if live' };
  });

  app.get('/platform/payments/:id/receipt', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const payment = await prisma.payment.findUnique({
      where: { id },
      include: { organization: true },
    });
    if (!payment) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Payment not found' } });

    const plan = payment.planId
      ? await prisma.subscriptionPlan.findUnique({ where: { id: payment.planId } })
      : null;
    const paidAt = payment.paidAt ?? payment.createdAt;
    const html = paymentReceiptHtml({
      tranId: payment.tranId,
      orgName: payment.organization.name,
      planName: plan?.name ?? '—',
      status: payment.status,
      paidAt,
      amountBdt: payment.amountBdt,
      gateway: payment.gateway,
    });

    return reply.header('Content-Type', 'text/html; charset=utf-8').send(html);
  });

  // Shared with the web Backend Admin console as a bare array (apiFetch<PaymentRow[]>) --
  // do NOT wrap this in a paginated object, that breaks the web page. `page`/`limit`
  // are optional and backward-compatible: omitted, behavior is identical to before.
  app.get('/platform/payments', { preHandler: platformGuard }, async (request) => {
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string }, 100);
    const payments = await prisma.payment.findMany({
      include: { organization: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    });
    return payments.map((p) => ({
      id: p.id,
      tranId: p.tranId,
      organizationName: p.organization.name,
      organizationId: p.organizationId,
      planId: p.planId,
      amountBdt: p.amountBdt,
      status: p.status,
      gateway: p.gateway,
      valId: p.valId,
      paidAt: p.paidAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    }));
  });

  app.post('/platform/drugs/import', { preHandler: platformGuard }, async (request, reply) => {
    const file = await request.file();
    if (!file) {
      return reply.status(400).send({ error: { code: 'FILE_REQUIRED', message: 'Upload a CSV file as multipart field "file"' } });
    }
    const csvText = (await file.toBuffer()).toString('utf8');
    const result = await importDrugsFromCsv(csvText);

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Platform admin',
        actorRole: request.user.role,
        action: 'drugs.import',
        target: 'global-catalog',
        detail: `Imported ${result.imported} / ${result.parsed} rows`,
      },
    });

    return result;
  });

  app.patch('/platform/drugs/:id', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as Partial<{
      name: string;
      generic: string;
      strength: string;
      form: string;
      manufacturer: string;
      priceBdt: number;
      drugClass: string;
      medicineType: string;
    }>;
    const existing = await prisma.drug.findFirst({ where: { id, organizationId: null } });
    if (!existing) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Global catalog entry not found' } });
    }
    const drug = await prisma.drug.update({ where: { id }, data: body });
    return drug;
  });

  app.get('/platform/login-logs/export.csv', { preHandler: platformGuard }, async (request, reply) => {
    const { phone, limit = '500' } = request.query as { phone?: string; limit?: string };
    const logs = await prisma.loginLog.findMany({
      where: phone ? { phone: { contains: phone.replace(/\D/g, '') } } : undefined,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit) || 500, 2000),
    });
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      'phone,role,success,ip,createdAt',
      ...logs.map((l) =>
        [l.phone, l.role ?? '', String(l.success), l.ip ?? '', l.createdAt.toISOString()]
          .map((c) => esc(String(c)))
          .join(','),
      ),
    ];
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="login-logs.csv"');
    return rows.join('\n');
  });

  // Shared with the web Backend Admin console as a bare array -- do NOT wrap
  // this in a paginated object. page/offset are optional and backward-compatible.
  app.get('/platform/login-logs', { preHandler: platformGuard }, async (request) => {
    const { phone } = request.query as { phone?: string };
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string }, 200);
    const where = phone ? { phone: { contains: phone.replace(/\D/g, '') } } : undefined;
    const logs = await prisma.loginLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, skip: offset });
    return logs.map((l) => ({
      id: l.id,
      phone: l.phone,
      role: l.role,
      success: l.success,
      ip: l.ip,
      createdAt: l.createdAt.toISOString(),
    }));
  });

  app.get('/platform/gateway', { preHandler: platformGuard }, async () => {
    const env = loadEnv();
    return {
      provider: 'SSL Commerz',
      configured: await sslCommerzConfigured(),
      sandbox: env.SSLCOMMERZ_SANDBOX !== 'false',
      storeIdMasked: env.SSLCOMMERZ_STORE_ID ? `••••${env.SSLCOMMERZ_STORE_ID.slice(-4)}` : null,
      docs: 'https://developer.sslcommerz.com/',
    };
  });

  app.get('/platform/plans', { preHandler: platformGuard }, async () => {
    return prisma.subscriptionPlan.findMany({ orderBy: { priceBdt: 'asc' } });
  });

  app.post('/platform/plans', { preHandler: platformGuard }, async (request, reply) => {
    const body = planCreateSchema.parse(request.body);
    const plan = await prisma.subscriptionPlan.create({
      data: {
        name: body.name,
        priceBdt: body.priceBdt,
        features: body.features ?? [],
        active: body.active ?? true,
      },
    });
    return reply.status(201).send(plan);
  });

  app.patch('/platform/plans/:id', { preHandler: platformGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { name?: string; priceBdt?: number; features?: string[]; active?: boolean };
    const existing = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Plan not found' } });
    const plan = await prisma.subscriptionPlan.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.priceBdt !== undefined && { priceBdt: body.priceBdt }),
        ...(body.features !== undefined && { features: body.features }),
        ...(body.active !== undefined && { active: body.active }),
      },
    });
    return plan;
  });

  // Shared with the web Backend Admin console as a bare array -- do NOT wrap
  // this in a paginated object. page/offset are optional and backward-compatible.
  app.get('/platform/backups', { preHandler: platformGuard }, async (request) => {
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string }, 30);
    const runs = await prisma.backupRun.findMany({ orderBy: { createdAt: 'desc' }, take: limit, skip: offset });
    return runs.map((r) => ({
      id: r.id,
      status: r.status,
      source: r.source,
      patientCount: r.patientCount,
      prescriptionCount: r.prescriptionCount,
      userCount: r.userCount,
      auditCount: r.auditCount,
      exportPath: r.exportPath,
      triggeredByName: r.triggeredByName,
      createdAt: r.createdAt.toISOString(),
    }));
  });

  app.post('/platform/notifications/broadcast', { preHandler: platformGuard }, async (request, reply) => {
    const body = z
      .object({
        role: z.enum(['doctor', 'assistant', 'patient', 'admin', 'all']).default('all'),
        title: z.string().min(1).max(200),
        message: z.string().min(1).max(1000),
        organizationId: z.string().optional(),
      })
      .parse(request.body);

    const users = await prisma.user.findMany({
      where: {
        active: true,
        ...(body.role !== 'all' ? { role: body.role as UserRole } : {}),
        ...(body.organizationId ? { organizationId: body.organizationId } : {}),
      },
      select: { id: true },
      take: 5000,
    });

    await Promise.all(
      users.map(async (u) => {
        await prisma.notification.create({
          data: {
            userId: u.id,
            cat: 'broadcast',
            text: body.title,
            meta: body.message,
            unread: true,
          },
        });
        await notifyUser(u.id, 'broadcast', body.title, body.message).catch(() => undefined);
      }),
    );

    return reply.status(201).send({ sent: users.length, role: body.role });
  });

  app.post('/platform/backups/run', { preHandler: platformGuard }, async (request, reply) => {
    const user = await prisma.user.findUnique({ where: { id: request.user.sub } });
    const run = await runPlatformBackup({
      triggeredById: request.user.sub,
      triggeredByName: user?.name ?? 'Platform admin',
      source: 'manual',
    });
    return reply.status(201).send({
      id: run.id,
      status: run.status,
      patientCount: run.patientCount,
      prescriptionCount: run.prescriptionCount,
      userCount: run.userCount,
      auditCount: run.auditCount,
      exportPath: run.exportPath,
      createdAt: run.createdAt.toISOString(),
      exports: {
        patients: '/api/v1/platform/export/patients.csv',
        prescriptions: '/api/v1/platform/export/prescriptions.csv',
        audit: '/api/v1/audit/export.csv',
        loginLogs: '/api/v1/platform/login-logs/export.csv',
      },
    });
  });
}
