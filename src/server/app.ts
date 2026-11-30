import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { publicStatus } from "./config.js";
import { HttpError } from "./errors.js";
import { storage } from "./storage.js";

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
