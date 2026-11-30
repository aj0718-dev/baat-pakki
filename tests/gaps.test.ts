import { describe, expect, it } from "vitest";
import { sampleExtract } from "../src/shared/fixtures";
import { buildGapQueue, openTerms } from "../src/shared/gaps";
import { TERM_QUESTIONS } from "../src/shared/i18n";
import { emptyTerms, toTerms } from "../src/shared/schema";
import { MANDATORY_TERMS } from "../src/shared/terms";

const langs = ["en-IN", "hi-IN"] as const;

describe("gap-finder", () => {
  it("asks about every missing mandatory term even when the AI gave no questions", () => {
    const terms = emptyTerms([...langs]);
    const queue = buildGapQueue(terms, [], [...langs]);
    for (const k of MANDATORY_TERMS) {
      const item = queue.find((g) => g.term === k);
      expect(item, `question for ${k}`).toBeDefined();
      expect(item!.question["en-IN"]).toBe(TERM_QUESTIONS[k]["en-IN"]);
      expect(item!.question["hi-IN"]).toBe(TERM_QUESTIONS[k]["hi-IN"]);
    }
  });

  it("never asks about an empty 'other terms'", () => {
    const queue = buildGapQueue(emptyTerms([...langs]), [], [...langs]);
    expect(queue.some((g) => g.term === "other_terms")).toBe(false);
  });

  it("asks about 'other terms' when it is unclear", () => {
    const terms = emptyTerms([...langs]);
    terms.other_terms = { status: "unclear", text: { "en-IN": "Some advance?", "hi-IN": "कुछ एडवांस?" }, source: "conversation" };
    expect(buildGapQueue(terms, [], [...langs]).some((g) => g.term === "other_terms")).toBe(true);
  });

  it("checks a mandatory term the AI marked unclear but forgot to ask about", () => {
    const ai = sampleExtract([...langs]);
    ai.terms.paid_leave = { status: "unclear", text: { "en-IN": "Some leave at Diwali.", "hi-IN": "दिवाली पर कुछ छुट्टी।" } };
    const terms = toTerms(ai, null, "conversation");
    const queue = buildGapQueue(terms, ai.missing_questions, [...langs]);
    const leave = queue.find((g) => g.term === "paid_leave");
    expect(leave?.reason).toBe("unclear");
    expect(leave?.question["en-IN"]).toBe(TERM_QUESTIONS.paid_leave["en-IN"]);
  });

  it("uses the AI's wording when it has a question, and skips agreed terms", () => {
    const ai = sampleExtract([...langs]);
    const terms = toTerms(ai, null, "conversation");
    const queue = buildGapQueue(terms, ai.missing_questions, [...langs]);
    expect(queue.map((g) => g.term)).toEqual(["weekly_off", "extra_work_rule", "notice_period"]);
    expect(queue[0].question["en-IN"]).toBe(ai.missing_questions[0].question["en-IN"]);
    expect(queue.some((g) => g.term === "monthly_pay")).toBe(false);
  });

  it("falls back to the template for a language the AI left empty", () => {
    const terms = emptyTerms([...langs]);
    const queue = buildGapQueue(terms, [{ term: "weekly_off", question: { "en-IN": "Which day off?", "hi-IN": " " } }], [...langs]);
    const w = queue.find((g) => g.term === "weekly_off")!;
    expect(w.question["en-IN"]).toBe("Which day off?");
    expect(w.question["hi-IN"]).toBe(TERM_QUESTIONS.weekly_off["hi-IN"]);
  });

  it("works for a single shared language and for every supported language", () => {
    for (const l of ["en-IN", "hi-IN", "bn-IN", "kn-IN", "ta-IN", "te-IN", "mr-IN"] as const) {
      const queue = buildGapQueue(emptyTerms([l]), [], [l]);
      expect(queue.length).toBeGreaterThanOrEqual(MANDATORY_TERMS.length);
      expect(queue.every((g) => (g.question[l] ?? "").length > 0)).toBe(true);
    }
  });

  it("openTerms lists what stays 'Not decided'", () => {
    const terms = toTerms(sampleExtract([...langs]), null, "conversation");
    expect(openTerms(terms)).toEqual(["weekly_off", "extra_work_rule", "notice_period"]);
  });
});
