import type { IncomingMessage, ServerResponse } from 'http';
// The Fastify app registers all routes on import and (because VERCEL is set) does NOT
// bind a port or start in-process cron. We just forward each serverless request into it.
import { app } from '../apps/api/dist/index.js';

export const config = { maxDuration: 30 };

/** Rewrite req.url before Fastify sees it (Vercel file routes use /api/health, app uses /health). */
export function forwardToApp(req: IncomingMessage, res: ServerResponse, urlOverride?: string) {
  if (urlOverride) {
    const prev = req.url;
    req.url = urlOverride;
    return app.ready().then(() => {
      app.server.emit('request', req, res);
      req.url = prev;
    });
  }
  return app.ready().then(() => {
    app.server.emit('request', req, res);
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await forwardToApp(req, res);
}
