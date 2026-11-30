import { consistentRiskScore } from './riskPolicy';
import { PLAYBOOKS } from '../data/playbooks';
import type {
  AnalysisResult,
  DetectedFlag,
  FlagCategory,
  PlaybookId,
  ScriptStage,
  VerdictLevel,
} from '../types';

interface CategoryRule {
  category: FlagCategory;
  labelHi: string;
  labelEn: string;
  weight: number;
  patterns: RegExp[];
}

// Helper note: JS \b only works for ASCII [a-zA-Z0-9_], so Devanagari keywords
// must be matched in separate patterns without \b.
const CATEGORY_RULES: CategoryRule[] = [
  {
    category: 'urgency',
    labelHi: 'जल्दबाज़ी / समय सीमा',
    labelEn: 'Urgency / Deadline',
    weight: 15,
    patterns: [
      /\b(abhi|turant|immediately|urgent|urgently|right now|today only|within \d+ (?:hour|hours|min|mins|minute|minutes)|2 ghante)\b/gi,
      /(?:दो घंटे|अभी|तुरंत|जल्दी|आज रात|5 मिनट|कुछ मिनट|इसी वक्त)/gi,
    ],
  },
  {
    category: 'authority',
    labelHi: 'नकली अधिकारी / संस्था',
    labelEn: 'Claimed Authority',
    weight: 20,
    patterns: [
      /\b(police|cbi|ncb|ed|customs|trai|cyber cell|crime branch|income tax|rbi|sbi|hdfc|icici|fedex|dhl|courthouse|supreme court|police station|head office)\b/gi,
      /\b(?:i am|i'm|we are|this is)\s+(?:calling\s+)?(?:from\s+)?(?:your\s+|the\s+|a\s+)?bank\b/gi,
      /(?:पुलिस|सीबीआई|कस्टम|क्राइम ब्रांच|साइबर सेल|बिजली विभाग|बिजली ऑफिस|बैंक|थाने|अधिकारी|इंस्पेक्टर|कोर्ट|सुप्रीम कोर्ट)/gi,
    ],
  },
  {
    category: 'fear',
    labelHi: 'डर / गिरफ्तारी / नुकसान की धमकी',
    labelEn: 'Fear / Legal Threat',
    weight: 25,
    patterns: [
      /\b(arrest|warrant|digital arrest|money laundering|drugs|illegal|case|fir|jail|court|sim block|account freeze|band ho jayega|kat jayegi|accident)\b/gi,
      /(?:गिरफ्तार|गिरफ्तारी|अरेस्ट|वारंट|केस|जेल|ड्रग्स|अवैध|बंद हो जाएगा|बंद हो|बंद कर|काट दी जाएगी|कनेक्शन|एक्सीडेंट|मुसीबत|ब्लॉक हो|फ्रीज)/gi,
    ],
  },
  {
    category: 'isolation',
    labelHi: 'अकेला करना / चुप रहने को कहना',
    labelEn: 'Isolation / Secrecy',
    weight: 28,
    patterns: [
      /\b(don'?t tell anyone|do not tell|stay on video|don'?t hang up|mat batana|kisi ko mat|phone mat katna|video call band mat)\b/gi,
      /(?:किसी को मत बताना|किसी से बात मत करना|किसी को फोन मत|वीडियो कॉल|कॉल मत काटना|बंद मत करना|फोन मत काटना)/gi,
    ],
  },
  {
    category: 'payment',
    labelHi: 'पैसे / UPI / QR की मांग',
    labelEn: 'Payment / QR Demand',
    weight: 35,
    patterns: [
      /\b(safe account|transfer|deposit|fine|penalty|fee|refund|lottery|prize|cashback|qr code|scan|send\s+(?:(?:me|us)\s+)?(?:the\s+)?money|pay\s+(?:now|me|us|the\s+(?:amount|balance|fee|fine))|upi pin|rs\.?\s*\d+)\b/gi,
      /\b(?:pay|transfer|deposit|send)\s+(?:(?:me|us|the)\s+)?(?:₹\s*|rs\.?\s*)?[0-9०-९]+/gi,
      /(?:पैसे|रुपये|ट्रांसफर|भेजें|भेजो|जमा|सेफ अकाउंट|क्यूआर|स्कैन|इनाम|लॉटरी|रिफंड|जुर्माना)/gi,
    ],
  },
  {
    category: 'sensitive_data',
    labelHi: 'OTP / PIN / गोपनीय जानकारी',
    labelEn: 'OTP / PIN / Sensitive Data',
    weight: 35,
    patterns: [
      /\b(otp|pin|upi pin|cvv|password|aadhaar|aadhar|pan card|atm|card number|(?:six|6|four|4)[- ]digit\s+(?:verification\s+)?(?:number|code)|verification\s+(?:number|code))\b/gi,
      /(?:ओटीपी|पिन|पासवर्ड|आधार|कार्ड नंबर|सीवीवी|वेरिफिकेशन\s*नंबर)/gi,
    ],
  },
  {
    category: 'remote_access',
    labelHi: 'स्क्रीन शेयर / रिमोट ऐप / संदिग्ध लिंक',
    labelEn: 'Remote Access / Suspicious Link',
    weight: 35,
    patterns: [
      /\b(anydesk|teamviewer|quicksupport|rustdesk|screen share|share screen|apk|download app)\b/gi,
      /(?:ऐप डाउनलोड|ऐप इंस्टॉल|स्क्रीन शेयर|कोड बताएं)/gi,
      /(https?:\/\/[^\s]*\.(?:apk|xyz|top|tk|ml|ga|cf)\b|bit\.ly\/[^\s]+|tinyurl\.com\/[^\s]+)/gi,
    ],
  },
];

// Negation / safety-advice phrases (e.g. "किसी OTP की जरूरत नहीं", "never share your OTP", "do not share it")
const NEGATED_OTP_PATTERN =
  /(?:never(?:\s+to)?|do not|don'?t|not to|no need to)\s+(?:share|give|send|tell|enter|ask(?:s|ing)?\s+for)\s+(?:(?:any\s+|your\s+)?(?:otp|pin|cvv|password|upi\s*pin|it)(?:\s+with\s+(?:anyone|anybody))?|with\s+(?:anyone|anybody))|(?:otp|pin|cvv|password)\s+(?:kisi\s+ko\s+)?(?:share\s+na\s+kar(?:ein|en)|mat\s+bata(?:yein|na|o)|mat\s+do)|(?:otp|pin|पैसे|ओटीपी|पिन)\s*(?:की जरूरत नहीं|नहीं चाहिए|न दें|मत बताएं|नहीं मांगता|not required|no need)/gi;

export function maskSensitiveInfo(text: string): {
  maskedText: string;
  hadSensitiveData: boolean;
} {
  let hadSensitiveData = false;
  // Strip invisible format characters that can split otherwise recognizable credentials.
  let masked = text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\bo\s*\.?\s*t\s*\.?\s*p\b/gi, 'OTP');

  // Explicit credential declarations only; never consume a demand verb as a password.
  masked = masked.replace(/((?:\bpassword\b|पासवर्ड)\s+(?:mera|meri|मेरा|मेरी)\s+)([^\s,;।!?]+)(?=\s+(?:hai\b|है))/gi, (_m, prefix: string) => {
    hadSensitiveData = true;
    return prefix + '[PASSWORD-MASKED]';
  });
  // Transactional codes may follow an amount; stop at sentence boundaries.
  masked = masked.replace(/((?<![\p{L}\p{N}])(?:otp|one[- ]time password|ओटीपी)(?![\p{L}\p{N}])[^.!?।\r\n;]{0,60}?(?:\bis\b|:|है)\s*)([0-9०-९]{4,8})(?![0-9०-९])/giu, (_m, prefix: string) => {
    hadSensitiveData = true;
    return prefix + '[XXXX]';
  });

  // Contextual credentials before generic numeric patterns to avoid partial masking.
  masked = masked.replace(/((?:\b(?:bank\s+)?account\s*(?:number|no\.?)\b|खाता\s*नंबर|अकाउंट\s*नंबर)\s*(?:is|है|[:=])?\s*)((?:[0-9०-९][\s-]?){8,17}[0-9०-९])(?![0-9०-९])/gi, (_m, prefix: string) => {
    hadSensitiveData = true;
    return prefix + '[ACCOUNT-MASKED]';
  });
  masked = masked.replace(/((?:\bpassword\b|पासवर्ड)\s*(?:is\s+|है\s*|[:=]\s*))(?:"[^"\r\n]{1,256}"|'[^'\r\n]{1,256}')/gi, (_m, prefix: string) => {
    hadSensitiveData = true;
    return prefix + '[PASSWORD-MASKED]';
  });
  masked = masked.replace(/((?:\bpassword\b|पासवर्ड)\s*(?:is\s+|है\s*|[:=]\s*))([^\s,;।!?]+(?:[.!?](?=[^\s,;।!?])[^\s,;।!?]+)*)/gi, (_m, prefix: string) => {
    hadSensitiveData = true;
    return prefix + '[PASSWORD-MASKED]';
  });
  masked = masked.replace(/((?:\b(?:otp|pin|verification\s+(?:number|code)|security\s+code|code)\b|ओटीपी|पिन|वेरिफिकेशन\s*(?:नंबर|कोड)|कोड)[^0-9०-९]{0,20}?)([0-9०-९](?:[\s,.-]+[0-9०-९]){3,5})(?![0-9०-९])/gi, (_m, prefix: string) => {
    hadSensitiveData = true;
    return prefix + '[XXXX]';
  });
  masked = masked.replace(/((?:\b(?:verification\s+(?:number|code)|security\s+code)\b|वेरिफिकेशन\s*(?:नंबर|कोड))[^0-9०-९]{0,20})([0-9०-९]{4,6})(?![0-9०-९])/gi, (_m, prefix: string) => {
    hadSensitiveData = true;
    return prefix + '[XXXX]';
  });

  // Mask 16-digit card numbers (ASCII or Devanagari digits)
  masked = masked.replace(/(?<![0-9०-९])([0-9०-९]{4}[\s-]?[0-9०-९]{4}[\s-]?[0-9०-९]{4}[\s-]?[0-9०-९]{4})(?![0-9०-९])/g, () => {
    hadSensitiveData = true;
    return '[CARD-MASKED]';
  });

  // Mask 12-digit Aadhaar-like numbers (ASCII or Devanagari digits)
  masked = masked.replace(/(?<![0-9०-९])([0-9०-९]{4}[\s-]?[0-9०-९]{4}[\s-]?[0-9०-९]{4})(?![0-9०-९])/g, () => {
    hadSensitiveData = true;
    return '[XXXX-XXXX-XXXX]';
  });

  // Mask 10-digit Indian mobile numbers (continuous or 5+5 grouped, ASCII or Devanagari)
  masked = masked.replace(/(?<![0-9०-९])([6-9६-९][0-9०-९]{4}[\s-]?[0-9०-९]{5})(?![0-9०-९])/g, () => {
    hadSensitiveData = true;
    return '[PHONE-MASKED]';
  });

  // Mask 3-4 digit CVV after or before CVV keyword
  masked = masked.replace(
    /((?:cvv|सीवीवी)[^0-9०-९]{0,15})([0-9०-९]{3,4})(?![0-9०-९])/gi,
    (_m, prefix: string) => {
      hadSensitiveData = true;
      return `${prefix}[XXX]`;
    }
  );
  masked = masked.replace(
    /(?<![0-9०-९])([0-9०-९]{3,4})([^0-9०-९]{0,15}(?:cvv|सीवीवी))/gi,
    (_m, _digits: string, suffix: string) => {
      hadSensitiveData = true;
      return `[XXX]${suffix}`;
    }
  );

  // Mask hyphenated 6-digit OTP (e.g. "OTP 123-456")
  masked = masked.replace(
    /((?:otp|pin|ओटीपी|पिन|code|कोड)[^0-9०-९]{0,15})([0-9०-९]{3}-[0-9०-९]{3})(?![0-9०-९])/gi,
    (_m, prefix: string) => {
      hadSensitiveData = true;
      return `${prefix}[XXXX]`;
    }
  );

  // Mask spaced-out 4-6 digit OTP/PIN after or before keywords (e.g. "OTP is 1 2 3 4 5 6" or "1 2 3 4 5 6 is my OTP")
  masked = masked.replace(
    /((?:otp|pin|ओटीपी|पिन|code|कोड)[^0-9०-९]{0,15})((?:[0-9०-९]\s+){3,5}[0-9०-९])(?![0-9०-९])/gi,
    (_m, prefix: string) => {
      hadSensitiveData = true;
      return `${prefix}[XXXX]`;
    }
  );
  masked = masked.replace(
    /(?<![0-9०-९])((?:[0-9०-९]\s+){3,5}[0-9०-९])([^0-9०-९]{0,15}(?:otp|pin|ओटीपी|पिन|code|कोड))/gi,
    (_m, _digits: string, suffix: string) => {
      hadSensitiveData = true;
      return `[XXXX]${suffix}`;
    }
  );

  // Mask spoken Hindi/English digit sequences after or before OTP/PIN (with spaces, commas, hyphens, or punctuation)
  const spokenDigitSeq =
    '(?:(?:shunya|ek|do|teen|char|chaar|paanch|panch|chhe|chhah|saat|aath|nau|शून्य|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|zero|one|two|three|four|five|six|seven|eight|nine)(?:[\\s,।.!?-]+|$)){4,6}';
  masked = masked.replace(
    new RegExp(`((?:otp|pin|ओटीपी|पिन)[^0-9०-९]{0,24}?)(${spokenDigitSeq})`, 'gi'),
    (_m, prefix: string) => {
      hadSensitiveData = true;
      return `${prefix}[XXXX] `;
    }
  );
  masked = masked.replace(
    new RegExp(`(${spokenDigitSeq})([^0-9०-९]{0,24}?(?:otp|pin|ओटीपी|पिन))`, 'gi'),
    (_m, _digits: string, suffix: string) => {
      hadSensitiveData = true;
      return `[XXXX] ${suffix}`;
    }
  );

  // Mask Indian PAN card numbers (ABCDE1234F) and UPI IDs (name@bank)
  masked = masked.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, () => {
    hadSensitiveData = true;
    return '[PAN-MASKED]';
  });
  masked = masked.replace(/[a-zA-Z0-9._-]+@[a-zA-Z0-9][a-zA-Z0-9.-]*/g, () => {
    hadSensitiveData = true;
    return '[UPI-MASKED]';
  });

  // Mask 4-6 digit numbers after OTP / PIN / code keywords (avoiding \D eating Devanagari digits)
  masked = masked.replace(
    /((?:otp|pin|ओटीपी|पिन|code|कोड)[^0-9०-९]{0,15})([0-9०-९]{4,6})(?![0-9०-९])/gi,
    (_m, prefix: string) => {
      hadSensitiveData = true;
      return `${prefix}[XXXX]`;
    }
  );

  // Mask 4-6 digit numbers before OTP / PIN / CVV keywords (e.g. "123456 is my OTP")
  masked = masked.replace(
    /(?<![0-9०-९])([0-9०-९]{4,6})([^0-9०-९]{0,15}(?:otp|pin|cvv|ओटीपी|पिन|code|कोड))/gi,
    (_m, _digits: string, suffix: string) => {
      hadSensitiveData = true;
      return `[XXXX]${suffix}`;
    }
  );

  return { maskedText: masked, hadSensitiveData };
}

