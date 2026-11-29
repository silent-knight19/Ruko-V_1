import { MAX_TRANSCRIPT_CHARS } from '../engine/riskPolicy';
import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  PhoneOff,
  Play,
  Radio,
  ShieldAlert,
  Square,
  Volume2,
} from 'lucide-react';
import { DEFAULT_SAY_THIS_LINES, DEMO_SCENARIOS, PLAYBOOKS, SCRIPT_STAGES } from '../data/playbooks';
import { analyzeWithAiBrain } from '../engine/aiBrain';
import { analyzeTranscript } from '../engine/scamEngine';
import { applySessionSafetyFloor, criticalSessionAnalysis, selectPeakAnalysis } from '../engine/sessionSafety';
import type { AnalysisResult, DemoScenario, Gender, Language } from '../types';
import { VoiceListener, isContinuousSttSupported } from '../voice/sttService';
import { speakText, speakEmergency, stopSpeaking, triggerEmergencyAlert, isTtsSpeaking } from '../voice/ttsService';

interface LiveGuardianProps {
  lang: Language;
  gender: Gender;
  onFinishToVerdict: (transcript: string, analysis: AnalysisResult, isDemo?: boolean) => void;
  onCancel: () => void;
}

export function LiveGuardian({
  lang,
  gender,
  onFinishToVerdict,
  onCancel,
}: LiveGuardianProps) {
  const [mode, setMode] = useState<'idle' | 'mic' | 'sim'>('idle');
  const [transcript, setTranscript] = useState('');
  const [confirmedTranscript, setConfirmedTranscript] = useState('');
  const confirmedRef = useRef('');
  const demoRef = useRef(false);
  const liveEpochRef = useRef(0);
  const [sessionEpoch, setSessionEpoch] = useState(0);
  const cloudAbortRef = useRef<AbortController | null>(null);
  const lastCloudWindowRef = useRef('');
  const [aiState, setAiState] = useState<{ result: AnalysisResult; windowKey: string } | null>(null);
  const [isAiChecking, setIsAiChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [alertFired, setAlertFired] = useState(false);
  const [peakDanger, setPeakDanger] = useState(0);
  const [confirmedRed, setConfirmedRed] = useState(false);
  const [peakAnalysis, setPeakAnalysis] = useState<AnalysisResult | null>(null);

  const listenerRef = useRef<VoiceListener | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const aiDebounceRef = useRef<number | null>(null);
  const aiRequestIdRef = useRef(0);
  const cloudChecksRef = useRef(0);
  const suppressMicUntilRef = useRef(0);

  const boundedWindow = transcript.trim().slice(-1800);
  const confirmedWindow = confirmedTranscript.trim().slice(-1800);
  const localAnalysis = analyzeTranscript(boundedWindow);
  const confirmedLocal = analyzeTranscript(confirmedWindow);
  const confirmedAnalysis = aiState && aiState.windowKey === confirmedWindow
    ? applySessionSafetyFloor(aiState.result, confirmedLocal)
    : confirmedLocal;
  const analysis = applySessionSafetyFloor(
    boundedWindow === confirmedWindow ? confirmedAnalysis : localAnalysis,
    peakAnalysis
  );
  const rawDangerPct = confirmedAnalysis.dangerScore;
  const dangerPct = Math.max(analysis.dangerScore, peakDanger);
  const isRedAlert = confirmedRed || analysis.verdict === 'very_likely_scam';
  const confirmedCritical = confirmedRed || confirmedAnalysis.verdict === 'very_likely_scam' || peakAnalysis?.verdict === 'very_likely_scam';

  // Interim speech can warn provisionally, but only finalized speech can latch a session verdict.
  useEffect(() => {
    if (!confirmedWindow) return;
    if (rawDangerPct > peakDanger) setPeakDanger(rawDangerPct);
    if (confirmedAnalysis.verdict === 'very_likely_scam' && !confirmedRed) setConfirmedRed(true);
    const candidate = confirmedAnalysis.verdict === 'very_likely_scam' ? criticalSessionAnalysis(confirmedAnalysis) : confirmedAnalysis;
    const nextPeak = selectPeakAnalysis(peakAnalysis, candidate);
    if (nextPeak !== peakAnalysis) setPeakAnalysis(nextPeak);
  }, [confirmedWindow, rawDangerPct, peakDanger, confirmedAnalysis, confirmedRed, peakAnalysis]);

  // Periodic bounded, single-flight checks do not require a pause in speech.
  useEffect(() => {
    if (mode === 'idle') return;
    const check = async () => {
      const snapshot = confirmedRef.current.trim().slice(-1800);
      if (snapshot.split(/\s+/).filter(Boolean).length < 4 ||
          snapshot === lastCloudWindowRef.current || cloudChecksRef.current >= 8 || cloudAbortRef.current) return;
      lastCloudWindowRef.current = snapshot;
      cloudChecksRef.current += 1;
      const reqId = ++aiRequestIdRef.current;
      const controller = new AbortController();
      cloudAbortRef.current = controller;
      setIsAiChecking(true);
      try {
        const result = await analyzeWithAiBrain(snapshot, controller.signal);
        if (aiRequestIdRef.current === reqId && !controller.signal.aborted) {
          setAiState({ result, windowKey: snapshot });
          setPeakAnalysis(previous => selectPeakAnalysis(previous, result));
        }
      } finally {
        if (cloudAbortRef.current === controller) cloudAbortRef.current = null;
        if (aiRequestIdRef.current === reqId) setIsAiChecking(false);
      }
    };
    aiDebounceRef.current = window.setInterval(() => { void check(); }, 2500);
    return () => {
      if (aiDebounceRef.current !== null) window.clearInterval(aiDebounceRef.current);
      aiDebounceRef.current = null;
    };
  }, [mode, sessionEpoch]);

  const invalidateCloud = () => {
    aiRequestIdRef.current += 1;
    cloudAbortRef.current?.abort();
    cloudAbortRef.current = null;
    if (aiDebounceRef.current !== null) window.clearInterval(aiDebounceRef.current);
    aiDebounceRef.current = null;
    setIsAiChecking(false);
  };

  // Fire emergency chime + vibration + spoken stop warning once when crossing threshold
  useEffect(() => {
    if (confirmedCritical && !alertFired && mode !== 'idle') {
      setAlertFired(true);
      const epoch = liveEpochRef.current;
      suppressMicUntilRef.current = Date.now() + 2500;
      triggerEmergencyAlert();
      void speakEmergency(
        lang === 'hi'
          ? 'रुको! यह बहुत ज़्यादा धोखा लग रहा है, कॉल काटिए।'
          : 'Stop! This looks like a scam. Hang up now.',
        lang
      ).catch(() => {}).finally(() => { if (liveEpochRef.current === epoch) suppressMicUntilRef.current = Date.now() + 800; });
    }
  }, [confirmedCritical, alertFired, mode, lang]);

  useEffect(() => {
    return () => {
      aiRequestIdRef.current += 1;
      cloudAbortRef.current?.abort();
      liveEpochRef.current += 1;
      listenerRef.current?.abort();
      if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
      if (aiDebounceRef.current !== null) window.clearInterval(aiDebounceRef.current);
      stopSpeaking();
    };
  }, []);

  const startMicLive = () => {
    if (!isContinuousSttSupported()) {
      setErrorMsg(
        lang === 'hi'
          ? 'इस ब्राउज़र में लाइव लगातार माइक समर्थित नहीं है। कृपया Chrome/Safari आज़माएं या नीचे "सिमुलेट कॉल" चलाएं।'
          : 'Continuous live mic is not supported in this browser. Use Chrome/Safari or run "Simulate Live Call" below.'
      );
      return;
    }

    listenerRef.current?.abort();
    if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
    invalidateCloud();
    liveEpochRef.current += 1;
    setSessionEpoch(liveEpochRef.current);
    stopSpeaking();
    lastCloudWindowRef.current = '';
    confirmedRef.current = '';
    setConfirmedTranscript('');
    setErrorMsg(null);
    setAlertFired(false);
    setPeakDanger(0);
    setConfirmedRed(false);
    setPeakAnalysis(null);
    setAiState(null);
    cloudChecksRef.current = 0;
    suppressMicUntilRef.current = 0;
    setTranscript('');
    demoRef.current = false;
    setMode('mic');

    const listener = new VoiceListener();
    listenerRef.current = listener;

    listener.start(
      { lang: lang === 'hi' ? 'hi-IN' : 'en-IN', continuous: true, autoRestart: true, maxMs: 10 * 60 * 1000, shouldAcceptSpeech: () => Date.now() >= suppressMicUntilRef.current && !isTtsSpeaking() },
      {
        onTranscript: (text, isFinal, finalized) => {
          if (Date.now() < suppressMicUntilRef.current) return;
          setTranscript(text.slice(-MAX_TRANSCRIPT_CHARS));
          const confirmed = finalized ?? (isFinal ? text : confirmedRef.current);
          confirmedRef.current = confirmed.slice(-MAX_TRANSCRIPT_CHARS);
          setConfirmedTranscript(confirmedRef.current);
        },
        onEnd: () => {
          invalidateCloud();
          setMode('idle');
        },
        onError: (code) => {
          invalidateCloud();
          setMode('idle');
          if (code === 'mic_blocked') {
            setErrorMsg(
              lang === 'hi'
                ? 'माइक की अनुमति नहीं है। ब्राउज़र सेटिंग जांचें या सिमुलेट कॉल चलाएं।'
                : 'Microphone blocked. Allow mic permission or use Simulate Live Call.'
            );
          } else {
            setErrorMsg(
              lang === 'hi'
                ? 'सुनाई नहीं दे रहा, स्पीकर चालू करें या सिमुलेट कॉल चलाएं।'
                : 'Cannot hear audio. Turn on speakerphone or use Simulate Live Call.'
            );
          }
        },
      }
    );
  };

  const startSimulatedCall = (scenario: DemoScenario) => {
    listenerRef.current?.abort();
    if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
    invalidateCloud();
    liveEpochRef.current += 1;
    setSessionEpoch(liveEpochRef.current);
    stopSpeaking();
    lastCloudWindowRef.current = '';
    confirmedRef.current = '';
    setConfirmedTranscript('');

    setErrorMsg(null);
    setAlertFired(false);
    setPeakDanger(0);
    setConfirmedRed(false);
    setPeakAnalysis(null);
    setAiState(null);
    cloudChecksRef.current = 0;
    suppressMicUntilRef.current = 0;
    setTranscript('');
    demoRef.current = true;
    setMode('sim');

    const lines = scenario.liveLines;
    let idx = 0;

    const pushNext = () => {
      if (idx >= lines.length) {
        invalidateCloud();
        setMode('idle');
        return;
      }
      const nextLine = lines[idx];
      idx += 1;
      confirmedRef.current = (confirmedRef.current + ' ' + nextLine).trim().slice(-MAX_TRANSCRIPT_CHARS);
      setConfirmedTranscript(confirmedRef.current);
      setTranscript(confirmedRef.current);
      simTimerRef.current = window.setTimeout(pushNext, 2200);
    };

    pushNext();
  };

  const stopLive = () => {
    listenerRef.current?.abort();
    invalidateCloud();
    liveEpochRef.current += 1;
    if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
    stopSpeaking();
    setMode('idle');
  };

  const playbook = analysis.playbookId ? PLAYBOOKS[analysis.playbookId] : null;
  const sayLines = playbook ? playbook.sayThisLines : DEFAULT_SAY_THIS_LINES;

  return (
    <div className="space-y-4">
      {/* Privacy & two-device speakerphone notice */}
      <div className="rounded-2xl border-2 border-[#D6CFC4] bg-[#F2ECE1] px-4 py-3 text-sm font-semibold text-stone-800">
        {lang === 'hi'
          ? 'प्रायोगिक स्पीकरफोन मोड — दूसरे पास वाले फोन से स्पीकर पर सबसे अच्छा काम करता है। Ruko कोई ऑडियो सेव नहीं करता। आवाज़ क्लाउड में प्रोसेस हो सकती है; असली OTP/PIN न बोलें।'
          : 'Experimental speakerphone mode — works best on a nearby second device. Ruko stores no audio; speech may be processed online. Do not speak real OTP/PIN. Simulated calls are below.'}
      </div>

      {/* Full-screen style Red Takeover Banner when threshold crossed */}
      {isRedAlert && (
        <div className="animate-verdict-reveal animate-emergency-flash rounded-3xl border-4 border-red-950 bg-red-800 p-6 text-white shadow-2xl">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-12 w-12 shrink-0" />
            <div>
              <h2 className="text-3xl font-extrabold leading-tight">
                {lang === 'hi' ? 'रुको! धोखे के संकेत हैं!' : 'STOP! STRONG SCAM SIGNS!'}
              </h2>
              <p className="text-lg font-bold text-red-100">
                {lang === 'hi' ? 'अभी कॉल काटिए — कोई पैसे या OTP न दें।' : 'Hang up now — do not pay or share OTP.'}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {sayLines.slice(0, 2).map((line) => {
              const lineText = lang === 'hi' ? (gender === 'male' ? line.maleHi : line.femaleHi) : line.en;
              return (
                <button
                  type="button"
                  key={line.id}
                  onClick={() => speakText(lineText, lang)}
                  className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl bg-white p-4 text-left text-stone-900 shadow-md hover:bg-red-50"
                >
                  <span className="text-lg font-extrabold">{lineText}</span>
                  <Volume2 className="h-6 w-6 shrink-0 text-red-700" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Danger Meter + Stage Ladder */}
      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between text-sm font-extrabold">
          <span className="text-stone-700">
            {lang === 'hi' ? 'खतरे का अनुमान' : 'Heuristic Risk Meter'}
          </span>
          <span className={dangerPct >= 65 ? 'text-red-700' : 'text-amber-700'}>
            {dangerPct}/100
          </span>
        </div>
        <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-stone-200">
          <div
            className={`h-full transition-all duration-500 ${
              dangerPct >= 65
                ? 'bg-red-600'
                : dangerPct >= 25
                ? 'bg-amber-500'
                : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.max(8, dangerPct)}%` }}
          />
        </div>

        {/* Script stages */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {SCRIPT_STAGES.map((st) => {
            const active = analysis.reachedStages.includes(st.id);
            const current = analysis.currentStage === st.id && analysis.reachedStages.length > 0;
            return (
              <span
                key={st.id}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  current
                    ? 'bg-red-700 text-white'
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

        <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-950">
          {lang === 'hi' ? analysis.nextPredictionHi : analysis.nextPredictionEn}
        </div>
      </div>

      {/* Rolling Transcript */}
      <div className="min-h-[110px] rounded-2xl border-2 border-[#D6CFC4] bg-white p-4">
        <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-stone-700">
          <span className="flex items-center gap-1.5">
            {mode !== 'idle' && <Radio className="h-4 w-4 animate-pulse text-red-600" />}
            {mode === 'mic'
              ? lang === 'hi'
                ? 'लाइव सुन रहा है (स्पीकर ऑन रखें):'
                : 'Listening live (keep on speaker):'
              : lang === 'hi'
              ? 'लाइव बातचीत:'
              : 'Live Transcript:'}
            {isAiChecking && (
              <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                {lang === 'hi' ? 'जांच रहा है...' : 'Checking...'}
              </span>
            )}
          </span>
          {mode !== 'idle' && (
            <button
              type="button"
              onClick={stopLive}
              className="flex min-h-[48px] items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-bold text-white"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              {lang === 'hi' ? 'रोकें' : 'Stop'}
            </button>
          )}
        </div>
        <p className="text-base leading-relaxed text-stone-900">
          {analysis.maskedTranscript || (
            <span className="text-stone-400">
              {lang === 'hi'
                ? 'कॉल को स्पीकर पर डालें या नीचे से डेमो कॉल चलाएं...'
                : 'Put call on speakerphone or run a simulated call below...'}
            </span>
          )}
        </p>
      </div>

      {mode === 'mic' && <p className="text-xs text-stone-600">{lang === 'hi' ? 'बोलते समय पहचान बदल सकती है। पुष्टि किए शब्दों पर ही खतरा दर्ज होता है। Ruko की आवाज़ के दौरान सुनना रुक सकता है।' : 'Interim speech may change. Only finalized speech latches risk. Monitoring may pause while Ruko speaks.'}</p>}
      {errorMsg && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-950">
          {errorMsg}
        </div>
      )}

      {/* Controls */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {mode === 'idle' ? (
          <button
            onClick={startMicLive}
            className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl bg-red-700 px-5 py-4 text-lg font-extrabold text-white hover:bg-red-600"
          >
            <Mic className="h-6 w-6" />
            <span>{lang === 'hi' ? 'माइक से सुनें (स्पीकर)' : 'Listen via Speaker Mic'}</span>
          </button>
        ) : (
          <button
            onClick={stopLive}
            className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl bg-stone-900 px-5 py-4 text-lg font-extrabold text-white"
          >
            <Square className="h-5 w-5" />
            <span>{lang === 'hi' ? 'सुनना बंद करें' : 'Stop Listening'}</span>
          </button>
        )}

        <button
          onClick={() => {
            stopLive();
            if (confirmedTranscript.trim()) {
              const current = confirmedAnalysis.verdict === 'very_likely_scam' ? criticalSessionAnalysis(confirmedAnalysis) : confirmedAnalysis;
              const finalResult = applySessionSafetyFloor(current, peakAnalysis);
              onFinishToVerdict(confirmedTranscript, finalResult, demoRef.current);
            } else {
              onCancel();
            }
          }}
          className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl border-2 border-stone-900 bg-white px-5 py-4 text-lg font-extrabold text-stone-900 hover:bg-stone-100"
        >
          <PhoneOff className="h-5 w-5" />
          <span>
            {transcript.trim()
              ? lang === 'hi'
                ? 'कॉल काट दी — आगे बढ़ें'
                : 'Hung Up — Next Step'
              : lang === 'hi'
              ? 'वापस जाएं'
              : 'Back'}
          </span>
        </button>
      </div>

      {/* Stage-Safe Simulated Live Calls */}
      <div className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="mb-2 text-xs font-extrabold uppercase tracking-wide text-stone-500">
          {lang === 'hi'
            ? 'स्टेज डेमो / बिना माइक के लाइव कॉल टेस्ट करें:'
            : 'Stage-Safe Simulated Live Calls (No Mic Needed):'}
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {DEMO_SCENARIOS.slice(0, 4).map((sc) => (
            <button
              type="button"
              key={sc.id}
              onClick={() => startSimulatedCall(sc)}
              className="flex min-h-[52px] items-center justify-between gap-2 rounded-2xl border-2 border-[#D6CFC4] bg-[#FAF7F2] px-4 py-3 text-left text-sm font-extrabold text-stone-900 hover:border-red-400 hover:bg-red-50"
            >
              <span>{lang === 'hi' ? sc.titleHi : sc.titleEn}</span>
              <Play className="h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
