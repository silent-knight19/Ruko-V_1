import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  FileWarning,
  HeartHandshake,
  Info,
  Keyboard,
  MessageSquareWarning,
  Mic,
  PlayCircle,
  Radar,
  Radio,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Square,
  Store,
  Volume2,
} from 'lucide-react';
import { ActionPaths } from './components/ActionPaths';
import { BottomNav, type MainTab } from './components/BottomNav';
import { LiveGuardian } from './components/LiveGuardian';
import { MessageCheck, ShopkeeperMode } from './components/MessageAndShopkeeper';
import { CommunityRadar, NoticeAndSafeWord } from './components/NoticeAndRadar';
import { ScamDrill } from './components/ScamDrill';
import { TopBar } from './components/TopBar';
import { VerdictAndActions } from './components/VerdictAndActions';
import { DEMO_SCENARIOS } from './data/playbooks';
import { analyzeWithAiBrain } from './engine/aiBrain';
import { maskSensitiveInfo } from './engine/scamEngine';
import type {
  AnalysisResult,
  AppScreen,
  EvidenceKitData,
  Gender,
  Language,
  TrustedContact,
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
  const [activeTab, setActiveTab] = useState<MainTab>('check');
  const [screen, setScreen] = useState<AppScreen>('home');
  const [showDemos, setShowDemos] = useState(false);

  const [ttsStatus, setTtsStatus] = useState<TtsStatus>({
    provider: 'auto',
    lastUsedEngine: null,
    kokoroState: 'idle',
    deepgramConfigured: Boolean(import.meta.env.VITE_DEEPGRAM_API_KEY?.trim()),
    isSpeaking: false,
  });

  const [transcript, setTranscript] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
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
  const [safeWord, setSafeWord] = useState<string>(() => {
    try {
      return localStorage.getItem('ruko_safe_word') || '';
    } catch {
      return '';
    }
  });
  const [checksCount, setChecksCount] = useState(0);
  const [scamsBlockedCount, setScamsBlockedCount] = useState(0);

  const listenerRef = useRef<VoiceListener | null>(null);

  useEffect(() => {
    return subscribeTtsStatus(setTtsStatus);
  }, []);

  useEffect(() => {
    return () => {
      listenerRef.current?.abort();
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
    listenerRef.current?.abort();
    stopSpeaking();
    setTranscript('');
    setAnalysis(null);
    setSttError(null);
    setRetryCount(0);
    setShowTypingBox(false);
    setEvidence(EMPTY_EVIDENCE);
    setActiveTab('check');
    setScreen('home');
  };

  const goHome = (tab: MainTab = 'check') => {
    listenerRef.current?.abort();
    stopSpeaking();
    setActiveTab(tab);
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
      { lang: 'hi-IN', continuous: true, silenceMs: 1500, initialWaitMs: 4500, maxMs: 30000 },
      {
        onTranscript: (text) => {
          latestText = text;
          setTranscript(text);
        },
        onEnd: () => {
          const cleaned = latestText.trim();
          const words = cleaned.split(/\s+/).filter(Boolean).length;
          if (!cleaned) {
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
          } else if (words >= 2) {
            // Auto-process smoothly after 1.5s silence straight to Verdict
            setRetryCount(0);
            runAnalysis(cleaned);
          } else {
            setSttError(
              lang === 'hi'
                ? 'कृपया थोड़ा और बताएं या नीचे सुधारें।'
                : 'Please share a bit more or edit below.'
            );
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

  const runAnalysis = async (inputText: string) => {
    setIsAnalyzing(true);
    try {
      const result = await analyzeWithAiBrain(inputText);
      setAnalysis(result);
      setChecksCount((c) => c + 1);
      if (result.verdict !== 'no_clear_signs') {
        setScamsBlockedCount((c) => c + 1);
      }
      setEvidence((prev) => ({
        ...prev,
        callTime:
          prev.callTime ||
          new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        claimedIdentity:
          prev.claimedIdentity || (result.playbookId ? result.playbookId.replace('_', ' ') : ''),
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
    } finally {
      setIsAnalyzing(false);
    }
  };

  const { maskedText, hadSensitiveData } = maskSensitiveInfo(transcript);

  const isSubFlow = screen !== 'home';

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-24">
      <TopBar
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'hi' ? 'en' : 'hi'))}
        onClearAll={handleClearAll}
        onGoHome={() => goHome('check')}
      />

      <main className="mx-auto max-w-xl px-4 pt-5">
        {/* ==================== TAB 1: CHECK (CRISIS-FIRST) ==================== */}
        {screen === 'home' && activeTab === 'check' && (
          <div className="space-y-5">
            {/* Hero Single-Action Card */}
            <div className="rounded-3xl border border-stone-200/90 bg-white p-7 text-center shadow-sm">
              <span className="inline-block rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-red-800">
                {lang === 'hi' ? '100% मुफ्त • बिना लॉगिन • कोई ऑडियो सेव नहीं' : 'Free • No Login • No Audio Stored'}
              </span>
              <h1 className="mt-3 text-2xl font-extrabold leading-snug text-stone-900 sm:text-3xl">
                {lang === 'hi'
                  ? 'कॉल पर क्या हुआ? बोलकर बताएं'
                  : 'What happened on the call?'}
              </h1>
              <p className="mt-1.5 text-sm font-medium text-stone-600">
                {lang === 'hi'
                  ? 'हिंदी, हिंग्लिश या अंग्रेज़ी — बस लाल बटन दबाएं'
                  : 'Speak in Hindi, Hinglish, or English — tap once'}
              </p>

              {/* One Giant Primary Mic Button */}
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

              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  onClick={() => {
                    setShowTypingBox(true);
                    setScreen('confirm');
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-4 py-2 text-sm font-bold text-stone-700 hover:bg-stone-100"
                >
                  <Keyboard className="h-4 w-4" />
                  {lang === 'hi' ? 'लिखकर बताएं' : 'Type instead'}
                </button>
              </div>
            </div>

            {/* Secondary Emergency Action: Live Guardian */}
            <button
              onClick={() => setScreen('live_guardian')}
              className="flex min-h-[72px] w-full items-center justify-between rounded-3xl border-2 border-stone-900 bg-stone-900 px-6 py-4 text-left text-white shadow-md transition hover:bg-stone-800"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-600">
                  <Radio className="h-6 w-6 text-white" />
                </span>
                <div>
                  <div className="text-lg font-extrabold leading-tight">
                    {lang === 'hi' ? 'कॉल अभी चालू है? साथ सुनें' : 'On a call right now? Live Guardian'}
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-stone-300">
                    {lang === 'hi'
                      ? 'स्पीकर ऑन करें — धोखा होते ही Ruko चिल्लाकर रोकेगा'
                      : 'Put call on speaker — Ruko alerts & interrupts live'}
                  </div>
                </div>
              </div>
              <span className="rounded-xl bg-red-600 px-2.5 py-1 text-xs font-extrabold">
                LIVE
              </span>
            </button>

            {/* Progressive Disclosure: Collapsible Demo Scenarios */}
            <div className="rounded-2xl border border-stone-200 bg-white">
              <button
                onClick={() => setShowDemos((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-4 text-left"
              >
                <div>
                  <div className="text-sm font-extrabold text-stone-900">
                    {lang === 'hi'
                      ? 'उदाहरण आज़माएं (बिना माइक के डेमो)'
                      : 'Try a Demo Scenario (No Mic Needed)'}
                  </div>
                  <div className="text-xs font-medium text-stone-500">
                    {lang === 'hi'
                      ? '6 धोखे के उदाहरण + 2 असली कॉल के उदाहरण'
                      : '6 scam playbooks + 2 genuine call examples'}
                  </div>
                </div>
                {showDemos ? (
                  <ChevronUp className="h-5 w-5 text-stone-500" />
                ) : (
                  <ChevronDown className="h-5 w-5 text-stone-500" />
                )}
              </button>

              {showDemos && (
                <div className="grid grid-cols-1 gap-2 border-t border-stone-100 p-4 sm:grid-cols-2">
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
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: TOOLKIT ==================== */}
        {screen === 'home' && activeTab === 'toolkit' && (
          <div className="space-y-4">
            <div className="px-1">
              <h1 className="text-2xl font-extrabold text-stone-900">
                {lang === 'hi' ? 'सुरक्षा टूलकिट' : 'Protection Toolkit'}
              </h1>
              <p className="text-sm font-medium text-stone-600">
                {lang === 'hi'
                  ? 'संदेश, दुकानदार QR, नकली नोटिस और अभ्यास ड्रिल'
                  : 'Check messages, shopkeeper QR, fake notices & practice drills'}
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  screen: 'message_check' as const,
                  icon: MessageSquareWarning,
                  color: 'bg-amber-100 text-amber-800',
                  titleHi: 'SMS / WhatsApp संदेश व लिंक जांचें',
                  titleEn: 'Check SMS / WhatsApp & Links',
                  descHi: 'बिजली बिल कटने या .apk लिंक वाले मैसेज तुरंत जांचें',
                  descEn: 'Paste suspicious texts or shortened/APK links',
                },
                {
                  screen: 'shopkeeper' as const,
                  icon: Store,
                  color: 'bg-stone-200 text-stone-900',
                  titleHi: 'दुकानदार QR / UPI सुरक्षा',
                  titleEn: 'Shopkeeper QR / UPI Shield',
                  descHi: 'पैसे लेने के लिए PIN नहीं लगता — 10 सेकंड में जांचें',
                  descEn: 'Spot fake refund QR & collect-request tricks',
                },
                {
                  screen: 'notice_check' as const,
                  icon: FileWarning,
                  color: 'bg-red-100 text-red-700',
                  titleHi: 'नकली CBI नोटिस व परिवार कोडवर्ड',
                  titleEn: 'Fake Notice & Family Safe-Word',
                  descHi: 'WhatsApp वारंट जांचें और AI आवाज़ क्लोन से बचें',
                  descEn: 'Verify fake warrants & block AI voice-clone scams',
                },
                {
                  screen: 'scam_drill' as const,
                  icon: Award,
                  color: 'bg-emerald-100 text-emerald-800',
                  titleHi: 'स्कैम ड्रिल (अभ्यास कॉल)',
                  titleEn: 'Scam Drill (Fire-Drill Practice)',
                  descHi: 'नकली स्कैमर को मना करके कॉल काटने का अभ्यास करें',
                  descEn: 'Practise spotting red flags and hanging up fast',
                },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.screen}
                    onClick={() => setScreen(tool.screen)}
                    className="flex min-h-[80px] w-full items-center gap-4 rounded-3xl border border-stone-200 bg-white p-5 text-left shadow-xs transition hover:border-stone-400"
                  >
                    <span
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tool.color}`}
                    >
                      <Icon className="h-6 w-6" />
                    </span>
                    <div>
                      <div className="text-base font-extrabold text-stone-900">
                        {lang === 'hi' ? tool.titleHi : tool.titleEn}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-stone-600">
                        {lang === 'hi' ? tool.descHi : tool.descEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: FAMILY & SETTINGS ==================== */}
        {screen === 'home' && activeTab === 'family' && (
          <div className="space-y-4">
            <div className="px-1">
              <h1 className="text-2xl font-extrabold text-stone-900">
                {lang === 'hi' ? 'परिवार और आवाज़ सेटिंग' : 'Family & Voice Settings'}
              </h1>
              <p className="text-sm font-medium text-stone-600">
                {lang === 'hi'
                  ? 'भरोसेमंद संपर्क, कम्युनिटी रडार और TTS इंजन चुनें'
                  : 'Trusted contact, community radar & TTS engine'}
              </p>
            </div>

            <button
              onClick={() => setScreen('family_loop')}
              className="flex min-h-[76px] w-full items-center gap-4 rounded-3xl border-2 border-amber-400 bg-amber-50 p-5 text-left"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-stone-950">
                <HeartHandshake className="h-6 w-6" />
              </span>
              <div>
                <div className="text-base font-extrabold text-stone-900">
                  {lang === 'hi' ? 'परिवार कवच (Parivar Kavach)' : 'Parivar Kavach (Trusted Contact)'}
                </div>
                <div className="mt-0.5 text-xs font-medium text-amber-950">
                  {trustedContact.name
                    ? `${trustedContact.name} (${trustedContact.phone || 'No number'})`
                    : lang === 'hi'
                    ? '1-टैप अलर्ट के लिए परिवार का नंबर जोड़ें'
                    : 'Add a trusted family contact for 1-tap alerts'}
                </div>
              </div>
            </button>

            <button
              onClick={() => setScreen('radar_digest')}
              className="flex min-h-[76px] w-full items-center gap-4 rounded-3xl border border-stone-200 bg-white p-5 text-left shadow-xs"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-700">
                <Radar className="h-6 w-6" />
              </span>
              <div>
                <div className="text-base font-extrabold text-stone-900">
                  {lang === 'hi' ? 'कम्युनिटी रडार और साप्ताहिक रिपोर्ट' : 'Community Radar & Weekly Digest'}
                </div>
                <div className="mt-0.5 text-xs font-medium text-stone-600">
                  {lang === 'hi'
                    ? `${checksCount} जांच • ${scamsBlockedCount} खतरे पकड़े गए`
                    : `${checksCount} checks • ${scamsBlockedCount} scam risks caught`}
                </div>
              </div>
            </button>

            {/* Voice & TTS Settings Card */}
            <div className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-base font-extrabold text-stone-900">
                <SlidersHorizontal className="h-5 w-5 text-stone-700" />
                <span>{lang === 'hi' ? 'आवाज़ और भाषा सेटिंग' : 'Voice & Speech Settings'}</span>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-bold text-stone-500">
                  {lang === 'hi'
                    ? 'बोलने का इंजन (Primary: Deepgram → Fallback: Kokoro → Web):'
                    : 'TTS Engine (Primary: Deepgram → Fallback: Kokoro → Web):'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Auto (Deepgram → Kokoro)' },
                      { id: 'deepgram', label: 'Deepgram Only' },
                      { id: 'kokoro', label: 'Kokoro-82M' },
                      { id: 'webspeech', label: 'Web Speech API' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setTtsProvider(p.id)}
                      className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                        ttsStatus.provider === p.id
                          ? 'border-red-700 bg-red-50 text-red-900'
                          : 'border-stone-200 bg-stone-50 text-stone-700'
                      }`}
                    >
                      {p.label}
                      {p.id === 'kokoro' && ttsStatus.kokoroState === 'loading' && ' …'}
                      {p.id === 'kokoro' && ttsStatus.kokoroState === 'ready' && ' ✓'}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-stone-500">
                  <span>
                    Groq: {import.meta.env.VITE_GROQ_API_KEY ? '✓ Key set' : 'Offline fallback'}
                  </span>
                  <span>•</span>
                  <span>
                    Gemini: {import.meta.env.VITE_GEMINI_API_KEY ? '✓ Key set' : 'Offline fallback'}
                  </span>
                  <span>•</span>
                  <span>
                    Deepgram: {ttsStatus.deepgramConfigured ? '✓ Key set' : 'Kokoro/Web fallback'}
                  </span>
                </div>
                <button
                  onClick={() =>
                    speakText(
                      lang === 'hi'
                        ? 'नमस्ते, मैं रुको हूँ। यह आवाज़ टेस्ट है।'
                        : 'Hello, I am Ruko. This is a voice test.',
                      lang
                    )
                  }
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white"
                >
                  <Volume2 className="h-4 w-4" />
                  {lang === 'hi' ? 'आवाज़ टेस्ट करें' : 'Test Selected Voice'}
                </button>
              </div>

              <div className="border-t border-stone-100 pt-3">
                <div className="mb-1.5 text-xs font-bold text-stone-500">
                  {lang === 'hi' ? 'बोलने का तरीका (Hindi Grammar):' : 'Hindi Grammar Form:'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setGender('male')}
                    className={`min-h-[44px] rounded-xl border-2 text-sm font-bold ${
                      gender === 'male'
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-200 bg-stone-50 text-stone-700'
                    }`}
                  >
                    करूँगा / रहा हूँ
                  </button>
                  <button
                    onClick={() => setGender('female')}
                    className={`min-h-[44px] rounded-xl border-2 text-sm font-bold ${
                      gender === 'female'
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-200 bg-stone-50 text-stone-700'
                    }`}
                  >
                    करूँगी / रही हूँ
                  </button>
                </div>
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

        {/* ==================== SUB-FLOW HEADER ==================== */}
        {isSubFlow && (
          <div className="mb-4 flex items-center justify-between">
            <button
              onClick={() => goHome(activeTab)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-stone-800 hover:bg-stone-100"
            >
              <ArrowLeft className="h-4 w-4" />
              {lang === 'hi' ? 'वापस' : 'Back'}
            </button>

            {(screen === 'listening' || screen === 'confirm' || screen === 'verdict') && (
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-500">
                <span className={screen === 'listening' ? 'text-red-700' : ''}>
                  1. {lang === 'hi' ? 'सुनें' : 'Speak'}
                </span>
                <span>→</span>
                <span className={screen === 'confirm' ? 'text-red-700' : ''}>
                  2. {lang === 'hi' ? 'जांचें' : 'Confirm'}
                </span>
                <span>→</span>
                <span className={screen === 'verdict' ? 'text-red-700' : ''}>
                  3. {lang === 'hi' ? 'फैसला' : 'Verdict'}
                </span>
              </div>
            )}
          </div>
        )}

        {isAnalyzing && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-sm font-extrabold text-amber-950">
            {lang === 'hi'
              ? 'Ruko AI (Groq / Gemini) जांच कर रहा है...'
              : 'Ruko AI (Groq / Gemini) is analyzing...'}
          </div>
        )}

        {/* ==================== SUB-SCREENS ==================== */}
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

        {screen === 'verdict' && analysis && (
          <VerdictAndActions
            analysis={analysis}
            lang={lang}
            gender={gender}
            onEditTranscript={() => {
              setShowTypingBox(true);
              setScreen('confirm');
            }}
            onMoneyGate={(sentMoney) => {
              setScreen(sentMoney ? 'golden_hour' : 'no_loss');
            }}
          />
        )}

        {screen === 'live_guardian' && (
          <LiveGuardian
            lang={lang}
            gender={gender}
            onFinishToVerdict={(finalText, res) => {
              setTranscript(finalText);
              setAnalysis(res);
              setChecksCount((c) => c + 1);
              if (res.verdict !== 'no_clear_signs') {
                setScamsBlockedCount((c) => c + 1);
              }
              setScreen('verdict');
            }}
            onCancel={() => goHome('check')}
          />
        )}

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

        {screen === 'scam_drill' && (
          <ScamDrill lang={lang} onBack={() => goHome('toolkit')} />
        )}

        {screen === 'message_check' && (
          <MessageCheck
            lang={lang}
            onAnalyzeMessage={(text) => {
              setTranscript(text);
              runAnalysis(text);
            }}
            onBack={() => goHome('toolkit')}
          />
        )}

        {screen === 'shopkeeper' && (
          <ShopkeeperMode lang={lang} onBack={() => goHome('toolkit')} />
        )}

        {screen === 'notice_check' && (
          <NoticeAndSafeWord
            lang={lang}
            safeWord={safeWord}
            onSaveSafeWord={(w) => {
              setSafeWord(w);
              try {
                localStorage.setItem('ruko_safe_word', w);
              } catch {
                // Ignore storage errors
              }
            }}
            onBack={() => goHome('toolkit')}
          />
        )}

        {screen === 'radar_digest' && (
          <CommunityRadar
            lang={lang}
            checksCount={checksCount}
            scamsBlockedCount={scamsBlockedCount}
            onBack={() => goHome('family')}
          />
        )}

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
            </ul>
          </div>
        )}
      </main>

      {/* Bottom Navigation visible on Home tabs */}
      {screen === 'home' && (
        <BottomNav
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            setScreen('home');
          }}
          lang={lang}
        />
      )}
    </div>
  );
}

export default App;
