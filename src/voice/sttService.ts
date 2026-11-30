import { audioFileExtension } from './audioFormat';
import { MAX_TRANSCRIPT_CHARS } from '../engine/riskPolicy';
export type SttErrorCode = 'unsupported' | 'mic_blocked' | 'no_speech' | 'network' | 'unknown';

export interface SttCallbacks {
  onTranscript: (text: string, isFinal: boolean, confirmedText?: string) => void;
  onEnd: () => void;
  onSpeechActivity?: (speaking: boolean) => void;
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
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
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

function hasMediaRecorderStt(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function isContinuousSttSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isSttSupported(): boolean {
  return getSpeechRecognitionCtor() !== null || hasMediaRecorderStt();
}

async function transcribeViaWhisper(blob: Blob, lang: string, signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) return '';
  const ext = audioFileExtension(blob.type);
  if (!ext || blob.size > 4 * 1024 * 1024) return '';
  const form = new FormData();
  form.append('audio', blob, `speech.${ext}`);
  form.append('lang', lang);

  // 1. Try secure serverless proxy (/api/stt) with timeout
  const proxyCtrl = new AbortController();
  const cancelProxy = () => proxyCtrl.abort();
  signal?.addEventListener('abort', cancelProxy, { once: true });
  const proxyTimer = window.setTimeout(() => proxyCtrl.abort(), 10000);
  try {
    const res = await fetch('/api/stt', { method: 'POST', body: form, signal: proxyCtrl.signal });
    if (res.ok) {
      const data = (await res.json()) as { text?: string };
      return typeof data.text === 'string' ? data.text.trim().slice(0, MAX_TRANSCRIPT_CHARS) : '';
    }
  } catch {
    // Fall through to local dev key
  } finally {
    window.clearTimeout(proxyTimer);
    signal?.removeEventListener('abort', cancelProxy);
  }

  // 2. Local dev fallback only (never expose client keys in production builds)
  if (signal?.aborted || !import.meta.env.DEV) return '';
  const groqKey = import.meta.env.VITE_GROQ_API_KEY?.trim();
  if (!groqKey) return '';

  const directForm = new FormData();
  directForm.append('file', blob, `speech.${ext}`);
  directForm.append('model', 'whisper-large-v3-turbo');
  directForm.append('language', lang.slice(0, 2));

  const directCtrl = new AbortController();
  const cancelDirect = () => directCtrl.abort();
  signal?.addEventListener('abort', cancelDirect, { once: true });
  const directTimer = window.setTimeout(() => directCtrl.abort(), 10000);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: directForm,
      signal: directCtrl.signal,
    });
    if (!res.ok) return '';
    const data = (await res.json()) as { text?: string };
    return typeof data.text === 'string' ? data.text.trim().slice(0, MAX_TRANSCRIPT_CHARS) : '';
  } catch {
    return '';
  } finally {
    window.clearTimeout(directTimer);
    signal?.removeEventListener('abort', cancelDirect);
  }
}

export class VoiceListener {
  private recognition: SpeechRecognitionInstance | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private transcriptionAbort: AbortController | null = null;
  private silenceTimer: number | null = null;
  private maxTimer: number | null = null;
  private restartTimer: number | null = null;
  private active = false;
  private aborted = false;
  private endFired = false;
  private sessionId = 0;
  private currentCallbacks: SttCallbacks | null = null;

