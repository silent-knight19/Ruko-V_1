import { MAX_TRANSCRIPT_CHARS } from './engine/riskPolicy';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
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
  Square,
  Store,
} from 'lucide-react';
import { FirstVisitGuide } from './components/FirstVisitGuide';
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
import { analyzeTranscript, maskSensitiveInfo } from './engine/scamEngine';
import { applySessionSafetyFloor } from './engine/sessionSafety';
import type {
  AnalysisResult,
  AppScreen,
  EvidenceKitData,
  Gender,
  Language,
  TrustedContact,
} from './types';
import { VoiceListener, isSttSupported } from './voice/sttService';
import { speakText, speakEmergency, stopSpeaking } from './voice/ttsService';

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

  const [transcript, setTranscript] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [speechActive, setSpeechActive] = useState(false);
  const [sttError, setSttError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [showTypingBox, setShowTypingBox] = useState(false);

  const [trustedContact, setTrustedContact] = useState<TrustedContact>(() => {
    try {
      const saved = localStorage.getItem('ruko_trusted_contact');
      const parsed: unknown = saved ? JSON.parse(saved) : null;
      if (parsed && typeof parsed === 'object' &&
          typeof (parsed as TrustedContact).name === 'string' &&
          typeof (parsed as TrustedContact).phone === 'string') {
        return { name: (parsed as TrustedContact).name, phone: (parsed as TrustedContact).phone };
      }
      return { name: '', phone: '' };
    } catch {
      return { name: '', phone: '' };
    }
  });

  const [evidence, setEvidence] = useState<EvidenceKitData>(EMPTY_EVIDENCE);
  const [safeWord, setSafeWord] = useState('');
  useEffect(() => { try { localStorage.removeItem('ruko_safe_word'); } catch { /* storage unavailable */ } }, []);
  const [demoCount, setDemoCount] = useState(0);
  const [checksCount, setChecksCount] = useState(0);
  const [scamsBlockedCount, setScamsBlockedCount] = useState(0);

  const listenerRef = useRef<VoiceListener | null>(null);
  const analysisSessionRef = useRef(0);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    return () => {
      listenerRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const handleSaveContact = (c: TrustedContact) => {
    setTrustedContact(c);
    try {
      if (!c.name && !c.phone) localStorage.removeItem('ruko_trusted_contact');
      else localStorage.setItem('ruko_trusted_contact', JSON.stringify(c));
    } catch {
      // Ignore storage errors
    }
  };

  const handleClearAll = () => {
    analysisSessionRef.current += 1;
    setIsAnalyzing(false);
    listenerRef.current?.abort();
    stopSpeaking();
    setTranscript('');
    setAnalysis(null);
    setSttError(null);
    setRetryCount(0);
    setShowTypingBox(false);
    setEvidence(EMPTY_EVIDENCE);
    setSafeWord('');
    setActiveTab('check');
    setScreen('home');
  };

  const goHome = (tab: MainTab = 'check') => {
    analysisSessionRef.current += 1;
    setIsAnalyzing(false);
    listenerRef.current?.abort();
    stopSpeaking();
    setActiveTab(tab);
    setScreen('home');
  };

  const startQuickCheck = () => {
    setSpeechActive(false);
    listenerRef.current?.abort();
    analysisSessionRef.current += 1;
    setIsAnalyzing(false);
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
    setEvidence(EMPTY_EVIDENCE);
    setScreen('listening');

    const listener = new VoiceListener();
    listenerRef.current = listener;
    let latestText = '';

    listener.start(
      {
        lang: lang === 'hi' ? 'hi-IN' : 'en-IN',
        continuous: true,
        silenceMs: 1800,
        initialWaitMs: 5000,
        maxMs: 30000,
      },
      {
        onSpeechActivity: setSpeechActive,
        onTranscript: (text) => {
          latestText = text;
          setTranscript(text);
        },
        onEnd: () => {
          setSpeechActive(false);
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
            // Always confirm visually on screen; never transmit raw or partial transcript to TTS
            setRetryCount(0);
            setScreen('confirm');
            void speakText(
              lang === 'hi'
                ? 'मैंने आपकी बात सुन ली है। कृपया स्क्रीन पर जांचें — क्या यह सही है?'
                : 'I heard what you said. Please check the screen — is this right?',
              lang
            );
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
          setSpeechActive(false);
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
    setSpeechActive(false);
    listenerRef.current?.stop();
  };

  const runAnalysis = async (inputText: string, sessionFloor?: AnalysisResult, isDemo = false) => {
    inputText = inputText.slice(0, MAX_TRANSCRIPT_CHARS);
    const mySession = ++analysisSessionRef.current;
    const localBaseline = analyzeTranscript(inputText);
    const effectiveBaseline = applySessionSafetyFloor(localBaseline, sessionFloor);
    const amountMatch = inputText.match(/(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?|\b[\d,]+\s*(?:रुपये|rupees)\b/i);
    const upiMatch = inputText.match(/\b[a-zA-Z0-9._-]+@[a-zA-Z]{2,}\b/);
    const buildEvidence = (res: AnalysisResult): EvidenceKitData => ({
      ...EMPTY_EVIDENCE,
      callTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      claimedIdentity: res.playbookId ? res.playbookId.replace('_', ' ') : '',
      amountLost: amountMatch ? amountMatch[0].trim() : '',
      receivingUpiOrAccount: upiMatch ? upiMatch[0] : '',
    });

    const speakVerdict = (verdict: AnalysisResult['verdict']) => {
      const msg =
        verdict === 'very_likely_scam'
          ? lang === 'hi'
            ? 'रुको! यह बहुत ज़्यादा धोखा लग रहा है। अभी कॉल काटें और पैसे न भेजें।'
            : 'Stop! This looks very likely to be a scam. Hang up and do not pay.'
          : verdict === 'be_careful'
          ? lang === 'hi'
            ? 'सावधान रहें। इसमें संदिग्ध बातें हैं। परिवार से पूछे बिना कुछ न करें।'
            : 'Be careful. Suspicious signs were found. Check with family first.'
          : lang === 'hi'
          ? 'कोई साफ संकेत नहीं मिला, पर यह सुरक्षा की गारंटी नहीं है। शक हो तो 1930 पर बात करें।'
          : 'No clear signs found, but this is not a guarantee. If unsure, call 1930.';
      if (verdict === 'very_likely_scam') void speakEmergency(msg, lang);
      else void speakText(msg, lang);
    };

    // Instant safety-first display if local engine or Live Guardian floor already detects a critical scam
    if (effectiveBaseline.verdict === 'very_likely_scam') {
      setAnalysis({ ...effectiveBaseline, aiSource: effectiveBaseline.aiSource || 'local' });
      if (isDemo) setDemoCount(c => c + 1);
      else { setChecksCount(c => c + 1); setScamsBlockedCount(c => c + 1); }
      setEvidence(buildEvidence(effectiveBaseline));
      setScreen('verdict');
      speakVerdict('very_likely_scam');
      try {
        const enriched = await analyzeWithAiBrain(inputText);
        if (analysisSessionRef.current === mySession) {
          setAnalysis(applySessionSafetyFloor(enriched, effectiveBaseline));
        }
      } catch {
        // Local/Live Guardian critical verdict is already shown
      }
      return;
    }

    setIsAnalyzing(true);
    try {
      const result = await analyzeWithAiBrain(inputText);
      if (analysisSessionRef.current !== mySession) return;
      const finalResult = applySessionSafetyFloor(result, sessionFloor);
      setAnalysis(finalResult);
      if (isDemo) setDemoCount(c => c + 1);
      else { setChecksCount(c => c + 1); if (finalResult.verdict !== 'no_clear_signs') setScamsBlockedCount(c => c + 1); }
      setEvidence(buildEvidence(finalResult));
      setScreen('verdict');
      speakVerdict(finalResult.verdict);
    } finally {
      if (analysisSessionRef.current === mySession) {
        setIsAnalyzing(false);
      }
    }
  };

  const { maskedText, hadSensitiveData } = maskSensitiveInfo(transcript);

  const isSubFlow = screen !== 'home';

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-28 text-stone-900">
      <TopBar
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'hi' ? 'en' : 'hi'))}
        onClearAll={handleClearAll}
        onGoHome={() => goHome('check')}
      />

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
        <div hidden={screen !== 'home'}>
          <FirstVisitGuide lang={lang} activeTab={activeTab} onNavigate={goHome} />
        </div>
        <div
          key={screen === 'home' ? `home-${activeTab}` : screen}
          className="animate-screen-enter"
        >
        {/* ==================== TAB 1: CHECK (CRISIS-FIRST) ==================== */}
        {screen === 'home' && activeTab === 'check' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Hero Single-Action Card */}
            <div className="rounded-3xl border-2 border-[#D6CFC4] bg-white p-6 text-center shadow-sm sm:p-8 lg:col-span-7">
              <div className="flex flex-col items-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#192356]/20 bg-[#192356]/5 px-4 py-1.5 text-sm font-extrabold tracking-wide text-[#192356]">
                  <img src="/ruko-logo.png" alt="" aria-hidden="true" className="h-5 w-5 object-contain" />
                  {lang === 'hi' ? 'रुको. बोलो. बचो.' : 'Stop. Speak. Stay Safe.'}
                </span>
                <span className="mt-2.5 inline-block rounded-full border border-red-200 bg-red-50 px-3.5 py-1 text-xs font-extrabold text-red-900 sm:text-sm">
                  {lang === 'hi' ? '100% मुफ्त • बिना लॉगिन • प्राइवेसी-फर्स्ट' : 'Free • No Login • Privacy-First'}
                </span>
              </div>
              <h1 className="mt-4 text-2xl font-extrabold leading-snug text-stone-900 sm:text-3xl">
                {lang === 'hi'
                  ? 'कॉल पर क्या हुआ? बोलकर बताएं'
                  : 'What happened on the call?'}
              </h1>
              <p className="mt-2 text-base font-medium text-stone-700">
                {lang === 'hi'
                  ? 'हिंदी, हिंग्लिश या अंग्रेज़ी — बस बड़ा लाल बटन दबाएं'
                  : 'Speak in Hindi, Hinglish, or English — tap the big red button'}
              </p>

              {/* One Giant Primary Mic Button */}
              <div className="mt-7 flex justify-center">
                <button
                  type="button"
                  onClick={startQuickCheck}
                  className="group relative flex h-48 w-48 flex-col items-center justify-center rounded-full border-4 border-red-900/20 bg-red-700 text-white shadow-xl transition hover:bg-red-600 active:scale-95"
                >
                  <span className="animate-pulse-ring absolute inset-0 rounded-full bg-red-500" aria-hidden="true" />
                  <Mic className="relative h-16 w-16" aria-hidden="true" />
                  <span className="relative mt-2 text-2xl font-extrabold">
                    {lang === 'hi' ? 'दबाकर बोलें' : 'Tap & Speak'}
                  </span>
                </button>
              </div>

              <div className="mt-7 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowTypingBox(true);
                    setScreen('confirm');
                  }}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border-2 border-[#D6CFC4] bg-[#FAF7F2] px-6 py-2.5 text-base font-extrabold text-stone-900 transition hover:bg-[#F2ECE1] active:scale-95"
                >
                  <Keyboard className="h-5 w-5" aria-hidden="true" />
                  {lang === 'hi' ? 'लिखकर बताएं' : 'Type instead'}
                </button>
              </div>

              <p className="mt-4 text-xs font-bold text-stone-600">
                {lang === 'hi'
                  ? 'सुरक्षा नियम: कृपया माइक में अपना असली OTP, PIN या पासवर्ड न बोलें।'
                  : 'Privacy tip: speech may be processed online. Never speak real OTPs, PINs or passwords.'}
              </p>
            </div>

            <div className="space-y-5 lg:col-span-5">
              {/* Secondary Emergency Action: Live Guardian */}
              <button
                type="button"
                onClick={() => setScreen('live_guardian')}
                className="flex min-h-[88px] w-full items-center justify-between gap-3 rounded-3xl border-2 border-stone-900 bg-stone-900 px-5 py-4 text-left text-white shadow-md transition hover:bg-stone-800 active:scale-[0.99]"
              >
                <div className="flex items-center gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-600">
                    <Radio className="h-6 w-6 text-white" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="text-lg font-extrabold leading-tight sm:text-xl">
                      {lang === 'hi' ? 'कॉल अभी चालू है? साथ सुनें' : 'On a call right now? Live Guardian'}
                    </div>
                    <div className="mt-1 text-sm font-medium text-stone-200">
                      {lang === 'hi'
                        ? 'प्रायोगिक स्पीकरफोन मोड — दूसरे पास वाले फोन से सबसे अच्छा काम करता है'
                        : 'Experimental speakerphone mode — works best with a nearby 2nd device'}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-extrabold tracking-wide">
                  LIVE
                </span>
              </button>

              {/* Progressive Disclosure: Collapsible Demo Scenarios */}
              <div className="rounded-3xl border-2 border-[#D6CFC4] bg-white">
                <button
                  type="button"
                  onClick={() => setShowDemos((v) => !v)}
                  aria-expanded={showDemos}
                  className="flex min-h-[64px] w-full items-center justify-between px-5 py-4 text-left"
                >
                  <div>
                    <div className="text-base font-extrabold text-stone-900">
                      {lang === 'hi'
                        ? 'उदाहरण आज़माएं (बिना माइक के डेमो)'
                        : 'Try a Demo Scenario (No Mic Needed)'}
                    </div>
                    <div className="mt-0.5 text-sm font-medium text-stone-700">
                      {lang === 'hi'
                        ? '6 धोखे के उदाहरण + 2 असली कॉल के उदाहरण'
                        : '6 scam playbooks + 2 genuine call examples'}
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-6 w-6 shrink-0 text-stone-700 transition-transform duration-300 ${
                      showDemos ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                    showDemos ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="grid grid-cols-1 gap-2.5 border-t-2 border-[#F2ECE1] p-4 sm:grid-cols-2 lg:grid-cols-1">
                      {DEMO_SCENARIOS.map((sc) => (
                        <button
                          type="button"
                          key={sc.id}
                          onClick={() => {
                            setTranscript(sc.fullTranscript);
                            runAnalysis(sc.fullTranscript, undefined, true);
                          }}
                          className={`flex min-h-[64px] items-center justify-between gap-2 rounded-2xl border-2 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] ${
                            sc.isScam
                              ? 'border-red-300 bg-red-50/70 hover:bg-red-100/70'
                              : 'border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100/70'
                          }`}
                        >
                          <div>
                            <div className="text-base font-extrabold text-stone-900">
                              {lang === 'hi' ? sc.titleHi : sc.titleEn}
                            </div>
                            <div className="mt-0.5 text-sm font-medium text-stone-700">
                              {lang === 'hi' ? sc.callerLabelHi : sc.callerLabelEn}
                            </div>
                          </div>
                          <PlayCircle
                            className={`h-6 w-6 shrink-0 ${
                              sc.isScam ? 'text-red-700' : 'text-emerald-700'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: TOOLKIT ==================== */}
        {screen === 'home' && activeTab === 'toolkit' && (
          <div className="space-y-5">
            <div className="px-1">
              <h1 className="text-2xl font-extrabold text-stone-900 sm:text-3xl">
                {lang === 'hi' ? 'सुरक्षा टूलकिट' : 'Protection Toolkit'}
              </h1>
              <p className="mt-1 text-base font-medium text-stone-700">
                {lang === 'hi'
                  ? 'संदेश, दुकानदार QR, नकली नोटिस और अभ्यास ड्रिल'
                  : 'Check messages, shopkeeper QR, fake notices & practice drills'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[
                {
                  screen: 'message_check' as const,
                  icon: MessageSquareWarning,
                  color: 'bg-amber-100 text-amber-900 border border-amber-300',
                  titleHi: 'SMS / WhatsApp संदेश व लिंक जांचें',
                  titleEn: 'Check SMS / WhatsApp & Links',
                  descHi: 'बिजली बिल कटने या .apk लिंक वाले मैसेज तुरंत जांचें',
                  descEn: 'Paste suspicious texts or shortened/APK links',
                },
                {
                  screen: 'shopkeeper' as const,
                  icon: Store,
                  color: 'bg-stone-200 text-stone-900 border border-stone-300',
                  titleHi: 'दुकानदार QR / UPI सुरक्षा',
                  titleEn: 'Shopkeeper QR / UPI Shield',
                  descHi: 'पैसे लेने के लिए PIN नहीं लगता — 10 सेकंड में जांचें',
                  descEn: 'Spot fake refund QR & collect-request tricks',
                },
                {
                  screen: 'notice_check' as const,
                  icon: FileWarning,
                  color: 'bg-red-100 text-red-900 border border-red-300',
                  titleHi: 'नकली CBI नोटिस व परिवार कोडवर्ड',
                  titleEn: 'Fake Notice & Family Safe-Word',
                  descHi: 'WhatsApp वारंट जांचें और AI आवाज़ क्लोन से बचें',
                  descEn: 'Verify fake warrants & block AI voice-clone scams',
                },
                {
                  screen: 'scam_drill' as const,
                  icon: Award,
                  color: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
                  titleHi: 'स्कैम ड्रिल (अभ्यास कॉल)',
                  titleEn: 'Scam Drill (Fire-Drill Practice)',
                  descHi: 'नकली स्कैमर को मना करके कॉल काटने का अभ्यास करें',
                  descEn: 'Practise spotting red flags and hanging up fast',
                },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    type="button"
                    key={tool.screen}
                    onClick={() => setScreen(tool.screen)}
                    className="flex min-h-[104px] w-full items-center gap-4 rounded-3xl border-2 border-[#D6CFC4] bg-white p-5 text-left shadow-xs transition hover:border-stone-700 hover:bg-[#FAF7F2] active:scale-[0.99]"
                  >
                    <span
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tool.color}`}
                    >
                      <Icon className="h-7 w-7" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-lg font-extrabold leading-snug text-stone-900">
                        {lang === 'hi' ? tool.titleHi : tool.titleEn}
                      </div>
                      <div className="mt-1 text-sm font-medium text-stone-700">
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
          <div className="space-y-5">
            <div className="px-1">
              <h1 className="text-2xl font-extrabold text-stone-900 sm:text-3xl">
                {lang === 'hi' ? 'परिवार और सुरक्षा' : 'Family & Preferences'}
              </h1>
              <p className="mt-1 text-base font-medium text-stone-700">
                {lang === 'hi'
                  ? 'भरोसेमंद संपर्क, कम्युनिटी रडार और बोलने की भाषा'
                  : 'Trusted contact, community radar & speaking preferences'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <button
                type="button"
                onClick={() => setScreen('family_loop')}
                className="flex min-h-[100px] w-full items-center gap-4 rounded-3xl border-2 border-amber-500 bg-amber-50 p-5 text-left transition hover:bg-amber-100 active:scale-[0.99]"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-stone-950">
                  <HeartHandshake className="h-7 w-7" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-lg font-extrabold text-stone-900">
                    {lang === 'hi' ? 'परिवार कवच (Parivar Kavach)' : 'Parivar Kavach (Trusted Contact)'}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-amber-950">
                    {trustedContact.name
                      ? `${trustedContact.name} (${trustedContact.phone || 'No number'})`
                      : lang === 'hi'
                      ? '1-टैप अलर्ट के लिए परिवार का नंबर जोड़ें'
                      : 'Add a trusted family contact for 1-tap alerts'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setScreen('radar_digest')}
                className="flex min-h-[100px] w-full items-center gap-4 rounded-3xl border-2 border-[#D6CFC4] bg-white p-5 text-left shadow-xs transition hover:border-stone-700 active:scale-[0.99]"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-red-300 bg-red-100 text-red-800">
                  <Radar className="h-7 w-7" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-lg font-extrabold text-stone-900">
                    {lang === 'hi' ? 'कम्युनिटी रडार और सत्र का सारांश' : 'Community Radar & Session Summary'}
                  </div>
                  <div className="mt-1 text-sm font-medium text-stone-700">
                    {lang === 'hi'
                      ? `${checksCount} जांच • ${scamsBlockedCount} संदिग्ध मामले पकड़े गए`
                      : `${checksCount} checks • ${scamsBlockedCount} suspicious risks flagged`}
                  </div>
                </div>
              </button>

              {/* Hindi Grammar Form Card */}
              <div className="rounded-3xl border-2 border-[#D6CFC4] bg-white p-5 shadow-xs md:col-span-2">
                <div className="mb-3 text-base font-extrabold text-stone-900">
                  {lang === 'hi' ? 'बोलने का तरीका (Hindi Grammar):' : 'Hindi Grammar Form:'}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setGender('male')}
                    aria-pressed={gender === 'male'}
                    className={`min-h-[54px] rounded-2xl border-2 px-4 text-base font-extrabold transition ${
                      gender === 'male'
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-[#D6CFC4] bg-[#FAF7F2] text-stone-900 hover:bg-[#F2ECE1]'
                    }`}
                  >
                    करूँगा / रहा हूँ
                  </button>
                  <button
                    type="button"
                    onClick={() => setGender('female')}
                    aria-pressed={gender === 'female'}
                    className={`min-h-[54px] rounded-2xl border-2 px-4 text-base font-extrabold transition ${
                      gender === 'female'
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-[#D6CFC4] bg-[#FAF7F2] text-stone-900 hover:bg-[#F2ECE1]'
                    }`}
                  >
                    करूँगी / रही हूँ
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setScreen('privacy')}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl py-2 text-sm font-extrabold text-stone-700 hover:bg-[#F2ECE1] hover:text-stone-950"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              {lang === 'hi'
                ? 'Ruko कैसे काम करता है और गोपनीयता नियम'
                : 'How Ruko works & Privacy'}
            </button>
          </div>
        )}

        {/* ==================== SUB-FLOW HEADER ==================== */}
        {isSubFlow && (
          <div className="mb-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => goHome(activeTab)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 border-[#D6CFC4] bg-white px-4 py-2 text-sm font-extrabold text-stone-900 hover:bg-[#F2ECE1]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              {lang === 'hi' ? 'वापस' : 'Back'}
            </button>

            {(screen === 'listening' || screen === 'confirm' || screen === 'verdict') && (
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-stone-600">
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

        <div role="status" aria-live="polite" className="mx-auto max-w-3xl">
          {isAnalyzing && (
            <div className="mb-4 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-center text-base font-extrabold text-amber-950">
              {lang === 'hi' ? 'Ruko जांच कर रहा है...' : 'Ruko is checking...'}
            </div>
          )}
        </div>

        {/* ==================== SUB-SCREENS ==================== */}
        {screen === 'listening' && (
          <div className="rounded-3xl border border-stone-200 bg-white p-4 text-center shadow-sm sm:p-8">
            <div className={`ruko-listen-orb ${speechActive ? "is-speaking" : ""}`} aria-hidden="true">
              <span className="ruko-listen-ring" />
              <span className="ruko-listen-ring ruko-listen-ring-delay" />
              <span className="ruko-listen-core"><Mic className="h-12 w-12" /></span>
            </div>
            <div className={`ruko-listen-wave ${speechActive ? "is-speaking" : ""}`} aria-hidden="true">
              {[0,1,2,3,4,5,6].map(i => <span key={i} style={{ animationDelay: `${i * -85}ms` }} />)}
            </div>
            <h2 role="status" aria-live="polite" className="mt-4 min-h-[3.5rem] text-2xl font-extrabold text-stone-900 sm:min-h-0">
              {speechActive ? (lang === 'hi' ? 'आपकी आवाज़ सुन रहा है' : 'Hearing your voice') : (lang === 'hi' ? 'Ruko सुनने के लिए तैयार है' : 'Ruko is ready to listen')}
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              {lang === 'hi'
                ? 'बात पूरी होने पर सुनना रोकें दबाएं • असली OTP/PIN न बोलें'
                : 'Press Stop when finished • Do not speak real OTP/PIN'}
            </p>

            <div className="mt-5 min-h-[90px] max-h-48 overflow-y-auto break-words rounded-2xl bg-stone-100 p-4 text-left text-lg font-medium text-stone-900">
              {transcript || (
                <span className="text-stone-400">
                  {lang === 'hi' ? 'बोलिए...' : 'Speak now...'}
                </span>
              )}
            </div>

            <button
              onClick={stopListeningEarly}
              className="mt-6 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 px-6 py-3 text-lg font-extrabold text-white sm:w-auto"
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
              maxLength={MAX_TRANSCRIPT_CHARS}
              value={showTypingBox ? transcript : maskedText}
              onChange={(e) => {
                setShowTypingBox(true);
                setTranscript(e.target.value.slice(0, MAX_TRANSCRIPT_CHARS));
              }}
              placeholder={
                lang === 'hi'
                  ? 'कॉलर ने जो कहा वह यहाँ लिखें या सुधारें...'
                  : 'Type or edit what the caller said...'
              }
              className="w-full rounded-2xl border-2 border-stone-300 p-4 text-lg font-medium text-stone-900 focus:border-red-600 focus:outline-none"
            />
            <p className="text-xs font-bold text-stone-600">
              {lang === 'hi'
                ? 'कृपया अपना असली OTP, PIN या पासवर्ड न बोलें और न ही यहाँ लिखें।'
                : 'Please do not speak or enter your real OTP, PIN, or password.'}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => runAnalysis(transcript)}
                disabled={!transcript.trim() || isAnalyzing}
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
          <div className="mx-auto max-w-3xl">
            <LiveGuardian
              lang={lang}
              gender={gender}
              onFinishToVerdict={(finalText, res, isDemo) => {
                setTranscript(finalText);
                if (!res.isShortOrUnclear) {
                  void runAnalysis(finalText, res, isDemo);
                  return;
                }
                setAnalysis(res);
                if (isDemo) setDemoCount(c => c + 1);
                else { setChecksCount(c => c + 1); if (res.verdict !== 'no_clear_signs') setScamsBlockedCount(c => c + 1); }
                setScreen('verdict');
              }}
              onCancel={() => goHome('check')}
            />
          </div>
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
            onAnalyzeMessage={(text, isDemo) => {
              setTranscript(text);
              runAnalysis(text, undefined, isDemo);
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
            onSaveSafeWord={(w) => setSafeWord(w.slice(0, 64))}
            onBack={() => goHome('toolkit')}
          />
        )}

        {screen === 'radar_digest' && (
          <CommunityRadar
            lang={lang}
            checksCount={checksCount}
            scamsBlockedCount={scamsBlockedCount}
            demoCount={demoCount}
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
              <li>• {lang === 'hi' ? 'टाइप की गई जांच पूरी तरह ऑफ़लाइन/डिवाइस पर हो सकती है; Ruko कोई ऑडियो सेव नहीं करता।' : 'Typed checks work locally; Ruko never stores audio recordings.'}</li>
              <li>• {lang === 'hi' ? 'आवाज़ ब्राउज़र या क्लाउड स्पीच सेवा को भेजी जा सकती है। AI जांच से पहले गोपनीय नंबर छुपाने का प्रयास किया जाता है। असली OTP/PIN कभी न बोलें।' : 'Voice input can send raw speech to browser or cloud speech services. Transcript masking before cloud AI checks is best-effort. Never speak real credentials.'}</li>
              <li>• {lang === 'hi' ? 'यह केवल सलाह है, 1930 का विकल्प नहीं।' : 'Guidance only — never a replacement for 1930.'}</li>
            </ul>
          </div>
        )}
        </div>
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
