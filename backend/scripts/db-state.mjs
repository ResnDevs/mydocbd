// Reports whether the target database is under Prisma Migrate control, and if
// not, enough of its shape to decide how to baseline it. Strictly read-only.
//
// Exit codes: 0 usable as-is, 3 populated but unmanaged (needs baselining).
import { PrismaClient } from '@prisma/client';

// One object per migration that exists only after that migration has run, so
// an unmanaged database can be read for which migrations it already reflects.
// Keep in step with prisma/migrations; chamber_checkin adds no table, so it is
// identified by the column it adds.
const SENTINELS = [
  ['20260909000000_baseline', { table: 'User' }],
  ['20260909120000_chamber_checkin', { table: 'Chamber', column: 'checkInToken' }],
  ['20260909180000_report_extraction', { table: 'ReportExtraction' }],
  ['20260909210000_diagnostic_portal', { table: 'LabResult' }],
  ['20260910000000_billing', { table: 'Invoice' }],
  ['20261010000000_hospital_management', { table: 'Admission' }],
];

const prisma = new PrismaClient();
const q = (sql) => prisma.$queryRawUnsafe(sql);

try {
  const [{ is_managed }] = await q(`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = '_prisma_migrations'
    ) AS is_managed
  `);

  const tables = (await q(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `)).map((r) => r.table_name);

  if (is_managed) {
    const rows = await q(`
      SELECT migration_name, finished_at, rolled_back_at
      FROM "_prisma_migrations" ORDER BY started_at
    `);
    console.log('db-state: under Prisma Migrate control');
    for (const r of rows) {
      const state = r.rolled_back_at ? 'ROLLED BACK' : r.finished_at ? 'applied' : 'UNFINISHED';
      console.log(`db-state:   ${r.migration_name} - ${state}`);
    }
    process.exit(0);
  }

  if (tables.length === 0) {
    console.log('db-state: empty database, migrations will build it from scratch');
    process.exit(0);
  }

  console.log(
    `db-state: ${tables.length} tables present but no _prisma_migrations - ` +
      'this database is NOT under Prisma Migrate control'
  );
  console.log(`db-state: tables: ${tables.join(', ')}`);

  const guards = (await q(`
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public' AND indexname LIKE 'Admission_one_open%'
    ORDER BY indexname
  `)).map((r) => r.indexname);
  console.log(`db-state: admission guard indexes: ${guards.join(', ') || 'none'}`);

  const columns = new Set(
    (await q(`
      SELECT table_name || '.' || column_name AS ref
      FROM information_schema.columns WHERE table_schema = 'public'
    `)).map((r) => r.ref)
  );
  const present = new Set(tables);

  console.log('db-state: per-migration evidence (sentinel object present?)');
  const applied = [];
  for (const [name, s] of SENTINELS) {
    const has = s.column ? columns.has(`${s.table}.${s.column}`) : present.has(s.table);
    const what = s.column ? `${s.table}.${s.column}` : `table ${s.table}`;
    console.log(`db-state:   ${has ? 'PRESENT' : 'MISSING'}  ${name}  (${what})`);
    if (has) applied.push(name);
  }

  if (applied.length) {
    console.log('db-state: baseline these as already applied:');
    for (const name of applied) {
      console.log(`db-state:   npx prisma migrate resolve --applied ${name}`);
    }
  }

  process.exit(3);
} finally {
  await prisma.$disconnect();
}
