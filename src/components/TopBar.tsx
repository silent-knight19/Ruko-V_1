import { ShieldAlert, Trash2 } from 'lucide-react';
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
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
        <button
          onClick={onGoHome}
          className="flex items-center gap-2.5 text-left focus:outline-none"
          aria-label="Ruko Home"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-700 text-white shadow-sm">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xl font-extrabold leading-none tracking-tight text-stone-900">
              Ruko <span className="text-red-700">रुको</span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-stone-500">
              {lang === 'hi' ? 'आवाज़ से धोखा पहचानें' : 'Voice-first scam shield'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleLang}
            className="min-h-[40px] rounded-xl border border-stone-900 bg-stone-900 px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:bg-stone-800"
          >
            {lang === 'hi' ? 'English' : 'हिंदी'}
          </button>

          <button
            onClick={onClearAll}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-800 transition hover:bg-red-100"
            title={lang === 'hi' ? 'सब कुछ तुरंत मिटाएं' : 'Delete session data'}
          >
            <Trash2 className="h-4 w-4" />
            <span>{lang === 'hi' ? 'मिटाएं' : 'Clear'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
