import type { FastifyInstance } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requirePermission } from '../plugins/permissions.js';
import { QC_LOOKBACK, westgard, zScore } from '../lib/lab-qc.js';

/**
 * Laboratory quality control: control lots and the runs recorded against them.
 *
 * A lot is control material for one test at one level, with the mean and SD
 * the laboratory established for it. Each run is a measured value, judged when
 * it is recorded against the runs before it on that lot (lib/lab-qc.ts) and
 * stored with its verdict. A verdict is never recomputed: it is what the bench
 * was told at the time, which is why a lot's mean and SD cannot be changed
 * once it has runs -- that would silently rewrite what every past run meant.
 *
 * A rejected run is shown on the worksheet of that test's orders. It does not
 * stop results being entered or verified: whether patient results may be
 * reported while a control is out is the laboratory director's decision, and
 * this records the evidence for it rather than making it.
 */

const READ = requirePermission('labqc:read');
const RECORD = requirePermission('labqc:record');
const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { statusCode: 404 });
const conflict = (message: string) => Object.assign(new Error(message), { statusCode: 409 });

type LotRow = Prisma.LabQcLotGetPayload<{ include: { test: { select: { name: true; code: true; unit: true } } } }>;
const serializeLot = (l: LotRow) => ({
  id: l.id,
  testId: l.testId,
  test: l.test.name,
  testCode: l.test.code,
  unit: l.test.unit,
  level: l.level,
  lotNo: l.lotNo,
  mean: l.mean,
  sd: l.sd,
  expiresAt: l.expiresAt?.toISOString() ?? null,
  expired: l.expiresAt !== null && l.expiresAt <= new Date(),
  active: l.active,
});
const serializeRun = (r: Prisma.LabQcRunGetPayload<object>) => ({
  id: r.id,
  value: r.value,
  z: Math.round(r.z * 100) / 100,
  verdict: r.verdict,
  rule: r.rule,
  note: r.note,
  recordedByName: r.recordedByName,
  at: r.createdAt.toISOString(),
});
const lotInclude = { test: { select: { name: true, code: true, unit: true } } } as const;

