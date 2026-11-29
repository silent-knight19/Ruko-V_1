const ipHits = new Map<string, number[]>();

export function checkRateLimit(req: Request, maxPerMin = 30): Response | null {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (ipHits.get(ip) ?? []).filter((t) => t > windowStart);

  if (recent.length >= maxPerMin) {
    return new Response(JSON.stringify({ error: 'Too many requests, please try again shortly.' }), {
      status: 429,
      headers: { 'Content-Type': 'application/json', 'Retry-After': '60' },
    });
  }

  if (ipHits.size > 1000) {
    for (const [k, hits] of ipHits) {
      const valid = hits.filter((t) => t > windowStart);
      if (valid.length === 0) ipHits.delete(k);
      else ipHits.set(k, valid);
    }
    if (ipHits.size > 1000) {
      const oldestKey = ipHits.keys().next().value;
      if (oldestKey !== undefined) ipHits.delete(oldestKey);
    }
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return null;
}

export class BodyLimitError extends Error {}

export function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function secureApiResponse(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  return new Response(response.body, { status: response.status, headers });
}

// This protects against cross-site browser submissions, not direct API abuse.
export function guardApiRequest(req: Request, expectedType: string): Response | null {
  if (req.headers.get('sec-fetch-site') === 'cross-site') {
    return jsonError('Cross-site requests are not accepted', 403);
  }
  const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== expectedType) return jsonError('Unsupported content type', 415);
  return null;
}

export async function readLimitedBody(
  message: Request | Response,
  maxBytes: number
): Promise<Uint8Array> {
  const declared = message.headers.get('content-length');
  if (declared && Number(declared) > maxBytes) throw new BodyLimitError('Body too large');
  if (!message.body) return new Uint8Array(0);
  const reader = message.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new BodyLimitError('Body too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readLimitedJson(req: Request, maxBytes: number): Promise<unknown> {
  return JSON.parse(new TextDecoder().decode(await readLimitedBody(req, maxBytes)));
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const upstream = await fetch(url, { ...init, signal: controller.signal });
    // Keep the timeout active until the entire upstream body has been consumed.
    // All existing clients buffer the response before use, including TTS.
    const bytes = await readLimitedBody(upstream, 8 * 1024 * 1024);
    const headers = new Headers();
    const type = upstream.headers.get('Content-Type');
    if (type) headers.set('Content-Type', type);
    return new Response(bytes.byteLength ? bytes : null, { status: upstream.status, headers });
  } finally {
    clearTimeout(timer);
  }
}
