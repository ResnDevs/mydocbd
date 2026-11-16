import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription, requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { mimeFromName, readUpload, saveUpload } from '../services/storage.js';
import { isUid, renderedInstance, seriesOf } from '../services/dicomweb.js';

/**
 * Radiology: an imaging study from the order to the signed report.
 *
 *   ordered --perform--> performed --report--> reported --sign--> signed
 *
 * Each step is a different person's (imaging:create / perform / report / sign)
 * and each is claimed with a conditional update on the status it moves from,
 * so two people cannot both perform a study or both sign it. A report can be
 * rewritten until it is signed and never after; the patient sees it only once
 * it is signed. Images and scanned films attach to a study once it has been
 * performed, and reach the patient on the same terms as the report.
 */

const MODALITIES = ['xray', 'ultrasound', 'ct', 'mri', 'ecg', 'mammography', 'other'] as const;
const STATUSES = ['ordered', 'performed', 'reported', 'signed', 'cancelled'] as const;
const READ = [requirePermission('imaging:read'), requireActiveSubscription];

type Order = Awaited<ReturnType<typeof prisma.imagingOrder.findFirstOrThrow>>;
const iso = (d: Date | null) => d?.toISOString() ?? null;
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });

function serialize(o: Order & { patient?: { id: string; name: string; age: number; sex: string } }) {
  return {
    id: o.id,
    patient: o.patient ?? { id: o.patientId },
    modality: o.modality,
    studyName: o.studyName,
    bodyPart: o.bodyPart,
    clinicalNotes: o.clinicalNotes,
    priority: o.priority,
    status: o.status,
    orderedByName: o.orderedByName,
    createdAt: o.createdAt.toISOString(),
    performedAt: iso(o.performedAt),
    performedByName: o.performedByName,
    technicianNotes: o.technicianNotes,
    studyRef: o.studyRef,
    studyInstanceUid: o.studyInstanceUid,
    findings: o.findings,
    impression: o.impression,
    reportedAt: iso(o.reportedAt),
    reportedByName: o.reportedByName,
    signedAt: iso(o.signedAt),
    signedByName: o.signedByName,
  };
}

/** What a study's files may be: pictures, PDFs and DICOM. */
const FILE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf', dcm: 'application/dicom' };
const serializeImage = (i: { id: string; filename: string; mime: string; sizeBytes: number; uploadedByName: string; createdAt: Date }) => ({
  id: i.id,
  filename: i.filename,
  mime: i.mime,
  sizeBytes: i.sizeBytes,
  uploadedByName: i.uploadedByName,
  createdAt: i.createdAt.toISOString(),
});

const conflict = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
const notFound = () => Object.assign(new Error('Imaging order not found'), { statusCode: 404 });

/**
 * Moves an order from one of `from` to its next status, if it is this
 * clinic's and still in `from`. Throws 404 for another clinic's order and 409
 * when someone else got there first.
 */
async function advance(orgId: string, id: string, from: string[], data: Record<string, unknown>) {
  const moved = await prisma.imagingOrder.updateMany({ where: { id, organizationId: orgId, status: { in: from } }, data });
  if (moved.count === 1) return prisma.imagingOrder.findUniqueOrThrow({ where: { id }, include: { patient: { select: { id: true, name: true, age: true, sex: true } } } });
  const existing = await prisma.imagingOrder.findFirst({ where: { id, organizationId: orgId }, select: { status: true } });
  if (!existing) throw notFound();
  throw conflict(`This study is ${existing.status}`);
}

