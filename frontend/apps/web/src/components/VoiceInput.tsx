import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Square } from 'lucide-react';

/** Minimal shape of the Web Speech API — it is not in lib.dom for all targets. */
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const VOICE_SUPPORTED = typeof window !== 'undefined' && getSpeechCtor() !== null;

/** Bangladeshi chambers speak both, usually in the same sentence. */
const LANGS: Array<{ id: string; label: string }> = [
  { id: 'bn-BD', label: 'বাংলা' },
  { id: 'en-US', label: 'EN' },
];

export interface VoiceInputProps {
  /** Called with the accumulated transcript as it changes. */
  onTranscript: (text: string) => void;
  /** Appended to whatever is already in the field rather than replacing it. */
  append?: boolean;
  currentValue?: string;
  disabled?: boolean;
  label?: string;
}

/**
 * Push-to-talk dictation for the clinical fields.
 *
 * Why: composing a prescription by typing loses to a pen inside a consultation
 * that lasts one to four minutes. Speaking it does not.
 *
 * ── A privacy note that belongs in the code, not just the UI ────────────────
 * This uses the browser's Web Speech API. In Chrome that ships the audio to
 * Google's speech service for recognition — it is NOT on-device. The audio is a
 * doctor describing a patient's complaint, so it is clinical data leaving the
 * country and the platform.
 *
 * That is why the control is push-to-talk with a visible notice rather than
 * always-on: the doctor's press is the consent, and nothing is captured until
 * they ask for it. For deployments that cannot send clinical audio to a third
 * party at all, the backend exposes POST /ai/scribe/audio, which forwards to a
 * self-hosted Whisper-compatible endpoint configured by the operator; that path
 * keeps the audio inside their own infrastructure. This component is the
 * zero-infrastructure option, not the recommended production one.
 */
export function VoiceInput({ onTranscript, append = true, currentValue = '', disabled, label }: VoiceInputProps) {
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState(LANGS[0].id);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseRef = useRef('');

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  if (!VOICE_SUPPORTED) return null;

  const stop = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const start = () => {
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    setError(null);
    baseRef.current = append ? currentValue : '';

    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i += 1) {
        text += e.results[i][0]?.transcript ?? '';
      }
      const joined = [baseRef.current.trim(), text.trim()].filter(Boolean).join(' ');
      onTranscript(joined);
    };
    rec.onerror = (e) => {
      // `no-speech` and `aborted` are normal end-of-utterance outcomes, not faults.
      if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setError(
          e.error === 'not-allowed'
            ? 'Microphone blocked. Allow microphone access in the browser to dictate.'
            : 'Dictation stopped. Try again, or type instead.',
        );
      }
      setListening(false);
    };
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  return (
    <div className="voice-input">
      <div className="voice-row">
        <button
          type="button"
          className={`btn btn-sm ${listening ? 'btn-danger' : 'btn-soft'}`}
          onClick={listening ? stop : start}
          disabled={disabled}
          aria-pressed={listening}
        >
          {listening ? <Square size={14} aria-hidden /> : <Mic size={14} aria-hidden />}
          {listening ? 'Stop' : (label ?? 'Dictate')}
        </button>

        <div className="voice-langs" role="group" aria-label="Dictation language">
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`chip voice-lang${lang === l.id ? ' active' : ''}`}
              onClick={() => setLang(l.id)}
              disabled={listening || disabled}
              aria-pressed={lang === l.id}
            >
              {l.label}
            </button>
          ))}
        </div>

        {listening && (
          <span className="voice-live" role="status">
            <span className="voice-dot" aria-hidden /> Listening…
          </span>
        )}
      </div>

      {error ? (
        <p className="cc-err" role="alert">
          {error}
        </p>
      ) : (
        <p className="voice-note">
          <MicOff size={11} aria-hidden /> Dictation is processed by your browser’s speech service, not on this
          device. Type instead if the audio should not leave the clinic.
        </p>
      )}
    </div>
  );
}
