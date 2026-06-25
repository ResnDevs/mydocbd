import type { FastifyRequest } from 'fastify';
import { loadEnv } from '@connected-care/backend-shared';

function normalizeIp(ip: string) {
  return ip.replace(/^::ffff:/, '');
}

export function isIpAllowed(request: FastifyRequest): boolean {
  const env = loadEnv();
  const raw = env.BACKEND_IP_ALLOWLIST?.trim();
  if (!raw) return true;

  const clientIp = normalizeIp(request.ip);
  const allowed = raw.split(',').map((s) => s.trim()).filter(Boolean);
  return allowed.some((entry) => entry === clientIp || entry === '*');
}

export async function assertBackendIpAllowlist(request: FastifyRequest) {
  if (!isIpAllowed(request)) {
    throw Object.assign(new Error('Access denied from this IP address'), { statusCode: 403 });
  }
}
