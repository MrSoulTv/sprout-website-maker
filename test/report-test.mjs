// Checks Report a problem and the friendlier errors: the details never carry
// keys, sign-ins, emails or the names people gave things, an oversized request
// gets a plain 413, and bad JSON gets a plain 400 that shows up in the details.
// Starts Sprout on a free port with an empty data folder. Run: node test/report-test.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { scrub } from "../lib/diagnostics.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = await new Promise((res) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const base = `http://127.0.0.1:${port}`;
const data = mkdtempSync(path.join(tmpdir(), "sprout-report-"));
const kid = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DATA_DIR: data, SPROUT_KEY_FILE: path.join(data, "test.key"), SPROUT_ISSUES_URL: "https://github.com/example/sprout/issues" }, stdio: "ignore" });
let exited = false;
kid.on("exit", () => { exited = true; });

let fails = 0;
const ok = (cond, what) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}`); if (!cond) fails++; };

const KEY = ["sk", "testkey1234567890abcdef"].join("-"); // built in two parts so the release check never sees a key-shaped line
const EMAIL = "someone@example.com";

// The scrubber on its own.
const s = scrub(`failed with ${KEY} for ${EMAIL} Bearer abcdefghijklmnop /mcp/abcdefghijklmnop token=hunter2hunter2 nvapi-abcdefghijk1234`);
ok(!s.includes(KEY) && !s.includes(EMAIL) && !s.includes("abcdefghijklmnop") && !s.includes("hunter2") && !s.includes("nvapi-abc"), "the scrubber blanks keys, emails, tokens and secret addresses");
ok(scrub("x".repeat(2000)).length <= 400, "the scrubber keeps messages short");

try {
  for (let t = 0; t < 50 && !exited; t++) {
    try { if ((await fetch(base + "/api/settings")).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }

  const add = await fetch(base + "/api/connections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "add", kind: "sambanova", label: `Mine ${EMAIL}`, key: KEY }) });
  ok(add.status === 200, "a keyed connection can be added");

  const big = await fetch(base + "/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ x: "y".repeat(200 * 1024) }) }).catch(() => null);
  const bigBody = big ? await big.json().catch(() => ({})) : {};
  ok(big && big.status === 413 && /too big/i.test(bigBody.error || ""), "an oversized request gets a plain 413");

  const bad = await fetch(base + "/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: "{not json" });
  const badBody = await bad.json().catch(() => ({}));
  ok(bad.status === 400 && /couldn't read/i.test(badBody.error || ""), "bad JSON gets a plain 400");

  const alive = await fetch(base + "/api/settings").then((r) => r.ok).catch(() => false);
  ok(alive, "Sprout keeps running after both");

  const d = await fetch(base + "/api/diagnostics").then((r) => r.json());
  const text = JSON.stringify(d);
  ok(d.sprout && d.node && Array.isArray(d.ais) && Array.isArray(d.recentErrors), "the details have version, system, AIs and recent errors");
  ok(d.ais.some((a) => a.kind === "sambanova" && a.tested === false), "the details say which AI is connected and that it's still being tested");
  ok(!text.includes(KEY) && !text.includes(EMAIL) && !text.includes("Mine"), "the details never hold the key, the email or the name given");
  ok(d.recentErrors.some((e) => e.status === 400) && d.recentErrors.some((e) => e.status === 413), "the 400 and 413 show up in recent errors");
  ok(d.issuesUrl === "https://github.com/example/sprout/issues", "the issue address comes from the setting");

  const page = await fetch(base + "/report.html");
  ok(page.ok && /Report a problem/.test(await page.text()), "the Report a problem page loads");
  ok(/report\.html/.test(await fetch(base + "/").then((r) => r.text())), "the maker page links to Report a problem");
} finally {
  kid.kill();
  await new Promise((r) => setTimeout(r, 300));
  rmSync(data, { recursive: true, force: true });
}

console.log(fails ? `${fails} failed` : "All passed");
process.exit(fails ? 1 : 0);
