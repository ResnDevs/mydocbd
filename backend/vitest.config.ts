import { defineConfig } from 'vitest/config';

/**
 * Two projects on purpose. `unit` and the HTTP tests under `integration/`
 * that inject into a Fastify instance need no database and are safe to run
 * anywhere; everything under `db/` writes to whatever DATABASE_URL points at,
 * so it is a separate script you opt into. The existing scripts/check-*.ts
 * suites still cover the authorization matrix end to end -- these tests cover
 * what those cannot reach: pure functions, and what a handler records after
 * the guard has said yes.
 */
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Database tests share one schema; running files in parallel would have
    // them deleting each other's organisations.
    fileParallelism: false,
    reporters: ['default'],
  },
});
