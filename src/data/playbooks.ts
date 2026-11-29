import type { DemoScenario, Playbook, PlaybookId, SayThisLine, ScriptStage } from '../types';

export const SCRIPT_STAGES: { id: ScriptStage; labelHi: string; labelEn: string }[] = [
  { id: 'hook', labelHi: '1. जाल (Hook)', labelEn: '1. Hook' },
  { id: 'authority', labelHi: '2. नकली अधिकारी', labelEn: '2. Fake Authority' },
  { id: 'fear', labelHi: '3. डर और धमकी', labelEn: '3. Fear & Threat' },
  { id: 'isolation', labelHi: '4. अकेला करना', labelEn: '4. Isolation' },
  { id: 'payment', labelHi: '5. पैसे की मांग', labelEn: '5. Payment Demand' },
];

export const DEFAULT_SAY_THIS_LINES: SayThisLine[] = [
  {
    id: 'default-1',
    maleHi: 'मैं पहले अपने परिवार से बात करूँगा। अभी कॉल काट रहा हूँ।',
    femaleHi: 'मैं पहले अपने परिवार से बात करूँगी। अभी कॉल काट रही हूँ।',
    en: 'I will speak with my family first. I am hanging up now.',
  },
  {
    id: 'default-2',
    maleHi: 'मैं फोन पर कोई पैसे या OTP नहीं दूँगा।',
    femaleHi: 'मैं फोन पर कोई पैसे या OTP नहीं दूँगी।',
    en: 'I will not share any money or OTP over the phone.',
  },
  {
    id: 'default-3',
    maleHi: 'अगर कोई बात है तो लिखित नोटिस भेजें। मैं 1930 पर जांच करूँगा।',
    femaleHi: 'अगर कोई बात है तो लिखित नोटिस भेजें। मैं 1930 पर जांच करूँगी।',
    en: 'Send a written notice if needed. I will verify with 1930.',
  },
];

