export type Language = 'hi' | 'en';
export type Gender = 'male' | 'female';
export type TtsProvider = 'auto' | 'deepgram' | 'kokoro' | 'webspeech';
export type AiProvider = 'auto' | 'groq' | 'gemini' | 'local';
export type AiEngineSource = 'groq' | 'gemini' | 'local';

export type VerdictLevel = 'very_likely_scam' | 'be_careful' | 'no_clear_signs';

export type FlagCategory =
  | 'urgency'
  | 'authority'
  | 'fear'
  | 'isolation'
  | 'payment'
  | 'sensitive_data'
  | 'remote_access';

export type ScriptStage = 'hook' | 'authority' | 'fear' | 'isolation' | 'payment';

export type PlaybookId =
  | 'digital_arrest'
  | 'courier_parcel'
  | 'bank_kyc'
  | 'electricity'
  | 'lottery_refund'
  | 'family_emergency';

export interface DetectedFlag {
  category: FlagCategory;
  matchedText: string;
  startIndex: number;
  endIndex: number;
  labelHi: string;
  labelEn: string;
}

export interface AnalysisResult {
  maskedTranscript: string;
  hadSensitiveData: boolean;
  verdict: VerdictLevel;
  dangerScore: number; // 0 to 100
  flags: DetectedFlag[];
  categoriesPresent: FlagCategory[];
  currentStage: ScriptStage;
  reachedStages: ScriptStage[];
  playbookId: PlaybookId | null;
  reasonHi: string;
  reasonEn: string;
  nextPredictionHi: string;
  nextPredictionEn: string;
  isShortOrUnclear: boolean;
  aiSource?: AiEngineSource;
}

export interface SayThisLine {
  id: string;
  maleHi: string;
  femaleHi: string;
  en: string;
}

export interface Playbook {
  id: PlaybookId;
  titleHi: string;
  titleEn: string;
  stagePredictions: Record<ScriptStage, { hi: string; en: string }>;
  sayThisLines: SayThisLine[];
}

export interface DemoScenario {
  id: string;
  isScam: boolean;
  playbookId: PlaybookId | null;
  titleHi: string;
  titleEn: string;
  callerLabelHi: string;
  callerLabelEn: string;
  fullTranscript: string;
  liveLines: string[];
}

export interface TrustedContact {
  name: string;
  phone: string;
}

export interface EvidenceKitData {
  callTime: string;
  callerNumber: string;
  claimedIdentity: string;
  amountLost: string;
  receivingUpiOrAccount: string;
  transactionRef: string;
  ackNumber: string;
}

export type AppScreen =
  | 'home'
  | 'listening'
  | 'confirm'
  | 'verdict'
  | 'live_guardian'
  | 'money_gate'
  | 'no_loss'
  | 'golden_hour'
  | 'evidence_kit'
  | 'family_loop'
  | 'scam_drill'
  | 'message_check'
  | 'shopkeeper'
  | 'notice_check'
  | 'radar_digest'
  | 'privacy';
