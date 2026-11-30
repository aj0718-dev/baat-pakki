import { createApp } from "./app.js";
import { config, publicStatus } from "./config.js";
import { storage } from "./storage.js";

const port = config.port();
const app = createApp();

await storage.init().catch((e) => console.error("Could not create the data file:", e));

app.listen(port, "0.0.0.0", () => {
  const s = publicStatus();
  console.log(`Baat Pakki running on http://localhost:${port}`);
  console.log(`  Voice in: ${s.stt} · Voice out: ${s.tts} · AI: ${s.ai}${s.aiModel ? ` (${s.aiModel})` : ""}`);
  if (s.ai === "sample") console.log("  Sample mode: AI key not set — using a scripted conversation.");
});
