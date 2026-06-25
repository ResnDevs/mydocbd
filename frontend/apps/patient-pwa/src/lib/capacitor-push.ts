import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { patientFetch } from './api';

async function postPushToken(token: string, platform: 'android' | 'ios') {
  await patientFetch('/me/push-token', {
    method: 'POST',
    body: JSON.stringify({ token, platform }),
  });
}

/** Register FCM token via Capacitor Push Notifications (Android / iOS shell). */
export async function registerCapacitorNativePush(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;

  const perm = await PushNotifications.requestPermissions();
  if (perm.receive !== 'granted') return false;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    void PushNotifications.addListener('registration', (ev) => {
      const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
      void postPushToken(ev.value, platform)
        .then(() => finish(true))
        .catch(() => finish(false));
    });

    void PushNotifications.addListener('registrationError', () => finish(false));

    void PushNotifications.register();
    setTimeout(() => finish(false), 12_000);
  });
}

export function installNativePushBridge() {
  window.__CC_onNativePushToken = (token, platform) => {
    void postPushToken(token, platform).catch(() => undefined);
  };
}

declare global {
  interface Window {
    __CC_onNativePushToken?: (token: string, platform: 'android' | 'ios') => void;
  }
}
