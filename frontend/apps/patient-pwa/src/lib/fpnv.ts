import { Capacitor, registerPlugin } from '@capacitor/core';

export type PnvStatus = {
  enabled: boolean;
  projectId: string | null;
  testSessionAvailable: boolean;
  demoOtpActive?: boolean;
  primary?: string;
};

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

export async function fetchPnvStatus(): Promise<PnvStatus> {
  const res = await fetch(`${API_BASE}/auth/pnv/status`);
  if (!res.ok) return { enabled: false, projectId: null, testSessionAvailable: false };
  return res.json() as Promise<PnvStatus>;
}

export async function fetchPnvTestSessionToken(): Promise<string | null> {
  const res = await fetch(`${API_BASE}/auth/pnv/test-session`);
  if (!res.ok) return null;
  const data = (await res.json()) as { testSessionToken?: string };
  return data.testSessionToken ?? null;
}

/** Native Android: carrier verify → JWT → session. Returns null on web / unsupported. */
export async function nativePnvVerify(): Promise<{ token: string; phoneNumber: string } | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return null;

  type FirebasePnvPlugin = {
    enableTestSession(options: { testSessionToken: string }): Promise<{ ok: true }>;
    verifyPhoneNumber(): Promise<{ token: string; phoneNumber: string }>;
    isSupported(): Promise<{ supported: boolean }>;
  };

  const FirebasePnv = registerPlugin<FirebasePnvPlugin>('FirebasePnv');
  const support = await FirebasePnv.isSupported().catch(() => ({ supported: false }));
  if (!support.supported) return null;

  const testToken = await fetchPnvTestSessionToken();
  if (testToken) {
    await FirebasePnv.enableTestSession({ testSessionToken: testToken });
  }

  return FirebasePnv.verifyPhoneNumber();
}
