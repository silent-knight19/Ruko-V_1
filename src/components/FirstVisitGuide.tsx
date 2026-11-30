import { useState } from 'react';
import { BookOpen, Mic, Radio, Wrench, HeartHandshake, ArrowRight, ArrowLeft } from 'lucide-react';
import type { Language } from '../types';
import type { MainTab } from './BottomNav';

const STORAGE_KEY = 'ruko_navigation_guide_v1';
const steps = [
  { tab: 'check', icon: Mic, hi: 'लाल बटन दबाकर बोलें', en: 'Tap the big red button', bodyHi: 'कॉलर ने क्या कहा, बताएं। फिर लिखी हुई बात जांचें और हाँ, जांचें दबाएं। असली OTP या PIN न बताएं।', bodyEn: 'Tell Ruko what the caller said. Review the written text, then tap Yes, Check Now. Never share a real OTP or PIN.' },
  { tab: 'check', icon: Radio, hi: 'कॉल अभी चल रही है?', en: 'Still on a call?', bodyHi: 'साथ सुनें बटन से दूसरे फोन पर स्पीकर की आवाज़ जांच सकते हैं। शक हो तो पहले कॉल काटें।', bodyEn: 'Live Guardian can listen to speakerphone audio from a nearby second device. If in doubt, hang up first.' },
  { tab: 'toolkit', icon: Wrench, hi: 'सुरक्षा के साधन', en: 'Find safety tools', bodyHi: 'नीचे सुरक्षा दबाएं। यहां संदेश जांचें और नकली कॉल से बचने का अभ्यास करें।', bodyEn: 'Tap Tools at the bottom to check suspicious messages and practise spotting scam calls.' },
  { tab: 'family', icon: HeartHandshake, hi: 'परिवार की मदद लें', en: 'Get help from family', bodyHi: 'नीचे परिवार दबाएं और भरोसेमंद व्यक्ति का नंबर जोड़ें। पैसे चले गए हों तो तुरंत 1930 पर कॉल करें।', bodyEn: 'Tap Family at the bottom to add a trusted contact. If money has been lost, call 1930 immediately.' },
] as const;

export function FirstVisitGuide({ lang, activeTab, onNavigate }: { lang: Language; activeTab: MainTab; onNavigate: (tab: MainTab) => void }) {
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) !== 'done'; } catch { return true; }
  });
  const [index, setIndex] = useState(0);
  const hi = lang === 'hi';
  const step = steps[index];
  const Icon = step.icon;
  const close = () => {
    setOpen(false);
    try { localStorage.setItem(STORAGE_KEY, 'done'); } catch { /* optional storage */ }
  };
  const move = (next: number) => {
    setIndex(next);
    onNavigate(steps[next].tab);
  };
  const button = 'min-h-[52px] rounded-2xl px-4 py-3 text-base font-extrabold transition-colors motion-reduce:transition-none';
  if (!open) return (
    <button type="button" onClick={() => { setOpen(true); move(0); }} className={button + ' mb-4 inline-flex items-center gap-2 border-2 border-[#D6CFC4] bg-white text-[#192356]'}>
      <BookOpen className="h-5 w-5" aria-hidden="true" />{hi ? 'वेबसाइट कैसे चलाएं?' : 'How to use Ruko'}
    </button>
  );
  return (
    <section aria-label={hi ? 'वेबसाइट चलाने की मदद' : 'Navigation guide'} className="mb-5 rounded-3xl border-2 border-[#192356]/30 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-extrabold text-[#192356]">{hi ? 'Ruko चलाना सीखें' : 'Learn to use Ruko'}</span>
        <button type="button" onClick={close} className={button + ' text-stone-700 underline'}>{hi ? 'अभी नहीं' : 'Skip guide'}</button>
      </div>
      <div className="mb-3 flex gap-2" aria-hidden="true">
        {steps.map((_, i) => <span key={i} className={'h-2 flex-1 rounded-full transition-colors motion-reduce:transition-none ' + (i <= index ? 'bg-[#192356]' : 'bg-stone-200')} />)}
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        <div key={index} className="motion-safe:animate-screen-enter">
          <p className="text-base font-bold text-stone-600">{hi ? 'कदम' : 'Step'} {index + 1} / {steps.length}</p>
          <div className="mt-2 flex items-center gap-3">
            <Icon className="h-9 w-9 shrink-0 text-[#192356]" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-stone-900 sm:text-2xl">{hi ? step.hi : step.en}</h2>
          </div>
          <p className="mt-3 text-lg leading-relaxed text-stone-800">{hi ? step.bodyHi : step.bodyEn}</p>
        </div>
      </div>
      {activeTab !== step.tab && <button type="button" onClick={() => onNavigate(step.tab)} className={button + ' mt-3 border-2 border-[#192356] text-[#192356]'}>{hi ? 'इस जगह जाएं' : 'Show me where'}</button>}
      <div className="mt-4 flex flex-wrap gap-3">
        {index > 0 && <button type="button" onClick={() => move(index - 1)} className={button + ' inline-flex items-center gap-2 border-2 border-stone-300 text-stone-900'}><ArrowLeft className="h-5 w-5" aria-hidden="true" />{hi ? 'पिछला' : 'Back'}</button>}
        <button type="button" onClick={() => index === steps.length - 1 ? (close(), onNavigate('check')) : move(index + 1)} className={button + ' inline-flex flex-1 items-center justify-center gap-2 bg-[#192356] text-white'}>{index === steps.length - 1 ? (hi ? 'शुरू करें' : 'Start using Ruko') : (hi ? 'आगे' : 'Next')}<ArrowRight className="h-5 w-5" aria-hidden="true" /></button>
      </div>
    </section>
  );
}
