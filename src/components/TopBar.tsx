import { Trash2 } from 'lucide-react';
import type { Language } from '../types';

interface TopBarProps {
  lang: Language;
  onToggleLang: () => void;
  onClearAll: () => void;
  onGoHome: () => void;
}

export function TopBar({
  lang,
  onToggleLang,
  onClearAll,
  onGoHome,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#D6CFC4] bg-[#FAF7F2]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onGoHome}
          className="flex min-h-[48px] items-center gap-3 rounded-2xl px-1.5 py-1 text-left transition hover:bg-[#F2ECE1]"
          aria-label={lang === 'hi' ? 'Ruko होम पर जाएं' : 'Go to Ruko Home'}
        >
          <img
            src="/ruko-logo.png"
            alt=""
            aria-hidden="true"
            className="h-12 w-12 shrink-0 object-contain transition-transform duration-200 hover:scale-105"
          />
          <div>
            <div className="text-xl font-extrabold leading-none tracking-tight text-stone-900 sm:text-2xl">
              Ruko <span className="text-red-700">रुको</span>
            </div>
            <div className="mt-1 text-xs font-extrabold tracking-wide text-[#192356] sm:text-sm">
              {lang === 'hi' ? 'रुको. बोलो. बचो.' : 'Stop. Speak. Stay Safe.'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={lang === 'hi' ? 'Switch language to English' : 'भाषा हिंदी में बदलें'}
            className="min-h-[48px] rounded-2xl border-2 border-stone-900 bg-stone-900 px-4 py-2 text-sm font-extrabold text-white transition hover:bg-stone-800 active:scale-95"
          >
            {lang === 'hi' ? 'English' : 'हिंदी'}
          </button>

          <button
            type="button"
            onClick={onClearAll}
            aria-label={lang === 'hi' ? 'सब कुछ साफ करें' : 'Clear session data'}
            className="flex min-h-[48px] items-center gap-1.5 rounded-2xl border-2 border-red-300 bg-red-50 px-3.5 py-2 text-sm font-extrabold text-red-900 transition hover:bg-red-100 active:scale-95"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>{lang === 'hi' ? 'साफ करें' : 'Clear'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
