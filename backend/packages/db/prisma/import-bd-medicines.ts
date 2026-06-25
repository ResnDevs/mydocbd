/**
 * Import Bangladesh medicine catalog from Kaggle/medex CSV into Drug table.
 * Data: ahmedshahriarsakib/assorted-medicine-dataset-of-bangladesh
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { PrismaClient } from '@prisma/client';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '../data/bd-medicines');
const medicinePath = join(dataDir, 'medicine.csv');
const genericPath = join(dataDir, 'generic.csv');

const prisma = new PrismaClient();

function parsePrice(pkg: string | undefined): number | null {
  if (!pkg) return null;
  const m = pkg.match(/৳\s*([\d,]+\.?\d*)/);
  if (!m) return null;
  return Math.round(parseFloat(m[1].replace(/,/g, '')));
}

function loadGenericClasses(): Map<string, string> {
  const map = new Map<string, string>();
  if (!existsSync(genericPath)) return map;

  const rows = parse(readFileSync(genericPath, 'utf8'), {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
  }) as Record<string, string>[];

  for (const row of rows) {
    const generic = (row.generic ?? row['generic name'] ?? row.Generic ?? '').trim();
    const cls = (row['drug class'] ?? row.drug_class ?? row['Drug Class'] ?? '').trim();
    if (generic && cls) map.set(generic.toLowerCase(), cls);
  }
  return map;
}

type MedicineRow = {
  'brand id': string;
  'brand name': string;
  type: string;
  'dosage form': string;
  generic: string;
  strength: string;
  manufacturer: string;
  'package container': string;
};

async function main() {
  if (!existsSync(medicinePath)) {
    console.error(`Missing ${medicinePath}`);
    console.error('Download medicine.csv from Kaggle dataset assorted-medicine-dataset-of-bangladesh');
    process.exit(1);
  }

  const genericClasses = loadGenericClasses();
  const rows = parse(readFileSync(medicinePath, 'utf8'), {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
  }) as MedicineRow[];

  console.log(`Parsing ${rows.length} medicine rows…`);
  if (genericClasses.size) console.log(`Loaded ${genericClasses.size} generic → drug class mappings`);

  const batch: Array<{
    id: string;
    medexBrandId: number;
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
  for (const row of rows) {
    const brandId = Number(row['brand id']);
    const name = (row['brand name'] ?? '').trim();
    if (!brandId || !name) {
      skipped++;
      continue;
    }

    const generic = (row.generic ?? '').trim() || 'Unknown';
    const drugClass = genericClasses.get(generic.toLowerCase()) ?? null;

    batch.push({
      id: `bd-${brandId}`,
      medexBrandId: brandId,
      organizationId: null,
      name,
      generic,
      strength: (row.strength ?? '').trim() || '—',
      form: (row['dosage form'] ?? '').trim() || '—',
      manufacturer: (row.manufacturer ?? '').trim() || '—',
      medicineType: (row.type ?? '').trim() || null,
      drugClass,
      priceBdt: parsePrice(row['package container']),
    });
  }

  console.log(`Importing ${batch.length} drugs (${skipped} skipped)…`);

  const chunkSize = 500;
  let imported = 0;
  for (let i = 0; i < batch.length; i += chunkSize) {
    const chunk = batch.slice(i, i + chunkSize);
    await prisma.drug.createMany({ data: chunk, skipDuplicates: true });
    imported += chunk.length;
    if (imported % 5000 === 0 || imported === batch.length) {
      console.log(`  ${imported}/${batch.length}`);
    }
  }

  if (genericClasses.size) {
    console.log('Enriching drug classes from generic.csv…');
    let enriched = 0;
    for (const [generic, cls] of genericClasses) {
      const result = await prisma.drug.updateMany({
        where: { organizationId: null, generic: { equals: generic, mode: 'insensitive' } },
        data: { drugClass: cls },
      });
      enriched += result.count;
    }
    console.log(`  Updated ${enriched} drug rows with class labels`);
  }

  const total = await prisma.drug.count({ where: { organizationId: null } });
  console.log(`Done. Global catalog: ${total} medicines.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
