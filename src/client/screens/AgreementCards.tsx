import type { Status } from "../api";
import { TermCard } from "../components/TermCard";
import { Button, Note } from "../components/ui";
import { useStore } from "../state";
import { TERM_KEYS } from "../../shared/terms";

export function SampleResultNote({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <Note tone="warn">
      <strong>Sample result:</strong> AI key not set, so this is the scripted sample agreement — not built from your own words.
    </Note>
  );
}

export function AgreementCards({ status: _status }: { status: Status | null }) {
  const { draft, go } = useStore();
  const terms = draft.terms;
  if (!terms) {
    return (
      <div className="space-y-4">
        <p className="text-lg">No agreement yet.</p>
        <Button onClick={() => go("talk")}>← Back to the conversation</Button>
      </div>
    );
  }
  const gaps = draft.gaps?.queue.length ?? 0;
  const agreedCount = TERM_KEYS.filter((k) => terms[k].status === "agreed").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold">Here's what you said</h1>
        <p className="text-lg text-muted">
          {agreedCount} {agreedCount === 1 ? "thing" : "things"} agreed
          {gaps > 0 ? (
            <>
              {" "}
              · <strong className="text-amber-800">{gaps} not decided yet</strong> — we'll ask about {gaps === 1 ? "it" : "them"} next.
            </>
          ) : (
            " · nothing missing."
          )}
        </p>
      </div>
      <SampleResultNote show={draft.sample} />

      <div className="space-y-4">
        {TERM_KEYS.map((k) => (
          <TermCard key={k} termKey={k} term={terms[k]} parties={draft.parties} />
        ))}
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={() => go("talk")} aria-label="Go back and talk more">
          ← Talk more
        </Button>
        {gaps > 0 ? (
          <Button size="xl" onClick={() => go("gaps")} aria-label={`Next: ask about the ${gaps} missing terms`}>
            Next: ask what's missing ({gaps}) →
          </Button>
        ) : (
          <Button size="xl" onClick={() => go("readback")} aria-label="Next: read the agreement back">
            Next: read it back →
          </Button>
        )}
      </div>
    </div>
  );
}
