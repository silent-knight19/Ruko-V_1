import { checkRateLimit, fetchWithTimeout, guardApiRequest, readLimitedBody, BodyLimitError, jsonError, secureApiResponse } from './_guard';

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

  const invalid = guardApiRequest(req, 'multipart/form-data');
  if (invalid) return invalid;
  const limited = checkRateLimit(req, 20);
  if (limited) return limited;

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) {
    return new Response(JSON.stringify({ error: 'Groq server key not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let incoming: FormData;
  try {
    const bytes = await readLimitedBody(req, 4 * 1024 * 1024 + 32 * 1024);
    incoming = await new Response(bytes, { headers: { 'Content-Type': req.headers.get('Content-Type')! } }).formData();
  } catch (error) {
    return error instanceof BodyLimitError ? jsonError('Audio request too large', 413) : jsonError('Expected multipart form-data', 400);
  }

  const audio = incoming.get('audio');
  if (!audio || !(audio instanceof Blob) || audio.size === 0) {
    return new Response(JSON.stringify({ error: 'audio blob is required' }), { status: 400 });
  }
  if (
    audio.type &&
    !audio.type.startsWith('audio/') &&
    !audio.type.startsWith('video/webm') &&
    audio.type !== 'application/octet-stream'
  ) {
    return new Response(JSON.stringify({ error: 'Unsupported audio MIME type' }), {
      status: 415,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (audio.size > 4 * 1024 * 1024) {
    return new Response(JSON.stringify({ error: 'audio exceeds 4MB limit' }), {
      status: 413,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm';
  const forward = new FormData();
  forward.append('file', audio, `speech.${ext}`);
  forward.append('model', 'whisper-large-v3-turbo');
  const lang = incoming.get('lang');
  if (typeof lang === 'string' && /^(hi|en)(?:-IN)?$/i.test(lang.trim())) {
    forward.append('language', lang.trim().slice(0, 2).toLowerCase());
  }

  const res = await fetchWithTimeout('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
    },
    body: forward,
  }, 10000);

  if (!res.ok) {
    return new Response(JSON.stringify({ error: `Groq Whisper HTTP ${res.status}` }), {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const data = (await res.json()) as { text?: string };
  return new Response(JSON.stringify({ text: typeof data.text === 'string' ? data.text.trim() : '' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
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
