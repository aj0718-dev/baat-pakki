// LLM layer: Claude (Anthropic SDK) or Sarvam chat, chosen by LLM_PROVIDER / available keys.
// Always asks for strict JSON, validates with zod, retries once with the validation error, then gives a friendly error.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { aiProvider, config } from "./config.js";
import { HttpError, keyNotSet } from "./errors.js";
import { sarvamChat } from "./sarvam.js";
import { geminiChat } from "./gemini.js";

type Msg = { role: "user" | "assistant"; content: string };
export type Effort = "low" | "medium";

let anthropic: Anthropic | null = null;
let anthropicKeyUsed = "";
function anthropicClient() {
  const key = config.anthropicKey();
  if (!anthropic || key !== anthropicKeyUsed) {
    anthropic = new Anthropic({ apiKey: key, timeout: 90_000, maxRetries: 1 });
    anthropicKeyUsed = key;
  }
  return anthropic;
}

// Models that support the server-side refusal fallback (beta). Other models are called without it.
const FALLBACK_MODELS = /^claude-(sonnet-5-5|opus-5-5|opus-5|fable-5-1|fable-5-2)$/;

function textOf(content: Array<{ type: string; text?: string }>) {
  return content
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("")
    .trim();
}

async function callAnthropic(system: string, messages: Msg[], effort: Effort): Promise<string> {
  const model = config.anthropicModel();
  const base = { model, max_tokens: 16000, system, messages, output_config: { effort } };
  let useFallback = FALLBACK_MODELS.test(model);
  for (;;) {
    try {
      const res = useFallback
        ? await anthropicClient().beta.messages.create({ ...base, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
        : await anthropicClient().messages.create(base);
      if (res.stop_reason === "refusal") {
        throw new HttpError(502, "ai_refused", "The AI declined to answer this one. Please rephrase and try again.");
      }
      return textOf(res.content as Array<{ type: string; text?: string }>);
    } catch (e) {
      if (e instanceof HttpError) throw e;
      if (e instanceof Anthropic.BadRequestError && useFallback) {
        // The fallback beta isn't available for this key/model — retry once without it.
        console.warn("[anthropic] retrying without server-side fallback:", e.message);
        useFallback = false;
        continue;
      }
      throw mapAnthropicError(e);
    }
  }
}

function mapAnthropicError(e: unknown): HttpError {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return new HttpError(502, "upstream_auth", "The Anthropic key was rejected. Check ANTHROPIC_API_KEY on the server.");
  if (e instanceof Anthropic.NotFoundError)
    return new HttpError(502, "upstream_error", `Claude model "${config.anthropicModel()}" was not found. Check ANTHROPIC_MODEL.`);
  if (e instanceof Anthropic.RateLimitError)
    return new HttpError(503, "upstream_error", "Claude is busy right now (rate limit). Please wait a moment and try again.");
  if (e instanceof Anthropic.APIConnectionError)
    return new HttpError(502, "upstream_error", "Couldn't reach Claude. Check the server's internet connection.");
  if (e instanceof Anthropic.APIError) {
    console.warn(`[anthropic] ${e.status} ${e.message}`);
    return new HttpError(502, "upstream_error", "Claude is not responding properly right now. Please try again.");
  }
  console.error("[anthropic]", e);
  return new HttpError(502, "upstream_error", "The AI call failed. Please try again.");
}

const AI_KEYS = "ANTHROPIC_API_KEY, GEMINI_API_KEY or SARVAM_API_KEY";

async function callLLM(system: string, messages: Msg[], effort: Effort): Promise<string> {
  const provider = aiProvider();
  if (provider === "anthropic") return callAnthropic(system, messages, effort);
  if (provider === "gemini") return geminiChat(system, messages);
  if (provider === "sarvam") return sarvamChat([{ role: "system", content: system }, ...messages]);
  throw keyNotSet("AI", AI_KEYS);
}

/** Throws the friendly "key not set" error when no AI provider is configured. */
export function requireAi() {
  if (aiProvider() === "sample") throw keyNotSet("AI", AI_KEYS);
}

/** Extract the first JSON object from model text (tolerates code fences or stray words around it). */
export function parseJsonLoose(raw: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const s = raw.replace(/```(?:json)?/gi, "").trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end <= start) return { ok: false, error: "No JSON object found in the reply." };
  try {
    return { ok: true, value: JSON.parse(s.slice(start, end + 1)) };
  } catch (e) {
    return { ok: false, error: `JSON parse error: ${(e as Error).message}` };
  }
}

/** Ask for JSON, validate with zod, retry once with the validation error included. */
export async function generateJSON<S extends z.ZodType>(schema: S, system: string, user: string, effort: Effort): Promise<z.infer<S>> {
  requireAi();
  const messages: Msg[] = [{ role: "user", content: user }];
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await callLLM(system, messages, effort);
    const parsed = parseJsonLoose(raw);
    if (parsed.ok) {
      const checked = schema.safeParse(parsed.value);
      if (checked.success) return checked.data;
      lastError = z.prettifyError(checked.error);
    } else {
      lastError = parsed.error;
    }
    console.warn(`[ai] invalid JSON (attempt ${attempt + 1}): ${lastError.slice(0, 500)}`);
    messages.push(
      { role: "assistant", content: raw || "(empty reply)" },
      {
        role: "user",
        content: `Your reply was not valid for the required JSON shape:\n${lastError}\n\nReply again with the complete corrected JSON object only.`,
      },
    );
  }
  throw new HttpError(502, "ai_bad_json", "The AI's answer couldn't be read. Please try again.");
}
