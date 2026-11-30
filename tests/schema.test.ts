import { describe, expect, it } from "vitest";
import { sampleExtract } from "../src/shared/fixtures";
import { AgreementSchema, aiAgreementSchema, emptyTerms, toTerms } from "../src/shared/schema";
import { sampleAgreement } from "./helpers";

const langs = ["en-IN", "hi-IN"] as const;

describe("AgreementSchema", () => {
  it("accepts a complete agreement", () => {
    expect(AgreementSchema.safeParse(sampleAgreement()).success).toBe(true);
  });

  it("rejects an unknown language", () => {
    const a = sampleAgreement() as unknown as { parties: { worker: { lang: string } } };
    a.parties.worker.lang = "fr-FR";
    expect(AgreementSchema.safeParse(a).success).toBe(false);
  });

  it("rejects a bad term status", () => {
    const a = sampleAgreement() as unknown as { terms: { monthly_pay: { status: string } } };
    a.terms.monthly_pay.status = "maybe";
    expect(AgreementSchema.safeParse(a).success).toBe(false);
  });

  it("rejects a missing term", () => {
    const a = sampleAgreement() as unknown as { terms: Record<string, unknown> };
    delete a.terms.notice_period;
    expect(AgreementSchema.safeParse(a).success).toBe(false);
  });
});

describe("aiAgreementSchema (AI output validation)", () => {
  const schema = aiAgreementSchema([...langs]);

  it("accepts the sample extraction", () => {
    expect(schema.safeParse(sampleExtract([...langs])).success).toBe(true);
  });

  it("rejects an agreed term with empty text in one language", () => {
    const ai = sampleExtract([...langs]);
    ai.terms.monthly_pay.text["hi-IN"] = "";
    const r = schema.safeParse(ai);
    expect(r.success).toBe(false);
  });

  it("rejects output that is missing a language key", () => {
    const ai = sampleExtract([...langs]) as unknown as { terms: { work_tasks: { text: Record<string, string> } } };
    delete ai.terms.work_tasks.text["hi-IN"];
    expect(schema.safeParse(ai).success).toBe(false);
  });

  it("allows missing terms to have empty text and defaults missing_questions", () => {
    const ai = sampleExtract([...langs]) as unknown as { missing_questions?: unknown };
    delete ai.missing_questions;
    const r = schema.safeParse(ai);
    expect(r.success).toBe(true);
  });
});

describe("toTerms", () => {
  it("marks only changed terms as coming from a gap answer", () => {
    const before = toTerms(sampleExtract([...langs]), null, "conversation");
    const ai = sampleExtract([...langs]);
    ai.terms.weekly_off = { status: "agreed", text: { "en-IN": "Sunday off.", "hi-IN": "रविवार छुट्टी।" } };
    const after = toTerms(ai, before, "gap_answer");
    expect(after.weekly_off.source).toBe("gap_answer");
    expect(after.weekly_off.status).toBe("agreed");
    expect(after.monthly_pay.source).toBe("conversation");
  });

  it("emptyTerms marks everything missing", () => {
    const t = emptyTerms([...langs]);
    expect(Object.values(t).every((x) => x.status === "missing")).toBe(true);
  });
});
