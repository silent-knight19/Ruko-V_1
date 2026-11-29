export type SttErrorCode = 'unsupported' | 'mic_blocked' | 'no_speech' | 'network' | 'unknown';

export interface SttCallbacks {
  onTranscript: (text: string, isFinal: boolean) => void;
  onEnd: () => void;
  onError: (code: SttErrorCode) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [alt: number]: { transcript: string };
    };
  };
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSttSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export class VoiceListener {
  private recognition: SpeechRecognitionInstance | null = null;
  private silenceTimer: number | null = null;
  private maxTimer: number | null = null;
  private stopped = false;

  start(
    options: { lang?: string; continuous?: boolean; silenceMs?: number; maxMs?: number },
    callbacks: SttCallbacks
  ): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError('unsupported');
      return false;
    }

    this.stop();
    this.stopped = false;

    const rec = new Ctor();
    rec.lang = options.lang ?? 'hi-IN';
    rec.continuous = options.continuous ?? true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let accumulatedFinal = '';

    const resetSilenceTimer = () => {
      if (this.silenceTimer) window.clearTimeout(this.silenceTimer);
      const silenceMs = options.silenceMs ?? 2500;
      this.silenceTimer = window.setTimeout(() => {
        this.stop();
      }, silenceMs);
    };

    rec.onresult = (event) => {
      resetSilenceTimer();
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res[0]?.transcript ?? '';
        if (res.isFinal) {
          accumulatedFinal += (accumulatedFinal ? ' ' : '') + piece.trim();
        } else {
          interim += piece;
        }
      }
      const combined = [accumulatedFinal, interim.trim()].filter(Boolean).join(' ');
      callbacks.onTranscript(combined, interim.length === 0);
    };

    rec.onerror = (event) => {
      if (this.stopped) return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        callbacks.onError('mic_blocked');
      } else if (event.error === 'no-speech') {
        callbacks.onError('no_speech');
      } else if (event.error === 'network') {
        callbacks.onError('network');
      } else {
        callbacks.onError('unknown');
      }
    };

    rec.onend = () => {
      this.clearTimers();
      if (!this.stopped) {
        this.stopped = true;
        callbacks.onEnd();
      }
    };

    try {
      rec.start();
      this.recognition = rec;
      resetSilenceTimer();
      if (options.maxMs) {
        this.maxTimer = window.setTimeout(() => {
          this.stop();
        }, options.maxMs);
      }
      return true;
    } catch {
      callbacks.onError('unknown');
      return false;
    }
  }

  stop() {
    this.clearTimers();
    if (!this.stopped) {
      this.stopped = true;
      try {
        this.recognition?.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.recognition = null;
  }

  private clearTimers() {
    if (this.silenceTimer) {
      window.clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.maxTimer) {
      window.clearTimeout(this.maxTimer);
      this.maxTimer = null;
    }
  }
}
