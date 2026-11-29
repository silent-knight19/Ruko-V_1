# Ruko (रुको) — Enhanced Product Requirements Document (v2)

**Voice-first scam protection for everyday India · Scaler × Wispr Flow “India Runs on Voice”, Round 2**  
**Theme:** Everyday access for all · **Status:** Enhanced for Iteration 1 Engineering

---

## 1. One-Line Pitch

Ruko is the voice-first fire alarm for scam calls. You speak (or simply put the call on speaker), and Ruko tells you in plain Hindi where the caller is in the scam script, what they will ask next, what to say back, and, if money has already gone, exactly what to do in the first hour. Then it brings your family in.

---

## 2. The Problem & Why Voice Is the Product

- Older and first-time smartphone users receive calls posing as police, CBI, customs, banks, electricity boards, or couriers. The caller manufactures fear, authority, and a deadline.
- **“Digital arrest” has no legal basis.** Government advisories clarify that no agency arrests anyone over a video/phone call, and victims should report to **1930** or **cybercrime.gov.in**.
- **Scale:** India recorded more than **12.71 lakh financial cyber-fraud complaints** in Jan–Jun 2026 across all age groups.
- **Speed decides outcomes:** Delayed complaints reduce the chance of reversal; a prompt **1930** report lets banks freeze/hold transferred funds.
- **Voice-first necessity:** In a moment of panic, a victim cannot type, search, or read dense menus. They can only talk and listen.

---

## 3. Competitive Landscape (Where Existing Tools Stop)

| Existing Tool | What It Does Well | Gap Ruko Fills |
| :--- | :--- | :--- |
| **Airtel network spam detection** | Flags suspected spam calls/SMS at network level | Operator-specific; does not coach the person during the call or guide post-call action |
| **Truecaller / spam labels** | Warns when many users reported a number | Reactive to known numbers; gives a label, not a plan |
| **Google on-device scam detection** | Analyses calls on-device without recording | Restricted to Pixel 9+ in India; small device footprint |
| **1930, cybercrime.gov.in, Chakshu** | Official government reporting channels | Victim must know *which* to use and *when* (Chakshu = before loss; 1930 = after loss) |

Ruko is the **human action layer**: understand, resist, report, and recover—on any phone with a browser and a microphone.

---

## 4. Goals & Non-Goals

### Goals
1. Clear verdict within **60 seconds** of the user speaking.
2. **Hindi-first, voice-operable end to end**, usable by someone who rarely types.
3. **Teach, not just alert:** show the scam script stage and predict what comes next.
4. **Close the loop:** bring in family (**Parivar Kavach**) and route to the right official channel (**1930** vs **Chakshu**).
5. **Zero accounts, zero paid keys:** core analysis works completely offline/in-browser; cloud AI or neural TTS is an optional enhancement.
6. **Stage-proof demo:** runs reliably with no real scam call and no microphone if needed.

### Non-Goals
- Not a call blocker, caller-ID database, or scammer identity detector.
- Not legal/financial advice, and not a replacement for 1930.
- Does not store audio, and never asks for or retains OTPs, PINs, card numbers, or Aadhaar.
- No bank integration and no money movement.

---

## 5. Users & Product Principles

### Personas
- **Sharda Devi (68):** Hindi speaker, home alone, rarely types, basic smartphone → needs a calm voice saying stop and one big button.
- **Rohit (35):** Son in another city → needs instant awareness and an easy way to help without scolding.
- **Ramesh ji (55):** Kirana owner, Hinglish, phone always busy → needs quick checks on electricity disconnection and refund/QR tricks.
- **Meena (62):** Hard of hearing, low vision → needs visual + vibration alerts, high contrast, huge type, and audio on every screen.

### Seven Principles
1. **One action per screen.** Never more than one primary button.
2. **Voice first, never voice only.** Every step works by voice, touch, or typing.
3. **Calm in a crisis.** Short sentences (<12 words), everyday Hindi, zero blame.
4. **Honest uncertainty.** Ruko **never** says a call is “safe”.
5. **Teach, don’t just tell.** Highlight exact red-flag words and predict the next line.
6. **Private by default.** No login, no stored audio, session-only transcript, always-visible delete-everything button.
7. **Works with nothing.** Core runs locally with zero external API keys.

