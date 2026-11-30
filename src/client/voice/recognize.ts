// Voice input. Two backends behind one interface:
//  - "browser": Web Speech API (Chrome/Edge), live interim transcript.
//  - "server":  MediaRecorder -> POST /api/stt -> Sarvam or Gemini speech-to-text (keys stay on the server).
//  - "audio":   MediaRecorder only, no transcript (consent fallback on browsers without speech recognition).
// With wantAudio, the raw audio is also kept (used for the spoken consent).
import { langInfo, type LangCode } from "../../shared/languages";

export type VoiceMode = "server" | "browser" | "audio";

export const mediaRecorderSupported = () => typeof MediaRecorder !== "undefined";

export type RecordResult = {
  text: string;
  audioB64?: string;
  mime?: string;
  /** Audio was saved but no transcript could be made (browser speech failed alongside recording). */
  audioOnly?: boolean;
};

export type VoiceErrorCode =
  | "permission"
  | "insecure"
  | "no_mic"
  | "unsupported"
  | "no_speech"
  | "network"
  | "language"
  | "stt_failed"
  | "key_not_set";

export class VoiceError extends Error {
  constructor(
    public code: VoiceErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export type RecordOptions = {
  lang: LangCode;
  mode: VoiceMode;
  maxSeconds: number;
  wantAudio?: boolean;
  onInterim?: (text: string) => void;
  onStarted?: () => void;
  onProcessing?: () => void;
};

export type RecordingHandle = { stop: () => void; cancel: () => void; done: Promise<RecordResult | null> };

/** Sarvam's synchronous REST API accepts up to 30 seconds; stay safely under it (also used for Gemini). */
export const SERVER_MAX_SECONDS = 25;

// ---------- helpers ----------

type SRConstructor = new () => SpeechRecognitionLike;
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

export function getSpeechRecognition(): SRConstructor | null {
  const w = window as unknown as { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const browserSpeechSupported = () => typeof window !== "undefined" && getSpeechRecognition() !== null;

export const UNSUPPORTED_MESSAGE = "Voice input needs Chrome or Edge, or set SARVAM_API_KEY or GEMINI_API_KEY.";

function micError(e: unknown): VoiceError {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError")
    return new VoiceError(
      "permission",
      "Microphone permission is blocked. Click the microphone or 🔒 icon in the address bar, choose “Allow”, then tap the mic again.",
    );
  if (name === "NotFoundError" || name === "DevicesNotFoundError")
    return new VoiceError("no_mic", "No microphone found. Plug in or turn on a microphone and try again.");
  if (name === "NotReadableError")
    return new VoiceError("no_mic", "The microphone is busy in another app. Close that app and try again.");
  return new VoiceError("no_mic", "Couldn't start the microphone. Please try again.");
}

async function getMic(): Promise<MediaStream> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new VoiceError(
      "insecure",
      "The microphone only works on http://localhost or an https:// link. Open the app that way and try again.",
    );
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (e) {
    throw micError(e);
  }
}

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4", "audio/wav"];
  return options.find((m) => MediaRecorder.isTypeSupported(m));
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Starts a MediaRecorder on the stream. stop() resolves with the recorded blob. */
function recordStream(stream: MediaStream) {
  const mimeType = pickMime();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }));
  });
  recorder.start(250);
  return {
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
      return stopped;
    },
  };
}

async function transcribeWithServer(blob: Blob, lang: LangCode): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`/api/stt?lang=${encodeURIComponent(lang)}`, {
      method: "POST",
      headers: { "Content-Type": blob.type || "audio/webm" },
      body: blob,
    });
  } catch {
    throw new VoiceError("network", "Can't reach the server to understand the audio. Check your connection.");
  }
  const body = (await res.json().catch(() => ({}))) as { transcript?: string; error?: string; message?: string };
  if (!res.ok) {
    if (body.error === "key_not_set") throw new VoiceError("key_not_set", body.message ?? "Server speech-to-text key is not set.");
    throw new VoiceError("stt_failed", body.message ?? "Couldn't understand the audio. Please try again.");
  }
  return (body.transcript ?? "").trim();
}

// ---------- main entry ----------

