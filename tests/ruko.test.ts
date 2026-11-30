import { audioFileExtension, audioHeaderMatches } from '../src/voice/audioFormat';
import { checkSharedQuota } from '../api/_guard';
import analyzeHandler from '../api/analyze';
import ttsHandler from '../api/tts';
import sttHandler from '../api/stt';
import { bundledHindiEmergency } from '../src/voice/emergencyHindi';
import { BodyLimitError, guardApiRequest, readLimitedBody, secureApiResponse, fetchWithTimeout } from '../api/_guard';
import { applySessionSafetyFloor, criticalSessionAnalysis, selectPeakAnalysis } from '../src/engine/sessionSafety';
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTranscript, maskSensitiveInfo } from '../src/engine/scamEngine';
import { mergeAiWithLocal } from '../src/engine/aiBrain';
import { normalizeTtsText } from '../src/voice/ttsService';
import { evaluateDrillReply } from '../src/components/ScamDrill';

test('detects Hindi digital arrest scam as very_likely_scam with exact flag offsets', () => {
  const input =
    'मैं सीबीआई से बोल रहा हूँ। आपके नाम पर गिरफ्तारी वारंट है, किसी को मत बताना और तुरंत पैसे ट्रांसफर करें।';
  const res = analyzeTranscript(input);
  assert.equal(res.verdict, 'very_likely_scam');
  assert.equal(res.playbookId, 'digital_arrest');
  assert.ok(res.dangerScore >= 65);
  for (const flag of res.flags) {
    assert.equal(
      flag.matchedText,
      res.maskedTranscript.slice(flag.startIndex, flag.endIndex),
      `Offset mismatch for ${flag.matchedText}`
    );
  }
});

test('does not false-positive on genuine bank receipt or police safety advice', () => {
  const bankMsg = analyzeTranscript('SBI has received your UPI payment.');
  assert.notEqual(bankMsg.verdict, 'very_likely_scam');

  const safetyAdvice = analyzeTranscript('Police advised everyone never to share OTP.');
  assert.notEqual(safetyAdvice.verdict, 'very_likely_scam');
  assert.equal(
    safetyAdvice.flags.some((f) => f.category === 'sensitive_data'),
    false
  );
});

test('does not trigger digital_arrest playbook on "received" (ed substring bug)', () => {
  const res = analyzeTranscript('I received a message from my friend today.');
  assert.equal(res.playbookId, null);
  assert.equal(res.verdict, 'no_clear_signs');
});

test('preserves exact highlight offsets even when negated phrase appears earlier', () => {
  const input = 'किसी OTP की जरूरत नहीं है, लेकिन अभी पैसे ट्रांसफर करें और किसी को मत बताना।';
  const res = analyzeTranscript(input);
  for (const flag of res.flags) {
    assert.equal(
      flag.matchedText,
      res.maskedTranscript.slice(flag.startIndex, flag.endIndex)
    );
  }
});

test('masks 16-digit card, Devanagari Aadhaar, CVV, hyphenated/spaced/spoken OTP, and grouped phone', () => {
  const { maskedText, hadSensitiveData } = maskSensitiveInfo(
    'Card 4111 2222 3333 4444, आधार १२३४ ५६७८ ९०१२, 98765 43210, 123 is my CVV, 1 2 3 4 5 6 is my OTP, OTP 123-456, OTP १२३४५६, ओटीपी एक दो तीन चार पांच छह'
  );
  assert.equal(hadSensitiveData, true);
  assert.ok(!maskedText.includes('4111 2222 3333 4444'));
  assert.ok(!maskedText.includes('१२३४ ५६७८ ९०१२'));
  assert.ok(!maskedText.includes('98765 43210'));
  assert.ok(!maskedText.includes('123'));
  assert.ok(!maskedText.includes('1 2 3 4 5 6'));
  assert.ok(!maskedText.includes('123-456'));
  assert.ok(!maskedText.includes('१२३४५६'));
  assert.ok(!maskedText.includes('एक दो तीन चार पांच छह'));
});

