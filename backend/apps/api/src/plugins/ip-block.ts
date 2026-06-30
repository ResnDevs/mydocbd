import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { isBlocked } from '../lib/brute-force.js';

export const ipBlockPlugin = fp(async (app: FastifyInstance) => {
  app.addHook('preHandler', async (request, reply) => {
    // Only check auth routes for brute force
    if (!request.url.includes('/auth/')) return;
    if (await isBlocked(request.ip)) {
      reply.status(429).send({
        error: { code: 'BLOCKED', message: 'Too many failed attempts. Try again in 30 minutes.' },
      });
    }
  });
});
