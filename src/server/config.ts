// Reads configuration from environment variables at call time (so tests can change them).
// Secrets never leave this module except to call the provider APIs.

export type AiProvider = "anthropic" | "sarvam" | "sample";
export type VoiceProvider = "sarvam" | "browser";

const env = (name: string): string => (process.env[name] ?? "").trim();

export const config = {
  port: () => Number(env("PORT")) || 3000,
  anthropicKey: () => env("ANTHROPIC_API_KEY"),
  anthropicModel: () => env("ANTHROPIC_MODEL") || "claude-sonnet-5-5",
  sarvamKey: () => env("SARVAM_API_KEY"),
  sarvamChatModel: () => env("SARVAM_CHAT_MODEL") || "sarvam-105b",
  sarvamSttModel: () => env("SARVAM_STT_MODEL") || "saaras:v3",
  sarvamTtsModel: () => env("SARVAM_TTS_MODEL") || "bulbul:v3",
  sarvamTtsSpeaker: () => env("SARVAM_TTS_SPEAKER") || "shubh",
  publicBaseUrl: () => env("PUBLIC_BASE_URL").replace(/\/+$/, ""),
  dataDir: () => env("DATA_DIR"),
};

/** Which AI provider is active. LLM_PROVIDER = auto | anthropic | sarvam. Falls back to sample when the key is missing. */
export function aiProvider(): AiProvider {
  const wanted = env("LLM_PROVIDER").toLowerCase() || "auto";
  const hasAnthropic = Boolean(config.anthropicKey());
  const hasSarvam = Boolean(config.sarvamKey());
  if (wanted === "anthropic") return hasAnthropic ? "anthropic" : "sample";
  if (wanted === "sarvam") return hasSarvam ? "sarvam" : "sample";
  if (hasAnthropic) return "anthropic";
  if (hasSarvam) return "sarvam";
  return "sample";
}

/** Voice in/out provider. VOICE_PROVIDER = auto | sarvam | browser. */
export function voiceProvider(): VoiceProvider {
  const wanted = env("VOICE_PROVIDER").toLowerCase() || "auto";
  if (wanted === "browser") return "browser";
  return config.sarvamKey() ? "sarvam" : "browser";
}

/** Public, non-secret status for the UI chips. */
export function publicStatus() {
  const ai = aiProvider();
  const voice = voiceProvider();
  return {
    stt: voice,
    tts: voice,
    ai,
    aiModel: ai === "anthropic" ? config.anthropicModel() : ai === "sarvam" ? config.sarvamChatModel() : null,
    publicBaseUrl: config.publicBaseUrl() || null,
  };
}
