// Lets the AI see the page: a screenshot of a preview, taken with headless Chrome on this
// computer (CPU only, no graphics card), returned as a data URL for AIs that take pictures.
// Turn it off with SPROUT_SIGHT=off. If Chrome isn't there, Sprout carries on without a picture.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const CANDIDATES = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
let found; // undefined: not looked yet; null: none

function run(cmd, args, ms) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: ms, env: { ...process.env, HOME: process.env.HOME || tmpdir() } }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
  });
}

async function chrome() {
  if (found !== undefined) return found;
  found = null;
  for (const c of CANDIDATES) {
    try {
      await run(c, ["--version"], 5000);
      found = c;
      break;
    } catch {}
  }
  return found;
}

// url: a page on this Sprout (a preview). Returns "data:image/png;base64,..." or null.
export async function screenshot(url, { width = 1100, height = 1700 } = {}) {
  if (process.env.SPROUT_SIGHT === "off") return null;
  const bin = await chrome();
  if (!bin) return null;
  const dir = await mkdtemp(path.join(tmpdir(), "sprout-sight-"));
  const out = path.join(dir, "shot.png");
  try {
    await run(
      bin,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--hide-scrollbars",
        "--no-first-run",
        "--disable-extensions",
        `--user-data-dir=${path.join(dir, "profile")}`,
        `--window-size=${width},${height}`,
        "--virtual-time-budget=3000",
        `--screenshot=${out}`,
        url,
      ],
      30_000,
    );
    const png = await readFile(out);
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