function detectPlaybook(text: string, categories: FlagCategory[]): PlaybookId | null {
  const lower = text.toLowerCase();

  if (
    /(\bdigital arrest\b|\bcbi\b|\bncb\b|\bed\b|\bcrime branch\b|\bmoney laundering\b|सीबीआई|डिजिटल अरेस्ट|वारंट|वीडियो कॉल)/i.test(
      lower
    )
  ) {
    return 'digital_arrest';
  }
  if (/(courier|parcel|fedex|dhl|customs|drugs|कूरियर|पार्सल|कस्टम|ड्रग्स)/i.test(lower)) {
    return 'courier_parcel';
  }
  if (/(electricity|bijli|power cut|meter|बिजली|मीटर|कनेक्शन)/i.test(lower)) {
    return 'electricity';
  }
  if (/(kyc|sim|trai|account freeze|बैंक|खाता|सिम|केवाईसी)/i.test(lower)) {
    return 'bank_kyc';
  }
  if (/(lottery|prize|refund|cashback|qr|लॉटरी|इनाम|रिफंड|क्यूआर|स्कैन)/i.test(lower)) {
    return 'lottery_refund';
  }
  if (/(son|daughter|accident|hospital|बेटा|बेटी|एक्सीडेंट|अस्पताल)/i.test(lower)) {
    return 'family_emergency';
  }
  if (categories.length >= 2) {
    return 'digital_arrest';
  }
  return null;
}

