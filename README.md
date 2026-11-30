<p align="center">

## Judge quick start — Docker (no API keys)

```bash
git clone https://github.com/silent-knight19/Ruko-V_1.git
cd Ruko-V_1
docker compose up --build
```

Open http://localhost:3000. No `.env` file or API keys are required. The container serves the production frontend; cloud API routes intentionally return HTTP 503 so the app can use its local fallback. Browser speech recognition may require internet access and browser support; optional local voice models may require an initial download. The hosted Vercel deployment provides configured cloud APIs separately. Stop with `docker compose down`.

  <img src="public/ruko-logo.png" alt="Ruko logo" width="108" />
</p>

<h1 align="center">Ruko (रुको)</h1>

<p align="center"><strong>रुको. बोलो. बचो. — Stop. Speak. Stay Safe.</strong></p>

<p align="center">
  A Hindi-first, voice-first scam protection assistant for everyday India.<br/>
  Designed to help older adults recognize pressure tactics, interrupt suspicious conversations, and take safer next steps.
</p>

<p align="center">
  <a href="https://ruko-v1.vercel.app/"><strong>Live application</strong></a> ·
  <a href="PRD.md">Product requirements</a> ·
  <a href="https://github.com/silent-knight19/Ruko-V_1/pull/1">Security hardening PR</a> ·
  <a href="https://github.com/silent-knight19/Ruko-V_1/actions/runs/46287469678">Verified CI evidence</a>
</p>

<p align="center">
  <strong>Wispr Flow × Scaler — India Runs on Voice</strong><br/>
  Everyday Access track
</p>

