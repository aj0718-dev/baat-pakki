import { useEffect, useMemo, useState } from "react";
import { postJSON, type Status } from "../api";
import { AgreementDocument } from "../components/AgreementDocument";
import { Button, ErrorBox, Note, Spinner } from "../components/ui";
import { useStore } from "../state";
import { waLink, waSummary } from "../whatsapp";
import { computeAgreementHash } from "../../shared/hash";
import { t } from "../../shared/i18n";
import { htmlLang, langInfo } from "../../shared/languages";
import type { Agreement, Speaker } from "../../shared/schema";

export function publicLink(status: Status | null, id: string) {
  const base = status?.publicBaseUrl || window.location.origin;
  return `${base}/a/${id}`;
}

export function Final({ status }: { status: Status | null }) {
  const { draft, update, go, reset } = useStore();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const agreement = useMemo<Agreement | null>(() => {
    const { terms, consents, parties } = draft;
    if (!terms || !consents.employer || !consents.worker) return null;
    const { hash, id } = computeAgreementHash({ parties, terms, consents });
    const createdAt = [consents.employer.at, consents.worker.at].sort().at(-1)!;
    return {
      id,
      hash,
      createdAt,
      parties,
      terms,
      missing_questions: draft.missing_questions,
      transcript: draft.transcript,
      consents,
      sample: draft.sample,
    };
  }, [draft]);

  async function save(a: Agreement) {
    setSaving(true);
    setSaveError(null);
    try {
      const r = await postJSON<{ id: string; hash: string }>("/api/agreements", a);
      update((d) => ({ ...d, final: { id: r.id, hash: r.hash } }));
    } catch (e) {
      setSaveError((e as Error).message || "Couldn't save the agreement.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (agreement && draft.final?.hash !== agreement.hash && !saving && !saveError) void save(agreement);
  }, [agreement?.hash]);

  if (!agreement) {
    return (
      <div className="space-y-4">
        <p className="text-lg">Both people need to say yes first.</p>
        <Button onClick={() => go("consent")}>← Say yes</Button>
      </div>
    );
  }

  const saved = draft.final?.hash === agreement.hash;
  const link = publicLink(status, agreement.id);

  const waButton = (who: Speaker) => {
    const p = agreement.parties[who];
    const href = waLink(p.phone, waSummary(agreement, p.lang, link));
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#1f8f4e] px-5 text-lg font-semibold text-white hover:bg-[#187a42] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
        aria-label={`Send to ${who} ${p.name} on WhatsApp, in ${langInfo(p.lang).english}`}
      >
        <span aria-hidden="true">💬</span>
        <span>
          Send to {who === "employer" ? "employer" : "worker"} on WhatsApp
          <span className="block text-sm font-normal opacity-90">
            {p.name} · <span lang={htmlLang(p.lang)}>{langInfo(p.lang).native}</span>
          </span>
        </span>
      </a>
    );
  };

  return (
    <div className="space-y-6">
      <div className="no-print space-y-2 text-center">
        <div className="text-5xl" aria-hidden="true">
          🤝
        </div>
        <h1 className="text-4xl font-extrabold text-teal-900">Baat pakki!</h1>
        <p className="text-lg text-muted">
          <span lang={htmlLang(agreement.parties.worker.lang)}>{t("agreed", agreement.parties.worker.lang)}</span> · Agreement{" "}
          <strong className="font-mono text-ink">#{agreement.id}</strong>
        </p>
        <div aria-live="polite" className="min-h-7">
          {saving && <Spinner label="Saving…" />}
          {saved && !saving && <span className="font-semibold text-emerald-700">✓ Saved</span>}
        </div>
        {saveError && (
          <ErrorBox>
            {saveError}{" "}
            <button type="button" className="font-semibold underline" onClick={() => void save(agreement)}>
              Try again
            </button>
          </ErrorBox>
        )}
      </div>

      <div className="no-print grid gap-3 sm:grid-cols-2">
        {waButton("worker")}
        {waButton("employer")}
        <Button size="lg" variant="secondary" onClick={() => window.print()} aria-label="Save as PDF or print">
          🖨️ Save as PDF
        </Button>
        <Button
          size="lg"
          variant="secondary"
          disabled={!saved}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              window.open(link, "_blank", "noopener");
            }
          }}
          aria-label="Copy the link to the public agreement page"
        >
          🔗 {copied ? "Link copied!" : "Copy agreement link"}
        </Button>
      </div>
      {saved && (
        <p className="no-print text-center">
          <a className="text-teal-900 underline underline-offset-4" href={`/a/${agreement.id}`} target="_blank" rel="noopener">
            Open the shareable page ({link.replace(/^https?:\/\//, "")})
          </a>
        </p>
      )}
      {!agreement.parties.worker.phone && !agreement.parties.employer.phone && (
        <Note tone="info">No phone numbers were added, so WhatsApp will ask you to choose the contact.</Note>
      )}

      <AgreementDocument agreement={agreement} />

      <div className="no-print flex flex-col-reverse gap-3 border-t border-stone-200 pt-4 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={() => go("consent")}>
          ← Back
        </Button>
        <Button size="lg" onClick={() => reset()} aria-label="Start a new agreement">
          + New agreement
        </Button>
      </div>
    </div>
  );
}
