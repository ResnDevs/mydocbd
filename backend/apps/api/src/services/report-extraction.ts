import { prisma } from '@connected-care/db';
import { getVisionProvider } from './llm.js';
import { readUpload } from './storage.js';
import { flagAbnormal, parseNumeric, parseRefRange } from '../lib/report-values.js';

export { flagAbnormal, parseNumeric, parseRefRange };

/**
 * Read a printed lab report into structured analyte rows.
 *
 * Scope is deliberate: PRINTED reports only. Published accuracy on printed
 * documents is high; handwritten prescriptions are a different and unsolved
 * problem and are not attempted here.
 *
 * Nothing this produces is clinical truth. Every row lands unconfirmed and only
 * a human ticking it against the original image promotes the extraction to
 * `confirmed` — which is the only state allowed to feed a trend chart. At
 * realistic accuracy a silent wrong value is worse than no value, so the review
 * step is the product, and the model is the convenience.
 */

const SYSTEM = `You read printed laboratory reports and return ONLY valid JSON, no markdown.

Shape:
{"values":[{"analyte":"Haemoglobin","value":"11.2","unit":"g/dL","refText":"13.0 - 17.0"}]}

Rules:
- Transcribe exactly what is printed. Never infer, correct or complete a value.
- If a value is unreadable, omit that row entirely rather than guessing.
- Keep the value as printed, including "Negative", "Trace", "<0.01".
- refText is the reference range exactly as printed, or omit it.
- Do not diagnose, interpret or comment. Values only.`;

export interface ExtractedValue {
  analyte: string;
  value: string;
  unit?: string;
  refText?: string;
}

function mimeFor(key: string): string {
  const ext = key.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'pdf') return 'application/pdf';
  return 'image/jpeg';
}

export async function extractReport(reportId: string) {
  const report = await prisma.reportUpload.findUnique({ where: { id: reportId } });
  if (!report) throw Object.assign(new Error('Report not found'), { statusCode: 404 });

  const provider = getVisionProvider();
  if (!provider) {
    throw Object.assign(
      new Error('No vision model configured. Set LLM_BASE_URL (self-hosted) or ANTHROPIC_API_KEY.'),
      { statusCode: 503 },
    );
  }

  const extraction = await prisma.reportExtraction.upsert({
    where: { reportId },
    create: { reportId, status: 'pending' },
    update: { status: 'pending', error: null },
  });
  // A re-run replaces the previous reading rather than accumulating duplicates.
  await prisma.reportValue.deleteMany({ where: { extractionId: extraction.id } });

  try {
    const buffer = await readUpload(report.storageKey);
    const raw = await provider.completeVision({
      system: SYSTEM,
      message: 'Extract every analyte, value, unit and reference range from this report.',
      images: [{ base64: buffer.toString('base64'), mediaType: mimeFor(report.storageKey) }],
      maxTokens: 2000,
    });

    if (!raw) {
      await prisma.reportExtraction.update({
        where: { id: extraction.id },
        data: { status: 'failed', error: 'The model returned nothing.' },
      });
      return { status: 'failed' as const, values: [] };
    }

    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    let parsed: { values?: ExtractedValue[] };
    try {
      parsed = JSON.parse(cleaned) as { values?: ExtractedValue[] };
    } catch {
      await prisma.reportExtraction.update({
        where: { id: extraction.id },
        data: { status: 'failed', error: 'The model did not return usable JSON.', rawText: raw.slice(0, 4000) },
      });
      return { status: 'failed' as const, values: [] };
    }

    const rows = (parsed.values ?? [])
      .filter((v) => v && typeof v.analyte === 'string' && typeof v.value === 'string')
      .slice(0, 80);

    await prisma.reportValue.createMany({
      data: rows.map((v, i) => {
        const { refLow, refHigh } = parseRefRange(v.refText);
        const numeric = parseNumeric(v.value);
        return {
          extractionId: extraction.id,
          analyte: String(v.analyte).slice(0, 120),
          value: String(v.value).slice(0, 60),
          numeric,
          unit: v.unit ? String(v.unit).slice(0, 24) : null,
          refLow,
          refHigh,
          refText: v.refText ? String(v.refText).slice(0, 60) : null,
          abnormal: flagAbnormal(numeric, refLow, refHigh),
          originalValue: String(v.value).slice(0, 60),
          sortOrder: i,
        };
      }),
    });

    await prisma.reportExtraction.update({
      where: { id: extraction.id },
      data: {
        status: 'extracted',
        model: provider.id,
        rawText: raw.slice(0, 8000),
        extractedAt: new Date(),
        error: null,
      },
    });

    return { status: 'extracted' as const, values: rows };
  } catch (e) {
    await prisma.reportExtraction.update({
      where: { id: extraction.id },
      data: { status: 'failed', error: e instanceof Error ? e.message.slice(0, 500) : 'Extraction failed.' },
    });
    throw e;
  }
}
