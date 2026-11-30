# Baat Pakki — *Jo bola, wahi likha*

**What was said is what's written.** A voice-first app that turns a spoken hiring chat between an employer and a domestic worker into a simple agreement in both their languages.

Built for **Build for Bharat — Round 2**.

---

## The problem and the solution

In India, domestic workers (cooks, cleaners, nannies) are hired after a short spoken chat. Nothing is written down, so disputes come later over the pay date, leave, extra work when guests come, and notice. Often the worker and the employer don't share a language, and the worker may not be able to read. **Baat Pakki** lets both people talk, each in their own language. It turns the conversation into a simple agreement in **both** languages. It asks about anything they forgot (the **gap-finder**), reads the terms back to each person in their own language, and records each person's spoken **"yes"**. Both get a copy on WhatsApp.

**Voice-first:** every input in the core flow is spoken: the deal, the answers to gap questions and the consent. Typing is only an optional fallback, for correcting a name, fixing a misheard word or adding phone numbers.

## Who it's for

- **Domestic workers** (cooks, cleaners, nannies, caregivers), including people who can't read, or can't read the employer's language.
- **Households hiring them**, who want clear terms without a lawyer or a form.
- Later: worker collectives, placement agencies and NGOs who help draw up fair terms.

## The 30-second flow

1. **Who's here:** each person taps their language (English, हिन्दी, বাংলা, ಕನ್ನಡ, தமிழ், తెలుగు, मराठी) and says their name.
2. **Talk it out:** two big mic buttons, one per person, each labelled in that person's language. Every turn shows up as a chat bubble with a translation.
3. **Agreement cards:** one card per term (🧹 work, ⏰ days & hours, ₹ pay, 📅 pay date, 🛌 weekly off, 🌴 leave, 👥 guests / extra work, 🔔 notice, ➕ other). Each card shows both languages side by side. Missing terms are amber: *Not decided yet*.
4. **Gap-finder:** each missing term is asked aloud in both languages. Either person answers by voice and the card turns green. "Skip — decide later" is allowed.
5. **Read back:** the whole agreement is spoken to each person in their own language, with each card highlighted as it's read.
6. **Say yes:** each person records "Yes, I agree" or "हाँ, मंज़ूर है". The audio, the transcript and the time are saved.
7. **Done:** the agreement in both languages, both spoken yeses, an **Agreement ID** (a SHA-256 fingerprint) and "Send on WhatsApp" for each person in their own language. There's also "Save as PDF" and a shareable page at `/a/<id>`.

## How to run

```bash
git clone <this repo> && cd baat-pakki
docker compose up
```

Open **http://localhost:3000** in **Chrome or Edge** and **allow the microphone**.

- You don't need a `.env` file or any API keys. Without keys the app runs in **Sample mode** with browser speech (see below).
- The microphone only works on **http://localhost** or **HTTPS**. On another device, use the HTTPS deploy (see [Deploy](#deploy)).
- To turn on real AI and Indian-language voices, copy `.env.example` to `.env`, fill in the keys, and run `docker compose up --build`.
- **Cheapest real setup:** a free Google AI Studio key (`GEMINI_API_KEY`) for the AI, plus Sarvam's free signup credit (`SARVAM_API_KEY`) for voice.

**Without Docker** (Node 20+): `npm install`, then `npm run dev`. The API runs on :3000 and the app on http://localhost:5173. Alternatively: `npm run build && npm start`, then open http://localhost:3000.

**Tests:** `npm test` runs 77 Vitest tests covering the schema, the gap logic, yes-detection, hashing and the API.

## Environment variables