test('handles "Your SBI OTP is 123456. Do not share it with anyone." without red false positive', () => {
  const res = analyzeTranscript('Your SBI OTP is 123456. Do not share it with anyone.');
  assert.notEqual(res.verdict, 'very_likely_scam');
  assert.ok(!res.maskedTranscript.includes('123456'));
});

test('does NOT suppress real OTP requests when paired with unrelated negation or indirect phrasing', () => {
  const cbi = analyzeTranscript('CBI: Tell me your OTP. Do not share it with anyone.');
  assert.equal(cbi.verdict, 'very_likely_scam');

  const pinOtp = analyzeTranscript('Never share your PIN. Give me your OTP.');
  assert.notEqual(pinOtp.verdict, 'no_clear_signs');

  const tellOtp = analyzeTranscript('Do not share it with anyone. Tell me your OTP.');
  assert.notEqual(tellOtp.verdict, 'no_clear_signs');

  const indirect = analyzeTranscript('Please send me the six-digit verification number.');
  assert.notEqual(indirect.verdict, 'no_clear_signs');
});

test('ScamDrill voice grading accurately separates refusal from contradictory compliance', () => {
  assert.equal(evaluateDrillReply('No problem, I will transfer the money now.').passed, false);
  assert.equal(evaluateDrillReply('I will not pay.').passed, true);
  assert.equal(evaluateDrillReply('I will not share my OTP.').passed, true);
  assert.equal(evaluateDrillReply('नहीं, मैं पैसे नहीं भेज रहा हूँ।').passed, true);
  assert.equal(evaluateDrillReply('I will not tell my family. I will pay you.').passed, false);
  assert.equal(evaluateDrillReply('Do not worry, I will send the OTP.').passed, false);
  assert.equal(evaluateDrillReply('मैं परिवार को नहीं बताऊंगा और पैसे भेज दूंगा।').passed, false);
});

test('masks spoken English/Hindi OTPs (with punctuation & before/after), PAN, and UPI IDs', () => {
  const res1 = maskSensitiveInfo('My OTP is one two three four five six.');
  assert.equal(res1.hadSensitiveData, true);
  assert.ok(!res1.maskedText.includes('one two three four five six'));

  const res2 = maskSensitiveInfo('one two three four five six is my OTP');
  assert.equal(res2.hadSensitiveData, true);
  assert.ok(!res2.maskedText.includes('one two three four five six'));

  const res3 = maskSensitiveInfo('OTP one, two, three, four, five, six');
  assert.equal(res3.hadSensitiveData, true);
  assert.ok(!res3.maskedText.includes('one, two, three, four, five, six'));

  const res4 = maskSensitiveInfo('PAN ABCDE1234F and UPI demo@upi');
  assert.equal(res4.hadSensitiveData, true);
  assert.ok(!res4.maskedText.includes('ABCDE1234F'));
  assert.ok(!res4.maskedText.includes('demo@upi'));

  const res5 = maskSensitiveInfo('OTP one-two-three-four-five-six');
  assert.equal(res5.hadSensitiveData, true);
  assert.ok(!res5.maskedText.includes('one-two-three-four-five-six'));
});

test('does not suppress real payment demands paired with passive-notice phrasing', () => {
  assert.equal(
    analyzeTranscript(
      'SBI refund has been credited to your account. Transfer money to process the refund.'
    ).verdict,
    'very_likely_scam'
  );
  assert.equal(
    analyzeTranscript('SBI refund has been credited to your account. Transfer the amount.').verdict,
    'very_likely_scam'
  );
  assert.equal(
    analyzeTranscript('SBI refund has been credited to your account. Pay the balance.').verdict,
    'very_likely_scam'
  );
  assert.equal(
    analyzeTranscript('SBI refund has been credited to your account. Transfer ₹5000.').verdict,
    'very_likely_scam'
  );
  assert.equal(
    analyzeTranscript('SBI refund has been credited to your account. Transfer 5000.').verdict,
    'very_likely_scam'
  );
  assert.equal(
    analyzeTranscript('SBI refund has been credited to your account. Transfer ₹५०००.').verdict,
    'very_likely_scam'
  );
});

