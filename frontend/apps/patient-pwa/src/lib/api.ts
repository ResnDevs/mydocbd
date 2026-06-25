const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

function token() {
  try {
    const raw = localStorage.getItem('cc_session');
    if (raw) return (JSON.parse(raw) as { accessToken: string }).accessToken;
  } catch {
    /* ignore */
  }
  return localStorage.getItem('cc_token');
}

/** True when cc_session exists and role is patient — live /me/* APIs require this. */
export function isPatientSession(): boolean {
  try {
    const raw = localStorage.getItem('cc_session');
    if (!raw) return false;
    return (JSON.parse(raw) as { user?: { role?: string } }).user?.role === 'patient';
  } catch {
    return false;
  }
}

export async function patientFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const t = token();
  if (t) headers.set('Authorization', `Bearer ${t}`);

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const err = await res.json();
      message = err.error?.message ?? err.message ?? message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

/** Open an auth-protected file (e.g. lab report) in a new tab. */
export async function openAuthenticatedFile(path: string): Promise<void> {
  const headers = new Headers();
  const t = token();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  const rel = path.startsWith('http') ? path : path.startsWith('/api') ? path : `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const url = rel.startsWith('http') ? rel : `${window.location.origin}${rel}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error('Could not open file');
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  window.open(blobUrl, '_blank');
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}
