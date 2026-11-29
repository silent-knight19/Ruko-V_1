import { MAX_TRANSCRIPT_CHARS } from '../engine/riskPolicy';
import { useState } from 'react';
import {
  Check,
  MessageSquareWarning,
  QrCode,
  ShieldAlert,
  Store,
  Volume2,
} from 'lucide-react';
import type { Language } from '../types';
import { speakText } from '../voice/ttsService';

interface MessageCheckProps {
  lang: Language;
  onAnalyzeMessage: (text: string, isDemo?: boolean) => void;
  onBack: () => void;
}

const SAMPLE_SMS = [
  {
    labelHi: 'उदाहरण 1: बिजली कटने का SMS',
    labelEn: 'Example 1: Electricity Cut SMS',
    text: 'Dear Consumer, your electricity power will be disconnected tonight at 9:30 PM due to unpaid bill. Update immediately via bit.ly/bijli-pay-now or call 98XXXXXXXX.',
  },
  {
    labelHi: 'उदाहरण 2: बैंक KYC .apk लिंक',
    labelEn: 'Example 2: Bank KYC .apk Link',
    text: 'आपका SBI खाता आज बंद हो जाएगा। तुरंत KYC पूरा करने के लिए https://sbi-kyc-update.apk डाउनलोड करें और OTP डालें।',
  },
];

