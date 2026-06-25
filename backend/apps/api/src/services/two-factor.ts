import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { prisma, Prisma } from '@connected-care/db';

type OrgSettings = {
  twoFactor?: Record<string, { secret: string; enabled: boolean }>;
};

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

export function verifyTotp(secretBase32: string, token: string, window = 1): boolean {
  const secret = base32Decode(secretBase32);
  const step = Math.floor(Date.now() / 1000 / 30);
  const normalized = token.replace(/\s/g, '');
  for (let i = -window; i <= window; i++) {
    const expected = hotp(secret, step + i);
    try {
      if (timingSafeEqual(Buffer.from(expected), Buffer.from(normalized.padStart(6, '0')))) return true;
    } catch {
      if (expected === normalized) return true;
    }
  }
  return false;
}

async function readOrgSettings(orgId: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  return ((org?.settings ?? {}) as OrgSettings);
}

async function writeOrgSettings(orgId: string, patch: Partial<OrgSettings>) {
  const current = await readOrgSettings(orgId);
  const next = { ...current, ...patch, twoFactor: { ...current.twoFactor, ...patch.twoFactor } };
  await prisma.organization.update({
    where: { id: orgId },
    data: { settings: next as unknown as Prisma.InputJsonValue },
  });
}

export async function getTwoFactorStatus(orgId: string, userId: string) {
  const settings = await readOrgSettings(orgId);
  const row = settings.twoFactor?.[userId];
  return { enabled: Boolean(row?.enabled), configured: Boolean(row?.secret) };
}

export async function startTwoFactorSetup(orgId: string, userId: string, accountName: string) {
  const secret = base32Encode(randomBytes(20));
  const settings = await readOrgSettings(orgId);
  await writeOrgSettings(orgId, {
    twoFactor: { ...settings.twoFactor, [userId]: { secret, enabled: false } },
  });
  const issuer = 'ConnectedCare';
  const uri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;
  return { secret, uri };
}

export async function enableTwoFactor(orgId: string, userId: string, token: string) {
  const settings = await readOrgSettings(orgId);
  const row = settings.twoFactor?.[userId];
  if (!row?.secret) throw Object.assign(new Error('Start 2FA setup first'), { statusCode: 400 });
  if (!verifyTotp(row.secret, token)) throw Object.assign(new Error('Invalid authenticator code'), { statusCode: 401 });
  await writeOrgSettings(orgId, {
    twoFactor: { ...settings.twoFactor, [userId]: { secret: row.secret, enabled: true } },
  });
  return { ok: true, enabled: true };
}

export async function disableTwoFactor(orgId: string, userId: string, token: string) {
  const settings = await readOrgSettings(orgId);
  const row = settings.twoFactor?.[userId];
  if (!row?.enabled || !row.secret) return { ok: true, enabled: false };
  if (!verifyTotp(row.secret, token)) throw Object.assign(new Error('Invalid authenticator code'), { statusCode: 401 });
  const next = { ...settings.twoFactor };
  delete next[userId];
  await writeOrgSettings(orgId, { twoFactor: next });
  return { ok: true, enabled: false };
}

export async function isTwoFactorRequired(orgId: string, userId: string, role: string) {
  if (role !== 'doctor' && role !== 'admin') return false;
  const settings = await readOrgSettings(orgId);
  return Boolean(settings.twoFactor?.[userId]?.enabled);
}

export async function verifyTwoFactorLogin(orgId: string, userId: string, token: string) {
  const settings = await readOrgSettings(orgId);
  const row = settings.twoFactor?.[userId];
  if (!row?.enabled || !row.secret) throw Object.assign(new Error('2FA not enabled'), { statusCode: 400 });
  if (!verifyTotp(row.secret, token)) throw Object.assign(new Error('Invalid authenticator code'), { statusCode: 401 });
  return true;
}
