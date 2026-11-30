import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/server/app";
import { computeAgreementHash } from "../src/shared/hash";
import { sampleAgreement } from "./helpers";

const KEYS = ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GEMINI_MODEL", "SARVAM_API_KEY", "LLM_PROVIDER", "VOICE_PROVIDER", "PUBLIC_BASE_URL"];
let server: Server;
let base = "";
let dataDir = "";

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "baatpakki-test-"));
  process.env.DATA_DIR = dataDir;
  process.env.CLIENT_DIR = path.join(dataDir, "no-client"); // API only
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server?.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

beforeEach(() => {
  for (const k of KEYS) delete process.env[k];
});

const post = (url: string, body: unknown, headers: Record<string, string> = { "Content-Type": "application/json" }) =>
  fetch(base + url, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("health and status", () => {
  it("GET /api/health is ok", async () => {
    const r = await fetch(`${base}/api/health`);
    expect(r.status).toBe(200);
    expect((await r.json()).ok).toBe(true);
  });

  it("GET /api/status reports Sample mode and browser speech with no keys", async () => {
    const s = await (await fetch(`${base}/api/status`)).json();
    expect(s).toMatchObject({ stt: "browser", tts: "browser", ai: "sample", aiModel: null });
  });

  it("GET /api/status picks providers from keys but never returns the keys", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-SECRET-1";
    process.env.SARVAM_API_KEY = "sarvam-test-SECRET-2";
    const raw = await (await fetch(`${base}/api/status`)).text();
    expect(JSON.parse(raw)).toMatchObject({ stt: "sarvam", tts: "sarvam", ai: "anthropic", aiModel: "claude-sonnet-5-5" });
    expect(raw).not.toContain("SECRET");
  });

  it("uses Gemini for AI and voice in when only a Gemini key is set (voice out stays in the browser), without leaking the key", async () => {
    process.env.GEMINI_API_KEY = "AQ.test-SECRET-3";
    const raw = await (await fetch(`${base}/api/status`)).text();
    expect(JSON.parse(raw)).toMatchObject({ ai: "gemini", aiModel: "gemini-3.5-flash-lite", stt: "gemini", tts: "browser" });
    expect(raw).not.toContain("SECRET");
  });

  it("voice in prefers Sarvam over Gemini; VOICE_PROVIDER can force gemini or browser", async () => {
    process.env.GEMINI_API_KEY = "g";
    process.env.SARVAM_API_KEY = "s";
    expect((await (await fetch(`${base}/api/status`)).json())).toMatchObject({ stt: "sarvam", tts: "sarvam" });
    process.env.VOICE_PROVIDER = "gemini";
    expect((await (await fetch(`${base}/api/status`)).json())).toMatchObject({ stt: "gemini", tts: "sarvam" });
    process.env.VOICE_PROVIDER = "browser";
    expect((await (await fetch(`${base}/api/status`)).json())).toMatchObject({ stt: "browser", tts: "browser" });
  });

  it("/api/stt says 'key not set' when voice in is the browser", async () => {
    process.env.GEMINI_API_KEY = "g";
    process.env.VOICE_PROVIDER = "browser";
    const r = await post("/api/stt?lang=hi-IN", "x".repeat(2000), { "Content-Type": "audio/webm" });
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("key_not_set");
  });

  it("treats .env.example placeholder values as unset", async () => {
    process.env.ANTHROPIC_API_KEY = "your-anthropic-api-key";
    process.env.SARVAM_API_KEY = "your-sarvam-api-key";
    process.env.GEMINI_API_KEY = "AQ.real-looking-key";
    expect(await (await fetch(`${base}/api/status`)).json()).toMatchObject({ ai: "gemini", stt: "gemini", tts: "browser" });
    process.env.GEMINI_API_KEY = "your-gemini-api-key";
    expect(await (await fetch(`${base}/api/status`)).json()).toMatchObject({ ai: "sample", stt: "browser", tts: "browser" });
  });

  it("auto order is Anthropic, then Gemini, then Sarvam", async () => {
    process.env.GEMINI_API_KEY = "g";
    process.env.SARVAM_API_KEY = "s";
    expect((await (await fetch(`${base}/api/status`)).json()).ai).toBe("gemini");
    process.env.ANTHROPIC_API_KEY = "a";
    expect((await (await fetch(`${base}/api/status`)).json()).ai).toBe("anthropic");
  });

  it("a forced provider without its key falls back to Sample mode", async () => {
    process.env.LLM_PROVIDER = "gemini";
    process.env.SARVAM_API_KEY = "s";
    expect((await (await fetch(`${base}/api/status`)).json()).ai).toBe("sample");
  });

  it("LLM_PROVIDER=sarvam uses Sarvam chat; VOICE_PROVIDER=browser keeps browser speech", async () => {
    process.env.ANTHROPIC_API_KEY = "x";
    process.env.SARVAM_API_KEY = "y";
    process.env.LLM_PROVIDER = "sarvam";
    process.env.VOICE_PROVIDER = "browser";
    const s = await (await fetch(`${base}/api/status`)).json();
    expect(s).toMatchObject({ ai: "sarvam", stt: "browser", tts: "browser", aiModel: "sarvam-105b" });
  });
});

