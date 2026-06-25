/**
 * Baseline Prisma migration history for databases created via `db push`.
 *
 * Use when `prisma migrate deploy` fails with P3005 (schema not empty, no
 * _prisma_migrations history). Verifies the live DB matches schema.prisma,
 * then marks each migration folder as already applied — no DDL is run.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = join(packageRoot, 'prisma', 'migrations');

function prisma(args: string[], inherit = false): string {
  return execFileSync('npx', ['prisma', ...args], {
    cwd: packageRoot,
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : ['inherit', 'pipe', 'pipe'],
    env: process.env,
  });
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Run via: dotenv -e ../../.env -- tsx prisma/baseline-migrations.ts');
  process.exit(1);
}

const migrations = readdirSync(migrationsDir)
  .filter((name) => /^\d+_/.test(name))
  .sort();

if (migrations.length === 0) {
  console.error('No migration folders found in prisma/migrations/');
  process.exit(1);
}

console.log(`Found ${migrations.length} migration(s): ${migrations.join(', ')}`);

try {
  prisma([
    'migrate',
    'diff',
    '--from-url',
    process.env.DATABASE_URL,
    '--to-schema-datamodel',
    'prisma/schema.prisma',
    '--exit-code',
  ]);
  console.log('Database schema matches prisma/schema.prisma.');
} catch (error: unknown) {
  const status = (error as NodeJS.ErrnoException & { status?: number }).status;
  if (status === 2) {
    console.error(
      'Database schema does not match prisma/schema.prisma.\n' +
        '  Dev: run `npm run db:push` until in sync, then re-run baseline.\n' +
        '  Prod: apply pending migrations manually before baselining.',
    );
    process.exit(1);
  }
  throw error;
}

const statusOut = prisma(['migrate', 'status']);
const pending = new Set(
  [...statusOut.matchAll(/^(\d+_\w+)$/gm)].map((m) => m[1]),
);

let marked = 0;
for (const name of migrations) {
  if (!pending.has(name)) {
    console.log(`Skipping ${name} (already applied).`);
    continue;
  }
  console.log(`Marking ${name} as applied...`);
  prisma(['migrate', 'resolve', '--applied', name], true);
  marked++;
}

if (marked === 0) {
  console.log('All migrations already recorded. Nothing to baseline.');
} else {
  console.log(`Baselined ${marked} migration(s). Verify with: npm run migrate`);
}
