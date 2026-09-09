import { loadEnv } from '@connected-care/backend-shared';

/**
 * Language-model provider seam.
 *
 * Before this existed, `anthropicReply()` lived privately inside routes/ai.ts
 * with the Anthropic URL, headers and response shape hard-coded, so every model
 * decision was blocked behind an edit to a route file.
 *
 * That matters here more than it usually would. Bangladesh's Personal Data
 * Protection Act 2026 (Law 63, April 2026) restricts moving personal data out
 * of the country, and the clinical prompts carry the patient's name, age, sex,
 * blood group, conditions, allergies and recent prescriptions. Running
 * inference inside Bangladesh is therefore a compliance question, not a
 * preference — and with this seam it is a deployment change (set LLM_BASE_URL)
 * rather than a code change.
 *
 * Two implementations:
 *   anthropic          the hosted path, unchanged in behaviour
 *   openai-compatible  anything speaking /v1/chat/completions — vLLM, Ollama,
 *                      llama.cpp, TGI, LM Studio. That is the shape every
 *                      self-hosted server converged on, so targeting it covers
 *                      the open-weight ecosystem without per-runtime code.
 *
 * `completeVision` is here from the start because it is the whole point of the
 * exercise: reading prescriptions, lab reports and radiology needs a vision
 * model, and those are exactly the payloads that must not leave the country.
 */

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ImagePart {
  /** Raw base64, no data: prefix. */
  base64: string;
  /** e.g. image/jpeg, image/png, application/pdf */
  mediaType: string;
}

export interface CompleteOptions {
  system: string;
  message: string;
  history?: ChatMessage[];
  maxTokens?: number;
  /** Overrides the configured model for this call. */
  model?: string;
}

export interface VisionOptions extends CompleteOptions {
  images: ImagePart[];
}

export interface LlmProvider {
  readonly id: 'anthropic' | 'openai-compatible';
  /** Where inference runs, for the operator-facing integrations screen. */
  readonly endpoint: string;
  complete(opts: CompleteOptions): Promise<string | null>;
  completeVision(opts: VisionOptions): Promise<string | null>;
}

const DEFAULT_MAX_TOKENS = 600;

/* ────────────────────────────── Anthropic ────────────────────────────────── */

function anthropicProvider(apiKey: string, defaultModel: string): LlmProvider {
  const call = async (body: Record<string, unknown>): Promise<string | null> => {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: Array<{ text?: string }> };
    return data.content?.[0]?.text ?? null;
  };

  return {
    id: 'anthropic',
    endpoint: 'api.anthropic.com',
    async complete({ system, message, history = [], maxTokens, model }) {
      return call({
        model: model ?? defaultModel,
        max_tokens: maxTokens ?? DEFAULT_MAX_TOKENS,
        system,
        messages: [...history.slice(-8), { role: 'user', content: message }],
      });
    },
    async completeVision({ system, message, images, maxTokens, model }) {
      return call({
        model: model ?? defaultModel,
        max_tokens: maxTokens ?? DEFAULT_MAX_TOKENS,
        system,
        messages: [
          {
            role: 'user',
            content: [
              ...images.map((img) => ({
                type: 'image',
                source: { type: 'base64', media_type: img.mediaType, data: img.base64 },
              })),
              { type: 'text', text: message },
            ],
          },
        ],
      });
    },
  };
}

/* ─────────────────────── OpenAI-compatible (self-hosted) ─────────────────── */

