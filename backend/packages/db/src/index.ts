import './load-env.js';
import { PrismaClient } from '@prisma/client';

/** Cap Prisma pool so serverless + Supabase session pooler (max ~15) don't blow up,
 *  and give queued concurrent page-load queries enough pool_timeout headroom. */
function datasourceUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  const params: string[] = [];
  if (!/[?&]connection_limit=/.test(raw)) params.push('connection_limit=1');
  if (!/[?&]pool_timeout=/.test(raw)) params.push('pool_timeout=25');
  if (params.length === 0) return raw;
  return raw.includes('?') ? `${raw}&${params.join('&')}` : `${raw}?${params.join('&')}`;
}

const url = datasourceUrl();
export const prisma = new PrismaClient(
  url ? { datasources: { db: { url } } } : undefined,
);
export { PrismaClient };
export * from '@prisma/client';

// RBAC catalogue, preset roles and their seeder.
export * from './rbac/index.js';