export async function labQcRoutes(app: FastifyInstance) {
  /** Every lot, with its latest run: the bench's morning view of what is in control. */
  app.get('/lab/qc/lots', { preHandler: READ }, async (request) => {
    const q = z.object({ all: z.enum(['true', 'false']).optional() }).parse(request.query);
    const lots = await prisma.labQcLot.findMany({
      where: { organizationId: request.user.orgId, ...(q.all === 'true' ? {} : { active: true }) },
      include: { ...lotInclude, runs: { orderBy: { seq: 'desc' }, take: 1 }, _count: { select: { runs: true } } },
      orderBy: [{ test: { name: 'asc' } }, { level: 'asc' }, { createdAt: 'desc' }],
      take: 300,
    });
    return { lots: lots.map((l) => ({ ...serializeLot(l), runs: l._count.runs, latest: l.runs[0] ? serializeRun(l.runs[0]) : null })) };
  });

  app.post('/lab/qc/lots', { preHandler: RECORD }, async (request, reply) => {
    const body = z
      .object({
        testId: z.string().min(1),
        level: z.number().int().min(1).max(3),
        lotNo: z.string().trim().min(1).max(60),
        mean: z.number().finite(),
        sd: z.number().finite().positive(),
        expiresAt: z.string().datetime().optional().nullable(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    // The test comes from the body: this clinic's catalogue, or nothing.
    const test = await prisma.labTest.findFirst({ where: { id: body.testId, organizationId: orgId }, select: { id: true } });
    if (!test) throw notFound('Test');
    try {
      const lot = await prisma.labQcLot.create({
        data: { organizationId: orgId, testId: test.id, level: body.level, lotNo: body.lotNo, mean: body.mean, sd: body.sd, expiresAt: body.expiresAt ? new Date(body.expiresAt) : null, createdById: request.user.sub },
        include: lotInclude,
      });
      return reply.status(201).send(serializeLot(lot));
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw conflict(`Lot ${body.lotNo} is already set up for this test at level ${body.level}`);
      throw e;
    }
  });

  /** Retire a lot, or correct what was typed for it before its first run. */
  app.patch('/lab/qc/lots/:id', { preHandler: RECORD }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({ active: z.boolean().optional(), expiresAt: z.string().datetime().optional().nullable(), mean: z.number().finite().optional(), sd: z.number().finite().positive().optional() })
      .parse(request.body);
    const orgId = request.user.orgId;
    return prisma.$transaction(async (tx) => {
      // Locked, so a run cannot be recorded between counting the runs and changing the target.
      await tx.$executeRaw`SELECT 1 FROM "LabQcLot" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
      const lot = await tx.labQcLot.findFirst({ where: { id, organizationId: orgId }, include: { _count: { select: { runs: true } } } });
      if (!lot) throw notFound('Control lot');
      if ((body.mean !== undefined || body.sd !== undefined) && lot._count.runs > 0) {
        throw conflict('This lot has runs judged against its mean and SD. Retire it and set up a new lot instead.');
      }
      const updated = await tx.labQcLot.update({
        where: { id },
        data: {
          ...(body.active !== undefined ? { active: body.active } : {}),
          ...(body.expiresAt !== undefined ? { expiresAt: body.expiresAt ? new Date(body.expiresAt) : null } : {}),
          ...(body.mean !== undefined ? { mean: body.mean } : {}),
          ...(body.sd !== undefined ? { sd: body.sd } : {}),
        },
        include: lotInclude,
      });
      return serializeLot(updated);
    });
  });

  /** A lot's runs, oldest first, with its limits: what a Levey-Jennings chart is drawn from. */
  app.get('/lab/qc/runs', { preHandler: READ }, async (request) => {
    const q = z.object({ lotId: z.string().min(1) }).parse(request.query);
    const lot = await prisma.labQcLot.findFirst({ where: { id: q.lotId, organizationId: request.user.orgId }, include: lotInclude });
    if (!lot) throw notFound('Control lot');
    const runs = await prisma.labQcRun.findMany({ where: { lotId: lot.id, organizationId: request.user.orgId }, orderBy: { seq: 'desc' }, take: 100 });
    return { lot: serializeLot(lot), runs: runs.reverse().map(serializeRun) };
  });

  /**
   * Record a control run. Judged under the lot's lock, so two runs recorded at
   * once are judged one after the other -- each against the other, where the
   * rules read back -- rather than both against the same earlier runs.
   */
  app.post('/lab/qc/runs', { preHandler: RECORD }, async (request, reply) => {
    const body = z.object({ lotId: z.string().min(1), value: z.number().finite(), note: z.string().trim().max(300).optional().nullable() }).parse(request.body);
    const orgId = request.user.orgId;
    const run = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "LabQcLot" WHERE "id" = ${body.lotId} AND "organizationId" = ${orgId} FOR UPDATE`;
      const lot = await tx.labQcLot.findFirst({ where: { id: body.lotId, organizationId: orgId } });
      if (!lot) throw notFound('Control lot');
      if (!lot.active) throw conflict('This control lot is retired');
      if (lot.expiresAt && lot.expiresAt <= new Date()) throw conflict('This control lot has expired; a run on it says nothing about the method');
      const earlier = await tx.labQcRun.findMany({ where: { lotId: lot.id }, orderBy: { seq: 'desc' }, take: QC_LOOKBACK, select: { z: true } });
      const zNow = zScore(body.value, lot.mean, lot.sd);
      const { verdict, rule } = westgard([...earlier.reverse().map((r) => r.z), zNow]);
      return tx.labQcRun.create({
        data: { organizationId: orgId, lotId: lot.id, value: body.value, z: zNow, verdict, rule, note: body.note ?? null, recordedById: request.user.sub, recordedByName: request.user.name ?? 'Bench' },
      });
    });
    if (run.verdict === 'reject') {
      await prisma.auditLog.create({
        data: { organizationId: orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Bench', actorRole: request.user.role, action: 'lab.qc_rejected', target: run.lotId, detail: `${run.rule}: value ${run.value}, z ${run.z.toFixed(2)}` },
      });
    }
    return reply.status(201).send(serializeRun(run));
  });
}
