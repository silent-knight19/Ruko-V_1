import type { Language, TtsProvider } from '../types';

export interface TtsStatus {
  provider: TtsProvider;
  kokoroState: 'idle' | 'loading' | 'ready' | 'error';
  kokoroError?: string;
  isSpeaking: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let kokoroInstance: any = null;
let kokoroLoadPromise: Promise<unknown> | null = null;
let activeAudio: HTMLAudioElement | null = null;

type Listener = (status: TtsStatus) => void;
const listeners = new Set<Listener>();

let currentStatus: TtsStatus = {
  provider: 'webspeech',
  kokoroState: 'idle',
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
    return currentStatus.kokoroState === 'ready';
  }

  currentStatus.kokoroState = 'loading';
  currentStatus.kokoroError = undefined;
  notify();

  kokoroLoadPromise = (async () => {
    try {
      const { KokoroTTS } = await import('kokoro-js');
      const modelId = 'onnx-community/Kokoro-82M-v1.0-ONNX';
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
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (currentStatus.isSpeaking) {
    currentStatus.isSpeaking = false;
    notify();
  }
}

function speakWithWebSpeech(text: string, lang: Language): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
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
    notify();

    utterance.onend = () => {
      currentStatus.isSpeaking = false;
      notify();
      resolve();
    };
    utterance.onerror = () => {
      currentStatus.isSpeaking = false;
      notify();
      resolve();
    };

    window.speechSynthesis.speak(utterance);
  });
}

export async function speakText(text: string, lang: Language = 'hi'): Promise<void> {
  if (!text.trim()) return;
  stopSpeaking();

  // Note: Kokoro-82M v1.0 primary voices are English-trained (e.g. af_heart, hm_omega).
  // When Kokoro is selected and ready, we use Kokoro for English or test comparisons,
  // and gracefully fall back to Web Speech API if Kokoro is unavailable or errors.
  if (currentStatus.provider === 'kokoro') {
    const ready = await initKokoro();
    if (ready && kokoroInstance) {
      try {
        currentStatus.isSpeaking = true;
        notify();
        const voice = lang === 'hi' ? 'hf_alpha' : 'af_heart';
        const audio = await kokoroInstance.generate(text, { voice });
        const blob = audio.toBlob();
        const url = URL.createObjectURL(blob);

        await new Promise<void>((resolve) => {
          const el = new Audio(url);
          activeAudio = el;
          el.onended = () => {
            URL.revokeObjectURL(url);
            activeAudio = null;
            currentStatus.isSpeaking = false;
            notify();
            resolve();
          };
          el.onerror = () => {
            URL.revokeObjectURL(url);
            activeAudio = null;
            currentStatus.isSpeaking = false;
            notify();
            resolve();
          };
          void el.play().catch(() => {
            currentStatus.isSpeaking = false;
            notify();
            resolve();
          });
        });
        return;
      } catch {
        // Fallback to Web Speech API if Kokoro fails on a specific input/voice
        currentStatus.isSpeaking = false;
        notify();
      }
    }
  }

  await speakWithWebSpeech(text, lang);
}

export function triggerEmergencyAlert() {
  // Haptic vibration for hard-of-hearing accessibility
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate([300, 120, 300, 120, 500]);
  }

  // Web Audio API urgent double-beep chime
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
