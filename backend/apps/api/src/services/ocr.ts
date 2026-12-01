import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import tesseract from 'tesseract.js';

/**
 * Optical character recognition on this server: Tesseract 5 (tesseract.js,
 * WebAssembly) with the English model shipped in node_modules
 * (@tesseract.js-data/eng), so a report image never leaves the server and no
 * AI service or key is needed. PDFs that carry a text layer -- most
 * laboratory software prints them -- are read directly with pdf.js.
 *
 * Printed text only. Handwriting is not attempted (see report-extraction.ts).
 */

const require = createRequire(import.meta.url);
const LANG_DIR = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');

type Worker = Awaited<ReturnType<typeof tesseract.createWorker>>;
let worker: Promise<Worker> | null = null;

/** One worker per process: starting one loads the model, which costs more than reading a page. */
function getWorker(): Promise<Worker> {
  worker ??= (async () => {
    const w = await tesseract.createWorker('eng', tesseract.OEM.LSTM_ONLY, {
      langPath: LANG_DIR,
      // A serverless function can only write under the temp directory.
      cachePath: path.join(os.tmpdir(), 'tesseract-cache'),
      gzip: true,
    });
    // A report is a table: one block, columns kept apart by their spacing.
    await w.setParameters({ tessedit_pageseg_mode: tesseract.PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' });
    return w;
  })().catch((e) => {
    worker = null;
    throw e;
  });
  return worker;
}

/**
 * A photo or scan made readable: turned upright from its EXIF, grey, contrast
 * stretched, and scaled to about 300 dpi across an A4 page. Enlarging matters:
 * measured on a printed results table, a "1.4" read at its original size came
 * back as "I 2"; at 1.5 times, every value read correctly. A 12-megapixel phone
 * photo is brought down to the same size so it does not take a minute.
 */
export async function prepareImage(buffer: Buffer): Promise<Buffer> {
  const img = sharp(buffer, { failOn: 'none' }).rotate();
  const meta = await img.metadata();
  const width = meta.autoOrient?.width ?? meta.width ?? 0;
  const target = width < 2400 ? 2550 : width > 3400 ? 3000 : undefined;
  return img
    .resize(target ? { width: target } : undefined)
    .grayscale()
    .normalise()
    .sharpen()
    .png()
    .toBuffer();
}

export interface OcrResult {
  text: string;
  /** Mean word confidence, 0-100. */
  confidence: number;
}

export async function ocrImage(buffer: Buffer): Promise<OcrResult> {
  const prepared = await prepareImage(buffer);
  const w = await getWorker();
  const { data } = await w.recognize(prepared);
  return { text: data.text ?? '', confidence: Math.round(data.confidence ?? 0) };
}

/**
 * The text layer of a PDF, page by page, with items on one baseline joined into
 * one line so a table row stays a row. A scan saved as PDF has no text layer:
 * that returns an empty string, and the caller says so.
 */
export async function pdfText(buffer: Buffer, maxPages = 10): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const doc = await task.promise;
  const lines: string[] = [];
  try {
    for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const rows = new Map<number, Array<{ x: number; s: string }>>();
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const y = Math.round(item.transform[5] / 3) * 3;
        const row = rows.get(y) ?? [];
        row.push({ x: item.transform[4], s: item.str });
        rows.set(y, row);
      }
      for (const y of [...rows.keys()].sort((a, b) => b - a)) {
        lines.push(rows.get(y)!.sort((a, b) => a.x - b.x).map((i) => i.s).join('  '));
      }
    }
  } finally {
    await task.destroy();
  }
  return lines.join('\n');
}

export interface ReadText {
  text: string;
  engine: 'pdf-text' | 'tesseract';
  confidence: number | null;
}

/** The printed text of an uploaded report, by whichever route its file type allows. */
export async function readReportText(buffer: Buffer, mediaType: string): Promise<ReadText> {
  if (mediaType === 'application/pdf') {
    return { text: await pdfText(buffer), engine: 'pdf-text', confidence: null };
  }
  const { text, confidence } = await ocrImage(buffer);
  return { text, engine: 'tesseract', confidence };
}
