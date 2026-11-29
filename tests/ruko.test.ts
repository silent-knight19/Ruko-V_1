import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTranscript, maskSensitiveInfo } from '../src/engine/scamEngine';
import { mergeAiWithLocal } from '../src/engine/aiBrain';
import { normalizeTtsText } from '../src/voice/ttsService';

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

test('masks Aadhaar, card, phone, and OTP both before and after keywords (including Devanagari)', () => {
  const { maskedText, hadSensitiveData } = maskSensitiveInfo(
    'मेरा आधार 1234 5678 9012 है, मोबाइल 9876543210 और 654321 is my OTP, PIN 4321 and १२३४ ५६७८ ९०१२'
  );
  assert.equal(hadSensitiveData, true);
  assert.ok(!maskedText.includes('1234 5678 9012'));
  assert.ok(!maskedText.includes('9876543210'));
  assert.ok(!maskedText.includes('654321'));
  assert.ok(!maskedText.includes('4321'));
  assert.ok(!maskedText.includes('१२३४ ५६७८ ९०१२'));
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
