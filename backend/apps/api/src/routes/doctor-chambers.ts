import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma, Prisma } from '@connected-care/db';
import { requireRole } from '../plugins/auth-guard.js';
import { saveUpload } from '../services/storage.js';

const MAX_CHAMBERS = 10;

/** Chamber logos live in org.settings under this key — same pattern as doctor signatures. */
const chamberLogoKey = (chamberId: string) => `logo:chamber:${chamberId}`;
function logoUrlFromSettings(settings: Record<string, unknown>, chamberId: string): string | null {
  const key = settings[chamberLogoKey(chamberId)] as string | undefined;
  return key ? `/api/v1/avatars/${encodeURIComponent(key)}` : null;
}

const chamberInput = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(1).max(80),
  address: z.string().trim().min(1).max(200),
  schedule: z.string().trim().max(200).default(''),
});

/** Doctor self-service chamber management. A doctor may run up to 10 chambers;
 *  one is required at signup (enforced in the registration flow). */
export async function doctorChamberRoutes(app: FastifyInstance) {
  async function doctorProfileId(userId: string): Promise<string | null> {
    const p = await prisma.doctorProfile.findUnique({ where: { userId }, select: { id: true } });
    return p?.id ?? null;
  }

  app.get('/me/doctor/chambers', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const id = await doctorProfileId(request.user.sub);
    if (!id) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    const chambers = await prisma.chamber.findMany({
      where: { doctorId: id, organizationId: request.user.orgId },
      orderBy: { name: 'asc' },
    });
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId }, select: { settings: true } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    return chambers.map((c) => ({
      id: c.id,
      name: c.name,
      city: c.city,
      address: c.address,
      schedule: c.schedule,
      logoUrl: logoUrlFromSettings(settings, c.id),
    }));
  });

  app.post('/me/doctor/chambers/:id/logo', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const profileId = await doctorProfileId(request.user.sub);
    const chamber = await prisma.chamber.findFirst({
      where: { id, doctorId: profileId ?? '__none__', organizationId: request.user.orgId },
    });
    if (!chamber) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });
    const data = await request.file();
    if (!data) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Logo image required' } });
    const storageKey = await saveUpload(await data.toBuffer(), data.filename);
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
    settings[chamberLogoKey(id)] = storageKey;
    await prisma.organization.update({ where: { id: request.user.orgId }, data: { settings: settings as Prisma.InputJsonValue } });
    return { ok: true, logoUrl: `/api/v1/avatars/${encodeURIComponent(storageKey)}` };
  });

  app.post('/me/doctor/chambers', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const body = chamberInput.parse(request.body);
    const id = await doctorProfileId(request.user.sub);
    if (!id) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    const count = await prisma.chamber.count({ where: { doctorId: id, organizationId: request.user.orgId } });
    if (count >= MAX_CHAMBERS) {
      return reply
        .status(409)
        .send({ error: { code: 'CHAMBER_LIMIT', message: `You can run at most ${MAX_CHAMBERS} chambers.` } });
    }
    const chamber = await prisma.chamber.create({
      data: {
        organizationId: request.user.orgId,
        doctorId: id,
        name: body.name,
        city: body.city,
        address: body.address,
        schedule: body.schedule,
      },
    });
    return reply.status(201).send({ id: chamber.id, name: chamber.name, city: chamber.city, address: chamber.address, schedule: chamber.schedule });
  });

  app.patch('/me/doctor/chambers/:id', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const { id: chamberId } = request.params as { id: string };
    const body = chamberInput.partial().parse(request.body);
    const profileId = await doctorProfileId(request.user.sub);
    if (!profileId) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    const owned = await prisma.chamber.findFirst({
      where: { id: chamberId, doctorId: profileId, organizationId: request.user.orgId },
    });
    if (!owned) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });
    const chamber = await prisma.chamber.update({
      where: { id: chamberId },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.city !== undefined && { city: body.city }),
        ...(body.address !== undefined && { address: body.address }),
        ...(body.schedule !== undefined && { schedule: body.schedule }),
      },
    });
    return { id: chamber.id, name: chamber.name, city: chamber.city, address: chamber.address, schedule: chamber.schedule };
  });

  app.delete('/me/doctor/chambers/:id', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const { id: chamberId } = request.params as { id: string };
    const profileId = await doctorProfileId(request.user.sub);
    if (!profileId) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    const owned = await prisma.chamber.findFirst({
      where: { id: chamberId, doctorId: profileId, organizationId: request.user.orgId },
    });
    if (!owned) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });
    const remaining = await prisma.chamber.count({ where: { doctorId: profileId, organizationId: request.user.orgId } });
    if (remaining <= 1) {
      return reply.status(409).send({ error: { code: 'LAST_CHAMBER', message: 'You must keep at least one chamber.' } });
    }
    await prisma.chamber.delete({ where: { id: chamberId } });
    return { ok: true };
  });
}
