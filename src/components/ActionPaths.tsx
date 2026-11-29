import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  HeartHandshake,
  PhoneCall,
  Share2,
  ShieldCheck,
  Timer,
  Volume2,
} from 'lucide-react';
import type { EvidenceKitData, Language, TrustedContact } from '../types';
import { speakText } from '../voice/ttsService';

interface ActionPathsProps {
  mode: 'no_loss' | 'golden_hour' | 'family';
  lang: Language;
  scamSummary: string;
  trustedContact: TrustedContact;
  onSaveContact: (c: TrustedContact) => void;
  evidence: EvidenceKitData;
  onUpdateEvidence: (e: EvidenceKitData) => void;
  onOpenFamily: () => void;
  onBackToVerdict: () => void;
}

export function ActionPaths({
  mode,
  lang,
  scamSummary,
  trustedContact,
  onSaveContact,
  evidence,
  onUpdateEvidence,
  onOpenFamily,
  onBackToVerdict,
}: ActionPathsProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [familyCopied, setFamilyCopied] = useState(false);

  useEffect(() => {
    if (mode !== 'golden_hour') return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const buildEvidenceText = () =>
    [
      `Ruko (रुको) — 1930 Evidence Summary`,
      `Time of call: ${evidence.callTime || 'Not entered'}`,
      `Caller number: ${evidence.callerNumber || 'Not entered'}`,
      `Claimed identity: ${evidence.claimedIdentity || scamSummary}`,
      `Amount lost: ${evidence.amountLost || 'Not entered'}`,
      `Receiving UPI / Account: ${evidence.receivingUpiOrAccount || 'Not entered'}`,
      `Transaction Ref / UTR: ${evidence.transactionRef || 'Not entered'}`,
      evidence.ackNumber ? `1930 / Cybercrime Ack No: ${evidence.ackNumber}` : '',
    ]
      .filter(Boolean)
      .join('\n');

  const handleCopyEvidence = async () => {
    try {
      await navigator.clipboard.writeText(buildEvidenceText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadEvidence = () => {
    const blob = new Blob([buildEvidenceText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ruko-1930-evidence-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildFamilyMessage = () => {
    const details: string[] = [];
    if (evidence.amountLost) {
      details.push(lang === 'hi' ? `राशि: ${evidence.amountLost}` : `Amount: ${evidence.amountLost}`);
    }
    if (evidence.receivingUpiOrAccount) {
      details.push(`UPI/Acc: ${evidence.receivingUpiOrAccount}`);
    }
    if (evidence.transactionRef) {
      details.push(`UTR: ${evidence.transactionRef}`);
    }
    if (evidence.ackNumber) {
      details.push(`1930 Ack: ${evidence.ackNumber}`);
    }
    const extra = details.length > 0 ? ` (${details.join(' | ')})` : '';
    return lang === 'hi'
      ? `रुको अलर्ट: मुझे एक संदिग्ध कॉल आया (${scamSummary})। समय: ${
          evidence.callTime || 'अभी'
        }। कॉलर नंबर: ${evidence.callerNumber || 'अज्ञात'}${extra}। कृपया मुझे अभी कॉल करें।`
      : `Ruko Alert: I just got a suspected scam call (${scamSummary}). Time: ${
          evidence.callTime || 'Just now'
        }. Caller: ${evidence.callerNumber || 'Unknown'}${extra}. Please call me now.`;
  };

  const whatsappUrl = (() => {
    const cleanPhone = trustedContact.phone.replace(/\D/g, '');
    const prefix = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const msg = encodeURIComponent(buildFamilyMessage());
    return prefix ? `https://wa.me/${prefix}?text=${msg}` : `https://wa.me/?text=${msg}`;
  })();

  if (mode === 'no_loss') {
    return (
      <div className="space-y-5">
        <div className="rounded-3xl border-2 border-emerald-600 bg-emerald-50 p-6">
          <div className="flex items-center gap-3 text-emerald-900">
            <ShieldCheck className="h-9 w-9 shrink-0" />
            <h2 className="text-2xl font-extrabold">
              {lang === 'hi' ? 'अच्छा किया! पैसे सुरक्षित हैं।' : 'Well done! Your money is safe.'}
            </h2>
          </div>
          <p className="mt-2 text-base font-medium text-emerald-900">
            {lang === 'hi'
              ? 'पैसे नहीं गए हैं, तो नंबर ब्लॉक करें और Chakshu पर रिपोर्ट करें। अगर OTP/PIN या कोई गोपनीय जानकारी दी गई है, तो 1930 पर भी संपर्क करें।'
              : 'Since no money was lost, block the number and report it on Chakshu. If you shared an OTP/PIN or credentials, also contact 1930.'}
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
          <a
            href="https://sancharsaathi.gov.in/sfc/"
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[58px] w-full items-center justify-between rounded-2xl bg-stone-900 px-5 py-4 text-lg font-extrabold text-white hover:bg-stone-800"
          >
            <span>
              {lang === 'hi'
                ? '1. Chakshu (संचार साथी) पर रिपोर्ट करें'
                : '1. Report on Chakshu (Sanchar Saathi)'}
            </span>
            <ExternalLink className="h-5 w-5" />
          </a>

          <button
            onClick={onOpenFamily}
            className="flex min-h-[58px] w-full items-center justify-between rounded-2xl bg-amber-500 px-5 py-4 text-lg font-extrabold text-stone-950 hover:bg-amber-400"
          >
            <span>
              {lang === 'hi' ? '2. परिवार को बताएं (Parivar Kavach)' : '2. Alert Family (Parivar Kavach)'}
            </span>
            <HeartHandshake className="h-6 w-6" />
          </button>

          <p className="text-xs font-medium text-stone-500">
            {lang === 'hi'
              ? 'नोट: सरकारी लिंक को आधिकारिक साइट (sancharsaathi.gov.in) पर जांचें।'
              : 'Note: Verify official URLs directly on sancharsaathi.gov.in.'}
          </p>
        </div>

        <button
          onClick={onBackToVerdict}
          className="w-full rounded-xl border border-stone-300 bg-white py-3 text-sm font-bold text-stone-700"
        >
          {lang === 'hi' ? '← वापस जाएं' : '← Back to Verdict'}
        </button>
      </div>
    );
  }

  if (mode === 'family') {
    return (
      <div className="space-y-5">
        <div className="rounded-3xl border-2 border-amber-500 bg-amber-50 p-6">
          <div className="flex items-center gap-3 text-amber-950">
            <HeartHandshake className="h-9 w-9 shrink-0" />
            <div>
              <h2 className="text-2xl font-extrabold">
                {lang === 'hi' ? 'परिवार कवच (Parivar Kavach)' : 'Parivar Kavach (Family Loop)'}
              </h2>
              <p className="text-sm font-medium text-amber-900">
                {lang === 'hi'
                  ? 'सिर्फ आपके फोन पर सुरक्षित रहता है — कोई लॉगिन नहीं।'
                  : 'Stored locally on your device only — no account needed.'}
              </p>
            </div>
          </div>
        </div>

        {/* One-time trusted contact setup */}
        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="text-base font-extrabold text-stone-900">
            {lang === 'hi' ? 'भरोसेमंद व्यक्ति चुनें' : 'Trusted Family Contact'}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={trustedContact.name}
              onChange={(e) => onSaveContact({ ...trustedContact, name: e.target.value })}
              placeholder={lang === 'hi' ? 'नाम (जैसे: बेटा रोहित)' : 'Name (e.g. Rohit)'}
              className="rounded-xl border border-stone-300 px-4 py-3 text-base font-medium"
            />
            <input
              type="tel"
              value={trustedContact.phone}
              onChange={(e) => onSaveContact({ ...trustedContact, phone: e.target.value })}
              placeholder={lang === 'hi' ? 'मोबाइल नंबर (10 अंक)' : 'Phone number'}
              className="rounded-xl border border-stone-300 px-4 py-3 text-base font-medium"
            />
          </div>

          <div className="rounded-xl bg-stone-100 p-3 text-sm font-medium text-stone-800">
            {buildFamilyMessage()}
          </div>

          <p className="text-xs font-semibold text-stone-600">
          {lang === 'hi'
            ? 'पहले से भरी जानकारी केवल सुझाव है। भेजने से पहले राशि, समय, नंबर और संदेश जांच लें; चुनी हुई जानकारी WhatsApp पर जाएगी।'
            : 'Pre-filled values are suggestions. Verify loss, time, recipient and the message before sharing; WhatsApp receives the details you choose to share.'}
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-base font-extrabold text-white hover:bg-emerald-500"
            >
              <Share2 className="h-5 w-5" />
              {lang === 'hi' ? 'WhatsApp से भेजें' : 'Send via WhatsApp'}
            </a>
            <button
              type="button"
              onClick={async () => {
                const text = buildFamilyMessage();
                if (navigator.share) {
                  try {
                    await navigator.share({ title: 'Ruko Alert', text });
                    return;
                  } catch (err) {
                    if (err instanceof Error && err.name === 'AbortError') return;
                  }
                }
                try {
                  await navigator.clipboard.writeText(text);
                  setFamilyCopied(true);
                  setTimeout(() => setFamilyCopied(false), 2000);
                } catch {
                  // Ignore clipboard failure
                }
              }}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-base font-extrabold text-white"
            >
              <Copy className="h-5 w-5" />
              {familyCopied
                ? lang === 'hi'
                  ? 'कॉपी हुआ ✓'
                  : 'Copied ✓'
                : lang === 'hi'
                ? 'संदेश शेयर / कॉपी करें'
                : 'Share / Copy Message'}
            </button>
          </div>
          {(trustedContact.name || trustedContact.phone) && (
            <button
              type="button"
              onClick={() => onSaveContact({ name: '', phone: '' })}
              className="min-h-[48px] w-full rounded-xl border border-red-200 bg-red-50 py-2 text-sm font-extrabold text-red-900 hover:bg-red-100"
            >
              {lang === 'hi' ? 'सेव किया गया परिवार डेटा मिटाएं' : 'Delete Saved Family Contact'}
            </button>
          )}
        </div>

        {/* Family Guide */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="text-base font-extrabold text-stone-900">
            {lang === 'hi'
              ? 'परिवार के लिए गाइड (कैसे मदद करें):'
              : 'Short Guide for Family (How to help):'}
          </h3>
          <ul className="mt-2.5 space-y-2 text-sm font-medium text-stone-700">
            <li>1. {lang === 'hi' ? 'पहले उन्हें शांति से कॉल करें। डांटें नहीं।' : 'Call them calmly first. Do not scold or blame.'}</li>
            <li>2. {lang === 'hi' ? 'पूछें कि क्या पैसे गए या कोई ऐप (AnyDesk) डाला गया।' : 'Check if money was sent or any remote app was installed.'}</li>
            <li>3. {lang === 'hi' ? 'अगर पैसे गए हैं तो तुरंत 1930 पर कॉल करवाएं और UPI PIN बदलवाएं।' : 'If money was sent, call 1930 immediately and reset UPI PINs.'}</li>
          </ul>
        </div>

        <button
          onClick={onBackToVerdict}
          className="w-full rounded-xl border border-stone-300 bg-white py-3 text-sm font-bold text-stone-700"
        >
          {lang === 'hi' ? '← वापस जाएं' : '← Back'}
        </button>
      </div>
    );
  }

  // Golden Hour Mode (A8 + B5)
  const goldenSteps = [
    {
      hi: 'अभी 1930 पर कॉल करें (नीचे स्क्रिप्ट पढ़ें)',
      en: 'Call 1930 right now (read script below)',
    },
    {
      hi: 'अपने बैंक के आधिकारिक नंबर पर कॉल कर लेनदेन रुकवाएं',
      en: 'Call your bank (card/app number) to block/hold transaction',
    },
    {
      hi: 'cybercrime.gov.in पर शिकायत दर्ज करें',
      en: 'File complaint on cybercrime.gov.in',
    },
    {
      hi: 'UPI PIN, बैंक पासवर्ड बदलें और AnyDesk जैसा ऐप हटाएं',
      en: 'Reset UPI PIN/passwords and uninstall any remote-access app',
    },
    {
      hi: 'परिवार को 1-टैप से बताएं',
      en: 'Alert your family with one tap',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Giant 1930 CTA + Timer */}
      <div className="rounded-3xl border-2 border-red-800 bg-red-700 p-6 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-extrabold uppercase tracking-wide">
            {lang === 'hi' ? 'गोल्डन ऑवर — हर मिनट कीमती है' : 'Golden Hour — Every Minute Counts'}
          </span>
          <span className="flex items-center gap-1.5 font-mono text-lg font-extrabold" title={lang === 'hi' ? 'बचाव शुरू हुए समय' : 'Time since recovery started'}>
            <Timer className="h-5 w-5" aria-hidden="true" />
            {formatTimer(elapsedSec)}
          </span>
        </div>

        <a
          href="tel:1930"
          className="mt-4 flex min-h-[68px] w-full items-center justify-center gap-3 rounded-2xl bg-white px-6 py-4 text-2xl font-extrabold text-red-800 shadow-md hover:bg-red-50"
        >
          <PhoneCall className="h-8 w-8" />
          <span>{lang === 'hi' ? 'अभी 1930 पर कॉल करें' : 'CALL 1930 NOW'}</span>
        </a>

        <div className="mt-3 rounded-2xl bg-black/20 p-3.5 text-sm font-semibold text-red-50">
          <div className="text-xs font-extrabold uppercase tracking-wide text-amber-200">
            {lang === 'hi' ? '1930 पर यह बोलें:' : 'Read this to 1930:'}
          </div>
          <p className="mt-1 leading-relaxed">
            {lang === 'hi'
              ? `“नमस्ते, मेरे साथ ऑनलाइन धोखा (${evidence.claimedIdentity || scamSummary}) हुआ है। समय: ${
                  evidence.callTime || 'अभी'
                }, राशि: ${evidence.amountLost || '___'}, UTR: ${
                  evidence.transactionRef || '___'
                }। कृपया लेनदेन तुरंत होल्ड करें।”`
              : `“Hello, I am reporting cyber fraud (${evidence.claimedIdentity || scamSummary}). Time: ${
                  evidence.callTime || 'just now'
                }, Amount: ${evidence.amountLost || '___'}, UTR: ${
                  evidence.transactionRef || '___'
                }. Please freeze the transaction immediately.”`}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <a
            href="https://cybercrime.gov.in"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-bold underline"
          >
            cybercrime.gov.in <ExternalLink className="h-4 w-4" />
          </a>
          <button
            onClick={() =>
              speakText(
                lang === 'hi'
                  ? 'गलती आपकी नहीं है। अभी 1930 पर कॉल करें और नीचे दी गई जानकारी बताएं।'
                  : 'It is not your fault. Call 1930 now and read out the details below.',
                lang
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-3 py-1 font-bold"
          >
            <Volume2 className="h-4 w-4" />
            {lang === 'hi' ? 'स्क्रिप्ट सुनें' : 'Listen'}
          </button>
        </div>
      </div>

      {/* Checklist */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5">
        <h3 className="mb-3 text-lg font-extrabold text-stone-900">
          {lang === 'hi' ? '5 ज़रूरी कदम:' : '5 Golden Hour Steps:'}
        </h3>
        <div className="space-y-2">
          {goldenSteps.map((st, idx) => (
            <button
              key={idx}
              onClick={() => setCheckedSteps((p) => ({ ...p, [idx]: !p[idx] }))}
              className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm font-bold transition ${
                checkedSteps[idx]
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 line-through'
                  : 'border-stone-200 bg-stone-50 text-stone-900'
              }`}
            >
              <CheckSquare className="h-5 w-5 shrink-0" />
              <span>{lang === 'hi' ? st.hi : st.en}</span>
            </button>
          ))}
        </div>
      </div>

      {/* B5: Evidence Kit */}
      <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-extrabold text-stone-900">
            {lang === 'hi' ? 'सबूत किट (1930 को बताने के लिए)' : 'Evidence Kit (Ready for 1930)'}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyEvidence}
              className="flex min-h-[48px] items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-bold text-white"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              {copied ? (lang === 'hi' ? 'कॉपी हुआ ✓' : 'Copied ✓') : lang === 'hi' ? 'कॉपी करें' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleDownloadEvidence}
              className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-100 px-4 py-2 text-sm font-bold text-stone-900 hover:bg-stone-200"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {lang === 'hi' ? 'सेव (.txt)' : 'Save (.txt)'}
            </button>
          </div>
        </div>

        <p className="text-xs font-semibold text-stone-600">
          {lang === 'hi'
            ? 'पहले से भरी राशि या समय केवल सुझाव हैं — 1930 पर बताने से पहले सही विवरण जांच लें।'
            : 'Pre-filled values are suggestions from the transcript — please verify exact loss and time before reporting.'}
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            value={evidence.callTime}
            onChange={(e) => onUpdateEvidence({ ...evidence, callTime: e.target.value })}
            placeholder={lang === 'hi' ? 'कॉल का समय' : 'Time of call'}
            className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-medium"
          />
          <input
            type="text"
            value={evidence.callerNumber}
            onChange={(e) => onUpdateEvidence({ ...evidence, callerNumber: e.target.value })}
            placeholder={lang === 'hi' ? 'कॉलर का नंबर' : 'Caller number'}
            className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-medium"
          />
          <input
            type="text"
            value={evidence.amountLost}
            onChange={(e) => onUpdateEvidence({ ...evidence, amountLost: e.target.value })}
            placeholder={lang === 'hi' ? 'कितने पैसे गए (₹)' : 'Amount lost (₹)'}
            className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-medium"
          />
          <input
            type="text"
            value={evidence.receivingUpiOrAccount}
            onChange={(e) =>
              onUpdateEvidence({ ...evidence, receivingUpiOrAccount: e.target.value })
            }
            placeholder={lang === 'hi' ? 'सामने वाले का UPI / खाता' : 'Receiver UPI / Account'}
            className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-medium"
          />
          <input
            type="text"
            value={evidence.transactionRef}
            onChange={(e) => onUpdateEvidence({ ...evidence, transactionRef: e.target.value })}
            placeholder={lang === 'hi' ? 'ट्रांज़ैक्शन / UTR नंबर' : 'Transaction / UTR Ref'}
            className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-medium"
          />
          <input
            type="text"
            value={evidence.ackNumber}
            onChange={(e) => onUpdateEvidence({ ...evidence, ackNumber: e.target.value })}
            placeholder={lang === 'hi' ? '1930 शिकायत नंबर (बाद में)' : '1930 Ack No. (note here)'}
            className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-medium"
          />
        </div>
      </div>

      <button
        onClick={onOpenFamily}
        className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-4 text-lg font-extrabold text-stone-950 hover:bg-amber-400"
      >
        <HeartHandshake className="h-6 w-6" />
        <span>{lang === 'hi' ? 'परिवार को बताएं (1-टैप)' : 'Tell Family (1-Tap)'}</span>
      </button>

      <div className="rounded-2xl bg-stone-100 p-4 text-center text-base font-bold text-stone-800">
        {lang === 'hi'
          ? '“गलती आपकी नहीं है। आपने सही कदम उठाया।”'
          : '“It is not your fault. You took the right step.”'}
      </div>
    </div>
  );
}
