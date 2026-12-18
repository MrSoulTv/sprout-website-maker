// Checks "Download my site": starts Sprout on a spare port with an empty data
// folder, builds a site from every stock template, downloads the zip and makes
// sure the pages work as plain files (no links back to the maker).
// Run: node test/export-test.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import net from "node:net";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// Ask the system for a free port, so the test never talks to a Sprout that is
// already running (and never changes its pages).
const port = await new Promise((res) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const base = `http://127.0.0.1:${port}`;
const data = mkdtempSync(path.join(tmpdir(), "sprout-export-"));
const kid = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DATA_DIR: data, SPROUT_KEY_FILE: path.join(data, "test.key") }, stdio: "ignore" });
let exited = false;
kid.on("exit", () => { exited = true; });

let fails = 0;
const ok = (cond, what) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}`); if (!cond) fails++; };

// Read a zip made by makeZip (local headers, sizes filled in).
function unzip(buf) {
  const out = new Map();
  let i = 0;
  while (buf.readUInt32LE(i) === 0x04034b50) {
    const method = buf.readUInt16LE(i + 8);
    const size = buf.readUInt32LE(i + 18);
    const nameLen = buf.readUInt16LE(i + 26);
    const extra = buf.readUInt16LE(i + 28);
    const name = buf.subarray(i + 30, i + 30 + nameLen).toString("utf8");
    const body = buf.subarray(i + 30 + nameLen + extra, i + 30 + nameLen + extra + size);
    out.set(name, method === 8 ? inflateRawSync(body) : body);
    i += 30 + nameLen + extra + size;
  }
  return out;
}

async function up() {
  for (let t = 0; t < 50 && !exited; t++) {
    try { if ((await fetch(base + "/api/settings")).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Sprout did not start");
}

try {
  await up();
  const empty = await fetch(base + "/api/export");
  ok(empty.status === 400 && /no pages/i.test((await empty.json()).error), "an empty site says to make a page first");

  const { templates } = await (await fetch(base + "/api/templates")).json();
  for (const t of templates) {
    const r = await fetch(base + "/api/templates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: t.id }) });
    if (!r.ok) { ok(false, `${t.id}: template starts`); continue; }
    const z = await fetch(base + "/api/export");
    ok(z.status === 200 && z.headers.get("content-type") === "application/zip", `${t.id}: zip downloads`);
    const files = unzip(Buffer.from(await z.arrayBuffer()));
    const names = [...files.keys()];
    const folder = names[0].split("/")[0];
    ok(files.has(`${folder}/index.html`), `${t.id}: has index.html`);
    ok(files.has(`${folder}/HOW-TO-PUT-IT-ONLINE.txt`), `${t.id}: has the how-to`);
    let bad = [];
    for (const [n, b] of files) {
      if (!n.endsWith(".html")) continue;
      const html = b.toString("utf8");
      if (/class="draftbar"/.test(html)) bad.push(`${n}: draft bar`);
      for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        const u = m[1];
        if (/^(https?:|mailto:|tel:|#|data:)/.test(u)) continue;
        if (u.startsWith("/")) { bad.push(`${n}: ${u}`); continue; }
        const target = `${folder}/${u.split("#")[0]}`;
        if (u.split("#")[0] && !files.has(target)) bad.push(`${n}: missing ${u}`);
      }
    }
    ok(!bad.length, `${t.id}: every link works as plain files${bad.length ? " (" + bad.slice(0, 4).join("; ") + ")" : ""}`);
  }
} catch (e) {
  ok(false, e.message);
} finally {
  kid.kill();
  rmSync(data, { recursive: true, force: true });
}
console.log(fails ? `${fails} failed` : "All passed");
process.exit(fails ? 1 : 0);
