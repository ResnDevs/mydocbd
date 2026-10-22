import './load-env.js';
import { PrismaClient } from '@prisma/client';

/** Cap Prisma pool so serverless + Supabase session pooler (max ~15) don't blow up. */
function datasourceUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  if (/[?&]connection_limit=/.test(raw)) return raw;
  return raw.includes('?') ? `${raw}&connection_limit=1` : `${raw}?connection_limit=1`;
}

const url = datasourceUrl();
export const prisma = new PrismaClient(
  url ? { datasources: { db: { url } } } : undefined,
);
export { PrismaClient };
export * from '@prisma/client';

// RBAC catalogue, preset roles and their seeder.
export * from './rbac/index.js';
