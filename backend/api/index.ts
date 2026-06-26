import type { IncomingMessage, ServerResponse } from 'http';
// The Fastify app registers all routes on import and (because VERCEL is set) does NOT
// bind a port or start in-process cron. We just forward each serverless request into it.
import { app } from '../apps/api/dist/index.js';

export const config = { maxDuration: 30 };

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await app.ready();
  app.server.emit('request', req, res);
}
