import type { FastifyRequest } from 'fastify';
import { getRedis } from './redis.js';

const MAX_ATTEMPTS = 10;
const WINDOW_SECS = 900; // 15 min
const BLOCK_SECS = 1800; // 30 min

export async function recordFailedLogin(ip: string): Promise<void> {
  try {
    const redis = getRedis();
    if (!redis) return;
    const key = `brute:${ip}`;
    const current = await redis.incr(key);
    if (current === 1) await redis.expire(key, WINDOW_SECS);
    if (current >= MAX_ATTEMPTS) {
      await redis.set(`block:${ip}`, '1', 'EX', BLOCK_SECS);
    }
  } catch {
    /* Redis optional — don't error if unavailable */
  }
}

export async function clearFailedLogins(ip: string): Promise<void> {
  try {
    const redis = getRedis();
    if (!redis) return;
    await redis.del(`brute:${ip}`);
  } catch {
    /* Redis optional */
  }
}

export async function isBlocked(ip: string): Promise<boolean> {
  try {
    const redis = getRedis();
    if (!redis) return false;
    return !!(await redis.get(`block:${ip}`));
  } catch {
    return false; // Redis optional — don't block if unavailable
  }
}

export async function checkBruteForce(request: FastifyRequest): Promise<{ blocked: boolean; remaining?: number }> {
  const ip = request.ip;
  if (await isBlocked(ip)) return { blocked: true };
  return { blocked: false };
}
