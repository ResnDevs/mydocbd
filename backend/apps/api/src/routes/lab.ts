import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { requirePermission } from '../plugins/permissions.js';
import { flagAbnormal, formatAccession, formatRange, parseNumeric, pickRange } from '../lib/lab-ranges.js';

/**
 * Diagnostic centre pipeline: catalogue → accession → bench → result → verify.
 *
 * The invariant that shapes every route here: **nothing leaves the lab
 * unverified**. A technologist enters values; a verifier (a pathologist, i.e.
 * this role holding the verify authority) signs them; only then does the order
 * become readable by the patient or the referring doctor. Results are entered
 * against the reference range selected for THAT patient's sex and age, because
 * a range applied to the wrong person is a wrong clinical signal.
 */

/**
 * The bench is now identified by what it may do, not by two role names. That
 * matters more here than anywhere else in the codebase: a Pathologist, a
 * Microbiologist, a Lab Technologist and a Lab Verifier are all "the bench",
 * and the only thing separating a verifier from a technician is
 * `result:verify`. Expressing that as a role list meant either one enum value
 * for all of them or a migration per job title.
 */
const BENCH_WRITE = requirePermission('result:enter');

/** Verification is authority, not a job title — kept explicit so it is greppable. */
export async function labRoutes(app: FastifyInstance) {
  /* ── Catalogue ─────────────────────────────────────────────────────────── */

  app.get('/lab/tests', { preHandler: requirePermission('labtest:read') }, async (request) => {
    const { q, department } = request.query as { q?: string; department?: string };
    const tests = await prisma.labTest.findMany({
      where: {
        organizationId: request.user.orgId,
        active: true,
        ...(department && department !== 'All' ? { department } : {}),
        ...(q
          ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { code: { contains: q, mode: 'insensitive' as const } }] }
          : {}),
      },
      include: { ranges: true, members: { select: { id: true, code: true, name: true } } },
      orderBy: [{ department: 'asc' }, { name: 'asc' }],
      take: 300,
    });
    return tests.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      department: t.department,
      specimen: t.specimen,
      unit: t.unit,
      priceBdt: t.priceBdt,
      tatHours: t.tatHours,
      isPanel: t.members.length > 0,
      members: t.members,
      ranges: t.ranges.map((r) => ({ sex: r.sex, ageMin: r.ageMin, ageMax: r.ageMax, low: r.low, high: r.high, text: r.text })),
    }));
  });

  const testSchema = z.object({
    code: z.string().trim().min(1).max(24),
    name: z.string().trim().min(2).max(120),
    department: z.string().trim().max(60).default('General'),
    specimen: z.string().trim().max(40).optional(),
    unit: z.string().trim().max(24).optional(),
    priceBdt: z.coerce.number().int().min(0).default(0),
    tatHours: z.coerce.number().int().min(1).max(720).default(24),
    parentId: z.string().optional(),
    ranges: z
      .array(
        z.object({
          sex: z.enum(['M', 'F']).optional(),
          ageMin: z.coerce.number().int().min(0).max(130).optional(),
          ageMax: z.coerce.number().int().min(0).max(130).optional(),
          low: z.coerce.number().optional(),
          high: z.coerce.number().optional(),
          text: z.string().trim().max(60).optional(),
        }),
      )
      .default([]),
  });

  app.post('/lab/tests', { preHandler: requirePermission('labtest:administer') }, async (request, reply) => {
    const body = testSchema.parse(request.body);
    const existing = await prisma.labTest.findFirst({
      where: { organizationId: request.user.orgId, code: body.code },
    });
    if (existing) {
      return reply.status(409).send({ error: { code: 'DUPLICATE', message: `Code ${body.code} already exists.` } });
    }
    // A panel's members are the tests that name it as parent, so a parentId
    // from another clinic added this test to that clinic's panel -- listed in
    // its catalogue, and expanded into its result worksheets.
    if (body.parentId) {
      const panel = await prisma.labTest.findFirst({ where: { id: body.parentId, organizationId: request.user.orgId }, select: { id: true } });
      if (!panel) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Panel not found' } });
    }
    const test = await prisma.labTest.create({
      data: {
        organizationId: request.user.orgId,
        code: body.code,
        name: body.name,
        department: body.department,
        specimen: body.specimen,
        unit: body.unit,
        priceBdt: body.priceBdt,
        tatHours: body.tatHours,
        parentId: body.parentId,
        ranges: { create: body.ranges },
      },
      include: { ranges: true },
    });
    return { id: test.id, code: test.code, name: test.name };
  });

  /* ── Worklist ──────────────────────────────────────────────────────────── */

  /**
   * The bench view. Defaults to work that is still open, because a lab screen
   * showing yesterday's finished orders is a screen nobody reads.
   */
  app.get('/lab/worklist', { preHandler: requirePermission('worklist:read') }, async (request) => {
    const { status } = request.query as { status?: string };
    const open = ['requested', 'scheduled', 'sample_collected', 'in_progress', 'resulted'];
    const orders = await prisma.labOrder.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(status && status !== 'all' ? { status } : { status: { in: open } }),
      },
      include: {
        patient: { select: { id: true, name: true, age: true, sex: true, phone: true } },
        items: true,
        specimens: true,
        results: { select: { id: true, verifiedAt: true, abnormal: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });

    return orders.map((o) => {
      const resulted = o.results.length;
      const verified = o.results.filter((r) => r.verifiedAt).length;
      return {
        id: o.id,
        status: o.status,
        createdAt: o.createdAt.toISOString(),
        homeCollection: o.homeCollection,
        patient: o.patient,
        accession: o.specimens[0]?.accession ?? null,
        collectedAt: o.specimens[0]?.collectedAt?.toISOString() ?? null,
        itemCount: o.items.length,
        items: o.items.map((i) => ({ id: i.id, name: i.name, testId: i.testId, status: i.status })),
        resulted,
        verified,
        abnormalCount: o.results.filter((r) => r.abnormal).length,
        verifiedAt: o.verifiedAt?.toISOString() ?? null,
      };
    });
  });

  /* ── Accession ─────────────────────────────────────────────────────────── */

  /**
   * Register the sample. The accession number is what links tube to patient for
   * the rest of the run, so it is generated here rather than typed by a human.
   */
  app.post('/lab/orders/:id/specimen', { preHandler: requirePermission('specimen:receive') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ specimenType: z.string().trim().max(40).default('Blood') }).parse(request.body ?? {});
    const order = await prisma.labOrder.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!order) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });

    // Collisions are possible in principle; retry rather than fail the counter.
    let specimen = null;
    for (let attempt = 0; attempt < 5 && !specimen; attempt += 1) {
      const accession = formatAccession(randomInt(0, 1_000_000));
      try {
        specimen = await prisma.specimen.create({
          data: {
            orderId: id,
            accession,
            specimenType: body.specimenType,
            collectedAt: new Date(),
            collectedById: request.user.sub,
          },
        });
      } catch {
        /* accession clash — try again */
      }
    }
    if (!specimen) {
      return reply.status(500).send({ error: { code: 'ACCESSION_FAILED', message: 'Could not allocate an accession number.' } });
    }

    await prisma.labOrder.update({ where: { id }, data: { status: 'sample_collected' } });
    return { accession: specimen.accession, specimenId: specimen.id, collectedAt: specimen.collectedAt };
  });

  /* ── Result entry ──────────────────────────────────────────────────────── */

  app.get('/lab/orders/:id', { preHandler: requirePermission('result:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const order = await prisma.labOrder.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: {
        patient: { select: { id: true, name: true, age: true, sex: true, phone: true, blood: true } },
        items: { include: { test: { include: { ranges: true, members: { include: { ranges: true } } } } } },
        specimens: true,
        results: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!order) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });

    // Suggest the analytes to fill: a panel expands to its members.
    const expected: Array<{ analyte: string; unit: string | null; refText: string | null; testId: string | null; orderItemId: string }> = [];
    for (const item of order.items) {
      const t = item.test;
      if (!t) {
        expected.push({ analyte: item.name, unit: null, refText: null, testId: null, orderItemId: item.id });
        continue;
      }
      const targets = t.members.length > 0 ? t.members : [t];
      for (const target of targets) {
        const range = pickRange(target.ranges, { sex: order.patient.sex, age: order.patient.age });
        expected.push({
          analyte: target.name,
          unit: target.unit ?? null,
          refText: formatRange(range),
          testId: target.id,
          orderItemId: item.id,
        });
      }
    }

    return {
      id: order.id,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      verifiedAt: order.verifiedAt?.toISOString() ?? null,
      patient: order.patient,
      accession: order.specimens[0]?.accession ?? null,
      items: order.items.map((i) => ({ id: i.id, name: i.name, priceBdt: i.priceBdt, status: i.status })),
      expected,
      results: order.results.map((r) => ({
        id: r.id,
        analyte: r.analyte,
        value: r.value,
        numeric: r.numeric,
        unit: r.unit,
        refText: r.refText,
        abnormal: r.abnormal,
        note: r.note,
        verifiedAt: r.verifiedAt?.toISOString() ?? null,
      })),
    };
  });

  const resultSchema = z.object({
    results: z.array(
      z.object({
        analyte: z.string().trim().min(1).max(120),
        value: z.string().trim().min(1).max(60),
        unit: z.string().trim().max(24).optional(),
        testId: z.string().optional(),
        orderItemId: z.string().optional(),
        note: z.string().trim().max(300).optional(),
      }),
    ),
  });

  /**
   * Enter or replace the results for an order.
   *
   * Reference ranges are resolved server-side from the catalogue against this
   * patient's sex and age — never taken from the client, so a bench operator
   * cannot accidentally submit a range that makes an abnormal value look normal.
   */
  app.put('/lab/orders/:id/results', { preHandler: BENCH_WRITE }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = resultSchema.parse(request.body);
    const order = await prisma.labOrder.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { patient: { select: { sex: true, age: true } }, specimens: true, items: { select: { id: true } } },
    });
    if (!order) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    if (order.verifiedAt) {
      return reply
        .status(409)
        .send({ error: { code: 'ALREADY_VERIFIED', message: 'This order is verified. Results can no longer be edited.' } });
    }

    const testIds = body.results.map((r) => r.testId).filter((t): t is string => Boolean(t));
    const tests = testIds.length
      ? await prisma.labTest.findMany({ where: { id: { in: testIds }, organizationId: request.user.orgId }, include: { ranges: true } })
      : [];
    const byId = new Map(tests.map((t) => [t.id, t]));
    // Both ids come from the body. A testId from another clinic was skipped
    // for the range lookup and then stored anyway, and an orderItemId was never
    // checked against this order, so a result could point at another clinic's
    // test or at a line on someone else's order.
    const items = new Set(order.items.map((i) => i.id));
    if (testIds.some((t) => !byId.has(t))) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Test not found' } });
    }
    if (body.results.some((r) => r.orderItemId && !items.has(r.orderItemId))) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Order item is not on this order' } });
    }

    await prisma.labResult.deleteMany({ where: { orderId: id } });
    await prisma.labResult.createMany({
      data: body.results.map((r, i) => {
        const test = r.testId ? byId.get(r.testId) : undefined;
        const range = test ? pickRange(test.ranges, { sex: order.patient.sex, age: order.patient.age }) : null;
        const numeric = parseNumeric(r.value);
        return {
          orderId: id,
          orderItemId: r.orderItemId ?? null,
          testId: r.testId ?? null,
          specimenId: order.specimens[0]?.id ?? null,
          analyte: r.analyte,
          value: r.value,
          numeric,
          unit: r.unit ?? test?.unit ?? null,
          refLow: range?.low ?? null,
          refHigh: range?.high ?? null,
          refText: formatRange(range),
          abnormal: flagAbnormal(numeric, range?.low, range?.high),
          note: r.note ?? null,
          enteredById: request.user.sub,
          sortOrder: i,
        };
      }),
    });

    await prisma.labOrder.update({ where: { id }, data: { status: 'resulted' } });
    const saved = await prisma.labResult.findMany({ where: { orderId: id }, orderBy: { sortOrder: 'asc' } });
    return {
      status: 'resulted',
      results: saved.map((r) => ({ id: r.id, analyte: r.analyte, value: r.value, unit: r.unit, refText: r.refText, abnormal: r.abnormal })),
    };
  });

  /* ── Verification ──────────────────────────────────────────────────────── */

  /**
   * Sign the order off. This is the gate: until it happens the patient and the
   * referring doctor see nothing, and after it the results are immutable.
   */
  app.post('/lab/orders/:id/verify', { preHandler: requirePermission('result:verify') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const order = await prisma.labOrder.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { results: true },
    });
    if (!order) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    if (order.results.length === 0) {
      return reply.status(400).send({ error: { code: 'NO_RESULTS', message: 'Enter results before verifying.' } });
    }
    if (order.verifiedAt) {
      return reply.status(409).send({ error: { code: 'ALREADY_VERIFIED', message: 'Already verified.' } });
    }

    const now = new Date();
    // The order is claimed first, and only while unverified. The check above
    // was the only one, so two verifiers at once both signed: the second
    // replaced the first's name on a report already released, and both were
    // audited as the releaser.
    const claimed = await prisma.$transaction(async (tx) => {
      const mine = await tx.labOrder.updateMany({
        where: { id, organizationId: request.user.orgId, verifiedAt: null },
        data: { status: 'completed', verifiedAt: now, verifiedById: request.user.sub },
      });
      if (mine.count !== 1) return false;
      await tx.labResult.updateMany({
        where: { orderId: id },
        data: { verifiedById: request.user.sub, verifiedAt: now },
      });
      await tx.auditLog.create({
        data: {
          organizationId: request.user.orgId,
          actorId: request.user.sub,
          actorName: request.user.name ?? 'Verifier',
          actorRole: request.user.role,
          action: 'lab.order_verified',
          target: id,
          detail: `${order.results.length} result${order.results.length === 1 ? '' : 's'} released`,
        },
      });
      return true;
    });
    if (!claimed) {
      return reply.status(409).send({ error: { code: 'ALREADY_VERIFIED', message: 'Already verified.' } });
    }

    return { status: 'completed', verifiedAt: now.toISOString(), released: order.results.length };
  });

  /**
   * Released results for a patient. Verified only — an unsigned result must
   * never reach a doctor or a patient, which is the whole point of the gate.
   */
  app.get('/patients/:id/lab-results', { preHandler: requirePermission('result:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const patient = await prisma.patient.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const results = await prisma.labResult.findMany({
      where: { verifiedAt: { not: null }, order: { patientId: id, organizationId: request.user.orgId } },
      include: { order: { select: { createdAt: true, verifiedAt: true } } },
      orderBy: { enteredAt: 'desc' },
      take: 400,
    });

    return results.map((r) => ({
      analyte: r.analyte,
      value: r.value,
      numeric: r.numeric,
      unit: r.unit,
      refText: r.refText,
      abnormal: r.abnormal,
      at: (r.order.verifiedAt ?? r.order.createdAt).toISOString(),
    }));
  });
}
