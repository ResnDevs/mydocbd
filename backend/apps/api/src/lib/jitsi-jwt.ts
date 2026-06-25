import crypto from 'node:crypto';
import { loadEnv } from '@connected-care/backend-shared';

function base64Url(input: Buffer | string) {
  const buf = typeof input === 'string' ? Buffer.from(input) : input;
  return buf.toString('base64url');
}

function signHs256Jwt(payload: Record<string, unknown>, secret: string) {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64Url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

/** Build a Jitsi room JWT when JITSI_APP_ID + JITSI_APP_SECRET are configured (self-hosted Prosody). */
export function buildJitsiRoomJwt(domain: string, roomName: string, displayName?: string) {
  const env = loadEnv();
  if (!env.JITSI_APP_ID?.trim() || !env.JITSI_APP_SECRET?.trim()) return null;

  const now = Math.floor(Date.now() / 1000);
  return signHs256Jwt(
    {
      aud: 'jitsi',
      iss: env.JITSI_APP_ID,
      sub: domain,
      room: roomName,
      exp: now + 4 * 60 * 60,
      nbf: now - 10,
      context: {
        user: {
          name: displayName ?? 'Connected Care',
          moderator: true,
        },
      },
    },
    env.JITSI_APP_SECRET,
  );
}

export function jitsiJwtConfigured() {
  const env = loadEnv();
  return Boolean(env.JITSI_APP_ID?.trim() && env.JITSI_APP_SECRET?.trim());
}
