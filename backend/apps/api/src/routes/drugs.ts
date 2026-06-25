import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { prisma } from '@connected-care/db';
import { requireAuth } from '../plugins/auth-guard.js';
import { rankDrugs } from '../services/drug-search.js';

function catalogScope(orgId: string): Prisma.DrugWhereInput {
  return { OR: [{ organizationId: orgId }, { organizationId: null }] };
}

function mapDrug(
  d: {
    id: string;
    organizationId: string | null;
    name: string;
    generic: string;
    strength: string;
    form: string;
    manufacturer: string;
    medicineType: string | null;
    drugClass: string | null;
    priceBdt: number | null;
  },
  favoriteIds: Set<string>,
) {
  return {
    id: d.id,
    organizationId: d.organizationId,
    name: d.name,
    generic: d.generic,
    strength: d.strength,
    form: d.form,
    manufacturer: d.manufacturer,
    medicineType: d.medicineType,
    drugClass: d.drugClass,
    priceBdt: d.priceBdt,
    favorite: favoriteIds.has(d.id),
  };
}

async function favoriteIdsForDoctor(userId: string): Promise<Set<string>> {
  const doctor = await prisma.doctorProfile.findUnique({ where: { userId } });
  if (!doctor) return new Set();
  const favs = await prisma.doctorFavoriteDrug.findMany({ where: { doctorId: doctor.id } });
  return new Set(favs.map((f) => f.drugId));
}

export async function drugRoutes(app: FastifyInstance) {
  app.get('/drugs/favorites', { preHandler: requireAuth }, async (request) => {
    const favoriteIds = await favoriteIdsForDoctor(request.user.sub);
    if (!favoriteIds.size) return [];
    const drugs = await prisma.drug.findMany({
      where: { id: { in: [...favoriteIds] }, ...catalogScope(request.user.orgId) },
      orderBy: { name: 'asc' },
    });
    return drugs.map((d) => mapDrug(d, favoriteIds));
  });

  app.get('/drugs', { preHandler: requireAuth }, async (request) => {
    const { q, class: drugClass, manufacturer, limit } = request.query as {
      q?: string;
      class?: string;
      manufacturer?: string;
      limit?: string;
    };

    const take = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const favoriteIds = await favoriteIdsForDoctor(request.user.sub);

    const and: Prisma.DrugWhereInput[] = [catalogScope(request.user.orgId)];

    if (q && q.trim().length >= 2) {
      const term = q.trim();
      and.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { generic: { contains: term, mode: 'insensitive' } },
          { manufacturer: { contains: term, mode: 'insensitive' } },
          { drugClass: { contains: term, mode: 'insensitive' } },
        ],
      });
    } else if (!q) {
      // Browsing without query — show a curated slice of common brands
      and.push({
        OR: [
          { name: { in: ['Napa', 'Amdocal', 'Seclo', 'Comet', 'Atova', 'Omep', 'Napa Extend', 'Ace'] } },
        ],
      });
    } else {
      return [];
    }

    if (drugClass && drugClass !== 'All') {
      and.push({ drugClass: { contains: drugClass, mode: 'insensitive' } });
    }
    if (manufacturer) {
      and.push({ manufacturer: { contains: manufacturer, mode: 'insensitive' } });
    }

    const drugs = await prisma.drug.findMany({
      where: { AND: and },
      take: q && q.trim().length >= 2 ? 400 : take,
    });

    const ranked =
      q && q.trim().length >= 2 ? rankDrugs(drugs, q.trim(), take) : drugs.slice(0, take);

    return ranked.map((d) => mapDrug(d, favoriteIds));
  });

  app.get('/drugs/classes', { preHandler: requireAuth }, async (request) => {
    const rows = await prisma.drug.findMany({
      where: {
        AND: [catalogScope(request.user.orgId), { drugClass: { not: null } }],
      },
      distinct: ['drugClass'],
      select: { drugClass: true },
      orderBy: { drugClass: 'asc' },
      take: 80,
    });
    return rows.map((r) => r.drugClass).filter(Boolean);
  });

  app.get('/drugs/stats', { preHandler: requireAuth }, async (request) => {
    const global = await prisma.drug.count({ where: { organizationId: null } });
    const org = await prisma.drug.count({ where: { organizationId: request.user.orgId } });
    const manufacturers = await prisma.drug.groupBy({
      by: ['manufacturer'],
      where: { organizationId: null },
      _count: true,
    });
    return {
      globalCatalog: global,
      orgFormulary: org,
      manufacturerCount: manufacturers.length,
      source: 'Kaggle — Assorted Medicine Dataset of Bangladesh (medex.com.bd)',
    };
  });

  app.get('/drugs/lookup', { preHandler: requireAuth }, async (request) => {
    const { name } = request.query as { name?: string };
    if (!name?.trim()) return null;

    const drug = await prisma.drug.findFirst({
      where: {
        AND: [
          catalogScope(request.user.orgId),
          { name: { equals: name.trim(), mode: 'insensitive' } },
        ],
      },
      orderBy: { priceBdt: 'asc' },
    });
    if (!drug) return null;

    const alternatives = await prisma.drug.findMany({
      where: {
        AND: [
          catalogScope(request.user.orgId),
          { generic: { equals: drug.generic, mode: 'insensitive' } },
          { id: { not: drug.id } },
        ],
      },
      take: 5,
      orderBy: { name: 'asc' },
    });

    return {
      ...mapDrug(drug, new Set()),
      alternatives: alternatives.map((a) => mapDrug(a, new Set())),
    };
  });

  app.get('/drugs/:id/alternatives', { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const drug = await prisma.drug.findFirst({
      where: { AND: [catalogScope(request.user.orgId), { id }] },
    });
    if (!drug) return [];

    const alternatives = await prisma.drug.findMany({
      where: {
        AND: [
          catalogScope(request.user.orgId),
          { generic: { equals: drug.generic, mode: 'insensitive' } },
          { id: { not: drug.id } },
        ],
      },
      take: 8,
      orderBy: { name: 'asc' },
    });

    const favoriteIds = await favoriteIdsForDoctor(request.user.sub);
    return alternatives.map((a) => mapDrug(a, favoriteIds));
  });

  app.get('/drugs/prices', { preHandler: requireAuth }, async (request) => {
    const drugs = await prisma.drug.findMany({
      where: catalogScope(request.user.orgId),
      select: { name: true, priceBdt: true },
    });
    const prices: Record<string, number> = {};
    for (const d of drugs) {
      if (d.priceBdt != null) prices[d.name] = d.priceBdt;
    }
    return prices;
  });

  app.post('/drugs/:id/favorite', { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return { ok: false };
    await prisma.doctorFavoriteDrug.upsert({
      where: { doctorId_drugId: { doctorId: doctor.id, drugId: id } },
      create: { doctorId: doctor.id, drugId: id },
      update: {},
    });
    return { ok: true };
  });

  app.delete('/drugs/:id/favorite', { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return { ok: false };
    await prisma.doctorFavoriteDrug.deleteMany({ where: { doctorId: doctor.id, drugId: id } });
    return { ok: true };
  });
}
