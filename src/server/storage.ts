// Tiny JSON-file store: /app/data/agreements.json (or $DATA_DIR/agreements.json).
// Writes are serialised and atomic (write temp file, then rename).
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";

type Stored = { id: string; createdAt: string; [k: string]: unknown };

function dataFile() {
  const dir = config.dataDir() || path.resolve(process.cwd(), "data");
  return path.join(dir, "agreements.json");
}

let queue: Promise<unknown> = Promise.resolve();
function serialised<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<Stored[]> {
  const file = dataFile();
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === "ENOENT") {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, "[]\n", "utf8");
      return [];
    }
    if (e instanceof SyntaxError) {
      // Corrupt file: keep a backup and start fresh rather than crash.
      await fs.copyFile(file, `${file}.corrupt-${Date.now()}`).catch(() => undefined);
      return [];
    }
    throw e;
  }
}

async function writeAll(items: Stored[]) {
  const file = dataFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(items, null, 1), "utf8");
  await fs.rename(tmp, file);
}

export const storage = {
  /** Ensure the data file exists (called at startup). */
  init: () => serialised(readAll).then(() => undefined),
  list: () => serialised(readAll),
  get: async (id: string) => (await serialised(readAll)).find((a) => a.id === id) ?? null,
  save: (item: Stored) =>
    serialised(async () => {
      const all = await readAll();
      const i = all.findIndex((a) => a.id === item.id);
      if (i >= 0) all[i] = item;
      else all.unshift(item);
      await writeAll(all);
      return item;
    }),
};
