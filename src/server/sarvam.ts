// Sarvam AI REST calls. Docs: https://docs.sarvam.ai/llms.txt
//  STT:  POST https://api.sarvam.ai/speech-to-text   (multipart: file, model, mode, language_code) — max 30 s audio
//  TTS:  POST https://api.sarvam.ai/text-to-speech   (JSON: text, language_code, model, speaker) — max 2,500 chars, returns { audios: [base64 wav] }
//  Chat: POST https://api.sarvam.ai/v1/chat/completions (OpenAI-style; header api-subscription-key)
import { config } from "./config.js";
import { HttpError, keyNotSet } from "./errors.js";

const BASE = "https://api.sarvam.ai";
const TIMEOUT_MS = 60_000;

function requireKey(feature: string) {
  const key = config.sarvamKey();
  if (!key) throw keyNotSet(feature, "SARVAM_API_KEY");
  return key;
}

async function sarvamError(res: Response, what: string): Promise<HttpError> {
  let detail = "";
  try {
    const body = (await res.json()) as { error?: { message?: string }; detail?: unknown; message?: string };
    detail = body.error?.message ?? body.message ?? (typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? ""));
  } catch {
    /* ignore */
  }
  console.warn(`[sarvam] ${what} failed: ${res.status} ${detail}`);
  if (res.status === 401 || res.status === 403)
    return new HttpError(502, "upstream_auth", "The Sarvam key was rejected. Check SARVAM_API_KEY on the server.");
  if (res.status === 429) return new HttpError(503, "upstream_error", "Sarvam is busy (rate limit). Please wait a moment and try again.");
  if (res.status === 400 && /duration|exceed/i.test(detail))
    return new HttpError(400, "bad_request", "That recording is too long. Please keep it under 25 seconds.");
  if (res.status === 400 && /audio|format|read the file/i.test(detail))
    return new HttpError(400, "bad_request", "Sarvam couldn't read that audio. Please try recording again.");
  return new HttpError(502, "upstream_error", `Sarvam ${what} is not responding right now. Please try again.`);
}

async function call(url: string, init: RequestInit, what: string): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new HttpError(502, "upstream_error", `Couldn't reach Sarvam ${what}. Check the server's internet connection.`);
  }
}

const EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/aac": "aac",
  "audio/flac": "flac",
};

export async function sarvamTranscribe(audio: Buffer, mime: string, lang: string): Promise<string> {
  const key = requireKey("Sarvam speech-to-text");
  const baseMime = (mime.split(";")[0] || "audio/webm").trim().toLowerCase();
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: baseMime }), `speech.${EXT[baseMime] ?? "webm"}`);
  form.append("model", config.sarvamSttModel());
  form.append("mode", "transcribe");
  form.append("language_code", lang);
  const res = await call(`${BASE}/speech-to-text`, { method: "POST", headers: { "api-subscription-key": key }, body: form }, "speech-to-text");
  if (!res.ok) throw await sarvamError(res, "speech-to-text");
  const body = (await res.json()) as { transcript?: string };
  return (body.transcript ?? "").trim();
}

export async function sarvamSpeak(text: string, lang: string): Promise<{ audioB64: string; mime: string }> {
  const key = requireKey("Sarvam text-to-speech");
  const res = await call(
    `${BASE}/text-to-speech`,
    {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, 2500),
        language_code: lang,
        model: config.sarvamTtsModel(),
        speaker: config.sarvamTtsSpeaker(),
        pace: 0.95,
      }),
    },
    "text-to-speech",
  );
  if (!res.ok) throw await sarvamError(res, "text-to-speech");
  const body = (await res.json()) as { audios?: string[] };
  const audioB64 = body.audios?.[0];
  if (!audioB64) throw new HttpError(502, "upstream_error", "Sarvam returned no audio. Please try again.");
  return { audioB64, mime: "audio/wav" };
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export async function sarvamChat(messages: ChatMessage[]): Promise<string> {
  const key = requireKey("Sarvam chat");
  const res = await call(
    `${BASE}/v1/chat/completions`,
    {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.sarvamChatModel(),
        messages,
        temperature: 0.2,
        max_tokens: 8192, // reasoning tokens count toward this; too low leaves content empty
        reasoning_effort: "low",
        response_format: { type: "json_object" },
      }),
    },
    "chat",
  );
  if (!res.ok) throw await sarvamError(res, "chat");
  const body = (await res.json()) as { choices?: { message?: { content?: string | null }; finish_reason?: string }[] };
  const content = body.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) throw new HttpError(502, "upstream_error", "Sarvam returned an empty answer. Please try again.");
  return content;
}
