/** Direct production API (required for Android/iOS — no Vercel web proxy). */
export const PRODUCTION_API_BASE = 'https://drchamber-api.vercel.app/api/v1';

function resolveApiBase(): string {
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv?.trim()) return fromEnv.replace(/\/$/, '');
  if (import.meta.env.PROD) return PRODUCTION_API_BASE;
  return '/api/v1';
}

export const API_BASE = resolveApiBase();
