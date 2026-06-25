import { apiFetch } from './api';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

type PushFetch = typeof apiFetch;

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type CapacitorPush = {
  checkPermissions: () => Promise<{ receive: string }>;
  requestPermissions: () => Promise<{ receive: string }>;
  register: () => Promise<void>;
  addListener: (event: string, cb: (t: { value: string }) => void) => Promise<{ remove: () => void }>;
};

declare global {
  interface Window {
    Capacitor?: { Plugins?: { PushNotifications?: CapacitorPush } };
    __CC_onNativePushToken?: (token: string, platform: 'android' | 'ios') => void;
  }
}

async function postPushToken(
  fetchFn: PushFetch,
  token: string,
  platform: 'web-push' | 'android' | 'ios' | 'web',
  subscription?: { endpoint: string; keys: { p256dh: string; auth: string } },
) {
  await fetchFn('/me/push-token', {
    method: 'POST',
    body: JSON.stringify({ token, platform, subscription }),
  });
}

/** Capacitor PushNotifications — Android/iOS native FCM token. */
export async function registerCapacitorNativePush(fetchFn: PushFetch = apiFetch): Promise<boolean> {
  const push = window.Capacitor?.Plugins?.PushNotifications;
  if (!push) return false;

  const perm = await push.requestPermissions();
  if (perm.receive !== 'granted') return false;

  return new Promise((resolve) => {
    let settled = false;
    void push.addListener('registration', async (ev) => {
      if (settled) return;
      settled = true;
      const platform = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : 'android';
      try {
        await postPushToken(fetchFn, ev.value, platform);
        resolve(true);
      } catch {
        resolve(false);
      }
    });
    void push.addListener('registrationError', () => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    });
    void push.register();
    setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    }, 8000);
  });
}

/** Hook for React Native / custom WebView shells. */
export function installNativePushBridge(fetchFn: PushFetch = apiFetch) {
  window.__CC_onNativePushToken = (token, platform) => {
    void postPushToken(fetchFn, token, platform).catch(() => undefined);
  };
}

export async function registerPortalWebPush(fetchFn: PushFetch = apiFetch) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;

  let config: { vapidPublicKey?: string | null };
  try {
    const res = await fetch(`${API_BASE}/push/config`);
    config = await res.json();
  } catch {
    return false;
  }
  if (!config.vapidPublicKey) return false;
  if (Notification.permission === 'denied') return false;
  if (Notification.permission === 'default') {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return false;
  }

  const reg = await navigator.serviceWorker.register('/sw.js');
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey),
    }));

  const json = sub.toJSON();
  await postPushToken(fetchFn, sub.endpoint, 'web-push', {
    endpoint: json.endpoint!,
    keys: { p256dh: json.keys!.p256dh!, auth: json.keys!.auth! },
  });
  return true;
}

/** Web Push first, then Capacitor native FCM token. */
export async function registerAllPortalPush(fetchFn: PushFetch = apiFetch) {
  installNativePushBridge(fetchFn);
  const web = await registerPortalWebPush(fetchFn).catch(() => false);
  if (web) return true;
  return registerCapacitorNativePush(fetchFn).catch(() => false);
}
