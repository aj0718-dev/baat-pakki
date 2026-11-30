import { useEffect, useState } from "react";
import { getJSON, type Status } from "../api";
import { SampleBanner, StatusChips } from "../components/StatusChips";
import { Button, Card } from "../components/ui";

export type AgreementSummary = {
  id: string;
  createdAt: string;
  employer: string;
  worker: string;
  langs: string[];
};

export function Home({
  status,
  onNew,
  onSample,
  onResume,
  hasDraft,
}: {
  status: Status | null;
  onNew: () => void;
  onSample: () => void;
  onResume?: () => void;
  hasDraft?: boolean;
}) {
  const [saved, setSaved] = useState<AgreementSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    getJSON<{ agreements: AgreementSummary[] }>("/api/agreements")
      .then((r) => setSaved(r.agreements))
      .catch(() => {
        setSaved([]);
        setLoadError(true);
      });
  }, []);

  return (
    <div className="space-y-8">
      <section className="space-y-4 pt-2 text-center sm:text-left">
        <p className="text-lg text-muted">
          Hiring a cook, cleaner or nanny? Talk it out — each in your own language. Baat Pakki writes it down in both
          languages, asks what you forgot, reads it back, and records each person's “yes”.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button size="xl" onClick={onNew} aria-label="Start a new agreement" className="sm:flex-1">
            <span aria-hidden="true">🎙️</span>
            <span>
              New agreement <span className="font-normal">/</span> <span lang="hi">नया समझौता</span>
            </span>
          </Button>
          <Button size="xl" variant="secondary" onClick={onSample} aria-label="Try the sample conversation" className="sm:flex-1">
            <span aria-hidden="true">▶️</span> Try the sample
          </Button>
        </div>
        {hasDraft && onResume && (
          <Button variant="ghost" onClick={onResume} aria-label="Continue the agreement you were making">
            ↩ Continue where you left off
          </Button>
        )}
      </section>

      <SampleBanner status={status} />

      <section aria-labelledby="providers-h" className="space-y-2">
        <h2 id="providers-h" className="text-sm font-semibold uppercase tracking-wide text-muted">
          Running on
        </h2>
        <StatusChips status={status} />
      </section>

      <section aria-labelledby="saved-h" className="space-y-3">
        <h2 id="saved-h" className="text-xl font-bold">
          Saved agreements
        </h2>
        {saved === null && <p className="text-muted">Loading…</p>}
        {saved && saved.length === 0 && (
          <Card>
            <p className="text-muted">
              {loadError ? "Couldn't load saved agreements." : "No agreements yet. Start one above — it takes about two minutes."}
            </p>
          </Card>
        )}
        {saved && saved.length > 0 && (
          <ul className="space-y-3">
            {saved.map((a) => (
              <li key={a.id}>
                <a
                  href={`/a/${a.id}`}
                  className="flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white px-5 py-3 shadow-sm hover:border-teal-700 focus-visible:outline-4 focus-visible:outline-teal-500"
                >
                  <span>
                    <strong>{a.employer}</strong> <span className="text-muted">&</span> <strong>{a.worker}</strong>
                    <span className="block text-sm text-muted">
                      {new Date(a.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </span>
                  <span className="font-mono text-sm text-teal-900">#{a.id}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
