import {
  AlertTriangle,
  CheckCircle2,
  PhoneOff,
  ShieldAlert,
  Volume2,
} from 'lucide-react';
import { DEFAULT_SAY_THIS_LINES, PLAYBOOKS, SCRIPT_STAGES } from '../data/playbooks';
import type { AnalysisResult, Gender, Language } from '../types';
import { speakText } from '../voice/ttsService';
import { HighlightedTranscript } from './HighlightedTranscript';

interface VerdictAndActionsProps {
  analysis: AnalysisResult;
  lang: Language;
  gender: Gender;
  onEditTranscript?: () => void;
  onMoneyGate: (sentMoney: boolean) => void;
}

export function VerdictAndActions({
  analysis,
  lang,
  gender,
  onEditTranscript,
  onMoneyGate,
}: VerdictAndActionsProps) {
  const playbook = analysis.playbookId ? PLAYBOOKS[analysis.playbookId] : null;
  const sayLines = playbook ? playbook.sayThisLines : DEFAULT_SAY_THIS_LINES;

  const verdictStyles = {
    very_likely_scam: {
      bg: 'bg-red-700',
      border: 'border-red-800',
      titleHi: 'रुको! यह बहुत ज़्यादा धोखा लग रहा है',
      titleEn: 'STOP! Very Likely Scam',
      icon: ShieldAlert,
    },
    be_careful: {
      bg: 'bg-amber-600',
      border: 'border-amber-700',
      titleHi: 'सावधान रहें — संदिग्ध कॉल',
      titleEn: 'Be Careful — Suspicious Signs',
      icon: AlertTriangle,
    },
    no_clear_signs: {
      bg: 'bg-slate-700',
      border: 'border-slate-800',
      titleHi: 'कोई साफ संकेत नहीं (पर पक्का नहीं)',
      titleEn: 'No Clear Signs (Not a Guarantee)',
      icon: CheckCircle2,
    },
  }[analysis.verdict];

  const VerdictIcon = verdictStyles.icon;
  const reason = lang === 'hi' ? analysis.reasonHi : analysis.reasonEn;
  const title = lang === 'hi' ? verdictStyles.titleHi : verdictStyles.titleEn;

  return (
    <div className="space-y-5">
      {/* A3: Verdict Card */}
      <div
        className={`rounded-3xl border-2 ${verdictStyles.border} ${verdictStyles.bg} p-6 text-white shadow-lg`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <VerdictIcon className="h-10 w-10 shrink-0" />
            <div>
              <h2 className="text-2xl font-extrabold leading-tight">{title}</h2>
              {playbook && (
                <div className="mt-1 inline-block rounded-full bg-black/20 px-3 py-0.5 text-xs font-bold">
                  {lang === 'hi' ? playbook.titleHi : playbook.titleEn}
                </div>
              )}
              {analysis.aiSource && (
                <div className="mt-1 ml-1.5 inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold uppercase">
                  {analysis.aiSource === 'groq'
                    ? 'Groq AI'
                    : analysis.aiSource === 'gemini'
                    ? 'Gemini AI'
                    : 'Offline Engine'}
                </div>
              )}
            </div>
          </div>
          <button
            onClick={() => speakText(`${title}. ${reason}`, lang)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 hover:bg-white/30"
            aria-label="Read verdict aloud"
          >
            <Volume2 className="h-6 w-6" />
          </button>
        </div>

        <p className="mt-4 text-lg font-medium leading-snug text-white/95">{reason}</p>

        <p className="mt-3 border-t border-white/20 pt-2.5 text-xs font-semibold text-white/85">
          {lang === 'hi'
            ? 'यह सलाह है, पक्का फ़ैसला नहीं। शक हो तो 1930 पर बात करें।'
            : 'This is guidance, not a final verdict. If unsure, call 1930.'}
        </p>
      </div>

      {/* A5: Three Safe Actions */}
      {analysis.verdict !== 'no_clear_signs' && (
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-lg font-extrabold text-red-900">
              {lang === 'hi' ? 'अभी ये 3 काम करें:' : 'Do these 3 safe actions now:'}
            </h3>
            <button
              onClick={() =>
                speakText(
                  lang === 'hi'
                    ? 'अभी कॉल काटें। कोई पैसे न भेजें। किसी को OTP या PIN न बताएं।'
                    : 'Hang up now. Do not send money. Never share OTP or PIN.',
                  lang
                )
              }
              className="flex items-center gap-1 rounded-xl bg-red-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              <Volume2 className="h-4 w-4" />
              {lang === 'hi' ? 'सुनें' : 'Listen'}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="flex items-center gap-2 rounded-xl bg-white p-3 font-bold text-red-900 shadow-xs">
              <PhoneOff className="h-5 w-5 shrink-0 text-red-700" />
              <span>{lang === 'hi' ? '1. कॉल काटें' : '1. Hang up'}</span>
            </div>
            <div className="rounded-xl bg-white p-3 font-bold text-red-900 shadow-xs">
              {lang === 'hi' ? '2. पैसे न भेजें' : '2. Do not pay'}
            </div>
            <div className="rounded-xl bg-white p-3 font-bold text-red-900 shadow-xs">
              {lang === 'hi' ? '3. OTP/PIN न बताएं' : '3. Never share OTP/PIN'}
            </div>
          </div>
        </div>
      )}

      {/* B2: Scam Script Tracker + Next Prediction */}
      {analysis.reachedStages.length > 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="mb-3 text-sm font-bold text-stone-700">
            {lang === 'hi'
              ? 'कॉलर धोखे की स्क्रिप्ट में कहाँ है:'
              : 'Where the caller is in the scam script:'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SCRIPT_STAGES.map((st) => {
              const active = analysis.reachedStages.includes(st.id);
              const isCurrent = analysis.currentStage === st.id;
              return (
                <span
                  key={st.id}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                    isCurrent
                      ? 'bg-red-700 text-white ring-2 ring-red-300'
                      : active
                      ? 'bg-red-100 text-red-900'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  {lang === 'hi' ? st.labelHi : st.labelEn}
                </span>
              );
            })}
          </div>
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-950 ring-1 ring-amber-200">
            {lang === 'hi' ? analysis.nextPredictionHi : analysis.nextPredictionEn}
          </div>
        </div>
      )}

      {/* A4: Why Ruko Thinks So */}
      <HighlightedTranscript
        transcript={analysis.maskedTranscript}
        flags={analysis.flags}
        lang={lang}
      />
      {onEditTranscript && (
        <div className="flex justify-end">
          <button
            onClick={onEditTranscript}
            className="text-xs font-bold text-stone-500 underline hover:text-stone-900"
          >
            {lang === 'hi' ? 'गलत सुना? यहाँ सुधारें' : 'Heard wrong? Edit text'}
          </button>
        </div>
      )}

      {/* B3: Say-This Lines (रुको बोल) */}
      {analysis.verdict !== 'no_clear_signs' && (
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <h3 className="mb-3 text-base font-extrabold text-stone-900">
            {lang === 'hi'
              ? 'कॉलर को यह बोलकर सुनाएं (रुको बोल):'
              : 'Say-This Lines (Tap to play aloud):'}
          </h3>
          <div className="space-y-2.5">
            {sayLines.map((line) => {
              const hiText = gender === 'male' ? line.maleHi : line.femaleHi;
              return (
                <button
                  key={line.id}
                  onClick={() => speakText(hiText, 'hi')}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-stone-200 bg-stone-50 p-4 text-left transition hover:border-red-400 hover:bg-red-50/40"
                >
                  <div>
                    <div className="text-lg font-extrabold text-stone-900">{hiText}</div>
                    {lang === 'en' && (
                      <div className="mt-1 text-sm font-medium text-stone-600">{line.en}</div>
                    )}
                  </div>
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-700 text-white">
                    <Volume2 className="h-6 w-6" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* A6: "Did you send money?" Gate */}
      <div className="rounded-3xl border-2 border-stone-900 bg-stone-900 p-6 text-white shadow-md">
        <h3 className="text-center text-2xl font-extrabold">
          {lang === 'hi' ? 'क्या आपने पैसे भेजे?' : 'Did you send any money?'}
        </h3>
        <p className="mt-1 text-center text-sm text-stone-300">
          {lang === 'hi'
            ? 'या किसी को OTP/PIN बताया?'
            : 'Or did you share an OTP/PIN or install an app?'}
        </p>
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            onClick={() => onMoneyGate(true)}
            className="min-h-[60px] rounded-2xl bg-red-600 px-6 py-4 text-lg font-extrabold text-white hover:bg-red-500"
          >
            {lang === 'hi' ? 'हाँ, पैसे भेजे हैं (1930)' : 'Yes, money was sent (1930)'}
          </button>
          <button
            onClick={() => onMoneyGate(false)}
            className="min-h-[60px] rounded-2xl bg-emerald-600 px-6 py-4 text-lg font-extrabold text-white hover:bg-emerald-500"
          >
            {lang === 'hi' ? 'नहीं, पैसे नहीं भेजे' : 'No, no money sent'}
          </button>
        </div>
      </div>
    </div>
  );
}
