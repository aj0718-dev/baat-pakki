// Detects a spoken "yes" in any of the 7 languages (native script + common romanisations).
import type { LangCode } from "./languages";

export const AFFIRMATIONS: Record<LangCode, string[]> = {
  "en-IN": ["yes", "yeah", "yep", "yup", "agree", "agreed", "i agree", "okay", "ok", "sure", "accept", "accepted", "fine", "deal", "done"],
  "hi-IN": [
    "हाँ", "हां", "हा", "हाँजी", "हांजी", "जी", "जी हाँ", "जी हां", "मंज़ूर", "मंजूर", "ठीक है", "ठीक", "सहमत", "ओके", "यस",
    "haan", "haa", "han", "haanji", "ji", "manzoor", "manjoor", "theek hai", "thik hai", "theek", "sahmat",
  ],
  "bn-IN": ["হ্যাঁ", "হ্যা", "হাঁ", "হুঁ", "রাজি", "রাজী", "ঠিক আছে", "সম্মত", "আচ্ছা", "ওকে", "hyan", "hya", "raji", "thik ache", "accha"],
  "kn-IN": ["ಹೌದು", "ಸರಿ", "ಒಪ್ಪಿಗೆ", "ಒಪ್ಪುತ್ತೇನೆ", "ಒಪ್ಪಿದ್ದೇನೆ", "ಒಪ್ಪಿಕೊಳ್ಳುತ್ತೇನೆ", "ಆಯ್ತು", "ಓಕೆ", "houdu", "haudu", "sari", "aytu"],
  "ta-IN": ["ஆமாம்", "ஆம்", "சரி", "சம்மதம்", "சம்மதிக்கிறேன்", "ஒப்புக்கொள்கிறேன்", "ஒப்புக்கொண்டேன்", "ஓகே", "aamaam", "aama", "sari", "sammatham"],
  "te-IN": ["అవును", "సరే", "ఒప్పుకుంటున్నాను", "ఒప్పుకున్నాను", "అంగీకరిస్తున్నాను", "అంగీకారం", "ఓకే", "avunu", "sare"],
  "mr-IN": ["हो", "होय", "हां", "हाँ", "मान्य", "मान्य आहे", "ठीक आहे", "चालेल", "सहमत", "ओके", "ho", "hoy", "manya", "chalel"],
};

export const NEGATIONS: Record<LangCode, string[]> = {
  "en-IN": ["no", "not", "don't", "dont", "disagree", "never", "nope", "refuse"],
  "hi-IN": ["नहीं", "नही", "ना", "मत", "nahi", "nahin", "nai", "naa"],
  "bn-IN": ["না", "নয়", "নয়", "নেই"],
  "kn-IN": ["ಇಲ್ಲ", "ಬೇಡ", "illa", "beda"],
  "ta-IN": ["இல்லை", "வேண்டாம்", "illai", "vendam"],
  "te-IN": ["కాదు", "లేదు", "వద్దు", "kaadu", "ledu", "vaddu"],
  "mr-IN": ["नाही", "नको", "nako"],
};

/** Lowercase, unify Devanagari nukta/chandrabindu variants, turn punctuation into spaces. */
export function normaliseSpeech(s: string): string {
  return ` ${s
    .normalize("NFC")
    .toLowerCase()
    .replace(/़/g, "") // nukta: ज़ -> ज
    .replace(/ँ/g, "ं") // chandrabindu -> anusvara: हाँ -> हां
    .replace(/[’']/g, "'")
    .replace(/[\p{P}\p{S}]+/gu, (m) => (m === "'" ? "'" : " "))
    .replace(/\s+/g, " ")
    .trim()} `;
}

const ALL_YES = [...new Set(Object.values(AFFIRMATIONS).flat())].map(normaliseSpeech);
const ALL_NO = [...new Set(Object.values(NEGATIONS).flat())].map(normaliseSpeech);

const containsPhrase = (text: string, phrase: string) => text.includes(phrase);

/** True when the transcript contains an affirmation and no negation (in any of the 7 languages). */
export function isAffirmation(transcript: string): boolean {
  const text = normaliseSpeech(transcript);
  if (text.trim() === "") return false;
  if (ALL_NO.some((n) => containsPhrase(text, n))) return false;
  return ALL_YES.some((y) => containsPhrase(text, y));
}
