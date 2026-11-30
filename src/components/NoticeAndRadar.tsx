import { useState } from 'react';
import {
  CheckSquare,
  FileWarning,
  KeyRound,
  Radar,
  ShieldAlert,
  Square,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import type { Language } from '../types';
import { speakText } from '../voice/ttsService';

interface NoticeAndSafeWordProps {
  lang: Language;
  safeWord: string;
  onSaveSafeWord: (word: string) => void;
  onBack: () => void;
}

export function NoticeAndSafeWord({
  lang,
  safeWord,
  onSaveSafeWord,
  onBack,
}: NoticeAndSafeWordProps) {
  const [checks, setChecks] = useState({
    onWhatsapp: false,
    asksMoney: false,
    videoArrest: false,
  });

  const isFakeNotice = checks.onWhatsapp || checks.asksMoney || checks.videoArrest;

  const askSafeWordHi =
    'अगर आप सच में मेरे परिवार से हैं, तो हमारा गुप्त परिवार कोडवर्ड बताएं। वरना मैं अभी कॉल काट रहा हूँ।';
  const askSafeWordEn =
    'If you are really my family member, tell me our secret family safe-word. Otherwise I am hanging up now.';

  return (
    <div className="space-y-5">
      {/* 1. Fake Police/Court Notice Verifier (vs CBI Abhay) */}
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-100 text-red-700">
            <FileWarning className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-extrabold text-stone-900">
              {lang === 'hi'
                ? 'संदिग्ध नोटिस जांच सूची'
                : 'Suspicious Notice Checklist'}
            </h2>
            <p className="text-xs font-medium text-stone-600">
              {lang === 'hi'
                ? 'क्या आपको WhatsApp पर वारंट या समन मिला है?'
                : 'Did you receive a warrant, summons, or court order on chat?'}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {[
            {
              key: 'onWhatsapp' as const,
              hi: 'नोटिस WhatsApp, Telegram या ईमेल से आया है',
              en: 'Notice arrived on WhatsApp, Telegram, or unknown email',
            },
            {
              key: 'videoArrest' as const,
              hi: 'वीडियो कॉल पर पेशी या "डिजिटल अरेस्ट" लिखा है',
              en: 'Mentions video-call interrogation or "Digital Arrest"',
            },
            {
              key: 'asksMoney' as const,
              hi: 'जांच या ज़मानत के लिए पैसे/UPI मांग रहे हैं',
              en: 'Asks for money/UPI for verification or bail',
            },
          ].map((item) => (
            <button
              type="button"
              key={item.key}
              aria-pressed={checks[item.key]}
              onClick={() => setChecks((c) => ({ ...c, [item.key]: !c[item.key] }))}
              className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border-2 p-3.5 text-left text-sm font-bold transition ${
                checks[item.key]
                  ? 'border-red-700 bg-red-50 text-red-900'
                  : 'border-stone-200 bg-stone-50 text-stone-800'
              }`}
            >
              {checks[item.key] ? (
                <CheckSquare className="h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              ) : (
                <Square className="h-5 w-5 shrink-0 text-stone-500" aria-hidden="true" />
              )}
              <span>{lang === 'hi' ? item.hi : item.en}</span>
            </button>
          ))}
        </div>

        {isFakeNotice && (
          <div className="mt-4 rounded-2xl bg-red-700 p-4 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold">
                <ShieldAlert className="h-5 w-5 shrink-0" />
                <span>
                  {lang === 'hi'
                    ? 'खतरे के मजबूत संकेत — नकली नोटिस हो सकता है!'
                    : 'Strong Scam Signs — Likely Fake Notice!'}
                </span>
              </div>
              <button
                onClick={() =>
                  speakText(
                    lang === 'hi'
                      ? 'खतरे के मजबूत संकेत मिले हैं। संदेश से मिले वारंट या समन की प्रामाणिकता साबित नहीं होती। आधिकारिक नंबर से खुद जांचें।'
                      : 'Strong scam signs detected. A warrant or summons received by message is not proof of authenticity. Verify independently via official channels.',
                    lang
                  )
                }
                className="rounded-lg bg-white/20 p-2"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-sm text-red-50">
              {lang === 'hi'
                ? 'गिरफ्तारी से बचने या कथित आपराधिक मामले को निपटाने के लिए कॉल पर पैसे न भेजें। आधिकारिक माध्यम से खुद जांचें।'
                : 'Never transfer money over a call to avoid arrest or settle an alleged criminal case. Verify independently through official channels.'}
            </p>
          </div>
        )}
      </div>

      {/* 2. Family Safe-Word against AI Voice Cloning */}
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
            <KeyRound className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-extrabold text-stone-900">
              {lang === 'hi'
                ? 'परिवार गुप्त कोडवर्ड (AI आवाज़ से बचाव)'
                : 'Family Safe-Word (Anti-Voice-Clone)'}
            </h2>
            <p className="text-xs font-medium text-stone-600">
              {lang === 'hi'
                ? 'असली गुप्त शब्द परिवार में तय करें। शक होने पर कॉल काटकर अपने परिचित नंबर पर फोन करें; गुप्त शब्द अकेला प्रमाण नहीं है।'
                : 'Agree on a secret privately outside Ruko. If someone mimics a family member, hang up and call their known number; a secret word alone is not proof.'}
            </p>
          </div>
        </div>

        <input
          type="password"
          autoComplete="off"
          maxLength={64}
          value={safeWord}
          onChange={(e) => onSaveSafeWord(e.target.value)}
          placeholder={
            lang === 'hi'
              ? 'अभ्यास शब्द (असली कोडवर्ड नहीं)'
              : 'Optional practice word (not your real secret)'
          }
          className="mt-4 w-full rounded-xl border-2 border-stone-300 px-4 py-3 text-base font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
        />
        {safeWord.trim() && (
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-800">
              {lang === 'hi'
                ? 'अभ्यास शब्द केवल इस सत्र में है; असली पारिवारिक कोडवर्ड न लिखें।'
                : 'Practice word kept only for this page session; do not enter your real family secret.'}
            </span>
            <button
              type="button"
              onClick={() => onSaveSafeWord('')}
              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-extrabold text-red-900 hover:bg-red-100"
            >
              {lang === 'hi' ? 'मिटाएं' : 'Delete'}
            </button>
          </div>
        )}

        <button
          onClick={() => speakText(lang === 'hi' ? askSafeWordHi : askSafeWordEn, lang)}
          className="mt-3 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-base font-extrabold text-white hover:bg-stone-800"
        >
          <Volume2 className="h-5 w-5" />
          {lang === 'hi'
            ? 'कॉलर से कोडवर्ड पूछें (बोलकर सुनाएं)'
            : 'Ask Caller for Safe-Word (Play Aloud)'}
        </button>
      </div>

      <button
        onClick={onBack}
        className="w-full rounded-xl border border-stone-300 bg-white py-3 text-sm font-bold text-stone-700"
      >
        {lang === 'hi' ? '← होम पर जाएं' : '← Back Home'}
      </button>
    </div>
  );
}

interface CommunityRadarProps {
  lang: Language;
  checksCount: number;
  scamsBlockedCount: number;
  demoCount: number;
  onBack: () => void;
}

const SAMPLE_RADAR_ALERTS = [
  {
    regionHi: 'दिल्ली / NCR',
    regionEn: 'Delhi / NCR',
    patternHi: 'बिजली मीटर कटने का SMS + .apk लिंक',
    patternEn: 'Electricity disconnection SMS + .apk link',
    trend: '+42%',
  },
  {
    regionHi: 'मुंबई / पुणे',
    regionEn: 'Mumbai / Pune',
    patternHi: 'FedEx कस्टम पार्सल और नकली CBI वीडियो कॉल',
    patternEn: 'FedEx customs parcel → Fake CBI video call',
    trend: '+35%',
  },
  {
    regionHi: 'जयपुर / लखनऊ',
    regionEn: 'Jaipur / Lucknow',
    patternHi: 'दुकानदारों को नकली "रिफंड QR" से UPI PIN ट्रिक',
    patternEn: 'Fake "refund QR" UPI PIN trick on shopkeepers',
    trend: '+28%',
  },
];

export function CommunityRadar({
  lang,
  checksCount,
  scamsBlockedCount,
  demoCount,
  onBack,
}: CommunityRadarProps) {
  return (
    <div className="space-y-5">
      {/* C5: Session Summary */}
      <div className="rounded-3xl border-2 border-stone-900 bg-stone-900 p-6 text-white">
        <div className="text-xs font-extrabold uppercase tracking-wide text-amber-400">
          {lang === 'hi' ? 'इस सत्र का सारांश' : 'Weekly Family Digest'}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/10 p-4 text-center">
            <div className="text-3xl font-extrabold">{checksCount}</div>
            <div className="mt-1 text-xs font-medium text-stone-300">
              {lang === 'hi' ? 'कॉल / संदेश जांचे गए' : 'Calls / Msgs Checked'}
            </div>
          </div>
          <div className="rounded-2xl bg-red-600/30 p-4 text-center ring-1 ring-red-400/40">
            <div className="text-3xl font-extrabold text-red-300">{scamsBlockedCount}</div>
            <div className="mt-1 text-xs font-medium text-red-100">
              {lang === 'hi' ? 'खतरे पकड़े गए' : 'Suspicious risks flagged'}
            </div>
          </div>
        </div>
      </div>

      <p className="text-xs text-stone-600">{lang === 'hi' ? 'केवल इस सत्र की जांच; डेमो अलग: ' : 'Current session only; separate demo checks: '}{demoCount}</p>
      {/* C3: Community Scam Radar (clearly marked sample data per PRD) */}
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radar className="h-6 w-6 text-red-700" />
            <h2 className="text-xl font-extrabold text-stone-900">
              {lang === 'hi' ? 'कम्युनिटी स्कैम रडार' : 'Community Scam Radar'}
            </h2>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
            {lang === 'hi' ? 'नमूना डेटा' : 'Sample Data'}
          </span>
        </div>
        <p className="mt-1 text-xs font-medium text-stone-500">
          {lang === 'hi'
            ? 'आपके आसपास हाल में रिपोर्ट किए जा रहे धोखे के तरीके:'
            : 'Trending scam patterns reported nearby (demo sample data):'}
        </p>

        <div className="mt-4 space-y-2.5">
          {SAMPLE_RADAR_ALERTS.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4"
            >
              <div>
                <div className="text-xs font-extrabold uppercase text-red-700">
                  {lang === 'hi' ? item.regionHi : item.regionEn}
                </div>
                <div className="mt-0.5 text-sm font-bold text-stone-900">
                  {lang === 'hi' ? item.patternHi : item.patternEn}
                </div>
              </div>
              <span className="flex items-center gap-1 rounded-xl bg-red-100 px-2.5 py-1 text-xs font-extrabold text-red-800">
                <TrendingUp className="h-3.5 w-3.5" />
                {item.trend}
              </span>
            </div>
          ))}
        </div>
      </div>

      <button
        onClick={onBack}
        className="w-full rounded-xl border border-stone-300 bg-white py-3 text-sm font-bold text-stone-700"
      >
        {lang === 'hi' ? '← होम पर जाएं' : '← Back Home'}
      </button>
    </div>
  );
}
