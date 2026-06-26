import type { IncomingMessage, ServerResponse } from 'http';
import handler, { config as baseConfig } from './index.js';

export const config = baseConfig;

/** Catch-all for /api/v1/* — avoids rewrite loops on Vercel. */
export default handler;