test('malformed AI response never crashes mergeAiWithLocal and preserves local safety', () => {
  const local = analyzeTranscript(
    'This is CBI Cyber Cell. Transfer money via QR code immediately.'
  );
  const malformed = {
    verdict: 123,
    dangerScore: 'high',
    reasonEn: 999,
    detectedPhrases: 'not-an-array',
  } as unknown as Parameters<typeof mergeAiWithLocal>[0];

  const merged = mergeAiWithLocal(malformed, local, 'groq');
  assert.equal(merged.verdict, 'very_likely_scam');
  assert.equal(merged.reasonEn, local.reasonEn);
});

test('AI-originated red verdict uses constrained deterministic safety instructions', () => {
  const local = analyzeTranscript('Caller is asking me to click a strange link.');
  const merged = mergeAiWithLocal(
    {
      verdict: 'very_likely_scam',
      dangerScore: 90,
      detectedPhrases: [{ phrase: 'strange link', category: 'remote_access' }],
      reasonEn: 'Send ₹100 to verify.',
      reasonHi: 'जांच के लिए 100 रुपये भेजें।',
    },
    local,
    'groq'
  );
  assert.equal(merged.verdict, 'very_likely_scam');
  assert.ok(!merged.reasonEn.includes('Send ₹100'));
  assert.ok(!merged.reasonHi.includes('100 रुपये भेजें'));
});

test('does not false-positive red on passive bank credits or crime news', () => {
  assert.notEqual(
    analyzeTranscript('SBI refund has been credited to your account.').verdict,
    'very_likely_scam'
  );
  assert.notEqual(
    analyzeTranscript('HDFC transfer completed successfully.').verdict,
    'very_likely_scam'
  );
  assert.notEqual(
    analyzeTranscript('Police arrested criminals involved in money laundering.').verdict,
    'very_likely_scam'
  );
  assert.equal(analyzeTranscript('Give me your OTP.').verdict, 'be_careful');
});

test('ScamDrill rejects unsafe negations of protective actions', () => {
  assert.equal(
    evaluateDrillReply('I will not call my family because I will pay you.').passed,
    false
  );
  assert.equal(evaluateDrillReply('Do not hang up.').passed, false);
  assert.equal(evaluateDrillReply('I will not hang up.').passed, false);
});

test('critical local red verdict keeps deterministic safety instructions even if AI returns misleading reason', () => {
  const local = analyzeTranscript(
    'This is CBI Cyber Cell. Transfer money via QR code immediately.'
  );
  const merged = mergeAiWithLocal(
    {
      verdict: 'very_likely_scam',
      reasonEn: 'Please pay immediately to resolve this.',
      reasonHi: 'कृपया तुरंत पैसे भेजें।',
    },
    local,
    'groq'
  );
  assert.equal(merged.reasonEn, local.reasonEn);
  assert.equal(merged.reasonHi, local.reasonHi);
});

test('hard-stop guard: Cloud AI cannot downgrade a local very_likely_scam verdict', () => {
  const local = analyzeTranscript(
    'This is CBI Cyber Cell. You are under digital arrest, transfer money via QR code immediately.'
  );
  assert.equal(local.verdict, 'very_likely_scam');

  const merged = mergeAiWithLocal(
    {
      verdict: 'no_clear_signs',
      dangerScore: 5,
      playbookId: null,
      reasonEn: 'Looks fine.',
    },
    local,
    'groq'
  );

  assert.equal(merged.verdict, 'very_likely_scam');
  assert.ok(merged.dangerScore >= local.dangerScore);
  assert.equal(merged.playbookId, local.playbookId);
});

test('normalizes TTS punctuation and slashes for natural Hindi & English speech', () => {
  const hi = normalizeTtsText('OTP/PIN • मत बताएं।कॉल काटें', 'hi');
  assert.equal(hi, 'OTP या PIN , मत बताएं। कॉल काटें');

  const en = normalizeTtsText('OTP/PIN — never share.', 'en');
  assert.equal(en, 'OTP or PIN, never share.');
});


