// Agreement ID = first 8 hex chars of SHA-256 over the canonical JSON of the parties, the terms
// and both consent timestamps. Change any of them and the ID changes — that shows it wasn't edited later.
import type { Agreement } from "./schema";
import { sha256Hex } from "./sha256";

/** JSON with object keys sorted at every level, so the same data always gives the same string. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : canonicalJson(v))).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export type HashInput = Pick<Agreement, "parties" | "terms" | "consents">;

export function hashPayload(a: HashInput): string {
  return canonicalJson({
    parties: {
      employer: { name: a.parties.employer.name, lang: a.parties.employer.lang },
      worker: { name: a.parties.worker.name, lang: a.parties.worker.lang },
    },
    terms: a.terms,
    consented_at: { employer: a.consents.employer?.at ?? null, worker: a.consents.worker?.at ?? null },
  });
}

export function computeAgreementHash(a: HashInput): { hash: string; id: string } {
  const hash = sha256Hex(hashPayload(a));
  return { hash, id: hash.slice(0, 8) };
}
