import type { Status } from "../api";

const label = {
  sarvam: "Sarvam",
  browser: "Browser",
  anthropic: "Claude",
  gemini: "Gemini",
  sample: "Sample",
} as const;

function Chip({ name, value, tone }: { name: string; value: string; tone: "good" | "plain" | "warn" }) {
  const tones = {
    good: "bg-teal-50 text-teal-900 border-teal-200",
    plain: "bg-white text-ink border-stone-300",
    warn: "bg-amber-50 text-amber-900 border-amber-300",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm ${tones[tone]}`}>
      <span className="text-muted">{name}:</span>
      <strong className="font-semibold">{value}</strong>
    </span>
  );
}

export function StatusChips({ status }: { status: Status | null }) {
  if (!status) {
    return <div className="text-sm text-muted">Checking voice and AI…</div>;
  }
  return (
    <div className="flex flex-wrap gap-2" aria-label="Active providers">
      <Chip name="Voice in" value={label[status.stt]} tone={status.stt !== "browser" ? "good" : "plain"} />
      <Chip name="Voice out" value={label[status.tts]} tone={status.tts === "sarvam" ? "good" : "plain"} />
      <Chip name="AI" value={label[status.ai]} tone={status.ai === "sample" ? "warn" : "good"} />
    </div>
  );
}

export function SampleBanner({ status }: { status: Status | null }) {
  if (status?.ai !== "sample") return null;
  return (
    <div role="status" className="no-print rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
      <strong>Sample mode:</strong> AI key not set — using a scripted conversation.
    </div>
  );
}