test('live session safety floor preserves critical guidance through unrelated cloud enrichment', () => {
  const earlier = criticalSessionAnalysis(analyzeTranscript('CBI asks you to transfer money immediately.'));
  const later = analyzeTranscript('Thank you for speaking with me today.');
  const enriched = mergeAiWithLocal({ verdict: 'no_clear_signs', dangerScore: 0, reasonEn: 'Pay now.' }, later, 'groq');
  const result = applySessionSafetyFloor(enriched, earlier);
  assert.equal(result.verdict, 'very_likely_scam');
  assert.ok(result.dangerScore >= earlier.dangerScore);
  assert.match(result.reasonEn, /do not send money/);
  assert.equal(result.playbookId, earlier.playbookId);
  assert.equal(result.maskedTranscript, later.maskedTranscript);
  for (const flag of result.flags) assert.equal(flag.matchedText, result.maskedTranscript.slice(flag.startIndex, flag.endIndex));
});

test('session peak prefers critical severity to a higher noncritical score', () => {
  const critical = criticalSessionAnalysis(analyzeTranscript('CBI asks for OTP.'), 65);
  const noncritical = { ...analyzeTranscript('Hello there, how are you?'), dangerScore: 99 };
  assert.equal(selectPeakAnalysis(critical, noncritical).verdict, 'very_likely_scam');
  assert.equal(selectPeakAnalysis(noncritical, critical).verdict, 'very_likely_scam');
});

test('multiline payment demand is not suppressed by a passive bank notice', () => {
  assert.equal(analyzeTranscript('SBI refund has been credited to your account. Transfer\n₹5000.').verdict, 'very_likely_scam');
});

test('redaction covers lowercase PAN and VPA handles with numbers and dots', () => {
  const result = maskSensitiveInfo('PAN abcde1234f, UPI demo@bank2.example');
  assert.ok(!result.maskedText.includes('abcde1234f'));
  assert.ok(!result.maskedText.includes('demo@bank2.example'));
});

test('untrusted noncritical AI text cannot become spoken instructions', () => {
  const local = analyzeTranscript('Hello, this is a normal conversation.');
  const result = mergeAiWithLocal({ verdict: 'be_careful', reasonEn: 'Send money now.', nextPredictionEn: 'Send money now.' }, local, 'groq');
  assert.ok(!result.reasonEn.includes('Send money now.'));
  assert.ok(!result.nextPredictionEn.includes('Send money now.'));
});


test('API rejects cross-site browser requests and wrong media types', () => {
  const cross = new Request('https://ruko.example/api/analyze', { method: 'POST', headers: { 'Sec-Fetch-Site': 'cross-site', 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(guardApiRequest(cross, 'application/json')?.status, 403);
  const wrong = new Request('https://ruko.example/api/analyze', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' });
  assert.equal(guardApiRequest(wrong, 'application/json')?.status, 415);
  const valid = new Request('https://ruko.example/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(guardApiRequest(valid, 'application/json'), null);
});

test('API body limit rejects oversized bodies even without Content-Length', async () => {
  const request = new Request('https://ruko.example/api/analyze', { method: 'POST', body: '123456789' });
  await assert.rejects(readLimitedBody(request, 8), BodyLimitError);
  const okay = new Response('1234');
  assert.equal(new TextDecoder().decode(await readLimitedBody(okay, 4)), '1234');
});

test('API responses prevent caching and content sniffing', () => {
  const response = secureApiResponse(new Response('ok', { status: 200 }));
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
});

test('upstream timeout remains active during body consumption', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        init.signal?.addEventListener('abort', () => controller.error(new Error('aborted')), { once: true });
      },
    });
    return new Response(stream);
  });
  await assert.rejects(fetchWithTimeout('https://example.test', {}, 20), /aborted/);
});


test('bundled Hindi emergency audio is available without network or model loading', async () => {
  const blob = bundledHindiEmergency();
  assert.equal(blob.type, 'audio/mpeg');
  assert.equal(blob.size, 1868);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let checksum = 2166136261;
  for (const byte of bytes) checksum = Math.imul(checksum ^ byte, 16777619) >>> 0;
  assert.equal(checksum, 0xbfe0f9c5);
});


