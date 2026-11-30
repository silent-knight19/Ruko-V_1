import { maskSensitiveInfo } from '../src/engine/scamEngine';
import { checkRateLimit, fetchWithTimeout, guardApiRequest, readLimitedJson, BodyLimitError, jsonError, secureApiResponse, checkSharedQuota, providerCoolingDown, recordProviderFailure } from './_guard';

export const config = {
  runtime: 'edge',
};

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const invalid = guardApiRequest(req, 'application/json');
  if (invalid) return invalid;
  const limited = checkRateLimit(req, 25, 'tts');
  if (limited) return limited;

  const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Deepgram server key not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let parsed: unknown;
  try {
    parsed = await readLimitedJson(req, 12 * 1024);
  } catch (error) {
    return error instanceof BodyLimitError ? jsonError('Request body too large', 413) : jsonError('Invalid JSON body', 400);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return new Response(JSON.stringify({ error: 'Expected JSON object body' }), { status: 400 });
  }
  const body = parsed as { text?: unknown; lang?: unknown };

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) {
    return new Response(JSON.stringify({ error: 'text is required' }), { status: 400 });
  }
  if (text.length > 600) {
    return new Response(JSON.stringify({ error: 'text exceeds 600 character limit' }), {
      status: 413,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const configured = process.env.DEEPGRAM_MODEL?.trim() || 'flux-anjali-hi';
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const model =
    !hasDevanagari && body.lang === 'en' && configured.endsWith('-hi')
      ? 'aura-2-thalia-en'
      : configured;

  const base = model.startsWith('flux-')
    ? 'https://api.deepgram.com/v2/speak'
    : 'https://api.deepgram.com/v1/speak';

  if (providerCoolingDown('deepgram')) return jsonError('Cloud speech temporarily unavailable', 503);
  const quota = await checkSharedQuota('tts', req);
  if (quota) return quota;
  const dgRes = await fetchWithTimeout(`${base}?model=${encodeURIComponent(model)}`, {
    method: 'POST',
    signal: req.signal,
    headers: {
      Authorization: `Token ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: maskSensitiveInfo(text).maskedText }),
  }, 7000);

  if (!dgRes.ok) {
    recordProviderFailure('deepgram', dgRes.status);
    return new Response(JSON.stringify({ error: `Deepgram HTTP ${dgRes.status}` }), {
      status: dgRes.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const mediaType = dgRes.headers.get('Content-Type') || 'audio/mpeg';
  if (!/^audio\//i.test(mediaType) && mediaType !== 'application/octet-stream') return jsonError('Invalid audio response', 502);
  return new Response(dgRes.body, {
    status: 200,
    headers: {
      'Content-Type': dgRes.headers.get('Content-Type') || 'audio/mpeg',
      'X-Deepgram-Model': model,
    },
  });
}

// The Edge runtime requires a default export. All response paths receive the same privacy headers.
export default async function handler(req: Request): Promise<Response> {
  try {
    return secureApiResponse(await handle(req));
  } catch {
    return secureApiResponse(jsonError('Upstream service unavailable', 502));
  }
}
