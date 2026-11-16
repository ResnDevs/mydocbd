import { clearSession, getSession, setSession, type ApiSession, type SessionUser } from './session';
import { isAndroidApp, loginUrl } from './android-app';
import { getPickedBranch } from './branch';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

export function getApiToken(): string | null {
  return getSession()?.accessToken ?? localStorage.getItem('cc_token');
}

export function setApiToken(token: string) {
  const existing = getSession();
  if (existing) {
    setSession({ ...existing, accessToken: token });
  } else {
    localStorage.setItem('cc_token', token);
  }
}

export function clearApiToken() {
  clearSession();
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

export async function apiFetch<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getApiToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const branch = getPickedBranch();
  if (branch && !headers.has('x-branch-id')) headers.set('x-branch-id', branch);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    const hint = import.meta.env.DEV
      ? ' API is not running — stop Vite and run `npm run dev` from the project root (starts API on :3000 and web on :5173).'
      : '';
    throw new ApiError(`Cannot reach the server.${hint}`, 0, 'NETWORK_ERROR');
  }

  if (res.status === 401 && token) {
    clearSession();
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.assign(isAndroidApp() ? loginUrl({ session: 'expired', next }) : `/login?session=expired&next=${next}`);
    throw new ApiError('Session expired', 401);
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

type AuthResponse = { accessToken: string; user: SessionUser; home?: string };

function persistAuth(data: AuthResponse): AuthResponse {
  setSession({ accessToken: data.accessToken, user: data.user });
  return data;
}

function normalizeContact(contact: string) {
  const trimmed = contact.trim();
  return trimmed.includes('@') ? trimmed.toLowerCase() : trimmed.replace(/\s/g, '');
}

export type LoginResult =
  | AuthResponse
  | { requires2fa: true; challengeToken: string; user: SessionUser };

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

export async function apiSendOtp(contact: string) {
  return apiFetch<{ ok: boolean; channel?: string; debugOtp?: string }>('/auth/otp/send', {
    method: 'POST',
    body: JSON.stringify({ contact: normalizeContact(contact) }),
  });
}

export async function apiVerifyOtp(
  contact: string,
  code: string,
  userId?: string,
  role?: string,
  orgSlug?: string,
) {
  return persistAuth(
    await apiFetch<AuthResponse>('/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({
        contact: normalizeContact(contact),
        code,
        userId,
        ...(role ? { role } : {}),
        ...(orgSlug ? { orgSlug } : {}),
      }),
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

export async function apiRegisterSendOtp(contact: string) {
  return apiFetch<{ ok: boolean; channel?: string; debugOtp?: string; expiresIn?: number }>(
    '/auth/register/send-otp',
    {
      method: 'POST',
      body: JSON.stringify({ contact: normalizeContact(contact) }),
    },
  );
}

export async function apiRegisterVerifyOtp(contact: string, code: string) {
  return apiFetch<{ signupToken: string; contact: string }>('/auth/register/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ contact: normalizeContact(contact), code }),
  });
}

export async function apiRegisterVerifyPnv(token: string) {
  return apiFetch<{ signupToken: string; contact: string }>('/auth/register/pnv-verify', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export async function apiRegisterDoctor(body: Record<string, unknown>) {
  return persistAuth(
    await apiFetch<AuthResponse>('/auth/register/doctor', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function apiRegisterPatient(body: Record<string, unknown>) {
  return persistAuth(
    await apiFetch<AuthResponse>('/auth/register/patient', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function apiRegisterAssistant(body: Record<string, unknown>) {
  return persistAuth(
    await apiFetch<AuthResponse>('/auth/register/assistant', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function apiGetInvite(token: string) {
  return apiFetch<{
    name: string;
    phone: string;
    email?: string | null;
    doctorName: string;
    organizationName: string;
    expiresAt: string;
  }>(`/auth/invite/${token}`);
}

export async function apiLogout() {
  try {
    await apiFetch('/auth/logout', { method: 'POST' });
  } finally {
    clearSession();
  }
}

export async function apiMe() {
  return apiFetch<{ user: SessionUser }>('/auth/me');
}

export function roleHome(role: string) {
  switch (role) {
    case 'doctor':
      return '/app/dashboard';
    case 'assistant':
      return '/desk';
    case 'patient':
      return '/patient/desktop';
    case 'admin':
      return '/admin';
    case 'backend':
    case 'backend_admin':
      return '/backend';
    case 'org_owner':
      return '/org';
    default:
      return '/';
  }
}

export type { ApiSession, SessionUser };