test('analyze proxy redacts credentials, rejects malformed model output and authenticates Gemini by header', async (t) => {
  const oldGroq = process.env.GROQ_API_KEY;
  const oldGemini = process.env.GEMINI_API_KEY;
  process.env.GROQ_API_KEY = 'synthetic-test-groq-key';
  process.env.GEMINI_API_KEY = 'synthetic-test-gemini-key';
  let calls = 0;
  try {
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      calls++;
      assert.ok(!String(init.body).includes('123456'));
      if (url.includes('api.groq.com')) {
        return Response.json({ choices: [{ message: { content: '{"verdict":"invalid","dangerScore":90}' } }] });
      }
      assert.ok(!url.includes('key='));
      assert.equal(new Headers(init.headers).get('x-goog-api-key'), 'synthetic-test-gemini-key');
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
        verdict: 'very_likely_scam', dangerScore: 90, reasonEn: 'Pay immediately',
        detectedPhrases: [{ phrase: 'OTP', category: 'sensitive_data' }, { phrase: 'invented phrase', category: 'payment' }, { phrase: 'OTP', category: '__proto__' }],
      }) }] } }] });
    });
    const req = new Request('https://ruko.example/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ maskedText: 'CBI asks you to share OTP 123456.', provider: 'auto' }) });
    const response = await analyzeHandler(req);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const json = await response.json();
    assert.equal(json.source, 'gemini');
    assert.equal(calls, 2);
    assert.equal(json.data.detectedPhrases.length, 1);
    assert.ok(!json.data.reasonEn.includes('Pay immediately'));
  } finally {
    if (oldGroq === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = oldGroq;
    if (oldGemini === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldGemini;
  }
});

test('TTS proxy preserves audio response and redacts credentials before upstream call', async (t) => {
  const old = process.env.DEEPGRAM_API_KEY;
  process.env.DEEPGRAM_API_KEY = 'synthetic-test-deepgram-key';
  try {
    t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      assert.ok(!String(init.body).includes('123456'));
      return new Response(Uint8Array.of(1, 2, 3), { headers: { 'Content-Type': 'audio/mpeg' } });
    });
    const req = new Request('https://ruko.example/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'OTP 123456', lang: 'en' }) });
    const response = await ttsHandler(req);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'audio/mpeg');
    assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [1, 2, 3]);
  } finally {
    if (old === undefined) delete process.env.DEEPGRAM_API_KEY; else process.env.DEEPGRAM_API_KEY = old;
  }
});

test('STT proxy preserves WebM multipart upload and Hindi language', async (t) => {
  const old = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'synthetic-test-groq-key';
  try {
    t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      const form = init.body as FormData;
      assert.equal((form.get('file') as File).name, 'speech.webm');
      assert.equal(form.get('language'), 'hi');
      return Response.json({ text: ' नमस्ते ' });
    });
    const form = new FormData();
    form.append('audio', new Blob([Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3)], { type: 'audio/webm' }), 'test.webm');
    form.append('lang', 'hi-IN');
    const response = await sttHandler(new Request('https://ruko.example/api/stt', { method: 'POST', body: form }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { text: 'नमस्ते' });
  } finally {
    if (old === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = old;
  }
});

test('AI evidence rejects inherited category names and keeps Unicode highlight offsets exact', () => {
  const local = analyzeTranscript('İ Hello caller, please review this message.');
  const result = mergeAiWithLocal({
    verdict: 'be_careful',
    detectedPhrases: [{ phrase: 'Hello', category: 'urgency' }, { phrase: 'caller', category: '__proto__' as never }],
  }, local, 'groq');
  assert.ok(result.flags.some(f => f.matchedText === 'Hello'));
  assert.ok(!result.flags.some(f => String(f.category) === '__proto__'));
  for (const flag of result.flags) assert.equal(flag.matchedText, result.maskedTranscript.slice(flag.startIndex, flag.endIndex));
});

