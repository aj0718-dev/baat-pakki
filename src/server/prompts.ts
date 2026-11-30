// Prompts for the three AI tasks: extraction, gap update, translation.
import { langInfo, type LangCode } from "../shared/languages.js";
import type { LangText, Parties, Terms, Turn } from "../shared/schema.js";
import { TERM_KEYS, TERM_MEANINGS, type TermKey } from "../shared/terms.js";

const langName = (l: LangCode) => `${langInfo(l).english} (${l})`;

const SCRIPT_RULE =
  "Write each language in its own script: Hindi and Marathi in Devanagari, Bengali in Bengali script, Kannada in Kannada script, Tamil in Tamil script, Telugu in Telugu script, English in English. Digits may stay as 0-9.";

const SPOKEN_RULE =
  "Use everyday spoken words that a cook or cleaner uses at home, not formal or textbook words. For example, in Hindi write 'हफ़्ते की छुट्टी' (not 'साप्ताहिक अवकाश') and 'ज़्यादा काम' (not 'अतिरिक्त कार्य'). The text will be read aloud.";

export const AGREEMENT_SYSTEM = `You are Baat Pakki. You write down a spoken work agreement between an employer and a domestic worker (cook, cleaner, nanny) in India. The two people may speak different languages, and the worker may not be able to read, so the agreement will be read aloud to them.

Rules:
- Only record terms that were actually said. Never invent numbers, days, times, amounts or conditions.
- A term is "agreed" when one person clearly said it and the other did not object.
- If something is vague, contradictory or half-said, mark it "unclear" and ask about it.
- If a term was not talked about at all, mark it "missing" and make its text "" in every language.
- Use very simple, short sentences (about grade-5 reading level). No legal words.
- ${SPOKEN_RULE}
- Translate faithfully. Do not add or drop meaning. The words came from speech-to-text and may have small errors; use the most likely meaning.
- Write money like "₹9,000 per month" (₹ sign, Indian digit grouping).
- ${SCRIPT_RULE}
- Reply with one JSON object only. No markdown, no code fences, no extra words.`;

function partiesBlock(p: Parties, langs: LangCode[]) {
  return [
    `Employer: ${p.employer.name || "Employer"}, speaks ${langName(p.employer.lang)}.`,
    `Worker: ${p.worker.name || "Worker"}, speaks ${langName(p.worker.lang)}.`,
    `Write every text in these languages: ${langs.map((l) => `"${l}"`).join(", ")}.`,
  ].join("\n");
}

const termsList = () => TERM_KEYS.map((k) => `- ${k}: ${TERM_MEANINGS[k]}`).join("\n");

function shape(langs: LangCode[]) {
  const text = `{ ${langs.map((l) => `"${l}": "..."`).join(", ")} }`;
  return `{
  "terms": {
${TERM_KEYS.map((k) => `    "${k}": { "status": "agreed" | "missing" | "unclear", "text": ${text} }`).join(",\n")}
  },
  "missing_questions": [
    { "term": "<one of the term keys>", "question": ${text} }
  ]
}`;
}

export function extractPrompt(parties: Parties, transcript: Turn[], langs: LangCode[]) {
  const convo = transcript
    .map((t, i) => {
      const who = t.speaker === "employer" ? `Employer ${parties.employer.name}` : `Worker ${parties.worker.name}`;
      return `${i + 1}. [${who}, ${t.lang}] ${JSON.stringify(t.text)}`;
    })
    .join("\n");
  return `${partiesBlock(parties, langs)}

Conversation, in order:
${convo}

Terms (use exactly these 9 keys):
${termsList()}

For every term that is "missing" or "unclear", add one short, polite question to "missing_questions", asked to both people together (skip "other_terms" if nothing else came up).

Return JSON in exactly this shape:
${shape(langs)}`;
}

export function gapPrompt(
  parties: Parties,
  terms: Terms,
  term: TermKey,
  question: LangText,
  answer: { speaker: "employer" | "worker"; lang: LangCode; text: string },
  langs: LangCode[],
) {
  const current = Object.fromEntries(TERM_KEYS.map((k) => [k, { status: terms[k].status, text: terms[k].text }]));
  const who = answer.speaker === "employer" ? `Employer ${parties.employer.name}` : `Worker ${parties.worker.name}`;
  const q = question["en-IN"] ?? Object.values(question)[0] ?? "";
  return `${partiesBlock(parties, langs)}

Current agreement:
${JSON.stringify({ terms: current }, null, 1)}

The app asked both people about "${term}" (${TERM_MEANINGS[term]}): ${JSON.stringify(q)}
${who} answered in ${langName(answer.lang)}: ${JSON.stringify(answer.text)}

Update the agreement with this answer:
- Usually only "${term}" changes. If the answer also clearly settles another term, update that one too.
- Keep every other term exactly as it is (same status, same text).
- If the answer settles "${term}", set its status to "agreed" and write it simply in every language.
- If the answer is still vague, keep it "unclear" and add a new, more specific question for it to "missing_questions".
- If they say it is not decided or will decide later, keep it "missing" with empty text.
- "missing_questions" lists only terms that are still missing or unclear and were asked about.

Return the complete JSON in exactly this shape:
${shape(langs)}`;
}

export const TRANSLATE_SYSTEM = `You translate what people say in a conversation between an employer and a domestic worker in India.
- Translate faithfully and simply. Keep numbers, names, days and amounts exactly. Do not add or drop meaning.
- ${SPOKEN_RULE}
- The text came from speech-to-text and may have small errors; translate the most likely meaning.
- ${SCRIPT_RULE}
- Reply with one JSON object only. No markdown, no code fences, no extra words.`;

export function translatePrompt(text: string, from: LangCode, to: LangCode[]) {
  return `Translate from ${langName(from)} into ${to.map(langName).join(" and ")}.

Text: ${JSON.stringify(text)}

Return JSON in exactly this shape:
{ "translation": { ${to.map((l) => `"${l}": "..."`).join(", ")} } }`;
}
