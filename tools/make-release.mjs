// Makes the public release folder and tarball from what git has committed:
//   node tools/make-release.mjs            -> dist/sprout-v<version>/ and .tar.gz
// It leaves out the team's internal notes, then checks every file for words
// that must not go public (from tools/private-patterns.txt, one regular
// expression per line, kept out of git) and for anything that looks like a key.
// It stops without making the tarball if it finds any.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const name = `sprout-v${version}`;
const dist = path.join(root, "dist");
const out = path.join(dist, name);

// Internal notes and plans that stay in the private repo.
const LEAVE_OUT = [
  "WORK-QUEUE.md",
  "docs/helper-training-plan.md",
  "docs/account-connections.md",
  "cloud-helper/",
  "tools/private-patterns.txt",
  "RELEASE-CHECKLIST.md",
];

const KEYLIKE = [
  /\b(sk|gsk|xai|hf|csk|nvapi)[-_][A-Za-z0-9_-]{16,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
];

const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim();
if (dirty) console.log("Note: there are uncommitted changes; the release uses the last commit only.\n");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
execFileSync("bash", ["-c", `git archive --format=tar HEAD | tar -x -C "${out}"`], { cwd: root });
for (const p of LEAVE_OUT) rmSync(path.join(out, p), { recursive: true, force: true });

const patternsFile = path.join(root, "tools", "private-patterns.txt");
const privatePatterns = existsSync(patternsFile)
  ? readFileSync(patternsFile, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => new RegExp(l, "i"))
  : [];
if (!privatePatterns.length) console.log("Note: no tools/private-patterns.txt, so only the key check runs.\n");

const BINARY = /\.(woff2?|ttf|otf|png|jpe?g|gif|webp|ico|zip|gz)$/i;
const problems = [];
const walk = (dir) => {
  for (const e of readdirSync(dir)) {
    const full = path.join(dir, e);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    if (BINARY.test(e)) continue;
    const rel = path.relative(out, full);
    readFileSync(full, "utf8").split("\n").forEach((line, i) => {
      for (const re of [...KEYLIKE, ...privatePatterns]) {
        if (re.test(line)) problems.push(`${rel}:${i + 1}: matches ${re}`);
      }
    });
  }
};
walk(out);

if (problems.length) {
  console.log(`Stopped: ${problems.length} line(s) must not go public:`);
  for (const p of problems.slice(0, 50)) console.log("  " + p);
  process.exit(1);
}

execFileSync("tar", ["-czf", `${name}.tar.gz`, name], { cwd: dist });
console.log(`Made dist/${name}/ and dist/${name}.tar.gz. Checked with ${privatePatterns.length} private patterns and ${KEYLIKE.length} key checks: clean.`);
