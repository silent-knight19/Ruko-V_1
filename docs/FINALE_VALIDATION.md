# Finale release validation

Status: pending execution. Never represent this checklist as completed evidence.

## Release gates
- Record release SHA, deployment URL, date, Node version and device/browser versions.
- Run npm ci, npm test, npm run build, npm audit --omit=dev and npm audit. Record outputs; investigate advisories rather than blindly forcing upgrades.
- In Vercel verify server-only provider keys, both Upstash credentials, RUKO_REQUIRE_SHARED_QUOTA=true, WAF rate limits and provider usage alerts. Do not capture secrets.
- In authorized preview, submit synthetic inputs to analyze, TTS and STT; record status, actual provider, latency and audible output. Verify invalid media, oversized input, quota denial and fallback. Never exhaust production quotas.
- Validate restrictive CSP in preview with model loading, WASM, workers, audio playback and all navigation; enforce only after successful browser tests.
- Test Android budget device, desktop Chrome, microphone denial, weak network, airplane mode after warm load, and offline cold start. Record actual limitations.
- Verify fixed Hindi emergency clip is audible and dynamic Hindi speech is not promised offline.
- Verify no raw transcript is sent to TTS and consent/disclosure precedes microphone use. Raw cloud STT audio is not anonymized.
- Record actual Wispr Flow development workflow and check official submission requirements; do not claim runtime integration.
- Freeze release SHA and record a clearly labelled simulated-call backup demo.

## Older-adult formative study
Recruit at least five consenting adults aged 60+. Use synthetic scam scenarios, no real credentials, no real emergency calls. Allow withdrawal. Do not retain identifiable recordings.
Tasks: start voice check, correct transcript, explain warning, locate family help, locate reporting.
Record anonymous participant ID, device, language, task, completion (independent/assisted/failed), seconds, confusion and suggested fix. Report sample size and limitations.

## Detection benchmark
Create an independently labelled holdout of 150 synthetic or consented de-identified transcripts: 60 scam, 45 legitimate, 30 ambiguous, 15 adversarial/noisy. Balance Hindi, Hinglish and English; avoid reusing regression fixtures. Have a second reviewer resolve disputed labels. Evaluate local and cloud modes separately; record provider and release SHA. Report confusion matrix, critical recall, precision, benign false-positive rate and failures. Do not tune against the holdout and then report it as independent.

## Evidence table
| Gate | Result | Evidence location |
|---|---|---|
| Build/tests/audit | Pending | |
| Production proxies and quotas | Pending | |
| CSP preview | Pending | |
| Device and latency checks | Pending | |
| Detection benchmark | Pending | |
| Older-adult study | Pending | |
| Wispr Flow and official rules | Pending | |
