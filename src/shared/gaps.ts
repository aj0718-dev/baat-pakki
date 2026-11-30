// Gap-finder: which terms still need a decision, and what to ask.
import { TERM_QUESTIONS } from "./i18n";
import type { LangCode } from "./languages";
import type { LangText, MissingQuestion, Terms } from "./schema";
import { TERM_KEYS, type TermKey } from "./terms";

export type GapItem = { term: TermKey; question: LangText; reason: "missing" | "unclear" };

/**
 * Build the list of questions to ask, in a fixed, natural order.
 * - Every term that is missing or unclear gets a question (the AI's wording if it gave one, else our template).
 * - Mandatory terms (weekly off, leave, pay date, notice, extra work, days & hours) are always checked,
 *   even if the AI forgot to flag them.
 * - "Other terms" is optional: only asked about if the AI marked it unclear.
 */
export function buildGapQueue(terms: Terms, aiQuestions: MissingQuestion[], langs: LangCode[]): GapItem[] {
  const queue: GapItem[] = [];
  for (const key of TERM_KEYS) {
    const term = terms[key];
    if (term.status === "agreed") continue;
    // "Other" is optional; every other open term (all MANDATORY_TERMS included) is always asked about.
    if (key === "other_terms" && term.status === "missing") continue;
    const ai = aiQuestions.find((q) => q.term === key);
    const question: LangText = {};
    for (const l of langs) question[l] = ai?.question[l]?.trim() || TERM_QUESTIONS[key][l];
    queue.push({ term: key, question, reason: term.status === "unclear" ? "unclear" : "missing" });
  }
  return queue;
}

/** Terms that are still open (missing/unclear) after the gap-finder — shown as "Not decided" in the final document. */
export function openTerms(terms: Terms): TermKey[] {
  return TERM_KEYS.filter((k) => terms[k].status !== "agreed" && !(k === "other_terms" && terms[k].status === "missing"));
}