export function MessageCheck({ lang, onAnalyzeMessage, onBack }: MessageCheckProps) {
  const [msgText, setMsgText] = useState('');
  const [isDemo, setIsDemo] = useState(false);

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
            <MessageSquareWarning className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-2xl font-extrabold text-stone-900">
              {lang === 'hi' ? 'SMS / WhatsApp संदेश जांचें' : 'Check SMS / WhatsApp Message'}
            </h2>
            <p className="text-sm font-medium text-stone-600">
              {lang === 'hi'
                ? 'संदिग्ध मैसेज या लिंक पेस्ट करें। Ruko लिंक खोलकर उसकी असलियत नहीं जांचता।'
                : 'Paste suspicious text or a link. Ruko checks text patterns; it does not open links or verify domain reputation.'}
            </p>
          </div>
        </div>

        <textarea
          rows={4}
          maxLength={MAX_TRANSCRIPT_CHARS}
          value={msgText}
          onChange={(e) => { setIsDemo(false); setMsgText(e.target.value.slice(0, MAX_TRANSCRIPT_CHARS)); }}
          placeholder={
            lang === 'hi'
              ? 'यहाँ SMS या WhatsApp संदेश पेस्ट करें...'
              : 'Paste suspicious SMS or WhatsApp message here...'
          }
          className="mt-4 w-full rounded-2xl border-2 border-stone-300 p-4 text-base font-medium text-stone-900 focus:border-red-600 focus:outline-none"
        />

        <p className="mt-2 text-xs text-stone-600">{lang === 'hi' ? 'असली OTP, PIN, पासवर्ड या खाता नंबर हटाकर पेस्ट करें। अधिकतम 4000 अक्षर।' : 'Remove real OTPs, PINs, passwords and account numbers before pasting. Maximum 4000 characters.'}</p>
        <button
          onClick={() => onAnalyzeMessage(msgText, isDemo)}
          disabled={!msgText.trim()}
          className="mt-4 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-red-700 px-6 py-4 text-lg font-extrabold text-white hover:bg-red-600 disabled:opacity-40"
        >
          <Check className="h-6 w-6" />
          {lang === 'hi' ? 'संदेश जांचें' : 'Check Message'}
        </button>

        <div className="mt-5 space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wide text-stone-500">
            {lang === 'hi' ? 'उदाहरण पेस्ट करें:' : 'Try sample messages:'}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SAMPLE_SMS.map((s, idx) => (
              <button
                key={idx}
                onClick={() => { setIsDemo(true); setMsgText(s.text); }}
                className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-left text-xs font-bold text-stone-800 hover:bg-amber-50"
              >
                {lang === 'hi' ? s.labelHi : s.labelEn}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button
        onClick={onBack}
        className="w-full rounded-xl border border-stone-300 bg-white py-3 text-sm font-bold text-stone-700"
      >
        {lang === 'hi' ? '← होम पर जाएं' : '← Back Home'}
      </button>
    </div>
  );
}

interface ShopkeeperModeProps {
  lang: Language;
  onBack: () => void;
}

export function ShopkeeperMode({ lang, onBack }: ShopkeeperModeProps) {
  const [choice, setChoice] = useState<'receive' | 'pay' | null>(null);

  const goldenRuleHi =
    'पैसे लेने के लिए कभी भी UPI PIN नहीं डालना पड़ता और न ही कोई QR कोड स्कैन करना पड़ता है। अगर ग्राहक कहे "QR स्कैन करो पैसे आ जाएंगे", तो वह धोखा है!';
  const goldenRuleEn =
    'To RECEIVE money, you NEVER enter your UPI PIN or scan a QR code. If a buyer asks you to scan a QR or enter PIN to receive payment, it is 100% a scam!';

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-100 text-red-700">
              <Store className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-2xl font-extrabold text-stone-900">
                {lang === 'hi' ? 'दुकानदार सुरक्षा (QR / UPI जांच)' : 'Shopkeeper UPI / QR Shield'}
              </h2>
              <p className="text-sm font-medium text-stone-600">
                {lang === 'hi'
                  ? 'नकली QR कोड और Collect Request से बचें'
                  : 'Spot fake refund QR codes & UPI collect-request tricks'}
              </p>
            </div>
          </div>
          <button
            onClick={() => speakText(lang === 'hi' ? goldenRuleHi : goldenRuleEn, lang)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-700 text-white"
            aria-label="Listen to UPI rule"
          >
            <Volume2 className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5">
          <div className="mb-2 text-base font-extrabold text-stone-900">
            {lang === 'hi' ? 'अभी आपको क्या करना है?' : 'What are you trying to do right now?'}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              onClick={() => {
                setChoice('receive');
                void speakText(lang === 'hi' ? goldenRuleHi : goldenRuleEn, lang);
              }}
              className={`flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 p-4 text-base font-extrabold transition ${
                choice === 'receive'
                  ? 'border-red-700 bg-red-50 text-red-900'
                  : 'border-stone-200 bg-stone-50 text-stone-900 hover:border-red-300'
              }`}
            >
              <QrCode className="h-5 w-5" />
              {lang === 'hi' ? 'ग्राहक से पैसे लेने हैं' : 'Receive Money from Buyer'}
            </button>
            <button
              onClick={() => setChoice('pay')}
              className={`flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 p-4 text-base font-extrabold transition ${
                choice === 'pay'
                  ? 'border-stone-900 bg-stone-900 text-white'
                  : 'border-stone-200 bg-stone-50 text-stone-900 hover:border-stone-400'
              }`}
            >
              {lang === 'hi' ? 'किसी को पैसे भेजने हैं' : 'Pay Someone'}
            </button>
          </div>
        </div>

        {choice === 'receive' && (
          <div className="mt-4 rounded-2xl border-2 border-red-700 bg-red-700 p-5 text-white">
            <div className="flex items-center gap-2 text-lg font-extrabold">
              <ShieldAlert className="h-6 w-6 shrink-0" />
              <span>{lang === 'hi' ? 'रुको! PIN मत डालें!' : 'STOP! Do NOT enter PIN!'}</span>
            </div>
            <p className="mt-2 text-base font-medium">
              {lang === 'hi' ? goldenRuleHi : goldenRuleEn}
            </p>
          </div>
        )}

        {choice === 'pay' && (
          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
            <p className="text-base font-bold">
              {lang === 'hi'
                ? 'पैसे भेजने से पहले अपने साउंडबॉक्स या बैंक ऐप में नाम जांचें। अनजान लिंक या "रिफंड QR" पर PIN न डालें।'
                : 'Verify the receiver name in your UPI app before entering PIN. Never pay to "unlock" a refund or prize.'}
            </p>
          </div>
        )}
      </div>

      <button
        onClick={onBack}
        className="w-full rounded-xl border border-stone-300 bg-white py-3 text-sm font-bold text-stone-700"
      >
        {lang === 'hi' ? '← होम पर जाएं' : '← Back Home'}
      </button>
    </div>
  );
}
