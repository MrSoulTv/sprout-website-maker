// Locked storage for keys and sign-in tokens.
// Secrets are sealed with AES-256-GCM before they touch the site's data folder.
// The unlocking key lives somewhere else (a file only this user can read, or the
// SPROUT_SECRET_KEY setting), so a copied data folder or backup holds no usable keys.
// Nothing in here is ever logged or sent to the browser.
import { createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";
import { readFile, writeFile, mkdir, chmod, rename } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

function keyFileFor(dataDir) {
  if (process.env.SPROUT_KEY_FILE) return process.env.SPROUT_KEY_FILE;
  const base = process.env.XDG_CONFIG_HOME || path.join(homedir(), ".config");
  // One key per site: the name comes from the data folder's path, not its contents.
  const id = createHash("sha256").update(path.resolve(dataDir)).digest("hex").slice(0, 16);
  return path.join(base, "sprout", "keys", `${id}.key`);
}

async function loadKey(dataDir) {
  const fromEnv = process.env.SPROUT_SECRET_KEY;
  if (fromEnv) {
    const k = Buffer.from(fromEnv, "base64");
    if (k.length !== 32) throw new Error("SPROUT_SECRET_KEY must be 32 bytes, written as base64.");
    return k;
  }
  const file = keyFileFor(dataDir);
  try {
    const k = Buffer.from((await readFile(file, "utf8")).trim(), "base64");
    if (k.length === 32) return k;
  } catch {}
  const k = randomBytes(32);
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await writeFile(file, k.toString("base64") + "\n", { mode: 0o600 });
  await chmod(file, 0o600);
  return k;
}

export async function writeAtomic(file, text) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, text, { mode: 0o600 });
  await chmod(tmp, 0o600);
  await rename(tmp, file);
}

export async function openVault(dataDir) {
  const key = await loadKey(dataDir);
  const seal = (value) => {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", key, iv);
    const data = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
    return { v: 1, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
  };
  const open = (box) => {
    if (!box || box.v !== 1) return null;
    try {
      const d = createDecipheriv("aes-256-gcm", key, Buffer.from(box.iv, "base64"));
      d.setAuthTag(Buffer.from(box.tag, "base64"));
      return JSON.parse(Buffer.concat([d.update(Buffer.from(box.data, "base64")), d.final()]).toString("utf8"));
    } catch {
      // Wrong key or a damaged file: treat the secret as missing rather than crash.
      return null;
    }
  };
  return { seal, open };
}
