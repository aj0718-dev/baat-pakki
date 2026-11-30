// Reads configuration from environment variables at call time (so tests can change them).
// Secrets never leave this module except to call the provider APIs.

export type AiProvider = "anthropic" | "gemini" | "sarvam" | "sample";
export type SttProvider = "sarvam" | "gemini" | "browser";
export type TtsProvider = "sarvam" | "browser";

/**
 * Placeholder values copied from .env.example (e.g. "your-anthropic-api-key") count as unset,
 * so copying the example file and filling in only one key still works.
 */
const PLACEHOLDER = /^(your[-_]|<.*>$|changeme$)/i;

const env = (name: string): string => {
  const v = (process.env[name] ?? "").trim();
  return PLACEHOLDER.test(v) ? "" : v;
};

export const config = {
  port: () => Number(env("PORT")) || 3000,
  anthropicKey: () => env("ANTHROPIC_API_KEY"),
  anthropicModel: () => env("ANTHROPIC_MODEL") || "claude-sonnet-5-5",
  geminiKey: () => env("GEMINI_API_KEY"),
  geminiModel: () => env("GEMINI_MODEL") || "gemini-3.5-flash-lite",
  geminiSttModel: () => env("GEMINI_STT_MODEL") || "gemini-3.5-transcribe",
  sarvamKey: () => env("SARVAM_API_KEY"),
  sarvamChatModel: () => env("SARVAM_CHAT_MODEL") || "sarvam-105b",
  sarvamSttModel: () => env("SARVAM_STT_MODEL") || "saaras:v3",
  sarvamTtsModel: () => env("SARVAM_TTS_MODEL") || "bulbul:v3",
  sarvamTtsSpeaker: () => env("SARVAM_TTS_SPEAKER") || "shubh",
  publicBaseUrl: () => env("PUBLIC_BASE_URL").replace(/\/+$/, ""),
  dataDir: () => env("DATA_DIR"),
};

/**
 * Which AI provider is active. LLM_PROVIDER = auto | anthropic | gemini | sarvam.
 * auto order: Anthropic → Gemini → Sarvam → Sample (Gemini before Sarvam so Sarvam credit is kept for voice).
 * A forced provider whose key is missing falls back to Sample mode.
 */
export function aiProvider(): AiProvider {
  const wanted = env("LLM_PROVIDER").toLowerCase() || "auto";
  const has = {
    anthropic: Boolean(config.anthropicKey()),
    gemini: Boolean(config.geminiKey()),
    sarvam: Boolean(config.sarvamKey()),
  };
  if (wanted === "anthropic" || wanted === "gemini" || wanted === "sarvam") return has[wanted] ? wanted : "sample";
  if (has.anthropic) return "anthropic";
  if (has.gemini) return "gemini";
  if (has.sarvam) return "sarvam";
  return "sample";
}

/** Model name shown in the status chip (never a secret). */
function aiModelName(ai: AiProvider): string | null {
  if (ai === "anthropic") return config.anthropicModel();
  if (ai === "gemini") return config.geminiModel();
  if (ai === "sarvam") return config.sarvamChatModel();
  return null;
}

/**
 * Voice in (speech-to-text). VOICE_PROVIDER = auto | sarvam | gemini | browser.
 * auto: Sarvam if its key is set, else Gemini if its key is set, else the browser's Web Speech API.
 */
export function sttProvider(): SttProvider {
  const wanted = env("VOICE_PROVIDER").toLowerCase() || "auto";
  const sarvam = Boolean(config.sarvamKey());
  const gemini = Boolean(config.geminiKey());
  if (wanted === "browser") return "browser";
  if (wanted === "sarvam") return sarvam ? "sarvam" : "browser";
  if (wanted === "gemini") return gemini ? "gemini" : "browser";
  if (sarvam) return "sarvam";
  if (gemini) return "gemini";
  return "browser";
}

/** Voice out (text-to-speech): Sarvam if its key is set (and not forced to browser), else the browser's voices. */
export function ttsProvider(): TtsProvider {
  const wanted = env("VOICE_PROVIDER").toLowerCase() || "auto";
  if (wanted === "browser") return "browser";
  return config.sarvamKey() ? "sarvam" : "browser";
}

/** Public, non-secret status for the UI chips. */
export function publicStatus() {
  const ai = aiProvider();
  return {
    stt: sttProvider(),
    tts: ttsProvider(),
    ai,
    aiModel: aiModelName(ai),
    publicBaseUrl: config.publicBaseUrl() || null,
  };
}
