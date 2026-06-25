import crypto from 'node:crypto';
import { prisma } from '@connected-care/db';

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (ch === ',' && !quoted) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function normalizeHeader(h: string) {
  return h.toLowerCase().replace(/\s+/g, ' ').trim();
}

function pick(row: Record<string, string>, ...keys: string[]) {
  for (const k of keys) {
    const v = row[k];
    if (v?.trim()) return v.trim();
  }
  return '';
}

function parsePrice(raw: string) {
  const m = raw.match(/([\d,]+\.?\d*)/);
  if (!m) return null;
  return Math.round(parseFloat(m[1].replace(/,/g, '')));
}

export type DrugImportResult = {
  parsed: number;
  imported: number;
  skipped: number;
  errors: string[];
};

export async function importDrugsFromCsv(csvText: string): Promise<DrugImportResult> {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) {
    return { parsed: 0, imported: 0, skipped: 0, errors: ['CSV must include a header row and at least one data row'] };
  }

  const headers = splitCsvLine(lines[0]).map(normalizeHeader);
  const rows: Record<string, string>[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? '';
    });
    rows.push(row);
  }

  const batch: Array<{
    id: string;
    medexBrandId: number | null;
    organizationId: null;
    name: string;
    generic: string;
    strength: string;
    form: string;
    manufacturer: string;
    medicineType: string | null;
    drugClass: string | null;
    priceBdt: number | null;
  }> = [];

  let skipped = 0;
  const errors: string[] = [];

  for (const row of rows) {
    const brandIdRaw = pick(row, 'brand id', 'brand_id', 'id');
    const name = pick(row, 'brand name', 'name', 'brand');
    if (!name) {
      skipped++;
      continue;
    }

    const generic = pick(row, 'generic', 'generic name') || 'Unknown';
    const strength = pick(row, 'strength', 'dose') || '—';
    const form = pick(row, 'dosage form', 'form', 'type') || '—';
    const manufacturer = pick(row, 'manufacturer', 'company') || '—';
    const drugClass = pick(row, 'drug class', 'drug_class', 'class') || null;
    const medicineType = pick(row, 'type', 'medicine type') || null;
    const priceRaw = pick(row, 'package container', 'price', 'pricebdt', 'price bdt');
    const priceBdt = priceRaw ? parsePrice(priceRaw) : null;

    const brandId = brandIdRaw ? Number(brandIdRaw) : NaN;
    const id = Number.isFinite(brandId) && brandId > 0 ? `bd-${brandId}` : `csv-${cryptoRandomId()}`;

    batch.push({
      id,
      medexBrandId: Number.isFinite(brandId) && brandId > 0 ? brandId : null,
      organizationId: null,
      name,
      generic,
      strength,
      form,
      manufacturer,
      medicineType: medicineType || null,
      drugClass,
      priceBdt,
    });
  }

  let imported = 0;
  const chunkSize = 250;
  for (let i = 0; i < batch.length; i += chunkSize) {
    const chunk = batch.slice(i, i + chunkSize);
    try {
      const res = await prisma.drug.createMany({ data: chunk, skipDuplicates: true });
      imported += res.count;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : 'Import chunk failed');
    }
  }

  skipped += batch.length - imported - (errors.length ? 0 : 0);

  return {
    parsed: rows.length,
    imported,
    skipped: Math.max(0, rows.length - imported),
    errors,
  };
}

function cryptoRandomId() {
  return crypto.randomBytes(5).toString('hex');
}