function openAiCompatibleProvider(baseUrl: string, apiKey: string | undefined, defaultModel: string): LlmProvider {
  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;

  const call = async (body: Record<string, unknown>): Promise<string | null> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    // Local runtimes usually need no key; hosted gateways do.
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content ?? null;
  };

  return {
    id: 'openai-compatible',
    endpoint: baseUrl,
    async complete({ system, message, history = [], maxTokens, model }) {
      return call({
        model: model ?? defaultModel,
        max_tokens: maxTokens ?? DEFAULT_MAX_TOKENS,
        messages: [
          { role: 'system', content: system },
          ...history.slice(-8),
          { role: 'user', content: message },
        ],
      });
    },
    async completeVision({ system, message, images, maxTokens, model }) {
      return call({
        model: model ?? defaultModel,
        max_tokens: maxTokens ?? DEFAULT_MAX_TOKENS,
        messages: [
          { role: 'system', content: system },
          {
            role: 'user',
            content: [
              ...images.map((img) => ({
                type: 'image_url',
                image_url: { url: `data:${img.mediaType};base64,${img.base64}` },
              })),
              { type: 'text', text: message },
            ],
          },
        ],
      });
    },
  };
}

/* ────────────────────────────── Selection ────────────────────────────────── */

/**
 * Resolve the configured provider, or null when AI is switched off.
 *
 * Inference order when LLM_PROVIDER is unset: a self-hosted base URL wins over a
 * hosted key, so setting LLM_BASE_URL is enough to move inference in-country
 * without also having to remember to unset the Anthropic key.
 */
export function getLlmProvider(modelOverride?: string): LlmProvider | null {
  const env = loadEnv();
  const explicit = env.LLM_PROVIDER;

  const wantsSelfHosted = explicit === 'openai-compatible' || (!explicit && Boolean(env.LLM_BASE_URL));
  if (wantsSelfHosted) {
    if (!env.LLM_BASE_URL) return null;
    return openAiCompatibleProvider(
      env.LLM_BASE_URL,
      env.LLM_API_KEY,
      modelOverride ?? env.LLM_MODEL ?? 'local-model',
    );
  }

  if (env.ANTHROPIC_API_KEY) {
    return anthropicProvider(env.ANTHROPIC_API_KEY, modelOverride ?? env.ANTHROPIC_MODEL ?? 'claude-3-5-haiku-20241022');
  }

  return null;
}

/** Vision model, which is often a different checkpoint from the text one. */
export function getVisionProvider(): LlmProvider | null {
  const env = loadEnv();
  return getLlmProvider(env.LLM_VISION_MODEL ?? env.LLM_MODEL ?? undefined);
}

/** Whether AI features should be offered at all, for the integrations screen. */
export function isLlmConfigured(): boolean {
  return getLlmProvider() !== null;
}

/** Where inference runs — surfaced to operators so data residency is visible. */
export function describeLlm(): { provider: string; endpoint: string; selfHosted: boolean } | null {
  const p = getLlmProvider();
  if (!p) return null;
  return { provider: p.id, endpoint: p.endpoint, selfHosted: p.id === 'openai-compatible' };
}

/* ────────────────────────────── Speech to text ───────────────────────────── */

export interface TranscriptionResult {
  text: string;
  provider: string;
}

/**
 * Transcribe through a Whisper-compatible endpoint. faster-whisper, whisper.cpp
 * and vLLM all expose /v1/audio/transcriptions, so this is one shape covering
 * the self-hosted options. Whisper large-v3 handles Bangla, which is what a
 * Bangladeshi chamber actually needs.
 */
export async function transcribeAudio(
  audio: Buffer,
  filename: string,
  language?: string,
): Promise<TranscriptionResult | null> {
  const env = loadEnv();
  if (!env.SPEECH_TO_TEXT_URL) return null;

  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)]), filename);
  form.append('model', env.SPEECH_TO_TEXT_MODEL ?? 'whisper-1');
  if (language) form.append('language', language);

  const headers: Record<string, string> = {};
  if (env.SPEECH_TO_TEXT_KEY) headers.Authorization = `Bearer ${env.SPEECH_TO_TEXT_KEY}`;

  const res = await fetch(env.SPEECH_TO_TEXT_URL, { method: 'POST', headers, body: form });
  if (!res.ok) return null;
  const data = (await res.json()) as { text?: string };
  if (!data.text) return null;
  return { text: data.text, provider: env.SPEECH_TO_TEXT_MODEL ?? 'whisper' };
}
