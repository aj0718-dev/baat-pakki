import type { Step } from "../state";

const FLOW: { step: Step; label: string }[] = [
  { step: "parties", label: "Who's here" },
  { step: "talk", label: "Talk it out" },
  { step: "agreement", label: "Agreement" },
  { step: "gaps", label: "Fill gaps" },
  { step: "readback", label: "Read back" },
  { step: "consent", label: "Say yes" },
  { step: "final", label: "Done" },
];

export function ProgressBar({ step }: { step: Step }) {
  const i = FLOW.findIndex((f) => f.step === step);
  if (i < 0) return null;
  const pct = Math.round(((i + 1) / FLOW.length) * 100);
  return (
    <div className="no-print sticky top-0 z-10 border-b border-stone-200 bg-paper/95 backdrop-blur">
      <div className="mx-auto max-w-5xl px-4 py-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-teal-900">
            Step {i + 1} of {FLOW.length}: {FLOW[i].label}
          </span>
          <span className="hidden text-muted sm:inline">{FLOW.slice(i + 1, i + 3).map((f) => f.label).join(" → ")}</span>
        </div>
        <div
          className="mt-1 h-2.5 overflow-hidden rounded-full bg-stone-200"
          role="progressbar"
          aria-valuenow={i + 1}
          aria-valuemin={1}
          aria-valuemax={FLOW.length}
          aria-label="Progress"
        >
          <div className="h-full rounded-full bg-teal-700 transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}
