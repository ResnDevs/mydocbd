import type { FastifyInstance } from 'fastify';
import { Redis } from 'ioredis';
import { loadEnv } from '@connected-care/backend-shared';
import { getQueuePayload } from '../services/queue.js';
import { assertChamberInOrg } from '../lib/chamber-scope.js';

/**
 * Live queue updates for one chamber.
 *
 * The token arrives in the query string because a browser cannot set headers on
 * a websocket handshake. This handler used to verify that the token was *valid*
 * and then discard who it belonged to, so any signed-in account -- a patient
 * included -- could subscribe with another clinic's chamberId and receive its
 * waiting list, patient records attached, and every update after. The HTTP queue
 * routes had the same defect and were fixed in 5d8635e; this one was missed
 * because it lived inline in index.ts rather than in routes/queue.ts.
 *
 * It now refuses, with close code 1008 (policy violation), unless the chamber
 * belongs to the token's organisation.
 */
export async function queueSocketRoutes(app: FastifyInstance) {
  app.get('/ws/queue', { websocket: true }, async (socket, request) => {
    const { chamberId, token } = request.query as { chamberId?: string; token?: string };
    if (!chamberId || !token) {
      socket.close();
      return;
    }

    let claims: { orgId?: string };
    try {
      claims = await app.jwt.verify<{ orgId?: string }>(token);
    } catch {
      socket.close();
      return;
    }
    try {
      // '' rather than undefined: Prisma drops an undefined where-condition and
      // would match the chamber in any organisation.
      await assertChamberInOrg(claims.orgId ?? '', chamberId);
    } catch {
      socket.close(1008, 'Forbidden');
      return;
    }

    const env = loadEnv();
    let sub: Redis | null = null;
    try {
      if (env.REDIS_URL?.trim()) {
        const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false, retryStrategy: () => null });
        redis.on('error', () => undefined);
        sub = redis.duplicate();
        sub.on('error', () => undefined);
        sub.subscribe(`queue:${chamberId}`).catch(() => undefined);

        sub.on('message', (_ch: string, message: string) => {
          socket.send(message);
        });
      }

      getQueuePayload(chamberId).then((payload) => {
        socket.send(JSON.stringify({ type: 'queue.updated', payload }));
      });

      socket.on('close', () => {
        sub?.unsubscribe();
        sub?.quit();
      });
    } catch {
      getQueuePayload(chamberId).then((payload) => {
        socket.send(JSON.stringify({ type: 'queue.updated', payload }));
      });
    }
  });
}
