// Checks the in-browser AI path (Puter) without Puter: a stand-in "page" asks
// Sprout for work and answers it, the way public/puter-bridge.js does.
// Starts Sprout on a free port with an empty data folder. Run: node test/browser-ai-test.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = await new Promise((res) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const base = `http://127.0.0.1:${port}`;
const data = mkdtempSync(path.join(tmpdir(), "sprout-browserai-"));
const kid = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DATA_DIR: data, SPROUT_KEY_FILE: path.join(data, "test.key") }, stdio: "ignore" });
let exited = false;
kid.on("exit", () => { exited = true; });

let fails = 0;
const ok = (cond, what) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}`); if (!cond) fails++; };
const post = (p, body) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));

const PAGE = JSON.stringify({ title: "Dog walks", blocks: [{ type: "Hero", title: "Happy dogs, every day", body: "Friendly walks around the neighbourhood." }, { type: "Text", title: "Prices", body: "A 30 minute walk is $20." }] });

try {
  for (let t = 0; t < 50 && !exited; t++) {
    try { if ((await fetch(base + "/api/settings")).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }

  ok((await fetch(base + "/api/browser-ai/next")).status === 404, "no work is handed out before Puter is connected");
  const plain = await fetch(base + "/");
  ok(!/js\.puter\.com/.test(plain.headers.get("content-security-policy") || ""), "pages stay strict without Puter");

  const add = await post("/api/connections", { action: "add", kind: "puter", label: "Puter" });
  ok(add.status === 200 && add.item?.id, "a Puter connection can be added");
  await post("/api/connections", { action: "pick", slot: "main", id: add.item.id });
  const csp = (await fetch(base + "/")).headers.get("content-security-policy") || "";
  ok(/script-src 'self' https:\/\/js\.puter\.com/.test(csp), "the maker page may load Puter once it's connected");
  ok(!/js\.puter\.com/.test((await fetch(base + "/try/")).headers.get("content-security-policy") || ""), "the try page never loads Puter");

  // No page open: a clear message, not a long wait.
  const t0 = Date.now();
  const closed = await post("/api/prompt", { prompt: "A page for my dog-walking business" });
  ok(closed.status === 502 && /keep Sprout's page open/i.test(closed.main?.error || "") && Date.now() - t0 < 5000, "with no page open it says to open Sprout's page");

  // A stand-in page answers the next job.
  let seen = null;
  const page = (async () => {
    for (let i = 0; i < 6; i++) {
      const job = await fetch(base + "/api/browser-ai/next").then((r) => r.json());
      if (!job.id) continue;
      seen = job;
      await post("/api/browser-ai/answer", { id: job.id, text: PAGE });
      return;
    }
  })();
  await new Promise((r) => setTimeout(r, 300)); // the page asks first, as a real one would
  const made = await post("/api/prompt", { prompt: "A page for my dog-walking business" });
  await page;
  ok(seen && Array.isArray(seen.messages) && seen.messages.some((m) => m.role === "system"), "the page gets Sprout's instructions to pass to Puter");
  ok(seen?.model === "gpt-6-luna", "the page is told which model to ask for");
  ok(made.status === 200 && made.main?.slug, `the answer becomes a draft${made.main?.error ? " (" + made.main.error + ")" : ""}`);

  // An error from Puter comes back as a plain message.
  const page2 = (async () => {
    const job = await fetch(base + "/api/browser-ai/next").then((r) => r.json());
    if (job.id) await post("/api/browser-ai/answer", { id: job.id, error: "insufficient funds" });
  })();
  await new Promise((r) => setTimeout(r, 300));
  const failed = await post("/api/prompt", { prompt: "Another page" });
  await page2;
  ok(failed.status === 502 && /Puter said: insufficient funds/.test(failed.main?.error || ""), "a Puter error is shown as Puter's own words");
  ok((await post("/api/browser-ai/answer", { id: "nope", text: "x" })).status === 404, "answers for unknown jobs are refused");
} catch (e) {
  ok(false, e.stack || e.message);
} finally {
  kid.kill();
  rmSync(data, { recursive: true, force: true });
}
console.log(fails ? `${fails} failed` : "All passed");
process.exit(fails ? 1 : 0);
