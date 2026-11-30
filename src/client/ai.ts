// AI calls from the browser. In Sample mode (no AI key on the server) we use the scripted fixtures locally;
// otherwise the server calls Claude or Sarvam. Keys never reach the browser.
import { postJSON, type Status } from "./api";
import { sampleExtract, sampleGapAnswer, sampleTranslate } from "../shared/fixtures";
import type { GapItem } from "../shared/gaps";
import { partyLangs, type LangCode } from "../shared/languages";
import type { AiAgreement, LangText, Parties, Terms, Turn } from "../shared/schema";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isSample = (status: Status | null) => !status || status.ai === "sample";

export async function translateText(text: string, from: LangCode, targets: LangCode[], status: Status | null): Promise<LangText | null> {
  const to = [...new Set(targets)].filter((l) => l !== from);
  if (!to.length || !text.trim()) return null;
  if (isSample(status)) return sampleTranslate(text, to);
  const r = await postJSON<{ translation: LangText }>("/api/ai/translate", { text, from, to });
  return r.translation;
}

export async function extractAgreement(
  parties: Parties,
  transcript: Turn[],
  status: Status | null,
): Promise<{ ai: AiAgreement; sample: boolean }> {
  const langs = partyLangs(parties.employer.lang, parties.worker.lang);
  if (isSample(status)) {
    await pause(900);
    return { ai: sampleExtract(langs), sample: true };
  }
  const ai = await postJSON<AiAgreement>("/api/ai/extract", { parties, transcript });
  return { ai, sample: false };
}

export async function answerGap(
  parties: Parties,
  terms: Terms,
  gap: GapItem,
  answer: Turn,
  status: Status | null,
): Promise<{ ai: AiAgreement; sample: boolean }> {
  const langs = partyLangs(parties.employer.lang, parties.worker.lang);
  if (isSample(status)) {
    await pause(700);
    return { ai: sampleGapAnswer(terms, gap.term, langs), sample: true };
  }
  const ai = await postJSON<AiAgreement>("/api/ai/gap", {
    parties,
    terms,
    term: gap.term,
    question: gap.question,
    answer: { speaker: answer.speaker, lang: answer.lang, text: answer.text },
  });
  return { ai, sample: false };
}
