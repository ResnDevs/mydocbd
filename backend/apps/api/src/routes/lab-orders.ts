import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requirePermission } from '../plugins/permissions.js';
import { requireRole, requireActiveSubscription } from '../plugins/auth-guard.js';
import { notifyUser } from '../services/push.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';

const LAB_STATUSES = ['requested', 'scheduled', 'sample_collected', 'completed', 'cancelled'] as const;

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

async function resolveDoctorProfileId(userId: string) {
  const doctor = await prisma.doctorProfile.findUnique({ where: { userId }, select: { id: true } });
  return doctor?.id ?? null;
}

async function patientUserId(patientId: string) {
  const profile = await prisma.patientProfile.findFirst({ where: { patientId }, select: { userId: true } });
  return profile?.userId ?? null;
}

export async function labOrderRoutes(app: FastifyInstance) {
  app.get('/lab-orders', { preHandler: [requirePermission('laborder:read'), requireActiveSubscription] }, async (request) => {
    const q = z
      .object({
        status: z.enum(LAB_STATUSES).optional(),
        patientId: z.string().optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(request.query);

    const rows = await prisma.labOrder.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(q.status ? { status: q.status } : {}),
        ...(q.patientId ? { patientId: q.patientId } : {}),
      },
      include: {
        patient: { select: { id: true, name: true, phone: true } },
        doctor: { select: { id: true, user: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: q.limit ?? 100,
    });

    return {
      items: rows.map((r) => ({
        id: r.id,
        patientId: r.patientId,
        patientName: r.patient.name,
        patientPhone: r.patient.phone,
        doctorId: r.doctorId,
        doctorName: r.doctor?.user.name ?? null,
        chamberId: r.chamberId,
        tests: asStringArray(r.tests),
        status: r.status,
        homeCollection: r.homeCollection,
        preferredAt: r.preferredAt?.toISOString() ?? null,
        note: r.note,
        resultNote: r.resultNote,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
  });

  app.post('/lab-orders', { preHandler: [requirePermission('laborder:create'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({
        patientId: z.string().min(1),
        tests: z.array(z.string().trim().min(1)).min(1).max(30),
        homeCollection: z.boolean().optional(),
        preferredAt: z.string().datetime().optional().nullable(),
        note: z.string().max(1000).optional().nullable(),
        chamberId: z.string().optional().nullable(),
      })
      .parse(request.body);

    const patient = await prisma.patient.findFirst({
      where: { id: body.patientId, organizationId: request.user.orgId },
      select: { id: true, name: true },
    });
    if (!patient) return reply.code(404).send({ error: { message: 'Patient not found' } });
    await assertRefsInOrg(request.user.orgId, { chamberId: body.chamberId });

    const doctorId = request.user.role === 'doctor' ? await resolveDoctorProfileId(request.user.sub) : null;

    // The order kept the tests as names and nothing made items of them, so the
    // worksheet had no panel to expand and billing the order found nothing to
    // price. Each name is matched against this clinic's own catalogue, by code
    // or name; one it does not know stays a free-text item at no price.
    const catalogue = await prisma.labTest.findMany({
      where: {
        organizationId: request.user.orgId,
        OR: [{ code: { in: body.tests, mode: 'insensitive' } }, { name: { in: body.tests, mode: 'insensitive' } }],
      },
      select: { id: true, code: true, name: true, priceBdt: true },
    });
    const match = (asked: string) =>
      catalogue.find((t) => t.code.toLowerCase() === asked.toLowerCase()) ??
      catalogue.find((t) => t.name.toLowerCase() === asked.toLowerCase());

    const order = await prisma.labOrder.create({
      data: {
        items: {
          create: body.tests.map((asked) => {
            const test = match(asked);
            return test ? { testId: test.id, name: test.name, priceBdt: test.priceBdt } : { name: asked, priceBdt: 0 };
          }),
        },
        organizationId: request.user.orgId,
        patientId: patient.id,
        doctorId,
        chamberId: body.chamberId ?? null,
        orderedById: request.user.sub,
        tests: body.tests,
        homeCollection: body.homeCollection ?? false,
        preferredAt: body.preferredAt ? new Date(body.preferredAt) : null,
        note: body.note ?? null,
        status: 'requested',
      },
    });

    const uid = await patientUserId(patient.id);
    if (uid) {
      await notifyUser(uid, 'lab', `Lab order placed: ${body.tests.slice(0, 3).join(', ')}`, JSON.stringify({ labOrderId: order.id })).catch(
        () => undefined,
      );
    }

    return {
      id: order.id,
      status: order.status,
      tests: asStringArray(order.tests),
      createdAt: order.createdAt.toISOString(),
    };
  });

  app.patch('/lab-orders/:id', { preHandler: [requirePermission('laborder:update'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        status: z.enum(LAB_STATUSES).optional(),
        resultNote: z.string().max(2000).optional().nullable(),
        preferredAt: z.string().datetime().optional().nullable(),
        note: z.string().max(1000).optional().nullable(),
      })
      .parse(request.body);

    const existing = await prisma.labOrder.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { patient: { select: { id: true, name: true } } },
    });
    if (!existing) return reply.code(404).send({ error: { message: 'Lab order not found' } });

    const updated = await prisma.labOrder.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.resultNote !== undefined ? { resultNote: body.resultNote } : {}),
        ...(body.preferredAt !== undefined
          ? { preferredAt: body.preferredAt ? new Date(body.preferredAt) : null }
          : {}),
        ...(body.note !== undefined ? { note: body.note } : {}),
      },
    });

    if (body.status && body.status !== existing.status) {
      const uid = await patientUserId(existing.patientId);
      if (uid) {
        await notifyUser(
          uid,
          'lab',
          `Lab order ${body.status.replace(/_/g, ' ')}: ${asStringArray(updated.tests).slice(0, 3).join(', ')}`,
          JSON.stringify({ labOrderId: updated.id, status: body.status }),
        ).catch(() => undefined);
      }
    }

    return {
      id: updated.id,
      status: updated.status,
      resultNote: updated.resultNote,
      updatedAt: updated.updatedAt.toISOString(),
    };
  });

  app.get('/me/lab-orders', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findFirst({
      where: { userId: request.user.sub },
      select: { patientId: true },
    });
    if (!profile?.patientId) return reply.code(404).send({ error: { message: 'Patient profile not found' } });

    const rows = await prisma.labOrder.findMany({
      where: { patientId: profile.patientId, organizationId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return {
      items: rows.map((r) => ({
        id: r.id,
        tests: asStringArray(r.tests),
        status: r.status,
        homeCollection: r.homeCollection,
        preferredAt: r.preferredAt?.toISOString() ?? null,
        note: r.note,
        resultNote: r.resultNote,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });

  app.post('/me/lab-orders', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = z
      .object({
        tests: z.array(z.string().trim().min(1)).min(1).max(20),
        homeCollection: z.boolean().optional(),
        preferredAt: z.string().datetime().optional().nullable(),
        note: z.string().max(1000).optional().nullable(),
      })
      .parse(request.body);

    const profile = await prisma.patientProfile.findFirst({
      where: { userId: request.user.sub },
      select: { patientId: true },
    });
    if (!profile?.patientId) return reply.code(404).send({ error: { message: 'Patient profile not found' } });

    const order = await prisma.labOrder.create({
      data: {
        organizationId: request.user.orgId,
        patientId: profile.patientId,
        orderedById: request.user.sub,
        tests: body.tests,
        homeCollection: body.homeCollection ?? false,
        preferredAt: body.preferredAt ? new Date(body.preferredAt) : null,
        note: body.note ?? null,
        status: 'requested',
      },
    });

    return { id: order.id, status: order.status, tests: asStringArray(order.tests) };
  });
}
