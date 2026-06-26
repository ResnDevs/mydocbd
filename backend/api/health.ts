import type { IncomingMessage, ServerResponse } from 'http';
import handler, { config as baseConfig, forwardToApp } from './index.js';

export const config = baseConfig;

/** GET /api/health — serverless entry (web proxies /health here). */
export default async function vercelHealth(req: IncomingMessage, res: ServerResponse) {
  await forwardToApp(req, res, '/health');
}
