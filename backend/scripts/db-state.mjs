// Reports whether the target database is under Prisma Migrate control, and if
// not, enough of its shape to decide how to baseline it. Strictly read-only.
//
// Exit codes: 0 usable as-is, 3 populated but unmanaged (needs baselining).
import { PrismaClient } from '@prisma/client';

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

  process.exit(3);
} finally {
  await prisma.$disconnect();
}
