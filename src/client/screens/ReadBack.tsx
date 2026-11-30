import { useEffect, useRef, useState } from "react";
import type { Status } from "../api";
import { TermCard, termText } from "../components/TermCard";
import { Button, Note } from "../components/ui";
import { useStore } from "../state";
import { hasBrowserVoice, NoVoiceError, prefetchTts, speakSequence, stopSpeaking } from "../voice/speak";
import { t, termLabel } from "../../shared/i18n";
import { htmlLang, langInfo, type LangCode } from "../../shared/languages";
import type { Parties, Speaker, Terms } from "../../shared/schema";
import { TERM_KEYS, type TermKey } from "../../shared/terms";
import { SampleResultNote } from "./AgreementCards";

/** Terms worth reading/showing (skips an empty "Other"). */
export const visibleTerms = (terms: Terms): TermKey[] =>
  TERM_KEYS.filter((k) => !(k === "other_terms" && terms[k].status === "missing"));

/** The lines spoken when reading the agreement to someone in their language. */
export function readBackLines(terms: Terms, parties: Parties, lang: LangCode) {
  const keys = visibleTerms(terms);
  const intro = `${t("readIntro", lang)} ${parties.employer.name} — ${parties.worker.name}.`;
  return {
    keys,
    lines: [
      { text: intro, lang },
      ...keys.map((k) => ({ text: `${termLabel(k, lang)}: ${termText(k, terms[k], lang)}`, lang })),
    ],
  };
}

/** Hook: read the agreement aloud to one person, highlighting the card being read. */
export function useReadAloud(status: Status | null) {
  const [reading, setReading] = useState<string | null>(null);
  const [current, setCurrent] = useState<TermKey | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => () => stopSpeaking(), []);

  async function read(id: string, terms: Terms, parties: Parties, lang: LangCode): Promise<boolean> {
    if (reading) {
      stopSpeaking();
      setReading(null);
      setCurrent(null);
      return false;
    }
    setNote(null);
    const mode = status?.tts ?? "browser";
    if (mode === "browser" && !(await hasBrowserVoice(lang))) {
      setNote(`No voice for ${langInfo(lang).english} on this device — set SARVAM_API_KEY. The text is shown below.`);
      return false;
    }
    const { keys, lines } = readBackLines(terms, parties, lang);
    if (mode === "sarvam") prefetchTts(lines);
    setReading(id);
    let ok = false;
    try {
      ok = await speakSequence(lines, mode, (i) => setCurrent(i === 0 ? null : keys[i - 1]));
    } catch (e) {
      setNote(e instanceof NoVoiceError ? `${e.message} The text is shown below.` : "Couldn't play the audio. Please try again.");
    } finally {
      setReading(null);
      setCurrent(null);
    }
    return ok;
  }
  return { reading, current, note, read };
}

export function ReadBack({ status }: { status: Status | null }) {
  const { draft, go } = useStore();
  const { parties, terms } = draft;
  const { reading, current, note, read } = useReadAloud(status);
  const [heard, setHeard] = useState<Partial<Record<Speaker, boolean>>>({});
  const cardRefs = useRef<Partial<Record<TermKey, HTMLDivElement | null>>>({});

  useEffect(() => {
    if (current) cardRefs.current[current]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [current]);

  if (!terms) {
    return (
      <div className="space-y-4">
        <p className="text-lg">Make the agreement first.</p>
        <Button onClick={() => go("talk")}>← Back to the conversation</Button>
      </div>
    );
  }

  const readTo = async (who: Speaker) => {
    const ok = await read(who, terms, parties, parties[who].lang);
    if (ok) setHeard((h) => ({ ...h, [who]: true }));
  };

  const button = (who: Speaker) => {
    const p = parties[who];
    const active = reading === who;
    return (
      <div className="flex flex-col items-center gap-1">
        <Button
          size="xl"
          variant={active ? "danger" : who === "employer" ? "primary" : "secondary"}
          className="w-full"
          disabled={Boolean(reading) && !active}
          onClick={() => readTo(who)}
          aria-label={active ? `Stop reading to ${p.name}` : `Read the agreement to ${p.name} in ${langInfo(p.lang).english}`}
        >
          <span aria-hidden="true">{active ? "■" : "🔊"}</span>
          <span lang={htmlLang(p.lang)}>{active ? t("stop", p.lang) : t("readToMe", p.lang)}</span>
        </Button>
        <span className="text-sm text-muted">
          {who === "employer" ? "Read to employer" : "Read to worker"} — {p.name} · {langInfo(p.lang).native}
          {heard[who] && <span className="ml-1 font-semibold text-emerald-700">✓ heard</span>}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold">Read it back</h1>
        <p className="text-lg text-muted">Each person listens to the whole agreement in their own language before saying yes.</p>
      </div>
      <SampleResultNote show={draft.sample} />
      <div className="no-print sticky top-16 z-[5] grid gap-4 rounded-3xl bg-paper/95 py-2 backdrop-blur sm:grid-cols-2">
        {button("employer")}
        {button("worker")}
      </div>
      {note && <Note tone="warn">{note}</Note>}

      <div className="space-y-4">
        {visibleTerms(terms).map((k) => (
          <div key={k} ref={(el) => void (cardRefs.current[k] = el)}>
            <TermCard termKey={k} term={terms[k]} parties={parties} highlight={current === k} />
          </div>
        ))}
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={() => go(draft.gaps?.queue.length ? "gaps" : "agreement")} aria-label="Go back">
          ← Back
        </Button>
        <Button size="xl" onClick={() => go("consent")} disabled={Boolean(reading)} aria-label="Next: each person says yes">
          Next: say yes →
        </Button>
      </div>
    </div>
  );
}