describe("AI and voice routes without keys", () => {
  const parties = { employer: { name: "Priya", lang: "en-IN" }, worker: { name: "Rekha", lang: "hi-IN" } };
  const cases: [string, () => Promise<Response>][] = [
    ["/api/ai/extract", () => post("/api/ai/extract", { parties, transcript: [{ speaker: "employer", lang: "en-IN", text: "Hi", at: "t" }] })],
    ["/api/ai/translate", () => post("/api/ai/translate", { text: "Hello", from: "en-IN", to: ["hi-IN"] })],
    ["/api/ai/gap", () => post("/api/ai/gap", {})],
    ["/api/tts", () => post("/api/tts", { text: "Hello", lang: "hi-IN" })],
    ["/api/stt", () => post("/api/stt?lang=hi-IN", "x".repeat(2000), { "Content-Type": "audio/webm" })],
  ];
  it.each(cases)("%s returns a clear 'key not set' error", async (_name, call) => {
    const r = await call();
    expect(r.status).toBe(503);
    const body = await r.json();
    expect(body.error).toBe("key_not_set");
    expect(body.message).toMatch(/key not set/i);
  });

  it("unknown API routes return JSON 404", async () => {
    const r = await fetch(`${base}/api/nope`);
    expect(r.status).toBe(404);
    expect((await r.json()).error).toBe("not_found");
  });
});

describe("agreements storage", () => {
  it("saves an agreement with a server-computed ID and reads it back", async () => {
    const a = sampleAgreement();
    const r = await post("/api/agreements", { ...a, id: "client-chosen", hash: "fake" });
    expect(r.status).toBe(201);
    const { id, hash } = await r.json();
    expect({ id, hash }).toEqual(computeAgreementHash(a));

    const got = await (await fetch(`${base}/api/agreements/${id}`)).json();
    expect(got.terms).toEqual(a.terms);
    expect(got.consents.worker.audioB64).toBe("BBBB");

    const list = await (await fetch(`${base}/api/agreements`)).json();
    expect(list.agreements[0]).toMatchObject({ id, employer: "Priya", worker: "Rekha" });
    expect(fs.existsSync(path.join(dataDir, "agreements.json"))).toBe(true);
  });

  it("refuses to save without both spoken yeses", async () => {
    const a = sampleAgreement();
    delete a.consents.worker;
    const r = await post("/api/agreements", a);
    expect(r.status).toBe(400);
  });

  it("rejects invalid bodies and unknown IDs", async () => {
    expect((await post("/api/agreements", { nope: 1 })).status).toBe(400);
    expect((await fetch(`${base}/api/agreements/zzzzzzzz`)).status).toBe(404);
    expect((await fetch(`${base}/api/agreements/0000000a`)).status).toBe(404);
  });
});