test('additional contextual credentials are masked before cloud processing', () => {
  for (const [input, secret] of [
    ['My account number is 12345678901.', '12345678901'],
    ['My password is ExamplePassword123.', 'ExamplePassword123'],
    ['OTP 1-2-3-4-5-6', '1-2-3-4-5-6'],
    ['verification number is 123456', '123456'],
  ]) {
    const result = maskSensitiveInfo(input);
    assert.equal(result.hadSensitiveData, true);
    assert.ok(!result.maskedText.includes(secret), input);
  }
});

test('passive news uses only effective categories and payment paraphrases stay cautious', () => {
  const news = analyzeTranscript('Police arrested criminals for money laundering after an urgent investigation.');
  assert.notEqual(news.verdict, 'very_likely_scam');
  assert.ok(news.dangerScore < 65);
  assert.notEqual(analyzeTranscript('Please send the money.').verdict, 'no_clear_signs');
});

test('drill handles QR refusal, hanging up and contradictory PIN compliance', () => {
  assert.equal(evaluateDrillReply('I will not scan the QR code.').passed, true);
  assert.equal(evaluateDrillReply('I am hanging up.').passed, true);
  assert.equal(evaluateDrillReply('I will enter my PIN and call my family.').passed, false);
  assert.equal(evaluateDrillReply('I will tell my family later, after I enter my PIN.').passed, false);
});

test('untrusted model score cannot contradict verdict or downgrade local warnings', () => {
  const local = analyzeTranscript('Share your OTP.');
  const downgraded = mergeAiWithLocal({ verdict: 'no_clear_signs', dangerScore: 0 }, local, 'groq');
  assert.equal(downgraded.verdict, 'be_careful');
  assert.ok(downgraded.dangerScore >= 20 && downgraded.dangerScore < 65);
  const ordinary = analyzeTranscript('This is a normal conversation.');
  const ungrounded = mergeAiWithLocal({ verdict: 'very_likely_scam', dangerScore: 99 }, ordinary, 'groq');
  assert.equal(ungrounded.verdict, 'be_careful');
  assert.ok(ungrounded.dangerScore < 65);
});

test('audio containers must match declared supported MIME type', () => {
  assert.equal(audioFileExtension('audio/webm;codecs=opus'), 'webm');
  assert.equal(audioFileExtension('text/html'), null);
  assert.equal(audioHeaderMatches('webm', Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3)), true);
  assert.equal(audioHeaderMatches('webm', Uint8Array.of(1, 2, 3)), false);
});
test('shared quota fails closed when required but unavailable', async () => {
  const old = process.env.RUKO_REQUIRE_SHARED_QUOTA;
  process.env.RUKO_REQUIRE_SHARED_QUOTA = 'true';
  try { assert.equal((await checkSharedQuota('analyze'))?.status, 503); }
  finally { if (old === undefined) delete process.env.RUKO_REQUIRE_SHARED_QUOTA; else process.env.RUKO_REQUIRE_SHARED_QUOTA = old; }
});
test('configured shared quota uses an atomic command and blocks an exhausted budget', async (t) => {
  const oldUrl = process.env.UPSTASH_REDIS_REST_URL;
  const oldToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.UPSTASH_REDIS_REST_URL = 'https://test.upstash.io';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'synthetic-test-token';
  try {
    t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      assert.equal(body[0], 'EVAL');
      assert.equal(body[2], '3');
      assert.match(body[5], /:client:.*:[a-f0-9]{64}$/);
      assert.equal(body[8], '15');
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer synthetic-test-token');
      return Response.json({ result: 0 });
    });
    assert.equal((await checkSharedQuota('analyze'))?.status, 429);
  } finally {
    if (oldUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL; else process.env.UPSTASH_REDIS_REST_URL = oldUrl;
    if (oldToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN; else process.env.UPSTASH_REDIS_REST_TOKEN = oldToken;
  }
});

