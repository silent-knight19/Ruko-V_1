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
    { id: 'toolkit', labelHi: 'सुरक्षा', labelEn: 'Tools', icon: Wrench },
    { id: 'family', labelHi: 'परिवार', labelEn: 'Family', icon: HeartHandshake },
  ];

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 border-t-2 border-[#D6CFC4] bg-[#FAF7F2] px-3 py-2 md:bottom-5 md:left-1/2 md:right-auto md:w-full md:max-w-lg md:-translate-x-1/2 md:rounded-3xl md:border-2 md:p-2.5 md:shadow-xl"
      aria-label={lang === 'hi' ? 'मुख्य नेविगेशन' : 'Primary Navigation'}
    >
      <div className="relative mx-auto grid max-w-xl grid-cols-3 gap-2.5">
        <span aria-hidden="true" className="ruko-nav-indicator pointer-events-none absolute inset-y-0 left-0 w-[calc((100%_-_1.25rem)/3)] rounded-2xl bg-red-700" style={{ transform: `translateX(calc(${items.findIndex(item => item.id === activeTab)} * (100% + 0.625rem)))` }} />
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-sm font-extrabold transition-colors duration-200 ease-out ${
                isActive
                  ? 'border-transparent bg-transparent text-white'
                  : 'border-[#D6CFC4] bg-white text-stone-900 hover:border-stone-500 hover:bg-[#F2ECE1]'
              }`}
            >
              <Icon
                className={`h-6 w-6 shrink-0 transition-transform duration-200 ${
                  isActive ? 'scale-110' : ''
                }`}
                aria-hidden="true"
              />
              <span className="leading-tight">
                {lang === 'hi' ? item.labelHi : item.labelEn}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
