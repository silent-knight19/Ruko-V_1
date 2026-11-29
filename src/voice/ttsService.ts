import { bundledHindiEmergency } from './emergencyHindi';
import type { Language, TtsProvider } from '../types';

export interface TtsStatus {
  provider: TtsProvider;
  lastUsedEngine: 'deepgram' | 'kokoro' | 'webspeech' | 'bundled' | null;
  kokoroState: 'idle' | 'loading' | 'ready' | 'error';
  kokoroError?: string;
  deepgramConfigured: boolean;
  deepgramModel: string;
  lastError?: string;
  isSpeaking: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let kokoroInstance: any = null;
let kokoroLoadPromise: Promise<unknown> | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeCleanup: (() => void) | null = null;
let speechSeqId = 0;

type Listener = (status: TtsStatus) => void;
const listeners = new Set<Listener>();

const hasDeepgramKey = () =>
  import.meta.env.DEV && Boolean(import.meta.env.VITE_DEEPGRAM_API_KEY?.trim());
const getConfiguredDeepgramModel = () =>
  import.meta.env.VITE_DEEPGRAM_MODEL?.trim() || 'flux-anjali-hi';

let currentStatus: TtsStatus = {
  provider: 'auto',
  lastUsedEngine: null,
  kokoroState: 'idle',
  deepgramConfigured: hasDeepgramKey(),
  deepgramModel: getConfiguredDeepgramModel(),
  isSpeaking: false,
};

function notify() {
  for (const fn of listeners) fn({ ...currentStatus });
}

export function subscribeTtsStatus(fn: Listener): () => void {
  listeners.add(fn);
  fn({ ...currentStatus });
  return () => listeners.delete(fn);
}

export function getTtsProvider(): TtsProvider {
  return currentStatus.provider;
}

export function setTtsProvider(provider: TtsProvider) {
  stopSpeaking();
  currentStatus.provider = provider;
  notify();
  if (provider === 'kokoro' && currentStatus.kokoroState === 'idle') {
    void initKokoro();
  }
}

export async function initKokoro(): Promise<boolean> {
  if (kokoroInstance) {
    currentStatus.kokoroState = 'ready';
    notify();
    return true;
  }
  if (kokoroLoadPromise) {
    await kokoroLoadPromise;
    return kokoroInstance !== null;
  }

  currentStatus.kokoroState = 'loading';
  currentStatus.kokoroError = undefined;
  notify();

  kokoroLoadPromise = (async () => {
    try {
      const { KokoroTTS } = await import('kokoro-js');
      const modelId =
        import.meta.env.VITE_KOKORO_MODEL_ID?.trim() ||
        'onnx-community/Kokoro-82M-v1.0-ONNX';
      kokoroInstance = await KokoroTTS.from_pretrained(modelId, {
        dtype: 'q8',
        device: 'wasm',
      });
      currentStatus.kokoroState = 'ready';
      notify();
    } catch (err) {
      currentStatus.kokoroState = 'error';
      currentStatus.kokoroError =
        err instanceof Error ? err.message : 'Failed to load Kokoro TTS';
      notify();
    }
  })();

  await kokoroLoadPromise;
  return kokoroInstance !== null;
}

export function stopSpeaking() {
  speechSeqId += 1;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  if (currentStatus.isSpeaking) {
    currentStatus.isSpeaking = false;
    notify();
  }
}

function playAudioBlob(blob: Blob, seq: number): Promise<void> {
  if (seq !== speechSeqId) return Promise.resolve();
  const url = URL.createObjectURL(blob);
  return new Promise<void>((resolve, reject) => {
    const el = new Audio(url);
    activeAudio = el;
    let settled = false;
    let playbackTimer: number | undefined;
    const cleanup = (isCancel = false) => {
      if (settled) return;
      settled = true;
      if (playbackTimer !== undefined) window.clearTimeout(playbackTimer);
      URL.revokeObjectURL(url);
      if (activeAudio === el) activeAudio = null;
      if (activeCleanup === cancelCleanup) activeCleanup = null;
      if (isCancel) resolve();
    };
    const cancelCleanup = () => cleanup(true);
    activeCleanup = cancelCleanup;
    playbackTimer = window.setTimeout(() => { el.pause(); cleanup(true); if (seq === speechSeqId) { currentStatus.isSpeaking = false; notify(); } }, 90000);

    el.onended = () => {
      cleanup();
      if (seq === speechSeqId) {
        currentStatus.isSpeaking = false;
        notify();
      }
      resolve();
    };
    el.onerror = () => {
      cleanup();
      if (seq === speechSeqId) {
        currentStatus.isSpeaking = false;
        notify();
      }
      reject(new Error('Audio playback failed'));
    };
    void el.play().catch((err) => {
      cleanup();
      if (seq === speechSeqId) {
        currentStatus.isSpeaking = false;
        notify();
      }
      reject(err);
    });
  });
}

/**
 * Normalizes punctuation and symbols so TTS engines pause naturally
 * and don't read out slashes, bullets, or dashes literally.
 */
export function normalizeTtsText(raw: string, lang: Language): string {
  const joiner = lang === 'hi' ? ' या ' : ' or ';
  return raw
    .replace(/[•⚑✓]/g, ', ')
    .replace(/[→←]/g, ' ')
    .replace(/\s*[—–]+\s*/g, ', ')
    .replace(/(\S)\s*\/\s*(\S)/g, `$1${joiner}$2`)
    .replace(/([।.!?])([^\s"'\d])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveDeepgramModelAndUrl(text: string, lang: Language): {
  model: string;
  url: string;
} {
  const configured = getConfiguredDeepgramModel();
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  // Use Hindi Flux model for Hindi/Devanagari; use cheaper Aura-2 English model for pure English
  const model =
    !hasDevanagari && lang === 'en' && configured.endsWith('-hi')
      ? 'aura-2-thalia-en'
      : configured;

  const base = model.startsWith('flux-')
    ? 'https://api.deepgram.com/v2/speak'
    : 'https://api.deepgram.com/v1/speak';

  return {
    model,
    url: `${base}?model=${encodeURIComponent(model)}`,
  };
}

async function speakWithDeepgramProxy(text: string, lang: Language, seq: number): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal: controller.signal,
    });
    if (!res.ok || seq !== speechSeqId) return false;

    const usedModel = res.headers.get('X-Deepgram-Model');
    currentStatus.isSpeaking = true;
    currentStatus.lastUsedEngine = 'deepgram';
    if (usedModel) currentStatus.deepgramModel = usedModel;
    currentStatus.lastError = undefined;
    notify();

    const blob = await res.blob();
    if (seq !== speechSeqId) return true;
    await playAudioBlob(blob, seq);
    return true;
  } catch {
    if (seq !== speechSeqId) return true;
    currentStatus.isSpeaking = false;
    notify();
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

async function speakWithDeepgram(text: string, lang: Language, seq: number): Promise<boolean> {
  if (await speakWithDeepgramProxy(text, lang, seq)) {
    return true;
  }
  if (seq !== speechSeqId) return true;
  if (!import.meta.env.DEV) return false;

  const apiKey = import.meta.env.VITE_DEEPGRAM_API_KEY?.trim();
  if (!apiKey) return false;

  const { model, url } = resolveDeepgramModelAndUrl(text, lang);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);

  try {
    currentStatus.isSpeaking = true;
    currentStatus.lastUsedEngine = 'deepgram';
    currentStatus.deepgramModel = model;
    currentStatus.lastError = undefined;
    notify();

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Deepgram HTTP ${res.status}`);
    }

    const blob = await res.blob();
    if (seq !== speechSeqId) return true;
    await playAudioBlob(blob, seq);
    return true;
  } catch (err) {
    if (seq !== speechSeqId) return true;
    const msg = err instanceof Error ? err.message : 'Deepgram TTS failed';
    console.warn('Deepgram TTS failed, falling back:', err);
    currentStatus.lastError = msg;
    currentStatus.isSpeaking = false;
    notify();
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

async function speakWithKokoro(text: string, seq: number): Promise<boolean> {
  const ready = await initKokoro();
  if (!ready || !kokoroInstance || seq !== speechSeqId) return false;

  try {
    currentStatus.isSpeaking = true;
    currentStatus.lastUsedEngine = 'kokoro';
    notify();

    // Kokoro-82M-v1.0-ONNX bundles en-us / en-gb voices; 'af_heart' is Grade A.
    const audio = await kokoroInstance.generate(text, { voice: 'af_heart' });
    if (seq !== speechSeqId) return true;
    const blob = audio.toBlob();
    await playAudioBlob(blob, seq);
    return true;
  } catch (err) {
    if (seq !== speechSeqId) return true;
    console.warn('Kokoro TTS failed, falling back to Web Speech API:', err);
    currentStatus.isSpeaking = false;
    notify();
    return false;
  }
}

function speakWithWebSpeech(text: string, lang: Language, seq: number): Promise<void> {
  return new Promise((resolve) => {
    if (seq !== speechSeqId || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.lang = targetLang;
    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'hi' ? 'hi' : 'en-in')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang));
    if (preferred) {
      utterance.voice = preferred;
    }

    currentStatus.isSpeaking = true;
    currentStatus.lastUsedEngine = 'webspeech';
    notify();

    let settled = false;
    let timer: number | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      if (activeCleanup === finish) activeCleanup = null;
      if (seq === speechSeqId) {
        currentStatus.isSpeaking = false;
        notify();
      }
      resolve();
    };
    activeCleanup = finish;
    utterance.onend = finish;
    utterance.onerror = finish;
    timer = window.setTimeout(() => {
      if (seq === speechSeqId) window.speechSynthesis.cancel();
      finish();
    }, 90000);
    try { window.speechSynthesis.speak(utterance); } catch { finish(); }
  });
}

/**
 * TTS Waterfall:
 * - 'auto': Deepgram (Primary) -> Kokoro TTS (Fallback 1) -> Web Speech API (Final Fallback)
 * - Or manual override for side-by-side testing.
 */
export async function speakText(text: string, lang: Language = 'hi'): Promise<void> {
  const cleaned = normalizeTtsText(text, lang);
  if (!cleaned) return;
  stopSpeaking();
  const seq = speechSeqId;

  const mode = currentStatus.provider;

  if (mode === 'deepgram' || mode === 'auto') {
    const ok = await speakWithDeepgram(cleaned, lang, seq);
    if (ok || seq !== speechSeqId) return;
  }

  const hasDevanagari = /[\u0900-\u097F]/.test(cleaned);

  if (mode === 'kokoro' || (mode === 'auto' && !hasDevanagari)) {
    const ok = await speakWithKokoro(cleaned, seq);
    if (ok || seq !== speechSeqId) return;
  }

  if (seq === speechSeqId) {
    await speakWithWebSpeech(cleaned, lang, seq);
  }
}

// Keep the natural online voice; use the fixed Hindi clip offline or if cloud speech fails.
export function isTtsSpeaking(): boolean { return currentStatus.isSpeaking; }

export async function speakEmergency(text: string, lang: Language): Promise<void> {
  if (lang !== 'hi') return speakText(text, lang);
  stopSpeaking();
  const seq = speechSeqId;
  const cleaned = normalizeTtsText(text, lang);
  // Immediate bundled audio; supplementary natural speech follows, not the reverse.
  try {
    currentStatus.isSpeaking = true;
    currentStatus.lastUsedEngine = 'bundled';
    notify();
    await playAudioBlob(bundledHindiEmergency(), seq);
  } catch {
    // Autoplay or codec failure: fall through to the existing speech waterfall.
  }
  if (seq !== speechSeqId) return;
  if (typeof navigator !== 'undefined' && navigator.onLine !== false &&
      (currentStatus.provider === 'auto' || currentStatus.provider === 'deepgram')) {
    const ok = await speakWithDeepgram(cleaned, lang, seq);
    if (ok || seq !== speechSeqId) return;
  }
  if (seq === speechSeqId) await speakWithWebSpeech(cleaned, lang, seq);
}

export function triggerEmergencyAlert() {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate([300, 120, 300, 120, 500]);
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [0, 0.22].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, now + offset);
      gain.gain.setValueAtTime(0.25, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.19);
    });
  } catch {
    // Ignore audio context restrictions
  }
}
