import { clearSession, getSession, setSession, type ApiSession, type SessionUser } from './session';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

function token() {
  return getSession()?.accessToken ?? localStorage.getItem('cc_token');
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly accounts?: Array<{ userId: string; role: string; label: string; name: string; organizationName: string }>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function normalizeContact(contact: string) {
  const trimmed = contact.trim();
  return trimmed.includes('@') ? trimmed.toLowerCase() : trimmed.replace(/\s/g, '');
}

type AuthResponse = { accessToken: string; user: SessionUser };

export type LoginResult =
  | AuthResponse
  | { requires2fa: true; challengeToken: string; user: SessionUser };

function persistAuth(data: AuthResponse): AuthResponse {
  setSession({ accessToken: data.accessToken, user: data.user });
  return data;
}

async function apiFetch<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const t = token();
  if (t) headers.set('Authorization', `Bearer ${t}`);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new ApiError('Cannot reach the server.', 0, 'NETWORK_ERROR');
  }

  if (!res.ok) {
    let message = res.statusText;
    let code: string | undefined;
    let accounts: ApiError['accounts'];
    try {
      const err = await res.json();
      message = err.error?.message ?? err.message ?? message;
      code = err.error?.code;
      accounts = err.accounts;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status, code, accounts);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export async function apiLogin(
  contact: string,
  password: string,
  userId?: string,
  role?: string,
  orgSlug?: string,
): Promise<LoginResult> {
  const res = await apiFetch<LoginResult>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      contact: normalizeContact(contact),
      password,
      userId,
      ...(role ? { role } : {}),
      ...(orgSlug ? { orgSlug } : {}),
    }),
  });
  if ('requires2fa' in res && res.requires2fa) return res;
  return persistAuth(res as AuthResponse);
}

export async function apiComplete2fa(challengeToken: string, code: string) {
  return persistAuth(
    await apiFetch<AuthResponse>('/auth/2fa/complete', {
      method: 'POST',
      body: JSON.stringify({ challengeToken, code }),
    }),
  );
}

export async function apiPnvLogin(token: string, role?: string, orgSlug?: string, userId?: string): Promise<LoginResult> {
  const res = await apiFetch<LoginResult>('/auth/pnv/login', {
    method: 'POST',
    body: JSON.stringify({
      token,
      ...(role ? { role } : {}),
      ...(orgSlug ? { orgSlug } : {}),
      ...(userId ? { userId } : {}),
    }),
  });
  if ('requires2fa' in res && res.requires2fa) return res;
  return persistAuth(res as AuthResponse);
}

export function clearPatientSession() {
  clearSession();
}

export type { ApiSession, SessionUser };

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
