import { checkRateLimit, fetchWithTimeout } from './_guard';

export const config = {
  runtime: 'edge',
};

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

function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return JSON.parse(fenced ? fenced[1].trim() : trimmed);
}

function sanitizeServerPii(text: string): string {
  return text
    .replace(/(?<![0-9०-९])([0-9०-९]{4}[\s-]?[0-9०-९]{4}[\s-]?[0-9०-९]{4}[\s-]?[0-9०-९]{4})(?![0-9०-९])/g, '[CARD-MASKED]')
    .replace(/(?<![0-9०-९])([0-9०-९]{4}[\s-]?[0-9०-९]{4}[\s-]?[0-9०-९]{4})(?![0-9०-९])/g, '[XXXX-XXXX-XXXX]')
    .replace(/(?<![0-9०-९])([6-9६-९][0-9०-९]{4}[\s-]?[0-9०-९]{5})(?![0-9०-९])/g, '[PHONE-MASKED]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[PAN-MASKED]')
    .replace(/\b[a-zA-Z0-9._-]+@[a-zA-Z]{2,}\b/g, '[UPI-MASKED]');
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const limited = checkRateLimit(req, 30);
  if (limited) return limited;

  let parsed: unknown;
  try {
    parsed = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return new Response(JSON.stringify({ error: 'Expected JSON object body' }), { status: 400 });
  }
  const body = parsed as { maskedText?: unknown; provider?: unknown };

  const rawMaskedText = typeof body.maskedText === 'string' ? body.maskedText.trim() : '';
  if (!rawMaskedText) {
    return new Response(JSON.stringify({ error: 'maskedText is required' }), { status: 400 });
  }
  if (rawMaskedText.length > 4000) {
    return new Response(JSON.stringify({ error: 'Transcript exceeds 4000 character limit' }), {
      status: 413,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const maskedText = sanitizeServerPii(rawMaskedText);

  const provider =
    body.provider === 'groq' || body.provider === 'gemini' || body.provider === 'auto'
      ? body.provider
      : 'auto';
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const groqModel = process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b';
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

  const errors: string[] = [];

  if ((provider === 'auto' || provider === 'groq') && groqKey) {
    try {
      const res = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: groqModel,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: `Transcript: ${maskedText}` },
          ],
        }),
      }, 4500);
      if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = json.choices?.[0]?.message?.content;
      if (!raw) throw new Error('Empty Groq response');
      return new Response(JSON.stringify({ source: 'groq', data: extractJson(raw) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Groq failed');
    }
  }

  if ((provider === 'auto' || provider === 'gemini') && geminiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        geminiModel
      )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

      const generationConfig: Record<string, unknown> = {
        temperature: 0.1,
        responseMimeType: 'application/json',
      };
      if (geminiModel.includes('2.5')) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }

      const res = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: `Transcript: ${maskedText}` }] }],
          generationConfig,
        }),
      }, 4500);
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const raw = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) throw new Error('Empty Gemini response');
      return new Response(JSON.stringify({ source: 'gemini', data: extractJson(raw) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Gemini failed');
    }
  }

  return new Response(
    JSON.stringify({ error: errors.join(' -> ') || 'No server AI keys configured' }),
    { status: 503, headers: { 'Content-Type': 'application/json' } }
  );
}