> **Release status — 30 November 2026:** [PR #11](https://github.com/silent-knight19/Ruko-V_1/pull/11) merged into `main` at [`3c48144`](https://github.com/silent-knight19/Ruko-V_1/commit/3c4814468a587b24eb749b3a08cde2ff2de4a518). Pre-merge CI, including keyless Docker startup, passed; the merge commit's Vercel deployment status is successful. Interactive browser, live provider and Redis verification remain outstanding.

| 47/47 regression tests | 0 known npm vulnerabilities reported | 63 reachable revisions scanned | Docker startup passed |
| :---: | :---: | :---: | :---: |

<sub>Evidence snapshot: 29 Nov 2026, candidate 0bf49cd. Results are scoped to the linked CI run, not a production security certification.</sub>

---

## Contents

- [Why Ruko exists](#why-ruko-exists)
- [Product experience](#product-experience)
- [Judge walkthrough](#judge-walkthrough)
- [System architecture](#system-architecture)
- [Detection and safety invariants](#detection-and-safety-invariants)
- [Security and threat model](#security-and-threat-model)
- [Privacy and data lifecycle](#privacy-and-data-lifecycle)
- [Availability and resource budgets](#availability-and-resource-budgets)
- [API contracts](#api-contracts)
- [Run locally](#run-locally)
- [Deploy and configure](#deploy-and-configure)
- [Testing and engineering evidence](#testing-and-engineering-evidence)
- [Repository structure](#repository-structure)
- [Wispr Flow workflow](#wispr-flow-workflow)
- [Limitations and release gates](#limitations-and-release-gates)
- [Responsible vulnerability reporting](#responsible-vulnerability-reporting)

## Why Ruko exists

Scam calls often create urgency, impersonate trusted institutions, isolate victims from their families, and demand money or confidential credentials. For someone who is frightened, unfamiliar with technical terminology, or uncomfortable navigating a complex application, a conventional fraud-awareness article may arrive too late.

Ruko focuses on the decision **before a suspicious payment or disclosure**. The user explains what a caller said, hears a clear warning in their preferred language, and receives practical actions rather than an unexplained AI classification.

The core design principles are:

- **Voice as access, not decoration:** spoken input and output reduce the need to type or read long explanations.
- **Safety before intelligence:** deterministic local checks provide a baseline; cloud AI may enrich it but cannot erase a local warning.
- **Explainability:** highlight the actual suspicious phrases and relate them to recognizable scam tactics.
- **Graceful degradation:** keep text-based local analysis usable when provider keys, connectivity or quotas are unavailable.
- **Minimal data collection:** no account requirement, no application database of conversations, and no automatic financial transactions.

Ruko is an assistive prototype, not an official fraud investigation service, bank, emergency responder, or guarantee that a conversation is safe.

## Product experience

| Capability | User experience |
| --- | --- |
| **First-visit guide** | Replayable Hindi/English four-step navigation, large controls, skip/back/next, screen-reader announcements and reduced-motion support. |
| **One-tap Voice Check** | Describe a suspicious conversation, review the recognized transcript, then receive a bilingual risk verdict and spoken guidance. |
| **Live Guardian** | Experimental, consent-based speakerphone monitoring on a nearby device; detect patterns in a bounded rolling transcript and preserve confirmed critical risk across the session. |
| **Golden Hour & Evidence Kit** | If money has been sent, guide the user to the national cybercrime helpline **1930**, official reporting portal, and a reviewable evidence checklist/export. |
| **Parivar Kavach** | Prepare a family alert for user-controlled WhatsApp sharing and encourage independent verification via a known family number. |
| **SMS / WhatsApp risk check** | Analyze pasted text without opening suspicious links. A bare URL cannot establish authenticity. |
| **Shopkeeper mode** | Explain common payment and QR-code misconceptions with practical refusal guidance. |
| **Suspicious notice checklist** | Help users check official-looking claims and verify through independent channels; not a document authenticity service. |
| **Family safe-word practice** | Teach independent family verification; practice input is session-only, not a stored authentication secret. |
| **Scam Fire-Drill** | Practice responding to simulated scam situations and receive heuristic feedback. |
| **Community Radar & Session Summary** | Clearly labelled sample radar information and current-session activity counters, with demonstrations distinguished from actual checks. |

The interface is Hindi-first with English switching, large primary touch targets, spoken protective actions, clear risk states, responsive layouts, and reduced-motion support. Hinglish is accepted as input; transcription quality depends on the selected browser and speech service. Accessibility is a design goal, not a completed WCAG conformance certification.

### Scam playbooks

Six playbooks cover digital arrest, illegal courier parcels, bank KYC/SIM threats, electricity disconnection, lottery/refund/QR tricks, and fake family emergencies. Each provides context-specific predictions and protective response templates.

## Judge walkthrough

The built-in examples allow a controlled demonstration without a real scam call, personal credentials, or an actual payment.

| Step | Demonstrate | Engineering point |
| --- | --- | --- |
| 1 | Use Hindi Voice Check or type a synthetic transcript | Voice-first access and transcript confirmation |
| 2 | Review the highlighted evidence and spoken warning | Explainable local detection, not an opaque chatbot |
| 3 | Run a simulated Live Guardian call | Rolling analysis and persistent confirmed session risk |
| 4 | Open the recovery actions and inspect the Evidence Kit | Actionable recovery, user-controlled sharing |
| 5 | Run a typed check after disconnecting the network, with the page already loaded | Local analysis independent of cloud inference |
| 6 | Inspect the linked CI run and security PR | Reproducible engineering evidence and explicit release gates |

Do not place a test call to 1930 or use real OTPs, passwords, account numbers or third-party recordings. Review the reporting and family-sharing interfaces without submitting a real report.

## System architecture

```mermaid
flowchart TD
    A["Voice or typed input"] --> B{"Input method"}
    B -->|Voice| C["Browser speech recognition"]
    B -->|Typed| E["Transcript"]
    C -->|Recognized text| E
    B -->|"Recording fallback when applicable"| D["Same-origin STT proxy"]
    D --> W["Groq Whisper"]
    W --> E
    E --> F["Best-effort transcript redaction"]
    F --> G["Deterministic local detector"]
    F --> H["Same-origin analysis proxy"]
    H --> I["Server redaction + validation"]
    I --> J["Groq / Gemini"]
    G --> K["Safety-constrained verdict merge"]
    J --> K
    K --> L["Risk verdict + evidence + actions"]
    L --> M["Voice output"]
    M --> N["Deepgram proxy / browser TTS / Kokoro"]
    M --> O["Bundled Hindi critical warning"]
```

Cloud transcription receives audio before transcript redaction is possible. Browser speech recognition can also use remote services. The diagram describes supported paths, not a guarantee that every provider or microphone works on every device.

### Technology choices

| Layer | Implementation | Rationale |
| --- | --- | --- |
| Client | React 19, TypeScript, Vite, Tailwind CSS 4 | Small, responsive SPA with typed component contracts |
| Local intelligence | Weighted rules, multilingual patterns, six playbooks | Explainable, deterministic baseline with no inference API dependency |
| Cloud analysis | Groq `openai/gpt-oss-120b`; Gemini `gemini-3.5-flash-lite` by default | Provider waterfall with structured responses and local fallback |
| STT | Web Speech API; MediaRecorder + Groq `whisper-large-v3-turbo` where applicable | Browser-native input with an alternative transcription path |
| TTS | Deepgram Hindi/English; Kokoro-82M WASM for supported text; Web Speech synthesis | Natural online speech with alternative engines |
| Emergency speech | Embedded Hindi MP3, then supplementary speech | Critical warning can start without waiting for inference or a model download |
| Hosting | Vercel static frontend and Edge API handlers | Same-origin server-side provider credential isolation |
| Optional quota state | Upstash-compatible Redis REST endpoint | Atomic shared request budgets without a user database |
| Verification | Node test runner, esbuild, TypeScript, GitHub Actions, npm audit | Repeatable regression and security checks |

Model IDs are configuration defaults, not promises of future provider availability. Kokoro is dynamically imported and uses WASM; first use may require a model download and device resources. The Hindi auto path avoids using English-oriented Kokoro for Devanagari text.

## Detection and safety invariants

Ruko's local detector identifies seven categories: urgency, authority, fear, isolation, payment, sensitive data, and remote access. The detector combines weighted signals, context rules, and explicit protective-language handling. It then maps the result to a single risk policy.

| Verdict | Heuristic score | Recommended response |
| --- | ---: | --- |
| No clear signs | 0–19 | Stay alert; verify independently if uncertain |
| Be careful | 20–64 | Do not act under pressure; check with a trusted person or official channel |
| Very likely scam | 65–100 | Hang up; do not send money or disclose credentials |

Scores are **heuristic indicators, not calibrated probabilities**. Absence of detected signals is not proof of safety.

The following properties are intentionally enforced:

1. A cloud verdict cannot downgrade a local warning.
2. Cloud-originated critical escalation from a noncritical local result requires transcript-grounded evidence; grounded evidence is not proof of semantic correctness.
3. Scores are constrained to their displayed verdict range.
4. Model-generated instructions are not relayed as trusted protective actions; deterministic guidance is used instead.
5. Confirmed critical session risk survives rolling-window changes and the final-verdict handoff.
6. Highlight offsets remain associated with the transcript that produced them.
7. Interim speech can show provisional risk, but only finalized speech and its analysis latch persistent session risk.

Key implementation: [scamEngine.ts](src/engine/scamEngine.ts), [aiBrain.ts](src/engine/aiBrain.ts), [riskPolicy.ts](src/engine/riskPolicy.ts), [sessionSafety.ts](src/engine/sessionSafety.ts).

## Security and threat model

### Trust boundaries

```mermaid
flowchart LR
    U["Untrusted input: voice / SMS / transcript"]
    subgraph Client["Browser boundary"]
        L["Local analysis and redaction"]
        V["Verdict and user-controlled actions"]
    end
    subgraph Edge["Server boundary"]
        G["Method, media, size, rate and quota checks"]
        S["Server-held provider credentials"]
        P["Provider adapters and response validation"]
    end
    Q["Optional shared quota store"]
    X["External AI and speech services"]
    U --> L
    L --> V
    L -->|"Same-origin API"| G
    G --> Q
    G --> P
    S --> P
    P --> X
    X --> P
    P -->|"Validated result"| V
```

The browser, incoming transcripts, audio uploads, and model-generated output are untrusted. Provider credentials and server-side validation belong inside the API boundary. Public API routes are deliberately unauthenticated; that is an explicit accessibility and availability trade-off, not an authorization mechanism.

### Threat-to-control matrix

| Threat | Implemented control | Residual risk / verification |
| --- | --- | --- |
| Credential disclosure in client bundle | Server-only production provider keys, DEV-only direct-provider paths, synthetic key canary scan | Verify real environment configuration; never set production secrets as `VITE_*` |
| Prompt injection / unsafe model output | Bounded schema validation, allowed categories, transcript-grounded flags, deterministic instructions, local risk floor | Classification and playbook semantics can still be wrong |
| Sensitive text reaching inference | Client and server best-effort contextual redaction; TTS proxy also redacts | Unknown formats and raw audio remain privacy risks |
| Resource exhaustion / quota abuse | Per-IP and per-instance limits, atomic shared per-client and global quotas, body caps, deadlines, token caps, provider cooldowns | Shared Redis caps require configuration; WAF and billing controls are operational gates |
| Malformed media uploads | Supported MIME types, matching container signatures, byte limits | Container checks do not validate full codecs or duration |
| Slow or oversized upstream responses | Abort deadlines through body consumption; bounded response body; upstream redirects rejected | Provider behavior and actual production latency need testing |
| Cross-site browser API submission | Reject cross-site Fetch Metadata context; strict media-type checks | Not authentication; direct clients can still call public endpoints |
| Clickjacking / browser capabilities | Frame denial, object/base/form restrictions, permissions policy, no-referrer, nosniff | Verify deployed headers; full resource-loading CSP is report-only |
| Sensitive response caching / provider errors | API `Cache-Control: no-store`; normalized failure paths | Third-party services have their own retention and operational policies |
| Stale asynchronous operations | Session identifiers, cancellation, single-flight analysis, playback deadlines | Browser-specific races need device tests |
| Local secret persistence | Family safe-word practice in memory; legacy stored secret removed | Trusted-contact details remain locally stored until deleted |
| Dependency and build-chain compromise | Locked dependencies, patched Sharp override, immutable CI action revisions, Dependabot config, audit and credential scans | No exhaustive supply-chain certification; actual Kokoro inference must be tested |

There is no application SQL/NoSQL database or account-record API. No arbitrary user-controlled backend destination is used in the reviewed provider adapters. These architectural choices reduce some attack classes, but do not eliminate XSS, third-party, dependency or availability risks.

### Browser security policy

Configured in [vercel.json](vercel.json):

| Header / directive | Candidate configuration |
| --- | --- |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | Camera/geolocation denied; microphone restricted to self |
| Enforced CSP | Self base URI and form destinations; no objects or frame ancestors |
| Full resource CSP | Report-only while validating WASM, model downloads, blob audio and fonts |
| API response caching | `Cache-Control: no-store` |

The full resource policy is intentionally not enforced before compatibility testing. A report-only policy does not block resource loads. Header presence on the deployed origin must be checked separately.

### Dependency and credential hygiene

- `package-lock.json` is committed and CI installs using `npm ci`.
- Sharp is overridden to patched version 0.35.5 to resolve previously reported transitive advisories. This override is outside the parent's original minor range; browser Kokoro inference is a release gate.
- Production dependency audit gates high-severity advisories; full dependency audit is recorded separately.
- CI actions are pinned to immutable commit revisions and Dependabot configuration tracks npm and GitHub Actions updates.
- A high-signal scan checks reachable Git history for selected credential formats and unexpected environment files.
- Synthetic development provider-key canaries are supplied during a production build and checked against generated assets.

See [CI workflow](.github/workflows/ci.yml), [security scan](scripts/security-check.mjs), and [Dependabot configuration](.github/dependabot.yml). These checks are not an exhaustive secret scan or a penetration test.

## Privacy and data lifecycle

| Data | Where it is processed | Persistence / disclosure |
| --- | --- | --- |
| Microphone audio | Browser speech recognition or cloud STT fallback | Ruko has no application audio archive; speech services may process raw audio under their own policies |
| Transcript | Browser; redacted text may reach cloud analysis | React session state; no application conversation database |
| Protective speech text | Browser TTS or TTS proxy | Server-side redaction before cloud synthesis |
| Trusted family contact | Browser | Local storage for convenience; user can remove it |
| Family practice word | Browser | In-memory session state; legacy persisted value removed |
| Evidence Kit | Browser-generated text / clipboard / download | User chooses whether and where to save or share |
| Family WhatsApp alert | User-initiated external action | WhatsApp receives the selected message; verify recipient and contents |
| Quota counters | Function memory; optional Redis REST | Request counters and token-derived hashed client identifiers, not raw IP addresses or conversation content |

Redaction covers common Aadhaar, phone, card, PAN, UPI, OTP, PIN, CVV, contextual bank account, password and verification-code formats. It handles several Hindi/English spoken and separated-digit representations and strips selected invisible separators. It is best effort, not comprehensive anonymization.

**Never speak or paste real credentials into Ruko.** Obtain consent before monitoring any conversation. A nearby speakerphone monitor is not native telephone interception or an automatic call recorder.

## Availability and resource budgets

Ruko is designed to degrade gracefully rather than make cloud inference a prerequisite for basic protection.

| Failure condition | Expected degradation |
| --- | --- |
| AI provider unavailable / response invalid | Try the next configured provider in automatic mode, then use local analysis |
| Network disconnected after page load | Typed local analysis remains available; cloud speech may not |
| Hindi cloud synthesis unavailable | Embedded critical warning; supplementary device speech when supported |
| Browser speech recognition unavailable | Quick Check may use recording fallback if supported, or typed input |
| Shared quota exhausted or required backend unavailable | Reject cloud work; local analysis remains available |
| Long Live Guardian session | Bounded history and analysis budget, with explicit session termination |

### Application budgets

| Resource | Limit in candidate |
| --- | --- |
| Analysis transcript | 4,000 characters |
| Live Guardian retained text / analysis window | 4,000 / 1,800 characters |
| Continuous monitoring session | 10 minutes |
| Live Guardian cloud checks | Up to 8 per session; periodic single-flight checks |
| Analysis JSON body | 64 KiB |
| TTS text / JSON body | 600 characters / 12 KiB |
| STT audio / multipart body | 4 MiB / 4 MiB + 32 KiB |
| Buffered upstream response | 8 MiB |
| AI generation | 2,048 completion/output tokens per request |
| Provider deadlines | Analysis: 8.5 s shared target, up to 4.5 s per provider; TTS: 7 s; STT: 10 s |
| Qualifying provider failure cooldown | 30 seconds per instance |

These are engineering limits, not measured latency or throughput claims. Browser playback is subject to autoplay restrictions, device voice availability and codec support. An offline cold start is not guaranteed.

### Rate limiting

| Endpoint | Per IP / minute | Per instance / minute | Optional shared / minute | Optional shared / UTC day |
| --- | ---: | ---: | ---: | ---: |
| Analyze | 15 | 60 | 25 | 300 |
| TTS | 25 | 100 | 40 | 500 |
| STT | 8 | 32 | 10 | 150 |

The default application limiter uses instance-local memory. It is not a distributed DDoS defense. The optional shared limiter uses atomic Redis operations for minute and daily budgets and returns a controlled failure if the required backend is unavailable. One analysis request can attempt two cloud providers, so these are request counts, not provider token or billing caps.

## API contracts

All production cloud calls use same-origin POST handlers. Client requests must use the corresponding content type. See the handler implementations for exact contracts.

| Route | Request | Successful response | Source |
| --- | --- | --- | --- |
| `POST /api/analyze` | JSON: `maskedText`, optional `provider` (auto/groq/gemini) | JSON: `source`, structured `data` | [analyze.ts](api/analyze.ts) |
| `POST /api/stt` | Multipart: `audio` file, optional `lang` | JSON: `text` | [stt.ts](api/stt.ts) |
| `POST /api/tts` | JSON: `text`, `lang` (hi/en) | Audio body; model metadata header | [tts.ts](api/tts.ts) |

Depending on the endpoint and failure path, errors include 400 (invalid input), 403 (cross-site browser context), 405 (method), 413 (size), 415 (media type), 429 (rate/quota limit), 502 (upstream failure), and 503 (unavailable service). Not every endpoint returns every code.

Provider URLs are fixed in the adapters; production keys remain server-side. The Gemini key is sent in an authentication header rather than a URL parameter.

## Run locally

**Prerequisites:** Node.js 22 (the CI version), npm, and a modern browser. A microphone is optional for typed checks and simulations.

```bash
git clone https://github.com/silent-knight19/Ruko-V_1.git
cd Ruko-V_1

# To review the security-hardened candidate before it is merged:

npm ci
npm run dev
```

Open the URL printed by Vite. No provider API keys are required to evaluate the typed local detector, core UI and simulations. Plain Vite does not itself implement the Vercel Edge API routes.

For production-like local API testing, use Vercel CLI:

```bash
cp .env.example .env
# Fill in server-only provider values in your local environment.
npx vercel dev
```

Use the CLI's project/environment configuration when needed; do not commit local credentials. The optional direct-provider `VITE_*` development paths expose values to the development browser and are **not** the recommended path for secret-bearing credentials.

### Commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Reproducible dependency installation |
| `npm run dev` | Vite development server |
| `npm test` | Regression suite, including mocked API contracts |
| `npm run build` | TypeScript compilation and Vite production build |
| `npm run preview` | Preview static production assets |
| `npm audit --omit=dev` | Production dependency advisory scan |
| `npm audit` | Full dependency advisory scan |
| `node scripts/security-check.mjs` | Targeted Git-history and built-asset scan (run after build) |

## Deploy and configure

Import the repository into Vercel as a Vite project. The frontend build output is `dist/`; the `api/` directory contains the same-origin Edge functions.

### Server-only environment variables

Use [.env.example](.env.example) as a configuration reference. Add real values through Vercel project environment settings, separately for production and preview as appropriate.

| Variable | Purpose / default |
| --- | --- |
| `GROQ_API_KEY` | Groq analysis and STT |
| `GROQ_MODEL` | `openai/gpt-oss-120b` |
| `GEMINI_API_KEY` | Secondary analysis |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `DEEPGRAM_API_KEY` | Cloud TTS |
| `DEEPGRAM_MODEL` | `flux-anjali-hi`; English selection supported |
| `UPSTASH_REDIS_REST_URL` | Optional shared quota endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | Optional shared quota credential |
| `RUKO_REQUIRE_SHARED_QUOTA` | Set true when the shared quota service is required |
| `RUKO_DAILY_ANALYZE_LIMIT` | 300 |
| `RUKO_DAILY_TTS_LIMIT` | 500 |
| `RUKO_DAILY_STT_LIMIT` | 150 |

Do not add secrets to variables with a `VITE_` prefix or share actual values in issues, screenshots or demo recordings. Missing provider keys disable the corresponding cloud path; they do not prevent a local typed check.

### Operational protection

1. Configure Vercel Firewall rate limiting for the API routes. Tune limits with realistic legitimate traffic, including judges on shared Wi-Fi.
2. Configure provider quotas, billing controls and alerts.
3. For shared request budgets, provision an Upstash-compatible Redis REST service and set both credentials plus `RUKO_REQUIRE_SHARED_QUOTA=true`. Test the configured backend; the committed regression tests use a mock.
4. Validate preview browser behavior and full CSP compatibility before enforcing the resource policy.
5. Merge only after the release gates below pass, then verify the actual production deployment.

The architecture targets free-tier operation for a hackathon-scale workload. No paid infrastructure or Redis instance was provisioned by the PR. Provider availability, free-tier terms and usage-based charges are external constraints; unrestricted free service is not guaranteed.

## Testing and engineering evidence

### Verified candidate snapshot — 30 November 2026

The PR #11 head at [`82211be`](https://github.com/silent-knight19/Ruko-V_1/commit/82211be36eecfe9e88e5f990637740e38c5ad5dc) completed the following checks in [GitHub Actions run #41](https://github.com/silent-knight19/Ruko-V_1/actions/runs/46356188910):

| Verification | Observed result |
| --- | --- |
| Clean dependency install | Passed |
| Automated regression suite | **47 passed / 0 failed** |
| TypeScript + Vite build | Passed |
| Serverless API type checking | Passed |
| Production npm audit | 0 known vulnerabilities reported |
| Full npm audit | 0 known vulnerabilities reported |
| High-signal Git history scan | 63 reachable revisions; no matches |
| Synthetic development-key canary check | No canary values found in production assets |
| Vercel candidate preview | Successful commit deployment status |
| Keyless Docker build and startup | Passed on Linux CI without `.env` or API keys |
| Judge port and frontend assets | HTTP checks passed on port 3000: root HTML and compiled JavaScript |
| Unconfigured cloud API | HTTP 503 response verified for `/api/analyze` |
| Docker cleanup | Passed |

Docker HTTP smoke checks do not establish interactive browser rendering or microphone functionality. These results are tied to the linked revision and date; future changes and new advisories require fresh checks.

### Regression coverage

The [test suite](tests/ruko.test.ts) covers:

- Hindi scam detection, benign banking/news cases and unrelated negation.
- Transactional OTP redaction, Hinglish credential declarations, separated OTP letters and Romanized Hindi digits.
- Mixed legitimate-looking notices and malicious instructions; sender names are not treated as authentication.
- Exact transcript highlight offsets, including Unicode.
- Credential masking across multiple formats and contextual cases.
- Safe drill refusals and contradictory compliance.
- Local verdict floors, consistent scores, session handoff and untrusted AI instructions.
- Malformed model responses, provider fallback and evidence validation.
- API cross-site context and media validation, bounded bodies and upstream timeouts.
- Mocked analysis, transcription and speech proxy contracts.
- Audio container sanity checks, bundled audio integrity and shared-quota failure behavior.

The suite is primarily automated unit/regression and mocked integration coverage. It does not measure real-world fraud-detection accuracy, accessibility conformance, live provider uptime or successful browser speech playback.

### Review evidence for senior engineers

The [security PR](https://github.com/silent-knight19/Ruko-V_1/pull/1) records the changes and unresolved operational requirements. For a focused review:

| Concern | Inspect |
| --- | --- |
| Safety-critical state and verdict policy | [riskPolicy.ts](src/engine/riskPolicy.ts), [sessionSafety.ts](src/engine/sessionSafety.ts) |
| Input redaction and detection | [scamEngine.ts](src/engine/scamEngine.ts) |
| Untrusted cloud output | [aiBrain.ts](src/engine/aiBrain.ts), [analyze.ts](api/analyze.ts) |
| Resource constraints and quota state | [_guard.ts](api/_guard.ts) |
| Audio capture, cancellation and playback | [sttService.ts](src/voice/sttService.ts), [ttsService.ts](src/voice/ttsService.ts) |
| CI and security reproducibility | [ruko.test.ts](tests/ruko.test.ts), [ci.yml](.github/workflows/ci.yml) |

## Repository structure

```text
Ruko-V_1/
├── api/                       Same-origin Edge API handlers
│   ├── _guard.ts              Input, resource, rate and quota controls
│   ├── analyze.ts             Structured AI analysis proxy
│   ├── stt.ts                 Bounded transcription proxy
│   └── tts.ts                 Speech synthesis proxy
├── public/
│   └── ruko-logo.png
├── src/
│   ├── App.tsx                Application flow and session state
│   ├── components/            Voice, verdict, reporting and education UI
│   ├── data/playbooks.ts       Scam playbooks and simulations
│   ├── engine/
│   │   ├── scamEngine.ts      Local detection and text redaction
│   │   ├── aiBrain.ts         Cloud waterfall and constrained merge
│   │   ├── riskPolicy.ts      Shared severity and score rules
│   │   └── sessionSafety.ts   Persistent session safety floor
│   └── voice/
│       ├── sttService.ts      Speech recognition and capture
│       ├── ttsService.ts      Speech output and fallback
│       ├── audioFormat.ts     Media type and signature checks
│       └── emergencyHindi.ts  Embedded emergency audio
├── scripts/security-check.mjs
├── tests/ruko.test.ts
├── .github/                   CI and dependency-update configuration
├── .env.example
├── vercel.json
├── PRD.md
└── README.md
```

## Wispr Flow workflow

As documented in the project's existing build narrative, Wispr Flow voice dictation supported product requirements, bilingual scam playbook authoring, UI/UX feedback, accessibility refinements and debugging prompts.

This describes the development workflow, not a runtime Wispr Flow integration. The runtime speech pipeline is described separately above. A judge should assess the submitted workflow demonstration or recording as evidence of actual Wispr Flow usage; the README is not independent proof of that usage.

## Limitations and release gates

### Known limitations

- Rule-based and model-assisted classification can produce false positives and false negatives. A labelled benchmark and target-user studies are needed before reporting accuracy or impact metrics.
- Short, ambiguous, or bare-link input may not contain enough evidence to determine intent. Ruko does not open a URL, validate its reputation or authenticate a notice.
- Live Guardian is experimental speakerphone monitoring, not native phone-call interception. Recognition quality, ambient noise, audio echo and browser microphone policies affect reliability.
- Raw cloud speech cannot be transcript-masked before transcription. Best-effort masking cannot guarantee complete credential removal.
- No public availability guarantee: unauthenticated endpoints, provider quotas, instance-local limits and external services constrain reliability.
- Full CSP is report-only; shared quotas and platform WAF are configuration-dependent.
- Automated tests and clean npm audit results do not replace live penetration testing, real device testing or independent security certification.

### Release verification checklist

- [x] Regression, production build and API type checks passed on the recorded candidate.
- [x] Dependency scans and scoped credential checks passed on the recorded candidate.
- [x] Vercel preview deployment succeeded on the recorded candidate.
- [ ] Verify real Groq, Gemini and Deepgram requests on the preview.
- [ ] Test Hindi/English recognition, actual Kokoro inference and bundled emergency playback on desktop and budget Android devices.
- [ ] Verify Live Guardian start, stop, restart, provisional/final recognition and final-verdict handoff.
- [ ] Inspect evidence export and family sharing without disclosing real data.
- [ ] Configure and verify WAF, shared quota protection and provider usage controls.
- [ ] Check actual deployed security headers, validate CSP resource restrictions and enforce the compatible full policy.
- [x] PR #11 merged into main (includes PR #10 runtime hardening in its base).
- [x] Keyless Docker build, startup, port and asset smoke checks passed on the recorded candidate.
- [x] Vercel deployment status successful for the PR #11 merge commit.
- [ ] Verify post-merge CI and live runtime behavior, including interactive Docker browser testing.

See [finale validation protocol](docs/FINALE_VALIDATION.md) for reproducible acceptance criteria. Animation timings target responsive rendering; 60 FPS has not been measured on budget devices.

Further evaluation: a consent-based older-adult usability study, a labelled Hindi/Hinglish/English scam and benign-text benchmark, and measured local verdict and audio-start latency. No unmeasured success rates or prevented-loss figures are claimed.

## Responsible vulnerability reporting

Please report suspected vulnerabilities privately using GitHub's private vulnerability reporting if enabled, or contact the repository maintainer privately. Include the affected revision, impact, expected versus observed behavior, and a minimal synthetic reproduction. Do not publish real credentials, recordings, sensitive transcripts or exploit payloads in public issues.

Use a local or authorized preview environment for security tests. Do not perform disruptive load testing, exhaust shared quotas, or submit real reports to public emergency services.

For actual suspected financial cybercrime in India, use the official helpline **1930** and [National Cyber Crime Reporting Portal](https://cybercrime.gov.in/). For suspicious communications, the [Sanchar Saathi portal](https://sancharsaathi.gov.in/sfc/) is an additional reporting resource.

---

<p align="center"><strong>रुको. बोलो. बचो.</strong><br/>Technology should help people make a safer decision when it matters most.</p>
