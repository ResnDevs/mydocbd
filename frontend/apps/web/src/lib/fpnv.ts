import { Capacitor, registerPlugin } from '@capacitor/core';
import { isAndroidApp } from './android-app';

export type PnvStatus = {
  enabled: boolean;
  projectId: string | null;
  testSessionAvailable: boolean;
  useTestSession?: boolean;
  demoOtpActive?: boolean;
  smsConfigured?: boolean;
  otpFallback?: string;
  primary?: string;
};

/** Normalize carrier-verified or local BD numbers to 01XXXXXXXXX. */
export function normalizeBdPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length >= 13) return `0${digits.slice(3, 13)}`;
  if (digits.startsWith('88') && digits.length >= 12) return `0${digits.slice(2, 12)}`;
  if (digits.startsWith('01') && digits.length === 11) return digits;
  return digits;
}

type PnvBridge = {
  isSupported(): Promise<{ supported: boolean }>;
  enableTestSession(token: string): Promise<{ ok: true }>;
  verifyPhoneNumber(): Promise<{ token: string; phoneNumber: string }>;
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

function getWebViewPnvBridge(): PnvBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as Window & { __CC_FIREBASE_PNV__?: PnvBridge }).__CC_FIREBASE_PNV__ ?? null;
}

async function getCapacitorPnvBridge(): Promise<PnvBridge | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return null;

  type FirebasePnvPlugin = {
    enableTestSession(options: { testSessionToken: string }): Promise<{ ok: true }>;
    verifyPhoneNumber(): Promise<{ token: string; phoneNumber: string }>;
    isSupported(): Promise<{ supported: boolean }>;
  };

  const FirebasePnv = registerPlugin<FirebasePnvPlugin>('FirebasePnv');
  return {
    isSupported: () => FirebasePnv.isSupported(),
    enableTestSession: (token) => FirebasePnv.enableTestSession({ testSessionToken: token }),
    verifyPhoneNumber: () => FirebasePnv.verifyPhoneNumber(),
  };
}

async function getPnvBridge(): Promise<PnvBridge | null> {
  const webViewBridge = getWebViewPnvBridge();
  if (webViewBridge) return webViewBridge;
  return getCapacitorPnvBridge();
}

const PNV_VERIFY_TIMEOUT_MS = 12_000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)), ms);
    }),
  ]);
}

/** Native Android: carrier verify → JWT. Skips test session unless API enables it (dev/CI). */
export async function nativePnvVerify(status?: PnvStatus | null): Promise<{ token: string; phoneNumber: string } | null> {
  if (!isAndroidApp()) return null;

  const bridge = await getPnvBridge();
  if (!bridge) {
    console.warn('[FPNV] No native bridge');
    return null;
  }

  const pnvStatus = status ?? (await fetchPnvStatus().catch(() => null));

  // Dev/CI only — test session returns fake numbers (+880000…), not the real SIM.
  if (pnvStatus?.useTestSession && pnvStatus.testSessionAvailable) {
    const testToken = await fetchPnvTestSessionToken();
    if (testToken) {
      try {
        await bridge.enableTestSession(testToken);
      } catch {
        /* already enabled is ok */
      }
    }
  }

  try {
    const result = await withTimeout(bridge.verifyPhoneNumber(), PNV_VERIFY_TIMEOUT_MS, 'Carrier verify');
    if (result?.token) return result;
  } catch (e) {
    console.warn('[FPNV] verifyPhoneNumber failed', e);
  }

  return null;
}
