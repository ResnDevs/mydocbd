import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { requirePermission } from '../plugins/permissions.js';
import { extractReport } from '../services/report-extraction.js';
import { flagAbnormal, parseNumeric, parseRefRange } from '../lib/report-values.js';

/** Confirm the report belongs to the caller's organisation before anything else. */
async function reportInOrg(reportId: string, orgId: string) {
  return prisma.reportUpload.findFirst({
    where: { id: reportId, patient: { organizationId: orgId } },
    include: { extraction: { include: { values: { orderBy: { sortOrder: 'asc' } } } } },
  });
}

export async function reportExtractionRoutes(app: FastifyInstance) {
  /** Read the current extraction, if any. */
  app.get('/reports/:id/extraction', { preHandler: requirePermission('extraction:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const report = await reportInOrg(id, request.user.orgId);
    if (!report) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Report not found' } });
    return {
      reportId: report.id,
      status: report.extraction?.status ?? 'none',
      model: report.extraction?.model ?? null,
      error: report.extraction?.error ?? null,
      // What was read off the page, so a reviewer can find a result the parser missed.
      rawText: report.extraction?.rawText ?? null,
      reviewedAt: report.extraction?.reviewedAt?.toISOString() ?? null,
      values: (report.extraction?.values ?? []).map((v) => ({
        id: v.id,
        analyte: v.analyte,
        value: v.value,
        numeric: v.numeric,
        unit: v.unit,
        refText: v.refText,
        refLow: v.refLow,
        refHigh: v.refHigh,
        abnormal: v.abnormal,
        confirmed: v.confirmed,
        originalValue: v.originalValue,
      })),
    };
  });

  /**
   * Read the report: the vision model when one is configured, otherwise OCR on
   * this server (services/report-extraction.ts). Rate limited because either is
   * a full-page read, not a cheap one.
   */
  app.post(
    '/reports/:id/extraction',
    {
      preHandler: requirePermission('extraction:run'),
      config: { rateLimit: { max: 20, timeWindow: '5 minutes' } },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const report = await reportInOrg(id, request.user.orgId);
      if (!report) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Report not found' } });

      try {
        await extractReport(id);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode ?? 500;
        return reply
          .status(status)
          .send({ error: { code: 'EXTRACTION_FAILED', message: e instanceof Error ? e.message : 'Extraction failed' } });
      }

      const fresh = await reportInOrg(id, request.user.orgId);
      return {
        status: fresh?.extraction?.status ?? 'failed',
        error: fresh?.extraction?.error ?? null,
        model: fresh?.extraction?.model ?? null,
        rawText: fresh?.extraction?.rawText ?? null,
        values: (fresh?.extraction?.values ?? []).map((v) => ({
          id: v.id,
          analyte: v.analyte,
          value: v.value,
          numeric: v.numeric,
          unit: v.unit,
          refText: v.refText,
          abnormal: v.abnormal,
          confirmed: v.confirmed,
        })),
      };
    },
  );

  const reviewSchema = z.object({
    values: z.array(
      z.object({
        id: z.string(),
        /** Present only when the reviewer corrected what the model read. */
        value: z.string().trim().max(60).optional(),
        unit: z.string().trim().max(24).optional(),
        analyte: z.string().trim().min(1).max(120).optional(),
        confirmed: z.boolean(),
      }),
    ),
    /** Drop rows the model invented or misread beyond repair. */
    deleteIds: z.array(z.string()).optional(),
  });

  /**
   * Human review. This is the step that turns a model reading into something
   * the chart is allowed to use — the extraction only reaches `confirmed` when
   * at least one row has been ticked, and corrections keep the model's original
   * reading alongside so the audit trail survives.
   */
  app.patch('/reports/:id/extraction', { preHandler: requirePermission('extraction:correct') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = reviewSchema.parse(request.body);
    const report = await reportInOrg(id, request.user.orgId);
    if (!report?.extraction) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No extraction to review' } });
    }
    const extractionId = report.extraction.id;
    const owned = new Set(report.extraction.values.map((v) => v.id));

    if (body.deleteIds?.length) {
      await prisma.reportValue.deleteMany({
        where: { id: { in: body.deleteIds.filter((d) => owned.has(d)) }, extractionId },
      });
    }

    for (const row of body.values) {
      if (!owned.has(row.id)) continue;
      const existing = report.extraction.values.find((v) => v.id === row.id);
      if (!existing) continue;

      const value = row.value ?? existing.value;
      const numeric = parseNumeric(value);
      const { refLow, refHigh } = parseRefRange(existing.refText ?? undefined);

      await prisma.reportValue.update({
        where: { id: row.id },
        data: {
          analyte: row.analyte ?? existing.analyte,
          value,
          numeric,
          unit: row.unit ?? existing.unit,
          // Recomputed from the corrected value, never carried over stale.
          abnormal: flagAbnormal(numeric, refLow ?? existing.refLow ?? undefined, refHigh ?? existing.refHigh ?? undefined),
          confirmed: row.confirmed,
        },
      });
    }

    const confirmedCount = await prisma.reportValue.count({ where: { extractionId, confirmed: true } });
    const updated = await prisma.reportExtraction.update({
      where: { id: extractionId },
      data: {
        status: confirmedCount > 0 ? 'confirmed' : 'extracted',
        reviewedById: request.user.sub,
        reviewedAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Clinician',
        actorRole: request.user.role,
        action: 'report.extraction_reviewed',
        target: id,
        detail: `${confirmedCount} value${confirmedCount === 1 ? '' : 's'} confirmed`,
      },
    });

    return { status: updated.status, confirmed: confirmedCount };
  });

  /**
   * Confirmed values for a patient, newest first, for trend charts.
   * Unconfirmed readings are deliberately excluded — an unreviewed model output
   * must never reach a chart a clinician reads as fact.
   */
  app.get('/patients/:id/report-values', { preHandler: requirePermission('extraction:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const patient = await prisma.patient.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const values = await prisma.reportValue.findMany({
      where: {
        confirmed: true,
        numeric: { not: null },
        extraction: { status: 'confirmed', report: { patientId: id } },
      },
      include: { extraction: { include: { report: { select: { createdAt: true, labSource: true } } } } },
      orderBy: { extraction: { report: { createdAt: 'desc' } } },
      take: 400,
    });

    return values.map((v) => ({
      analyte: v.analyte,
      numeric: v.numeric,
      unit: v.unit,
      refLow: v.refLow,
      refHigh: v.refHigh,
      abnormal: v.abnormal,
      at: v.extraction.report.createdAt.toISOString(),
      labSource: v.extraction.report.labSource,
    }));
  });
}
