// Sprout people service: passwords, sessions, codes and limits.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import { scrypt, randomBytes, timingSafeEqual, createHash, createCipheriv, createDecipheriv } from "node:crypto";

const N = 16384, R = 8, P = 1, LEN = 32;

export function hashPassword(pw) {
  const salt = randomBytes(16);
  return new Promise((ok, no) =>
    scrypt(pw, salt, LEN, { N, r: R, p: P }, (e, key) => (e ? no(e) : ok(`scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`))),
  );
}

// Always does the same work, even for an account with no password, so the
// time taken doesn't tell anyone whether an email has an account.
const DUMMY = `scrypt$${N}$${R}$${P}$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(LEN).toString("base64")}`;
export function checkPassword(pw, stored) {
  const parts = String(stored || DUMMY).split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return Promise.resolve(false);
  const [, n, r, p, salt, want] = parts;
  const wantBuf = Buffer.from(want, "base64");
  return new Promise((ok) =>
    scrypt(String(pw), Buffer.from(salt, "base64"), wantBuf.length, { N: +n, r: +r, p: +p }, (e, key) =>
      ok(!e && !!stored && key.length === wantBuf.length && timingSafeEqual(key, wantBuf)),
    ),
  );
}

export const token = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const sha = (s) => createHash("sha256").update(String(s)).digest("hex");

export function sameText(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

// Codes people type: no 0/O or 1/I/L, grouped in fours.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function makeCode() {
  const b = randomBytes(12);
  let s = "";
  for (let i = 0; i < 12; i++) s += ALPHABET[b[i] % ALPHABET.length];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}
export const tidyCode = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-");

// Secrets kept in the database (Google's client secret) are sealed with a key
// from the site's .env, so a copied database file alone gives nothing away.
export function makeSealer(keyText) {
  const key = keyText ? createHash("sha256").update(keyText).digest() : null;
  return {
    seal(plain) {
      if (!key) throw new Error("This site has no PEOPLE_KEY; press Start in Sprout to add one.");
      const iv = randomBytes(12);
      const c = createCipheriv("aes-256-gcm", key, iv);
      const data = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
      return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(".");
    },
    open(sealed) {
      if (!key || !sealed) return "";
      try {
        const [v, iv, tag, data] = String(sealed).split(".");
        if (v !== "v1") return "";
        const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
        d.setAuthTag(Buffer.from(tag, "base64"));
        return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
      } catch {
        return "";
      }
    },
  };
}

// Simple sliding-window limits, kept in memory (one process per site).
export function makeLimiter() {
  const hits = new Map();
  setInterval(() => {
    const t = Date.now();
    for (const [k, list] of hits) if (!list.length || list[list.length - 1] < t - 864e5) hits.delete(k);
  }, 600e3).unref();
  return {
    // Returns seconds to wait, or 0 if this try is allowed (and counts it).
    take(key, max, windowMs) {
      const t = Date.now();
      const list = (hits.get(key) || []).filter((x) => x > t - windowMs);
      if (list.length >= max) {
        hits.set(key, list);
        return Math.max(1, Math.ceil((list[0] + windowMs - t) / 1000));
      }
      list.push(t);
      hits.set(key, list);
      return 0;
    },
  };
}

export function waitText(sec) {
  if (sec < 90) return `${sec} seconds`;
  const m = Math.ceil(sec / 60);
  return m < 90 ? `${m} minutes` : `${Math.ceil(m / 60)} hours`;
}
