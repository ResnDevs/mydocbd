import type { FastifyInstance } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';

/**
 * Duplicate patients: finding them, and merging one into the other.
 *
 * Candidates are pairs in the same clinic with the same name (case and spacing
 * ignored) and either the same phone, or the same sex and an age within a
 * year. A shared phone alone is not enough: families here often register
 * under one number.
 *
 * A merge moves every row that points at the duplicate onto the record it is
 * merged into, then deletes the duplicate and keeps its id as an alias, so a
 * printed card or an old lab slip still finds the patient. The tables are
 * found from the database's own foreign keys at merge time, so a table added
 * later is carried along without anyone remembering to list it here -- a merge
 * that missed one would delete that table's rows with the duplicate.
 *
 * Refused rather than guessed at: two patients who each have a login, and two
 * who are each currently admitted. A doctor reviewed by both keeps the review
 * already on the surviving record.
 */

/** Columns that reference Patient.id, read from the catalogue. */
async function patientReferences(tx: Prisma.TransactionClient) {
  return tx.$queryRaw<{ table: string; column: string }[]>`
    SELECT kcu.table_name AS "table", kcu.column_name AS "column"
    FROM information_schema.referential_constraints rc
    JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = rc.constraint_name AND kcu.constraint_schema = rc.constraint_schema
    JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = rc.unique_constraint_name AND ccu.constraint_schema = rc.unique_constraint_schema
    WHERE ccu.table_name = 'Patient' AND ccu.column_name = 'id' AND kcu.table_schema = current_schema()`;
}

export async function patientMergeRoutes(app: FastifyInstance) {
  app.get('/patients/duplicates', { preHandler: [requirePermission('patient:merge'), requireActiveSubscription] }, async (request) => {
    const orgId = request.user.orgId;
    const pairs = await prisma.$queryRaw<{ a: string; b: string; reason: string }[]>`
      SELECT p1.id AS a, p2.id AS b,
             CASE WHEN p1.phone = p2.phone THEN 'same name and phone' ELSE 'same name, sex and age' END AS reason
      FROM "Patient" p1
      JOIN "Patient" p2
        ON p2."organizationId" = p1."organizationId" AND p1.id < p2.id
       AND lower(regexp_replace(btrim(p1.name), '\\s+', ' ', 'g')) = lower(regexp_replace(btrim(p2.name), '\\s+', ' ', 'g'))
       AND (p1.phone = p2.phone OR (p1.sex = p2.sex AND abs(p1.age - p2.age) <= 1))
      WHERE p1."organizationId" = ${orgId}
      -- Newest first: a duplicate is usually made by today's registration, and
      -- the cap must not hide it behind old pairs.
      ORDER BY greatest(p1."createdAt", p2."createdAt") DESC
      LIMIT 100`;
    const ids = [...new Set(pairs.flatMap((p) => [p.a, p.b]))];
    const people = await prisma.patient.findMany({ where: { id: { in: ids }, organizationId: orgId }, select: { id: true, name: true, age: true, sex: true, phone: true, createdAt: true } });
    const byId = new Map(people.map((p) => [p.id, { ...p, createdAt: p.createdAt.toISOString() }]));
    return { pairs: pairs.filter((p) => byId.has(p.a) && byId.has(p.b)).map((p) => ({ a: byId.get(p.a), b: byId.get(p.b), reason: p.reason })) };
  });

  /** Merge :id (the duplicate) into body.intoId (the record that stays). */
  app.post('/patients/:id/merge', { preHandler: [requirePermission('patient:merge'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { intoId, reason } = z.object({ intoId: z.string().min(1), reason: z.string().trim().min(3).max(300) }).parse(request.body);
    if (id === intoId) return reply.status(400).send({ error: { message: 'A patient cannot be merged into themselves' } });
    const orgId = request.user.orgId;

    const outcome = await prisma.$transaction(
      async (tx) => {
        // Both rows locked in a fixed order, so two merges of the same pair, or
        // crossed merges, queue instead of deadlocking or racing.
        const [first, second] = [id, intoId].sort();
        const locked = await tx.$queryRaw<{ id: string; name: string }[]>`
          SELECT id, name FROM "Patient" WHERE id IN (${first}, ${second}) AND "organizationId" = ${orgId} ORDER BY id FOR UPDATE`;
        if (locked.length !== 2) return { status: 404, message: 'Patient not found' } as const;
        const from = locked.find((p) => p.id === id)!;
        const into = locked.find((p) => p.id === intoId)!;

        const logins = await tx.patientProfile.count({ where: { patientId: { in: [id, intoId] } } });
        if (logins === 2) return { status: 409, message: 'Both records have a patient login; one must be removed before they can be merged' } as const;
        const admitted = await tx.admission.count({ where: { patientId: { in: [id, intoId] }, status: 'admitted' } });
        if (admitted === 2) return { status: 409, message: 'Both records are currently admitted; discharge one first' } as const;

        // A doctor reviewed by both: the surviving record keeps its own review.
        const reviewed = await tx.doctorReview.findMany({ where: { patientId: intoId }, select: { doctorId: true } });
        const droppedReviews = reviewed.length
          ? (await tx.doctorReview.deleteMany({ where: { patientId: id, doctorId: { in: reviewed.map((r) => r.doctorId) } } })).count
          : 0;

        const moved: Record<string, number> = {};
        for (const ref of await patientReferences(tx)) {
          const n = await tx.$executeRawUnsafe(`UPDATE "${ref.table.replace(/"/g, '')}" SET "${ref.column.replace(/"/g, '')}" = $1 WHERE "${ref.column.replace(/"/g, '')}" = $2`, intoId, id);
          if (n) moved[`${ref.table}.${ref.column}`] = n;
        }
        await tx.patient.delete({ where: { id } });
        await tx.patientAlias.create({ data: { oldId: id, organizationId: orgId, patientId: intoId, mergedById: request.user.sub, mergedByName: request.user.name ?? 'Staff' } });
        await tx.auditLog.create({
          data: {
            organizationId: orgId,
            actorId: request.user.sub,
            actorName: request.user.name ?? 'Staff',
            actorRole: request.user.role,
            action: 'patient.merged',
            target: intoId,
            detail: `${id} (${from.name}) merged into ${intoId} (${into.name}): ${reason}`,
          },
        });
        return { status: 200, moved, droppedReviews } as const;
      },
      { timeout: 30_000 },
    );
    if (outcome.status !== 200) return reply.status(outcome.status).send({ error: { message: outcome.message } });
    return { mergedId: id, intoId, moved: outcome.moved, droppedDuplicateReviews: outcome.droppedReviews };
  });

  /** Where an old id went: a merged patient's former id resolves to the record it was merged into. */
  app.get('/patients/resolve/:id', { preHandler: [requirePermission('patient:read'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const p = await prisma.patient.findFirst({ where: { id, organizationId: orgId }, select: { id: true } });
    if (p) return { id: p.id, merged: false };
    const alias = await prisma.patientAlias.findFirst({ where: { oldId: id, organizationId: orgId }, select: { patientId: true } });
    if (!alias) return reply.status(404).send({ error: { message: 'Patient not found' } });
    return { id: alias.patientId, merged: true };
  });
}
