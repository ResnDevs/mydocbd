export interface FirebasePnvVerifyResult {
  token: string;
  phoneNumber: string;
}

export interface FirebasePnvPlugin {
  /** Enable Firebase PNV test session (token from GET /auth/pnv/test-session). */
  enableTestSession(options: { testSessionToken: string }): Promise<{ ok: true }>;
  /** Carrier verification — returns signed JWT for POST /auth/pnv/login. */
  verifyPhoneNumber(): Promise<FirebasePnvVerifyResult>;
  /** True when device + SIM support Firebase PNV. */
  isSupported(): Promise<{ supported: boolean }>;
}
