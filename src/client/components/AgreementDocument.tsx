import { formatTime } from "../lib";
import { ConsentAudio } from "../screens/Consent";
import { visibleTerms } from "../screens/ReadBack";
import { t } from "../../shared/i18n";
import { htmlLang, langInfo, partyLangs, type LangCode } from "../../shared/languages";
import type { Agreement, Speaker } from "../../shared/schema";
import { TERM_KEYS, TERM_ICONS, type TermKey } from "../../shared/terms";
import { TermCard } from "./TermCard";

/** The final, read-only agreement: parties, every term in both languages, both spoken yeses, and the ID. */
export function AgreementDocument({
  agreement,
  onlyLang,
  current,
  verified,
}: {
  agreement: Agreement;
  onlyLang?: LangCode;
  current?: TermKey | null;
  verified?: boolean;
}) {
  const { parties, terms, consents } = agreement;
  const langs = onlyLang ? [onlyLang] : partyLangs(parties.employer.lang, parties.worker.lang);
  const notDecided = TERM_KEYS.filter((k) => k !== "other_terms" && terms[k].status !== "agreed");

  const consentRow = (who: Speaker) => {
    const c = consents[who];
    const p = parties[who];
    return (
      <div className="print-card flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
        <div className="flex items-center gap-2 text-lg font-bold">
          <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white">
            ✓
          </span>
          {p.name} <span className="font-normal text-muted">· {who === "employer" ? "Employer" : "Worker"}</span>
        </div>
        {c ? (
          <>
            <div lang={htmlLang(p.lang)} className="text-lg">
              {c.status === "voice_recorded" ? "Voice recorded" : <>“{c.transcript}”</>}
            </div>
            <div className="text-sm text-muted">Said yes on {formatTime(c.at)}</div>
            <div className="no-print">
              <ConsentAudio consent={c} label={`Play ${p.name}'s spoken yes`} />
            </div>
          </>
        ) : (
          <div className="text-muted">No consent recorded.</div>
        )}
      </div>
    );
  };

  return (
    <article className="space-y-6" aria-label="Agreement">
      <header className="print-card rounded-3xl border-2 border-teal-800 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold uppercase tracking-wide text-teal-800">Baat Pakki · Jo bola, wahi likha</div>
            <h2 className="text-2xl font-extrabold">
              Work agreement
              {langs.filter((l) => l !== "en-IN").map((l) => (
                <span key={l} lang={htmlLang(l)} className="font-bold text-muted">
                  {" "}
                  / {t("agreement", l)}
                </span>
              ))}
            </h2>
            <div className="text-muted">{formatTime(agreement.createdAt)}</div>
          </div>
          <div className="text-right">
            <div className="text-sm text-muted">Agreement ID</div>
            <div className="font-mono text-2xl font-bold tracking-wider text-teal-900">#{agreement.id}</div>
            {verified !== undefined && (
              <div className={`text-sm font-semibold ${verified ? "text-emerald-700" : "text-red-700"}`}>
                {verified ? "✓ Unchanged since both said yes" : "⚠ Does not match — may have been changed"}
              </div>
            )}
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(["employer", "worker"] as const).map((who) => (
            <div key={who} className="rounded-2xl bg-paper px-4 py-3">
              <div className="text-sm text-muted">
                {who === "employer" ? "Employer" : "Worker"}
                {parties[who].lang !== "en-IN" && <span lang={htmlLang(parties[who].lang)}> / {t(who, parties[who].lang)}</span>}
              </div>
              <div className="text-xl font-bold">{parties[who].name}</div>
              <div className="text-sm text-muted">Speaks {langInfo(parties[who].lang).native}</div>
            </div>
          ))}
        </div>
        {agreement.sample && (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Made in Sample mode (no AI key): the terms come from the scripted sample conversation.
          </p>
        )}
      </header>

      <section className="space-y-3" aria-label="Terms">
        {visibleTerms(terms).map((k) => (
          <TermCard key={k} termKey={k} term={terms[k]} parties={parties} onlyLang={onlyLang} highlight={current === k} />
        ))}
        {notDecided.length > 0 && (
          <p className="rounded-xl bg-amber-50 px-4 py-2 text-amber-950">
            Not decided: {notDecided.map((k) => TERM_ICONS[k]).join(" ")} — talk about these and make a new agreement if needed.
          </p>
        )}
      </section>

      <section className="space-y-3" aria-label="Spoken consent">
        <h3 className="text-xl font-bold">Both said yes</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {consentRow("employer")}
          {consentRow("worker")}
        </div>
      </section>

      <footer className="text-sm text-muted">
        The Agreement ID is made from the names, every term and the two “yes” times (SHA-256). If anything is changed later, the ID
        no longer matches. Full hash: <span className="break-all font-mono">{agreement.hash}</span>
      </footer>
    </article>
  );
}
