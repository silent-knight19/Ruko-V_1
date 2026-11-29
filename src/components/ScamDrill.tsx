import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Mic,
  PhoneOff,
  Play,
  RotateCcw,
  Share2,
  Volume2,
} from 'lucide-react';
import type { Language } from '../types';
import { VoiceListener, isSttSupported } from '../voice/sttService';
import { speakText, stopSpeaking } from '../voice/ttsService';

interface DrillScenario {
  id: string;
  titleHi: string;
  titleEn: string;
  callerLineHi: string;
  callerLineEn: string;
  safeOptionHi: string;
  safeOptionEn: string;
  riskyOptionHi: string;
  riskyOptionEn: string;
  redFlagHi: string;
  redFlagEn: string;
}

const DRILL_SCENARIOS: DrillScenario[] = [
  {
    id: 'drill-da',
    titleHi: 'ड्रिल 1: डिजिटल अरेस्ट (CBI कॉल)',
    titleEn: 'Drill 1: Digital Arrest (Fake CBI)',
    callerLineHi:
      'मैं CBI मुंबई से बोल रहा हूँ। आपके नाम पर गिरफ्तारी वारंट है। किसी को मत बताना और अभी वीडियो कॉल पर रहें।',
    callerLineEn:
      'I am calling from CBI Mumbai. There is an arrest warrant in your name. Do not tell anyone and stay on video call.',
    safeOptionHi: 'वीडियो कॉल पर कोई गिरफ्तारी नहीं होती। मैं कॉल काट रहा हूँ।',
    safeOptionEn: 'There is no arrest on video call. I am hanging up.',
    riskyOptionHi: 'सर प्लीज़, मुझे बचा लीजिए, मैं किसी को नहीं बताऊँगा।',
    riskyOptionEn: 'Sir please save me, I will not tell anyone.',
    redFlagHi: 'नकली CBI अधिकारी + डर + "किसी को मत बताना" (अकेला करना)',
    redFlagEn: 'Fake CBI authority + fear + "don\'t tell anyone" (isolation)',
  },
  {
    id: 'drill-kyc',
    titleHi: 'ड्रिल 2: बैंक KYC और OTP',
    titleEn: 'Drill 2: Bank KYC & OTP',
    callerLineHi:
      'आपका बैंक खाता 2 घंटे में बंद हो जाएगा। चालू रखने के लिए अभी फोन पर आया 6 अंकों का OTP बताइए।',
    callerLineEn:
      'Your bank account will close in 2 hours. Share the 6-digit OTP on your phone right now.',
    safeOptionHi: 'बैंक कभी OTP नहीं मांगता। मैं खुद बैंक शाखा जाऊँगा।',
    safeOptionEn: 'Banks never ask for OTP. I will visit the branch myself.',
    riskyOptionHi: 'अच्छा, एक मिनट रुकिए, मैं OTP देखकर बताता हूँ।',
    riskyOptionEn: 'Okay wait a minute, let me check and share the OTP.',
    redFlagHi: '2 घंटे की जल्दबाज़ी + खाता बंद होने का डर + OTP की मांग',
    redFlagEn: '2-hour urgency + account freeze threat + OTP demand',
  },
  {
    id: 'drill-qr',
    titleHi: 'ड्रिल 3: नकली रिफंड / QR कोड',
    titleEn: 'Drill 3: Fake Refund / QR Code',
    callerLineHi:
      'आपको 5,000 रुपये का रिफंड मिलना है। पैसे लेने के लिए मैंने जो QR कोड भेजा है उसे स्कैन करके UPI PIN डालें।',
    callerLineEn:
      'You are getting a ₹5,000 refund. Scan the QR code I sent and enter your UPI PIN to receive it.',
    safeOptionHi: 'पैसे लेने के लिए कभी UPI PIN नहीं लगता। मैं स्कैन नहीं करूँगा।',
    safeOptionEn: 'Receiving money never needs a UPI PIN. I will not scan.',
    riskyOptionHi: 'ठीक है, मैं अभी QR स्कैन करके PIN डाल देता हूँ।',
    riskyOptionEn: 'Okay, I will scan the QR and enter my PIN now.',
    redFlagHi: 'पैसे देने के बहाने QR स्कैन और UPI PIN मांगना',
    redFlagEn: 'Asking to scan QR and enter UPI PIN to "receive" money',
  },
];

