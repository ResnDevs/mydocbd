import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import {
  bloodContactSchema,
  bloodDonorCreateSchema,
  bloodDonorPublicRegisterSchema,
  bloodDonorUpdateSchema,
  bloodKnockUsSchema,
  bloodRequestStatusSchema,
  loadEnv,
} from '@connected-care/backend-shared';
import { requirePermission } from '../plugins/permissions.js';
import { parsePagination, paginatedResponse } from '../lib/pagination.js';
import { donorToPublic, notifyBloodAdmins, notifyRequester, resolveBloodOrgId } from '../services/blood-support.js';
import { dispatchWebhook } from '../services/webhooks.js';

function donorWhere(orgId: string, query: Record<string, string | undefined>, opts?: { publicOnly?: boolean }) {
  const where: Record<string, unknown> = { organizationId: orgId };
  if (opts?.publicOnly !== false) where.active = true;
  if (query.bloodGroup) where.bloodGroup = query.bloodGroup;
  if (query.district) where.district = { contains: query.district, mode: 'insensitive' };
  if (query.area) where.area = { contains: query.area, mode: 'insensitive' };
  if (query.division) where.division = { contains: query.division, mode: 'insensitive' };
  if (query.availability === 'available' || query.availability === 'unavailable') {
    where.availability = query.availability;
  }
  if (query.q) {
    where.OR = [
      { name: { contains: query.q, mode: 'insensitive' } },
      { mobile: { contains: query.q } },
      { area: { contains: query.q, mode: 'insensitive' } },
      { district: { contains: query.q, mode: 'insensitive' } },
    ];
  }
  return where;
}

const bloodPublicPostLimit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

