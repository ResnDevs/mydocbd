import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { requireRole } from '../plugins/auth-guard.js';
import { hasPermission, requirePermission } from '../plugins/permissions.js';
import { notifyUser } from '../services/push.js';
import { flagAbnormal, formatAccession, formatRange, parseNumeric, pickRange } from '../lib/lab-ranges.js';

/**
 * Diagnostic centre pipeline: catalogue → collection → accession → bench →
 * result → verify → release.
 *
 * The invariant that shapes every route here: **nothing leaves the lab
 * unverified, and nothing leaves it unreleased**. A technologist enters
 * values; a verifier signs them (result:verify); someone with authority over
 * what goes out releases the report (result:release), and only then is it
 * readable by the patient or the referring doctor. One person holding both
 * does both in one step. Results are entered against the reference range
 * selected for THAT patient's sex and age, because a range applied to the
 * wrong person is a wrong clinical signal.
 *
 * A signed report is never edited. A wrong one is corrected by a new version
 * (result:amend) that says why; the version it replaces stays on the record,
 * marked superseded, and every reader outside the bench gets the version that
 * stands.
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
    // 'verified' is signed and waiting for someone who may release it: still open work.
    const open = ['requested', 'scheduled', 'sample_collected', 'in_progress', 'resulted', 'verified'];
    const orders = await prisma.labOrder.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(status && status !== 'all' ? { status } : { status: { in: open } }),
      },
      include: {
        patient: { select: { id: true, name: true, age: true, sex: true, phone: true } },
        items: true,
        specimens: true,
        results: { where: { supersededAt: null }, select: { id: true, verifiedAt: true, abnormal: true } },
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
        releasedAt: o.deliveredAt?.toISOString() ?? null,
        reportVersion: o.reportVersion,
        sampleRejected: o.specimens.length > 0 && o.specimens.every((sp) => sp.rejectedAt !== null),
      };
    });
  });

  /* ── Collection and accession ──────────────────────────────────────────── */

  /**
   * The accession number is what links tube to patient for the rest of the
   * run, so it is generated here rather than typed by a human.
   */
  async function newSpecimen(orderId: string, specimenType: string, data: Omit<Prisma.SpecimenUncheckedCreateInput, 'orderId' | 'accession' | 'specimenType'>) {
    // Collisions are possible in principle; retry rather than fail the counter.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        return await prisma.specimen.create({ data: { orderId, accession: formatAccession(randomInt(0, 1_000_000)), specimenType, ...data } });
      } catch (e) {
        if ((e as { code?: string }).code !== 'P2002') throw e;
      }
    }
    throw Object.assign(new Error('Could not allocate an accession number.'), { statusCode: 500 });
  }
  const openOrder = async (request: FastifyRequest, id: string) => {
    const order = await prisma.labOrder.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true, status: true, verifiedAt: true } });
    if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 });
    if (order.verifiedAt || order.status === 'cancelled') {
      throw Object.assign(new Error(order.verifiedAt ? 'This order is verified; a new sample needs a new order.' : 'This order is cancelled.'), { statusCode: 409 });
    }
    return order;
  };
  const specimenBody = z.object({ specimenType: z.string().trim().min(1).max(40).default('Blood') });

  /**
   * The draw, recorded by whoever took it (specimen:collect): the phlebotomist
   * at the collection desk or on a home visit, who is not the bench. The tube
   * gets its accession number here, at the patient's side.
   */
  app.post('/lab/orders/:id/collect', { preHandler: requirePermission('specimen:collect') }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = specimenBody.parse(request.body ?? {});
    await openOrder(request, id);
    const specimen = await newSpecimen(id, body.specimenType, { collectedAt: new Date(), collectedById: request.user.sub });
    await prisma.labOrder.updateMany({ where: { id, organizationId: request.user.orgId, status: { in: ['requested', 'scheduled'] } }, data: { status: 'sample_collected' } });
    return reply.status(201).send({ accession: specimen.accession, specimenId: specimen.id, collectedAt: specimen.collectedAt });
  });

  /**
   * The bench takes the sample in (specimen:receive). A tube already collected
   * through the system is the one received -- stamped, not duplicated. A
   * sample that arrived any other way is registered here, collected and
   * received in one step, as this route always did.
   */
  app.post('/lab/orders/:id/specimen', { preHandler: requirePermission('specimen:receive') }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = specimenBody.parse(request.body ?? {});
    await openOrder(request, id);
    const now = new Date();
    const waiting = await prisma.specimen.findFirst({ where: { orderId: id, receivedAt: null, rejectedAt: null }, orderBy: { createdAt: 'desc' } });
    const specimen =
      waiting && (await prisma.specimen.updateMany({ where: { id: waiting.id, receivedAt: null, rejectedAt: null }, data: { receivedAt: now, receivedById: request.user.sub } })).count === 1
        ? { ...waiting, receivedAt: now }
        : await newSpecimen(id, body.specimenType, { collectedAt: now, collectedById: request.user.sub, receivedAt: now, receivedById: request.user.sub });
    await prisma.labOrder.updateMany({ where: { id, organizationId: request.user.orgId, status: { in: ['requested', 'scheduled'] } }, data: { status: 'sample_collected' } });
    return { accession: specimen.accession, specimenId: specimen.id, collectedAt: specimen.collectedAt, receivedAt: specimen.receivedAt };
  });

  /**
   * A sample the bench will not run: haemolysed, clotted, too little, the
   * wrong tube, unlabelled. Said once, with the reason, and it stands. Results
   * cannot then be entered for the order until another sample is collected.
   */
  app.post('/lab/specimens/:id/reject', { preHandler: requirePermission('specimen:receive') }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ reason: z.string().trim().min(3).max(200) }).parse(request.body);
    const specimen = await prisma.specimen.findFirst({ where: { id, order: { organizationId: request.user.orgId } }, include: { order: { select: { id: true, verifiedAt: true } } } });
    if (!specimen) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Specimen not found' } });
    if (specimen.order.verifiedAt) return reply.status(409).send({ error: { code: 'ALREADY_VERIFIED', message: 'This order is verified; its sample can no longer be rejected.' } });
    const claimed = await prisma.specimen.updateMany({ where: { id, rejectedAt: null }, data: { rejectedAt: new Date(), rejectReason: body.reason, rejectedById: request.user.sub } });
    if (claimed.count !== 1) return reply.status(409).send({ error: { code: 'ALREADY_REJECTED', message: 'This sample was already rejected.' } });
    await prisma.auditLog.create({
      data: { organizationId: request.user.orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Bench', actorRole: request.user.role, action: 'lab.specimen_rejected', target: specimen.order.id, detail: `${specimen.accession}: ${body.reason}` },
    });
    return { specimenId: id, accession: specimen.accession, rejected: true };
  });

  /* ── Result entry ──────────────────────────────────────────────────────── */

  const resultRow = (r: Prisma.LabResultGetPayload<object>) => ({
    id: r.id,
    analyte: r.analyte,
    value: r.value,
    numeric: r.numeric,
    unit: r.unit,
    refText: r.refText,
    abnormal: r.abnormal,
    note: r.note,
    testId: r.testId,
    orderItemId: r.orderItemId,
    verifiedAt: r.verifiedAt?.toISOString() ?? null,
  });

  app.get('/lab/orders/:id', { preHandler: requirePermission('result:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const order = await prisma.labOrder.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: {
        patient: { select: { id: true, name: true, age: true, sex: true, phone: true, blood: true } },
        items: { include: { test: { include: { ranges: true, members: { include: { ranges: true } } } } } },
        specimens: { orderBy: { createdAt: 'asc' } },
        results: { orderBy: [{ version: 'asc' }, { sortOrder: 'asc' }] },
        amendments: { orderBy: { version: 'asc' } },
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

    // Quality control whose latest run was rejected, for the tests on this
    // order. Shown, not enforced: whether patient results may be reported
    // while a control is out is the laboratory director's policy.
    const testIds = [...new Set(expected.map((e) => e.testId).filter((t): t is string => Boolean(t)))];
    const lots = testIds.length
      ? await prisma.labQcLot.findMany({
          where: { organizationId: request.user.orgId, active: true, testId: { in: testIds } },
          include: { test: { select: { name: true } }, runs: { orderBy: { seq: 'desc' }, take: 1 } },
        })
      : [];
    const qcAlerts = lots
      .filter((l) => l.runs[0]?.verdict === 'reject')
      .map((l) => ({ testId: l.testId, test: l.test.name, level: l.level, lotNo: l.lotNo, rule: l.runs[0]!.rule, at: l.runs[0]!.createdAt.toISOString() }));

    return {
      id: order.id,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      verifiedAt: order.verifiedAt?.toISOString() ?? null,
      releasedAt: order.deliveredAt?.toISOString() ?? null,
      reportVersion: order.reportVersion,
      patient: order.patient,
      accession: order.specimens.find((sp) => !sp.rejectedAt)?.accession ?? order.specimens[0]?.accession ?? null,
      specimens: order.specimens.map((sp) => ({
        id: sp.id,
        accession: sp.accession,
        specimenType: sp.specimenType,
        collectedAt: sp.collectedAt?.toISOString() ?? null,
        receivedAt: sp.receivedAt?.toISOString() ?? null,
        rejectedAt: sp.rejectedAt?.toISOString() ?? null,
        rejectReason: sp.rejectReason,
      })),
      items: order.items.map((i) => ({ id: i.id, name: i.name, priceBdt: i.priceBdt, status: i.status })),
      expected,
      qcAlerts,
      results: order.results.filter((r) => r.supersededAt === null).map(resultRow),
      // Earlier versions of the report, as they were signed, and why each was replaced.
      amendments: order.amendments.map((a) => ({
        version: a.version,
        reason: a.reason,
        amendedByName: a.amendedByName,
        at: a.createdAt.toISOString(),
        replaced: order.results.filter((r) => r.version === a.version - 1).map(resultRow),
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
  type ResultInput = z.infer<typeof resultSchema>['results'];
  const refuse = (status: number, code: string, message: string) => ({ refused: { status, code, message } }) as const;

  /**
   * The rows a set of entered results becomes, for this order's patient.
   *
   * Reference ranges are resolved server-side from the catalogue against this
   * patient's sex and age — never taken from the client, so a bench operator
   * cannot accidentally submit a range that makes an abnormal value look normal.
   */
  async function rowsFor(orgId: string, orderId: string, results: ResultInput, enteredById: string) {
    const order = await prisma.labOrder.findFirst({
      where: { id: orderId, organizationId: orgId },
      include: { patient: { select: { sex: true, age: true } }, specimens: true, items: { select: { id: true } } },
    });
    if (!order) return refuse(404, 'NOT_FOUND', 'Order not found');

    const testIds = results.map((r) => r.testId).filter((t): t is string => Boolean(t));
    const tests = testIds.length ? await prisma.labTest.findMany({ where: { id: { in: testIds }, organizationId: orgId }, include: { ranges: true } }) : [];
    const byId = new Map(tests.map((t) => [t.id, t]));
    // Both ids come from the body. A testId from another clinic was skipped
    // for the range lookup and then stored anyway, and an orderItemId was never
    // checked against this order, so a result could point at another clinic's
    // test or at a line on someone else's order.
    const items = new Set(order.items.map((i) => i.id));
    if (testIds.some((t) => !byId.has(t))) return refuse(404, 'NOT_FOUND', 'Test not found');
    if (results.some((r) => r.orderItemId && !items.has(r.orderItemId))) return refuse(404, 'NOT_FOUND', 'Order item is not on this order');
    // Every sample taken for this order was turned away by the bench: there is
    // nothing these values could have been measured on.
    const usable = order.specimens.find((sp) => !sp.rejectedAt);
    if (order.specimens.length > 0 && !usable) return refuse(409, 'SAMPLE_REJECTED', 'The sample for this order was rejected. Collect another before entering results.');

    const rows = results.map((r, i) => {
      const test = r.testId ? byId.get(r.testId) : undefined;
      const range = test ? pickRange(test.ranges, { sex: order.patient.sex, age: order.patient.age }) : null;
      const numeric = parseNumeric(r.value);
      return {
        orderId,
        orderItemId: r.orderItemId ?? null,
        testId: r.testId ?? null,
        specimenId: usable?.id ?? null,
        analyte: r.analyte,
        value: r.value,
        numeric,
        unit: r.unit ?? test?.unit ?? null,
        refLow: range?.low ?? null,
        refHigh: range?.high ?? null,
        refText: formatRange(range),
        abnormal: flagAbnormal(numeric, range?.low, range?.high),
        note: r.note ?? null,
        enteredById,
        sortOrder: i,
      };
    });
    return { rows, order } as const;
  }
  /** The order's row lock: what result entry, verification, release and amendment all queue on. */
  const lockOrder = async (tx: Prisma.TransactionClient, orgId: string, id: string) =>
    (
      await tx.$queryRaw<Array<{ verifiedAt: Date | null; deliveredAt: Date | null; reportVersion: number; patientId: string; doctorId: string | null }>>`
        SELECT "verifiedAt", "deliveredAt", "reportVersion", "patientId", "doctorId" FROM "LabOrder" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`
    )[0];
  const audit = (tx: Prisma.TransactionClient, request: FastifyRequest, action: string, target: string, detail: string) =>
    tx.auditLog.create({
      data: { organizationId: request.user.orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Laboratory', actorRole: request.user.role, action, target, detail },
    });
  /** Best-effort, after the commit: a report that could not be announced is still released. */
  async function announce(order: { patientId: string; doctorId: string | null }, text: string) {
    const [portal, doctor] = await Promise.all([
      prisma.patientProfile.findUnique({ where: { patientId: order.patientId }, select: { userId: true } }),
      order.doctorId ? prisma.doctorProfile.findUnique({ where: { id: order.doctorId }, select: { userId: true } }) : null,
    ]);
    for (const userId of [portal?.userId, doctor?.userId]) {
      if (userId) await notifyUser(userId, 'lab', text).catch(() => undefined);
    }
  }

  /** Enter or replace the results for an order, until it is verified. */
  app.put('/lab/orders/:id/results', { preHandler: BENCH_WRITE }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = resultSchema.parse(request.body);
    const orgId = request.user.orgId;
    const built = await rowsFor(orgId, id, body.results, request.user.sub);
    if ('refused' in built) return reply.status(built.refused.status).send({ error: { code: built.refused.code, message: built.refused.message } });

    // Under the order's lock, in one transaction. The old results went in a
    // statement of their own after a separate read of verifiedAt, so a
    // verification landing in between signed results that were then replaced
    // by unsigned ones on a report already released.
    const saved = await prisma.$transaction(async (tx) => {
      const locked = await lockOrder(tx, orgId, id);
      if (!locked || locked.verifiedAt) return null;
      await tx.labResult.deleteMany({ where: { orderId: id } });
      await tx.labResult.createMany({ data: built.rows });
      await tx.labOrder.update({ where: { id }, data: { status: 'resulted' } });
      return tx.labResult.findMany({ where: { orderId: id }, orderBy: { sortOrder: 'asc' } });
    });
    if (!saved) {
      return reply.status(409).send({ error: { code: 'ALREADY_VERIFIED', message: 'This order is verified. Its results are corrected by an amendment, not edited.' } });
    }
    return {
      status: 'resulted',
      results: saved.map((r) => ({ id: r.id, analyte: r.analyte, value: r.value, unit: r.unit, refText: r.refText, abnormal: r.abnormal })),
    };
  });

  /* ── Verification and release ──────────────────────────────────────────── */

  /**
   * Sign the report. After this the results are immutable. Whether it also
   * goes out depends on who signs: a verifier who may release (result:release)
   * releases in the same step unless they ask to hold it; one who may not
   * leaves it verified, waiting for someone who can.
   */
  app.post('/lab/orders/:id/verify', { preHandler: requirePermission('result:verify') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ hold: z.boolean().optional() }).parse(request.body ?? {});
    const orgId = request.user.orgId;
    const release = !body.hold && (await hasPermission(request, 'result:release'));
    const now = new Date();

    // The order is claimed under its lock, and only while unverified. A check
    // in a statement of its own let two verifiers both sign: the second
    // replaced the first's name on a report already released, and both were
    // audited as the releaser.
    const outcome = await prisma.$transaction(async (tx) => {
      const locked = await lockOrder(tx, orgId, id);
      if (!locked) return refuse(404, 'NOT_FOUND', 'Order not found');
      if (locked.verifiedAt) return refuse(409, 'ALREADY_VERIFIED', 'Already verified.');
      const count = await tx.labResult.count({ where: { orderId: id, supersededAt: null } });
      if (count === 0) return refuse(400, 'NO_RESULTS', 'Enter results before verifying.');
      await tx.labOrder.update({
        where: { id },
        data: {
          status: release ? 'completed' : 'verified',
          verifiedAt: now,
          verifiedById: request.user.sub,
          ...(release ? { deliveredAt: now, releasedById: request.user.sub } : {}),
        },
      });
      await tx.labResult.updateMany({ where: { orderId: id, supersededAt: null }, data: { verifiedById: request.user.sub, verifiedAt: now } });
      await audit(tx, request, 'lab.order_verified', id, `${count} result${count === 1 ? '' : 's'} verified${release ? ' and released' : ', awaiting release'}`);
      return { count, order: locked } as const;
    });
    if ('refused' in outcome) return reply.status(outcome.refused.status).send({ error: { code: outcome.refused.code, message: outcome.refused.message } });
    if (release) await announce(outcome.order, 'Your lab report is ready');

    return {
      status: release ? 'completed' : 'verified',
      verifiedAt: now.toISOString(),
      releasedAt: release ? now.toISOString() : null,
      released: release ? outcome.count : 0,
    };
  });

  /** Send a verified report out. Once. */
  app.post('/lab/orders/:id/release', { preHandler: requirePermission('result:release') }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const now = new Date();
    const outcome = await prisma.$transaction(async (tx) => {
      const locked = await lockOrder(tx, orgId, id);
      if (!locked) return refuse(404, 'NOT_FOUND', 'Order not found');
      if (!locked.verifiedAt) return refuse(409, 'NOT_VERIFIED', 'A report is verified before it is released.');
      if (locked.deliveredAt) return refuse(409, 'ALREADY_RELEASED', 'This report was already released.');
      await tx.labOrder.update({ where: { id }, data: { status: 'completed', deliveredAt: now, releasedById: request.user.sub } });
      await audit(tx, request, 'lab.report_released', id, `version ${locked.reportVersion} released`);
      return { order: locked } as const;
    });
    if ('refused' in outcome) return reply.status(outcome.refused.status).send({ error: { code: outcome.refused.code, message: outcome.refused.message } });
    await announce(outcome.order, 'Your lab report is ready');
    return { status: 'completed', releasedAt: now.toISOString(), version: outcome.order.reportVersion };
  });

  /**
   * Correct a signed report (result:amend). The corrected values are a new
   * version, signed by whoever corrects them; the version they replace is
   * marked superseded and kept as it was. If the report had gone out, the
   * correction goes out at once -- a report known to be wrong is not left
   * standing while its correction waits for a second signature. If it was
   * still held, it stays held.
   */
  app.post('/lab/orders/:id/amend', { preHandler: requirePermission('result:amend') }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = resultSchema.extend({ reason: z.string().trim().min(3).max(300) }).parse(request.body);
    if (body.results.length === 0) return reply.status(400).send({ error: { code: 'NO_RESULTS', message: 'A corrected report needs its results.' } });
    const orgId = request.user.orgId;
    const built = await rowsFor(orgId, id, body.results, request.user.sub);
    if ('refused' in built) return reply.status(built.refused.status).send({ error: { code: built.refused.code, message: built.refused.message } });
    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const locked = await lockOrder(tx, orgId, id);
      if (!locked) return refuse(404, 'NOT_FOUND', 'Order not found');
      if (!locked.verifiedAt) return refuse(409, 'NOT_VERIFIED', 'This report is not verified yet: edit its results instead.');
      const version = locked.reportVersion + 1;
      await tx.labResult.updateMany({ where: { orderId: id, supersededAt: null }, data: { supersededAt: now } });
      await tx.labResult.createMany({ data: built.rows.map((r) => ({ ...r, version, verifiedAt: now, verifiedById: request.user.sub })) });
      await tx.labReportAmendment.create({ data: { orderId: id, version, reason: body.reason, amendedById: request.user.sub, amendedByName: request.user.name ?? 'Laboratory' } });
      await tx.labOrder.update({ where: { id }, data: { reportVersion: version } });
      await audit(tx, request, 'lab.report_amended', id, `version ${version}: ${body.reason}`);
      return { version, order: locked } as const;
    });
    if ('refused' in outcome) return reply.status(outcome.refused.status).send({ error: { code: outcome.refused.code, message: outcome.refused.message } });
    if (outcome.order.deliveredAt) await announce(outcome.order, 'Your lab report was corrected');
    return reply.status(201).send({ version: outcome.version, released: Boolean(outcome.order.deliveredAt) });
  });

  /* ── What leaves the lab ───────────────────────────────────────────────── */

  /** The version that stands, of reports that were released. Nothing else leaves the bench. */
  const RELEASED = { supersededAt: null, verifiedAt: { not: null } } as const;

  /**
   * Released results for a patient, for the clinic's staff. An unsigned result
   * must never reach a doctor, nor a signed one nobody has released, nor a
   * version since corrected.
   */
  app.get('/patients/:id/lab-results', { preHandler: requirePermission('result:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const patient = await prisma.patient.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const results = await prisma.labResult.findMany({
      where: { ...RELEASED, order: { patientId: id, organizationId: request.user.orgId, deliveredAt: { not: null } } },
      include: { order: { select: { createdAt: true, deliveredAt: true, reportVersion: true } } },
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
      at: (r.order.deliveredAt ?? r.order.createdAt).toISOString(),
      corrected: r.order.reportVersion > 1,
    }));
  });

  /** The patient's own released reports. The patient comes from the session, never the request. */
  app.get('/me/lab-results', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub }, select: { patientId: true } });
    if (!profile?.patientId) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });
    const orders = await prisma.labOrder.findMany({
      where: { patientId: profile.patientId, organizationId: request.user.orgId, deliveredAt: { not: null } },
      include: { results: { where: RELEASED, orderBy: { sortOrder: 'asc' } }, items: { select: { name: true } } },
      orderBy: { deliveredAt: 'desc' },
      take: 50,
    });
    return {
      reports: orders.map((o) => ({
        orderId: o.id,
        tests: o.items.map((i) => i.name),
        releasedAt: o.deliveredAt!.toISOString(),
        corrected: o.reportVersion > 1,
        results: o.results.map((r) => ({ analyte: r.analyte, value: r.value, unit: r.unit, refText: r.refText, abnormal: r.abnormal, note: r.note })),
      })),
    };
  });
}