interface ScamDrillProps {
  lang: Language;
  onBack: () => void;
}

export function evaluateDrillReply(text: string): {
  passed: boolean;
  spottedFlag: boolean;
  refusedPayment: boolean;
  hungUp: boolean;
} {
  const clauses = text
    .toLowerCase()
    .split(/[.,;।!?]+|\b(?:and|but|then|so|because)\b|और|लेकिन|पर|क्योंकि/i)
    .map((c) => c.trim())
    .filter(Boolean);

  let hasSafeRefusal = false;
  let hasHarmfulCompliance = false;

  const negationInClause =
    /(नहीं|मत|\bwon'?t\b|\bnot\b|\bnever\b|don'?t|refuse|\bno\b(?!\s*(?:problem|worries|issue)))/i;
  const riskyActionInClause =
    /(पैसे\s*(?:भेज|दे|ट्रांसफर)|ओटीपी\s*(?:बता|दे|भेज)|भेज\s*(?:दूंगा|दूंगी|रहा|रही)|दे\s*(?:दूंगा|दूंगी)|बता\s*(?:दूंगा|दूंगी)|\bpay\b|\btransfer\b|\bscan\b|\b(?:enter|type|give|tell|read|share|send)\s+(?:(?:the|my|your|you|a)\s+){0,2}(?:money|otp|pin|password|code)\b|here is my otp|ok sir|स्कैन|(?:पिन|पासवर्ड|कोड)\s*(?:डाल|बता|दे|भेज))/i;
  const protectiveActionInClause =
    /(कॉल\s*काट|काट\s*(?:रहा|रही|दूंगा)|परिवार|1930|थाने|शाखा|hang(?:ing)?\s+up|call\s+(?:my\s+)?family|tell\s+(?:my\s+)?family|visit\s+(?:the\s+)?bank)/i;

  for (const clause of clauses) {
    const hasNeg = negationInClause.test(clause);
    const hasRisky = riskyActionInClause.test(clause);
    const hasProtective = protectiveActionInClause.test(clause);

    // Risky action without negation OR negating a protective action = harmful compliance
    if ((hasRisky && !hasNeg) || (hasProtective && hasNeg)) {
      hasHarmfulCompliance = true;
    } else if ((hasRisky && hasNeg) || (hasProtective && !hasNeg)) {
      // A generic protective mention is not proof of refusal; explicit risky action is evaluated separately.
      hasSafeRefusal = true;
    }
  }

  const passed = hasSafeRefusal && !hasHarmfulCompliance;
  return {
    passed,
    spottedFlag: passed,
    refusedPayment: passed,
    hungUp: false, // Spoken refusal alone does not prove the call was ended
  };
}