Every variable is optional. `docker-compose.yml` passes each one through `environment:` with an empty default (no `env_file`), so a missing `.env` never breaks startup. Keys stay on the server; the browser never sees them, and `/api/status` reports which providers are active, never the keys.

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `3000` | Port the server listens on. Render and Railway set this for you. |
| `LLM_PROVIDER` | `auto` | `auto` uses Anthropic if `ANTHROPIC_API_KEY` is set, then Gemini if `GEMINI_API_KEY` is set, then Sarvam chat if `SARVAM_API_KEY` is set, otherwise Sample mode. `anthropic`, `gemini` or `sarvam` forces one; it falls back to Sample if that key is missing. |
| `ANTHROPIC_API_KEY` | — | Turns on Claude for understanding the deal, the gap-finder and translation. |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | Claude model. |
| `GEMINI_API_KEY` | — | Turns on Google Gemini for the same AI steps. A free key is available from Google AI Studio. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model for the AI steps. |
| `GEMINI_STT_MODEL` | `gemini-3.5-transcribe` | Gemini model for voice in (speech-to-text), used when there is no Sarvam key. |
| `SARVAM_API_KEY` | — | Turns on Sarvam speech-to-text and text-to-speech (and Sarvam chat if there's no Anthropic key). |
| `SARVAM_CHAT_MODEL` | `sarvam-105b` | Sarvam chat model. |
| `SARVAM_STT_MODEL` | `saaras:v3` | Speech-to-text model. `saaras:v4` is Sarvam's newer default and also works. |
| `SARVAM_TTS_MODEL` | `bulbul:v3` | Text-to-speech model. |
| `SARVAM_TTS_SPEAKER` | `shubh` | Bulbul voice. |
| `VOICE_PROVIDER` | `auto` | Voice in: `auto` uses Sarvam if `SARVAM_API_KEY` is set, then Gemini if `GEMINI_API_KEY` is set, otherwise the browser. Voice out: Sarvam if its key is set, otherwise the browser. `sarvam`, `gemini` or `browser` forces one. |
| `PUBLIC_BASE_URL` | current origin | Base for the `/a/<id>` links in WhatsApp messages, e.g. `https://baat-pakki.onrender.com`. |
| `DATA_DIR` | `./data` (`/app/data` in Docker) | Where `agreements.json` is stored. |

The status chips on the Home screen show what's active: **Voice in:** Sarvam / Gemini / Browser · **Voice out:** Sarvam / Browser · **AI:** Claude / Gemini / Sarvam / Sample.

When run without Docker (`npm start` / `npm run dev`), the server reads `./.env` itself. Real environment variables take precedence.

## Sample mode

With no AI key, a banner says *"Sample mode: AI key not set — using a scripted conversation."* The app still works end to end, using a scripted 2-minute scene:

- **Priya** (employer, English): *"Rekha will come Monday to Saturday, 7 to 10 in the morning, for cooking and cleaning. I'll pay nine thousand a month."*
- **Rekha** (worker, Hindi): *"मुझे हर महीने 5 तारीख़ तक पैसा चाहिए। और दिवाली पे एक हफ़्ता छुट्टी चाहिए।"* ("I need my pay by the 5th of every month. And I need one week off at Diwali.")
- The AI step finds that **weekly off, extra work and notice are missing**. The gap answers are "Sunday chhutti rahegi", "If guests come, 200 rupees extra that day" and "Chhodna ho to ek doosre ko 15 din pehle batayenge".

In Sample mode, every AI result is the scripted result and is labelled *Sample result*. If the browser has no speech-to-text, the transcripts come from the script too ("Use the sample conversation" and "Use the sample answer" buttons). With real keys, **Try the sample** only pre-fills the two opening lines, so the rest of the flow runs live.

## Architecture

```
 Browser (React + Vite + TS + Tailwind)                    Server (Node 20 + Express 5, TypeScript)
 ┌──────────────────────────────────────┐   JSON / audio   ┌──────────────────────────────────────────────┐
 │ Screens: Who's here → Talk → Cards → │ ───────────────▶ │ GET  /api/health, /api/status                │
 │ Gaps → Read back → Say yes → Final   │                  │ POST /api/stt   → Sarvam speech-to-text      │
 │                                      │                  │ POST /api/tts   → Sarvam text-to-speech      │
 │ Voice in:  Web Speech API or         │                  │ POST /api/ai/extract | gap | translate       │
 │            MediaRecorder → /api/stt  │                  │      → Claude, Gemini or Sarvam chat         │
 │ Voice out: speechSynthesis or        │                  │      strict JSON → zod → 1 retry → error     │
 │            /api/tts → <audio>        │                  │ POST/GET /api/agreements → agreements.json   │
 │ Sample "AI": scripted fixtures       │                  │ serves the built frontend + /a/:id           │
 └──────────────────────────────────────┘                  └──────────────────────────────────────────────┘
                     └──────── src/shared: zod schema, 7-language labels, gap logic, yes-detection, SHA-256 ────────┘
```

- **One container, one compose service (`app`)**. The multi-stage `node:20-slim` build has no native dependencies, and the runtime image holds only production deps and the built files.
- **Shared code** (`src/shared`) is used by both sides: the agreement schema (zod), the term list, labels and fallback questions in all 7 languages, the gap-finder rules, yes-detection, and the hash.
- **AI calls** always ask for strict JSON and validate it with zod. If the JSON is invalid, they retry once with the validation error included, then show a friendly error. The prompts say to record only what was actually said, never invent numbers, mark ambiguity as "unclear" and ask about it, use grade-5 wording, and write money as "₹9,000 per month".
- **The gap-finder** always checks weekly off, leave, pay date, notice, extra work and days & hours, even if the AI doesn't flag them.
- **Agreement ID** = the first 8 hex characters of SHA-256 over the canonical JSON of the names, the terms and both consent timestamps. The server recomputes it on save, and the public page re-checks it ("✓ Unchanged since both said yes").
- **Storage** is a JSON file at `/app/data/agreements.json` on a named Docker volume. It is created if missing, and writes are atomic.

```
src/client   React app (screens/, components/, voice/recognize.ts, voice/speak.ts, ai.ts, state.tsx)
src/server   Express app (app.ts routes, llm.ts, sarvam.ts, prompts.ts, storage.ts, config.ts)
src/shared   schema.ts, terms.ts, i18n.ts, gaps.ts, affirm.ts, hash.ts, sha256.ts, fixtures.ts
tests        Vitest: schema, gaps, affirmation, hash, API
```

## Third-party dependencies and risks

| Dependency | Used for | Cost risk | Availability risk | Fallback |
|---|---|---|---|---|
| **Sarvam speech-to-text** (`saaras`) | Voice in (Indian languages, code-mixed speech) | Pay-per-use per audio duration; a 2-minute agreement is a handful of short clips | External API with rate limits; REST accepts ≤ 30 s per clip (the app caps clips at 25 s) | Browser Web Speech API; typing |
| **Sarvam text-to-speech** (`bulbul`) | Reading questions and the agreement aloud | Pay-per-use per character; repeated lines are cached in the browser | External API; ≤ 2,500 characters per request (the app speaks one card at a time) | Browser `speechSynthesis`; if the device has no voice for the language, the text stays on screen with a note |
| **Sarvam chat** (`sarvam-105b`) | Understanding the deal, gaps, translation (when there's no Anthropic or Gemini key) | Per token | External API | Claude or Gemini, or Sample mode |
| **Anthropic Claude** (`claude-sonnet-5-5` by default) | Understanding the deal, gaps, translation | Per token (Sonnet 5.5: $2 / $10 per million input/output tokens). One agreement is a few short calls, so likely a few US cents (estimate, not measured) | External API; rate limits; a refusal is handled by the server-side fallback beta | Gemini or Sarvam chat, or Sample mode |
| **Google Gemini** (`gemini-3.5-flash-lite` and `gemini-3.5-transcribe` by default) | Understanding the deal, gaps, translation; voice in when there is no Sarvam key | Free tier from Google AI Studio; one agreement is about 8–10 short calls | Free-tier limits are per project and change over time (check aistudio.google.com/rate-limit); a limit hit shows a friendly "wait a minute" message | Claude or Sarvam chat, or Sample mode |
| **Browser Web Speech API** | Voice in without Sarvam or Gemini | Free | **Speech recognition works only in Google Chrome and Microsoft Edge.** Firefox has none; Brave, Opera and VS Code's preview expose it but always fail with a `network` error. It needs internet and **sends audio to the browser vendor's speech service** (Google or Microsoft) | Set `GEMINI_API_KEY` or `SARVAM_API_KEY`; typing |
| **Browser `speechSynthesis`** | Voice out without Sarvam | Free | Indic voices depend on the device and OS; many laptops lack Bengali, Kannada, Tamil, Telugu or Marathi voices | Set `SARVAM_API_KEY`; text on screen |
| **WhatsApp `wa.me` links** | Sharing a copy | Free (no WhatsApp API) | Needs WhatsApp on the device | Copy link, Save as PDF |
| **Google Fonts** (Noto Sans family) | Indic scripts | Free | Needs internet | System fonts |

## Privacy

- **API keys stay on the server.** The browser only talks to `/api/*`, and `/api/status` never returns secrets.
- **What leaves the device:** spoken audio goes to Sarvam if it's set up, otherwise to Gemini if that's set up. Otherwise it goes to the browser vendor's speech service (Google or Microsoft) through the Web Speech API. Transcripts go to Claude, Gemini or Sarvam for understanding and translation. Sample mode sends no text to any AI.
- **Gemini free tier:** Google's pricing page says free-tier content is used to improve Google's products; paid-tier content isn't. That's fine for a demo, but real workers' conversations should go through a paid key.
- **What is stored:** the final agreement, the conversation transcript, and both consent recordings (base64 audio) go in a plain JSON file on the server. The in-progress draft stays in the browser's localStorage until a new agreement is started.
- **Sharing:** anyone with an `/a/<id>` link can view that agreement. There are no accounts, no analytics and no ads.
- **For production:** encrypt data at rest, add access control and deletion on request, set a retention policy, ask for explicit consent before recording, and follow India's Digital Personal Data Protection Act.

## Limitations

- **This is not a legal contract or legal advice.** It is a clear, shared record of what both people said and agreed to.
- Speech recognition can mishear names, numbers and code-mixed speech. Every bubble has ✏️ Fix, and names can be edited.
- Browser speech recognition needs Chrome or Edge. The microphone needs localhost or HTTPS.
- Sample mode only knows the scripted English–Hindi scene. Other languages need an AI key.
- The spoken "yes" is detected by keywords (a short list per language with negations rejected). It does not verify the speaker's identity.
- The Agreement ID makes changes visible (tamper-evident). It is not a digital signature, and there is no identity verification.
- Storage is a single JSON file, which suits a prototype. Free hosting tiers wipe it on restart.

## Roadmap

- **Next: contractors and labourers** (daily wage, site work, advance and deductions), then **room rentals** (rent, deposit, notice, what's included).
- Karnataka's draft domestic workers bill would require written agreements. Baat Pakki can produce that record in the worker's own language.
- An offline, low-bandwidth mode with on-device speech, and a WhatsApp chatbot so the whole flow can run inside WhatsApp.
- Renewals and changes ("same terms, new pay from next month"), reminders on pay day, and a one-tap "dispute" view that plays back the relevant consent.
- Partner flows for worker unions and NGOs, and an optional sign-off by a witness.

## Demo script (≈ 2 minutes, laptop, Chrome)

**Setup:** set `ANTHROPIC_API_KEY` and `SARVAM_API_KEY` in `.env`, then run `docker compose up --build`. Open http://localhost:3000, allow the microphone and turn the volume up. With no keys, the same script works in Sample mode.

1. **Home (10 s):** "Hiring a cook or a cleaner in India is a spoken deal. Nothing is written, and that's where disputes start." Point to the status chips (Voice in: Sarvam · Voice out: Sarvam · AI: Claude), then click **New agreement / नया समझौता**.
2. **Who's here (15 s):** Employer taps **English** and says "My name is Priya". Worker taps **हिन्दी** and says "मेरा नाम रेखा है". Show the name as heard and the edit option, then click **Next**.
3. **Talk it out (30 s):** Priya taps her mic: *"Rekha will come Monday to Saturday, 7 to 10 in the morning, for cooking and cleaning. I'll pay nine thousand a month."* Rekha taps **दबाकर बोलिए**: *"Mujhe har mahine 5 tareekh tak paisa chahiye. Aur Diwali pe ek hafta chhutti chahiye."* Point out the translations under each bubble, then click **Make the agreement**.
4. **Cards (10 s):** green cards show what was agreed. Three are amber and **Not decided yet**: weekly off, guests / extra work, notice.
5. **Gap-finder (30 s):** each question is read aloud in English, then Hindi. Rekha: *"Sunday chhutti rahegi."* (the card turns green). Priya: *"If guests come, 200 rupees extra that day."* Rekha: *"Chhodna ho to ek doosre ko 15 din pehle batayenge."*
6. **Read back (10 s):** tap **Read to worker — मुझे पढ़कर सुनाइए**. Each card lights up as it's read in Hindi.
7. **Say yes (10 s):** Priya says "Yes, I agree" and Rekha says "Haan, manzoor hai". A green tick appears for each.
8. **Done (15 s):** show the **Agreement ID** and play Rekha's recorded yes. Click **Send to worker on WhatsApp** (the summary is in Hindi), then **Save as PDF**. Open the shareable page and toggle **हिन्दी** and **Read aloud**. Close with "Jo bola, wahi likha."

*Backup:* if the mic misbehaves, go Home and click **Try the sample**.

## Deploy

The same Dockerfile runs on **Render** or **Railway**. Both give you HTTPS, which the microphone needs on any address other than localhost.

- **Render:** New → Blueprint (uses `render.yaml`), or New → Web Service → this repo → Runtime: Docker. Add your keys as environment variables and set `PUBLIC_BASE_URL` to the `https://…onrender.com` URL. Render sets `PORT`. The health check path is `/api/health`.
- **Railway:** New Project → Deploy from GitHub repo. Railway detects the Dockerfile. Add the variables, then Settings → Networking → Generate Domain, and set `PUBLIC_BASE_URL` to that URL.
- Free-tier storage resets on restart, so saved agreements disappear. That's fine for a demo. Attach a disk or volume at `/app/data` to keep them.
