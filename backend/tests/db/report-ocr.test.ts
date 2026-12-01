import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import sharp from 'sharp';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { reportExtractionRoutes } from '../../apps/api/src/routes/report-extraction.js';
import { saveUpload } from '../../apps/api/src/services/storage.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Reading an uploaded lab report with no AI service configured: Tesseract OCR
 * on this server for an image, the text layer for a PDF. Every value lands
 * unconfirmed, flagged from the printed range, with the text that was read
 * kept for the reviewer; a scan saved as PDF is refused with what to do instead.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId = '';
let patientId = '';
let token = '';
let userId = '';
const stamp = `${Date.now()}`;

const REPORT = [
  'POPULAR DIAGNOSTIC CENTRE',
  'Patient Name : Rahima Begum      Age : 34 Years',
  'Date : 12/11/2026',
  'Test                    Result    Unit       Reference',
  'Haemoglobin             10.9      g/dL       12.0 - 15.5',
  'Total WBC Count         7,800     /cumm      4,000 - 11,000',
  'Serum Creatinine        1.4       mg/dL      0.6 - 1.2',
  'Random Blood Sugar      6.1       mmol/L     < 7.8',
];

/** The report as a phone photo would carry it: dark text on a white page, in the sans-serif reports print in. */
async function reportImage(lines: string[], font = 'Arial, Helvetica, sans-serif') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1700" height="${120 + lines.length * 70}">
    <rect width="100%" height="100%" fill="#fbfbf8"/>
    ${lines.map((l, i) => `<text x="60" y="${100 + i * 70}" font-family="${font}" font-size="38" fill="#111" xml:space="preserve">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('')}
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

/** A one-page PDF: with a text layer when given lines, a drawn box (a "scan") when not. */
function pdfWith(lines: string[]) {
  const esc = (s: string) => s.replace(/[()\\]/g, '\\$&');
  const content = lines.length
    ? `BT /F1 11 Tf 16 TL 50 790 Td ${lines.map((l) => `(${esc(l)}) Tj T*`).join(' ')} ET`
    : '0 0 0 RG 50 50 400 600 re S';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

async function upload(buffer: Buffer, name: string) {
  const storageKey = await saveUpload(buffer, name);
  return (await prisma.reportUpload.create({ data: { patientId, uploadedById: userId, type: 'Blood report', storageKey } })).id;
}

const read = (id: string) => app.inject({ method: 'POST', url: `/api/v1/reports/${id}/extraction`, headers: { authorization: `Bearer ${token}` } });

beforeAll(async () => {
  // No vision model: the on-server OCR is the reader.
  delete process.env.LLM_BASE_URL;
  delete process.env.ANTHROPIC_API_KEY;
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => reply.status(typeof err.statusCode === 'number' ? err.statusCode : 500).send({ error: err.message }));
  await app.register(async (api) => reportExtractionRoutes(api), { prefix: '/api/v1' });
  await app.ready();
  orgId = (await prisma.organization.create({ data: { slug: `ocr-${stamp}`, name: 'OCR Clinic', timezone: 'Asia/Dhaka' } })).id;
  const doctor = await prisma.user.create({ data: { organizationId: orgId, phone: `0187${stamp.slice(-7)}`, role: 'doctor', name: 'Dr OCR' } });
  userId = doctor.id;
  token = app.jwt.sign({ sub: doctor.id, orgId, role: 'doctor' as never, name: 'Dr OCR' });
  patientId = (await prisma.patient.create({ data: { id: `P-OCR-${stamp}`, organizationId: orgId, name: 'OCR Patient', init: 'OP', age: 34, sex: 'F', blood: 'O+', phone: `0188${stamp.slice(-7)}` } })).id;
}, 60_000);

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

describe('reading a lab report on this server', () => {
  it('reads a photographed report with OCR: every result, unconfirmed, flagged from its printed range', async () => {
    const id = await upload(await reportImage(REPORT), 'cbc.jpg');
    const res = await read(id);
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.status).toBe('extracted');
    expect(body.model).toMatch(/Tesseract OCR \(on this server/);
    const byName = Object.fromEntries(body.values.map((v: { analyte: string }) => [v.analyte, v]));
    expect(byName['Haemoglobin']).toMatchObject({ value: '10.9', unit: 'g/dL', abnormal: 'low', confirmed: false });
    expect(byName['Total WBC Count']).toMatchObject({ value: '7800', unit: '/cumm' });
    expect(byName['Serum Creatinine']).toMatchObject({ value: '1.4', abnormal: 'high' });
    expect(byName['Random Blood Sugar']).toMatchObject({ value: '6.1', unit: 'mmol/L' });
    // The form's furniture is not a result, and the text read is kept for the reviewer.
    expect(body.values.map((v: { analyte: string }) => v.analyte).join(' ')).not.toMatch(/Patient|Age|Date/);
    expect(body.rawText).toMatch(/Haemoglobin/);
  }, 60_000);

  it('leaves a line it misread for the reviewer instead of reporting a wrong value', async () => {
    // A thin monospace face is hard for OCR; whatever it misreads must not become a plausible number.
    const id = await upload(await reportImage(REPORT, 'Courier New, monospace'), 'mono.jpg');
    const body = (await read(id)).json();
    const wrong = body.values.filter((v: { analyte: string; value: string }) => {
      const truth: Record<string, string> = { Haemoglobin: '10.9', 'Total WBC Count': '7800', 'Serum Creatinine': '1.4', 'Random Blood Sugar': '6.1' };
      const name = Object.keys(truth).find((k) => v.analyte.startsWith(k));
      return !name || truth[name] !== v.value;
    });
    expect(wrong, JSON.stringify(body.values)).toEqual([]);
  }, 60_000);

  it("reads a PDF's own text without OCR", async () => {
    const id = await upload(pdfWith(REPORT), 'cbc.pdf');
    const body = (await read(id)).json();
    expect(body.status).toBe('extracted');
    expect(body.model).toBe('PDF text (on this server)');
    expect(body.values.find((v: { analyte: string }) => v.analyte === 'Haemoglobin')).toMatchObject({ value: '10.9', abnormal: 'low' });
  }, 60_000);

  it('refuses a scan saved as PDF, saying what to upload instead', async () => {
    const id = await upload(pdfWith([]), 'scan.pdf');
    const body = (await read(id)).json();
    expect(body.status).toBe('failed');
    expect(body.error).toMatch(/no text in it .* photo of each page/i);
  }, 60_000);

  it('keeps what it read when it recognised no results, for the reviewer to work from', async () => {
    const id = await upload(await reportImage(['Dear patient,', 'Please collect your report from counter 3.']), 'note.jpg');
    const body = (await read(id)).json();
    expect(body.status).toBe('failed');
    expect(body.error).toMatch(/no test results were recognised/i);
    expect(body.rawText).toMatch(/counter/i);
  }, 60_000);
});
