import type { IncomingMessage, ServerResponse } from 'http';
import handler, { config as baseConfig } from '../index.js';

export const config = baseConfig;

/** Handles /api/v1/* on Vercel serverless. */
export default async function vercelV1(req: IncomingMessage, res: ServerResponse) {
  return handler(req, res);
}
