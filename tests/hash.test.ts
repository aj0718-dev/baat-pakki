import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalJson, computeAgreementHash } from "../src/shared/hash";
import { sha256Hex } from "../src/shared/sha256";
import { sampleAgreement } from "./helpers";

const nodeSha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

describe("sha256Hex", () => {
  it("matches the standard test vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("matches Node's crypto for padding boundaries, Unicode and long input", () => {
    const inputs = [
      "a".repeat(55),
      "a".repeat(56),
      "a".repeat(63),
      "a".repeat(64),
      "a".repeat(65),
      "हाँ, मंज़ूर है — ₹9,000 per month 🤝",
      "ಹೌದು ஆமாம் అవును হ্যাঁ",
      "x".repeat(10_000),
    ];
    for (const s of inputs) expect(sha256Hex(s), s.slice(0, 20)).toBe(nodeSha(s));
  });
});

describe("canonicalJson", () => {
  it("is independent of key order", () => {
    expect(canonicalJson({ b: 1, a: { d: [1, 2], c: "x" } })).toBe(canonicalJson({ a: { c: "x", d: [1, 2] }, b: 1 }));
  });
  it("drops undefined keys", () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });
});

describe("Agreement ID / hash", () => {
  it("is stable for the same agreement, regardless of key order", () => {
    const a = sampleAgreement();
    const reordered = JSON.parse(JSON.stringify({ consents: a.consents, terms: a.terms, parties: a.parties }));
    expect(computeAgreementHash(a)).toEqual(computeAgreementHash(reordered));
  });

  it("gives an 8-character hex ID that is the prefix of the full hash", () => {
    const { id, hash } = computeAgreementHash(sampleAgreement());
    expect(id).toMatch(/^[0-9a-f]{8}$/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash.startsWith(id)).toBe(true);
  });

  it("changes when a term changes", () => {
    const a = sampleAgreement();
    const b = sampleAgreement();
    b.terms.monthly_pay.text["en-IN"] = "₹10,000 per month.";
    expect(computeAgreementHash(a).hash).not.toBe(computeAgreementHash(b).hash);
  });

  it("changes when a consent time changes", () => {
    const a = sampleAgreement();
    const b = sampleAgreement();
    b.consents.worker!.at = "2026-11-30T10:00:06.000Z";
    expect(computeAgreementHash(a).hash).not.toBe(computeAgreementHash(b).hash);
  });

  it("does not change with the audio or the optional phone number", () => {
    const a = sampleAgreement();
    const b = sampleAgreement();
    b.consents.worker!.audioB64 = "different";
    b.parties.worker.phone = "9876543210";
    expect(computeAgreementHash(a).hash).toBe(computeAgreementHash(b).hash);
  });
});