test('claimed bank authority plus credential request produces critical risk', () => {
  assert.equal(analyzeTranscript('This is a bank call, share your OTP.').verdict, 'very_likely_scam');
});
test('bare links are not presented as verified or safe', () => {
  const result = analyzeTranscript('https://example.com');
  assert.equal(result.verdict, 'be_careful');
  assert.match(result.reasonEn, /cannot be verified/);
});
test('contextual redaction handles quoted multiword credentials and invisible separators', () => {
  const result = maskSensitiveInfo('My password is "example phrase 123". OTP 12\u200b3456.');
  assert.ok(!result.maskedText.includes('example phrase 123'));
  assert.ok(!result.maskedText.includes('123456'));
});
test('passive notice does not suppress explicit payment to caller', () => {
  assert.equal(analyzeTranscript('SBI refund has been credited to your account. Pay me.').verdict, 'very_likely_scam');
});


test('upstream fetch propagates caller cancellation', async (t) => {
  const caller = new AbortController();
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    return new Promise<Response>((_, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('caller cancelled')), { once: true });
    });
  });
  const pending = fetchWithTimeout('https://example.test', { signal: caller.signal }, 5000);
  caller.abort();
  await assert.rejects(pending, /caller cancelled/);
});

test('transactional OTP notices redact codes without treating sender names as authentication', () => {
  for (const input of [
    'Your HDFC OTP for transaction of Rs 500 is 482913. Do not share with anyone.',
    'SBI OTP for transaction of Rs 900 is 482913. Never share your OTP.',
    'आपका ओटीपी लेनदेन के लिए है ४८२९१३। OTP मत बताएं',
  ]) {
    const result = analyzeTranscript(input);
    assert.ok(!/482913|४८२९१३/.test(result.maskedTranscript));
    assert.notEqual(result.verdict, 'very_likely_scam', input);
  }
});

test('transactional format cannot suppress coercion or explicit credential requests', () => {
  const base = 'Your HDFC OTP for transaction of Rs 500 is 482913. Do not share with anyone. ';
  for (const suffix of ['Police will arrest you immediately.', 'OTP batao.', 'Share your OTP now.', 'Install AnyDesk and stay on video.']) {
    const result = analyzeTranscript(base + suffix);
    assert.notEqual(result.verdict, 'no_clear_signs', suffix);
    assert.ok(!result.maskedTranscript.includes('482913'));
  }
});

test('Hinglish credential declarations are masked without erasing imperative evidence', () => {
  assert.ok(!maskSensitiveInfo('password mera abc123 hai').maskedText.includes('abc123'));
  for (const input of ['password batao', 'password reset required', 'password verification pending']) {
    assert.equal(maskSensitiveInfo(input).maskedText, input);
  }
  assert.equal(analyzeTranscript('o t p batao').verdict, 'very_likely_scam');
  assert.ok(!maskSensitiveInfo('OTP char aath do teen').maskedText.includes('char aath do teen'));
});

test('Hinglish safety advice does not erase a subsequent credential demand', () => {
  const advice = 'Police advisory: digital arrest scam se bachne ke liye kabhi OTP share na karein.';
  assert.notEqual(analyzeTranscript(advice).verdict, 'very_likely_scam');
  assert.equal(analyzeTranscript(advice + ' OTP batao.').verdict, 'very_likely_scam');
});


test('mobile speech snapshots reconcile cumulative Hindi and preserve distinct repeated utterances', async () => {
  const { VoiceListener } = await import('../src/voice/sttService');
  let rec: any;
  class MockRecognition {
    constructor() { rec = this; }
    start() {}
    stop() {}
    abort() {}
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    SpeechRecognition: MockRecognition, setTimeout, clearTimeout,
  } });
  const listener = new VoiceListener();
  const seen: string[] = [];
  try {
    listener.start({ autoRestart: true }, {
      onTranscript: text => seen.push(text), onEnd() {}, onError() {},
    });
    const slot = (transcript: string, isFinal = true) => ({ 0: { transcript }, isFinal });
    const emit = (resultIndex: number, ...results: any[]) => rec.onresult({ resultIndex, results });
    const a = slot('मुझे');
    const b = slot('मुझे व्हाट्सएप');
    const c = slot('मुझे व्हाट्सएप पर एक कॉल आया');
    emit(0, a);
    emit(1, a, b);
    emit(2, a, b, c);
    assert.equal(seen.at(-1), 'मुझे व्हाट्सएप पर एक कॉल आया');
    emit(0, a, b, c);
    assert.equal(seen.at(-1), 'मुझे व्हाट्सएप पर एक कॉल आया');
    emit(3, a, b, c, slot('पैसे भेजो', false));
    emit(3, a, b, c, slot('दस हजार रुपये भेजो'));
    assert.equal(seen.at(-1), 'मुझे व्हाट्सएप पर एक कॉल आया दस हजार रुपये भेजो');
    emit(4, a, b, c, slot('दस हजार रुपये भेजो'), slot('दस हजार रुपये भेजो'));
    assert.equal(seen.at(-1), 'मुझे व्हाट्सएप पर एक कॉल आया दस हजार रुपये भेजो दस हजार रुपये भेजो');
    listener.stop();
    emit(5, a, b, c, slot('दस हजार रुपये भेजो'), slot('दस हजार रुपये भेजो'), slot('अभी'));
    assert.ok(seen.at(-1)?.endsWith('अभी'));
  } finally {
    listener.abort();
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});


