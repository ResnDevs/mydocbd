import { prisma } from '@connected-care/db';
import { loadEnv } from '@connected-care/backend-shared';
import { getVisionProvider } from './llm.js';
import { readReportText } from './ocr.js';
import { parseReportText } from '../lib/report-text.js';
import { readUpload } from './storage.js';
import { flagAbnormal, parseNumeric, parseRefRange } from '../lib/report-values.js';

export { flagAbnormal, parseNumeric, parseRefRange };

/**
 * Read a printed lab report into structured analyte rows.
 *
 * Two readers: the configured vision model, or -- when there is none, or
 * REPORT_READER=ocr -- Tesseract OCR on this server with a parser for result
 * lines (services/ocr.ts, lib/report-text.ts). The OCR needs no key and sends
 * nothing anywhere.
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

/** Thrown for a reading that produced nothing usable; `raw` is kept for audit. */
class Unreadable extends Error {
  constructor(message: string, readonly raw?: string) {
    super(message);
  }
}

/** The configured vision model's reading of the report. */
async function readWithVision(provider: NonNullable<ReturnType<typeof getVisionProvider>>, buffer: Buffer, mediaType: string) {
  const raw = await provider.completeVision({
    system: SYSTEM,
    message: 'Extract every analyte, value, unit and reference range from this report.',
    images: [{ base64: buffer.toString('base64'), mediaType }],
    maxTokens: 2000,
  });
  if (!raw) throw new Unreadable('The model returned nothing.');
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  let parsed: { values?: ExtractedValue[] };
  try {
    parsed = JSON.parse(cleaned) as { values?: ExtractedValue[] };
  } catch {
    throw new Unreadable('The model did not return usable JSON.', raw);
  }
  const rows = (parsed.values ?? []).filter((v) => v && typeof v.analyte === 'string' && typeof v.value === 'string');
  return { rows, raw, model: provider.id };
}

/** The on-server reading: OCR (or a PDF's own text), then the lines that read as results. */
async function readWithOcr(buffer: Buffer, mediaType: string) {
  const read = await readReportText(buffer, mediaType);
  if (!read.text.trim()) {
    throw new Unreadable(
      mediaType === 'application/pdf'
        ? 'This PDF has no text in it (it is a scan). Upload a photo of each page instead.'
        : 'No text could be read from this image. A sharper, straighter photo in good light usually reads.',
    );
  }
  const rows = parseReportText(read.text);
  const model = read.engine === 'pdf-text' ? 'PDF text (on this server)' : `Tesseract OCR (on this server, ${read.confidence}% confidence)`;
  if (rows.length === 0) {
    throw new Unreadable('Text was read, but no test results were recognised in it. Enter the values from the report by hand.', read.text);
  }
  return { rows, raw: read.text, model };
}

export async function extractReport(reportId: string) {
  const report = await prisma.reportUpload.findUnique({ where: { id: reportId } });
  if (!report) throw Object.assign(new Error('Report not found'), { statusCode: 404 });

  // The vision model when there is one and it is allowed; the on-server OCR otherwise.
  const reader = loadEnv().REPORT_READER;
  const provider = reader === 'ocr' ? null : getVisionProvider();
  if (reader === 'vision' && !provider) {
    throw Object.assign(new Error('REPORT_READER is vision, but no vision model is configured.'), { statusCode: 503 });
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
    const mediaType = mimeFor(report.storageKey);
    const { rows: all, raw, model } = provider ? await readWithVision(provider, buffer, mediaType) : await readWithOcr(buffer, mediaType);
    const rows = all.slice(0, 80);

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
      data: { status: 'extracted', model, rawText: raw.slice(0, 8000), extractedAt: new Date(), error: null },
    });

    return { status: 'extracted' as const, values: rows };
  } catch (e) {
    if (e instanceof Unreadable) {
      await prisma.reportExtraction.update({
        where: { id: extraction.id },
        data: { status: 'failed', error: e.message, ...(e.raw && { rawText: e.raw.slice(0, 8000) }) },
      });
      return { status: 'failed' as const, values: [] };
    }
    await prisma.reportExtraction.update({
      where: { id: extraction.id },
      data: { status: 'failed', error: e instanceof Error ? e.message.slice(0, 500) : 'Extraction failed.' },
    });
    throw e;
  }
}
