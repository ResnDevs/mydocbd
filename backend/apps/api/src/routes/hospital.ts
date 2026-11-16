import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma, Prisma } from '@connected-care/db';
import { requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';
import { branchForCreate, branchWhere, ownBranchesWhere } from '../lib/branch-scope.js';

/**
 * Hospital management: departments, wards, beds, admissions.
 *
 * Everything here protects one invariant — a bed holds at most one patient —
 * and the protection is a partial unique index in the database, not a check in
 * this file. Two receptionists admitting at the same moment both pass any
 * "is this bed free?" read; only the index stops the second write. So every
 * mutation runs in a transaction and translates the resulting unique violation
 * into a sentence a receptionist can act on.
 */

/**
 * Guards are permissions, not role lists. The distinction those three former
 * tiers drew survives, but as authority a facility can reassign rather than a
 * constant only a deploy can change — a hospital that wants its bed manager to
 * transfer patients grants `admission:transfer` instead of asking for a release.
 *
 * STRUCTURE became `ward:administer` — building the hospital.
 * FLOOR_WRITE split into the specific act: admit, transfer, discharge, or
 *   change a bed's status. They were never really one permission; discharging
 *   is not the same authority as marking a bed for cleaning.
 * FLOOR_READ became `ward:read` / `admission:read` — finding a patient without
 *   touching the record, which a technologist collecting a sample needs.
 *
 * scripts/check-guard-parity.ts asserts every identity role that reached these
 * routes before still does. It caught two it would have locked out.
 *
 * Patients are still deliberately absent. They see their own admission through
 * /me/admission below, which stays role-gated because it is identity-scoped:
 * it resolves the caller's own patient id rather than trusting one in the URL.
 */
const WARD_READ = requirePermission('ward:read');
const WARD_ADMIN = requirePermission('ward:administer');
const ADMISSION_READ = requirePermission('admission:read');

const WARD_KINDS = ['general', 'cabin', 'icu', 'ccu', 'hdu', 'maternity', 'emergency', 'isolation'] as const;
const BED_STATUSES = ['free', 'cleaning', 'blocked'] as const;

const departmentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().max(20).optional(),
  headDoctorId: z.string().optional(),
});

const wardSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(WARD_KINDS).default('general'),
  floor: z.string().trim().max(20).optional(),
  departmentId: z.string().optional(),
  branchId: z.string().trim().min(1).optional(),
});

const bedSchema = z.object({
  wardId: z.string().min(1),
  label: z.string().trim().min(1).max(20),
  dailyRateBdt: z.number().int().min(0).max(1_000_000).default(0),
  notes: z.string().trim().max(200).optional(),
});

const admitSchema = z.object({
  patientId: z.string().min(1),
  bedId: z.string().min(1),
  admittingDoctorId: z.string().optional(),
  reason: z.string().trim().max(300).optional(),
  diagnosis: z.string().trim().max(300).optional(),
  attendantName: z.string().trim().max(120).optional(),
  attendantPhone: z.string().trim().max(20).optional(),
});

/** A unique violation here is always a race on one of the two partial indexes. */
function raceMessage(e: unknown): string | null {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return null;
  const target = String((e.meta as { target?: unknown } | undefined)?.target ?? '');
  if (target.includes('per_patient')) return 'That patient is already admitted. Discharge the open admission first.';
  return 'That bed was taken a moment ago. Pick another one.';
}

function fail(reply: { status: (n: number) => { send: (b: unknown) => unknown } }, code: number, message: string) {
  return reply.status(code).send({ error: { code: code === 404 ? 'NOT_FOUND' : 'CONFLICT', message } });
}