---

## 6. Technical Architecture (Added Enhancement)

### 6.1 Stack (Iteration 1)
- **Frontend:** Mobile-first **React + Vite + Tailwind CSS** PWA (runs in any modern browser, zero backend required for core).
- **Speech-to-Text (STT):** Browser-native **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) configured for `hi-IN` (with Hinglish/Indian English tolerance) + automatic silence stop (~2s in Quick Check, ~20s in Live Guardian) + graceful fallback to **typing** or **scenario picker** on unsupported browsers/blocked mics.
- **Text-to-Speech (TTS) — Dual-Provider Testbed:**
  - **Provider A: Web Speech API (`window.speechSynthesis`)** — zero-download, instant latency, `hi-IN` / `en-IN` voice selection.
  - **Provider B: Kokoro TTS (`kokoro-js` / local Kokoro endpoint)** — high-quality neural TTS option with an in-app **TTS Switcher** (`Web Speech` vs `Kokoro`) and automatic fallback to Web Speech API if Kokoro is unavailable or loading, so both can be tested side-by-side.
  - **Non-Speech Accessibility Alerts:** Web Audio API urgent chime + `navigator.vibrate([300, 150, 300, 150, 500])` + full-screen visual flash for hard-of-hearing users.

### 6.2 Deterministic Scam Knowledge & Scoring Engine (Zero-Key Core)
- **Input Normalization:** Lowercases text, strips punctuation, normalizes common Devanagari and Roman Hinglish variants (e.g., `ओटीपी` / `otp`, `सीबीआई` / `cbi`, `यूपीआई` / `upi`, `पार्सल` / `parcel`, `केवाईसी` / `kyc`, `गिरफ्तार` / `arrest`).
- **PII Masking (Privacy Guard):** Automatically masks 4–6 digit OTP/PIN sequences near `otp`/`pin` keywords, 12-digit Aadhaar-like numbers (`XXXX-XXXX-1234`), and 16-digit card numbers before display or analysis, showing a non-judgmental warning: *"सुरक्षा के लिए नंबर छुपाया गया है। किसी को OTP/PIN न बताएं।"*
- **7 Red-Flag Categories:**
  1. `urgency` (*"2 घंटे में", "abhi", "immediately", "today only"*)
  2. `authority` (*"police", "CBI", "customs", "TRAI", "bank manager", "पुलिस", "सीबीआई"*)
  3. `fear` (*"arrest", "warrant", "case", "SIM block", "बिजली कटेगी", "जेल", "गिरफ्तारी"*)
  4. `isolation` (*"don't tell anyone", "stay on video", "किसी को मत बताना", "वीडियो कॉल बंद मत करना"*)
  5. `payment` (*"UPI", "safe account", "refundable deposit", "QR scan", "पैसे भेजो", "जुर्माना"*)
  6. `sensitive_data` (*"OTP", "PIN", "Aadhaar", "CVV", "पासवर्ड"*)
  7. `remote_access` (*"AnyDesk", "TeamViewer", "QuickSupport", "screen share", "ऐप डाउनलोड"*)
- **5 Script Stages:** `Hook` → `Authority` → `Fear` → `Isolation` → `Payment`.
- **Verdict State Machine:**
  - **Never returns “safe”.** Three levels only:
    - `very_likely_scam` (Red): Any `payment`, `sensitive_data`, or `remote_access` flag combined with `authority`/`fear`; OR ≥ 3 distinct flag categories; OR reaching `Isolation`/`Payment` stage.
    - `be_careful` (Amber): 1–2 flag categories (e.g., `authority` + `urgency`), or early `Hook`/`Authority` stage.
    - `no_clear_signs` (Slate/Neutral): 0 flags detected or very short/unclear transcript — explicitly states *"कोई साफ संकेत नहीं, पर यह गारंटी नहीं है। शक हो तो कॉल काटें और 1930 पर बात करें।"*

### 6.3 Six Launch Playbooks
1. **Digital Arrest** (Police/CBI/Customs on video call)
2. **Courier / Parcel** (*"illegal items found"*, often escalates to Digital Arrest)
3. **Bank / KYC / SIM-Block** (account freeze, TRAI/SIM deactivation)
4. **Electricity / Utility Disconnection** (bill unpaid, power cut tonight)
5. **Lottery / Prize / Refund Fee** (fake cashback, QR collect-request trick)
6. **Family Emergency** (*"your son had an accident"*, including AI voice-mimic risk)

