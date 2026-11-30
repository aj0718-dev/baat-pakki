import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import { z } from "zod";
import path from "node:path";
import { publicStatus, sttProvider } from "./config.js";
import { HttpError, keyNotSet } from "./errors.js";
import { geminiTranscribe } from "./gemini.js";
import { storage } from "./storage.js";
import { sarvamSpeak, sarvamTranscribe } from "./sarvam.js";
import { isLang, partyLangs, type LangCode } from "../shared/languages.js";
import {
  AgreementSchema,
  aiAgreementSchema,
  aiTranslationSchema,
  LangCodeSchema,
  LangTextSchema,
  SpeakerSchema,
  TermKeySchema,
  TermsSchema,
  TurnSchema,
  type AiAgreement,
} from "../shared/schema.js";
import { TERM_KEYS } from "../shared/terms.js";
import { computeAgreementHash } from "../shared/hash.js";
import { generateJSON, requireAi } from "./llm.js";
import { AGREEMENT_SYSTEM, extractPrompt, gapPrompt, TRANSLATE_SYSTEM, translatePrompt } from "./prompts.js";

function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const r = schema.safeParse(body);
  if (!r.success) throw new HttpError(400, "bad_request", `Invalid request: ${z.prettifyError(r.error).slice(0, 300)}`);
  return r.data;
}

