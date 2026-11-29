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

test('masks Aadhaar, card, grouped phone, CVV, spaced OTP, and Devanagari OTP', () => {
  const { maskedText, hadSensitiveData } = maskSensitiveInfo(
    'मेरा आधार 1234 5678 9012 है, My number is 98765 43210, CVV 123, OTP is 1 2 3 4 5 6, OTP १२३४५६ and 654321 is my OTP'
  );
  assert.equal(hadSensitiveData, true);
  assert.ok(!maskedText.includes('1234 5678 9012'));
  assert.ok(!maskedText.includes('98765 43210'));
  assert.ok(!maskedText.includes('123'));
  assert.ok(!maskedText.includes('1 2 3 4 5 6'));
  assert.ok(!maskedText.includes('१२३४५६'));
  assert.ok(!maskedText.includes('654321'));
});

test('handles "Your SBI OTP is 123456. Do not share it with anyone." without red false positive', () => {
  const res = analyzeTranscript('Your SBI OTP is 123456. Do not share it with anyone.');
  assert.notEqual(res.verdict, 'very_likely_scam');
  assert.ok(!res.maskedTranscript.includes('123456'));
});

test('ScamDrill voice grading accurately separates refusal from compliance', () => {
  assert.equal(evaluateDrillReply('No problem, I will transfer the money now.').passed, false);
  assert.equal(evaluateDrillReply('I will not pay.').passed, true);
  assert.equal(evaluateDrillReply('I will not share my OTP.').passed, true);
  assert.equal(evaluateDrillReply('नहीं, मैं पैसे नहीं भेज रहा हूँ।').passed, true);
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
