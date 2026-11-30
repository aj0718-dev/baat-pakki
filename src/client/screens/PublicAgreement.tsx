import { useEffect, useState } from "react";
import { ApiError, getJSON, type Status } from "../api";
import { AgreementDocument } from "../components/AgreementDocument";
import { Button, ErrorBox, Note, Spinner } from "../components/ui";
import { useReadAloud } from "./ReadBack";
import { computeAgreementHash } from "../../shared/hash";
import { t } from "../../shared/i18n";
import { htmlLang, langInfo, partyLangs, type LangCode } from "../../shared/languages";
import type { Agreement } from "../../shared/schema";

/** Read-only page at /a/:id — the shareable copy for both people. */
export function PublicAgreement({ id, status }: { id: string; status: Status | null }) {
  const [agreement, setAgreement] = useState<Agreement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<LangCode | "both">("both");
  const { reading, current, note, read } = useReadAloud(status);

  useEffect(() => {
    getJSON<Agreement>(`/api/agreements/${encodeURIComponent(id)}`)
      .then(setAgreement)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? "We couldn't find this agreement. Check the link." : (e as Error).message));
  }, [id]);

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!agreement) return <Spinner label="Loading the agreement…" />;

  const langs = partyLangs(agreement.parties.employer.lang, agreement.parties.worker.lang);
  const verified = computeAgreementHash(agreement).hash === agreement.hash;
  const readLang = lang === "both" ? null : lang;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center gap-2" role="group" aria-label="Language">
        <span className="mr-1 font-semibold">Show:</span>
        {(["both", ...langs] as const).map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={lang === l}
            onClick={() => setLang(l)}
            className={`min-h-12 rounded-2xl border-2 px-4 text-lg font-semibold ${
              lang === l ? "border-teal-800 bg-teal-800 text-white" : "border-stone-300 bg-white hover:border-teal-700"
            }`}
          >
            {l === "both" ? "Both languages" : <span lang={htmlLang(l)}>{langInfo(l).native}</span>}
          </button>
        ))}
      </div>

      <div className="no-print flex flex-wrap gap-3">
        {(readLang ? [readLang] : langs).map((l) => (
          <Button
            key={l}
            size="lg"
            variant={reading === l ? "danger" : "primary"}
            disabled={Boolean(reading) && reading !== l}
            onClick={() => void read(l, agreement.terms, agreement.parties, l)}
            aria-label={reading === l ? "Stop reading" : `Read aloud in ${langInfo(l).english}`}
          >
            {reading === l ? "■" : "🔊"}{" "}
            <span lang={htmlLang(l)}>{reading === l ? t("stop", l) : `Read aloud · ${langInfo(l).native}`}</span>
          </Button>
        ))}
        <Button size="lg" variant="secondary" onClick={() => window.print()} aria-label="Save as PDF or print">
          🖨️ Save as PDF
        </Button>
      </div>
      {note && <Note tone="warn">{note}</Note>}

      <AgreementDocument agreement={agreement} onlyLang={readLang ?? undefined} current={current} verified={verified} />

      {agreement.transcript.length > 0 && (
        <details className="no-print rounded-2xl border border-stone-200 bg-white p-4">
          <summary className="min-h-10 cursor-pointer text-lg font-semibold">What was said (conversation record)</summary>
          <ol className="mt-3 space-y-2">
            {agreement.transcript.map((turn) => (
              <li key={turn.at} className="rounded-xl bg-paper px-3 py-2">
                <div className="text-sm text-muted">
                  {agreement.parties[turn.speaker].name} · {new Date(turn.at).toLocaleTimeString("en-IN")}
                </div>
                <div lang={htmlLang(turn.lang)} className="text-lg">
                  {turn.text}
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
