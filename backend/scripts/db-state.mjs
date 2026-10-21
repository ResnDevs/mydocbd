// Decides how to bring a database under Prisma Migrate control, for the case
// where it was built outside Migrate and so has no _prisma_migrations.
//
// A migration counts as already applied only if every object it creates is
// present. Objects are read out of the migration SQL rather than listed here,
// so this stays correct as migrations are added. A migration that is only
// partly present is ambiguous and aborts: baselining it would skip the rest of
// its statements, and running it would re-create live tables.
//
// Exit codes: 0 nothing to baseline, 3 a baseline plan was printed,
// 4 ambiguous, refuse to guess.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

// fileURLToPath, not .pathname: the latter leaves spaces in the path percent-encoded.
const MIGRATIONS = fileURLToPath(new URL('../packages/db/prisma/migrations', import.meta.url));

function objectsOf(sql) {
  const tables = new Set();
  const columns = new Set();
  for (const m of sql.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?"([^"]+)"/gi)) {
    tables.add(m[1]);
  }
  // Only columns added to tables this migration does not itself create: a
  // migration that creates the table already accounts for its columns.
  for (const m of sql.matchAll(
    /ALTER TABLE\s+"([^"]+)"\s+ADD COLUMN\s+(?:IF NOT EXISTS\s+)?"([^"]+)"/gi
  )) {
    if (!tables.has(m[1])) columns.add(`${m[1]}.${m[2]}`);
  }
  return { tables: [...tables], columns: [...columns] };
}

const migrations = readdirSync(MIGRATIONS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort()
  .map((name) => {
    let sql = '';
    try {
      sql = readFileSync(join(MIGRATIONS, name, 'migration.sql'), 'utf8');
    } catch {
      return { name, missingFile: true, tables: [], columns: [] };
    }
    return { name, ...objectsOf(sql) };
  });

const prisma = new PrismaClient();
const q = (sql) => prisma.$queryRawUnsafe(sql);

try {
  const [{ is_managed }] = await q(`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = '_prisma_migrations'
    ) AS is_managed
  `);
  if (is_managed) {
    console.log('db-state: already under Prisma Migrate control');
    process.exit(0);
  }

  const tables = new Set(
    (await q(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `)).map((r) => r.table_name)
  );
  if (tables.size === 0) {
    console.log('db-state: empty database, migrations will build it from scratch');
    process.exit(0);
  }

  const columns = new Set(
    (await q(`
      SELECT table_name || '.' || column_name AS ref
      FROM information_schema.columns WHERE table_schema = 'public'
    `)).map((r) => r.ref)
  );

  console.log(
    `db-state: ${tables.size} tables but no _prisma_migrations - built outside Prisma Migrate`
  );

  const baseline = [];
  let ambiguous = false;

  for (const m of migrations) {
    if (m.missingFile) {
      console.log(`db-state:   AMBIGUOUS ${m.name} - migration.sql is missing`);
      ambiguous = true;
      continue;
    }
    const want = m.tables.length ? m.tables : m.columns;
    const kind = m.tables.length ? 'tables' : 'columns';
    if (!want.length) {
      console.log(`db-state:   PENDING   ${m.name} - creates no objects, will just run`);
      continue;
    }
    const have = m.tables.length
      ? want.filter((t) => tables.has(t))
      : want.filter((c) => columns.has(c));

    if (have.length === want.length) {
      console.log(`db-state:   APPLIED   ${m.name} - all ${want.length} ${kind} present`);
      baseline.push(m.name);
    } else if (have.length === 0) {
      console.log(`db-state:   PENDING   ${m.name} - none of its ${want.length} ${kind} present`);
    } else {
      console.log(
        `db-state:   AMBIGUOUS ${m.name} - ${have.length} of ${want.length} ${kind} present: ` +
          `missing ${want.filter((x) => !have.includes(x)).join(', ')}`
      );
      ambiguous = true;
    }
  }

  if (ambiguous) {
    console.error(
      '\ndb-state: a migration is only partly present, so the history cannot be\n' +
        'reconstructed safely. Baselining it would skip its remaining statements and\n' +
        'running it would re-create live tables. Resolve this by hand.'
    );
    process.exit(4);
  }

  for (const name of baseline) console.log(`db-state: BASELINE ${name}`);
  process.exit(3);
} finally {
  await prisma.$disconnect();
}