  start(
    options: {
      lang?: string;
      continuous?: boolean;
      autoRestart?: boolean;
      shouldAcceptSpeech?: () => boolean;
      silenceMs?: number;
      initialWaitMs?: number;
      maxMs?: number;
    },
    callbacks: SttCallbacks
  ): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      if (hasMediaRecorderStt()) {
        return this.startMediaRecorderFallback(options, callbacks);
      }
      callbacks.onError('unsupported');
      return false;
    }

    // Abort any previous session silently before starting a new one
    this.abort();

    const mySession = ++this.sessionId;
    this.active = true;
    this.aborted = false;
    this.endFired = false;
    this.currentCallbacks = callbacks;

    const autoRestart = Boolean(options.autoRestart);
    // Android native recognition can end independently of the user's recording session.
    const manualAndroid = !autoRestart && options.continuous !== false && /Android/i.test(typeof navigator === 'undefined' ? '' : navigator.userAgent);
    const restartNative = autoRestart || manualAndroid;
    let accumulatedFinal = '';
    let speechActive = false;
    const bound = (text: string) => autoRestart ? text.slice(-MAX_TRANSCRIPT_CHARS) : text.slice(0, MAX_TRANSCRIPT_CHARS);

    const isStale = () => mySession !== this.sessionId || this.aborted;

    const triggerFinish = () => {
      if (!this.active || isStale()) return;
      this.active = false;
      this.clearTimers();
      try {
        this.recognition?.stop();
      } catch {
        // Ignore stop errors
      }
      // Guarantee onEnd fires even if browser delays or skips onend
      window.setTimeout(() => {
        if (!this.endFired && !isStale()) {
          this.endFired = true;
          this.currentCallbacks?.onEnd();
        }
      }, 250);
    };

    const resetSilenceTimer = (ms: number) => {
      if (restartNative || speechActive || ms <= 0 || isStale()) return;
      if (this.silenceTimer) window.clearTimeout(this.silenceTimer);
      this.silenceTimer = window.setTimeout(() => {
        triggerFinish();
      }, ms);
    };

    const scheduleRestart = () => {
      if (!this.active || isStale() || !restartNative) return;
      if (this.restartTimer) window.clearTimeout(this.restartTimer);
      this.restartTimer = window.setTimeout(() => {
        if (this.active && !isStale()) {
          const previous = this.recognition;
          this.recognition = null;
          try { previous?.abort(); } catch { /* already ended */ }
          bootRecognition();
        }
      }, 250);
    };

    const bootRecognition = () => {
      if (!this.active || isStale()) return;

      const rec = new Ctor();
      const priorFinal = accumulatedFinal;
      const slots = new Map<number, { text: string; final: boolean }>();
      this.recognition = rec;
      rec.lang = options.lang ?? 'hi-IN';
      rec.continuous = options.continuous ?? true;
      // Chromium Android continuous mode promotes native partial results to finals.
      // Request only final results there; retain continuous dictation and desktop interim UX.
      rec.interimResults = !(rec.continuous && /Android/i.test(typeof navigator === 'undefined' ? '' : navigator.userAgent));
      rec.maxAlternatives = 1;
      speechActive = false;
      callbacks.onSpeechActivity?.(false);
      rec.onspeechstart = () => {
        if (!this.active || isStale() || this.recognition !== rec) return;
        speechActive = true;
        callbacks.onSpeechActivity?.(true);
        if (this.silenceTimer !== null) window.clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
      };
      rec.onspeechend = () => {
        if (!this.active || isStale() || this.recognition !== rec) return;
        speechActive = false;
        callbacks.onSpeechActivity?.(false);
        resetSilenceTimer(options.silenceMs ?? 1500);
      };

      rec.onresult = (event) => {
        if (isStale() || this.endFired || this.recognition !== rec) return;
        const accept = options.shouldAcceptSpeech?.() !== false;
        if (!accept) {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (!slots.get(i)?.final) slots.delete(i);
          }
          return;
        }
        // Final-only Android results may arrive long after speech begins.
        // Never infer silence from result delivery in that mode.
        if (this.active && rec.interimResults) resetSilenceTimer(options.silenceMs ?? 1500);
        else if (this.active && this.silenceTimer !== null) {
          window.clearTimeout(this.silenceTimer);
          this.silenceTimer = null;
        }

        // Recognition events are indexed snapshots, not append-only deltas.
        for (const i of slots.keys()) if (i >= event.results.length) slots.delete(i);
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          slots.set(i, { text: (res[0]?.transcript ?? '').trim(), final: res.isFinal });
        }
        const ordered = [...slots.entries()].sort((a, b) => a[0] - b[0]).map(([, slot]) => slot);
        const join = (parts: string[]) => parts.filter(Boolean).reduce((out, part) => {
          // Some mobile recognizers emit growing cumulative hypotheses as new slots.
          // Replace only a strict whole-prefix extension; preserve standalone repetitions.
          const normalized = part.replace(/\s+/g, ' ');
          if (out && normalized.startsWith(out + ' ')) return normalized;
          return out ? out + ' ' + normalized : normalized;
        }, '');
        const final = join(ordered.filter(slot => slot.final).map(slot => slot.text));
        const current = join(ordered.map(slot => slot.text));
        accumulatedFinal = bound([priorFinal, final].filter(Boolean).join(' '));
        const combined = bound([priorFinal, current].filter(Boolean).join(' '));
        callbacks.onTranscript(combined, ordered.every(slot => slot.final), accumulatedFinal);
      };

      rec.onerror = (event) => {
        if (isStale() || this.endFired || this.recognition !== rec) return;

        // In live continuous mode, ignore transient no-speech/aborted and keep listening
        if (restartNative && this.active && (event.error === 'no-speech' || event.error === 'aborted')) {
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
        if (isStale() || this.endFired || this.recognition !== rec) return;
        callbacks.onSpeechActivity?.(false);
        if (restartNative && this.active) {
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

    if (!autoRestart && this.recognition?.interimResults) resetSilenceTimer(options.initialWaitMs ?? 4500);
    if (options.maxMs) this.maxTimer = window.setTimeout(triggerFinish, options.maxMs);
    return true;
  }

  private startMediaRecorderFallback(
    options: { lang?: string; maxMs?: number },
    callbacks: SttCallbacks
  ): boolean {
    this.abort();
    const mySession = ++this.sessionId;
    this.active = true;
    this.aborted = false;
    this.endFired = false;
    this.currentCallbacks = callbacks;

    const isStale = () => mySession !== this.sessionId || this.aborted;

    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (isStale() || !this.active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        this.mediaStream = stream;
        const chunks: BlobPart[] = [];
        let totalBytes = 0;
        const recorder = new MediaRecorder(stream);
        this.mediaRecorder = recorder;

        recorder.ondataavailable = (e) => {
          if (isStale() || this.endFired) return;
          totalBytes += e.data.size;
          if (totalBytes > 4 * 1024 * 1024) {
            this.abort();
            callbacks.onError('unknown');
            return;
          }
          if (e.data.size > 0) chunks.push(e.data);
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          if (this.mediaStream === stream) this.mediaStream = null;
          if (this.mediaRecorder === recorder) this.mediaRecorder = null;
          if (isStale() || this.endFired) return;

          try {
            const audioBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
            const controller = new AbortController();
            this.transcriptionAbort = controller;
            const text = await transcribeViaWhisper(audioBlob, options.lang ?? 'hi', controller.signal);
            if (this.transcriptionAbort === controller) this.transcriptionAbort = null;
            if (!isStale() && !this.endFired) {
              if (text) callbacks.onTranscript(text, true);
              this.endFired = true;
              this.active = false;
              callbacks.onEnd();
            }
          } catch {
            if (!isStale() && !this.endFired) {
              this.endFired = true;
              this.active = false;
              callbacks.onError('network');
            }
          }
        };

        recorder.onerror = () => {
          stream.getTracks().forEach(t => t.stop());
          if (isStale() || this.endFired) return;
          this.active = false;
          this.endFired = true;
          this.clearTimers();
          callbacks.onError('unknown');
        };
        recorder.start(1000);
        this.maxTimer = window.setTimeout(() => {
          if (!isStale()) this.stop();
        }, options.maxMs ?? 8000);
      })
      .catch(() => {
        if (!isStale() && !this.endFired) {
          this.mediaStream?.getTracks().forEach(t => t.stop());
          this.mediaStream = null;
          this.active = false;
          this.endFired = true;
          callbacks.onError('mic_blocked');
        }
      });

    return true;
  }

  /** Gracefully stops listening and triggers onEnd so the captured transcript is processed. */
  stop() {
    this.clearTimers();
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.active = false;
      try {
        this.mediaRecorder.stop();
      } catch {
        // Ignore stop errors
      }
      return;
    }
    if (this.active && !this.recognition && !this.mediaRecorder) {
      // Permission may still be pending; invalidate the session and release late streams.
      const callbacks = this.currentCallbacks;
      this.abort();
      callbacks?.onEnd();
      return;
    }
    if (this.active) {
      const stopSession = this.sessionId;
      this.active = false;
      try {
        this.recognition?.stop();
      } catch {
        // Ignore stop errors
      }
      window.setTimeout(() => {
        if (stopSession === this.sessionId && !this.endFired && !this.aborted) {
          this.endFired = true;
          this.currentCallbacks?.onEnd();
        }
      }, 200);
    }
  }

  /** Immediately cancels listening without firing onEnd (used on unmount / Clear / Back). */
  abort() {
    this.sessionId += 1;
    this.aborted = true;
    this.transcriptionAbort?.abort();
    this.transcriptionAbort = null;
    this.active = false;
    this.clearTimers();
    try {
      this.recognition?.abort();
    } catch {
      // Ignore abort errors
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.mediaStream?.getTracks().forEach((t) => t.stop());
    this.mediaStream = null;
    this.mediaRecorder = null;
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
