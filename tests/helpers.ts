import { sampleExtract } from "../src/shared/fixtures";
import { toTerms, type Agreement } from "../src/shared/schema";

const langs = ["en-IN", "hi-IN"] as const;

export function sampleAgreement(): Agreement {
  const terms = toTerms(sampleExtract([...langs]), null, "conversation");
  return {
    id: "draft",
    createdAt: "2026-11-30T10:00:00.000Z",
    parties: { employer: { name: "Priya", lang: "en-IN" }, worker: { name: "Rekha", lang: "hi-IN" } },
    terms,
    missing_questions: [],
    transcript: [{ speaker: "employer", lang: "en-IN", text: "Hello", at: "2026-11-30T09:59:00.000Z" }],
    consents: {
      employer: { audioB64: "AAAA", mime: "audio/webm", transcript: "Yes, I agree", at: "2026-11-30T10:00:00.000Z", status: "agreed" },
      worker: { audioB64: "BBBB", mime: "audio/webm", transcript: "हाँ, मंज़ूर है", at: "2026-11-30T10:00:05.000Z", status: "agreed" },
    },
    hash: "",
  };
}
