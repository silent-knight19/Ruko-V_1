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
  private restartTimer: number | null = null;
  private active = false;
  private aborted = false;
  private endFired = false;
  private currentCallbacks: SttCallbacks | null = null;

  start(
    options: {
      lang?: string;
      continuous?: boolean;
      autoRestart?: boolean;
      silenceMs?: number;
      initialWaitMs?: number;
      maxMs?: number;
    },
    callbacks: SttCallbacks
  ): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError('unsupported');
      return false;
    }

    // Abort any previous session silently before starting a new one
    this.abort();

    this.active = true;
    this.aborted = false;
    this.endFired = false;
    this.currentCallbacks = callbacks;

    const autoRestart = Boolean(options.autoRestart);
    let accumulatedFinal = '';

    const triggerFinish = () => {
      if (!this.active) return;
      this.active = false;
      this.clearTimers();
      try {
        this.recognition?.stop();
      } catch {
        // Ignore stop errors
      }
      // Guarantee onEnd fires even if browser delays or skips onend
      window.setTimeout(() => {
        if (!this.endFired && !this.aborted) {
          this.endFired = true;
          this.currentCallbacks?.onEnd();
        }
      }, 250);
    };

    const resetSilenceTimer = (ms: number) => {
      if (autoRestart || ms <= 0) return;
      if (this.silenceTimer) window.clearTimeout(this.silenceTimer);
      this.silenceTimer = window.setTimeout(() => {
        triggerFinish();
      }, ms);
    };

    const scheduleRestart = () => {
      if (!this.active || this.aborted || !autoRestart) return;
      if (this.restartTimer) window.clearTimeout(this.restartTimer);
      this.restartTimer = window.setTimeout(() => {
        if (this.active && !this.aborted) {
          bootRecognition();
        }
      }, 250);
    };

    const bootRecognition = () => {
      if (!this.active || this.aborted) return;

      const rec = new Ctor();
      rec.lang = options.lang ?? 'hi-IN';
      rec.continuous = options.continuous ?? true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        if (!this.active || this.aborted) return;
        resetSilenceTimer(options.silenceMs ?? 1500);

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
        if (this.aborted || this.endFired) return;

        // In live continuous mode, ignore transient no-speech/aborted and keep listening
        if (autoRestart && (event.error === 'no-speech' || event.error === 'aborted')) {
          scheduleRestart();
          return;
        }

        this.active = false;
        this.clearTimers();
        this.endFired = true;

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
        if (this.aborted || this.endFired) return;
        if (autoRestart && this.active) {
          scheduleRestart();
          return;
        }
        this.clearTimers();
        this.active = false;
        this.endFired = true;
        callbacks.onEnd();
      };

      try {
        rec.start();
        this.recognition = rec;
      } catch {
        if (autoRestart && this.active) {
          scheduleRestart();
          return;
        }
        this.active = false;
        callbacks.onError('unknown');
      }
    };

    bootRecognition();

    if (!autoRestart) {
      resetSilenceTimer(options.initialWaitMs ?? 4500);
      if (options.maxMs) {
        this.maxTimer = window.setTimeout(() => {
          triggerFinish();
        }, options.maxMs);
      }
    }
    return true;
  }

  /** Gracefully stops listening and triggers onEnd so the captured transcript is processed. */
  stop() {
    this.clearTimers();
    if (this.active) {
      this.active = false;
      try {
        this.recognition?.stop();
      } catch {
        // Ignore stop errors
      }
      window.setTimeout(() => {
        if (!this.endFired && !this.aborted) {
          this.endFired = true;
          this.currentCallbacks?.onEnd();
        }
      }, 200);
    }
    this.recognition = null;
  }

  /** Immediately cancels listening without firing onEnd (used on unmount / Clear / Back). */
  abort() {
    this.aborted = true;
    this.active = false;
    this.clearTimers();
    try {
      this.recognition?.abort();
    } catch {
      // Ignore abort errors
    }
    this.recognition = null;
    this.currentCallbacks = null;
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
    if (this.restartTimer) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }
}
