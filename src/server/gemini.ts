// Google Gemini (AI Studio key) via the REST generateContent endpoint, JSON mode.
//  POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
//  Header x-goog-api-key keeps the key out of URLs and logs.
import { config } from "./config.js";
import { HttpError, keyNotSet } from "./errors.js";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 60_000;

type Msg = { role: "user" | "assistant"; content: string };
type Part = { text?: string; thought?: boolean };
type GeminiResponse = {
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { code?: number; status?: string; message?: string };
};

function mapError(status: number, body: GeminiResponse): HttpError {
  const msg = body.error?.message ?? "";
  const code = body.error?.status ?? "";
  console.warn(`[gemini] ${status} ${code} ${msg.slice(0, 300)}`);
  if (status === 401 || status === 403 || /api key/i.test(msg))
    return new HttpError(502, "upstream_auth", "The Gemini key was rejected. Check GEMINI_API_KEY on the server.");
  if (status === 404)
    return new HttpError(502, "upstream_error", `Gemini model "${config.geminiModel()}" was not found. Check GEMINI_MODEL.`);
  if (status === 429)
    return new HttpError(
      503,
      "upstream_error",
      "Gemini's free-tier limit was reached. Wait a minute and try again (daily limits reset at midnight Pacific time).",
    );
  return new HttpError(502, "upstream_error", "Gemini is not responding properly right now. Please try again.");
}

/** Send a system prompt + conversation, get the model's text (JSON mode). */
export async function geminiChat(system: string, messages: Msg[]): Promise<string> {
  const key = config.geminiKey();
  if (!key) throw keyNotSet("Gemini", "GEMINI_API_KEY");
  const model = config.geminiModel();
  let res: Response;
  try {
    res = await fetch(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 8192 },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(502, "upstream_error", "Couldn't reach Gemini. Check the server's internet connection.");
  }
  const body = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) throw mapError(res.status, body);

  if (body.promptFeedback?.blockReason)
    throw new HttpError(502, "ai_refused", "Gemini declined to answer this one. Please rephrase and try again.");
  const candidate = body.candidates?.[0];
  if (candidate?.finishReason === "SAFETY" || candidate?.finishReason === "PROHIBITED_CONTENT")
    throw new HttpError(502, "ai_refused", "Gemini declined to answer this one. Please rephrase and try again.");
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();
  // An empty or truncated (MAX_TOKENS) reply is handed back as-is: generateJSON will retry once.
  return text;
}
