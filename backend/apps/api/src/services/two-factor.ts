import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { prisma } from '@connected-care/db';

function base32Encode(buf: Buffer): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = input.replace(/=+$/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function hotp(secret: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', secret).update(buf).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const code = ((hmac[offset]! & 0x7f) << 24) | ((hmac[offset + 1]! & 0xff) << 16) | ((hmac[offset + 2]! & 0xff) << 8) | (hmac[offset + 3]! & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

/** The time-step whose code `token` is, within `window` steps of now, or null. */
function matchingStep(secretBase32: string, token: string, window = 1): number | null {
  if (typeof token !== 'string') return null;
  const secret = base32Decode(secretBase32);
  const step = Math.floor(Date.now() / 1000 / 30);
  const normalized = token.replace(/\s/g, '').padStart(6, '0');
  for (let i = -window; i <= window; i++) {
    const expected = hotp(secret, step + i);
    if (expected.length === normalized.length && timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))) return step + i;
  }
  return null;
}

export function verifyTotp(secretBase32: string, token: string, window = 1): boolean {
  return matchingStep(secretBase32, token, window) !== null;
}

/*
 * Enrolments live in UserTwoFactor. They were kept in Organization.settings,
 * where each write merged the old map back in -- so disabling 2FA put the
 * entry straight back -- and where the settings API once returned them. The
 * orgId parameters are kept for the callers; a userId is unique on its own.
 */

/**
 * Accepts `token` for `userId` if it is a current code that has not been used,
 * and records it as used. The conditional update is what makes a code work
 * once, even for two requests racing with the same one.
 */
async function spendCode(userId: string, secret: string, token: string) {
  const step = matchingStep(secret, token);
  if (step === null) return false;
  const spent = await prisma.userTwoFactor.updateMany({
    where: { userId, OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }] },
    data: { lastUsedStep: step },
  });
  return spent.count === 1;
}

const invalidCode = () => Object.assign(new Error('Invalid authenticator code'), { statusCode: 401 });

export async function getTwoFactorStatus(_orgId: string, userId: string) {
  const row = await prisma.userTwoFactor.findUnique({ where: { userId } });
  return { enabled: Boolean(row?.enabled), configured: Boolean(row?.secret) };
}

export async function startTwoFactorSetup(_orgId: string, userId: string, accountName: string) {
  const existing = await prisma.userTwoFactor.findUnique({ where: { userId } });
  // Replacing the secret here used to switch 2FA off without a code.
  if (existing?.enabled) {
    throw Object.assign(new Error('Two-factor authentication is already on. Turn it off first.'), { statusCode: 409 });
  }
  const secret = base32Encode(randomBytes(20));
  await prisma.userTwoFactor.upsert({
    where: { userId },
    create: { userId, secret, enabled: false },
    update: { secret, enabled: false, lastUsedStep: null },
  });
  const issuer = 'ConnectedCare';
  const uri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;
  return { secret, uri };
}

export async function enableTwoFactor(_orgId: string, userId: string, token: string) {
  const row = await prisma.userTwoFactor.findUnique({ where: { userId } });
  if (!row?.secret) throw Object.assign(new Error('Start 2FA setup first'), { statusCode: 400 });
  if (!(await spendCode(userId, row.secret, token))) throw invalidCode();
  await prisma.userTwoFactor.update({ where: { userId }, data: { enabled: true } });
  return { ok: true, enabled: true };
}

export async function disableTwoFactor(_orgId: string, userId: string, token: string) {
  const row = await prisma.userTwoFactor.findUnique({ where: { userId } });
  if (!row?.enabled) return { ok: true, enabled: false };
  if (!(await spendCode(userId, row.secret, token))) throw invalidCode();
  await prisma.userTwoFactor.delete({ where: { userId } });
  return { ok: true, enabled: false };
}

/**
 * Whether signing in needs a code. Every enrolled account does: this asked
 * only of doctors and clinic administrators, so the platform owner, clinic
 * owners, assistants and patients could enrol and were never challenged.
 */
export async function isTwoFactorRequired(_orgId: string, userId: string, _role: string) {
  const row = await prisma.userTwoFactor.findUnique({ where: { userId }, select: { enabled: true } });
  return Boolean(row?.enabled);
}

export async function verifyTwoFactorLogin(_orgId: string, userId: string, token: string) {
  const row = await prisma.userTwoFactor.findUnique({ where: { userId } });
  if (!row?.enabled) throw Object.assign(new Error('2FA not enabled'), { statusCode: 400 });
  if (!(await spendCode(userId, row.secret, token))) throw invalidCode();
  return true;
}
