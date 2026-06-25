import { patientFetch, isPatientSession } from './api';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function postPushToken(
  token: string,
  platform: 'web-push' | 'android' | 'ios' | 'web',
  subscription?: { endpoint: string; keys: { p256dh: string; auth: string } },
) {
  if (!isPatientSession()) return;
  await patientFetch('/me/push-token', {
    method: 'POST',
    body: JSON.stringify({ token, platform, subscription }),
  });
}

async function isNativePlatform() {
  try {
    const { Capacitor } = await import('@capacitor/core');
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** Register service worker + Web Push subscription when VAPID is configured. */
export async function registerPatientWebPush() {
  if (await isNativePlatform()) return false;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;

  let config: { enabled?: boolean; vapidPublicKey?: string | null };
  try {
    const res = await fetch(`${API_BASE}/push/config`);
    config = await res.json();
  } catch {
    return false;
  }
  if (!config.vapidPublicKey) return false;

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;

  const reg = await navigator.serviceWorker.register('/sw.js');
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey),
    }));

  const json = sub.toJSON();
  await postPushToken(sub.endpoint, 'web-push', {
    endpoint: json.endpoint!,
    keys: { p256dh: json.keys!.p256dh!, auth: json.keys!.auth! },
  });
  return true;
}

/** Fallback token for in-app notifications when push unavailable. */
export async function registerPatientPushFallback() {
  if (!isPatientSession()) return;
  const key = 'cc_push_token';
  let token = localStorage.getItem(key);
  if (!token) {
    token = `web-${crypto.randomUUID()}`;
    localStorage.setItem(key, token);
  }
  await patientFetch('/me/push-token', {
    method: 'POST',
    body: JSON.stringify({ token, platform: 'web' }),
  }).catch(() => undefined);
}

/** Native FCM (Capacitor) → Web Push (browser) → fallback token. */
export async function registerAllPatientPush() {
  if (!isPatientSession()) return false;

  try {
    const { installNativePushBridge, registerCapacitorNativePush } = await import('./capacitor-push');
    installNativePushBridge();

    if (await isNativePlatform()) {
      const native = await registerCapacitorNativePush().catch(() => false);
      if (native) return true;
      await registerPatientPushFallback();
      return false;
    }
  } catch {
    /* Capacitor not installed — web-only */
  }

  const web = await registerPatientWebPush().catch(() => false);
  if (web) return true;
  await registerPatientPushFallback();
  return false;
}

export { registerCapacitorNativePush } from './capacitor-push';
