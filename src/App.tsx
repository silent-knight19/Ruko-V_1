import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Info,
  Keyboard,
  Mic,
  PlayCircle,
  Radio,
  RotateCcw,
  Shield,
  Square,
  Volume2,
} from 'lucide-react';
import { ActionPaths } from './components/ActionPaths';
import { LiveGuardian } from './components/LiveGuardian';
import { TopBar } from './components/TopBar';
import { VerdictAndActions } from './components/VerdictAndActions';
import { DEMO_SCENARIOS } from './data/playbooks';
import { analyzeTranscript, maskSensitiveInfo } from './engine/scamEngine';
import type {
  AnalysisResult,
  AppScreen,
  EvidenceKitData,
  Gender,
  Language,
  TrustedContact,
  TtsProvider,
} from './types';
import { VoiceListener, isSttSupported } from './voice/sttService';
import {
  setTtsProvider,
  speakText,
  stopSpeaking,
  subscribeTtsStatus,
  type TtsStatus,
} from './voice/ttsService';

const EMPTY_EVIDENCE: EvidenceKitData = {
  callTime: '',
  callerNumber: '',
  claimedIdentity: '',
  amountLost: '',
  receivingUpiOrAccount: '',
  transactionRef: '',
  ackNumber: '',
};

export function App() {
  const [lang, setLang] = useState<Language>('hi');
  const [gender, setGender] = useState<Gender>('male');
  const [screen, setScreen] = useState<AppScreen>('home');
  const [ttsStatus, setTtsStatus] = useState<TtsStatus>({
    provider: 'webspeech',
    kokoroState: 'idle',
    isSpeaking: false,
  });

  const [transcript, setTranscript] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [sttError, setSttError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [showTypingBox, setShowTypingBox] = useState(false);

  const [trustedContact, setTrustedContact] = useState<TrustedContact>(() => {
    try {
      const saved = localStorage.getItem('ruko_trusted_contact');
      return saved ? (JSON.parse(saved) as TrustedContact) : { name: '', phone: '' };
    } catch {
      return { name: '', phone: '' };
    }
  });

  const [evidence, setEvidence] = useState<EvidenceKitData>(EMPTY_EVIDENCE);

  const listenerRef = useRef<VoiceListener | null>(null);

  useEffect(() => {
    return subscribeTtsStatus(setTtsStatus);
  }, []);

  useEffect(() => {
    return () => {
      listenerRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const handleSaveContact = (c: TrustedContact) => {
    setTrustedContact(c);
    try {
      localStorage.setItem('ruko_trusted_contact', JSON.stringify(c));
    } catch {
      // Ignore storage errors
    }
  };

  const handleClearAll = () => {
    listenerRef.current?.stop();
    stopSpeaking();
    setTranscript('');
    setAnalysis(null);
    setSttError(null);
    setRetryCount(0);
    setShowTypingBox(false);
    setEvidence(EMPTY_EVIDENCE);
    setScreen('home');
  };

  const startQuickCheck = () => {
    stopSpeaking();
    setSttError(null);

    if (!isSttSupported()) {
      setShowTypingBox(true);
      setSttError(
        lang === 'hi'
          ? 'इस ब्राउज़र में माइक उपलब्ध नहीं है। कृपया लिखकर बताएं या उदाहरण चुनें।'
          : 'Voice input is not supported in this browser. Please type or pick an example.'
      );
      setScreen('confirm');
      return;
    }

    setTranscript('');
    setScreen('listening');

    const listener = new VoiceListener();
    listenerRef.current = listener;
    let latestText = '';

    listener.start(
      { lang: 'hi-IN', continuous: true, silenceMs: 2500, maxMs: 30000 },
      {
        onTranscript: (text) => {
          latestText = text;
          setTranscript(text);
        },
        onEnd: () => {
          if (!latestText.trim()) {
            const nextRetry = retryCount + 1;
            setRetryCount(nextRetry);
            if (nextRetry >= 2) {
              setShowTypingBox(true);
            }
            setSttError(
              lang === 'hi'
                ? 'आवाज़ नहीं आई। कृपया दोबारा बोलें या लिखकर बताएं।'
                : 'Nothing was heard. Please try again or type below.'
            );
            setScreen('confirm');
          } else {
            setScreen('confirm');
          }
        },
        onError: (code) => {
          if (code === 'mic_blocked' || code === 'unsupported') {
            setShowTypingBox(true);
            setSttError(
              lang === 'hi'
                ? 'माइक बंद है। नीचे लिखकर बताएं या उदाहरण चुनें।'
                : 'Microphone is blocked. Type what happened or choose an example.'
            );
          } else {
            setSttError(
              lang === 'hi'
                ? 'आवाज़ साफ़ नहीं आई, कृपया जांचें या दोबारा बोलें।'
                : 'Audio was unclear. Please check or edit the text below.'
            );
          }
          setScreen('confirm');
        },
      }
    );
  };

  const stopListeningEarly = () => {
    listenerRef.current?.stop();
  };

  const runAnalysis = (inputText: string) => {
    const result = analyzeTranscript(inputText);
    setAnalysis(result);
    setEvidence((prev) => ({
      ...prev,
      callTime: prev.callTime || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      claimedIdentity: prev.claimedIdentity || (result.playbookId ? result.playbookId.replace('_', ' ') : ''),
    }));
    setScreen('verdict');

    const spokenVerdict =
      result.verdict === 'very_likely_scam'
        ? lang === 'hi'
          ? 'रुको! यह बहुत ज़्यादा धोखा लग रहा है। अभी कॉल काटें और पैसे न भेजें।'
          : 'Stop! This looks very likely to be a scam. Hang up and do not pay.'
        : result.verdict === 'be_careful'
        ? lang === 'hi'
          ? 'सावधान रहें। इसमें संदिग्ध बातें हैं। परिवार से पूछे बिना कुछ न करें।'
          : 'Be careful. Suspicious signs were found. Check with family first.'
        : lang === 'hi'
        ? 'कोई साफ संकेत नहीं मिला, पर यह सुरक्षा की गारंटी नहीं है। शक हो तो 1930 पर बात करें।'
        : 'No clear signs found, but this is not a guarantee. If unsure, call 1930.';

    void speakText(spokenVerdict, lang);
  };

  const { maskedText, hadSensitiveData } = maskSensitiveInfo(transcript);

  return (
    <div className="min-h-screen bg-stone-50 pb-14">
      <TopBar
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'hi' ? 'en' : 'hi'))}
        gender={gender}
        onToggleGender={() => setGender((g) => (g === 'male' ? 'female' : 'male'))}
        ttsStatus={ttsStatus}
        onSelectTts={(p: TtsProvider) => setTtsProvider(p)}
        onClearAll={handleClearAll}
        onGoHome={() => {
          listenerRef.current?.stop();
          stopSpeaking();
          setScreen('home');
        }}
      />

      <main className="mx-auto max-w-2xl px-4 pt-6">
        {/* HOME SCREEN */}
        {screen === 'home' && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-sm">
              <h1 className="text-2xl font-extrabold text-stone-900 sm:text-3xl">
                {lang === 'hi'
                  ? 'कॉल पर जो हुआ, बोलकर बताएं'
                  : 'Tell Ruko what happened on the call'}
              </h1>
              <p className="mt-2 text-base font-medium text-stone-600">
                {lang === 'hi'
                  ? 'हिंदी, हिंग्लिश या अंग्रेज़ी — बस माइक दबाएं और बोलें।'
                  : 'Hindi, Hinglish, or English — tap the mic and speak.'}
              </p>

              {/* A1: One Giant Primary Mic Button */}
              <div className="mt-7 flex justify-center">
                <button
                  onClick={startQuickCheck}
                  className="group relative flex h-44 w-44 flex-col items-center justify-center rounded-full bg-red-700 text-white shadow-xl transition hover:bg-red-600 active:scale-95"
                >
                  <span className="animate-pulse-ring absolute inset-0 rounded-full bg-red-500" />
                  <Mic className="relative h-14 w-14" />
                  <span className="relative mt-2 text-2xl font-extrabold">
                    {lang === 'hi' ? 'बोलिए' : 'Speak'}
                  </span>
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => {
                    setShowTypingBox(true);
                    setScreen('confirm');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-4 py-2.5 text-sm font-bold text-stone-700 hover:bg-stone-100"
                >
                  <Keyboard className="h-4 w-4" />
                  {lang === 'hi' ? 'लिखकर जांचें' : 'Type instead'}
                </button>

                <button
                  onClick={() =>
                    speakText(
                      lang === 'hi'
                        ? 'नमस्ते, मैं रुको हूँ। लाल बटन दबाएं और बताएं कि कॉलर ने आपसे क्या कहा।'
                        : 'Hello, I am Ruko. Tap the red button and tell me what the caller said.',
                      lang
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-4 py-2.5 text-sm font-bold text-stone-700 hover:bg-stone-100"
                >
                  <Volume2 className="h-4 w-4" />
                  {lang === 'hi' ? 'आवाज़ टेस्ट करें' : 'Test Voice'}
                </button>
              </div>
            </div>

            {/* B1: Live Guardian Entry */}
            <button
              onClick={() => setScreen('live_guardian')}
              className="flex min-h-[68px] w-full items-center justify-between rounded-3xl border-2 border-stone-900 bg-stone-900 px-6 py-4 text-left text-white shadow-md hover:bg-stone-800"
            >
              <div className="flex items-center gap-3">
                <Radio className="h-7 w-7 text-red-400" />
                <div>
                  <div className="text-lg font-extrabold">
                    {lang === 'hi' ? 'Ruko, साथ रहिए (Live Guardian)' : 'Live Guardian (During a Call)'}
                  </div>
                  <div className="text-xs font-medium text-stone-300">
                    {lang === 'hi'
                      ? 'कॉल को स्पीकर पर डालें — Ruko लाइव सुनेगा और रोकेगा'
                      : 'Put call on speaker — Ruko listens live and interrupts'}
                  </div>
                </div>
              </div>
              <span className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-extrabold">
                LIVE
              </span>
            </button>

            {/* A11: 8 Demo Scenarios */}
            <div className="rounded-3xl border border-stone-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-stone-900">
                  {lang === 'hi'
                    ? 'उदाहरण आज़माएं (बिना माइक के डेमो)'
                    : 'Try an Example (No Mic Needed)'}
                </h2>
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-bold text-stone-600">
                  {lang === 'hi' ? 'केवल उदाहरण' : 'Demo Examples'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEMO_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    onClick={() => {
                      setTranscript(sc.fullTranscript);
                      runAnalysis(sc.fullTranscript);
                    }}
                    className={`flex items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                      sc.isScam
                        ? 'border-red-200 bg-red-50/50 hover:bg-red-50'
                        : 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-extrabold text-stone-900">
                        {lang === 'hi' ? sc.titleHi : sc.titleEn}
                      </div>
                      <div className="text-xs font-medium text-stone-500">
                        {lang === 'hi' ? sc.callerLabelHi : sc.callerLabelEn}
                      </div>
                    </div>
                    <PlayCircle
                      className={`h-5 w-5 shrink-0 ${
                        sc.isScam ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => setScreen('privacy')}
              className="flex w-full items-center justify-center gap-2 py-2 text-xs font-bold text-stone-500 hover:text-stone-800"
            >
              <Info className="h-4 w-4" />
              {lang === 'hi'
                ? 'Ruko कैसे काम करता है और गोपनीयता नियम'
                : 'How Ruko works & Privacy guarantee'}
            </button>
          </div>
        )}

        {/* LISTENING SCREEN (A1) */}
        {screen === 'listening' && (
          <div className="rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-red-100 text-red-700">
              <Mic className="h-12 w-12 animate-pulse" />
            </div>
            <h2 className="mt-4 text-2xl font-extrabold text-stone-900">
              {lang === 'hi' ? 'Ruko सुन रहा है...' : 'Ruko is listening...'}
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              {lang === 'hi'
                ? 'चुप होने पर अपने आप रुक जाएगा'
                : 'Stops automatically when you pause'}
            </p>

            <div className="mt-5 min-h-[90px] rounded-2xl bg-stone-100 p-4 text-left text-lg font-medium text-stone-900">
              {transcript || (
                <span className="text-stone-400">
                  {lang === 'hi' ? 'बोलिए...' : 'Speak now...'}
                </span>
              )}
            </div>

            <button
              onClick={stopListeningEarly}
              className="mt-6 inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-stone-900 px-8 py-3 text-lg font-extrabold text-white"
            >
              <Square className="h-5 w-5" />
              {lang === 'hi' ? 'सुनना रोकें' : 'Stop'}
            </button>
          </div>
        )}

        {/* CONFIRM & FIX TRANSCRIPT (A2) */}
        {screen === 'confirm' && (
          <div className="space-y-4 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-2xl font-extrabold text-stone-900">
              {lang === 'hi' ? 'क्या मैंने सही सुना?' : 'Did I hear that right?'}
            </h2>

            {sttError && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-950">
                {sttError}
              </div>
            )}

            {hadSensitiveData && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-bold text-red-900">
                {lang === 'hi'
                  ? 'सुरक्षा के लिए OTP/PIN/आधार नंबर छुपा दिया गया है। किसी को न बताएं!'
                  : 'OTP/PIN/Aadhaar numbers are masked for your safety. Never share them!'}
              </div>
            )}

            <textarea
              rows={4}
              value={showTypingBox ? transcript : maskedText}
              onChange={(e) => {
                setShowTypingBox(true);
                setTranscript(e.target.value);
              }}
              placeholder={
                lang === 'hi'
                  ? 'कॉलर ने जो कहा वह यहाँ लिखें या सुधारें...'
                  : 'Type or edit what the caller said...'
              }
              className="w-full rounded-2xl border-2 border-stone-300 p-4 text-lg font-medium text-stone-900 focus:border-red-600 focus:outline-none"
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                onClick={() => runAnalysis(transcript)}
                disabled={!transcript.trim()}
                className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl bg-red-700 px-6 py-4 text-lg font-extrabold text-white hover:bg-red-600 disabled:opacity-40"
              >
                <Check className="h-6 w-6" />
                {lang === 'hi' ? 'हाँ, जांचें' : 'Yes, Check Now'}
              </button>

              <button
                onClick={startQuickCheck}
                className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl border-2 border-stone-300 bg-white px-6 py-4 text-lg font-extrabold text-stone-800 hover:bg-stone-100"
              >
                <RotateCcw className="h-5 w-5" />
                {lang === 'hi' ? 'दोबारा बोलें' : 'Speak Again'}
              </button>
            </div>
          </div>
        )}

        {/* VERDICT SCREEN */}
        {screen === 'verdict' && analysis && (
          <VerdictAndActions
            analysis={analysis}
            lang={lang}
            gender={gender}
            onMoneyGate={(sentMoney) => {
              setScreen(sentMoney ? 'golden_hour' : 'no_loss');
            }}
          />
        )}

        {/* LIVE GUARDIAN SCREEN (B1) */}
        {screen === 'live_guardian' && (
          <LiveGuardian
            lang={lang}
            gender={gender}
            onFinishToVerdict={(finalText, res) => {
              setTranscript(finalText);
              setAnalysis(res);
              setScreen('verdict');
            }}
            onCancel={() => setScreen('home')}
          />
        )}

        {/* NO-LOSS / GOLDEN HOUR / FAMILY LOOP */}
        {(screen === 'no_loss' || screen === 'golden_hour' || screen === 'family_loop') && (
          <ActionPaths
            mode={
              screen === 'no_loss'
                ? 'no_loss'
                : screen === 'golden_hour'
                ? 'golden_hour'
                : 'family'
            }
            lang={lang}
            scamSummary={
              analysis?.playbookId
                ? analysis.playbookId.replace('_', ' ')
                : lang === 'hi'
                ? 'संदिग्ध कॉल'
                : 'Suspected Scam'
            }
            trustedContact={trustedContact}
            onSaveContact={handleSaveContact}
            evidence={evidence}
            onUpdateEvidence={setEvidence}
            onOpenFamily={() => setScreen('family_loop')}
            onBackToVerdict={() => setScreen(analysis ? 'verdict' : 'home')}
          />
        )}

        {/* PRIVACY & HOW IT WORKS (Screen 13) */}
        {screen === 'privacy' && (
          <div className="space-y-4 rounded-3xl border border-stone-200 bg-white p-6">
            <div className="flex items-center gap-2 text-stone-900">
              <Shield className="h-7 w-7 text-red-700" />
              <h2 className="text-xl font-extrabold">
                {lang === 'hi' ? 'गोपनीयता और Ruko के नियम' : 'Privacy & How Ruko Works'}
              </h2>
            </div>
            <ul className="space-y-2 text-sm font-medium text-stone-700">
              <li>• {lang === 'hi' ? 'कोई अकाउंट या लॉगिन नहीं।' : 'No account or login required.'}</li>
              <li>• {lang === 'hi' ? 'कोई ऑडियो रिकॉर्ड या सेव नहीं होता।' : 'No audio is ever recorded or stored.'}</li>
              <li>• {lang === 'hi' ? 'OTP, PIN और आधार नंबर अपने आप छुपा दिए जाते हैं।' : 'OTPs, PINs, and Aadhaar numbers are masked automatically.'}</li>
              <li>• {lang === 'hi' ? 'यह केवल सलाह है, 1930 का विकल्प नहीं।' : 'Guidance only — never a replacement for 1930.'}</li>
              <li>• {lang === 'hi' ? 'TTS तुलना: ऊपर दिए बटन से Web Speech API और Kokoro TTS दोनों टेस्ट कर सकते हैं।' : 'TTS Testbed: Switch between Web Speech API and Kokoro TTS in the top bar.'}</li>
            </ul>
            <button
              onClick={() => setScreen('home')}
              className="w-full rounded-2xl bg-stone-900 py-3 font-extrabold text-white"
            >
              {lang === 'hi' ? '← होम पर जाएं' : '← Back Home'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
