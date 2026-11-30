import type { Language } from './types';
import { BCP47 } from './i18n';

// Minimal typings for the Web Speech API (not in standard TS lib).
interface SpeechRecognitionResultLike {
  0: { transcript: string };
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: { length: number; [i: number]: SpeechRecognitionResultLike };
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export interface ListenOptions {
  lang: Language;
  onInterim?: (text: string) => void;
  onError?: (error: string) => void;
}

/**
 * Start a single-shot speech recognition session. Resolves with the final
 * recognized transcript, or rejects with an error message string.
 */
export function listen({ lang, onInterim, onError }: ListenOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    const Ctor = getCtor();
    if (!Ctor) {
      reject('unsupported');
      return;
    }
    const rec = new Ctor();
    rec.lang = BCP47[lang];
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalTranscript = '';

    rec.onresult = (e: SpeechRecognitionEventLike) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalTranscript += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (interim && onInterim) onInterim(interim.trim());
    };

    rec.onerror = (e: { error: string }) => {
      const msg = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'mic' : e.error;
      if (onError) onError(msg);
      reject(msg);
    };

    rec.onend = () => {
      resolve(finalTranscript.trim());
    };

    try {
      rec.start();
    } catch {
      reject('start-failed');
    }
  });
}

/**
 * Speak the given text using browser speech synthesis. No-op if unsupported.
 */
export function speak(text: string, lang: Language): void {
  if (!isSpeechSynthesisSupported() || !text) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = BCP47[lang];
    u.rate = 0.95;
    synth.speak(u);
  } catch {
    // Ignore synthesis errors — voice is a progressive enhancement.
  }
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* noop */
    }
  }
}
