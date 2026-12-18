// Sprout people service: the link Sprout itself uses (run inside the
// container with `docker compose exec`). Reads one JSON request from
// standard input, never from the command line, and prints one JSON line.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import { openDb } from "./db.mjs";
import { hashPassword } from "./auth.mjs";

const chunks = [];
for await (const c of process.stdin) chunks.push(c);
let input = {};
try {
  input = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
} catch {}
const say = (o) => (console.log(JSON.stringify(o)), process.exit(o.ok ? 0 : 1));
const store = openDb(process.env.DATA_DIR || "/data");
const { get, run, tx, setting, setSetting, log } = store;

if (input.action === "status") {
  say({
    ok: true,
    accounts: get("SELECT count(*) n FROM users").n,
    waiting: get("SELECT count(*) n FROM users WHERE status = 'pending'").n,
    reports: get("SELECT count(*) n FROM reports WHERE closed_at IS NULL").n,
    topics: get("SELECT count(*) n FROM threads").n,
    owner: (get("SELECT email FROM users WHERE role = 'owner' LIMIT 1") || {}).email || null,
    join_mode: setting("join_mode"),
    forum_on: setting("forum_on") === "1",
    google: !!(setting("google_client_id") && setting("google_secret")),
  });
}

if (input.action === "settings") {
  if (input.join_mode !== undefined) {
    if (!["open", "approval", "code", "closed"].includes(input.join_mode)) say({ ok: false, error: "Pick who can join." });
    setSetting("join_mode", input.join_mode);
  }
  if (input.forum_on !== undefined) setSetting("forum_on", input.forum_on ? "1" : "0");
  log(null, "Sprout changed settings", `joining: ${setting("join_mode")}, forum ${setting("forum_on") === "1" ? "on" : "off"}`);
  say({ ok: true });
}

if (input.action === "owner") {
  const email = String(input.email || "").trim().toLowerCase();
  const password = String(input.password || "");
  const name = String(input.name || "").trim().slice(0, 40) || "Owner";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) say({ ok: false, error: "That email address doesn't look right." });
  if (password.length < 8 || password.length > 200) say({ ok: false, error: "Use 8 to 200 characters for the password." });
  const pass = await hashPassword(password);
  const result = tx(() => {
    const owners = store.all("SELECT * FROM users WHERE role = 'owner'");
    const sameEmail = get("SELECT * FROM users WHERE email = ?", email);
    // The owner is whoever Sprout says; an older owner becomes an admin.
    for (const o of owners) if (o.email.toLowerCase() !== email) run("UPDATE users SET role = 'admin' WHERE id = ?", o.id);
    if (sameEmail) {
      run("UPDATE users SET role = 'owner', status = 'active', pass = ?, failed = 0, lock_until = 0 WHERE id = ?", pass, sameEmail.id);
      run("DELETE FROM sessions WHERE user_id = ?", sameEmail.id);
      return { made: false };
    }
    run("INSERT INTO users (email, name, pass, role, status, created_at) VALUES (?, ?, ?, 'owner', 'active', ?)", email, name, pass, Date.now());
    return { made: true };
  });
  log(null, result.made ? "Sprout made the owner's account" : "Sprout set the owner's password");
  say({ ok: true, ...result, email });
}

say({ ok: false, error: "Unknown request." });
