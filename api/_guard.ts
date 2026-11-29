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
    ipHits.clear();
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return null;
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