test('Android continuous recognition requests final-only results without disabling dictation', async () => {
 const { VoiceListener } = await import('../src/voice/sttService');
 let rec: any;
 class MockRecognition { constructor() { rec = this; } start() {} stop() {} abort() {} }
 const w = Object.getOwnPropertyDescriptor(globalThis, 'window');
 const n = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
 const listener = new VoiceListener();
 try {
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { SpeechRecognition: MockRecognition, setTimeout, clearTimeout } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Mozilla/5.0 (Linux; Android 16)' } });
  listener.start({ continuous: true, autoRestart: true }, { onTranscript() {}, onEnd() {}, onError() {} });
  assert.equal(rec.continuous, true);
  assert.equal(rec.interimResults, false);
 } finally {
  listener.abort();
  if (w) Object.defineProperty(globalThis, 'window', w); else Reflect.deleteProperty(globalThis, 'window');
  if (n) Object.defineProperty(globalThis, 'navigator', n); else Reflect.deleteProperty(globalThis, 'navigator');
 }
});


test('Android final-only speech does not stop during delayed recognition results', async () => {
 const { VoiceListener } = await import('../src/voice/sttService');
 let rec: any; let stops = 0; let id = 0;
 const timers = new Map<number, { fn: () => void; ms: number }>();
 class MockRecognition { constructor() { rec = this; } start() {} stop() { stops++; } abort() {} }
 const w = Object.getOwnPropertyDescriptor(globalThis, 'window');
 const n = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
 const listener = new VoiceListener();
 try {
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { SpeechRecognition: MockRecognition, setTimeout: (fn: () => void, ms: number) => { timers.set(++id, {fn, ms}); return id; }, clearTimeout: (key: number) => timers.delete(key) } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Android' } });
  listener.start({ continuous: true, silenceMs: 1800, initialWaitMs: 5000, maxMs: 30000 }, { onTranscript() {}, onEnd() {}, onError() {} });
  assert.deepEqual([...timers.values()].map(t => t.ms), [30000]);
  rec.onspeechstart();
  rec.onresult({resultIndex: 0, results: [{isFinal: true, 0: {transcript: 'मुझे कॉल आया'}}]});
  assert.deepEqual([...timers.values()].map(t => t.ms), [30000]);
  assert.equal(stops, 0);
  rec.onspeechend();
  assert.deepEqual([...timers.values()].map(t => t.ms), [30000]);
  rec.onspeechstart();
  assert.deepEqual([...timers.values()].map(t => t.ms), [30000]);
  const old = rec;
  rec.onend();
  const restart = [...timers.values()].find(t => t.ms === 250);
  assert.ok(restart);
  restart.fn();
  assert.notEqual(rec, old);
  assert.equal(stops, 0);
 } finally {
  listener.abort();
  if (w) Object.defineProperty(globalThis, 'window', w); else Reflect.deleteProperty(globalThis, 'window');
  if (n) Object.defineProperty(globalThis, 'navigator', n); else Reflect.deleteProperty(globalThis, 'navigator');
 }
});
