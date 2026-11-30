import fs from "node:fs";
import { createApp } from "./app.js";

// Local runs (`npm start` / `npm run dev`) read ./.env if present. Real environment variables win.
// In Docker there is no .env inside the image; compose passes variables via `environment:`.
if (fs.existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch (e) {
    console.warn("Could not read .env:", (e as Error).message);
  }
}
import { config, publicStatus } from "./config.js";
import { storage } from "./storage.js";

const port = config.port();
const app = createApp();

await storage.init().catch((e) => console.error("Could not create the data file:", e));

const server = app.listen(port, "0.0.0.0", () => {
  const s = publicStatus();
  console.log(`Baat Pakki running on http://localhost:${port}`);
  console.log(`  Voice in: ${s.stt} · Voice out: ${s.tts} · AI: ${s.ai}${s.aiModel ? ` (${s.aiModel})` : ""}`);
  if (s.ai === "sample") console.log("  Sample mode: AI key not set — using a scripted conversation.");
});

// Node as PID 1 in a container ignores SIGTERM by default; shut down promptly so
// `docker compose down` and platform redeploys don't wait out the 10 s kill timeout.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    console.log(`${signal} received — shutting down.`);
    server.close(() => process.exit(0));
    server.closeAllConnections();
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
