import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, type Analytics } from 'firebase/analytics';
import { isAndroidApp } from './android-app';

export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
};

let app: FirebaseApp | null = null;
let analytics: Analytics | null = null;

export function getFirebaseWebConfig(): FirebaseWebConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET;
  const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;
  const measurementId = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID;

  if (!apiKey || !authDomain || !projectId || !storageBucket || !messagingSenderId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    ...(measurementId ? { measurementId } : {}),
  };
}

export function isFirebaseWebConfigured(): boolean {
  return getFirebaseWebConfig() !== null;
}

/** Lazy init for Analytics / future FCM web client. Skips Android WebView shell. */
export function initFirebaseWeb(): FirebaseApp | null {
  if (app) return app;
  if (isAndroidApp()) return null;

  const config = getFirebaseWebConfig();
  if (!config) return null;

  app = initializeApp(config);

  if (config.measurementId && typeof window !== 'undefined') {
    try {
      analytics = getAnalytics(app);
    } catch {
      // Analytics may fail in dev, SSR-like contexts, or when blocked.
    }
  }

  return app;
}