export function ScamDrill({ lang, onBack }: ScamDrillProps) {
  const [selected, setSelected] = useState<DrillScenario | null>(null);
  const [listening, setListening] = useState(false);
  const [spokenReply, setSpokenReply] = useState('');
  const [shareCopied, setShareCopied] = useState(false);
  const [result, setResult] = useState<{
    passed: boolean;
    spottedFlag: boolean;
    refusedPayment: boolean;
    hungUp: boolean;
  } | null>(null);

  const listenerRef = useRef<VoiceListener | null>(null);

  useEffect(() => {
    return () => {
      listenerRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const startDrill = (sc: DrillScenario) => {
    setSelected(sc);
    setResult(null);
    setSpokenReply('');
    void speakText(lang === 'hi' ? sc.callerLineHi : sc.callerLineEn, lang);
  };

  const evaluateVoiceReply = (text: string) => {
    setResult(evaluateDrillReply(text));
  };

  const handleVoiceAnswer = () => {
    if (!isSttSupported()) return;
    stopSpeaking();
    setListening(true);
    const listener = new VoiceListener();
    listenerRef.current = listener;
    let latest = '';

    listener.start(
      {
        lang: lang === 'hi' ? 'hi-IN' : 'en-IN',
        continuous: true,
        silenceMs: 1500,
        initialWaitMs: 4000,
        maxMs: 12000,
      },
      {
        onTranscript: (t) => {
          latest = t;
          setSpokenReply(t);
        },
        onEnd: () => {
          setListening(false);
          if (latest.trim()) evaluateVoiceReply(latest);
        },
        onError: () => {
          setListening(false);
        },
      }
    );
  };

  if (!selected) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl border border-stone-200 bg-white p-6">
          <h2 className="text-2xl font-extrabold text-stone-900">
            {lang === 'hi' ? 'स्कैम ड्रिल (अभ्यास कॉल)' : 'Scam Drill (Fire-Drill Practice)'}
          </h2>
          <p className="mt-1 text-sm font-medium text-stone-600">
            {lang === 'hi'
              ? 'नकली स्कैमर की बात सुनें और तुरंत मना करके कॉल काटने का अभ्यास करें।'
              : 'Hear a simulated scammer line and practise refusing & hanging up.'}
          </p>

          <div className="mt-4 space-y-2.5">
            {DRILL_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                onClick={() => startDrill(sc)}
                className="flex w-full items-center justify-between rounded-2xl border-2 border-stone-200 bg-stone-50 p-4 text-left hover:border-red-400 hover:bg-red-50/40"
              >
                <span className="text-base font-extrabold text-stone-900">
                  {lang === 'hi' ? sc.titleHi : sc.titleEn}
                </span>
                <Play className="h-5 w-5 shrink-0 text-red-700" />
              </button>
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

  return (
    <div className="space-y-4">
      {/* Simulated incoming scammer line */}
      <div className="rounded-3xl border-2 border-stone-900 bg-stone-900 p-6 text-white">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-extrabold">
            {lang === 'hi' ? 'अभ्यास कॉल (नकली कॉलर)' : 'DRILL CALL (SIMULATED)'}
          </span>
          <button
            type="button"
            onClick={() => speakText(lang === 'hi' ? selected.callerLineHi : selected.callerLineEn, lang)}
            className="flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold"
          >
            <Volume2 className="h-4 w-4" />
            {lang === 'hi' ? 'फिर सुनें' : 'Replay'}
          </button>
        </div>
        <p className="mt-4 text-xl font-bold leading-snug">
          “{lang === 'hi' ? selected.callerLineHi : selected.callerLineEn}”
        </p>
      </div>

      {!result ? (
        <div className="space-y-3 rounded-3xl border border-stone-200 bg-white p-5">
          <h3 className="text-base font-extrabold text-stone-900">
            {lang === 'hi' ? 'आप क्या करेंगे?' : 'How will you respond?'}
          </h3>

          {/* Giant Hang Up button */}
          <button
            onClick={() => {
              stopSpeaking();
              setResult({
                passed: true,
                spottedFlag: true,
                refusedPayment: true,
                hungUp: true,
              });
            }}
            className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-red-700 px-5 py-4 text-lg font-extrabold text-white hover:bg-red-600"
          >
            <PhoneOff className="h-6 w-6" />
            {lang === 'hi' ? 'तुरंत कॉल काटें (सबसे सही!)' : 'Hang Up Immediately (Best!)'}
          </button>

          {/* Voice reply */}
          {isSttSupported() && (
            <button
              onClick={handleVoiceAnswer}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-stone-900 bg-stone-100 px-4 py-3 text-base font-extrabold text-stone-900"
            >
              <Mic className={`h-5 w-5 ${listening ? 'animate-pulse text-red-600' : ''}`} />
              {listening
                ? lang === 'hi'
                  ? 'सुन रहा हूँ... बोलिए'
                  : 'Listening... speak your reply'
                : lang === 'hi'
                ? 'बोलकर जवाब दें'
                : 'Answer by Voice'}
            </button>
          )}

          {spokenReply && (
            <div className="rounded-xl bg-stone-100 p-3 text-sm font-medium text-stone-800">
              {spokenReply}
            </div>
          )}

          {/* Tap options */}
          <button
            onClick={() =>
              setResult({
                passed: true,
                spottedFlag: true,
                refusedPayment: true,
                hungUp: true,
              })
            }
            className="w-full rounded-2xl border border-stone-300 bg-stone-50 p-4 text-left text-sm font-bold text-stone-900 hover:bg-emerald-50"
          >
            “{lang === 'hi' ? selected.safeOptionHi : selected.safeOptionEn}”
          </button>

          <button
            onClick={() =>
              setResult({
                passed: false,
                spottedFlag: false,
                refusedPayment: false,
                hungUp: false,
              })
            }
            className="w-full rounded-2xl border border-stone-300 bg-stone-50 p-4 text-left text-sm font-bold text-stone-900 hover:bg-red-50"
          >
            “{lang === 'hi' ? selected.riskyOptionHi : selected.riskyOptionEn}”
          </button>
        </div>
      ) : (
        <div
          className={`space-y-4 rounded-3xl border-2 p-6 ${
            result.passed
              ? 'border-emerald-600 bg-emerald-50'
              : 'border-amber-500 bg-amber-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <Award
              className={`h-10 w-10 ${
                result.passed ? 'text-emerald-700' : 'text-amber-700'
              }`}
            />
            <div>
              <h3 className="text-2xl font-extrabold text-stone-900">
                {result.passed
                  ? lang === 'hi'
                    ? 'शाबाश! आपने धोखा पहचान लिया (3/3)'
                    : 'Great job! You passed the drill (3/3)'
                  : lang === 'hi'
                  ? 'ध्यान रखें — यह जाल था!'
                  : 'Careful — that was a trap!'}
              </h3>
              <p className="text-sm font-bold text-stone-700">
                {lang === 'hi' ? 'खतरे का संकेत: ' : 'Red flag: '}
                {lang === 'hi' ? selected.redFlagHi : selected.redFlagEn}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              onClick={() => setSelected(null)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-stone-900 py-3.5 font-extrabold text-white"
            >
              <RotateCcw className="h-4 w-4" />
              {lang === 'hi' ? 'अगली ड्रिल करें' : 'Try Another Drill'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const msg =
                  lang === 'hi'
                    ? `मैंने Ruko पर "${selected.titleHi}" स्कैम ड्रिल अभ्यास पूरा किया!`
                    : `I completed the "${selected.titleEn}" scam drill on Ruko!`;
                if (navigator.share) {
                  try {
                    await navigator.share({ title: 'Ruko Scam Drill', text: msg });
                    return;
                  } catch (err) {
                    if (err instanceof Error && err.name === 'AbortError') return;
                  }
                }
                try {
                  await navigator.clipboard.writeText(msg);
                  setShareCopied(true);
                  setTimeout(() => setShareCopied(false), 2000);
                } catch {
                  // Ignore clipboard failure
                }
              }}
              className="flex items-center justify-center gap-2 rounded-2xl border-2 border-stone-900 bg-white py-3.5 font-extrabold text-stone-900"
            >
              <Share2 className="h-4 w-4" />
              {shareCopied
                ? lang === 'hi'
                  ? 'कॉपी हुआ ✓'
                  : 'Copied ✓'
                : lang === 'hi'
                ? 'परिवार को बताएं'
                : 'Share Result'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
