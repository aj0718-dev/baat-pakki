// Voice output. "sarvam": POST /api/tts -> play the returned WAV. "browser": speechSynthesis with a matching voice.
// If Sarvam fails at runtime we fall back to the browser voice; if there is no voice for the language we throw NoVoiceError
// so the UI can show the text with a note instead.
import { langInfo, type LangCode } from "../../shared/languages";

export type SpeakMode = "sarvam" | "browser";

export class NoVoiceError extends Error {
  constructor(public lang: LangCode) {
    super(`No voice for ${langInfo(lang).english} on this device — set SARVAM_API_KEY.`);
  }
}

let currentAudio: HTMLAudioElement | null = null;
// Keep a reference to the utterance so Chrome does not garbage-collect it mid-speech (known bug).
export let currentUtterance: SpeechSynthesisUtterance | null = null;
let cancelToken = 0;
const ttsCache = new Map<string, string>();

export function stopSpeaking() {
  cancelToken++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = "";
    currentAudio = null;
  }
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  currentUtterance = null;
}

// ---------- browser voices ----------

let voicesPromise: Promise<SpeechSynthesisVoice[]> | null = null;
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof speechSynthesis === "undefined") return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  voicesPromise ??= new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 2000);
  });
  return voicesPromise.then((v) => {
    if (!v.length) voicesPromise = null; // try again next time
    return v;
  });
}

const norm = (s: string) => s.replace("_", "-").toLowerCase();

export function pickVoice(voices: SpeechSynthesisVoice[], lang: LangCode): SpeechSynthesisVoice | null {
  const want = norm(lang);
  const base = want.slice(0, 2);
  const score = (v: SpeechSynthesisVoice) => (/google|natural|online/i.test(v.name) ? 1 : 0);
  const exact = voices.filter((v) => norm(v.lang) === want).sort((a, b) => score(b) - score(a));
  if (exact.length) return exact[0];
  const sameLang = voices.filter((v) => norm(v.lang).startsWith(base)).sort((a, b) => score(b) - score(a));
  return sameLang[0] ?? null;
}

export async function hasBrowserVoice(lang: LangCode) {
  return pickVoice(await loadVoices(), lang) !== null;
}

async function speakBrowser(text: string, lang: LangCode, token: number): Promise<void> {
  if (typeof speechSynthesis === "undefined") throw new NoVoiceError(lang);
  const voice = pickVoice(await loadVoices(), lang);
  if (!voice) throw new NoVoiceError(lang);
  if (token !== cancelToken) return;
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.92;
    currentUtterance = u;
    // Safety net: some browsers never fire "end".
    const safety = window.setTimeout(resolve, 4000 + text.length * 140);
    const finish = () => {
      window.clearTimeout(safety);
      resolve();
    };
    u.onend = finish;
    u.onerror = finish;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}

// ---------- Sarvam ----------

async function fetchTts(text: string, lang: LangCode): Promise<string> {
  const key = `${lang}|${text}`;
  const hit = ttsCache.get(key);
  if (hit) return hit;
  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, lang }),
  });
  const body = (await res.json().catch(() => ({}))) as { audioB64?: string; mime?: string; message?: string };
  if (!res.ok || !body.audioB64) throw new Error(body.message ?? "Text-to-speech failed");
  const url = `data:${body.mime ?? "audio/wav"};base64,${body.audioB64}`;
  ttsCache.set(key, url);
  return url;
}

function playUrl(url: string, token: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (token !== cancelToken) return resolve();
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => resolve();
    audio.onpause = () => resolve();
    audio.onerror = () => reject(new Error("Audio playback failed"));
    audio.play().catch(reject);
  });
}

/** Speak text in a language. Resolves when finished (or when stopSpeaking() is called). */
export async function speak(text: string, lang: LangCode, mode: SpeakMode): Promise<void> {
  const token = ++cancelToken;
  if (currentAudio) currentAudio.pause();
  if (mode === "sarvam") {
    try {
      const url = await fetchTts(text, lang);
      if (token !== cancelToken) return;
      await playUrl(url, token);
      return;
    } catch (e) {
      if (token !== cancelToken) return;
      console.warn("Sarvam TTS failed, trying the browser voice", e);
    }
  }
  await speakBrowser(text, lang, token);
}

/** Speak several lines in order; onLine(i) fires before each. Stops early if stopSpeaking() is called. */
export async function speakSequence(
  lines: { text: string; lang: LangCode }[],
  mode: SpeakMode,
  onLine?: (i: number) => void,
): Promise<boolean> {
  const startToken = cancelToken + 1;
  for (let i = 0; i < lines.length; i++) {
    onLine?.(i);
    await speak(lines[i].text, lines[i].lang, mode);
    // speak() increments the token once per line; if it moved further, someone called stopSpeaking().
    if (cancelToken !== startToken + i) return false;
  }
  return true;
}

/** Prefetch Sarvam audio so read-back starts quickly. Errors are ignored. */
export function prefetchTts(lines: { text: string; lang: LangCode }[]) {
  for (const l of lines) fetchTts(l.text, l.lang).catch(() => undefined);
}