export async function hospitalRoutes(app: FastifyInstance) {
  /* ── Overview ──────────────────────────────────────────────────────────── */

  app.get('/org/hospital/overview', { preHandler: WARD_READ }, async (request) => {
    const organizationId = request.user.orgId;
    const bw = await branchWhere(request);
    const [beds, admitted, wards, departments] = await Promise.all([
      prisma.bed.groupBy({ by: ['status'], where: { organizationId, ward: bw }, _count: true }),
      prisma.admission.count({ where: { organizationId, status: 'admitted', ward: bw } }),
      prisma.ward.findMany({
        where: { organizationId, active: true, ...bw },
        include: { _count: { select: { beds: true } }, department: { select: { name: true } } },
        orderBy: { name: 'asc' },
      }),
      prisma.department.count({ where: { organizationId, active: true } }),
    ]);

    const byStatus = Object.fromEntries(beds.map((b) => [b.status, b._count]));
    const total = beds.reduce((sum, b) => sum + b._count, 0);
    const occupied = byStatus.occupied ?? 0;

    // Per-ward occupancy, which is the number a duty manager actually looks at.
    //
    // Counted in ONE grouped query rather than one per ward. This screen is the
    // one a duty manager leaves open, and a hospital with forty wards was firing
    // forty extra round trips every time it refreshed — invisible on localhost,
    // a second of latency against a managed database.
    const occupiedByWard = new Map(
      (
        await prisma.bed.groupBy({
          by: ['wardId'],
          where: { organizationId, status: 'occupied', ward: bw },
          _count: { _all: true },
        })
      ).map((row) => [row.wardId, row._count._all]),
    );

    const wardRows = wards.map((w) => {
        const occ = occupiedByWard.get(w.id) ?? 0;
        return {
          id: w.id,
          name: w.name,
          kind: w.kind,
          floor: w.floor,
          department: w.department?.name ?? null,
          beds: w._count.beds,
          occupied: occ,
          free: w._count.beds - occ,
          occupancyPct: w._count.beds ? Math.round((occ / w._count.beds) * 100) : 0,
        };
    });

    return {
      kpis: [
        { label: 'Total beds', value: String(total) },
        { label: 'Occupied', value: String(occupied) },
        { label: 'Free', value: String(byStatus.free ?? 0) },
        { label: 'Occupancy', value: total ? `${Math.round((occupied / total) * 100)}%` : '0%' },
      ],
      admitted,
      departments,
      cleaning: byStatus.cleaning ?? 0,
      blocked: byStatus.blocked ?? 0,
      wards: wardRows,
    };
  });

  /* ── Departments ───────────────────────────────────────────────────────── */

  app.get('/org/hospital/departments', { preHandler: WARD_READ }, async (request) =>
    prisma.department.findMany({
      where: { organizationId: request.user.orgId },
      include: { headDoctor: { select: { id: true, user: { select: { name: true } } } }, _count: { select: { wards: true } } },
      orderBy: { name: 'asc' },
    }).then((rows) =>
      rows.map((d) => ({
        id: d.id,
        name: d.name,
        code: d.code,
        active: d.active,
        wards: d._count.wards,
        head: d.headDoctor?.user.name ?? null,
      })),
    ),
  );

  app.post('/org/hospital/departments', { preHandler: WARD_ADMIN }, async (request, reply) => {
    const body = departmentSchema.parse(request.body);
    // headDoctorId reaches the insert through the spread below; a department
    // here must not be headed by another clinic's doctor.
    await assertRefsInOrg(request.user.orgId, { doctorId: body.headDoctorId });
    try {
      return reply.status(201).send(
        await prisma.department.create({ data: { ...body, organizationId: request.user.orgId } }),
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return fail(reply, 409, 'A department with that name already exists.');
      }
      throw e;
    }
  });

  app.patch('/org/hospital/departments/:id', { preHandler: WARD_ADMIN }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = departmentSchema.partial().extend({ active: z.boolean().optional() }).parse(request.body);
    const owned = await prisma.department.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!owned) return fail(reply, 404, 'Department not found.');
    await assertRefsInOrg(request.user.orgId, { doctorId: body.headDoctorId });
    return prisma.department.update({ where: { id }, data: body });
  });

  /* ── Wards ─────────────────────────────────────────────────────────────── */

  app.get('/org/hospital/wards', { preHandler: WARD_READ }, async (request) =>
    prisma.ward.findMany({
      where: { organizationId: request.user.orgId, ...(await branchWhere(request)) },
      include: { department: { select: { name: true } }, _count: { select: { beds: true } } },
      orderBy: { name: 'asc' },
    }).then((rows) =>
      rows.map((w) => ({
        id: w.id,
        name: w.name,
        kind: w.kind,
        floor: w.floor,
        active: w.active,
        department: w.department?.name ?? null,
        beds: w._count.beds,
      })),
    ),
  );

  app.post('/org/hospital/wards', { preHandler: WARD_ADMIN }, async (request, reply) => {
    const body = wardSchema.parse(request.body);
    // departmentId reaches the insert through the spread below.
    await assertRefsInOrg(request.user.orgId, { departmentId: body.departmentId });
    try {
      return reply.status(201).send(
        await prisma.ward.create({ data: { ...body, branchId: await branchForCreate(request, body.branchId), organizationId: request.user.orgId } }),
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return fail(reply, 409, 'A ward with that name already exists.');
      }
      throw e;
    }
  });

  app.patch('/org/hospital/wards/:id', { preHandler: WARD_ADMIN }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = wardSchema.partial().extend({ active: z.boolean().optional() }).parse(request.body);
    const owned = await prisma.ward.findFirst({ where: { id, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) } });
    if (!owned) return fail(reply, 404, 'Ward not found.');
    await assertRefsInOrg(request.user.orgId, { departmentId: body.departmentId });
    // Moving a ward to another branch is allowed only to a branch the caller works at.
    return prisma.ward.update({ where: { id }, data: { ...body, branchId: body.branchId ? await branchForCreate(request, body.branchId) : undefined } });
  });

  /* ── Beds ──────────────────────────────────────────────────────────────── */

  app.get('/org/hospital/beds', { preHandler: WARD_READ }, async (request) => {
    const { wardId, status } = request.query as { wardId?: string; status?: string };
    const beds = await prisma.bed.findMany({
      where: {
        organizationId: request.user.orgId,
        ward: await branchWhere(request),
        ...(wardId ? { wardId } : {}),
        ...(status && status !== 'all' ? { status } : {}),
      },
      include: {
        ward: { select: { name: true, kind: true } },
        admissions: {
          where: { status: 'admitted' },
          take: 1,
          include: { patient: { select: { id: true, name: true, age: true, sex: true, phone: true } } },
        },
      },
      orderBy: [{ wardId: 'asc' }, { label: 'asc' }],
      take: 500,
    });

    return beds.map((b) => {
      const open = b.admissions[0];
      return {
        id: b.id,
        label: b.label,
        status: b.status,
        dailyRateBdt: b.dailyRateBdt,
        notes: b.notes,
        ward: b.ward.name,
        wardKind: b.ward.kind,
        patient: open?.patient.name ?? null,
        patientId: open?.patient.id ?? null,
        admissionId: open?.id ?? null,
        admittedAt: open?.admittedAt?.toISOString() ?? null,
      };
    });
  });

  app.post('/org/hospital/beds', { preHandler: WARD_ADMIN }, async (request, reply) => {
    const body = bedSchema.parse(request.body);
    const ward = await prisma.ward.findFirst({ where: { id: body.wardId, organizationId: request.user.orgId, ...(await ownBranchesWhere(request)) } });
    if (!ward) return fail(reply, 404, 'Ward not found.');
    try {
      return reply.status(201).send(
        await prisma.bed.create({ data: { ...body, organizationId: request.user.orgId } }),
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return fail(reply, 409, `Bed ${body.label} already exists in that ward.`);
      }
      throw e;
    }
  });

  /**
   * Change a bed's own status — cleaning done, bed blocked for maintenance.
   *
   * `occupied` is deliberately not accepted: that status belongs to admitting,
   * and letting it be set by hand is how a bed ends up marked full with nobody
   * in it, or free with a patient in it.
   */
  app.patch('/org/hospital/beds/:id', { preHandler: requirePermission('bed:update') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        status: z.enum(BED_STATUSES).optional(),
        dailyRateBdt: z.number().int().min(0).max(1_000_000).optional(),
        notes: z.string().trim().max(200).optional(),
      })
      .parse(request.body);

    const bed = await prisma.bed.findFirst({ where: { id, organizationId: request.user.orgId, ward: await ownBranchesWhere(request) } });
    if (!bed) return fail(reply, 404, 'Bed not found.');
    if (body.status && bed.status === 'occupied') {
      return fail(reply, 409, 'That bed has a patient in it. Discharge or transfer them first.');
    }
    return prisma.bed.update({ where: { id }, data: body });
  });

  /* ── Admissions ────────────────────────────────────────────────────────── */

  app.get('/org/hospital/admissions', { preHandler: ADMISSION_READ }, async (request) => {
    const { status = 'admitted' } = request.query as { status?: string };
    const rows = await prisma.admission.findMany({
      where: { organizationId: request.user.orgId, ward: await branchWhere(request), ...(status === 'all' ? {} : { status }) },
      include: {
        patient: { select: { id: true, name: true, age: true, sex: true, phone: true, blood: true } },
        bed: { select: { label: true } },
        ward: { select: { name: true, kind: true } },
        admittingDoctor: { select: { user: { select: { name: true } } } },
      },
      orderBy: { admittedAt: 'desc' },
      take: 300,
    });

    return rows.map((a) => {
      const until = a.dischargedAt ?? new Date();
      const days = Math.max(1, Math.ceil((until.getTime() - a.admittedAt.getTime()) / 86_400_000));
      return {
        id: a.id,
        status: a.status,
        patient: a.patient.name,
        patientId: a.patient.id,
        age: a.patient.age,
        sex: a.patient.sex,
        blood: a.patient.blood,
        phone: a.patient.phone,
        ward: a.ward.name,
        wardKind: a.ward.kind,
        bed: a.bed.label,
        doctor: a.admittingDoctor?.user.name ?? null,
        reason: a.reason,
        diagnosis: a.diagnosis,
        attendantName: a.attendantName,
        attendantPhone: a.attendantPhone,
        admittedAt: a.admittedAt.toISOString(),
        dischargedAt: a.dischargedAt?.toISOString() ?? null,
        dischargeType: a.dischargeType,
        days,
      };
    });
  });

  app.post('/org/hospital/admissions', { preHandler: requirePermission('admission:create') }, async (request, reply) => {
    const body = admitSchema.parse(request.body);
    const organizationId = request.user.orgId;
    // The bed and patient are checked below; the admitting doctor, shown by
    // name on the bed board and the stay, was written straight from the body.
    await assertRefsInOrg(organizationId, { doctorId: body.admittingDoctorId });

    const [bed, patient] = await Promise.all([
      prisma.bed.findFirst({ where: { id: body.bedId, organizationId, ward: await ownBranchesWhere(request) } }),
      prisma.patient.findFirst({ where: { id: body.patientId, organizationId } }),
    ]);
    if (!bed) return fail(reply, 404, 'Bed not found.');
    if (!patient) return fail(reply, 404, 'Patient not found.');
    if (bed.status !== 'free') {
      return fail(reply, 409, `That bed is ${bed.status}. Pick a free one.`);
    }

    try {
      const admission = await prisma.$transaction(async (tx) => {
        const created = await tx.admission.create({
          data: {
            organizationId,
            patientId: body.patientId,
            bedId: body.bedId,
            wardId: bed.wardId,
            admittingDoctorId: body.admittingDoctorId,
            reason: body.reason,
            diagnosis: body.diagnosis,
            attendantName: body.attendantName,
            attendantPhone: body.attendantPhone,
          },
        });
        await tx.bed.update({ where: { id: body.bedId }, data: { status: 'occupied' } });
        await tx.historyEvent.create({
          data: {
            patientId: body.patientId,
            type: 'Admitted',
            cat: 'admission',
            eventDate: new Date(),
            summary: `Admitted to ${bed.label}${body.reason ? ` — ${body.reason}` : ''}`,
          },
        });
        return created;
      });
      return reply.status(201).send(admission);
    } catch (e) {
      const race = raceMessage(e);
      if (race) return fail(reply, 409, race);
      throw e;
    }
  });

  app.post('/org/hospital/admissions/:id/transfer', { preHandler: requirePermission('admission:transfer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ toBedId: z.string().min(1), reason: z.string().trim().max(200).optional() }).parse(request.body);
    const organizationId = request.user.orgId;

    const own = await ownBranchesWhere(request);
    const admission = await prisma.admission.findFirst({ where: { id, organizationId, status: 'admitted', ward: own } });
    if (!admission) return fail(reply, 404, 'No open admission to move.');
    const toBed = await prisma.bed.findFirst({ where: { id: body.toBedId, organizationId, ward: own } });
    if (!toBed) return fail(reply, 404, 'Destination bed not found.');
    if (toBed.status !== 'free') return fail(reply, 409, `That bed is ${toBed.status}. Pick a free one.`);

    try {
      return await prisma.$transaction(async (tx) => {
        // The vacated bed goes to cleaning, never straight back to free.
        await tx.bed.update({ where: { id: admission.bedId }, data: { status: 'cleaning' } });
        await tx.bed.update({ where: { id: toBed.id }, data: { status: 'occupied' } });
        await tx.bedTransfer.create({
          data: {
            admissionId: admission.id,
            fromBedId: admission.bedId,
            toBedId: toBed.id,
            reason: body.reason,
            movedById: request.user.sub,
          },
        });
        return tx.admission.update({
          where: { id: admission.id },
          data: { bedId: toBed.id, wardId: toBed.wardId },
        });
      });
    } catch (e) {
      const race = raceMessage(e);
      if (race) return fail(reply, 409, race);
      throw e;
    }
  });

  app.post('/org/hospital/admissions/:id/discharge', { preHandler: requirePermission('admission:discharge') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        summary: z.string().trim().max(4000).optional(),
        dischargeType: z.enum(['recovered', 'referred', 'dama', 'absconded', 'expired']).default('recovered'),
      })
      .parse(request.body ?? {});
    const organizationId = request.user.orgId;

    const admission = await prisma.admission.findFirst({
      where: { id, organizationId, status: 'admitted', ward: await ownBranchesWhere(request) },
      include: { bed: { select: { id: true, label: true } } },
    });
    if (!admission) return fail(reply, 404, 'No open admission to discharge.');

    return prisma.$transaction(async (tx) => {
      const closed = await tx.admission.update({
        where: { id: admission.id },
        data: {
          status: 'discharged',
          dischargedAt: new Date(),
          dischargeSummary: body.summary,
          dischargeType: body.dischargeType,
        },
      });
      // Cleaning, not free: a bed needs turning over before the next patient.
      await tx.bed.update({ where: { id: admission.bed.id }, data: { status: 'cleaning' } });
      await tx.historyEvent.create({
        data: {
          patientId: admission.patientId,
          type: 'Discharged',
          cat: 'admission',
          eventDate: new Date(),
          summary: `Discharged from ${admission.bed.label} (${body.dischargeType})`,
        },
      });
      return closed;
    });
  });

  /* ── The patient's own stay ────────────────────────────────────────────── */

  /**
   * What the admitted patient themselves may see.
   *
   * Deliberately a separate endpoint rather than a role added to the ward
   * lists: this resolves the caller's own patient record and returns at most
   * one admission — theirs. There is no id parameter to tamper with, so no way
   * to read a neighbour's bed by changing a number in a URL.
   */
  app.get('/me/admission', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: request.user.sub },
      select: { patientId: true },
    });
    if (!profile) return { admitted: false, admission: null };

    const stay = await prisma.admission.findFirst({
      where: { patientId: profile.patientId, status: 'admitted' },
      include: {
        bed: { select: { label: true } },
        ward: { select: { name: true, kind: true } },
        admittingDoctor: { select: { user: { select: { name: true } } } },
      },
      orderBy: { admittedAt: 'desc' },
    });
    if (!stay) return { admitted: false, admission: null };

    const days = Math.max(1, Math.ceil((Date.now() - stay.admittedAt.getTime()) / 86_400_000));
    return {
      admitted: true,
      admission: {
        id: stay.id,
        ward: stay.ward.name,
        wardKind: stay.ward.kind,
        bed: stay.bed.label,
        doctor: stay.admittingDoctor?.user.name ?? null,
        reason: stay.reason,
        admittedAt: stay.admittedAt.toISOString(),
        days,
        attendantName: stay.attendantName,
        attendantPhone: stay.attendantPhone,
      },
    };
  });
}
