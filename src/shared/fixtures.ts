// The scripted sample scene (Priya, employer, English · Rekha, worker, Hindi) and the Sample-mode "AI".
// Used when no AI key is set, and by the "Try the sample" button.
import type { LangCode } from "./languages";
import type { AiAgreement, LangText, MissingQuestion, Party, Speaker, Terms, Turn } from "./schema";
import { TERM_KEYS, type TermKey } from "./terms";

type SampleTurn = { speaker: Speaker; lang: LangCode; text: string; translation: LangText };

const EN = "en-IN";
const HI = "hi-IN";

const opening: SampleTurn[] = [
  {
    speaker: "employer",
    lang: EN,
    text: "Rekha will come Monday to Saturday, 7 to 10 in the morning, for cooking and cleaning. I'll pay nine thousand a month.",
    translation: {
      [HI]: "रेखा सोमवार से शनिवार, सुबह 7 से 10 बजे तक, खाना बनाने और सफ़ाई के लिए आएँगी। मैं हर महीने नौ हज़ार रुपये दूँगी।",
    },
  },
  {
    speaker: "worker",
    lang: HI,
    text: "मुझे हर महीने 5 तारीख़ तक पैसा चाहिए। और दिवाली पे एक हफ़्ता छुट्टी चाहिए।",
    translation: { [EN]: "I need my pay by the 5th of every month. And I need one week off at Diwali." },
  },
];

const T = (en: string, hi: string): LangText => ({ [EN]: en, [HI]: hi });
const agreed = (en: string, hi: string) => ({ status: "agreed" as const, text: T(en, hi) });
const missing = () => ({ status: "missing" as const, text: T("", "") });

const extraction: AiAgreement = {
  terms: {
    work_tasks: agreed("Cooking and cleaning.", "खाना बनाना और सफ़ाई।"),
    days_and_hours: agreed("Monday to Saturday, 7 to 10 in the morning.", "सोमवार से शनिवार, सुबह 7 से 10 बजे तक।"),
    monthly_pay: agreed("₹9,000 per month.", "हर महीने ₹9,000।"),
    pay_date: agreed("Pay is given by the 5th of every month.", "हर महीने की 5 तारीख़ तक पैसे मिलेंगे।"),
    weekly_off: missing(),
    paid_leave: agreed("One week of leave at Diwali.", "दिवाली पर एक हफ़्ते की छुट्टी।"),
    extra_work_rule: missing(),
    notice_period: missing(),
    other_terms: missing(),
  },
  missing_questions: [
    { term: "weekly_off", question: T("Which day of the week will be the day off?", "हफ़्ते में छुट्टी किस दिन होगी?") },
    {
      term: "extra_work_rule",
      question: T("If guests come or there is extra work, will there be extra pay?", "मेहमान आएँ या काम ज़्यादा हो, तो क्या अलग से पैसे मिलेंगे?"),
    },
    {
      term: "notice_period",
      question: T(
        "If either of you wants to stop, how many days before will you tell the other?",
        "अगर आप में से कोई काम बंद करना चाहे, तो दूसरे को कितने दिन पहले बताएँगे?",
      ),
    },
  ],
};

const gapAnswers: Partial<Record<TermKey, SampleTurn & { result: { status: "agreed"; text: LangText } }>> = {
  weekly_off: {
    speaker: "worker",
    lang: HI,
    text: "संडे छुट्टी रहेगी।",
    translation: { [EN]: "Sunday will be the day off." },
    result: agreed("Sunday is the weekly day off.", "हर रविवार छुट्टी रहेगी।"),
  },
  extra_work_rule: {
    speaker: "employer",
    lang: EN,
    text: "If guests come, 200 rupees extra that day.",
    translation: { [HI]: "अगर मेहमान आएँ, तो उस दिन 200 रुपये ज़्यादा।" },
    result: agreed("If guests come, ₹200 extra for that day.", "मेहमान आएँ तो उस दिन ₹200 ज़्यादा मिलेंगे।"),
  },
  notice_period: {
    speaker: "worker",
    lang: HI,
    text: "छोड़ना हो तो एक दूसरे को 15 दिन पहले बताएँगे।",
    translation: { [EN]: "If either of us wants to stop, we will tell each other 15 days before." },
    result: agreed(
      "To stop the work, either person tells the other 15 days before.",
      "काम छोड़ना या बंद करना हो, तो एक-दूसरे को 15 दिन पहले बताना होगा।",
    ),
  },
};

export const SAMPLE = {
  parties: {
    employer: { name: "Priya", lang: EN } as Party,
    worker: { name: "Rekha", lang: HI } as Party,
  },
  opening,
  extraction,
  gapAnswers,
};

// ---------------- Sample-mode "AI" ----------------

const normalise = (s: string) => s.toLowerCase().replace(/[\s.,!?।'’"-]+/gu, " ").trim();

/** Fill languages the fixture doesn't have (sample only knows English + Hindi) with the English text. */
function forLangs(text: LangText, langs: LangCode[]): LangText {
  const out: LangText = {};
  for (const l of langs) out[l] = text[l] ?? text[EN] ?? "";
  return out;
}

/** Translation for a sample line, if it is one of the scripted lines. */
export function sampleTranslate(text: string, targets: LangCode[]): LangText | null {
  const all = [...opening, ...Object.values(gapAnswers)];
  const hit = all.find((t) => normalise(t.text) === normalise(text));
  if (!hit) return null;
  const full: LangText = { ...hit.translation, [hit.lang]: hit.text };
  const out: LangText = {};
  for (const l of targets) if (full[l]) out[l] = full[l];
  return Object.keys(out).length ? out : null;
}

/** Scripted extraction result (the first AI step). */
export function sampleExtract(langs: LangCode[]): AiAgreement {
  const terms = {} as AiAgreement["terms"];
  for (const k of TERM_KEYS) terms[k] = { status: extraction.terms[k].status, text: forLangs(extraction.terms[k].text, langs) };
  const missing_questions: MissingQuestion[] = extraction.missing_questions.map((q) => ({ term: q.term, question: forLangs(q.question, langs) }));
  return { terms, missing_questions };
}

/** Scripted gap answer: the asked term becomes agreed with the sample wording. */
export function sampleGapAnswer(current: Terms, term: TermKey, langs: LangCode[]): AiAgreement {
  const terms = {} as AiAgreement["terms"];
  for (const k of TERM_KEYS) terms[k] = { status: current[k].status, text: forLangs(current[k].text, langs) };
  const ans = gapAnswers[term];
  if (ans) terms[term] = { status: "agreed", text: forLangs(ans.result.text, langs) };
  return { terms, missing_questions: [] };
}

/** Opening sample turns as transcript entries. */
export function sampleOpeningTurns(): Turn[] {
  const base = Date.now();
  return opening.map((t, i) => ({
    speaker: t.speaker,
    lang: t.lang,
    text: t.text,
    translation: t.translation,
    at: new Date(base + i * 1000).toISOString(),
  }));
}

/** The scripted spoken answer for a gap term (used when no speech-to-text is available). */
export function sampleGapTurn(term: TermKey): Turn | null {
  const a = gapAnswers[term];
  if (!a) return null;
  return { speaker: a.speaker, lang: a.lang, text: a.text, translation: a.translation, at: new Date().toISOString(), term };
}
