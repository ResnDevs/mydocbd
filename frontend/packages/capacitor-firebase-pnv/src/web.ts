import { WebPlugin } from '@capacitor/core';
import type { FirebasePnvPlugin, FirebasePnvVerifyResult } from './definitions.js';

export class FirebasePnvWeb extends WebPlugin implements FirebasePnvPlugin {
  async enableTestSession(): Promise<{ ok: true }> {
    throw this.unavailable('Firebase PNV requires the native Android app');
  }

  async verifyPhoneNumber(): Promise<FirebasePnvVerifyResult> {
    throw this.unavailable('Firebase PNV requires the native Android app');
  }

  async isSupported(): Promise<{ supported: boolean }> {
    return { supported: false };
  }
}
