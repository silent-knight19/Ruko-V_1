import { analyzeTranscript } from './scamEngine';
import type {
  AnalysisResult,
  DetectedFlag,
  FlagCategory,
  PlaybookId,
  ScriptStage,
  VerdictLevel,
} from '../types';

interface AiJsonResponse {
  verdict?: VerdictLevel;
  dangerScore?: number;
  playbookId?: PlaybookId | null;
  currentStage?: ScriptStage;
  reasonHi?: string;
  reasonEn?: string;
  nextPredictionHi?: string;
  nextPredictionEn?: string;
  detectedPhrases?: Array<{ phrase: string; category: FlagCategory }>;
}

const SYSTEM_PROMPT = `You are Ruko (रुको), a calm, protective Hindi-first scam-detection AI for everyday India.
Analyze the caller/message transcript (already PII-masked) and return ONLY valid JSON with these exact keys:
{
  "verdict": "very_likely_scam" | "be_careful" | "no_clear_signs",
  "dangerScore": number (0 to 100),
  "playbookId": "digital_arrest" | "courier_parcel" | "bank_kyc" | "electricity" | "lottery_refund" | "family_emergency" | null,
  "currentStage": "hook" | "authority" | "fear" | "isolation" | "payment",
  "reasonHi": "short calm Hindi sentence under 15 words, never blame the user",
  "reasonEn": "short calm English sentence under 15 words",
  "nextPredictionHi": "what the scammer will likely ask next in Hindi",
  "nextPredictionEn": "what the scammer will likely ask next in English",
  "detectedPhrases": [{ "phrase": "exact substring from transcript", "category": "urgency"|"authority"|"fear"|"isolation"|"payment"|"sensitive_data"|"remote_access" }]
}
Rules:
- NEVER return "safe". Even if no scam signs exist, use "no_clear_signs" and note it is not a guarantee.
- Any payment/UPI/QR demand, OTP/PIN request, or remote-access app from a claimed authority = "very_likely_scam".`;

const CATEGORY_LABELS: Record<FlagCategory, { hi: string; en: string }> = {
  urgency: { hi: 'जल्दबाज़ी / समय सीमा', en: 'Urgency / Deadline' },
  authority: { hi: 'नकली अधिकारी / संस्था', en: 'Claimed Authority' },
  fear: { hi: 'डर / गिरफ्तारी / धमकी', en: 'Fear / Legal Threat' },
  isolation: { hi: 'अकेला करना / चुप रहना', en: 'Isolation / Secrecy' },
  payment: { hi: 'पैसे / UPI / QR की मांग', en: 'Payment / QR Demand' },
  sensitive_data: { hi: 'OTP / PIN / गोपनीय डेटा', en: 'OTP / PIN / Sensitive Data' },
  remote_access: { hi: 'स्क्रीन शेयर / संदिग्ध लिंक', en: 'Remote Access / Link' },
};

