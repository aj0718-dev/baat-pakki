// The in-progress agreement ("draft") and which step we're on. Persisted to localStorage so a reload
// in the middle of a demo doesn't lose anything.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Consent, MissingQuestion, Party, Terms, Turn } from "../shared/schema";
import type { TermKey } from "../shared/terms";
import type { GapItem } from "../shared/gaps";

export const STEPS = ["home", "parties", "talk", "agreement", "gaps", "readback", "consent", "final"] as const;
export type Step = (typeof STEPS)[number];

export type Draft = {
  id: string;
  createdAt: string;
  parties: { employer: Party; worker: Party };
  transcript: Turn[];
  terms: Terms | null;
  missing_questions: MissingQuestion[];
  /** Gap-finder progress */
  gaps: { queue: GapItem[]; index: number; skipped: TermKey[] } | null;
  consents: { employer?: Consent; worker?: Consent };
  /** AI step used the scripted sample */
  sample: boolean;
  /** Set once saved on the server */
  final: { id: string; hash: string } | null;
};

export const newDraft = (): Draft => ({
  id: `draft-${Date.now().toString(36)}`,
  createdAt: new Date().toISOString(),
  parties: { employer: { name: "", lang: "en-IN" }, worker: { name: "", lang: "hi-IN" } },
  transcript: [],
  terms: null,
  missing_questions: [],
  gaps: null,
  consents: {},
  sample: false,
  final: null,
});

type Store = {
  step: Step;
  draft: Draft;
  go: (s: Step) => void;
  update: (fn: (d: Draft) => Draft) => void;
  /** Start over with a fresh (or given) draft. */
  reset: (d?: Draft, step?: Step) => void;
  /** A draft the user can go back to from Home. */
  resumeStep: Step | null;
  resume: () => void;
};

const KEY = "baatpakki.draft.v1";
const Ctx = createContext<Store | null>(null);

function load(): { step: Step; draft: Draft } | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { step: Step; draft: Draft };
    if (!v?.draft?.parties || !STEPS.includes(v.step)) return null;
    return v;
  } catch {
    return null;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [saved] = useState(load);
  const [step, setStep] = useState<Step>("home");
  const [draft, setDraft] = useState<Draft>(saved?.draft ?? newDraft());
  const [resumeStep, setResumeStep] = useState<Step | null>(
    saved && saved.step !== "home" && saved.step !== "final" ? saved.step : null,
  );

  useEffect(() => {
    if (step === "home") return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ step, draft }));
    } catch {
      /* storage full (consent audio) — not fatal */
    }
  }, [step, draft]);

  const scrollTop = () => window.scrollTo({ top: 0 });

  const store: Store = {
    step,
    draft,
    go: (s) => {
      if (s === "home") setResumeStep(step === "home" || step === "final" ? resumeStep : step);
      setStep(s);
      scrollTop();
    },
    update: (fn) => setDraft((d) => fn(d)),
    reset: (d = newDraft(), s = "parties") => {
      setDraft(d);
      setResumeStep(null);
      setStep(s);
      scrollTop();
    },
    resumeStep: step === "home" ? resumeStep : null,
    resume: () => {
      if (resumeStep) setStep(resumeStep);
      setResumeStep(null);
      scrollTop();
    },
  };
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
