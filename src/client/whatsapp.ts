import { termText } from "./components/TermCard";
import { visibleTerms } from "./screens/ReadBack";
import { t, termLabel } from "../shared/i18n";
import type { LangCode } from "../shared/languages";
import type { Agreement } from "../shared/schema";
import { TERM_ICONS } from "../shared/terms";

/** Indian mobile numbers: 10 digits -> prefix 91. Empty -> WhatsApp lets you pick a contact. */
export function waPhone(raw?: string): string {
  const d = (raw ?? "").replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `91${d.slice(1)}`;
  return d;
}

/** Short summary in one person's language, with a link to the full agreement and voice record. */
export function waSummary(a: Pick<Agreement, "id" | "parties" | "terms">, lang: LangCode, link: string): string {
  return [
    `✅ ${t("agreement", lang)} #${a.id}`,
    `${a.parties.employer.name} (${t("employer", lang)}) — ${a.parties.worker.name} (${t("worker", lang)})`,
    "",
    ...visibleTerms(a.terms).map((k) => `${TERM_ICONS[k]} ${termLabel(k, lang)}: ${termText(k, a.terms[k], lang)}`),
    "",
    `${t("seeFull", lang)}: ${link}`,
    `— ${t("madeWith", lang)}`,
  ].join("\n");
}

export const waLink = (phone: string | undefined, text: string) => `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`;
