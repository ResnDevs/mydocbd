// Tracks large IP bursts — blocks IPs sending > 500 req/min
import { getRedis } from './redis.js';

const BURST_LIMIT = 500;
const BURST_WINDOW_SECS = 60;
const BURST_BLOCK_SECS = 300; // 5 min

export async function trackRequest(ip: string): Promise<boolean> {
  try {
    const redis = getRedis();
    if (!redis) return false;
    const key = `ddos:${ip}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, BURST_WINDOW_SECS);
    if (count > BURST_LIMIT) {
      await redis.set(`ddos_block:${ip}`, '1', 'EX', BURST_BLOCK_SECS);
      return true; // blocked
    }
    return (await redis.exists(`ddos_block:${ip}`)) > 0;
  } catch {
    return false; // Redis optional
  }
}
