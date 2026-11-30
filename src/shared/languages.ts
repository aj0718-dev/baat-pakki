export const LANGS = [
  { code: "en-IN", english: "English", native: "English", font: "Noto Sans" },
  { code: "hi-IN", english: "Hindi", native: "हिन्दी", font: "Noto Sans Devanagari" },
  { code: "bn-IN", english: "Bengali", native: "বাংলা", font: "Noto Sans Bengali" },
  { code: "kn-IN", english: "Kannada", native: "ಕನ್ನಡ", font: "Noto Sans Kannada" },
  { code: "ta-IN", english: "Tamil", native: "தமிழ்", font: "Noto Sans Tamil" },
  { code: "te-IN", english: "Telugu", native: "తెలుగు", font: "Noto Sans Telugu" },
  { code: "mr-IN", english: "Marathi", native: "मराठी", font: "Noto Sans Devanagari" },
] as const;

export type LangCode = (typeof LANGS)[number]["code"];
export const LANG_CODES = LANGS.map((l) => l.code) as [LangCode, ...LangCode[]];

export const isLang = (x: unknown): x is LangCode => typeof x === "string" && (LANG_CODES as string[]).includes(x);

export const langInfo = (code: LangCode) => LANGS.find((l) => l.code === code)!;

/** Unique list of the languages in play (one entry when both people share a language). */
export const partyLangs = (a: LangCode, b: LangCode): LangCode[] => (a === b ? [a] : [a, b]);

/** HTML lang attribute value, e.g. "hi-IN" -> "hi". */
export const htmlLang = (code: LangCode) => code.slice(0, 2);
