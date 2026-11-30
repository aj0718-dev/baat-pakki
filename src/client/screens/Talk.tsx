import { useEffect, useRef, useState } from "react";
import { ApiError, type Status } from "../api";
import { extractAgreement, translateText } from "../ai";
import { Bubble } from "../components/Bubble";
import { LiveTranscript, MicButton, useRecorder } from "../components/Mic";
import { SampleBanner } from "../components/StatusChips";
import { Button, ErrorBox, Note, Spinner } from "../components/ui";
import { nowIso, voiceInputMode } from "../lib";
import { useStore } from "../state";
import { UNSUPPORTED_MESSAGE } from "../voice/recognize";
import { speak, stopSpeaking } from "../voice/speak";
import { sampleOpeningTurns } from "../../shared/fixtures";
import { buildGapQueue } from "../../shared/gaps";
import { t } from "../../shared/i18n";
import { htmlLang, langInfo, partyLangs, type LangCode } from "../../shared/languages";
import { toTerms, type Speaker, type Turn } from "../../shared/schema";

export function Talk({ status }: { status: Status | null }) {
  const { draft, update, go } = useStore();
  const { parties } = draft;
  const mode = voiceInputMode(status);
  const recorder = useRecorder(mode ?? undefined);
  const [translating, setTranslating] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [typing, setTyping] = useState<Speaker | null>(null);
  const [typed, setTyped] = useState("");
  const [making, setMaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [draft.transcript.length]);

  const otherLang = (s: Speaker): LangCode => (s === "employer" ? parties.worker.lang : parties.employer.lang);

  async function translate(turn: Turn) {
    const to = otherLang(turn.speaker);
    if (to === turn.lang) return;
    setTranslating((m) => ({ ...m, [turn.at]: true }));
    setFailed((m) => ({ ...m, [turn.at]: "" }));
    try {
      const tr = await translateText(turn.text, turn.lang, [to], status);
      if (tr) {
        update((d) => ({ ...d, transcript: d.transcript.map((x) => (x.at === turn.at ? { ...x, translation: tr } : x)) }));
      } else if (status?.ai === "sample") {
        setFailed((m) => ({ ...m, [turn.at]: "Translation needs an AI key (Sample mode only translates the scripted lines)." }));
      }
    } catch (e) {
      setFailed((m) => ({ ...m, [turn.at]: e instanceof ApiError ? `Translation failed: ${e.message}` : "Translation failed." }));
    } finally {
      setTranslating((m) => ({ ...m, [turn.at]: false }));
    }
  }

  function addTurn(speaker: Speaker, text: string) {
    const turn: Turn = { speaker, lang: parties[speaker].lang, text, at: nowIso() };
    update((d) => ({ ...d, transcript: [...d.transcript, turn] }));
    void translate(turn);
  }

  async function speakTurn(speaker: Speaker) {
    const r = await recorder.record(`talk-${speaker}`, { lang: parties[speaker].lang, maxSeconds: 45 });
    if (r?.text) addTurn(speaker, r.text);
  }

  async function makeAgreement() {
    stopSpeaking();
    setError(null);
    setMaking(true);
    try {
      const { ai, sample } = await extractAgreement(parties, draft.transcript, status);
      const terms = toTerms(ai, null, "conversation");
      const langs = partyLangs(parties.employer.lang, parties.worker.lang);
      update((d) => ({
        ...d,
        terms,
        missing_questions: ai.missing_questions,
        gaps: { queue: buildGapQueue(terms, ai.missing_questions, langs), index: 0, skipped: [] },
        sample,
        consents: {},
        final: null,
      }));
      go("agreement");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't make the agreement. Please try again.");
    } finally {
      setMaking(false);
    }
  }

  const mic = (who: Speaker) => {
    const p = parties[who];
    return (
      <div className={`rounded-3xl border-2 p-4 ${who === "employer" ? "border-teal-200 bg-teal-50/60" : "border-sky-200 bg-sky-50/60"}`}>
        <MicButton
          recorder={recorder}
          recKey={`talk-${who}`}
          label={`${p.name} — ${t("speak", p.lang)}`}
          sublabel={`${who === "employer" ? "Employer" : "Worker"} speaks · ${langInfo(p.lang).native}`}
          lang={p.lang}
          tone={who === "employer" ? "teal" : "indigo"}
          onPress={() => speakTurn(who)}
          disabled={making}
        />
        <div className="mt-2">
          <LiveTranscript recorder={recorder} recKey={`talk-${who}`} lang={p.lang} />
        </div>
        {recorder.error?.key === `talk-${who}` && (
          <div className="mt-2">
            <ErrorBox onClose={recorder.clearError}>{recorder.error.message}</ErrorBox>
          </div>
        )}
        <div className="mt-2 text-center">
          <button
            type="button"
            className="min-h-10 text-sm text-teal-900 underline-offset-4 hover:underline"
            onClick={() => {
              setTyping(who);
              setTyped("");
            }}
            aria-label={`Type instead of speaking for ${p.name}`}
          >
            ⌨️ Type instead
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold">Talk it out</h1>
        <p className="text-lg text-muted">
          Talk about the work, timings, pay and holidays — each in your own language. Speak as many times as you like.
        </p>
      </div>
      <SampleBanner status={status} />
      {!mode && status && (
        <Note tone="warn">
          {UNSUPPORTED_MESSAGE}
          {status.ai === "sample" && draft.transcript.length === 0 && (
            <div className="mt-2">
              <Button variant="secondary" onClick={() => update((d) => ({ ...d, transcript: sampleOpeningTurns() }))}>
                Use the sample conversation
              </Button>
            </div>
          )}
        </Note>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {mic("employer")}
        {mic("worker")}
      </div>

      {typing && (
        <div className="space-y-2 rounded-2xl border border-stone-300 bg-white p-4">
          <label className="block font-semibold" htmlFor="typed-turn">
            {parties[typing].name} types ({langInfo(parties[typing].lang).native})
          </label>
          <textarea
            id="typed-turn"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            lang={htmlLang(parties[typing].lang)}
            rows={2}
            className="block w-full rounded-xl border-2 border-stone-200 p-3 text-lg focus:border-teal-700 focus:outline-none"
          />
          <div className="flex gap-2">
            <Button
              disabled={!typed.trim()}
              onClick={() => {
                addTurn(typing, typed.trim());
                setTyping(null);
              }}
            >
              Add
            </Button>
            <Button variant="ghost" onClick={() => setTyping(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <section aria-label="Conversation" className="space-y-3">
        {draft.transcript.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-300 p-6 text-center text-lg text-muted">
            Nothing yet. Tap a mic and start talking — for example the work, the timings and the pay.
          </p>
        ) : (
          <ol className="space-y-3">
            {draft.transcript.map((turn) => (
              <Bubble
                key={turn.at}
                turn={turn}
                parties={parties}
                translating={translating[turn.at]}
                translationNote={failed[turn.at]}
                onPlay={(text, lang) => void speak(text, lang, status?.tts ?? "browser").catch(() => undefined)}
                onEdit={(text) => {
                  const next = { ...turn, text, translation: undefined };
                  update((d) => ({ ...d, transcript: d.transcript.map((x) => (x.at === turn.at ? next : x)) }));
                  void translate(next);
                }}
                onRemove={() => update((d) => ({ ...d, transcript: d.transcript.filter((x) => x.at !== turn.at) }))}
              />
            ))}
          </ol>
        )}
        <div ref={endRef} />
      </section>

      {error && <ErrorBox onClose={() => setError(null)}>{error}</ErrorBox>}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={() => go("parties")} aria-label="Back to who's here">
          ← Back
        </Button>
        <Button
          size="xl"
          disabled={draft.transcript.length === 0 || making || recorder.busy}
          onClick={makeAgreement}
          aria-label="Make the agreement from this conversation"
        >
          {making ? <Spinner label="Writing the agreement…" /> : <>📝 Make the agreement</>}
        </Button>
      </div>
    </div>
  );
}
