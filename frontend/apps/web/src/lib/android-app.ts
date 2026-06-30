/** True when running inside the Connected Care Android WebView shell. */
export function isAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  if ((window as Window & { __CC_ANDROID__?: boolean }).__CC_ANDROID__) return true;
  return new URLSearchParams(window.location.search).get('app') === 'android';
}

export function loginUrl(extra?: Record<string, string>): string {
  const params = new URLSearchParams({ app: 'android' });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v) params.set(k, v);
    }
  }
  return `/login?${params.toString()}`;
}

export function withAndroidAppQuery(path: string): string {
  if (!isAndroidApp()) return path;
  const u = new URL(path, window.location.origin);
  u.searchParams.set('app', 'android');
  return u.pathname + u.search;
}
