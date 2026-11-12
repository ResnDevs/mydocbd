import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

/**
 * Clinical notes: written as a draft, signed by their author, never edited
 * after.
 *
 *   draft --sign (author)--> signed --amend (note:amend)--> amended
 *                                          \-> a new signed note, amendsId = the original
 *
 * A draft is its author's alone: nobody else sees it, edits it, signs it or
 * discards it. Once signed the text is the record. A correction is a new
 * signed note that names the note it corrects and why; the original is marked
 * amended and stays readable. Each step is a conditional update on the status
 * it moves from, and amendsId is unique, so a note is amended once -- the
 * amendment itself is amended if it is wrong too.
 */

const KINDS = ['progress', 'consult', 'procedure', 'discharge', 'other'] as const;
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });
const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

type Note = Awaited<ReturnType<typeof prisma.clinicalNote.findFirstOrThrow>> & { amendedBy?: { id: string } | null };
const serialize = (n: Note) => ({
  id: n.id,
  patientId: n.patientId,
  kind: n.kind,
  body: n.body,
  status: n.status,
  authorId: n.authorId,
  authorName: n.authorName,
  signedAt: n.signedAt?.toISOString() ?? null,
  amendsId: n.amendsId,
  amendReason: n.amendReason,
  amendedById: n.amendedBy?.id ?? null,
  createdAt: n.createdAt.toISOString(),
  updatedAt: n.updatedAt.toISOString(),
});

/** Why a step on a note was refused: absent (here), or present in the wrong state. */
async function refuse(orgId: string, id: string, userId: string, step: string): Promise<never> {
  const n = await prisma.clinicalNote.findFirst({ where: { id, organizationId: orgId }, select: { status: true, authorId: true } });
  // Someone else's draft does not exist as far as the caller can tell.
  if (!n || (n.status === 'draft' && n.authorId !== userId)) throw fail(404, 'Note not found');
  throw fail(409, `This note is ${n.status} and cannot be ${step}`);
}

export async function clinicalNoteRoutes(app: FastifyInstance) {
  app.get('/patients/:id/notes', { preHandler: [requirePermission('note:read'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const patient = await prisma.patient.findFirst({ where: { id, organizationId: orgId }, select: { id: true } });
    if (!patient) return reply.status(404).send({ error: { message: 'Patient not found' } });
    const rows = await prisma.clinicalNote.findMany({
      where: { organizationId: orgId, patientId: id, OR: [{ status: { not: 'draft' } }, { authorId: request.user.sub }] },
      include: { amendedBy: { select: { id: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { notes: rows.map(serialize) };
  });

  app.post('/patients/:id/notes', { preHandler: [requirePermission('note:create'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ kind: z.enum(KINDS), body: z.string().trim().min(1).max(20_000) }).parse(request.body);
    const orgId = request.user.orgId;
    const patient = await prisma.patient.findFirst({ where: { id, organizationId: orgId }, select: { id: true } });
    if (!patient) return reply.status(404).send({ error: { message: 'Patient not found' } });
    const who = actor(request);
    const n = await prisma.clinicalNote.create({ data: { organizationId: orgId, patientId: id, kind: body.kind, body: body.body, authorId: who.id, authorName: who.name } });
    return reply.status(201).send(serialize(n));
  });

  /** A draft is rewritten by its author until it is signed. */
  app.patch('/notes/:id', { preHandler: [requirePermission('note:create'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ kind: z.enum(KINDS).optional(), body: z.string().trim().min(1).max(20_000).optional() }).parse(request.body);
    const orgId = request.user.orgId;
    const moved = await prisma.clinicalNote.updateMany({ where: { id, organizationId: orgId, authorId: request.user.sub, status: 'draft' }, data: body });
    if (moved.count !== 1) await refuse(orgId, id, request.user.sub, 'edited');
    return serialize(await prisma.clinicalNote.findUniqueOrThrow({ where: { id }, include: { amendedBy: { select: { id: true } } } }));
  });

  app.delete('/notes/:id', { preHandler: [requirePermission('note:create'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const gone = await prisma.clinicalNote.deleteMany({ where: { id, organizationId: orgId, authorId: request.user.sub, status: 'draft' } });
    if (gone.count !== 1) await refuse(orgId, id, request.user.sub, 'discarded');
    return reply.status(204).send();
  });

  /** Only the author signs: a signature says "I wrote this". */
  app.post('/notes/:id/sign', { preHandler: [requirePermission('note:sign'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const moved = await prisma.clinicalNote.updateMany({
      where: { id, organizationId: orgId, authorId: request.user.sub, status: 'draft' },
      data: { status: 'signed', signedAt: new Date() },
    });
    if (moved.count !== 1) await refuse(orgId, id, request.user.sub, 'signed');
    return serialize(await prisma.clinicalNote.findUniqueOrThrow({ where: { id }, include: { amendedBy: { select: { id: true } } } }));
  });

  /**
   * Correct a signed note. The amendment is written and signed in one step by
   * the person amending, with the reason, and the original is marked amended.
   */
  app.post('/notes/:id/amend', { preHandler: [requirePermission('note:amend'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ body: z.string().trim().min(1).max(20_000), reason: z.string().trim().min(3).max(500) }).parse(request.body);
    const orgId = request.user.orgId;
    const who = actor(request);
    const created = await prisma.$transaction(async (tx) => {
      const original = await tx.clinicalNote.findFirst({ where: { id, organizationId: orgId }, select: { patientId: true, kind: true } });
      const moved = await tx.clinicalNote.updateMany({ where: { id, organizationId: orgId, status: 'signed' }, data: { status: 'amended' } });
      if (moved.count !== 1 || !original) return null;
      return tx.clinicalNote.create({
        data: {
          organizationId: orgId,
          patientId: original.patientId,
          kind: original.kind,
          body: body.body,
          status: 'signed',
          signedAt: new Date(),
          authorId: who.id,
          authorName: who.name,
          amendsId: id,
          amendReason: body.reason,
        },
      });
    });
    if (!created) await refuse(orgId, id, request.user.sub, 'amended');
    return reply.status(201).send(serialize(created!));
  });
}
