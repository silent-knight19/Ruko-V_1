import { HeartHandshake, ShieldCheck, Wrench } from 'lucide-react';
import type { Language } from '../types';

export type MainTab = 'check' | 'toolkit' | 'family';

interface BottomNavProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  lang: Language;
}

export function BottomNav({ activeTab, onSelectTab, lang }: BottomNavProps) {
  const items: { id: MainTab; labelHi: string; labelEn: string; icon: typeof ShieldCheck }[] = [
    { id: 'check', labelHi: 'जांचें', labelEn: 'Check', icon: ShieldCheck },
    { id: 'toolkit', labelHi: 'टूलकिट', labelEn: 'Toolkit', icon: Wrench },
    { id: 'family', labelHi: 'परिवार व सेटिंग', labelEn: 'Family', icon: HeartHandshake },
  ];

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur"
      aria-label="Primary Navigation"
    >
      <div className="mx-auto grid max-w-xl grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex min-h-[64px] flex-col items-center justify-center gap-1 px-2 py-2 text-xs font-extrabold transition ${
                isActive
                  ? 'text-red-700'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <span
                className={`flex h-8 w-12 items-center justify-center rounded-full transition ${
                  isActive ? 'bg-red-100 text-red-700' : ''
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span>{lang === 'hi' ? item.labelHi : item.labelEn}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
