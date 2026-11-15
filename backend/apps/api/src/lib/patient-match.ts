import { Prisma, prisma } from '@connected-care/db';
import { nameKey, normalName } from './name-key.js';

/**
 * Which patients of one clinic may be the same person.
 *
 * A pair is proposed for the exact name (case and spacing aside) with the same
 * phone, or with the same sex and an age within a year; or for the same
 * phonetic key (lib/name-key.ts) with the same sex and either the same phone
 * or an age within a year. A similar name on a shared phone with a different
 * sex is a family, not a duplicate. Nothing here merges: it proposes.
 */

export const REASONS = {
  1: 'same name and phone',
  2: 'same name, sex and age',
  3: 'similar name, same phone and sex',
  4: 'similar name, same sex and age',
} as const;
export type Strength = keyof typeof REASONS;

/** SQL for "the same name but for case and spacing", matching normalName(). */
const norm = (col: Prisma.Sql) => Prisma.sql`lower(regexp_replace(btrim(${col}), '\\s+', ' ', 'g'))`;

/**
 * Bring the clinic's keys up to date: any patient whose key was never set, or
 * was computed from a name the row no longer has -- whoever wrote it. Called
 * before keys are read, so a writer that forgot the key, a row from before
 * the column existed, or a name changed by hand cannot hide a duplicate.
 * Bounded: a first run over a large registry does `max` rows and says there
 * are more.
 */
export async function refreshNameKeys(orgId: string, max = 20_000): Promise<{ refreshed: number; more: boolean }> {
  let refreshed = 0;
  while (refreshed < max) {
    const rows = await prisma.$queryRaw<Array<{ id: string; name: string }>>`
      SELECT "id", "name" FROM "Patient"
      WHERE "organizationId" = ${orgId} AND ("nameKey" IS NULL OR "nameKeyFor" IS DISTINCT FROM "name")
      LIMIT 500`;
    if (rows.length === 0) return { refreshed, more: false };
    const ids = rows.map((r) => r.id);
    const names = rows.map((r) => r.name);
    const keys = rows.map((r) => nameKey(r.name));
    // Only where the name is still the one the key was computed from.
    await prisma.$executeRaw`
      UPDATE "Patient" p SET "nameKey" = v.key, "nameKeyFor" = v.name
      FROM unnest(${ids}::text[], ${names}::text[], ${keys}::text[]) AS v(id, name, key)
      WHERE p."id" = v.id AND p."name" = v.name AND p."organizationId" = ${orgId}`;
    refreshed += rows.length;
  }
  return { refreshed, more: true };
}

/** Every proposed pair in the clinic, newest first. */
export async function duplicatePairs(orgId: string, limit = 100): Promise<Array<{ a: string; b: string; strength: Strength }>> {
  return prisma.$queryRaw`
    WITH pairs AS (
      SELECT p1."id" AS a, p2."id" AS b, CASE WHEN p1."phone" = p2."phone" THEN 1 ELSE 2 END AS strength, greatest(p1."createdAt", p2."createdAt") AS at
      FROM "Patient" p1 JOIN "Patient" p2
        ON p2."organizationId" = p1."organizationId" AND p1."id" < p2."id"
       AND ${norm(Prisma.sql`p1."name"`)} = ${norm(Prisma.sql`p2."name"`)}
       AND (p1."phone" = p2."phone" OR (p1."sex" = p2."sex" AND abs(p1."age" - p2."age") <= 1))
      WHERE p1."organizationId" = ${orgId}
      UNION ALL
      SELECT p1."id", p2."id", CASE WHEN p1."phone" = p2."phone" THEN 3 ELSE 4 END, greatest(p1."createdAt", p2."createdAt")
      FROM "Patient" p1 JOIN "Patient" p2
        ON p2."organizationId" = p1."organizationId" AND p1."id" < p2."id"
       AND p2."nameKey" = p1."nameKey" AND p1."nameKey" <> ''
       AND p1."sex" = p2."sex" AND (p1."phone" = p2."phone" OR abs(p1."age" - p2."age") <= 1)
       AND ${norm(Prisma.sql`p1."name"`)} <> ${norm(Prisma.sql`p2."name"`)}
      WHERE p1."organizationId" = ${orgId}
    )
    -- Newest first: a duplicate is usually made by today's registration, and
    -- the cap must not hide it behind old pairs.
    SELECT a, b, strength::int AS strength FROM pairs ORDER BY at DESC, strength LIMIT ${limit}`;
}

export type Candidate = { name: string; phone?: string | null; sex?: string | null; age?: number | null };
export type Match = { id: string; name: string; age: number; sex: string; phone: string; createdAt: string; reason: string };

/** The clinic's patients who may be the person about to be registered. */
export async function likelyMatches(orgId: string, c: Candidate, limit = 5): Promise<Match[]> {
  const key = nameKey(c.name);
  const exact = normalName(c.name);
  if (!exact) return [];
  const phone = c.phone?.trim() || null;
  const sex = c.sex?.trim() || null;
  const age = typeof c.age === 'number' ? c.age : null;
  const rows = await prisma.$queryRaw<Array<{ id: string; name: string; age: number; sex: string; phone: string; createdAt: Date; strength: number }>>`
    SELECT "id", "name", "age", "sex", "phone", "createdAt",
      CASE
        WHEN ${norm(Prisma.sql`"name"`)} = ${exact} AND "phone" = ${phone} THEN 1
        WHEN ${norm(Prisma.sql`"name"`)} = ${exact} THEN 2
        WHEN "phone" = ${phone} THEN 3
        ELSE 4
      END AS strength
    FROM "Patient"
    WHERE "organizationId" = ${orgId} AND (
      (${norm(Prisma.sql`"name"`)} = ${exact} AND ("phone" = ${phone} OR ("sex" = ${sex} AND abs("age" - ${age}::int) <= 1)))
      OR ("nameKey" = ${key} AND ${key} <> '' AND "sex" = ${sex} AND ("phone" = ${phone} OR abs("age" - ${age}::int) <= 1))
    )
    ORDER BY strength, "createdAt" DESC LIMIT ${limit}`;
  return rows.map((r) => ({ id: r.id, name: r.name, age: r.age, sex: r.sex, phone: r.phone, createdAt: r.createdAt.toISOString(), reason: REASONS[r.strength as Strength] }));
}