/** Normalise AI output: only our languages, empty text for missing terms, questions only for open terms. */
function cleanAi(ai: AiAgreement, langs: LangCode[]): AiAgreement {
  const terms = {} as AiAgreement["terms"];
  for (const k of TERM_KEYS) {
    const t = ai.terms[k];
    const text = Object.fromEntries(langs.map((l) => [l, t.status === "missing" ? "" : (t.text[l] ?? "").trim()]));
    terms[k] = { status: t.status, text };
  }
  const missing_questions = ai.missing_questions
    .filter((q) => terms[q.term].status !== "agreed")
    .map((q) => ({ term: q.term, question: Object.fromEntries(langs.map((l) => [l, (q.question[l] ?? "").trim()])) }));
  return { terms, missing_questions };
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  app.get("/api/status", (_req, res) => {
    res.json(publicStatus());
  });

  // ---- Voice in: audio body -> Sarvam or Gemini speech-to-text ----
  app.post("/api/stt", express.raw({ type: () => true, limit: "10mb" }), async (req, res) => {
    const provider = sttProvider();
    if (provider === "browser") throw keyNotSet("Server speech-to-text", "SARVAM_API_KEY or GEMINI_API_KEY");
    const lang = String(req.query.lang ?? "");
    if (!isLang(lang)) throw new HttpError(400, "bad_request", "Unknown language.");
    const audio = req.body as Buffer;
    if (!Buffer.isBuffer(audio) || audio.length < 500) throw new HttpError(400, "bad_request", "No audio received. Please record again.");
    const mime = String(req.headers["content-type"] ?? "audio/webm");
    const transcript =
      provider === "gemini" ? await geminiTranscribe(audio, mime, lang) : await sarvamTranscribe(audio, mime, lang);
    res.json({ transcript });
  });

  // ---- Voice out: text -> Sarvam text-to-speech ----
  app.post("/api/tts", async (req, res) => {
    const { text, lang } = (req.body ?? {}) as { text?: unknown; lang?: unknown };
    if (!isLang(lang)) throw new HttpError(400, "bad_request", "Unknown language.");
    if (typeof text !== "string" || !text.trim()) throw new HttpError(400, "bad_request", "Nothing to read.");
    res.json(await sarvamSpeak(text.trim(), lang));
  });

  // ---- AI: translate one turn ----
  app.post("/api/ai/translate", async (req, res) => {
    requireAi();
    const body = parseBody(
      z.object({ text: z.string().trim().min(1).max(4000), from: LangCodeSchema, to: z.array(LangCodeSchema).min(1).max(6) }),
      req.body,
    );
    const to = [...new Set(body.to)].filter((l) => l !== body.from);
    if (!to.length) return void res.json({ translation: {} });
    const out = await generateJSON(aiTranslationSchema(to), TRANSLATE_SYSTEM, translatePrompt(body.text, body.from, to), "low");
    res.json({ translation: out.translation });
  });

  // ---- AI: conversation -> agreement terms + questions ----
  app.post("/api/ai/extract", async (req, res) => {
    requireAi();
    const body = parseBody(
      z.object({ parties: AgreementSchema.shape.parties, transcript: z.array(TurnSchema).min(1).max(100) }),
      req.body,
    );
    const langs = partyLangs(body.parties.employer.lang, body.parties.worker.lang);
    const out = await generateJSON(aiAgreementSchema(langs), AGREEMENT_SYSTEM, extractPrompt(body.parties, body.transcript, langs), "medium");
    res.json(cleanAi(out as AiAgreement, langs));
  });

  // ---- AI: gap answer -> updated agreement ----
  app.post("/api/ai/gap", async (req, res) => {
    requireAi();
    const body = parseBody(
      z.object({
        parties: AgreementSchema.shape.parties,
        terms: TermsSchema,
        term: TermKeySchema,
        question: LangTextSchema,
        answer: z.object({ speaker: SpeakerSchema, lang: LangCodeSchema, text: z.string().trim().min(1).max(2000) }),
      }),
      req.body,
    );
    const langs = partyLangs(body.parties.employer.lang, body.parties.worker.lang);
    const prompt = gapPrompt(body.parties, body.terms, body.term, body.question, body.answer, langs);
    const out = await generateJSON(aiAgreementSchema(langs), AGREEMENT_SYSTEM, prompt, "medium");
    res.json(cleanAi(out as AiAgreement, langs));
  });

  app.get("/api/agreements", async (_req, res) => {
    const all = await storage.list();
    res.json({
      agreements: all.map((a) => {
        const p = (a.parties ?? {}) as { employer?: { name?: string; lang?: string }; worker?: { name?: string; lang?: string } };
        return {
          id: a.id,
          createdAt: a.createdAt,
          employer: p.employer?.name ?? "Employer",
          worker: p.worker?.name ?? "Worker",
          langs: [p.employer?.lang, p.worker?.lang].filter(Boolean),
        };
      }),
    });
  });

  // ---- Save a final agreement (server recomputes the hash; the client can't choose the ID) ----
  app.post("/api/agreements", async (req, res) => {
    const body = parseBody(AgreementSchema.extend({ id: z.string().max(64).optional(), hash: z.string().max(128).optional() }), req.body);
    if (!body.consents.employer || !body.consents.worker)
      throw new HttpError(400, "bad_request", "Both people must say yes before the agreement is saved.");
    const { hash, id } = computeAgreementHash(body);
    await storage.save({ ...body, id, hash });
    res.status(201).json({ id, hash });
  });

  app.get("/api/agreements/:id", async (req, res) => {
    const id = String(req.params.id).toLowerCase();
    if (!/^[a-f0-9]{8}$/.test(id)) throw new HttpError(404, "not_found", "No agreement with that ID.");
    const found = await storage.get(id);
    if (!found) throw new HttpError(404, "not_found", "No agreement with that ID.");
    res.json(found);
  });

  app.use("/api", (_req, _res, next) => next(new HttpError(404, "not_found", "No such API route.")));

  // Serve the built frontend (production / Docker). In dev, Vite serves it instead.
  const clientDir = process.env.CLIENT_DIR || path.resolve(process.cwd(), "dist/client");
  if (fs.existsSync(path.join(clientDir, "index.html"))) {
    app.use(express.static(clientDir, { index: false, maxAge: "1h" }));
    // SPA fallback: any other GET (e.g. /a/:id) gets index.html
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      res.sendFile(path.join(clientDir, "index.html"));
    });
  }

  // Error handler: never leak stack traces or secrets.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.code, message: err.message });
      return;
    }
    const anyErr = err as { type?: string; status?: number };
    if (anyErr?.type === "entity.too.large") {
      res.status(413).json({ error: "bad_request", message: "That upload is too large." });
      return;
    }
    if (anyErr?.type === "entity.parse.failed") {
      res.status(400).json({ error: "bad_request", message: "Invalid JSON body." });
      return;
    }
    console.error("[error]", err);
    res.status(500).json({ error: "internal", message: "Something went wrong on the server. Please try again." });
  });

  return app;
}
