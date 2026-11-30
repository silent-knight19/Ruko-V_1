const ipHits = new Map<string, number[]>();
const instanceHits = new Map<string, number[]>();
const cooldowns = new Map<string, number>();

function tooManyRequests(): Response {
  return new Response(JSON.stringify({ error: 'Cloud service is temporarily busy; try again or use local mode.' }), {
    status: 429,
    headers: { 'Content-Type': 'application/json', 'Retry-After': '60' },
  });
}

export function checkRateLimit(req: Request, maxPerMin = 30, scope = 'default'): Response | null {
  // Vercel supplies the forwarding header. Do not accept arbitrary user IDs as quota keys.
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const ip = scope + ':' + (/^[0-9a-fA-F:.]{1,64}$/.test(forwarded) ? forwarded : 'unknown');
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (ipHits.get(ip) ?? []).filter((t) => t > windowStart);
  const aggregate = (instanceHits.get(scope) ?? []).filter(t => t > windowStart);
  if (aggregate.length >= maxPerMin * 4) return tooManyRequests();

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
  aggregate.push(now);
  instanceHits.set(scope, aggregate);
  return null;
}

// Optional shared quota. The default remains instance-local so existing deployments work.
// With both server-only Upstash credentials configured, each endpoint has an atomic daily cap.
// A configured limiter that fails is fail-closed for cloud requests; the browser still falls back locally.
export async function checkSharedQuota(scope: 'analyze' | 'tts' | 'stt', req?: Request): Promise<Response | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const required = process.env.RUKO_REQUIRE_SHARED_QUOTA === 'true';
  if (!url && !token && !required) return null;
  if (!url || !token) return jsonError('Cloud quota protection unavailable', 503);
  const defaults = { analyze: 300, tts: 500, stt: 150 };
  const configured = Number(process.env['RUKO_DAILY_' + scope.toUpperCase() + '_LIMIT']);
  const limit = Number.isSafeInteger(configured) && configured > 0 ? Math.min(configured, 100000) : defaults[scope];
  const now = new Date().toISOString();
  const day = now.slice(0, 10);
  const minute = now.slice(0, 16);
  const minuteLimit = { analyze: 25, tts: 40, stt: 10 }[scope];
  const forwarded = req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
  const client = /^[0-9a-fA-F:.]{1,64}$/.test(forwarded) ? forwarded.toLowerCase() : 'unknown';
  const clientLimit = { analyze: 15, tts: 25, stt: 8 }[scope];
  const script = "local d=tonumber(redis.call('GET',KEYS[1]) or '0'); local m=tonumber(redis.call('GET',KEYS[2]) or '0'); local c=tonumber(redis.call('GET',KEYS[3]) or '0'); if d>=tonumber(ARGV[1]) or m>=tonumber(ARGV[2]) or c>=tonumber(ARGV[3]) then return 0 end; local a=redis.call('INCR',KEYS[1]); local b=redis.call('INCR',KEYS[2]); if a==1 then redis.call('EXPIRE',KEYS[1],172800) end; if b==1 then redis.call('EXPIRE',KEYS[2],120) end; local x=redis.call('INCR',KEYS[3]); if x==1 then redis.call('EXPIRE',KEYS[3],120) end; return 1";
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token + ':' + client));
    const clientKey = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    const endpoint = new URL(url);
    if (endpoint.protocol !== 'https:' || !endpoint.hostname.endsWith('.upstash.io') || endpoint.username || endpoint.password) throw new Error('Invalid quota URL');
    const response = await fetchWithTimeout(endpoint.origin, {
      method: 'POST',
      signal: req?.signal,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(['EVAL', script, '3', 'ruko:{quota:' + scope + '}:day:' + day, 'ruko:{quota:' + scope + '}:minute:' + minute, 'ruko:{quota:' + scope + '}:client:' + minute + ':' + clientKey, String(limit), String(minuteLimit), String(clientLimit)]),
      redirect: 'error',
    }, 1500);
    if (!response.ok) throw new Error('Quota backend unavailable');
    const data = await response.json() as { result?: unknown };
    if (data.result === 1) return null;
    if (data.result === 0) return tooManyRequests();
    throw new Error('Invalid quota result');
  } catch {
    return jsonError('Cloud quota protection unavailable', 503);
  }
}

export function providerCoolingDown(provider: string): boolean {
  return (cooldowns.get(provider) ?? 0) > Date.now();
}
export function recordProviderFailure(provider: string, status: number): void {
  if (status === 429 || status >= 500) cooldowns.set(provider, Date.now() + 30000);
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
  maxBytes: number,
  timeoutMs = 5000
): Promise<Uint8Array> {
  const declared = message.headers.get('content-length');
  if (declared && Number(declared) > maxBytes) throw new BodyLimitError('Body too large');
  if (!message.body) return new Uint8Array(0);
  const reader = message.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Body read timeout'));
      void reader.cancel().catch(() => {});
    }, timeoutMs);
  });
  try {
    while (true) {
      const { value, done } = await Promise.race([reader.read(), deadline]);
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new BodyLimitError('Body too large');
      }
      chunks.push(value);
    }
  } finally {
    if (timer !== undefined) clearTimeout(timer);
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
  const abort = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  init.signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const upstream = await fetch(url, { ...init, redirect: 'error', signal: controller.signal });
    // Keep the timeout active until the entire upstream body has been consumed.
    // All existing clients buffer the response before use, including TTS.
    const bytes = await readLimitedBody(upstream, 8 * 1024 * 1024, timeoutMs);
    const headers = new Headers();
    const type = upstream.headers.get('Content-Type');
    if (type) headers.set('Content-Type', type);
    return new Response(bytes.byteLength ? bytes : null, { status: upstream.status, headers });
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', abort);
  }
}
