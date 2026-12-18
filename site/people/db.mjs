// Sprout people service: the database. One SQLite file in the site's own
// data folder (node:sqlite, built into Node 24, so nothing to install).
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  pass TEXT,
  google_sub TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'member',
  status TEXT NOT NULL DEFAULT 'active',
  bio TEXT NOT NULL DEFAULT '',
  avatar TEXT,
  created_at INTEGER NOT NULL,
  last_seen INTEGER,
  failed INTEGER NOT NULL DEFAULT 0,
  lock_until INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
  hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS user_products (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, product_id)
);
CREATE TABLE IF NOT EXISTS codes (
  id INTEGER PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  uses_left INTEGER,
  used INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  note TEXT NOT NULL DEFAULT '',
  off INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  created_by INTEGER
);
CREATE TABLE IF NOT EXISTS code_uses (
  code_id INTEGER NOT NULL REFERENCES codes(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  PRIMARY KEY (code_id, user_id)
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  read_need TEXT NOT NULL DEFAULT 'all',
  post_need TEXT NOT NULL DEFAULT 'members',
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS threads (
  id INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  replies INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS threads_cat ON threads(category_id, pinned DESC, last_at DESC);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY,
  thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  edited_at INTEGER,
  hidden TEXT
);
CREATE INDEX IF NOT EXISTS posts_thread ON posts(thread_id, id);
CREATE INDEX IF NOT EXISTS posts_user ON posts(user_id);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  closed_at INTEGER,
  closed_by INTEGER,
  outcome TEXT
);
CREATE TABLE IF NOT EXISTS resets (
  hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pending_google (
  hash TEXT PRIMARY KEY,
  sub TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS log (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  actor_id INTEGER,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
`;

export const ROLES = ["owner", "admin", "moderator", "member"];
export const ROLE_NAMES = { owner: "Owner", admin: "Admin", moderator: "Moderator", member: "Member" };
export const STATUSES = ["active", "pending", "banned"];

export const DEFAULTS = {
  join_mode: "open", // open | approval | code | closed
  links_after: "3", // posts a member makes before they may post links
  forum_on: "1",
  forum_name: "Forum",
  google_client_id: "",
  google_secret: "", // sealed
};

export function openDb(dataDir) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(dataDir, "people.sqlite"));
  db.exec(SCHEMA);
  const now = Date.now();
  // A first category, so the forum isn't empty on day one.
  if (!db.prepare("SELECT 1 FROM categories LIMIT 1").get())
    db.prepare("INSERT INTO categories (slug, name, about, position, created_at) VALUES (?, ?, ?, 0, ?)").run(
      "general",
      "General",
      "Say hello and talk about anything.",
      now,
    );

  const get = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  function tx(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const r = fn();
      db.exec("COMMIT");
      return r;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function setting(key) {
    const r = get("SELECT value FROM settings WHERE key = ?", key);
    return r ? r.value : DEFAULTS[key] ?? "";
  }
  function setSetting(key, value) {
    run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, String(value));
  }
  function log(actorId, action, detail = "") {
    run("INSERT INTO log (at, actor_id, action, detail) VALUES (?, ?, ?, ?)", Date.now(), actorId ?? null, action, String(detail).slice(0, 300));
  }
  function sweep() {
    const t = Date.now();
    run("DELETE FROM sessions WHERE expires_at < ?", t);
    run("DELETE FROM resets WHERE expires_at < ?", t);
    run("DELETE FROM pending_google WHERE expires_at < ?", t);
    run("DELETE FROM log WHERE at < ?", t - 365 * 864e5);
  }
  sweep();
  setInterval(sweep, 3600e3).unref();
  return { db, get, all, run, tx, setting, setSetting, log };
}