function mergeAiWithLocal(
  ai: AiJsonResponse,
  localBaseline: AnalysisResult,
  source: 'groq' | 'gemini'
): AnalysisResult {
  const validVerdicts: VerdictLevel[] = ['very_likely_scam', 'be_careful', 'no_clear_signs'];
  const verdict =
    ai.verdict && validVerdicts.includes(ai.verdict) ? ai.verdict : localBaseline.verdict;

  const validStages: ScriptStage[] = ['hook', 'authority', 'fear', 'isolation', 'payment'];
  const currentStage =
    ai.currentStage && validStages.includes(ai.currentStage)
      ? ai.currentStage
      : localBaseline.currentStage;

  const maxIdx = validStages.indexOf(currentStage);
  const reachedStages =
    verdict === 'no_clear_signs' && localBaseline.reachedStages.length === 0
      ? []
      : validStages.slice(0, Math.max(1, maxIdx + 1));

  // Map AI-detected phrases to exact indices in maskedTranscript when possible
  const aiFlags: DetectedFlag[] = [];
  const lowerTranscript = localBaseline.maskedTranscript.toLowerCase();

  for (const item of ai.detectedPhrases ?? []) {
    if (!item?.phrase || !CATEGORY_LABELS[item.category]) continue;
    const idx = lowerTranscript.indexOf(item.phrase.toLowerCase());
    if (idx !== -1) {
      aiFlags.push({
        category: item.category,
        matchedText: localBaseline.maskedTranscript.slice(idx, idx + item.phrase.length),
        startIndex: idx,
        endIndex: idx + item.phrase.length,
        labelHi: CATEGORY_LABELS[item.category].hi,
        labelEn: CATEGORY_LABELS[item.category].en,
      });
    }
  }

  const mergedFlags = aiFlags.length > 0 ? aiFlags : localBaseline.flags;
  const categoriesPresent = Array.from(new Set(mergedFlags.map((f) => f.category)));

  return {
    ...localBaseline,
    verdict,
    dangerScore:
      typeof ai.dangerScore === 'number'
        ? Math.max(0, Math.min(100, Math.round(ai.dangerScore)))
        : localBaseline.dangerScore,
    playbookId: ai.playbookId !== undefined ? ai.playbookId : localBaseline.playbookId,
    currentStage,
    reachedStages,
    flags: mergedFlags,
    categoriesPresent:
      categoriesPresent.length > 0 ? categoriesPresent : localBaseline.categoriesPresent,
    reasonHi: ai.reasonHi || localBaseline.reasonHi,
    reasonEn: ai.reasonEn || localBaseline.reasonEn,
    nextPredictionHi: ai.nextPredictionHi || localBaseline.nextPredictionHi,
    nextPredictionEn: ai.nextPredictionEn || localBaseline.nextPredictionEn,
    aiSource: source,
  };
}

async function callGroq(maskedText: string, apiKey: string, model: string): Promise<AiJsonResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Transcript: ${maskedText}` },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Groq HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) throw new Error('Empty Groq response');
    return JSON.parse(raw) as AiJsonResponse;
  } finally {
    window.clearTimeout(timer);
  }
}

async function callGemini(
  maskedText: string,
  apiKey: string,
  model: string
): Promise<AiJsonResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: `Transcript: ${maskedText}` }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          // Low-thinking setting for fast real-time scam analysis
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) throw new Error('Empty Gemini response');
    return JSON.parse(raw) as AiJsonResponse;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Runs Ruko's AI Brain waterfall:
 * 1. Groq (Primary)
 * 2. Gemini with low thinking setting (Fallback 1)
 * 3. Deterministic Zero-Key Engine (Offline Fallback 2)
 */
export async function analyzeWithAiBrain(rawText: string): Promise<AnalysisResult> {
  // Always mask PII locally before any cloud call
  const localBaseline = analyzeTranscript(rawText);
  localBaseline.aiSource = 'local';

  if (localBaseline.isShortOrUnclear) {
    return localBaseline;
  }

  const groqKey = import.meta.env.VITE_GROQ_API_KEY?.trim();
  const groqModel = import.meta.env.VITE_GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile';

  if (groqKey) {
    try {
      const groqJson = await callGroq(localBaseline.maskedTranscript, groqKey, groqModel);
      return mergeAiWithLocal(groqJson, localBaseline, 'groq');
    } catch (err) {
      console.warn('Groq primary failed, falling back to Gemini:', err);
    }
  }

  const geminiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  const geminiModel = import.meta.env.VITE_GEMINI_MODEL?.trim() || 'gemini-2.5-flash';

  if (geminiKey) {
    try {
      const geminiJson = await callGemini(localBaseline.maskedTranscript, geminiKey, geminiModel);
      return mergeAiWithLocal(geminiJson, localBaseline, 'gemini');
    } catch (err) {
      console.warn('Gemini fallback failed, using local deterministic engine:', err);
    }
  }

  return localBaseline;
}