export async function imagingRoutes(app: FastifyInstance) {
  app.post('/imaging/orders', { preHandler: [requirePermission('imaging:create'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({
        patientId: z.string().trim().min(1),
        modality: z.enum(MODALITIES),
        studyName: z.string().trim().min(2).max(120),
        bodyPart: z.string().trim().max(80).optional().nullable(),
        clinicalNotes: z.string().trim().max(2000).optional().nullable(),
        priority: z.enum(['routine', 'urgent']).default('routine'),
      })
      .parse(request.body);
    const patient = await prisma.patient.findFirst({ where: { id: body.patientId, organizationId: request.user.orgId }, select: { id: true } });
    if (!patient) return reply.code(404).send({ error: { message: 'Patient not found' } });
    const who = actor(request);
    const order = await prisma.imagingOrder.create({
      data: {
        organizationId: request.user.orgId,
        patientId: patient.id,
        modality: body.modality,
        studyName: body.studyName,
        bodyPart: body.bodyPart ?? null,
        clinicalNotes: body.clinicalNotes ?? null,
        priority: body.priority,
        orderedById: who.id,
        orderedByName: who.name,
      },
    });
    return reply.status(201).send(serialize(order));
  });

  /** The worklist. Urgent first, then oldest first. */
  app.get('/imaging/orders', { preHandler: READ }, async (request) => {
    const q = z
      .object({
        status: z.enum(STATUSES).optional(),
        /** Open work: ordered, performed or reported. */
        open: z.enum(['1', 'true']).optional(),
        patientId: z.string().optional(),
      })
      .parse(request.query);
    const rows = await prisma.imagingOrder.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(q.status ? { status: q.status } : q.open ? { status: { in: ['ordered', 'performed', 'reported'] } } : {}),
        ...(q.patientId ? { patientId: q.patientId } : {}),
      },
      include: { patient: { select: { id: true, name: true, age: true, sex: true } } },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      take: 300,
    });
    return { orders: rows.map(serialize) };
  });

  app.get('/imaging/orders/:id', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const order = await prisma.imagingOrder.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { patient: { select: { id: true, name: true, age: true, sex: true } }, images: { orderBy: { createdAt: 'asc' } } },
    });
    if (!order) throw notFound();
    return { ...serialize(order), images: order.images.map(serializeImage) };
  });

  /** Attach an image or scanned film to a study that has been performed and not yet signed. */
  app.post('/imaging/orders/:id/images', { preHandler: [requirePermission('imaging:perform'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const order = await prisma.imagingOrder.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true, status: true } });
    if (!order) throw notFound();
    if (order.status !== 'performed' && order.status !== 'reported') throw conflict(`Images attach to a performed study; this one is ${order.status}`);
    const file = await request.file();
    if (!file) return reply.code(400).send({ error: { message: 'A file is required' } });
    const ext = file.filename.split('.').pop()?.toLowerCase() ?? '';
    const mime = FILE_TYPES[ext];
    if (!mime) return reply.code(415).send({ error: { message: 'Images (PNG, JPEG, WebP), PDF or DICOM only' } });
    const buffer = await file.toBuffer();
    const storageKey = await saveUpload(buffer, file.filename);
    const who = actor(request);
    const image = await prisma.imagingImage.create({
      data: { organizationId: request.user.orgId, imagingOrderId: order.id, storageKey, filename: file.filename.slice(0, 200), mime, sizeBytes: buffer.length, uploadedById: who.id, uploadedByName: who.name },
    });
    return reply.status(201).send(serializeImage(image));
  });

  app.get('/imaging/orders/:id/images/:imageId', { preHandler: READ }, async (request, reply) => {
    const { id, imageId } = z.object({ id: z.string(), imageId: z.string() }).parse(request.params);
    const image = await prisma.imagingImage.findFirst({ where: { id: imageId, imagingOrderId: id, organizationId: request.user.orgId } });
    if (!image) throw notFound();
    return reply.header('content-type', image.mime || mimeFromName(image.filename)).header('content-disposition', `inline; filename="${image.filename.replace(/"/g, '')}"`).send(await readUpload(image.storageKey));
  });

  app.post('/imaging/orders/:id/perform', { preHandler: [requirePermission('imaging:perform'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        technicianNotes: z.string().trim().max(2000).optional().nullable(),
        studyRef: z.string().trim().max(120).optional().nullable(),
        studyInstanceUid: z.string().trim().refine(isUid, 'Not a DICOM study UID').optional().nullable(),
      })
      .parse(request.body ?? {});
    const who = actor(request);
    return serialize(
      await advance(request.user.orgId, id, ['ordered'], {
        status: 'performed',
        performedAt: new Date(),
        performedById: who.id,
        performedByName: who.name,
        technicianNotes: body.technicianNotes ?? null,
        studyRef: body.studyRef ?? null,
        studyInstanceUid: body.studyInstanceUid ?? null,
      }),
    );
  });

  /* ── The study on the clinic's PACS, over DICOMweb ─────────────────────── */

  /** The order's study and its PACS connection, both the caller's clinic's, or 404. */
  async function studyOn(orgId: string, id: string) {
    const [order, pacs] = await Promise.all([
      prisma.imagingOrder.findFirst({ where: { id, organizationId: orgId }, select: { studyInstanceUid: true } }),
      prisma.pacsConnection.findUnique({ where: { organizationId: orgId } }),
    ]);
    if (!order) throw notFound();
    if (!order.studyInstanceUid) throw Object.assign(new Error('This order has no PACS study'), { statusCode: 404 });
    if (!pacs) throw Object.assign(new Error('No PACS is configured for this clinic'), { statusCode: 409 });
    return { uid: order.studyInstanceUid, pacs };
  }

  app.get('/imaging/orders/:id/dicom/series', { preHandler: READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { uid, pacs } = await studyOn(request.user.orgId, id);
    return { studyInstanceUid: uid, series: await seriesOf(pacs, uid) };
  });

  /** One image of the study, rendered by the PACS. The series and instance must be of this order's study. */
  app.get('/imaging/orders/:id/dicom/rendered/:series/:instance', { preHandler: READ }, async (request, reply) => {
    const { id, series, instance } = z.object({ id: z.string(), series: z.string(), instance: z.string() }).parse(request.params);
    const { uid, pacs } = await studyOn(request.user.orgId, id);
    const img = await renderedInstance(pacs, uid, series, instance);
    return reply.header('content-type', img.type).header('cache-control', 'private, max-age=300').send(img.body);
  });

  /** Write or rewrite the report. Allowed until it is signed. */
  app.put('/imaging/orders/:id/report', { preHandler: [requirePermission('imaging:report'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ findings: z.string().trim().min(3).max(10_000), impression: z.string().trim().min(3).max(4000) }).parse(request.body);
    const who = actor(request);
    return serialize(
      await advance(request.user.orgId, id, ['performed', 'reported'], {
        status: 'reported',
        findings: body.findings,
        impression: body.impression,
        reportedAt: new Date(),
        reportedById: who.id,
        reportedByName: who.name,
      }),
    );
  });

  /** Sign and release. Final: the report cannot change after this. */
  app.post('/imaging/orders/:id/sign', { preHandler: [requirePermission('imaging:sign'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const who = actor(request);
    return serialize(await advance(request.user.orgId, id, ['reported'], { status: 'signed', signedAt: new Date(), signedById: who.id, signedByName: who.name }));
  });

  /** Cancel an order nobody has acted on yet. */
  app.post('/imaging/orders/:id/cancel', { preHandler: [requirePermission('imaging:create'), requireActiveSubscription] }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    return serialize(await advance(request.user.orgId, id, ['ordered'], { status: 'cancelled' }));
  });

  /** A patient's own image, of a study of theirs that has been signed. */
  app.get('/me/imaging/:id/images/:imageId', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { id, imageId } = z.object({ id: z.string(), imageId: z.string() }).parse(request.params);
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub }, select: { patientId: true } });
    if (!profile) throw notFound();
    const image = await prisma.imagingImage.findFirst({
      where: { id: imageId, imagingOrderId: id, organizationId: request.user.orgId, order: { patientId: profile.patientId, status: 'signed' } },
    });
    if (!image) throw notFound();
    return reply.header('content-type', image.mime).header('content-disposition', `inline; filename="${image.filename.replace(/"/g, '')}"`).send(await readUpload(image.storageKey));
  });

  /** A patient's own studies: signed reports only, and only theirs. */
  app.get('/me/imaging', { preHandler: requireRole('patient') }, async (request) => {
    // The caller's patient record comes from the session, never the request.
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub }, select: { patientId: true } });
    if (!profile) return { studies: [] };
    const rows = await prisma.imagingOrder.findMany({
      where: { patientId: profile.patientId, organizationId: request.user.orgId, status: 'signed' },
      include: { images: { select: { id: true, filename: true, mime: true }, orderBy: { createdAt: 'asc' } } },
      orderBy: { signedAt: 'desc' },
    });
    return {
      studies: rows.map((o) => ({
        id: o.id,
        modality: o.modality,
        studyName: o.studyName,
        bodyPart: o.bodyPart,
        findings: o.findings,
        impression: o.impression,
        signedAt: iso(o.signedAt),
        signedByName: o.signedByName,
        images: o.images,
      })),
    };
  });

  /**
   * Report templates: the normal study a radiologist starts from and edits,
   * per modality. Maintained by those who sign reports; a template is retired
   * rather than deleted so a report written from it is not left pointing at
   * nothing.
   */
  const serializeTemplate = (t: { id: string; modality: string; name: string; findings: string; impression: string; active: boolean; createdByName: string }) => ({
    id: t.id,
    modality: t.modality,
    name: t.name,
    findings: t.findings,
    impression: t.impression,
    active: t.active,
    createdByName: t.createdByName,
  });

  app.get('/imaging/templates', { preHandler: READ }, async (request) => {
    const q = z.object({ modality: z.enum(MODALITIES).optional(), all: z.enum(['true', 'false']).optional() }).parse(request.query);
    const rows = await prisma.reportTemplate.findMany({
      where: { organizationId: request.user.orgId, ...(q.modality && { modality: q.modality }), ...(q.all !== 'true' && { active: true }) },
      orderBy: [{ modality: 'asc' }, { name: 'asc' }],
    });
    return { templates: rows.map(serializeTemplate) };
  });

  app.post('/imaging/templates', { preHandler: [requirePermission('imaging:sign'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({
        modality: z.enum(MODALITIES),
        name: z.string().trim().min(2).max(120),
        findings: z.string().trim().min(1).max(10_000),
        impression: z.string().trim().min(1).max(4000),
      })
      .parse(request.body);
    try {
      const t = await prisma.reportTemplate.create({ data: { organizationId: request.user.orgId, ...body, createdByName: actor(request).name } });
      return reply.status(201).send(serializeTemplate(t));
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') return reply.status(409).send({ error: { message: 'A template with that name exists for this modality' } });
      throw e;
    }
  });

  app.patch('/imaging/templates/:id', { preHandler: [requirePermission('imaging:sign'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        findings: z.string().trim().min(1).max(10_000).optional(),
        impression: z.string().trim().min(1).max(4000).optional(),
        active: z.boolean().optional(),
      })
      .parse(request.body);
    const moved = await prisma.reportTemplate.updateMany({ where: { id, organizationId: request.user.orgId }, data: body });
    if (moved.count !== 1) return reply.status(404).send({ error: { message: 'Template not found' } });
    return serializeTemplate(await prisma.reportTemplate.findUniqueOrThrow({ where: { id } }));
  });
}
