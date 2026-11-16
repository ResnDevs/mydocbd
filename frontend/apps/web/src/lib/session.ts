export interface SessionUser {
  id: string;
  name: string;
  role: string;
  phone: string;
  email?: string;
  orgId?: string;
  orgSlug?: string;
  organizationName?: string;
}

export interface ApiSession {
  accessToken: string;
  user: SessionUser;
}

const SESSION_KEY = 'cc_session';

export function getSession(): ApiSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ApiSession;
  } catch {
    return null;
  }
}

export function setSession(session: ApiSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  localStorage.setItem('cc_token', session.accessToken);
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('cc_token');
  // The branch picked belongs to the person signing out, not to the desk.
  localStorage.removeItem('cc_branch');
  try {
    const bridge = (window as Window & { CcAndroid?: { clearSession?: () => void } }).CcAndroid;
    bridge?.clearSession?.();
  } catch {
    /* ignore */
  }
}

export function sessionRole(): string | null {
  return getSession()?.user.role ?? null;
}
