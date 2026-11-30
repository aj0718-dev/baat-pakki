import { t, termLabel } from "../../shared/i18n";
import { htmlLang, langInfo, partyLangs, type LangCode } from "../../shared/languages";
import type { Parties, Term } from "../../shared/schema";
import { TERM_ICONS, type TermKey } from "../../shared/terms";

/** What a term says in a language, including the "Not decided yet" wording. */
export function termText(key: TermKey, term: Term, lang: LangCode): string {
  if (term.status === "missing") return key === "other_terms" ? t("nothingElse", lang) : t("notDecided", lang);
  return term.text[lang] || term.text[Object.keys(term.text)[0] as LangCode] || "";
}

export function TermCard({
  termKey,
  term,
  parties,
  highlight,
  justUpdated,
  onlyLang,
}: {
  termKey: TermKey;
  term: Term;
  parties: Parties;
  highlight?: boolean;
  justUpdated?: boolean;
  onlyLang?: LangCode;
}) {
  const langs = onlyLang ? [onlyLang] : partyLangs(parties.employer.lang, parties.worker.lang);
  const optionalEmpty = termKey === "other_terms" && term.status === "missing";
  const tone = optionalEmpty
    ? "border-stone-200 bg-stone-50"
    : term.status === "agreed"
      ? justUpdated
        ? "border-emerald-500 bg-emerald-50"
        : "border-emerald-200 bg-white"
      : "border-amber-400 bg-amber-50";
  const ring = highlight ? "ring-4 ring-teal-500 ring-offset-2 ring-offset-paper scale-[1.01]" : "";

  const pill =
    optionalEmpty ? null : term.status === "agreed" ? (
      <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-900">✓ Agreed</span>
    ) : term.status === "unclear" ? (
      <span className="rounded-full bg-amber-200 px-3 py-1 text-sm font-semibold text-amber-950">? Not clear yet</span>
    ) : (
      <span className="rounded-full bg-amber-200 px-3 py-1 text-sm font-semibold text-amber-950">Not decided yet</span>
    );

  return (
    <article
      className={`print-card rounded-3xl border-2 p-4 shadow-sm transition-all duration-300 sm:p-5 ${tone} ${ring}`}
      aria-label={`${termLabel(termKey, "en-IN")}: ${term.status === "agreed" ? "agreed" : term.status === "unclear" ? "not clear yet" : "not decided yet"}`}
      aria-current={highlight ? "true" : undefined}
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-800/10 text-2xl font-bold text-teal-900"
          >
            {TERM_ICONS[termKey]}
          </span>
          <h3 className="text-xl font-bold leading-tight">
            {termLabel(termKey, langs[0])}
            {langs[1] && termLabel(termKey, langs[1]) !== termLabel(termKey, langs[0]) && (
              <span lang={htmlLang(langs[1])} className="font-semibold text-muted">
                {" "}
                / {termLabel(termKey, langs[1])}
              </span>
            )}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {term.source === "gap_answer" && term.status === "agreed" && (
            <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-900">from answer</span>
          )}
          {pill}
        </div>
      </header>
      <div className={`grid gap-3 ${langs.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {langs.map((l) => (
          <div key={l} className="rounded-2xl bg-white/70 px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted">{langInfo(l).native}</div>
            <p
              lang={htmlLang(l)}
              className={`text-xl leading-relaxed ${optionalEmpty ? "text-muted" : term.status === "missing" ? "italic text-amber-900" : "text-ink"}`}
            >
              {termText(termKey, term, l)}
            </p>
          </div>
        ))}
      </div>
    </article>
  );
}
