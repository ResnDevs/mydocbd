import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { loadEnv } from '@connected-care/backend-shared';

const JWKS = createRemoteJWKSet(new URL('https://fpnv.googleapis.com/v1beta/jwks'));

export type FpnvPayload = JWTPayload & {
  sub: string;
  phoneNumber?: string;
  nonce?: string;
};

export function fpnvConfigured() {
  const env = loadEnv();
  return Boolean(env.FIREBASE_PROJECT_NUMBER?.trim());
}

export function fpnvPrimaryVerification() {
  const env = loadEnv();
  return fpnvConfigured() && env.NODE_ENV === 'production';
}

/** Verify a Firebase Phone Number Verification JWT from the mobile SDK. */
export async function verifyFpnvToken(token: string): Promise<FpnvPayload> {
  const env = loadEnv();
  const projectNumber = env.FIREBASE_PROJECT_NUMBER?.trim();
  if (!projectNumber) {
    throw Object.assign(new Error('Firebase PNV is not configured on the server'), { statusCode: 503 });
  }

  const issuer = `https://fpnv.googleapis.com/projects/${projectNumber}`;
  const audience = env.FIREBASE_PROJECT_ID?.trim()
    ? [
        `https://fpnv.googleapis.com/projects/${projectNumber}`,
        `https://fpnv.googleapis.com/projects/${env.FIREBASE_PROJECT_ID.trim()}`,
      ]
    : [`https://fpnv.googleapis.com/projects/${projectNumber}`];

  const { payload, protectedHeader } = await jwtVerify(token, JWKS, {
    issuer,
    audience,
    algorithms: ['ES256'],
  });

  if (protectedHeader.typ !== 'JWT') {
    throw Object.assign(new Error('Invalid FPNV token type'), { statusCode: 401 });
  }

  const phone = payload.sub;
  if (!phone || typeof phone !== 'string') {
    throw Object.assign(new Error('FPNV token missing phone number'), { statusCode: 401 });
  }

  return { ...payload, sub: phone, phoneNumber: phone };
}

/** Normalize carrier-verified E.164 / local numbers to BD login format (01XXXXXXXXX). */
export function normalizeFpnvPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length >= 13) return `0${digits.slice(3, 13)}`;
  if (digits.startsWith('88') && digits.length >= 12) return `0${digits.slice(2, 12)}`;
  if (digits.startsWith('01') && digits.length === 11) return digits;
  return digits;
}