function computeStages(categories: FlagCategory[]): {
  currentStage: ScriptStage;
  reachedStages: ScriptStage[];
} {
  const reached: ScriptStage[] = [];
  if (categories.length > 0) reached.push('hook');
  if (categories.includes('authority')) reached.push('authority');
  if (categories.includes('fear') || categories.includes('urgency')) reached.push('fear');
  if (categories.includes('isolation')) reached.push('isolation');
  if (
    categories.includes('payment') ||
    categories.includes('sensitive_data') ||
    categories.includes('remote_access')
  ) {
    reached.push('payment');
  }

  const currentStage = reached.length > 0 ? reached[reached.length - 1] : 'hook';
  return { currentStage, reachedStages: reached };
}

export function analyzeTranscript(rawText: string): AnalysisResult {
  const { maskedText, hadSensitiveData } = maskSensitiveInfo(rawText.trim());
  const wordCount = maskedText.split(/\s+/).filter(Boolean).length;
  const isShortOrUnclear = wordCount < 4;
  const standaloneLink = /^(?:https?:\/\/|www\.)\S+$/i.test(maskedText);

  // Find negated safety-advice spans on maskedText directly so indices stay exact
  const negatedSpans: Array<[number, number]> = [];
  const negRegex = new RegExp(NEGATED_OTP_PATTERN.source, NEGATED_OTP_PATTERN.flags);
  let negMatch: RegExpExecArray | null;
  while ((negMatch = negRegex.exec(maskedText)) !== null) {
    negatedSpans.push([negMatch.index, negMatch.index + negMatch[0].length]);
  }
  const overlapsNegated = (start: number, end: number) =>
    negatedSpans.some(([ns, ne]) => start < ne && end > ns);

  const flags: DetectedFlag[] = [];
  const seenSpans = new Set<string>();

  for (const rule of CATEGORY_RULES) {
    for (const pattern of rule.patterns) {
      const regex = new RegExp(pattern.source, pattern.flags);
      let match: RegExpExecArray | null;
      while ((match = regex.exec(maskedText)) !== null) {
        const matchedText = match[0];
        const startIndex = match.index;
        const endIndex = startIndex + matchedText.length;
        if (overlapsNegated(startIndex, endIndex)) continue;
        const spanKey = `${startIndex}-${endIndex}`;
        if (!seenSpans.has(spanKey)) {
          seenSpans.add(spanKey);
          flags.push({
            category: rule.category,
            matchedText,
            startIndex,
            endIndex,
            labelHi: rule.labelHi,
            labelEn: rule.labelEn,
          });
        }
      }
    }
  }

  flags.sort((a, b) => a.startIndex - b.startIndex);

  const rawCategories = Array.from(new Set(flags.map((f) => f.category)));

  // Build text with negated safety-advice spans blanked out so we can check if
  // ANY non-negated clause still contains an explicit credential demand.
  let nonNegatedText = maskedText;
  for (let i = negatedSpans.length - 1; i >= 0; i--) {
    const [ns, ne] = negatedSpans[i];
    nonNegatedText = nonNegatedText.slice(0, ns) + ' ' + nonNegatedText.slice(ne);
  }
  const hasExplicitCredentialDemand =
    /\b(tell|give|send|share|enter|provide|verify|confirm|read|dictate|batao|batayein|batana|bhejo|bhejna|dijiye)\b|(?:बताओ|बताइए|बताएं|दीजिए|दो|भेजो|भेजें|डालें|डालो)/i.test(
      nonNegatedText
    );
  const hasExplicitPaymentDemand =
    /\b(?:pay|transfer|send|deposit)\s+(?:me|us|to\s+me|to\s+us)\b/i.test(nonNegatedText) ||
    /(?:\b(?:transfer|pay|send|deposit|scan)\b[^.!?।;]{0,24}(?:\b(?:money|amount|balance|rs\.?|fee|fine|upi|qr|now|immediately)\b|₹\s*[0-9०-९]+|[0-9०-९]{2,}(?![0-9०-९]))|\b(?:qr\s*code|upi\s*pin)\b|पैसे\s*(?:भेज|दे|ट्रांसफर|जमा)|रुपये\s*(?:भेज|दे|ट्रांसफर|जमा)|ट्रांसफर\s*(?:करें|करो)|स्कैन|जुर्माना)/i.test(
      nonNegatedText
    );

  // Passive informational/news notices without any demand or coercion
  const isTransactionalOtpSms =
    negatedSpans.length > 0 &&
    /(?:otp|one[- ]time password|ओटीपी)[^.!?।\r\n;]{0,60}(?:\bis\b|:|है)\s*\[XXXX\]/i.test(maskedText) &&
    !rawCategories.some(c => ['fear', 'urgency', 'isolation', 'remote_access'].includes(c));
  const isPassiveNotice =
    (isTransactionalOtpSms ||
    /(?:has been\s+(?:credited|debited|received|completed|processed)|transfer\s+completed\s+successfully|credited\s+to\s+your\s+account|arrested\s+(?:criminals|accused|suspects|gang))/i.test(
      nonNegatedText
    )) &&
    !hasExplicitCredentialDemand &&
    !hasExplicitPaymentDemand &&
    !rawCategories.includes('isolation') &&
    !rawCategories.includes('remote_access');

  // Only treat as informational OTP SMS when a safety warning is present AND
  // there is no explicit credential demand or pressure anywhere outside the negated warning.
  const isInformationalOtpWarning =
    (negatedSpans.length > 0 &&
      !hasExplicitCredentialDemand &&
      !rawCategories.includes('fear') &&
      !rawCategories.includes('isolation') &&
      !rawCategories.includes('payment') &&
      !rawCategories.includes('remote_access')) ||
    isPassiveNotice;

  // Score, verdict and displayed evidence use the same effective categories.
  const effectiveFlags = flags.filter(f =>
    !(isInformationalOtpWarning && f.category === 'sensitive_data') &&
    !(isPassiveNotice && ['payment', 'fear', 'authority'].includes(f.category))
  );
  const categoriesPresent = Array.from(new Set(effectiveFlags.map(f => f.category)));
  let dangerScore = 0;
  for (const cat of categoriesPresent) {
    if (isInformationalOtpWarning && cat === 'sensitive_data') continue;
    if (isPassiveNotice && (cat === 'payment' || cat === 'fear' || cat === 'authority')) continue;
    const rule = CATEGORY_RULES.find((r) => r.category === cat);
    if (rule) dangerScore += rule.weight;
  }
  if (hadSensitiveData && !isInformationalOtpWarning) dangerScore += 20;
  dangerScore = Math.min(100, dangerScore);

  const directCredentialRequest = /(?:\b(?:otp|pin|cvv|password)\b|ओटीपी|पिन|पासवर्ड)\s+(?:batao|batayein|bhejo|बताओ|बताइए|भेजो)(?![\p{L}\p{M}])/iu.test(nonNegatedText) && categoriesPresent.includes('sensitive_data');
  const hasCriticalAsk =
    (categoriesPresent.includes('payment') && !isPassiveNotice) ||
    (categoriesPresent.includes('sensitive_data') && !isInformationalOtpWarning) ||
    categoriesPresent.includes('remote_access');

  const hasPressure =
    (categoriesPresent.includes('authority') && !isPassiveNotice) ||
    (categoriesPresent.includes('fear') && !isPassiveNotice) ||
    categoriesPresent.includes('isolation');

  let verdict: VerdictLevel = 'no_clear_signs';
  if (directCredentialRequest || (hasCriticalAsk && hasPressure) || categoriesPresent.length >= 3 || dangerScore >= 65) {
    verdict = 'very_likely_scam';
  } else if (!isInformationalOtpWarning && (categoriesPresent.length >= 1 || dangerScore >= 20)) {
    verdict = 'be_careful';
  }

  if (standaloneLink && verdict === 'no_clear_signs') verdict = 'be_careful';
  dangerScore = consistentRiskScore(verdict, dangerScore);
  const playbookId = categoriesPresent.length ? detectPlaybook(maskedText, categoriesPresent) : null;
  const { currentStage, reachedStages } = computeStages(categoriesPresent);

  let reasonHi = 'कोई साफ संकेत नहीं मिला, पर यह सुरक्षा की गारंटी नहीं है।';
  let reasonEn = 'No clear scam signs found, but this is never a guarantee.';

  if (verdict === 'very_likely_scam') {
    reasonHi = 'कॉलर डर, नकली अधिकार या पैसे/OTP की मांग कर रहा है — यह धोखे का पक्का पैटर्न है।';
    reasonEn = 'Caller uses fear, fake authority, or asks for money/OTP — a classic scam pattern.';
  } else if (verdict === 'be_careful') {
    reasonHi = 'कुछ संदिग्ध संकेत मिले हैं। बिना परिवार से पूछे कोई कदम न उठाएं।';
    reasonEn = 'Suspicious pressure signs detected. Do not act without checking with family.';
  } else if (isShortOrUnclear) {
    reasonHi = 'जानकारी बहुत कम है। शक हो तो कॉल काटें और 1930 पर बात करें।';
    reasonEn = 'Too little detail to be sure. If in doubt, hang up and call 1930.';
  }

  if (standaloneLink && categoriesPresent.length === 0) {
    reasonHi = 'इस लिंक की असलियत सिर्फ टेक्स्ट से पता नहीं चल सकती। अनजान लिंक न खोलें।';
    reasonEn = 'This link cannot be verified from its text alone. Do not open unknown links.';
  }
  const playbook = playbookId ? PLAYBOOKS[playbookId] : PLAYBOOKS.digital_arrest;
  const prediction =
    categoriesPresent.length > 0
      ? playbook.stagePredictions[currentStage]
      : {
          hi: 'सावधान रहें: कोई भी असली संस्था फोन पर पैसे या OTP नहीं मांगती।',
          en: 'Stay alert: genuine agencies never demand money or OTPs over the phone.',
        };

  return {
    maskedTranscript: maskedText,
    hadSensitiveData,
    verdict,
    dangerScore,
    flags: effectiveFlags,
    categoriesPresent,
    currentStage,
    reachedStages,
    playbookId,
    reasonHi,
    reasonEn,
    nextPredictionHi: prediction.hi,
    nextPredictionEn: prediction.en,
    isShortOrUnclear,
  };
}
