import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { storageUsableHere } from '../../apps/api/src/services/storage.js';
import { runPlatformBackup } from '../../apps/api/src/services/backups.js';

let saved: string | undefined;
beforeEach(() => {
  saved = process.env.VERCEL;
});
afterEach(() => {
  if (saved === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = saved;
});

describe('storageUsableHere', () => {
  // /health used to report storage "configured" whenever the provider was
  // local -- true on a laptop, false on Vercel, where every upload is refused.
  it('treats local storage as usable off a serverless host', () => {
    delete process.env.VERCEL;
    expect(storageUsableHere({ provider: 'local' })).toBe(true);
    expect(storageUsableHere({})).toBe(true);
  });

  it('treats local storage as unusable on a serverless host', () => {
    process.env.VERCEL = '1';
    expect(storageUsableHere({ provider: 'local' })).toBe(false);
    expect(storageUsableHere({})).toBe(false);
  });

  it('treats a bucket as usable anywhere', () => {
    for (const v of [undefined, '1']) {
      if (v === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = v;
      expect(storageUsableHere({ provider: 's3', bucket: 'clinic-uploads' })).toBe(true);
    }
  });

  it('does not count a remote provider with no bucket', () => {
    process.env.VERCEL = '1';
    expect(storageUsableHere({ provider: 's3', bucket: '' })).toBe(false);
  });
});

describe('runPlatformBackup on a serverless host', () => {
  it('refuses with the reason, before touching the database', async () => {
    // No database is configured for this test file: if the guard ran after the
    // first query, this would fail on the connection instead of the 503.
    process.env.VERCEL = '1';
    await expect(runPlatformBackup({ source: 'manual' })).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringContaining('serverless host'),
    });
  });
});
