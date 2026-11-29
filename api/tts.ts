export const config = {
  runtime: 'edge',
};

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Deepgram server key not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: { text?: string; lang?: string };
  try {
    body = (await req.json()) as { text?: string; lang?: string };
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 });
  }

  const text = body.text?.trim();
  if (!text) {
    return new Response(JSON.stringify({ error: 'text is required' }), { status: 400 });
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

  const dgRes = await fetch(`${base}?model=${encodeURIComponent(model)}`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text }),
  });

  if (!dgRes.ok) {
    return new Response(JSON.stringify({ error: `Deepgram HTTP ${dgRes.status}` }), {
      status: dgRes.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(dgRes.body, {
    status: 200,
    headers: {
      'Content-Type': dgRes.headers.get('Content-Type') || 'audio/mpeg',
      'X-Deepgram-Model': model,
    },
  });
}