export async function bloodSupportRoutes(app: FastifyInstance) {
  // —— Public ——
  app.get('/blood/stats', async (request) => {
    const q = request.query as { orgSlug?: string };
    const orgId = await resolveBloodOrgId(q.orgSlug);
    const baseWhere = { organizationId: orgId, active: true };
    const [donorCount, availableCount] = await Promise.all([
      prisma.bloodDonor.count({ where: baseWhere }),
      prisma.bloodDonor.count({ where: { ...baseWhere, availability: 'available' } }),
    ]);
    const env = loadEnv();
    return {
      donorCount,
      availableCount,
      emergencyHotline: env.BLOOD_EMERGENCY_HOTLINE,
    };
  });

  app.get('/blood/donors/search', async (request) => {
    const q = request.query as Record<string, string | undefined>;
    const orgId = await resolveBloodOrgId(q.orgSlug);
    const { limit, offset } = parsePagination(q);
    const where = donorWhere(orgId, q, { publicOnly: true });
    const orderBy =
      q.sort === 'donationCount'
        ? [{ donationCount: 'desc' as const }, { name: 'asc' as const }]
        : q.sort === 'bloodGroup'
          ? [{ bloodGroup: 'asc' as const }, { name: 'asc' as const }]
          : [{ district: 'asc' as const }, { name: 'asc' as const }];
    const [items, total] = await Promise.all([
      prisma.bloodDonor.findMany({ where, orderBy, skip: offset, take: limit }),
      prisma.bloodDonor.count({ where }),
    ]);
    return paginatedResponse(items.map(donorToPublic), total, limit, offset);
  });

  app.post('/blood/requests', bloodPublicPostLimit, async (request, reply) => {
    const body = bloodKnockUsSchema.parse(request.body);
    const orgId = await resolveBloodOrgId(body.orgSlug);
    const { orgSlug: _s, requesterEmail, ...data } = body;
    const record = await prisma.bloodRequest.create({
      data: { organizationId: orgId, ...data },
    });
    const text = [
      `New emergency blood request (${record.urgency})`,
      `Patient: ${record.patientName}`,
      `Contact: ${record.contactPerson} · ${record.mobile}`,
      `Blood: ${record.bloodGroup} · ${record.bagsNeeded} bag(s)`,
      `Hospital: ${record.hospitalName}`,
      record.hospitalAddress ? `Address: ${record.hospitalAddress}` : null,
      `Reason: ${record.reason}`,
      record.notes ? `Notes: ${record.notes}` : null,
      `ID: ${record.id}`,
    ]
      .filter(Boolean)
      .join('\n');
    await notifyBloodAdmins(orgId, `[Blood] Emergency request — ${record.bloodGroup}`, text, 'blood_request', record.id);
    await notifyRequester(
      requesterEmail,
      'Blood request received — Connected Care',
      `Dear ${record.contactPerson},\n\nWe received your blood request for ${record.patientName} (${record.bloodGroup}, ${record.bagsNeeded} bag(s)). Our team will contact you shortly.\n\nReference: ${record.id}\n\n— Connected Care Blood Support`,
      orgId,
      record.id,
    );
    void dispatchWebhook(orgId, 'blood.request.created', {
      id: record.id,
      patientName: record.patientName,
      contactPerson: record.contactPerson,
      mobile: record.mobile,
      bloodGroup: record.bloodGroup,
      bagsNeeded: record.bagsNeeded,
      hospitalName: record.hospitalName,
      hospitalAddress: record.hospitalAddress,
      reason: record.reason,
      urgency: record.urgency,
      notes: record.notes,
      status: record.status,
      createdAt: record.createdAt.toISOString(),
    });
    return reply.status(201).send({ id: record.id, status: record.status });
  });

  app.post('/blood/contact', bloodPublicPostLimit, async (request, reply) => {
    const body = bloodContactSchema.parse(request.body);
    const orgId = await resolveBloodOrgId(body.orgSlug);
    const { orgSlug: _s, ...data } = body;
    const record = await prisma.bloodContactSubmission.create({
      data: { organizationId: orgId, ...data },
    });
    const text = [
      `Blood support contact form`,
      `From: ${record.name} · ${record.mobile}`,
      record.email ? `Email: ${record.email}` : null,
      `Subject: ${record.subject}`,
      record.message,
      `ID: ${record.id}`,
    ]
      .filter(Boolean)
      .join('\n');
    await notifyBloodAdmins(orgId, `[Blood] Contact — ${record.subject}`, text, 'contact', record.id);
    if (record.email) {
      await notifyRequester(
        record.email,
        'Message received — Connected Care Blood Support',
        `Dear ${record.name},\n\nThank you for contacting us. We will respond to your message about "${record.subject}" soon.\n\n— Connected Care`,
        orgId,
        record.id,
      );
    }
    void dispatchWebhook(orgId, 'blood.contact.created', {
      id: record.id,
      name: record.name,
      mobile: record.mobile,
      email: record.email,
      subject: record.subject,
      message: record.message,
      createdAt: record.createdAt.toISOString(),
    });
    return reply.status(201).send({ id: record.id });
  });

  app.post('/blood/donors/register', bloodPublicPostLimit, async (request, reply) => {
    const body = bloodDonorPublicRegisterSchema.parse(request.body);
    const orgId = await resolveBloodOrgId(body.orgSlug);
    const { orgSlug: _s, lastDonationAt, ...data } = body;
    const donor = await prisma.bloodDonor.create({
      data: {
        organizationId: orgId,
        ...data,
        lastDonationAt: lastDonationAt ? new Date(lastDonationAt) : null,
        active: true,
        availability: 'available',
      },
    });
    return reply.status(201).send({ id: donor.id, status: 'active' });
  });

  // —— Admin ——
  app.get('/admin/blood/donors', { preHandler: requirePermission('blood:read') }, async (request) => {
    const q = request.query as Record<string, string | undefined>;
    const { limit, offset } = parsePagination(q);
    const where = donorWhere(request.user.orgId, q, { publicOnly: false });
    if (q.active === 'false') where.active = false;
    else if (q.active !== 'all') where.active = true;
    const orderBy =
      q.sort === 'donationCount'
        ? [{ donationCount: 'desc' as const }, { name: 'asc' as const }]
        : q.sort === 'bloodGroup'
          ? [{ bloodGroup: 'asc' as const }, { name: 'asc' as const }]
          : [{ registeredAt: 'desc' as const }];
    const [items, total] = await Promise.all([
      prisma.bloodDonor.findMany({ where, orderBy, skip: offset, take: limit }),
      prisma.bloodDonor.count({ where }),
    ]);
    return paginatedResponse(items, total, limit, offset);
  });

  app.post('/admin/blood/donors', { preHandler: requirePermission('blood:administer') }, async (request, reply) => {
    const body = bloodDonorCreateSchema.parse(request.body);
    const donor = await prisma.bloodDonor.create({
      data: {
        organizationId: request.user.orgId,
        ...body,
        lastDonationAt: body.lastDonationAt ? new Date(body.lastDonationAt) : null,
      },
    });
    return reply.status(201).send(donor);
  });

  app.patch('/admin/blood/donors/:id', { preHandler: requirePermission('blood:administer') }, async (request) => {
    const { id } = request.params as { id: string };
    const body = bloodDonorUpdateSchema.parse(request.body);
    const existing = await prisma.bloodDonor.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!existing) throw Object.assign(new Error('Donor not found'), { statusCode: 404 });
    return prisma.bloodDonor.update({
      where: { id },
      data: {
        ...body,
        ...(body.lastDonationAt !== undefined && {
          lastDonationAt: body.lastDonationAt ? new Date(body.lastDonationAt) : null,
        }),
      },
    });
  });

  app.delete('/admin/blood/donors/:id', { preHandler: requirePermission('blood:administer') }, async (request) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.bloodDonor.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!existing) throw Object.assign(new Error('Donor not found'), { statusCode: 404 });
    await prisma.bloodDonor.update({ where: { id }, data: { active: false, availability: 'unavailable' } });
    return { ok: true };
  });

  app.get('/admin/blood/requests', { preHandler: requirePermission('blood:read') }, async (request) => {
    const q = request.query as Record<string, string | undefined>;
    const { limit, offset } = parsePagination(q);
    const where: Record<string, unknown> = { organizationId: request.user.orgId };
    if (q.status) where.status = q.status;
    if (q.bloodGroup) where.bloodGroup = q.bloodGroup;
    if (q.urgency) where.urgency = q.urgency;
    const [items, total] = await Promise.all([
      prisma.bloodRequest.findMany({ where, orderBy: { createdAt: 'desc' }, skip: offset, take: limit }),
      prisma.bloodRequest.count({ where }),
    ]);
    return paginatedResponse(items, total, limit, offset);
  });

  app.patch('/admin/blood/requests/:id', { preHandler: requirePermission('blood:administer') }, async (request) => {
    const { id } = request.params as { id: string };
    const body = request.body as { status?: string };
    const status = body.status ? bloodRequestStatusSchema.parse(body.status) : undefined;
    const existing = await prisma.bloodRequest.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!existing) throw Object.assign(new Error('Request not found'), { statusCode: 404 });
    return prisma.bloodRequest.update({
      where: { id },
      data: { ...(status && { status }) },
    });
  });

  app.get('/admin/blood/contacts', { preHandler: requirePermission('blood:read') }, async (request) => {
    const q = request.query as Record<string, string | undefined>;
    const { limit, offset } = parsePagination(q);
    const where = { organizationId: request.user.orgId };
    const [items, total] = await Promise.all([
      prisma.bloodContactSubmission.findMany({ where, orderBy: { createdAt: 'desc' }, skip: offset, take: limit }),
      prisma.bloodContactSubmission.count({ where }),
    ]);
    return paginatedResponse(items, total, limit, offset);
  });

  app.get('/admin/blood/email-logs', { preHandler: requirePermission('blood:read') }, async (request) => {
    const q = request.query as Record<string, string | undefined>;
    const { limit, offset } = parsePagination(q);
    const where = { organizationId: request.user.orgId };
    const [items, total] = await Promise.all([
      prisma.bloodEmailLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: offset, take: limit }),
      prisma.bloodEmailLog.count({ where }),
    ]);
    return paginatedResponse(items, total, limit, offset);
  });

  app.get('/admin/blood/donors/export', { preHandler: requirePermission('report:export') }, async (request) => {
    const q = request.query as Record<string, string | undefined>;
    const where = donorWhere(request.user.orgId, q, { publicOnly: false });
    const donors = await prisma.bloodDonor.findMany({
      where,
      orderBy: [{ bloodGroup: 'asc' }, { name: 'asc' }],
    });
    const header = 'name,mobile,bloodGroup,area,district,division,availability,lastDonationAt,donationCount,registeredAt';
    const rows = donors.map((d) =>
      [
        d.name,
        d.mobile,
        d.bloodGroup,
        d.area ?? '',
        d.district ?? '',
        d.division ?? '',
        d.availability,
        d.lastDonationAt?.toISOString().slice(0, 10) ?? '',
        d.donationCount,
        d.registeredAt.toISOString().slice(0, 10),
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    return { csv: [header, ...rows].join('\n'), count: donors.length };
  });
}
