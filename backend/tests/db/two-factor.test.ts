import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  disableTwoFactor,
  enableTwoFactor,
  getTwoFactorStatus,
  isTwoFactorRequired,
  startTwoFactorSetup,
  verifyTwoFactorLogin,
} from '../../apps/api/src/services/two-factor.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Authenticator secrets lived in Organization.settings, merged on every write,
 * and four things were wrong with them: disabling 2FA put the entry straight
 * back, so it stayed on; only doctors and clinic administrators were ever
 * challenged, so the platform owner could enrol and never be asked for a code;
 * re-running setup quietly replaced an enabled secret with an unenabled one;
 * and a code could be used twice inside its window.
 */
const prisma = new PrismaClient();
let orgId: string;
const users: Record<string, string> = {};

/** The six-digit code for `secret` at time-step `step` (RFC 6238, SHA-1). */
function code(secretBase32: string, step = Math.floor(Date.now() / 30_000)) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of secretBase32.replace(/=+$/, '')) {
    value = (value << 5) | alphabet.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const n = ((mac[offset]! & 0x7f) << 24) | (mac[offset + 1]! << 16) | (mac[offset + 2]! << 8) | mac[offset + 3]!;
  return String(n % 1_000_000).padStart(6, '0');
}

const enrol = async (userId: string) => {
  const { secret } = await startTwoFactorSetup(orgId, userId, 'test');
  await enableTwoFactor(orgId, userId, code(secret));
  return secret;
};

beforeAll(async () => {
  const stamp = `${Date.now()}`;
  orgId = (await prisma.organization.create({ data: { slug: `tf-${stamp}`, name: 'Two Factor Clinic', timezone: 'Asia/Dhaka' } })).id;
  for (const role of ['doctor', 'admin', 'org_owner', 'backend_admin', 'assistant', 'patient']) {
    const user = await prisma.user.create({
      data: { organizationId: orgId, phone: `0176${stamp.slice(-6)}${Object.keys(users).length}`, role: role as never, name: `TF ${role}` },
    });
    users[role] = user.id;
  }
});

afterAll(async () => {
  if (orgId) await prisma.organization.delete({ where: { id: orgId } }).catch(() => undefined);
  await prisma.$disconnect();
});

describe('two-factor authentication', () => {
  it('turns off when it is turned off', async () => {
    const secret = await enrol(users.doctor!);
    expect(await isTwoFactorRequired(orgId, users.doctor!, 'doctor')).toBe(true);

    // Enrolment spent this step's code, and a code works once.
    await disableTwoFactor(orgId, users.doctor!, code(secret, Math.floor(Date.now() / 30_000) + 1));

    expect((await getTwoFactorStatus(orgId, users.doctor!)).enabled).toBe(false);
    expect(await isTwoFactorRequired(orgId, users.doctor!, 'doctor')).toBe(false);
  });

  it('challenges every role that enrolled, the platform owner first of all', async () => {
    for (const role of ['backend_admin', 'org_owner', 'assistant', 'patient']) {
      await enrol(users[role]!);
      expect(await isTwoFactorRequired(orgId, users[role]!, role), role).toBe(true);
    }
  });

  it('refuses to restart setup while enabled, rather than switching it off', async () => {
    const secret = await enrol(users.admin!);
    await expect(startTwoFactorSetup(orgId, users.admin!, 'again')).rejects.toMatchObject({ statusCode: 409 });
    expect(await isTwoFactorRequired(orgId, users.admin!, 'admin')).toBe(true);
    // The original secret still verifies.
    await expect(verifyTwoFactorLogin(orgId, users.admin!, code(secret, Math.floor(Date.now() / 30_000) + 1))).resolves.toBe(true);
  });

  it('accepts a code once', async () => {
    const userId = (await prisma.user.create({
      data: { organizationId: orgId, phone: `0177${Date.now() % 10_000_000}`, role: 'doctor' as never, name: 'TF Replay' },
    })).id;
    const secret = await enrol(userId);
    // Enrolment spent the current step's code; the next step's is still fresh.
    const next = code(secret, Math.floor(Date.now() / 30_000) + 1);
    await expect(verifyTwoFactorLogin(orgId, userId, next)).resolves.toBe(true);
    await expect(verifyTwoFactorLogin(orgId, userId, next)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('keeps the secret out of the organisation settings', async () => {
    await enrol(users.assistant!).catch(() => undefined);
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    expect(JSON.stringify(org.settings ?? {})).not.toContain('twoFactor');
  });
});
