// Agreement schema (zod) shared by frontend and backend.
import { z } from "zod";
import { LANG_CODES, type LangCode } from "./languages";
import { TERM_KEYS, type TermKey } from "./terms";

export const LangCodeSchema = z.enum(LANG_CODES);
export const TermKeySchema = z.enum(TERM_KEYS);
export const TermStatusSchema = z.enum(["agreed", "missing", "unclear"]);
export const SpeakerSchema = z.enum(["employer", "worker"]);

/** { [langCode]: string } for the parties' languages. */
export const LangTextSchema = z.partialRecord(LangCodeSchema, z.string().max(2000));

export const TermSchema = z.object({
  status: TermStatusSchema,
  text: LangTextSchema,
  source: z.enum(["conversation", "gap_answer"]),
});

export const TermsSchema = z.object({
  work_tasks: TermSchema,
  days_and_hours: TermSchema,
  monthly_pay: TermSchema,
  pay_date: TermSchema,
  weekly_off: TermSchema,
  paid_leave: TermSchema,
  extra_work_rule: TermSchema,
  notice_period: TermSchema,
  other_terms: TermSchema,
});

export const PartySchema = z.object({
  name: z.string().trim().max(80),
  lang: LangCodeSchema,
  phone: z.string().max(20).optional(),
});

export const MissingQuestionSchema = z.object({
  term: TermKeySchema,
  question: LangTextSchema,
});

export const TurnSchema = z.object({
  speaker: SpeakerSchema,
  lang: LangCodeSchema,
  text: z.string().max(4000),
  translation: LangTextSchema.optional(),
  at: z.string(),
  /** Set when this turn answered a gap-finder question. */
  term: TermKeySchema.optional(),
});

export const ConsentSchema = z.object({
  audioB64: z.string().max(4_000_000),
  mime: z.string().max(60).optional(),
  transcript: z.string().max(1000),
  at: z.string(),
  /** "agreed" = an affirmation was heard; "voice_recorded" = audio saved but no transcript available. */
  status: z.enum(["agreed", "voice_recorded"]).optional(),
});

export const AgreementSchema = z.object({
  id: z.string().min(1).max(64),
  createdAt: z.string(),
  parties: z.object({ employer: PartySchema, worker: PartySchema }),
  terms: TermsSchema,
  missing_questions: z.array(MissingQuestionSchema),
  transcript: z.array(TurnSchema).max(200),
  consents: z.object({ employer: ConsentSchema.optional(), worker: ConsentSchema.optional() }),
  hash: z.string(),
  /** True when the AI step used the scripted sample (no AI key). */
  sample: z.boolean().optional(),
});

export type TermStatus = z.infer<typeof TermStatusSchema>;
export type Speaker = z.infer<typeof SpeakerSchema>;
export type LangText = z.infer<typeof LangTextSchema>;
export type Term = z.infer<typeof TermSchema>;
export type Terms = z.infer<typeof TermsSchema>;
export type Party = z.infer<typeof PartySchema>;
export type MissingQuestion = z.infer<typeof MissingQuestionSchema>;
export type Turn = z.infer<typeof TurnSchema>;
export type Consent = z.infer<typeof ConsentSchema>;
export type Agreement = z.infer<typeof AgreementSchema>;
export type Parties = Agreement["parties"];

// ---------- AI output schemas (built per request for the languages in play) ----------

/** What the AI must return for extraction and gap updates. */
export type AiAgreement = {
  terms: Record<TermKey, { status: TermStatus; text: LangText }>;
  missing_questions: MissingQuestion[];
};

export function aiAgreementSchema(langs: LangCode[]) {
  const text = z.object(Object.fromEntries(langs.map((l) => [l, z.string()])));
  const term = z.object({ status: TermStatusSchema, text });
  const terms = z.object(Object.fromEntries(TERM_KEYS.map((k) => [k, term])));
  return z
    .object({
      terms,
      missing_questions: z.array(z.object({ term: TermKeySchema, question: text })).default([]),
    })
    .superRefine((val, ctx) => {
      for (const k of TERM_KEYS) {
        const t = (val.terms as Record<string, { status: TermStatus; text: Record<string, string> }>)[k];
        if (t.status === "missing") continue;
        for (const l of langs) {
          if (!t.text[l]?.trim()) {
            ctx.addIssue({ code: "custom", path: ["terms", k, "text", l], message: `"${k}" is ${t.status} but its ${l} text is empty` });
          }
        }
      }
      for (const [i, q] of val.missing_questions.entries()) {
        for (const l of langs) {
          if (!(q.question as Record<string, string>)[l]?.trim()) {
            ctx.addIssue({ code: "custom", path: ["missing_questions", i, "question", l], message: "question text is empty" });
          }
        }
      }
    });
}

export function aiTranslationSchema(targets: LangCode[]) {
  return z.object({
    translation: z.object(Object.fromEntries(targets.map((l) => [l, z.string().min(1)]))),
  });
}

/** Build a full Terms object, marking which terms changed as coming from a gap answer. */
export function toTerms(ai: AiAgreement, previous: Terms | null, source: "conversation" | "gap_answer"): Terms {
  const out = {} as Terms;
  for (const k of TERM_KEYS) {
    const next = ai.terms[k];
    const prev = previous?.[k];
    const changed = !prev || prev.status !== next.status || JSON.stringify(prev.text) !== JSON.stringify(next.text);
    out[k] = {
      status: next.status,
      text: next.status === "missing" ? Object.fromEntries(Object.keys(next.text).map((l) => [l, ""])) : next.text,
      source: changed ? source : prev.source,
    };
  }
  return out;
}

/** Empty terms (everything missing) for the given languages. */
export function emptyTerms(langs: LangCode[]): Terms {
  const text = () => Object.fromEntries(langs.map((l) => [l, ""])) as LangText;
  return Object.fromEntries(TERM_KEYS.map((k) => [k, { status: "missing", text: text(), source: "conversation" }])) as Terms;
}
