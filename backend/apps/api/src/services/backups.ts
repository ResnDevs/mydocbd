import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'fs/promises';
import path from 'path';
import { loadEnv } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';

const execFileAsync = promisify(execFile);

async function tryPgDump(backupDir: string, exportedAt: string): Promise<string | null> {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) return null;
  const sqlName = `backup-${exportedAt.replace(/[:.]/g, '-')}.sql`;
  const sqlPath = path.join(backupDir, sqlName);
  try {
    await execFileAsync('pg_dump', [dbUrl, '--no-owner', '--format=plain', '-f', sqlPath], {
      env: process.env,
      timeout: 120_000,
    });
    return sqlName;
  } catch {
    return null;
  }
}

export async function runPlatformBackup(opts: {
  organizationId?: string | null;
  triggeredById?: string;
  triggeredByName?: string;
  source?: 'manual' | 'scheduled';
}) {
  // This export writes to UPLOAD_DIR and shells out to pg_dump. On Vercel the
  // first is a read-only filesystem whose /tmp vanishes between invocations,
  // and the second does not exist. A run there either crashed into an opaque
  // 500 or, had it reached /tmp, would have been recorded `completed` for a file
  // that was already gone. Refuse with the reason instead. Production's backups
  // are the database provider's: see docs/backup-and-recovery.md.
  if (process.env.VERCEL) {
    throw Object.assign(
      new Error(
        'Application-level backups cannot run on a serverless host: there is no durable disk and no pg_dump. ' +
          'Production relies on the database provider\'s backups — see docs/backup-and-recovery.md.',
      ),
      { statusCode: 503 },
    );
  }

  const orgFilter = opts.organizationId ? { organizationId: opts.organizationId } : {};
  const rxFilter = opts.organizationId ? { patient: { organizationId: opts.organizationId } } : {};
  const [patientCount, prescriptionCount, userCount, auditCount] = await Promise.all([
    prisma.patient.count({ where: orgFilter }),
    prisma.prescription.count({ where: rxFilter }),
    prisma.user.count({ where: orgFilter }),
    prisma.auditLog.count({ where: orgFilter }),
  ]);

  const env = loadEnv();
  const uploadRoot = env.UPLOAD_DIR ?? './uploads';
  const backupDir = path.join(uploadRoot, 'backups');
  await fs.mkdir(backupDir, { recursive: true });

  const reportFilter = opts.organizationId ? { patient: { organizationId: opts.organizationId } } : {};
  const [patients, prescriptions, users, reportUploads] = await Promise.all([
    prisma.patient.findMany({
      where: orgFilter,
      orderBy: { name: 'asc' },
      take: 10_000,
      select: {
        id: true,
        name: true,
        phone: true,
        age: true,
        sex: true,
        blood: true,
        conditions: true,
        allergies: true,
        createdAt: true,
      },
    }),
    prisma.prescription.findMany({
      where: rxFilter,
      orderBy: { createdAt: 'desc' },
      take: 10_000,
      include: {
        lines: true,
        patient: { select: { id: true, name: true } },
      },
    }),
    prisma.user.findMany({
      where: orgFilter,
      orderBy: { name: 'asc' },
      take: 10_000,
      select: { id: true, name: true, phone: true, email: true, role: true, active: true, createdAt: true },
    }),
    prisma.reportUpload.findMany({
      where: reportFilter,
      orderBy: { createdAt: 'desc' },
      take: 10_000,
      select: { id: true, patientId: true, type: true, labSource: true, storageKey: true, createdAt: true },
    }),
  ]);

  const exportedAt = new Date().toISOString();
  const filename = `backup-${exportedAt.replace(/[:.]/g, '-')}.json`;
  const filePath = path.join(backupDir, filename);
  const snapshot = {
    exportedAt,
    organizationId: opts.organizationId ?? null,
    counts: { patientCount, prescriptionCount, userCount, auditCount },
    patients,
    prescriptions,
    users,
    reportUploads,
    note: 'JSON row export — pg_dump SQL saved alongside when pg_dump is available. Copy UPLOAD_DIR/S3 for file blobs.',
  };
  await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2), 'utf8');
  const pgDumpFile = await tryPgDump(backupDir, exportedAt);

  return prisma.backupRun.create({
    data: {
      organizationId: opts.organizationId ?? null,
      triggeredById: opts.triggeredById,
      triggeredByName: opts.triggeredByName,
      status: 'completed',
      patientCount,
      prescriptionCount,
      userCount,
      auditCount,
      source: opts.source ?? 'manual',
      exportPath: pgDumpFile
        ? `${path.relative(uploadRoot, filePath)},${pgDumpFile}`
        : path.relative(uploadRoot, filePath),
    },
  });
}

export async function shouldRunScheduledBackup(): Promise<boolean> {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const recent = await prisma.backupRun.findFirst({
    where: { source: 'scheduled', createdAt: { gte: weekAgo } },
    orderBy: { createdAt: 'desc' },
  });
  return !recent;
}
