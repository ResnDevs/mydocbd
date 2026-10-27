import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

const submitSchema = z.object({
  doctorId: z.string().min(1),
  appointmentId: z.string().optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

async function patientForUser(userId: string) {
  const profile = await prisma.patientProfile.findUnique({
    where: { userId },
    include: { patient: true },
  });
  return profile?.patient ?? null;
}

function summarize(reviews: { rating: number }[]) {
  const count = reviews.length;
  const average = count ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
  return { average, count };
}

export async function reviewRoutes(app: FastifyInstance) {
  /** Patient submits / updates their rating for a doctor (one per doctor, editable). */
  app.post('/reviews', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = submitSchema.parse(request.body);
    const patient = await patientForUser(request.user.sub);
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });

    const doctor = await prisma.doctorProfile.findFirst({
      where: { id: body.doctorId, user: { organizationId: request.user.orgId } },
    });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found' } });

    // Only patients who have actually seen this doctor may review.
    const seen = await prisma.appointment.findFirst({
      where: { patientId: patient.id, doctorId: body.doctorId },
      select: { id: true },
    });
    if (!seen) {
      return reply
        .status(403)
        .send({ error: { code: 'NO_VISIT', message: 'You can only review a doctor you have an appointment with' } });
    }

    const review = await prisma.doctorReview.upsert({
      where: { doctorId_patientId: { doctorId: body.doctorId, patientId: patient.id } },
      create: {
        organizationId: request.user.orgId,
        doctorId: body.doctorId,
        patientId: patient.id,
        appointmentId: body.appointmentId,
        rating: body.rating,
        comment: body.comment,
      },
      update: { rating: body.rating, comment: body.comment, status: 'published' },
    });
    return reply.status(201).send({ id: review.id, rating: review.rating, comment: review.comment });
  });

  /** Public-to-org rating summary + published reviews for a doctor. */
  app.get('/doctors/:doctorId/reviews', { preHandler: requireAuth }, async (request) => {
    const { doctorId } = request.params as { doctorId: string };
    const reviews = await prisma.doctorReview.findMany({
      where: { doctorId, organizationId: request.user.orgId, status: 'published' },
      orderBy: { createdAt: 'desc' },
      include: { patient: { select: { name: true, init: true } } },
    });
    return {
      ...summarize(reviews),
      items: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        patientName: r.patient.name,
        patientInit: r.patient.init,
        createdAt: r.createdAt,
      })),
    };
  });

  /** Doctors see their own aggregate rating + recent comments. */
  app.get('/doctor/reviews', { preHandler: requireRole('doctor') }, async (request) => {
    const profile = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return { average: 0, count: 0, items: [] };
    const reviews = await prisma.doctorReview.findMany({
      where: { doctorId: profile.id, status: 'published' },
      orderBy: { createdAt: 'desc' },
      include: { patient: { select: { name: true, init: true } } },
    });
    return {
      ...summarize(reviews),
      items: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        patientName: r.patient.name,
        patientInit: r.patient.init,
        createdAt: r.createdAt,
      })),
    };
  });

  /** Patient: doctors they have seen + their own existing review (so the UI can prompt a rating). */
  app.get('/me/reviewable-doctors', { preHandler: requireRole('patient') }, async (request, reply) => {
    const patient = await patientForUser(request.user.sub);
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });

    const appts = await prisma.appointment.findMany({
      where: { patientId: patient.id },
      orderBy: { slotAt: 'desc' },
    });
    const doctorIds = [...new Set(appts.map((a) => a.doctorId))];
    if (!doctorIds.length) return [];

    const [doctors, myReviews] = await Promise.all([
      prisma.doctorProfile.findMany({
        where: { id: { in: doctorIds } },
        include: { user: { select: { name: true } } },
      }),
      prisma.doctorReview.findMany({ where: { patientId: patient.id, doctorId: { in: doctorIds } } }),
    ]);
    const reviewByDoctor = new Map(myReviews.map((r) => [r.doctorId, r]));
    return doctors.map((d) => {
      const mine = reviewByDoctor.get(d.id);
      const lastAppt = appts.find((a) => a.doctorId === d.id);
      return {
        doctorId: d.id,
        doctorName: d.user.name,
        spec: d.spec,
        lastVisitAt: lastAppt?.slotAt ?? null,
        myRating: mine?.rating ?? null,
        myComment: mine?.comment ?? null,
      };
    });
  });

  /** Admin moderation: list all reviews and hide/publish. */
  app.get('/admin/reviews', { preHandler: requirePermission('review:read') }, async (request) => {
    const reviews = await prisma.doctorReview.findMany({
      where: { organizationId: request.user.orgId },
      orderBy: { createdAt: 'desc' },
      include: {
        patient: { select: { name: true } },
        doctor: { include: { user: { select: { name: true } } } },
      },
    });
    return reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      status: r.status,
      patientName: r.patient.name,
      doctorName: r.doctor.user.name,
      createdAt: r.createdAt,
    }));
  });

  app.patch('/admin/reviews/:id', { preHandler: requirePermission('review:moderate') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { status } = z.object({ status: z.enum(['published', 'hidden']) }).parse(request.body);
    const existing = await prisma.doctorReview.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Review not found' } });
    const updated = await prisma.doctorReview.update({ where: { id }, data: { status } });
    return { id: updated.id, status: updated.status };
  });
}
