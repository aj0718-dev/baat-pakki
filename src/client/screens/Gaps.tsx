import { useEffect, useRef, useState } from "react";
import { ApiError, type Status } from "../api";
import { answerGap, translateText } from "../ai";
import { Bubble } from "../components/Bubble";
import { LiveTranscript, MicButton, useRecorder } from "../components/Mic";
import { TermCard } from "../components/TermCard";
import { Button, Card, ErrorBox, Note, Spinner } from "../components/ui";
import { nowIso, voiceInputMode } from "../lib";
import { useStore } from "../state";
import { UNSUPPORTED_MESSAGE } from "../voice/recognize";
import { NoVoiceError, speak, stopSpeaking } from "../voice/speak";
import { sampleGapTurn } from "../../shared/fixtures";
import { t, termLabel } from "../../shared/i18n";
import { htmlLang, langInfo, partyLangs, type LangCode } from "../../shared/languages";
import { toTerms, type Speaker, type Turn } from "../../shared/schema";
import { TERM_ICONS } from "../../shared/terms";
import { SampleResultNote } from "./AgreementCards";

type Phase = "asking" | "thinking" | "done";

export function Gaps({ status }: { status: Status | null }) {
  const { draft, update, go } = useStore();
  const { parties, terms, gaps } = draft;
  const mode = voiceInputMode(status);
  const recorder = useRecorder(mode ?? undefined);
  const [phase, setPhase] = useState<Phase>("asking");
  const [heard, setHeard] = useState<Turn | null>(null);
  const [speakingLang, setSpeakingLang] = useState<LangCode | null>(null);
  const [voiceNotes, setVoiceNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [stillUnclear, setStillUnclear] = useState(false);
  const [typing, setTyping] = useState<Speaker | null>(null);
  const [typed, setTyped] = useState("");
  const autoRead = useRef<number>(-1);

  const langs = partyLangs(parties.employer.lang, parties.worker.lang);
  const item = gaps?.queue[gaps.index];

  async function readQuestion() {
    if (!item) return;
    const notes: string[] = [];
    // Employer's language first, then the worker's.
    for (const l of langs) {
      const text = item.question[l];
      if (!text) continue;
      setSpeakingLang(l);
      try {
        await speak(text, l, status?.tts ?? "browser");
      } catch (e) {
        if (e instanceof NoVoiceError) notes.push(e.message);
      }
    }
    setSpeakingLang(null);
    setVoiceNotes(notes);
  }

  // Read each new question aloud once.
  useEffect(() => {
    if (!item || !gaps || phase !== "asking" || autoRead.current === gaps.index) return;
    autoRead.current = gaps.index;
    const id = window.setTimeout(() => void readQuestion(), 350);
    return () => window.clearTimeout(id);
  }, [gaps?.index, phase]);

  useEffect(() => () => stopSpeaking(), []);

  if (!terms || !gaps) {
    return (
      <div className="space-y-4">
        <p className="text-lg">Make the agreement first.</p>
        <Button onClick={() => go("talk")}>← Back to the conversation</Button>
      </div>
    );
  }

  function nextIndex(fromIndex: number, latest = terms!) {
    let j = fromIndex + 1;
    while (j < gaps!.queue.length && latest[gaps!.queue[j].term].status === "agreed") j++;
    return j;
  }

  function goNext(skip = false) {
    stopSpeaking();
    setHeard(null);
    setError(null);
    setStillUnclear(false);
    setVoiceNotes([]);
    setPhase("asking");
    update((d) => {
      if (!d.gaps) return d;
      const skipped = skip && item ? [...new Set([...d.gaps.skipped, item.term])] : d.gaps.skipped;
      return { ...d, gaps: { ...d.gaps, skipped, index: nextIndex(d.gaps.index, d.terms ?? terms!) } };
    });
  }

  async function submit(turn: Turn) {
    if (!item) return;
    stopSpeaking();
    setError(null);
    setHeard(turn);
    setPhase("thinking");
    update((d) => ({ ...d, transcript: [...d.transcript, turn] }));
    // Translate the answer in the background for the record.
    const other = turn.speaker === "employer" ? parties.worker.lang : parties.employer.lang;
    if (!turn.translation && other !== turn.lang) {
      translateText(turn.text, turn.lang, [other], status)
        .then((tr) => {
          if (!tr) return;
          setHeard((h) => (h && h.at === turn.at ? { ...h, translation: tr } : h));
          update((d) => ({ ...d, transcript: d.transcript.map((x) => (x.at === turn.at ? { ...x, translation: tr } : x)) }));
        })
        .catch(() => undefined);
    }
    try {
      const { ai, sample } = await answerGap(parties, terms!, item, turn, status);
      const newTerms = toTerms(ai, terms!, "gap_answer");
      const settled = newTerms[item.term].status === "agreed";
      const newQ = ai.missing_questions.find((q) => q.term === item.term);
      update((d) => {
        if (!d.gaps) return d;
        const queue = d.gaps.queue.map((g, i) =>
          i === d.gaps!.index && !settled && newQ ? { ...g, question: { ...g.question, ...newQ.question }, reason: "unclear" as const } : g,
        );
        return {
          ...d,
          terms: newTerms,
          missing_questions: ai.missing_questions,
          sample: d.sample || sample,
          gaps: { ...d.gaps, queue },
        };
      });
      if (settled) {
        setPhase("done");
      } else {
        setStillUnclear(true);
        setPhase("asking");
        autoRead.current = -1; // read the (new) question again
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't update the agreement. Please try again.");
      setPhase("asking");
    }
  }

  async function answerBy(speaker: Speaker) {
    const lang = parties[speaker].lang;
    const r = await recorder.record(`gap-${speaker}`, { lang, maxSeconds: 30 });
    if (r?.text) await submit({ speaker, lang, text: r.text, at: nowIso(), term: item?.term });
  }

  // ----- all questions done -----
  if (!item) {
    const open = gaps.queue.filter((g) => terms[g.term].status !== "agreed");
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-extrabold">All questions done 🎉</h1>
        {open.length > 0 ? (
          <Note tone="warn">
            Still not decided: {open.map((g) => `${TERM_ICONS[g.term]} ${termLabel(g.term, "en-IN")}`).join(", ")}. These will show as
            “Not decided” in the final agreement.
          </Note>
        ) : (
          <Note tone="good">Everything important is decided.</Note>
        )}
        <div className="space-y-3">
          {gaps.queue.map((g) => (
            <TermCard key={g.term} termKey={g.term} term={terms[g.term]} parties={parties} />
          ))}
        </div>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Button variant="ghost" onClick={() => go("agreement")}>
            ← See all cards
          </Button>
          <Button size="xl" onClick={() => go("readback")} aria-label="Next: read the agreement back">
            Next: read it back →
          </Button>
        </div>
      </div>
    );
  }

  const term = terms[item.term];
  const sampleTurn = status?.ai === "sample" ? sampleGapTurn(item.term) : null;
  const position = gaps.index + 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-extrabold">What did you forget?</h1>
          <p className="text-lg text-muted">
            Question {position} of {gaps.queue.length} — either person can answer.
          </p>
        </div>
        <ol className="flex flex-wrap gap-1" aria-label="Questions">
          {gaps.queue.map((g, i) => {
            const done = terms[g.term].status === "agreed";
            const skipped = gaps.skipped.includes(g.term);
            const current = i === gaps.index;
            return (
              <li
                key={g.term}
                title={termLabel(g.term, "en-IN")}
                className={`flex h-10 min-w-10 items-center justify-center rounded-full border-2 px-2 text-lg ${
                  current ? "border-teal-800 bg-teal-800 text-white" : done ? "border-emerald-400 bg-emerald-50" : skipped ? "border-stone-300 bg-stone-100 opacity-60" : "border-amber-300 bg-amber-50"
                }`}
                aria-current={current ? "step" : undefined}
              >
                <span aria-hidden="true">{done && !current ? "✓" : TERM_ICONS[g.term]}</span>
                <span className="sr-only">
                  {termLabel(g.term, "en-IN")}: {done ? "done" : skipped ? "skipped" : current ? "current" : "to do"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <SampleResultNote show={status?.ai === "sample"} />

      <Card className={`space-y-4 border-2 ${phase === "done" ? "border-emerald-300 bg-emerald-50/50" : "border-amber-300 bg-amber-50/60"}`}>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-3xl">
            {TERM_ICONS[item.term]}
          </span>
          <div>
            <div className={`text-sm font-semibold uppercase tracking-wide ${phase === "done" ? "text-emerald-800" : "text-amber-900"}`}>
              {phase === "done"
                ? "Decided ✓"
                : stillUnclear
                  ? "Still not clear — please answer again"
                  : item.reason === "unclear"
                    ? "Not clear yet"
                    : "Not decided yet"}
            </div>
            <h2 className="text-2xl font-bold">
              {termLabel(item.term, langs[0])}
              {langs[1] && <span lang={htmlLang(langs[1])} className="text-muted"> / {termLabel(item.term, langs[1])}</span>}
            </h2>
          </div>
        </div>
        <div className={`grid gap-3 ${langs.length > 1 ? "md:grid-cols-2" : ""}`}>
          {langs.map((l) => (
            <div
              key={l}
              className={`rounded-2xl border-2 bg-white p-4 transition-colors ${speakingLang === l ? "border-teal-600 ring-4 ring-teal-200" : "border-transparent"}`}
            >
              <div className="mb-1 flex items-center justify-between text-sm font-semibold text-muted">
                <span>
                  {langInfo(l).native}
                  {l === parties.employer.lang && l !== parties.worker.lang ? ` · for ${parties.employer.name}` : ""}
                  {l === parties.worker.lang && l !== parties.employer.lang ? ` · for ${parties.worker.name}` : ""}
                </span>
                <button
                  type="button"
                  className="min-h-10 rounded-lg px-2 text-teal-900 hover:bg-teal-50"
                  onClick={() => {
                    setSpeakingLang(l);
                    speak(item.question[l] ?? "", l, status?.tts ?? "browser")
                      .catch((e) => e instanceof NoVoiceError && setVoiceNotes([e.message]))
                      .finally(() => setSpeakingLang(null));
                  }}
                  aria-label={`Read the question aloud in ${langInfo(l).english}`}
                >
                  🔊 {speakingLang === l ? "Speaking…" : "Read"}
                </button>
              </div>
              <p lang={htmlLang(l)} className="text-2xl font-semibold leading-snug">
                {item.question[l]}
              </p>
            </div>
          ))}
        </div>
        {voiceNotes.map((n) => (
          <Note key={n} tone="warn">
            {n}
          </Note>
        ))}
      </Card>

      {phase === "asking" && (
        <>
          {!mode && status && <Note tone="warn">{UNSUPPORTED_MESSAGE} You can type the answer instead.</Note>}
          <div className="grid gap-4 sm:grid-cols-2">
            {(["employer", "worker"] as const).map((who) => {
              const p = parties[who];
              return (
                <div key={who} className={`rounded-3xl border-2 p-4 ${who === "employer" ? "border-teal-200 bg-teal-50/60" : "border-sky-200 bg-sky-50/60"}`}>
                  {mode && (
                    <MicButton
                      recorder={recorder}
                      recKey={`gap-${who}`}
                      label={`${p.name} — ${t("answer", p.lang)}`}
                      sublabel={`${who === "employer" ? "Employer" : "Worker"} answers · ${langInfo(p.lang).native}`}
                      lang={p.lang}
                      tone={who === "employer" ? "teal" : "indigo"}
                      onPress={() => answerBy(who)}
                    />
                  )}
                  <div className="mt-2">
                    <LiveTranscript recorder={recorder} recKey={`gap-${who}`} lang={p.lang} />
                  </div>
                  {recorder.error?.key === `gap-${who}` && <ErrorBox onClose={recorder.clearError}>{recorder.error.message}</ErrorBox>}
                  <div className="mt-2 text-center">
                    <button
                      type="button"
                      className="min-h-10 text-sm text-teal-900 underline-offset-4 hover:underline"
                      onClick={() => {
                        setTyping(who);
                        setTyped("");
                      }}
                    >
                      ⌨️ Type instead
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {typing && (
            <div className="space-y-2 rounded-2xl border border-stone-300 bg-white p-4">
              <label className="block font-semibold" htmlFor="typed-answer">
                {parties[typing].name}'s answer ({langInfo(parties[typing].lang).native})
              </label>
              <input
                id="typed-answer"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                lang={htmlLang(parties[typing].lang)}
                className="block min-h-12 w-full rounded-xl border-2 border-stone-200 px-3 text-lg focus:border-teal-700 focus:outline-none"
              />
              <div className="flex gap-2">
                <Button
                  disabled={!typed.trim()}
                  onClick={() => {
                    const who = typing;
                    setTyping(null);
                    void submit({ speaker: who, lang: parties[who].lang, text: typed.trim(), at: nowIso(), term: item.term });
                  }}
                >
                  Send answer
                </Button>
                <Button variant="ghost" onClick={() => setTyping(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
          {sampleTurn && (
            <div className="text-center">
              <Button variant="secondary" onClick={() => void submit({ ...sampleTurn, at: nowIso() })} aria-label="Use the scripted sample answer">
                ▶️ Use the sample answer: “{sampleTurn.text}”
              </Button>
            </div>
          )}
        </>
      )}

      {heard && (
        <ol aria-label="Answer heard">
          <Bubble turn={heard} parties={parties} translating={!heard.translation && phase === "thinking"} />
        </ol>
      )}

      {phase === "thinking" && (
        <div className="text-center text-lg">
          <Spinner label="Updating the agreement…" />
        </div>
      )}

      {phase === "done" && (
        <div className="space-y-4">
          <TermCard termKey={item.term} term={term} parties={parties} justUpdated />
          <div className="text-center">
            <Button size="xl" onClick={() => goNext(false)} aria-label="Next question">
              {nextIndex(gaps.index) < gaps.queue.length ? "Next question →" : "Finish questions →"}
            </Button>
          </div>
        </div>
      )}

      {error && <ErrorBox onClose={() => setError(null)}>{error}</ErrorBox>}

      {phase !== "done" && (
        <div className="flex flex-col-reverse gap-3 border-t border-stone-200 pt-4 sm:flex-row sm:justify-between">
          <Button variant="ghost" onClick={() => go("agreement")} aria-label="Back to the agreement cards">
            ← See all cards
          </Button>
          <Button variant="secondary" disabled={phase === "thinking" || recorder.busy} onClick={() => goNext(true)} aria-label="Skip this question and decide later">
            Skip — decide later
          </Button>
        </div>
      )}
    </div>
  );
}
