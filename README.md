# Ruko (रुको) — रुको. बोलो. बचो.

**Voice-first scam shield for everyday India, built for elderly accessibility.**  
Built for the **Wispr Flow × Scaler — "India Runs on Voice"** Hackathon (**Everyday Access** track).

## What Ruko Does
- **1-Tap Voice Check:** Speak in Hindi, Hinglish, or English — Ruko masks Aadhaar/OTP/PIN locally before checking for scam patterns.
- **Live Guardian (Experimental Speakerphone Monitor):** Designed for a nearby second device on speakerphone; monitors a bounded rolling transcript window, scores scam stages locally in real time, and alerts before money is sent.
- **Golden Hour (`1930`) & Evidence Kit:** 1-tap `tel:1930` call button, recovery timer, pre-filled `1930` script, 5-step checklist, and copy/download Evidence Kit (with verification prompt for pre-filled suggestions).
- **Parivar Kavach & Protection Toolkit:** 1-tap WhatsApp family alert, SMS/Link risk check, Shopkeeper QR/UPI PIN rule shield, Suspicious Notice Checklist, Family Safe-Word, and interactive Scam Fire-Drill.

## Architecture (100% Free-Tier Friendly)
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite (`max-w-6xl` responsive mobile + laptop/wide-screen layout, `48px+` elderly-friendly touch targets, `रुको. बोलो. बचो.` branding).
- **Secure Serverless Proxy (`/api/*`):** Vercel Edge Functions (`api/analyze.ts`, `api/tts.ts`, `api/stt.ts`) keep all API keys server-side (zero keys in the browser bundle).
- **AI Waterfall:** Groq Free Tier (`openai/gpt-oss-120b`) → Gemini Free Tier (`gemini-3.5-flash-lite`) → Deterministic Offline Hindi/English Scam Engine.
- **Voice Input (STT):** Browser Web Speech API (`hi-IN`) with automatic `MediaRecorder` + Groq Whisper (`whisper-large-v3-turbo`) fallback for Firefox / mobile WebViews.
- **Voice Output (TTS):** Deepgram Hindi (`flux-anjali-hi` on `/v2/speak`) & English (`aura-2-thalia-en` on `/v1/speak`) → Kokoro-82M WASM → Web Speech API.

## Wispr Flow Build Workflow
Ruko was designed and iterated using **Wispr Flow** voice dictation for:
- Authoring product requirements ([PRD.md](PRD.md)) and Hindi/English scam playbook scripts hands-free.
- Dictating UI/UX review prompts, elderly-accessibility refinements, and debugging feedback rapidly during development.

## Local Development
```bash
npm install
cp .env.example .env   # Fill in VITE_* keys for local Vite dev (or use `vercel dev` with server keys)
npm run dev
```

## Free-Tier Deployment (Vercel Hobby)
1. Push this repo to GitHub and import into **Vercel** (Hobby / Free Tier).
2. Add these **Environment Variables** in Vercel Project Settings (never exposed to the browser):
   - `GROQ_API_KEY` (Free tier at console.groq.com)
   - `GEMINI_API_KEY` (Free tier at aistudio.google.com)
   - `DEEPGRAM_API_KEY` (Free tier credit at console.deepgram.com)
3. Deploy — Vite builds `dist/` and `/api/analyze`, `/api/tts`, `/api/stt` run on Vercel Edge Runtime automatically.

### Safety & deployment limits
- Emergency Hindi speech plays an inline fixed Hindi MP3 first (after the app has loaded), then uses natural cloud speech when available. Browser autoplay rules still apply; this is not an offline cold-start/PWA guarantee.
- Transcript masking is best-effort. Browser/cloud STT may process raw speech before masking. Do not speak or enter real credentials.
- The default per-IP rate limit is in-memory per function instance. Optional distributed quota enforcement requires explicit Redis REST configuration. Public endpoints remain intentionally unauthenticated. Use provider quotas and platform-level protection for larger-scale rollout.
- CI records production and full dependency advisories separately. A passing build does not mean no vulnerabilities are present.

### Abuse protection and browser headers
- Per-instance request limits and upstream 429/5xx cooldowns work with no extra infrastructure. Configure Vercel Firewall/WAF for /api/*, and provider usage and billing limits. These controls are not a global DDoS guarantee.
- Optional shared daily quota: create a Redis REST instance (e.g. Upstash free tier), configure both server-only REST credentials from .env.example and set RUKO_REQUIRE_SHARED_QUOTA=true. Each endpoint has separate atomic daily and per-minute caps. Use separate Redis instances or tokens for preview/production if appropriate. If the required limiter is unavailable, cloud requests fail closed and local fallback remains available. Check provider quotas independently; one analysis may attempt two providers.
- Frontend framing, object, base URL, referrer and permissions policies are enforced. Full CSP starts in report-only mode until browser/WASM/model-download checks pass; promote it only after testing actual device/network behavior.
- STT checks upload size, declared media format and container signature. Media duration and codec validation are delegated to the transcription provider.
- Live Guardian keeps at most 4000 characters of finalized speech, uses bounded periodic cloud checks, ends after ten minutes, and pauses accepting speech during emergency playback. Interim ASR is provisional. Browser and speakerphone behavior still require device testing.
- A short bundled Hindi emergency prompt plays before cloud speech. Family safe-word practice is session-only; establish real secrets outside the app. Session summary separates demos from actual checks.
