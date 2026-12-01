import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().default('postgresql://connectedcare:connectedcare@localhost:5433/connectedcare'),
  /** Empty / localhost = disabled (Vercel has no local Redis). */
  REDIS_URL: z
    .string()
    .default('')
    .transform((v) => {
      const s = (v ?? '').trim();
      if (!s) return '';
      if (/localhost|127\.0\.0\.1/i.test(s)) return '';
      return s;
    }),
  JWT_SECRET: z.string().default('dev-jwt-secret-change-in-production'),
  DEMO_OTP: z.string().default(''),
  PUBLIC_WEB_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGIN: z.string().optional(),
  SSLCOMMERZ_STORE_ID: z.string().optional(),
  SSLCOMMERZ_STORE_PASSWORD: z.string().optional(),
  SSLCOMMERZ_SANDBOX: z.string().default('true'),
  /**
   * Demo checkout marks a payment paid with no money moving. Unset, it is on
   * outside production and off in it; "true" turns it on in production for a
   * sales demo, and should be removed before a real clinic is billed.
   */
  ALLOW_DEMO_PAYMENTS: z.enum(['true', 'false']).optional(),
  PLATFORM_ORG_SLUG: z.string().default('connected-care-platform'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  UPLOAD_DIR: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().optional(),

  /* ── Language model provider ───────────────────────────────────────────────
   * Bangladesh's Personal Data Protection Act 2026 restricts moving personal
   * data out of the country, and the clinical prompts carry patient name, age,
   * conditions and allergies. These let an operator run inference on their own
   * hardware instead of a hosted API.
   *
   * LLM_PROVIDER: 'anthropic' | 'openai-compatible'. Left unset it is inferred —
   * LLM_BASE_URL wins, otherwise ANTHROPIC_API_KEY, otherwise AI is disabled.
   * LLM_BASE_URL points at anything speaking the OpenAI chat-completions shape:
   * vLLM, Ollama, llama.cpp, TGI, LM Studio. */
  LLM_PROVIDER: z.enum(['anthropic', 'openai-compatible']).optional(),
  LLM_BASE_URL: z.string().optional(),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().optional(),
  /** Vision-capable model for OCR and document reading. Falls back to LLM_MODEL. */
  LLM_VISION_MODEL: z.string().optional(),
  /**
   * Who reads an uploaded lab report. `auto` (the default) uses the vision
   * model when one is configured and the on-server OCR (Tesseract) otherwise;
   * `ocr` always uses the OCR, so no report image leaves the server.
   */
  REPORT_READER: z.enum(['auto', 'ocr', 'vision']).default('auto'),

  /* ── Speech to text ────────────────────────────────────────────────────────
   * Any Whisper-compatible /v1/audio/transcriptions endpoint. Unset means
   * server-side dictation is off and only in-browser dictation is available. */
  SPEECH_TO_TEXT_URL: z.string().optional(),
  SPEECH_TO_TEXT_KEY: z.string().optional(),
  SPEECH_TO_TEXT_MODEL: z.string().optional(),
  /** Comma-separated IPs allowed for Backend Console / integrations routes. Empty = allow all. */
  BACKEND_IP_ALLOWLIST: z.string().optional(),
  DAILY_API_KEY: z.string().optional(),
  JITSI_DOMAIN: z.string().optional(),
  /** Jitsi JWT app id + secret for self-hosted Prosody (optional). */
  JITSI_APP_ID: z.string().optional(),
  JITSI_APP_SECRET: z.string().optional(),
  /** Nagad Payment Gateway RSA public key (PEM). Set per environment — never use placeholder keys in production. */
  NAGAD_PG_PUBLIC_KEY_SANDBOX: z.string().optional(),
  NAGAD_PG_PUBLIC_KEY_PRODUCTION: z.string().optional(),
  /** DBBL Rocket merchant API base URLs — override when DBBL provides production endpoints. */
  ROCKET_API_BASE_SANDBOX: z.string().optional(),
  ROCKET_API_BASE_PRODUCTION: z.string().optional(),
  /** 24/7 blood support hotline shown on public /blood pages (replace in production). */
  BLOOD_EMERGENCY_HOTLINE: z.string().default('01711 000 000'),
  /** One-time demo reseed: POST /setup/seed with header x-setup-seed-key. Unset in production after use. */
  SETUP_SEED_KEY: z.string().optional(),
  /** Firebase project number (Settings → General in Firebase console). Required for PNV JWT verify. */
  FIREBASE_PROJECT_NUMBER: z.string().optional(),
  /** Firebase project ID (optional; improves PNV audience validation). */
  FIREBASE_PROJECT_ID: z.string().optional(),
  /** Firebase PNV test session token (7-day, from Console → Phone verification → Testing). For native SDK test mode. */
  FIREBASE_PNV_TEST_TOKEN: z.string().optional(),
  /** When true, mobile clients may call enableTestSession (dev/CI only — returns fake test numbers). */
  FPNV_USE_TEST_SESSION: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Parse env and hydrate `process.env` so Prisma and other libs see DATABASE_URL etc. */
const INSECURE_JWT_MARKERS = ['dev-jwt-secret', 'change-in-production', 'change-me'];

export function loadEnv(): Env {
  const env = envSchema.parse(process.env);
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined && value !== undefined) {
      process.env[key] = String(value);
    }
  }
  if (env.NODE_ENV === 'production') {
    const jwt = env.JWT_SECRET;
    const jwtWeak =
      jwt.length < 32 || INSECURE_JWT_MARKERS.some((m) => jwt.toLowerCase().includes(m));
    if (jwtWeak) {
      throw new Error('Production requires JWT_SECRET of at least 32 random characters (not a dev placeholder).');
    }
    if (env.DEMO_OTP.trim()) {
      console.warn('[WARNING] DEMO_OTP is set in production — OTP bypass active. Remove before handling real patient data.');
    }
  }
  return env;
}
