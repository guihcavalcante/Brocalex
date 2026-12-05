import type { LanguageCode } from '../types/neural';

export interface SpeechRecognitionResultEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
        confidence: number;
      };
      isFinal: boolean;
    };
    length: number;
  };
}

export interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function createSpeechRecognition(
  language: LanguageCode,
): BrowserSpeechRecognition | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;

  const instance = new Ctor();
  instance.lang = language === 'en' ? 'en-US' : 'es-ES';
  instance.interimResults = true;
  instance.maxAlternatives = 1;
  instance.continuous = false;
  return instance;
}

export function stopNativeAudio(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakNativeText(
  text: string,
  language: LanguageCode,
  rate: number = 0.96,
  onStart?: () => void,
  onEnd?: () => void,
): boolean {
  if (!isSpeechSynthesisSupported()) {
    onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const preferredPrefix = language === 'en' ? 'en' : 'es';
    utterance.lang = language === 'en' ? 'en-US' : 'es-ES';
    utterance.rate = rate;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const matchingVoice =
      voices.find(
        (v) =>
          v.lang.toLowerCase().startsWith(preferredPrefix) &&
          (v.name.includes('Natural') || v.name.includes('Google') || v.localService),
      ) ?? voices.find((v) => v.lang.toLowerCase().startsWith(preferredPrefix));

    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}
