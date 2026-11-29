import { ShieldAlert, Trash2, Volume2 } from 'lucide-react';
import type { Gender, Language, TtsProvider } from '../types';
import type { TtsStatus } from '../voice/ttsService';

interface TopBarProps {
  lang: Language;
  onToggleLang: () => void;
  gender: Gender;
  onToggleGender: () => void;
  ttsStatus: TtsStatus;
  onSelectTts: (p: TtsProvider) => void;
  onClearAll: () => void;
  onGoHome: () => void;
}

export function TopBar({
  lang,
  onToggleLang,
  gender,
  onToggleGender,
  ttsStatus,
  onSelectTts,
  onClearAll,
  onGoHome,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <button
          onClick={onGoHome}
          className="flex items-center gap-2 text-left focus:outline-none"
          aria-label="Ruko Home"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-700 text-white shadow-sm">
            <ShieldAlert className="h-6 w-6" />
          </span>
          <div>
            <div className="text-xl font-extrabold leading-none text-stone-900">
              Ruko <span className="text-red-700">रुको</span>
            </div>
            <div className="text-xs font-medium text-stone-500">
              {lang === 'hi' ? 'आवाज़ से धोखा पहचानें' : 'Voice-first scam shield'}
            </div>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* TTS Provider Switcher (Web Speech vs Kokoro) */}
          <div
            className="flex items-center rounded-lg border border-stone-300 bg-stone-100 p-0.5 text-xs font-semibold"
            title="Select Text-to-Speech Engine"
          >
            <Volume2 className="mx-1.5 h-3.5 w-3.5 text-stone-600" />
            <button
              onClick={() => onSelectTts('webspeech')}
              className={`rounded-md px-2 py-1 transition ${
                ttsStatus.provider === 'webspeech'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Web Speech
            </button>
            <button
              onClick={() => onSelectTts('kokoro')}
              className={`rounded-md px-2 py-1 transition ${
                ttsStatus.provider === 'kokoro'
                  ? 'bg-white text-red-700 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Kokoro
              {ttsStatus.provider === 'kokoro' && ttsStatus.kokoroState === 'loading' && ' …'}
              {ttsStatus.provider === 'kokoro' && ttsStatus.kokoroState === 'ready' && ' ✓'}
              {ttsStatus.provider === 'kokoro' && ttsStatus.kokoroState === 'error' && ' !'}
            </button>
          </div>

          {/* Gender toggle for Hindi Say-This lines */}
          <button
            onClick={onToggleGender}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
            title={lang === 'hi' ? 'बोलने का तरीका बदलें' : 'Toggle Hindi grammar gender'}
          >
            {gender === 'male' ? 'करूँगा' : 'करूँगी'}
          </button>

          {/* Language switch */}
          <button
            onClick={onToggleLang}
            className="rounded-lg border border-stone-900 bg-stone-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800"
          >
            {lang === 'hi' ? 'English' : 'हिंदी'}
          </button>

          {/* Always-visible delete everything */}
          <button
            onClick={onClearAll}
            className="flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
            title={lang === 'hi' ? 'सब कुछ तुरंत मिटाएं' : 'Delete session data'}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{lang === 'hi' ? 'मिटाएं' : 'Clear'}</span>
          </button>
        </div>
      </div>

      {ttsStatus.provider === 'kokoro' && ttsStatus.kokoroState === 'loading' && (
        <div className="bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          {lang === 'hi'
            ? 'Kokoro TTS मॉडल लोड हो रहा है (तब तक Web Speech काम करेगा)...'
            : 'Loading Kokoro-82M neural TTS in browser (Web Speech active as fallback)...'}
        </div>
      )}
      {ttsStatus.provider === 'kokoro' && ttsStatus.kokoroState === 'error' && (
        <div className="bg-red-50 px-4 py-1.5 text-center text-xs font-medium text-red-800">
          {lang === 'hi'
            ? 'Kokoro लोड नहीं हो पाया — Web Speech API चल रहा है।'
            : `Kokoro fallback active (${ttsStatus.kokoroError ?? 'unavailable'}). Using Web Speech API.`}
        </div>
      )}
    </header>
  );
}