export function startRecording(opts: RecordOptions): RecordingHandle {
  let stopRequested = false;
  let cancelled = false;
  let stopImpl: () => void = () => {
    stopRequested = true;
  };
  let cancelImpl: () => void = () => {};

  const done = (async (): Promise<RecordResult | null> => {
    if (opts.mode === "server" || opts.mode === "audio") {
      if (!mediaRecorderSupported()) throw new VoiceError("unsupported", "This browser can't record audio. Please use Chrome or Edge.");
      const stream = await getMic();
      const releaseMic = () => stream.getTracks().forEach((t) => t.stop());
      if (stopRequested) {
        releaseMic();
        return null;
      }
      const rec = recordStream(stream);
      const maxSeconds = Math.min(opts.maxSeconds, SERVER_MAX_SECONDS);
      let timer = 0;
      const finished = new Promise<void>((resolve) => {
        stopImpl = () => resolve();
        cancelImpl = () => {
          cancelled = true;
          resolve();
        };
        timer = window.setTimeout(resolve, maxSeconds * 1000);
      });
      opts.onStarted?.();
      await finished;
      window.clearTimeout(timer);
      const blob = await rec.stop();
      releaseMic();
      if (cancelled) return null;
      if (blob.size < 1200) throw new VoiceError("no_speech", "We didn't hear anything. Tap the mic and speak a little louder.");
      if (opts.mode === "audio") return { text: "", audioB64: await blobToBase64(blob), mime: blob.type, audioOnly: true };
      opts.onProcessing?.();
      const text = await transcribeWithServer(blob, opts.lang);
      if (!text && !opts.wantAudio) throw new VoiceError("no_speech", "We couldn't catch any words. Please try again.");
      const result: RecordResult = { text };
      if (opts.wantAudio) {
        result.audioB64 = await blobToBase64(blob);
        result.mime = blob.type;
      }
      return result;
    }

    // ----- browser Web Speech API -----
    const SR = getSpeechRecognition();
    if (!SR) throw new VoiceError("unsupported", UNSUPPORTED_MESSAGE);

    let stream: MediaStream | null = null;
    let audioRec: ReturnType<typeof recordStream> | null = null;
    if (opts.wantAudio) {
      stream = await getMic(); // also surfaces permission problems early
      try {
        audioRec = recordStream(stream);
      } catch {
        audioRec = null;
      }
    }
    const releaseMic = () => stream?.getTracks().forEach((t) => t.stop());

    const rec = new SR();
    rec.lang = opts.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalText = "";
    let interimText = "";
    let error: VoiceError | null = null;

    const ended = new Promise<void>((resolve) => {
      rec.onresult = (e) => {
        let fin = "";
        let inter = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) fin += r[0].transcript + " ";
          else inter += r[0].transcript;
        }
        finalText = fin;
        interimText = inter;
        opts.onInterim?.((fin + inter).replace(/\s+/g, " ").trim());
      };
      rec.onerror = (e) => {
        const code = e.error;
        if (code === "aborted") return;
        if (code === "no-speech") error = new VoiceError("no_speech", "We didn't hear anything. Tap the mic and speak a little louder.");
        else if (code === "not-allowed" || code === "service-not-allowed")
          error = new VoiceError(
            "permission",
            "Microphone permission is blocked. Click the microphone or 🔒 icon in the address bar, choose “Allow”, then tap the mic again.",
          );
        else if (code === "audio-capture") error = new VoiceError("no_mic", "No microphone found. Check your microphone and try again.");
        else if (code === "network")
          error = new VoiceError(
            "network",
            "This browser couldn't reach its speech service. Open the app in Google Chrome or Microsoft Edge (VS Code's preview, Brave and Opera can't do speech), check your internet, or set GEMINI_API_KEY or SARVAM_API_KEY on the server.",
          );
        else if (code === "language-not-supported")
          error = new VoiceError(
            "language",
            `This browser can't recognise ${langInfo(opts.lang).english}. Try Chrome, or set GEMINI_API_KEY or SARVAM_API_KEY.`,
          );
        else error = new VoiceError("stt_failed", "Speech recognition stopped unexpectedly. Please try again.");
      };
      rec.onend = () => resolve();
    });

    let timer = 0;
    stopImpl = () => {
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    };
    cancelImpl = () => {
      cancelled = true;
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
    };
    rec.onstart = () => opts.onStarted?.();
    try {
      rec.start();
    } catch {
      releaseMic();
      throw new VoiceError("stt_failed", "Couldn't start speech recognition. Please try again.");
    }
    if (stopRequested) stopImpl();
    timer = window.setTimeout(() => stopImpl(), opts.maxSeconds * 1000);

    await ended;
    window.clearTimeout(timer);
    const blob = audioRec ? await audioRec.stop() : null;
    releaseMic();
    if (cancelled) return null;

    const text = (finalText + interimText).replace(/\s+/g, " ").trim();
    if (opts.wantAudio && blob && blob.size > 1200) {
      const audioB64 = await blobToBase64(blob);
      // If recognition failed (some browsers can't share the mic), keep the voice anyway.
      if (!text) return { text: "", audioB64, mime: blob.type, audioOnly: true };
      return { text, audioB64, mime: blob.type };
    }
    const err = error as VoiceError | null;
    if (err) throw err;
    if (!text) throw new VoiceError("no_speech", "We didn't hear anything. Tap the mic and speak a little louder.");
    return { text };
  })();

  return {
    stop: () => stopImpl(),
    cancel: () => {
      cancelled = true;
      cancelImpl();
    },
    done,
  };
}
