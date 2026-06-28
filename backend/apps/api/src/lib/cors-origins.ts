/** Capacitor / Ionic WebView origins — must be allowed for native mobile apps. */
export const MOBILE_APP_ORIGINS = [
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'ionic://localhost',
];

export function buildCorsOriginConfig(corsOriginEnv?: string) {
  if (!corsOriginEnv?.trim()) return true as const;

  const allowed = new Set(
    corsOriginEnv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  for (const origin of MOBILE_APP_ORIGINS) allowed.add(origin);

  return (origin: string | undefined, cb: (err: Error | null, allow: boolean | string) => void) => {
    if (!origin) {
      cb(null, true);
      return;
    }
    if (allowed.has(origin)) {
      cb(null, origin);
      return;
    }
    cb(null, false);
  };
}