export const PLAYBOOKS: Record<PlaybookId, Playbook> = {
  digital_arrest: {
    id: 'digital_arrest',
    titleHi: 'डिजिटल अरेस्ट (नकली पुलिस/CBI)',
    titleEn: 'Digital Arrest (Fake Police/CBI)',
    stagePredictions: {
      hook: {
        hi: 'अगला कदम: वे खुद को पुलिस, CBI या कस्टम अधिकारी बताएंगे।',
        en: 'Next: They will claim to be Police, CBI, or Customs.',
      },
      authority: {
        hi: 'अगला कदम: वे गिरफ्तारी वारंट या केस की धमकी देकर डराएंगे।',
        en: 'Next: They will threaten an arrest warrant or criminal case.',
      },
      fear: {
        hi: 'अगला कदम: वे कहेंगे "किसी को मत बताना" और वीडियो कॉल पर बने रहने को कहेंगे।',
        en: 'Next: They will say "don\'t tell anyone" and force you to stay on video.',
      },
      isolation: {
        hi: 'अगला कदम: वे "जांच के लिए सेफ अकाउंट" में पैसे ट्रांसफर करने को कहेंगे।',
        en: 'Next: They will demand money into a "safe verification account".',
      },
      payment: {
        hi: 'चेतावनी: कोई भी पुलिस वीडियो कॉल पर पैसे या गिरफ्तारी नहीं करती। तुरंत काटें!',
        en: 'Warning: No police arrests or takes money on a video call. Hang up now!',
      },
    },
    sayThisLines: [
      {
        id: 'da-1',
        maleHi: 'भारत में वीडियो कॉल पर कोई गिरफ्तारी नहीं होती। मैं कॉल बंद कर रहा हूँ।',
        femaleHi: 'भारत में वीडियो कॉल पर कोई गिरफ्तारी नहीं होती। मैं कॉल बंद कर रही हूँ।',
        en: 'There is no arrest over video call in India. I am ending this call.',
      },
      {
        id: 'da-2',
        maleHi: 'मैं पहले अपने बेटे या परिवार से बात करूँगा, फिर थाने आऊँगा।',
        femaleHi: 'मैं पहले अपने बेटे या परिवार से बात करूँगी, फिर थाने आऊँगी।',
        en: 'I will talk to my family first, then visit the police station.',
      },
      ...DEFAULT_SAY_THIS_LINES.slice(1, 2),
    ],
  },
  courier_parcel: {
    id: 'courier_parcel',
    titleHi: 'पार्सल / कूरियर में अवैध सामान',
    titleEn: 'Fake Courier / Parcel Scam',
    stagePredictions: {
      hook: {
        hi: 'अगला कदम: वे कहेंगे आपके नाम के पार्सल में ड्रग्स या पासपोर्ट मिला है।',
        en: 'Next: They will claim drugs or illegal items were found in your parcel.',
      },
      authority: {
        hi: 'अगला कदम: वे कॉल को "नकली पुलिस या साइबर सेल" को ट्रांसफर करेंगे।',
        en: 'Next: They will transfer the call to fake Police or Cyber Cell.',
      },
      fear: {
        hi: 'अगला कदम: वे कहेंगे किसी को मत बताना, वरना अभी गिरफ्तारी होगी।',
        en: 'Next: They will tell you not to tell anyone or face immediate arrest.',
      },
      isolation: {
        hi: 'अगला कदम: वे क्लीयरेंस या जांच के नाम पर UPI/बैंक ट्रांसफर मांगेंगे।',
        en: 'Next: They will demand a UPI or bank transfer for "clearance".',
      },
      payment: {
        hi: 'चेतावनी: यह नकली पार्सल धोखा है। कोई पैसे न भेजें, कॉल काटें।',
        en: 'Warning: This is a fake parcel scam. Do not pay; hang up.',
      },
    },
    sayThisLines: [
      {
        id: 'cp-1',
        maleHi: 'मैंने कोई पार्सल नहीं भेजा। मैं परिवार से बात करके 1930 पर पूछूँगा।',
        femaleHi: 'मैंने कोई पार्सल नहीं भेजा। मैं परिवार से बात करके 1930 पर पूछूँगी।',
        en: 'I sent no parcel. I will ask my family and check with 1930.',
      },
      ...DEFAULT_SAY_THIS_LINES.slice(0, 2),
    ],
  },
  bank_kyc: {
    id: 'bank_kyc',
    titleHi: 'बैंक KYC / SIM बंद होने की धमकी',
    titleEn: 'Bank KYC / SIM Block Threat',
    stagePredictions: {
      hook: {
        hi: 'अगला कदम: वे कहेंगे आज शाम तक आपका बैंक खाता या SIM बंद हो जाएगा।',
        en: 'Next: They will warn your bank account or SIM will be blocked today.',
      },
      authority: {
        hi: 'अगला कदम: वे OTP पूछेंगे या स्क्रीन-शेयरिंग ऐप डाउनलोड करने को कहेंगे।',
        en: 'Next: They will ask for an OTP or to install a screen-sharing app.',
      },
      fear: {
        hi: 'अगला कदम: वे जल्दी करने का दबाव डालेंगे और किसी से पूछने नहीं देंगे।',
        en: 'Next: They will rush you and stop you from asking anyone.',
      },
      isolation: {
        hi: 'अगला कदम: वे आपका OTP, PIN या कार्ड नंबर मांगेंगे।',
        en: 'Next: They will ask for your OTP, PIN, or card details.',
      },
      payment: {
        hi: 'चेतावनी: बैंक कभी फोन पर OTP, PIN या ऐप इंस्टॉल नहीं करवाता।',
        en: 'Warning: Banks never ask for OTP, PIN, or app installs on a call.',
      },
    },
    sayThisLines: [
      {
        id: 'bk-1',
        maleHi: 'मैं खुद बैंक शाखा जाकर KYC कराऊँगा। फोन पर OTP नहीं दूँगा।',
        femaleHi: 'मैं खुद बैंक शाखा जाकर KYC कराऊँगी। फोन पर OTP नहीं दूँगी।',
        en: 'I will visit the bank branch for KYC. No OTP over the phone.',
      },
      ...DEFAULT_SAY_THIS_LINES.slice(0, 2),
    ],
  },
  electricity: {
    id: 'electricity',
    titleHi: 'बिजली कनेक्शन कटने की धमकी',
    titleEn: 'Electricity Disconnection Scam',
    stagePredictions: {
      hook: {
        hi: 'अगला कदम: वे कहेंगे रात 9 बजे बिजली कट जाएगी, तुरंत नंबर पर कॉल करें।',
        en: 'Next: They will say power will be cut tonight unless you act now.',
      },
      authority: {
        hi: 'अगला कदम: वे "अपडेट" के लिए 10 रुपये भेजने या ऐप डालने को कहेंगे।',
        en: 'Next: They will ask for a ₹10 "update" payment or an app download.',
      },
      fear: {
        hi: 'अगला कदम: वे स्क्रीन-शेयर ऐप (AnyDesk/QuickSupport) से फोन हैक करेंगे।',
        en: 'Next: They will hijack your phone via screen-sharing apps.',
      },
      isolation: {
        hi: 'अगला कदम: वे आपके खाते से बड़ा पैसा निकालने की कोशिश करेंगे।',
        en: 'Next: They will try to drain your bank account.',
      },
      payment: {
        hi: 'चेतावनी: बिजली विभाग कभी व्यक्तिगत नंबर या AnyDesk से बिल नहीं मांगता।',
        en: 'Warning: Electricity boards never ask for payments via personal numbers or AnyDesk.',
      },
    },
    sayThisLines: [
      {
        id: 'el-1',
        maleHi: 'मैं बिजली दफ्तर या आधिकारिक ऐप से खुद जांच करूँगा। कॉल काट रहा हूँ।',
        femaleHi: 'मैं बिजली दफ्तर या आधिकारिक ऐप से खुद जांच करूँगी। कॉल काट रही हूँ।',
        en: 'I will check on the official electricity app or office. Hanging up.',
      },
      ...DEFAULT_SAY_THIS_LINES.slice(0, 2),
    ],
  },
  lottery_refund: {
    id: 'lottery_refund',
    titleHi: 'लॉटरी / रिफंड / नकली QR कोड',
    titleEn: 'Lottery / Refund / Fake QR Trick',
    stagePredictions: {
      hook: {
        hi: 'अगला कदम: वे पैसे भेजने के बजाय आपसे QR स्कैन या UPI PIN डालने को कहेंगे।',
        en: 'Next: Instead of sending money, they will ask you to scan a QR or enter UPI PIN.',
      },
      authority: {
        hi: 'अगला कदम: वे कहेंगे "पहले 100 रुपये या फीस दें, फिर इनाम मिलेगा"।',
        en: 'Next: They will ask for a small "refundable fee" before releasing the prize.',
      },
      fear: {
        hi: 'अगला कदम: वे कहेंगे ऑफर 5 मिनट में खत्म हो जाएगा।',
        en: 'Next: They will pressure you saying the offer expires in 5 minutes.',
      },
      isolation: {
        hi: 'अगला कदम: वे बार-बार UPI PIN डलवाकर पैसे काट लेंगे।',
        en: 'Next: They will trick you into entering your UPI PIN repeatedly.',
      },
      payment: {
        hi: 'चेतावनी: पैसे लेने के लिए कभी UPI PIN या QR स्कैन नहीं करना पड़ता!',
        en: 'Warning: You NEVER need to enter a UPI PIN to receive money!',
      },
    },
    sayThisLines: [
      {
        id: 'lr-1',
        maleHi: 'पैसे लेने के लिए PIN नहीं लगता। मैं कोई QR स्कैन नहीं करूँगा।',
        femaleHi: 'पैसे लेने के लिए PIN नहीं लगता। मैं कोई QR स्कैन नहीं करूँगी।',
        en: 'Receiving money never needs a PIN. I will not scan any QR.',
      },
      ...DEFAULT_SAY_THIS_LINES.slice(0, 2),
    ],
  },
  family_emergency: {
    id: 'family_emergency',
    titleHi: 'परिवार की झूठी मुसीबत (AI आवाज़)',
    titleEn: 'Fake Family Emergency / Voice Clone',
    stagePredictions: {
      hook: {
        hi: 'अगला कदम: वे घबराहट पैदा करेंगे ताकि आप असली परिवार को फोन न कर सकें।',
        en: 'Next: They will create panic so you don\'t call your real family member.',
      },
      authority: {
        hi: 'अगला कदम: वे खुद को डॉक्टर, पुलिस या दोस्त बताकर तुरंत पैसे मांगेंगे।',
        en: 'Next: They will pose as a doctor/police and demand immediate money.',
      },
      fear: {
        hi: 'अगला कदम: वे कहेंगे "फोन मत काटो, अभी UPI करो वरना देर हो जाएगी"।',
        en: 'Next: They will say "don\'t hang up, send UPI now or it will be too late".',
      },
      isolation: {
        hi: 'अगला कदम: वे किसी नए नंबर पर तुरंत पैसे भेजने को कहेंगे।',
        en: 'Next: They will push you to transfer money to an unknown number.',
      },
      payment: {
        hi: 'चेतावनी: कॉल काटें और अपने परिवार के असली नंबर पर खुद कॉल करके जांचें!',
        en: 'Warning: Hang up and call your family member\'s real saved number directly!',
      },
    },
    sayThisLines: [
      {
        id: 'fe-1',
        maleHi: 'मैं अभी अपने परिवार के असली नंबर पर फोन करके बात कर रहा हूँ।',
        femaleHi: 'मैं अभी अपने परिवार के असली नंबर पर फोन करके बात कर रही हूँ।',
        en: 'I am hanging up to call my family member on their saved number.',
      },
      ...DEFAULT_SAY_THIS_LINES.slice(1, 3),
    ],
  },
};

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'demo-digital-arrest',
    isScam: true,
    playbookId: 'digital_arrest',
    titleHi: '1. डिजिटल अरेस्ट (CBI वीडियो कॉल)',
    titleEn: '1. Digital Arrest (Fake CBI Call)',
    callerLabelHi: 'नकली CBI अधिकारी',
    callerLabelEn: 'Fake CBI Officer',
    fullTranscript:
      'मैं CBI मुंबई से बोल रहा हूँ। आपके आधार कार्ड पर मनी लॉन्ड्रिंग का केस है और गिरफ्तारी वारंट निकला है। वीडियो कॉल बंद मत करना और किसी परिवार वाले को मत बताना। जांच के लिए अभी 50,000 रुपये सेफ अकाउंट में ट्रांसफर करें।',
    liveLines: [
      'नमस्ते, मैं मुंबई क्राइम ब्रांच और CBI से इंस्पेक्टर शर्मा बोल रहा हूँ।',
      'आपके आधार नंबर से एक अवैध केस जुड़ा है, अरेस्ट वारंट जारी हुआ है।',
      'ध्यान रहे, किसी को मत बताना और वीडियो कॉल बिल्कुल बंद मत करना।',
      'बचने के लिए अभी जांच के सेफ अकाउंट में 50,000 रुपये UPI से भेजें।',
    ],
  },
  {
    id: 'demo-courier',
    isScam: true,
    playbookId: 'courier_parcel',
    titleHi: '2. कूरियर पार्सल में अवैध सामान',
    titleEn: '2. Courier / Illegal Parcel',
    callerLabelHi: 'नकली FedEx / कस्टम',
    callerLabelEn: 'Fake Courier / Customs',
    fullTranscript:
      'FedEx कूरियर से बोल रहे हैं। आपका मुंबई से ताइवान जा रहा पार्सल कस्टम ने पकड़ा है, उसमें नकली पासपोर्ट और ड्रग्स मिले हैं। अभी पुलिस से बात करें वरना 2 घंटे में गिरफ्तारी होगी।',
    liveLines: [
      'सर, आपका FedEx पार्सल कस्टम विभाग ने रोक लिया है।',
      'पार्सल में अवैध ड्रग्स और पासपोर्ट मिले हैं, यह बड़ा क्राइम है।',
      'मैं लाइन मुंबई पुलिस को दे रहा हूँ, किसी से बात मत करना।',
      'क्लीयरेंस के लिए अभी 25,000 रुपये जमा करने होंगे।',
    ],
  },
  {
    id: 'demo-bank-kyc',
    isScam: true,
    playbookId: 'bank_kyc',
    titleHi: '3. बैंक KYC और SIM बंद धमकी',
    titleEn: '3. Bank KYC / SIM Block',
    callerLabelHi: 'नकली बैंक / TRAI',
    callerLabelEn: 'Fake Bank / TRAI',
    fullTranscript:
      'आपका SBI खाता और मोबाइल नंबर 2 घंटे में बंद होने वाला है क्योंकि KYC पूरा नहीं है। चालू रखने के लिए अभी फोन पर आया OTP बताएं या AnyDesk ऐप डाउनलोड करें।',
    liveLines: [
      'नमस्ते, बैंक हेड ऑफिस से बोल रहे हैं, आपका KYC आज खत्म हो रहा है।',
      'अगर अभी अपडेट नहीं किया तो 2 घंटे में खाता और SIM दोनों बंद हो जाएंगे।',
      'मैं एक लिंक भेज रहा हूँ, Play Store से AnyDesk ऐप डाउनलोड करें।',
      'अब आपके फोन पर जो 6 अंकों का OTP आया है वह जल्दी बताइए।',
    ],
  },
  {
    id: 'demo-electricity',
    isScam: true,
    playbookId: 'electricity',
    titleHi: '4. बिजली बिल — रात में लाइन कट',
    titleEn: '4. Electricity Disconnection',
    callerLabelHi: 'नकली बिजली विभाग',
    callerLabelEn: 'Fake Electricity Dept',
    fullTranscript:
      'बिजली विभाग से बोल रहे हैं। आपका पिछला बिल अपडेट नहीं है, आज रात 9 बजे घर की बिजली काट दी जाएगी। लाइन चालू रखने के लिए अभी 10 रुपये UPI भेजें और QuickSupport ऐप डालें।',
    liveLines: [
      'बिजली ऑफिस से बोल रहे हैं, आपका बिल सिस्टम में अपडेट नहीं हुआ है।',
      'आज रात 9 बजे आपका मीटर कनेक्शन काट दिया जाएगा।',
      'कनेक्शन बचाने के लिए अभी इस नंबर पर 10 रुपये UPI करें।',
      'और फोन पर QuickSupport ऐप इंस्टॉल करके कोड बताएं।',
    ],
  },
  {
    id: 'demo-lottery-qr',
    isScam: true,
    playbookId: 'lottery_refund',
    titleHi: '5. नकली रिफंड / QR स्कैन ट्रिक',
    titleEn: '5. Fake Refund / QR Trick',
    callerLabelHi: 'नकली ग्राहक / इनाम',
    callerLabelEn: 'Fake Customer / Prize',
    fullTranscript:
      'आपकी दुकान पर 5,000 रुपये का पेमेंट भेजना है, मैं आपको एक QR कोड भेज रहा हूँ। पैसे लेने के लिए उसे स्कैन करें और अपना UPI PIN डालें, ऑफर 5 मिनट में खत्म हो जाएगा।',
    liveLines: [
      'भाई साहब, मुझे आपकी दुकान पर 5,000 रुपये का एडवांस पेमेंट करना है।',
      'मैं WhatsApp पर एक QR कोड भेज रहा हूँ, पैसे लेने के लिए स्कैन करें।',
      'जल्दी कीजिए, 5 मिनट में लिंक बंद हो जाएगा।',
      'अब अपना UPI PIN डालिए ताकि पैसे आपके खाते में आ जाएं।',
    ],
  },
  {
    id: 'demo-family-emergency',
    isScam: true,
    playbookId: 'family_emergency',
    titleHi: '6. बेटे के एक्सीडेंट का झूठा कॉल',
    titleEn: '6. Fake Family Emergency',
    callerLabelHi: 'अनजान कॉलर (नकली मुसीबत)',
    callerLabelEn: 'Unknown Caller (Fake Crisis)',
    fullTranscript:
      'आपके बेटे का बड़ा एक्सीडेंट हो गया है और वह थाने में है। किसी को फोन मत करना, तुरंत अस्पताल के लिए 20,000 रुपये इस नए UPI नंबर पर भेजो वरना बहुत देर हो जाएगी।',
    liveLines: [
      'सुनिए, आपके बेटे का अभी सड़क पर एक्सीडेंट हो गया है।',
      'वह बहुत घबराया हुआ है, अभी कॉल मत काटना और किसी को मत बताना।',
      'इलाज के लिए तुरंत 20,000 रुपये इस नए नंबर पर UPI करें।',
    ],
  },
  {
    id: 'demo-genuine-bank',
    isScam: false,
    playbookId: null,
    titleHi: '7. असली बैंक रिमाइंडर (उदाहरण)',
    titleEn: '7. Genuine Bank Reminder (Example)',
    callerLabelHi: 'नियमित सूचना कॉल',
    callerLabelEn: 'Routine Info Call',
    fullTranscript:
      'नमस्ते, मैं आपके नजदीकी बैंक शाखा से बोल रही हूँ। आपका नया चेकबुक शाखा में आ गया है। आप कल सुबह 10 से 4 बजे के बीच आकर इसे ले जा सकते हैं। किसी OTP या पैसे की जरूरत नहीं है।',
    liveLines: [
      'नमस्ते, मैं आपकी नजदीकी बैंक शाखा से बात कर रही हूँ।',
      'आपकी नई चेकबुक शाखा में आ गई है।',
      'आप अपनी सुविधा से कल सुबह 10 से 4 बजे के बीच आकर ले जा सकते हैं।',
    ],
  },
  {
    id: 'demo-genuine-delivery',
    isScam: false,
    playbookId: null,
    titleHi: '8. असली डिलीवरी कॉल (उदाहरण)',
    titleEn: '8. Genuine Delivery Call (Example)',
    callerLabelHi: 'डिलीवरी बॉय',
    callerLabelEn: 'Delivery Partner',
    fullTranscript:
      'नमस्ते सर, मैं आपके घर के गेट के बाहर खड़ा हूँ। आपका किराने का ऑर्डर लेकर आया हूँ। कृपया गेट पर आकर सामान ले लीजिए।',
    liveLines: [
      'नमस्ते सर, मैं डिलीवरी पार्टनर बोल रहा हूँ।',
      'मैं आपका ऑर्डर लेकर सोसायटी के गेट पर खड़ा हूँ।',
      'कृपया आकर अपना सामान ले लीजिए।',
    ],
  },
];
