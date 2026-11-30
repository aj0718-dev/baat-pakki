import type { Status } from "./api";
import { browserSpeechSupported, type VoiceMode } from "./voice/recognize";

/** Strip "my name is…" style phrases from a spoken name. */
export function cleanSpokenName(raw: string): string {
  let s = raw.trim().replace(/[.,!?।]+$/u, "");
  const prefixes = [
    /^(hello|hi|namaste|namaskar)[,\s]+/i,
    /^(my name is|my name's|i am|i'm|this is|name is)\s+/i,
    /^(mera naam|mera nam|main|mai)\s+/i,
    /^(मेरा नाम|मैं|मेरा नाम है)\s+/u,
    /^(আমার নাম|আমি)\s+/u,
    /^(ನನ್ನ ಹೆಸರು|ನಾನು)\s+/u,
    /^(என் பெயர்|என் பேர்|நான்)\s+/u,
    /^(నా పేరు|నేను)\s+/u,
    /^(माझं नाव|माझे नाव|मी)\s+/u,
  ];
  for (const p of prefixes) s = s.replace(p, "");
  s = s.replace(/\s+(hai|hoon|hun|है|हूँ|हूं|আছে|ಆಗಿದೆ|ஆகும்|ఉంది|आहे)$/iu, "");
  s = s.trim();
  // Capitalise Latin names
  if (/^[a-z\s.'-]+$/i.test(s)) s = s.replace(/\b\w/g, (c) => c.toUpperCase());
  return s.slice(0, 60);
}

/** Which voice-input path is usable right now (null = none on this browser). */
export function voiceInputMode(status: Status | null): VoiceMode | null {
  if (!status) return null;
  if (status.stt !== "browser") return "server";
  return browserSpeechSupported() ? "browser" : null;
}

export const nowIso = () => new Date().toISOString();

export function formatTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" });
}
