import { useEffect, useRef, useState } from "react";
import { htmlLang, type LangCode } from "../../shared/languages";
import {
  SARVAM_MAX_SECONDS,
  startRecording,
  VoiceError,
  type RecordingHandle,
  type RecordOptions,
  type RecordResult,
  type VoiceMode,
} from "../voice/recognize";
import { stopSpeaking } from "../voice/speak";

export type RecState = "idle" | "starting" | "recording" | "processing";

/** One recorder shared by all mic buttons on a screen (only one can listen at a time). */
export function useRecorder(mode: VoiceMode | undefined) {
  const [state, setState] = useState<RecState>("idle");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [interim, setInterim] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const handle = useRef<RecordingHandle | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      handle.current?.cancel();
      window.clearInterval(timer.current);
    },
    [],
  );

  async function record(
    key: string,
    opts: Omit<RecordOptions, "mode" | "onInterim" | "onStarted" | "onProcessing">,
  ): Promise<RecordResult | null> {
    if (!mode) return null;
    if (handle.current) {
      // Tapping again while listening = stop.
      handle.current.stop();
      return null;
    }
    stopSpeaking();
    setError(null);
    setInterim("");
    setActiveKey(key);
    setState("starting");
    const max = mode === "sarvam" ? Math.min(opts.maxSeconds, SARVAM_MAX_SECONDS) : opts.maxSeconds;
    const h = startRecording({
      ...opts,
      mode,
      maxSeconds: max,
      onInterim: setInterim,
      onStarted: () => {
        setState("recording");
        setSecondsLeft(max);
        window.clearInterval(timer.current);
        timer.current = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
      },
      onProcessing: () => {
        window.clearInterval(timer.current);
        setState("processing");
      },
    });
    handle.current = h;
    try {
      return await h.done;
    } catch (e) {
      setError({ key, message: e instanceof VoiceError ? e.message : "Something went wrong with the microphone. Please try again." });
      return null;
    } finally {
      window.clearInterval(timer.current);
      handle.current = null;
      setState("idle");
      setActiveKey(null);
    }
  }

  return {
    state,
    activeKey,
    interim,
    secondsLeft,
    error,
    clearError: () => setError(null),
    record,
    stop: () => handle.current?.stop(),
    busy: state !== "idle",
  };
}

export type Recorder = ReturnType<typeof useRecorder>;

function fmt(s: number) {
  return `0:${String(s).padStart(2, "0")}`;
}

/** Big round mic button with an obvious recording state (pulsing ring + countdown). */
export function MicButton({
  recorder,
  recKey,
  label,
  sublabel,
  lang,
  onPress,
  disabled,
  size = "lg",
  tone = "teal",
}: {
  recorder: Recorder;
  recKey: string;
  label: string;
  sublabel?: string;
  lang: LangCode;
  onPress: () => void;
  disabled?: boolean;
  size?: "md" | "lg";
  tone?: "teal" | "indigo";
}) {
  const active = recorder.activeKey === recKey;
  const live = active && recorder.state === "recording";
  const processing = active && recorder.state === "processing";
  const starting = active && recorder.state === "starting";
  const otherBusy = recorder.busy && !active;
  const circle = size === "lg" ? "h-24 w-24 text-4xl" : "h-16 w-16 text-2xl";
  const idleColor = tone === "teal" ? "bg-teal-800 hover:bg-teal-900" : "bg-indigo-800 hover:bg-indigo-900";
  const color = live ? "bg-red-600 mic-live" : processing || starting ? "bg-stone-500" : idleColor;

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <button
        type="button"
        onClick={onPress}
        disabled={disabled || otherBusy || processing}
        aria-label={live ? `Stop recording: ${label}` : label}
        aria-pressed={live}
        className={`flex ${circle} items-center justify-center rounded-full text-white shadow-lg transition-colors focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-teal-500 disabled:cursor-not-allowed disabled:opacity-40 ${color}`}
      >
        <span aria-hidden="true">{live ? "■" : processing ? "…" : "🎙️"}</span>
      </button>
      <div lang={htmlLang(lang)} className="text-lg font-semibold leading-tight">
        {label}
      </div>
      {sublabel && <div className="text-sm text-muted">{sublabel}</div>}
      <div aria-live="polite" className="min-h-6 text-sm font-medium">
        {starting && <span className="text-muted">Starting mic…</span>}
        {live && (
          <span className="text-red-700">
            ● Listening — {fmt(recorder.secondsLeft)} left · tap to stop
          </span>
        )}
        {processing && <span className="text-muted">Understanding…</span>}
      </div>
    </div>
  );
}

/** Live transcript box shown while the browser recognizer is listening. */
export function LiveTranscript({ recorder, recKey, lang }: { recorder: Recorder; recKey: string; lang: LangCode }) {
  if (recorder.activeKey !== recKey || !recorder.interim) return null;
  return (
    <p lang={htmlLang(lang)} className="rounded-xl border border-dashed border-stone-300 bg-white/70 px-4 py-2 text-lg italic text-ink" aria-live="polite">
      {recorder.interim}
    </p>
  );
}