### 6.4 Mobile Mic Constraint & Stage-Safe Live Guardian
- **Platform Reality:** Mobile OSes (iOS/Android) often lock browser microphone access during an active cellular/WhatsApp call.
- **Demo & Real-World Strategy:**
  - **Two-Device Mode:** Put the call on speaker on Phone 2 while Ruko listens on Device 1.
  - **Simulated Live Call Mode (Built-in):** Streams scripted scam lines word-by-word/line-by-line into the Live Guardian pipeline so stage demos never fail due to venue noise or OS mic locks.

---

## 7. Feature List & Build Order

### Tier A: Core (Must Work Flawlessly)
- **A1 One-tap voice check:** Big mic button (“बोलिए”), up to 30s, live transcript, auto-stop on silence.
- **A2 Confirm & fix transcript:** “क्या मैंने सही सुना?” with Yes / Speak again / Edit text; PII auto-masked.
- **A3 Verdict card:** 3 levels (never “safe”), colour, icon, spoken line, one-line reason.
- **A4 Why Ruko thinks so:** Transcript with highlighted & labelled red-flag phrases.
- **A5 Three safe actions:** Hang up, don’t pay, don’t share OTP/PIN (read aloud).
- **A6 “Did you send money?” gate:** Yes / No by tap or voice.
- **A7 No-loss path:** Chakshu (`sancharsaathi.gov.in`) + block number + Parivar Kavach.
- **A8 Money-lost path (Golden Hour):** Giant `tel:1930` button, live elapsed timer, what-to-say script, `cybercrime.gov.in` link.
- **A9 Hindi-first accessible UI:** Large type, high contrast, `हिंदी / English` switch, audio on every screen.
- **A10 Failure handling:** Silence, noise, mic blocked, unsupported browser, very short input.
- **A11 Demo scenarios:** 6 scripted scam scenarios + 2 genuine-call scenarios (no mic required).
- **A12 Privacy by default:** Session-only state, no audio stored, always-visible “सब मिटाएं / Clear” button.

### Tier B: Signature Showcase
- **B1 Live Guardian:** Speakerphone listening mode + Simulate Live Call mode, rolling transcript, Danger Meter, stage ladder, full-screen red takeover (`"रुको! यह धोखा है, कॉल काटिए"`), flash + vibration.
- **B2 Scam Script Tracker:** 5-stage ladder with **“What they will ask next”** prediction.
- **B3 Say-This Lines (रुको बोल):** 3 firm Hindi lines per playbook, gender-aware (`करूँगा/करूँगी`), huge type, tap to play aloud.
- **B4 Parivar Kavach (Family Loop):** Trusted contact setup (local-only), one-tap prefilled WhatsApp/SMS/Share alert + non-scolding family guide.
- **B5 Evidence Kit:** Auto-built editable one-page summary (time, number, claimed identity, amount, UPI/account, transaction ref) ready to read to 1930 or copy/share.

### Tier C: Stretch / Roadmap
- **C1 Scam Drill** (interactive voice fire-drill), **C2 Message Check** (SMS/WhatsApp paste), **C3 Community Radar**, **C4 More Languages** (Bengali, Bhojpuri, Marathi, Tamil), **C5 Weekly Family Digest**, **C6 Shopkeeper Mode**.

---

## 8. Content, Tone & Safety Rules

- **Hindi first**, sentences ≤ 12 words, everyday words (*धोखा*, not *fraud typology*).
- **Never blame:** *"आप अकेले नहीं हैं। गलती आपकी नहीं है।"*
- **Always include:** *"यह सलाह है, पक्का फ़ैसला नहीं।"*
- **Gender-aware:** User can toggle Male (`करूँगा/रहा हूँ`) / Female (`करूँगी/रही हूँ`) once in quick settings.
- **Official links verified:** `1930`, `cybercrime.gov.in`, `sancharsaathi.gov.in` (shown with *"आधिकारिक साइट पर जांचें"* note).
