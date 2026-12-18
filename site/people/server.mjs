// Sprout people service: visitor accounts, roles, early-access codes and a
// forum for a site made with Sprout. Runs in its own container beside the
// site, behind the site's web server at /account/ and /forum/.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from "node:fs";
import path from "node:path";
import { openDb, ROLES, ROLE_NAMES, STATUSES } from "./db.mjs";
import { hashPassword, checkPassword, token, sha, sameText, makeCode, tidyCode, makeSealer, makeLimiter, waitText } from "./auth.mjs";
import { esc, richText, hasLink, when, avatar, page, hidden, select } from "./html.mjs";
import { makeGoogle } from "./google.mjs";
import { adminPage, adminPost } from "./admin-pages.mjs";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const PORT = Number(process.env.PORT || 3100);
const DATA = process.env.DATA_DIR || "/data";
const ORIGIN = String(process.env.SITE_ORIGIN || "").replace(/\/$/, "");
const TRUST_CF = process.env.TRUST_CF === "yes";
const AVATARS = path.join(DATA, "avatars");
mkdirSync(AVATARS, { recursive: true, mode: 0o700 });

const store = openDb(DATA);
const { get, all, run, tx, setting, setSetting, log } = store;
const sealer = makeSealer(process.env.PEOPLE_KEY || "");
const limits = makeLimiter();
const google = makeGoogle();

function siteInfo() {
  let name = "My site";
  try {
    name = JSON.parse(readFileSync(process.env.SITE_JSON || "/site.json", "utf8")).name || name;
  } catch {}
  return { name, forumOn: setting("forum_on") === "1", forumName: setting("forum_name") || "Forum" };
}
const STATIC = {
  "/account/people.css": ["text/css; charset=utf-8", readFileSync(path.join(HERE, "people.css"))],
  "/account/people.js": ["text/javascript; charset=utf-8", readFileSync(path.join(HERE, "people.js"))],
};

// ---------- requests ----------
function parseCookies(h) {
  const out = {};
  for (const part of String(h || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function readBody(req, max) {
  return new Promise((ok, no) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > max) {
        no(Object.assign(new Error("That was too big to send."), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => ok(Buffer.concat(chunks).toString("utf8")));
    req.on("error", no);
  });
}
const isHttps = (req) => (req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
const ipOf = (req) => (TRUST_CF && req.headers["cf-connecting-ip"]) || req.headers["x-real-ip"] || req.socket.remoteAddress || "?";
function cookie(req, name, value, maxAgeSec) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (isHttps(req)) parts.push("Secure");
  parts.push(`Max-Age=${maxAgeSec}`);
  return parts.join("; ");
}

const SESSION = "sprout_people";
const PRE = "sprout_pre";
const GSTATE = "sprout_g";

function headers(extra = {}) {
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'",
    ...extra,
  };
}

// ---------- people ----------
function currentUser(req) {
  const sid = parseCookies(req.headers.cookie)[SESSION];
  if (!sid) return null;
  const s = get("SELECT * FROM sessions WHERE hash = ? AND expires_at > ?", sha(sid), Date.now());
  if (!s) return null;
  const u = get("SELECT * FROM users WHERE id = ?", s.user_id);
  if (!u || u.status === "banned") return null;
  if (!u.last_seen || Date.now() - u.last_seen > 300e3) run("UPDATE users SET last_seen = ? WHERE id = ?", Date.now(), u.id);
  return { ...u, csrf: s.csrf, sid: s.hash };
}
function startSession(req, userId) {
  const sid = token(32);
  run(
    "INSERT INTO sessions (hash, user_id, csrf, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    sha(sid),
    userId,
    token(18),
    Date.now(),
    Date.now() + 30 * 864e5,
  );
  run("UPDATE users SET failed = 0, lock_until = 0, last_seen = ? WHERE id = ?", Date.now(), userId);
  return cookie(req, SESSION, sid, 30 * 86400);
}
const isStaff = (u) => !!u && ["owner", "admin", "moderator"].includes(u.role);
const canManage = (u) => !!u && ["owner", "admin"].includes(u.role);
function productIds(u) {
  if (!u) return new Set();
  return new Set(all("SELECT product_id FROM user_products WHERE user_id = ?", u.id).map((r) => r.product_id));
}
function canRead(cat, u) {
  if (cat.read_need === "all") return true;
  if (!u) return false;
  if (isStaff(u)) return true;
  if (cat.read_need === "members") return u.status === "active";
  if (cat.read_need === "product") return u.status === "active" && productIds(u).has(cat.product_id);
  return false;
}
function canPost(cat, u) {
  if (!u || u.status !== "active" || !canRead(cat, u)) return false;
  if (isStaff(u)) return true;
  if (cat.post_need === "members") return true;
  if (cat.post_need === "product") return productIds(u).has(cat.product_id);
  return false;
}
const visiblePosts = (uid) => get("SELECT count(*) n FROM posts WHERE user_id = ? AND hidden IS NULL", uid).n;

const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._'-]{0,39}$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function cleanName(s) {
  const n = String(s || "").normalize("NFKC").replace(/\s+/g, " ").trim();
  return NAME_RE.test(n) ? n : null;
}
function checkNewPassword(pw, email) {
  if (pw.length < 8) return "Use at least 8 characters for the password.";
  if (pw.length > 200) return "That password is too long.";
  if (email && pw.toLowerCase().includes(email.split("@")[0].toLowerCase()) && email.split("@")[0].length > 3) return "Pick a password that doesn't contain your email name.";
  return null;
}

// A code: returns the code row if it can be used by this person now.
function findCode(text, userId) {
  const c = get("SELECT * FROM codes WHERE hash = ?", sha(tidyCode(text)));
  if (!c || c.off) return { error: "That code didn't work. Check it and try again." };
  if (c.expires_at && c.expires_at < Date.now()) return { error: "That code has expired." };
  if (c.uses_left !== null && c.uses_left <= 0) return { error: "That code has already been used." };
  if (userId && get("SELECT 1 FROM code_uses WHERE code_id = ? AND user_id = ?", c.id, userId)) return { error: "You've already used that code." };
  return { code: c };
}
function useCode(c, userId) {
  run("UPDATE codes SET used = used + 1, uses_left = CASE WHEN uses_left IS NULL THEN NULL ELSE uses_left - 1 END WHERE id = ?", c.id);
  run("INSERT OR IGNORE INTO code_uses (code_id, user_id, at) VALUES (?, ?, ?)", c.id, userId, Date.now());
  if (c.product_id) run("INSERT OR IGNORE INTO user_products (user_id, product_id, source, at) VALUES (?, ?, 'code', ?)", userId, c.product_id, Date.now());
}

function googleReady() {
  return !!(setting("google_client_id") && sealer.open(setting("google_secret")) && ORIGIN);
}

// ---------- the app ----------
async function handle(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const site = siteInfo();
  let me = currentUser(req);
  const out = { cookies: [] };

  const send = (status, html, extra = {}) => {
    const h = headers(extra);
    if (out.cookies.length) h["Set-Cookie"] = out.cookies;
    res.writeHead(status, h);
    res.end(html);
  };
  const show = (title, body, opts = {}) => send(opts.status || 200, page({ site, title, me, body, flash: opts.flash, wide: opts.wide }));
  const go = (to, flash) => {
    const h = { Location: to + (flash ? (to.includes("?") ? "&" : "?") + "m=" + encodeURIComponent(flash) : ""), "Cache-Control": "no-store" };
    if (out.cookies.length) h["Set-Cookie"] = out.cookies;
    res.writeHead(303, h);
    res.end();
  };
  const flashFrom = () => (url.searchParams.get("m") ? { kind: "ok", text: url.searchParams.get("m").slice(0, 200) } : null);
  const notFound = () => show("Not found", `<section class="reading"><h1>Not found</h1><p class="lede">This page isn't here, or you can't see it.</p><p><a href="/forum/">Back to the forum</a></p></section>`, { status: 404 });

  // Static helpers
  if (req.method === "GET" && STATIC[p]) {
    res.writeHead(200, { "Content-Type": STATIC[p][0], "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" });
    return res.end(STATIC[p][1]);
  }
  if (p === "/account") return go("/account/");
  if (p === "/forum") return go("/forum/");
  if (req.method === "GET" && p === "/account/me.json") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    return res.end(JSON.stringify(me ? { signedIn: true, name: me.name, role: me.role, forum: site.forumOn, forumName: site.forumName } : { signedIn: false, accounts: true, forum: site.forumOn, forumName: site.forumName }));
  }
  const av = p.match(/^\/account\/avatar\/([a-f0-9]{32})\.(png|jpg|webp)$/);
  if (req.method === "GET" && av) {
    const file = path.join(AVATARS, `${av[1]}.${av[2]}`);
    if (!existsSync(file)) return notFound();
    res.writeHead(200, {
      "Content-Type": { png: "image/png", jpg: "image/jpeg", webp: "image/webp" }[av[2]],
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    });
    return res.end(readFileSync(file));
  }

  // Every form post: from this site only, with its form token.
  let form = {};
  if (req.method === "POST") {
    const origin = req.headers.origin;
    if (origin && origin !== "null") {
      let ok = false;
      try {
        const from = new URL(origin).host;
        ok = from === req.headers.host || (ORIGIN !== "" && from === new URL(ORIGIN).host);
      } catch {}
      if (!ok) return send(403, "That form came from another site.");
    }
    const raw = await readBody(req, p === "/account/avatar" ? 1_200_000 : 64_000);
    form = Object.fromEntries(new URLSearchParams(raw));
    const pre = parseCookies(req.headers.cookie)[PRE];
    const good = me ? sameText(form.csrf || "", me.csrf) : !!pre && sameText(form.csrf || "", pre);
    if (!good) return show("Try again", `<section class="reading"><h1>Please try again</h1><p class="lede">That form had expired. Go back, reload the page and send it again.</p></section>`, { status: 403 });
  }
  // A form token for people who aren't signed in yet.
  const preToken = () => {
    let t = parseCookies(req.headers.cookie)[PRE];
    if (!t || t.length < 20) {
      t = token(18);
      out.cookies.push(cookie(req, PRE, t, 7200));
    }
    return t;
  };
  const csrf = () => (me ? me.csrf : preToken());
  const ctx = { req, url, form, me, site, show, go, send, csrf, flashFrom, notFound, store, sealer, limits, ipOf, isStaff, canManage, ORIGIN, googleReady, log, out };

  if (p.startsWith("/account/admin")) {
    if (!isStaff(me)) return me ? notFound() : go("/account/?next=" + encodeURIComponent(p));
    return req.method === "POST" ? adminPost(ctx) : adminPage(ctx);
  }
  if (p.startsWith("/account/")) return accountRoutes(ctx, p);
  if (p.startsWith("/forum/")) {
    if (!site.forumOn && !isStaff(me)) return notFound();
    return forumRoutes(ctx, p);
  }
  return notFound();
}

// ---------- accounts ----------
function signInForm(ctx, { email = "", error = "", next = "" } = {}) {
  const join = setting("join_mode");
  const g = googleReady();
  return `<section class="narrow">
<h1>Sign in</h1>
${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="/account/signin" class="card stack">
${hidden("csrf", ctx.csrf())}${hidden("next", next)}
<label>Email<input type="email" name="email" value="${esc(email)}" autocomplete="username" required maxlength="200"></label>
<label>Password<input type="password" name="password" autocomplete="current-password" required maxlength="200"></label>
<button class="btn">Sign in</button>
</form>
${g ? `<p class="or">or</p><p><a class="btn ghost wide-btn" href="/account/google">Continue with Google</a></p>` : ""}
<p class="muted">${join === "closed" ? "New accounts are closed on this site right now." : `New here? <a href="/account/join">Make an account</a>.`}</p>
<p class="muted small">Forgot your password? Ask the site's owner for a reset link.</p>
</section>`;
}

function joinForm(ctx, { email = "", name = "", error = "", code = "", google = null } = {}) {
  const mode = setting("join_mode");
  if (mode === "closed" && !google) return `<section class="narrow"><h1>Make an account</h1><p class="lede">New accounts are closed on this site right now.</p><p><a href="/account/">Sign in</a></p></section>`;
  const needCode = mode === "code";
  return `<section class="narrow">
<h1>${google ? "Finish joining" : "Make an account"}</h1>
${mode === "approval" ? `<p class="muted">New accounts are checked by the site's team before they can post.</p>` : ""}
${needCode ? `<p class="muted">This site is invite-only for now. You'll need an early-access code.</p>` : ""}
${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="${google ? "/account/google/finish" : "/account/join"}" class="card stack">
${hidden("csrf", ctx.csrf())}${hidden("t", Date.now())}${google ? hidden("g", google) : ""}
<label>Name people see<input name="name" value="${esc(name)}" required maxlength="40" autocomplete="nickname"></label>
${google ? "" : `<label>Email<input type="email" name="email" value="${esc(email)}" autocomplete="email" required maxlength="200"></label>
<label>Password <small>(at least 8 characters)</small><input type="password" name="password" autocomplete="new-password" required minlength="8" maxlength="200"></label>`}
${needCode ? `<label>Early-access code<input name="code" value="${esc(code)}" required maxlength="40" autocomplete="off" spellcheck="false"></label>` : ""}
<label class="hp" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
<button class="btn">${google ? "Join" : "Make my account"}</button>
</form>
${google ? "" : googleReady() ? `<p class="or">or</p><p><a class="btn ghost wide-btn" href="/account/google">Continue with Google</a></p>` : ""}
<p class="muted">Already have an account? <a href="/account/">Sign in</a>.</p>
</section>`;
}

function accountPage(ctx, flash) {
  const { me } = ctx;
  const prods = all(
    "SELECT p.* FROM products p JOIN user_products up ON up.product_id = p.id WHERE up.user_id = ? ORDER BY p.name",
    me.id,
  );
  const c = ctx.csrf();
  const status =
    me.status === "pending"
      ? `<p class="flash warn">Your account is waiting for the site's team to approve it. You can read, but not post yet.</p>`
      : "";
  return ctx.show(
    "Your account",
    `<section class="account">
<div class="acct-head">${avatar(me, 72)}<div><h1>${esc(me.name)}</h1><p class="meta">${esc(ROLE_NAMES[me.role] || "Member")} · joined ${when(me.created_at)} · <a href="/account/u/${me.id}">Your public profile</a></p></div></div>
${status}
<div class="grid2">
<form method="post" action="/account/profile" class="card stack">
<h2>Profile</h2>${hidden("csrf", c)}
<label>Name people see<input name="name" value="${esc(me.name)}" required maxlength="40"></label>
<label>About you <small>(optional)</small><textarea name="bio" rows="3" maxlength="400">${esc(me.bio)}</textarea></label>
<button class="btn">Save profile</button>
</form>
<div class="card stack">
<h2>Picture</h2>
<p class="muted small">A square picture works best. It's shrunk on your device before it's sent.</p>
<form method="post" action="/account/avatar" class="stack" id="avatarForm">${hidden("csrf", c)}<input type="hidden" name="image" id="avatarData">
<input type="file" accept="image/png,image/jpeg,image/webp" id="avatarFile" aria-label="Choose a picture">
<button class="btn" id="avatarSave" disabled>Upload picture</button>
</form>
${me.avatar ? `<form method="post" action="/account/avatar/remove">${hidden("csrf", c)}<button class="btn ghost">Remove picture</button></form>` : ""}
</div>
<div class="card stack">
<h2>Your access</h2>
${prods.length ? `<ul class="plain">${prods.map((x) => `<li><strong>${esc(x.name)}</strong>${x.about ? ` <span class="muted">${esc(x.about)}</span>` : ""}${x.link ? ` · <a href="${esc(x.link)}" rel="noopener">Open</a>` : ""}</li>`).join("")}</ul>` : `<p class="muted">Nothing extra yet.</p>`}
<form method="post" action="/account/redeem" class="row">${hidden("csrf", c)}
<label class="grow">Have an early-access code?<input name="code" maxlength="40" autocomplete="off" spellcheck="false" placeholder="ABCD-EFGH-JKLM" required></label>
<button class="btn">Use code</button></form>
</div>
<form method="post" action="/account/password" class="card stack">
<h2>${me.pass ? "Change password" : "Add a password"}</h2>${hidden("csrf", c)}
<input type="email" name="email" value="${esc(me.email)}" autocomplete="username" hidden>
${me.pass ? `<label>Current password<input type="password" name="current" autocomplete="current-password" required maxlength="200"></label>` : `<p class="muted small">You sign in with Google. A password lets you sign in without it too.</p>`}
<label>New password <small>(at least 8 characters)</small><input type="password" name="password" autocomplete="new-password" required minlength="8" maxlength="200"></label>
<button class="btn">Save password</button>
</form>
<div class="card stack">
<h2>Sign-in</h2>
<p class="small">Email: <strong>${esc(me.email)}</strong></p>
<p class="small">Google: ${me.google_sub ? "connected" : googleReady() ? `<a href="/account/google?link=1">Connect Google</a>` : "not offered on this site"}</p>
<form method="post" action="/account/signout">${hidden("csrf", c)}<button class="btn">Sign out</button></form>
<form method="post" action="/account/signout">${hidden("csrf", c)}${hidden("all", "1")}<button class="btn ghost">Sign out on every device</button></form>
</div>
<div class="card stack">
<h2>Your data</h2>
<p><a href="/account/data.json" download="my-account.json">Download a copy of your data</a></p>
<details><summary>Delete my account</summary>
<form method="post" action="/account/delete" class="stack">${hidden("csrf", c)}
<p class="small">This removes your account, picture and sign-ins. Your forum posts stay, shown as from a deleted account, so conversations still make sense.</p>
${me.pass ? `<label>Your password<input type="password" name="password" autocomplete="current-password" required maxlength="200"></label>` : ""}
<label>Type DELETE to confirm<input name="confirm" required pattern="DELETE" autocomplete="off"></label>
<button class="btn danger">Delete my account</button>
</form></details>
</div>
</div>
</section>`,
    { flash: flash || ctx.flashFrom() },
  );
}

async function accountRoutes(ctx, p) {
  const { req, form, url } = ctx;
  let me = ctx.me;
  const ip = ctx.ipOf(req);
  const safeNext = (n) => (/^\/(forum|account)\/[A-Za-z0-9/_?=&.-]*$/.test(n || "") && !String(n).startsWith("//") ? n : "/account/");

  if (req.method === "GET" && p === "/account/") {
    if (me) return accountPage(ctx);
    return ctx.show("Sign in", signInForm(ctx, { next: url.searchParams.get("next") || "" }), { flash: ctx.flashFrom() });
  }

  if (req.method === "POST" && p === "/account/signin") {
    const email = String(form.email || "").trim().toLowerCase().slice(0, 200);
    const wait = limits.take("signin-ip:" + ip, 20, 15 * 60e3) || limits.take("signin-email:" + email, 8, 15 * 60e3);
    if (wait) return ctx.show("Sign in", signInForm(ctx, { email, error: `Too many tries. Wait ${waitText(wait)}, then try again.` }), { status: 429 });
    const u = get("SELECT * FROM users WHERE email = ?", email);
    const ok = await checkPassword(String(form.password || ""), u && u.pass);
    if (u && u.lock_until > Date.now())
      return ctx.show("Sign in", signInForm(ctx, { email, error: `This account is paused after several wrong passwords. Try again in ${waitText(Math.ceil((u.lock_until - Date.now()) / 1000))}.` }), { status: 429 });
    if (!u || !ok) {
      if (u) {
        const failed = u.failed + 1;
        run("UPDATE users SET failed = ?, lock_until = ? WHERE id = ?", failed, failed >= 8 ? Date.now() + 15 * 60e3 : 0, u.id);
      }
      return ctx.show("Sign in", signInForm(ctx, { email, error: "That email and password don't match an account." }), { status: 401 });
    }
    if (u.status === "banned") return ctx.show("Sign in", signInForm(ctx, { email, error: "This account can't sign in. Contact the site's owner if you think that's a mistake." }), { status: 403 });
    ctx.out.cookies.push(startSession(req, u.id));
    return ctx.go(safeNext(form.next));
  }

  if (p === "/account/join") {
    if (me) return ctx.go("/account/");
    if (req.method === "GET") return ctx.show("Join", joinForm(ctx));
    const mode = setting("join_mode");
    const email = String(form.email || "").trim().toLowerCase();
    const name = cleanName(form.name);
    const pw = String(form.password || "");
    const back = (error, status = 400) => ctx.show("Join", joinForm(ctx, { email, name: form.name, code: form.code, error }), { status });
    if (mode === "closed") return back("New accounts are closed on this site right now.", 403);
    // Bots fill hidden fields and post straight away.
    if (form.website || Date.now() - Number(form.t || 0) < 2500) return back("Please wait a moment, then press the button again.");
    const wait = limits.take("join-ip:" + ip, 10, 3600e3);
    if (wait) return back(`Too many new accounts from here. Try again in ${waitText(wait)}.`, 429);
    if (!EMAIL_RE.test(email) || email.length > 200) return back("That email address doesn't look right.");
    if (!name) return back("Use 1 to 40 letters, numbers, spaces, dots, dashes or apostrophes for your name.");
    const pwErr = checkNewPassword(pw, email);
    if (pwErr) return back(pwErr);
    let code = null;
    if (mode === "code") {
      const f = findCode(form.code);
      if (f.error) return back(f.error);
      code = f.code;
    }
    if (get("SELECT 1 FROM users WHERE email = ?", email)) return back("There's already an account with that email. Sign in instead.");
    const pass = await hashPassword(pw);
    let id;
    try {
      id = tx(() => {
        const r = run(
          "INSERT INTO users (email, name, pass, role, status, created_at) VALUES (?, ?, ?, 'member', ?, ?)",
          email,
          name,
          pass,
          mode === "approval" ? "pending" : "active",
          Date.now(),
        );
        const uid = Number(r.lastInsertRowid);
        if (code) {
          const again = findCode(form.code, uid);
          if (again.error) throw Object.assign(new Error(again.error), { code: "CODE" });
          useCode(again.code, uid);
        }
        return uid;
      });
    } catch (e) {
      return back(e.code === "CODE" ? e.message : "That didn't work. Try again.");
    }
    log(id, "joined", mode === "approval" ? "waiting for approval" : code ? `with code …${code.hint}` : "");
    ctx.out.cookies.push(startSession(req, id));
    return ctx.go("/account/", mode === "approval" ? "Welcome! Your account is waiting for approval before you can post." : "Welcome! Your account is ready.");
  }

  if (req.method === "POST" && p === "/account/signout") {
    if (me) {
      if (form.all) run("DELETE FROM sessions WHERE user_id = ?", me.id);
      else run("DELETE FROM sessions WHERE hash = ?", me.sid);
    }
    ctx.out.cookies.push(cookie(req, SESSION, "", 0));
    return ctx.go("/account/", form.all ? "Signed out on every device." : "Signed out.");
  }

  // Google sign-in
  if (req.method === "GET" && p === "/account/google") {
    if (!googleReady()) return ctx.notFound();
    const link = url.searchParams.get("link") && me ? me.id : null;
    try {
      const s = await google.start({ clientId: setting("google_client_id"), redirect: ORIGIN + "/account/google/callback", link });
      ctx.out.cookies.push(cookie(req, GSTATE, s.state, 600));
      return ctx.go(s.url);
    } catch (e) {
      return ctx.show("Sign in", signInForm(ctx, { error: e.message }), { status: 502 });
    }
  }
  if (req.method === "GET" && p === "/account/google/callback") {
    if (!googleReady()) return ctx.notFound();
    ctx.out.cookies.push(cookie(req, GSTATE, "", 0));
    let g;
    try {
      g = await google.finish({
        clientId: setting("google_client_id"),
        secret: sealer.open(setting("google_secret")),
        redirect: ORIGIN + "/account/google/callback",
        query: Object.fromEntries(url.searchParams),
        cookieState: parseCookies(req.headers.cookie)[GSTATE],
      });
    } catch (e) {
      return ctx.show("Sign in", signInForm(ctx, { error: e.message }), { status: 400 });
    }
    // Connecting Google to the account that's signed in.
    if (g.link) {
      if (!me || me.id !== g.link) return ctx.go("/account/", "Sign in first, then connect Google.");
      const other = get("SELECT id FROM users WHERE google_sub = ?", g.sub);
      if (other && other.id !== me.id) return ctx.go("/account/", "That Google account is already used by another account here.");
      run("UPDATE users SET google_sub = ? WHERE id = ?", g.sub, me.id);
      log(me.id, "connected Google");
      return ctx.go("/account/", "Google connected.");
    }
    const known = get("SELECT * FROM users WHERE google_sub = ?", g.sub);
    if (known) {
      if (known.status === "banned") return ctx.show("Sign in", signInForm(ctx, { error: "This account can't sign in." }), { status: 403 });
      ctx.out.cookies.push(startSession(req, known.id));
      return ctx.go("/account/");
    }
    // Someone else may have made a password account with this email, so
    // Google isn't joined to it automatically.
    if (get("SELECT 1 FROM users WHERE email = ?", g.email))
      return ctx.show("Sign in", signInForm(ctx, { email: g.email, error: "There's already an account with that email. Sign in with its password, then choose Connect Google on your account page." }), { status: 409 });
    if (setting("join_mode") === "closed") return ctx.show("Sign in", signInForm(ctx, { error: "New accounts are closed on this site right now." }), { status: 403 });
    const hold = token(24);
    run("INSERT INTO pending_google (hash, sub, email, name, expires_at) VALUES (?, ?, ?, ?, ?)", sha(hold), g.sub, g.email, g.name, Date.now() + 15 * 60e3);
    return ctx.show("Join", joinForm(ctx, { name: cleanName(g.name) || "", google: hold }));
  }
  if (req.method === "POST" && p === "/account/google/finish") {
    const pg = get("SELECT * FROM pending_google WHERE hash = ? AND expires_at > ?", sha(form.g || ""), Date.now());
    if (!pg) return ctx.go("/account/", "That sign-in had expired. Choose Continue with Google again.");
    const mode = setting("join_mode");
    const name = cleanName(form.name);
    const back = (error) => ctx.show("Join", joinForm(ctx, { name: form.name, code: form.code, google: form.g, error }), { status: 400 });
    if (mode === "closed") return back("New accounts are closed on this site right now.");
    if (form.website) return back("Please press the button again.");
    const wait = limits.take("join-ip:" + ip, 10, 3600e3);
    if (wait) return back(`Too many new accounts from here. Try again in ${waitText(wait)}.`);
    if (!name) return back("Use 1 to 40 letters, numbers, spaces, dots, dashes or apostrophes for your name.");
    if (get("SELECT 1 FROM users WHERE email = ? OR google_sub = ?", pg.email, pg.sub)) return ctx.go("/account/", "That account already exists. Sign in.");
    let id;
    try {
      id = tx(() => {
        let code = null;
        if (mode === "code") {
          const f = findCode(form.code);
          if (f.error) throw Object.assign(new Error(f.error), { code: "CODE" });
          code = f.code;
        }
        const r = run(
          "INSERT INTO users (email, name, google_sub, role, status, created_at) VALUES (?, ?, ?, 'member', ?, ?)",
          pg.email,
          name,
          pg.sub,
          mode === "approval" ? "pending" : "active",
          Date.now(),
        );
        const uid = Number(r.lastInsertRowid);
        if (code) useCode(code, uid);
        run("DELETE FROM pending_google WHERE hash = ?", pg.hash);
        return uid;
      });
    } catch (e) {
      return back(e.code === "CODE" ? e.message : "That didn't work. Try again.");
    }
    log(id, "joined with Google", mode === "approval" ? "waiting for approval" : "");
    ctx.out.cookies.push(startSession(req, id));
    return ctx.go("/account/", "Welcome! Your account is ready.");
  }

  // Password reset links (made by the site's team in Manage → Members)
  if (p === "/account/reset") {
    const t = req.method === "GET" ? url.searchParams.get("t") : form.t;
    const r = get("SELECT * FROM resets WHERE hash = ? AND expires_at > ?", sha(t || ""), Date.now());
    const u = r && get("SELECT * FROM users WHERE id = ?", r.user_id);
    if (!r || !u) return ctx.show("Reset password", `<section class="narrow"><h1>Link expired</h1><p class="lede">This reset link has expired or was already used. Ask the site's owner for a new one.</p></section>`, { status: 410 });
    const formHtml = (error) => `<section class="narrow"><h1>Pick a new password</h1>
${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="/account/reset" class="card stack">${hidden("csrf", ctx.csrf())}${hidden("t", t)}
<input type="email" name="email" value="${esc(u.email)}" autocomplete="username" hidden>
<p class="small">For <strong>${esc(u.email)}</strong></p>
<label>New password <small>(at least 8 characters)</small><input type="password" name="password" autocomplete="new-password" required minlength="8" maxlength="200"></label>
<button class="btn">Save and sign in</button></form></section>`;
    if (req.method === "GET") return ctx.show("Reset password", formHtml());
    const err = checkNewPassword(String(form.password || ""), u.email);
    if (err) return ctx.show("Reset password", formHtml(err), { status: 400 });
    const pass = await hashPassword(String(form.password));
    tx(() => {
      run("UPDATE users SET pass = ?, failed = 0, lock_until = 0 WHERE id = ?", pass, u.id);
      run("DELETE FROM resets WHERE user_id = ?", u.id);
      run("DELETE FROM sessions WHERE user_id = ?", u.id);
    });
    log(u.id, "reset password");
    if (u.status === "banned") return ctx.go("/account/", "Password saved.");
    ctx.out.cookies.push(startSession(req, u.id));
    return ctx.go("/account/", "Password saved. You're signed in.");
  }

  // Public profile
  const prof = p.match(/^\/account\/u\/(\d+)$/);
  if (req.method === "GET" && prof) {
    const u = get("SELECT id, name, bio, avatar, role, status, created_at FROM users WHERE id = ?", Number(prof[1]));
    if (!u || (u.status === "banned" && !isStaff(me))) return ctx.notFound();
    const recent = all(
      `SELECT t.id, t.title, t.last_at, c.read_need, c.post_need, c.product_id FROM threads t JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ? AND t.hidden = 0 ORDER BY t.created_at DESC LIMIT 20`,
      u.id,
    ).filter((t) => canRead(t, me)).slice(0, 10);
    return ctx.show(
      u.name,
      `<section class="reading"><div class="acct-head">${avatar(u, 72)}<div><h1>${esc(u.name)}</h1>
<p class="meta">${esc(ROLE_NAMES[u.role] || "Member")} · joined ${when(u.created_at)} · ${visiblePosts(u.id)} posts${u.status === "banned" ? " · banned" : ""}</p></div></div>
${u.bio ? `<div class="prose">${richText(u.bio)}</div>` : ""}
${recent.length ? `<h2>Recent topics</h2><ul class="plain">${recent.map((t) => `<li><a href="/forum/t/${t.id}">${esc(t.title)}</a> <span class="muted small">${when(t.last_at)}</span></li>`).join("")}</ul>` : ""}
</section>`,
    );
  }

  // Everything below needs a signed-in person.
  if (!me) return req.method === "GET" ? ctx.go("/account/") : ctx.go("/account/", "Sign in first.");

  if (req.method === "POST" && p === "/account/profile") {
    const name = cleanName(form.name);
    if (!name) return accountPage(ctx, { kind: "bad", text: "Use 1 to 40 letters, numbers, spaces, dots, dashes or apostrophes for your name." });
    const bio = String(form.bio || "").slice(0, 400);
    if (hasLink(bio) && !isStaff(me) && visiblePosts(me.id) < Number(setting("links_after")))
      return accountPage(ctx, { kind: "bad", text: "Links in your profile open up after you've posted a few times." });
    run("UPDATE users SET name = ?, bio = ? WHERE id = ?", name, bio, me.id);
    return ctx.go("/account/", "Profile saved.");
  }
  if (req.method === "POST" && p === "/account/avatar") {
    const wait = limits.take("avatar:" + me.id, 10, 3600e3);
    if (wait) return ctx.go("/account/", `Too many uploads. Try again in ${waitText(wait)}.`);
    const m = String(form.image || "").match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return ctx.go("/account/", "That picture didn't come through. Try a PNG, JPEG or WebP file.");
    const buf = Buffer.from(m[2], "base64");
    const magic =
      buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "png"
      : buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff ? "jpg"
      : buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP" ? "webp"
      : null;
    if (!magic || buf.length > 400_000) return ctx.go("/account/", "That picture didn't work. Use a PNG, JPEG or WebP under 400 KB.");
    const file = `${randomBytes(16).toString("hex")}.${magic}`;
    writeFileSync(path.join(AVATARS, file), buf, { mode: 0o600 });
    if (me.avatar) try { unlinkSync(path.join(AVATARS, me.avatar)); } catch {}
    run("UPDATE users SET avatar = ? WHERE id = ?", file, me.id);
    return ctx.go("/account/", "Picture saved.");
  }
  if (req.method === "POST" && p === "/account/avatar/remove") {
    if (me.avatar) try { unlinkSync(path.join(AVATARS, me.avatar)); } catch {}
    run("UPDATE users SET avatar = NULL WHERE id = ?", me.id);
    return ctx.go("/account/", "Picture removed.");
  }
  if (req.method === "POST" && p === "/account/password") {
    const wait = limits.take("pw:" + me.id, 10, 3600e3);
    if (wait) return accountPage(ctx, { kind: "bad", text: `Too many tries. Wait ${waitText(wait)}.` });
    if (me.pass && !(await checkPassword(String(form.current || ""), me.pass))) return accountPage(ctx, { kind: "bad", text: "Your current password wasn't right." });
    const err = checkNewPassword(String(form.password || ""), me.email);
    if (err) return accountPage(ctx, { kind: "bad", text: err });
    const pass = await hashPassword(String(form.password));
    tx(() => {
      run("UPDATE users SET pass = ? WHERE id = ?", pass, me.id);
      run("DELETE FROM sessions WHERE user_id = ? AND hash != ?", me.id, me.sid);
    });
    log(me.id, "changed password");
    return ctx.go("/account/", "Password saved. Other devices were signed out.");
  }
  if (req.method === "POST" && p === "/account/redeem") {
    const wait = limits.take("redeem:" + me.id, 10, 3600e3) || limits.take("redeem-ip:" + ip, 20, 3600e3);
    if (wait) return accountPage(ctx, { kind: "bad", text: `Too many tries. Wait ${waitText(wait)}.` });
    let msg;
    try {
      msg = tx(() => {
        const f = findCode(form.code, me.id);
        if (f.error) throw Object.assign(new Error(f.error), { code: "CODE" });
        useCode(f.code, me.id);
        const prod = f.code.product_id && get("SELECT name FROM products WHERE id = ?", f.code.product_id);
        return prod ? `Code accepted. You now have ${prod.name}.` : "Code accepted.";
      });
    } catch (e) {
      return accountPage(ctx, { kind: "bad", text: e.code === "CODE" ? e.message : "That didn't work. Try again." });
    }
    log(me.id, "used a code");
    return ctx.go("/account/", msg);
  }
  if (req.method === "GET" && p === "/account/data.json") {
    const data = {
      account: { id: me.id, email: me.email, name: me.name, bio: me.bio, role: me.role, status: me.status, created_at: new Date(me.created_at).toISOString(), google: !!me.google_sub },
      access: all("SELECT p.name, up.source, up.at FROM user_products up JOIN products p ON p.id = up.product_id WHERE up.user_id = ?", me.id),
      topics: all("SELECT id, title, created_at FROM threads WHERE user_id = ?", me.id),
      posts: all("SELECT id, thread_id, body, created_at, edited_at, hidden FROM posts WHERE user_id = ?", me.id),
      reports_made: all("SELECT post_id, reason, created_at FROM reports WHERE user_id = ?", me.id),
    };
    return ctx.send(200, JSON.stringify(data, null, 2), { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="my-account.json"' });
  }
  if (req.method === "POST" && p === "/account/delete") {
    if (me.role === "owner") return accountPage(ctx, { kind: "bad", text: "The owner's account can't be deleted here. Hand the site to someone else in Sprout first." });
    if (form.confirm !== "DELETE") return accountPage(ctx, { kind: "bad", text: "Type DELETE to confirm." });
    if (me.pass && !(await checkPassword(String(form.password || ""), me.pass))) return accountPage(ctx, { kind: "bad", text: "That password wasn't right." });
    if (me.avatar) try { unlinkSync(path.join(AVATARS, me.avatar)); } catch {}
    tx(() => {
      run("UPDATE posts SET user_id = NULL WHERE user_id = ?", me.id);
      run("UPDATE threads SET user_id = NULL WHERE user_id = ?", me.id);
      run("DELETE FROM users WHERE id = ?", me.id);
    });
    log(null, "an account was deleted by its owner", `#${me.id}`);
    ctx.out.cookies.push(cookie(req, SESSION, "", 0));
    return ctx.go("/account/", "Your account was deleted.");
  }
  return ctx.notFound();
}

// ---------- forum ----------
const PER_THREADS = 30, PER_POSTS = 25;

function pager(base, pageNo, total, per) {
  const pages = Math.max(1, Math.ceil(total / per));
  if (pages < 2) return "";
  const link = (n, label) => (n === pageNo ? `<span aria-current="page">${label}</span>` : `<a href="${base}?page=${n}">${label}</a>`);
  const items = [];
  if (pageNo > 1) items.push(link(pageNo - 1, "Previous"));
  for (let n = Math.max(1, pageNo - 2); n <= Math.min(pages, pageNo + 2); n++) items.push(link(n, String(n)));
  if (pageNo < pages) items.push(link(pageNo + 1, "Next"));
  return `<nav class="pager" aria-label="Pages">${items.join(" ")}</nav>`;
}

function postLimits(me, kind) {
  if (isStaff(me)) return 0;
  if (kind === "thread") return limits.take("thread:" + me.id, 1, 60e3) || limits.take("thread-day:" + me.id, 10, 864e5);
  return limits.take("reply:" + me.id, 1, 15e3) || limits.take("reply-hour:" + me.id, 40, 3600e3);
}
function bodyProblem(me, text, max = 10000) {
  const t = String(text || "").trim();
  if (!t) return "Write something first.";
  if (t.length > max) return `Keep it under ${max.toLocaleString()} characters.`;
  if (!isStaff(me) && hasLink(t) && visiblePosts(me.id) < Number(setting("links_after")))
    return `New members can post links after ${setting("links_after")} posts. Remove the link for now.`;
  return null;
}

async function forumRoutes(ctx, p) {
  const { req, url, form, me } = ctx;
  const c = ctx.csrf();
  const pageNo = Math.max(1, Math.min(10000, parseInt(url.searchParams.get("page") || "1", 10) || 1));

  if (req.method === "GET" && p === "/forum/") {
    const cats = all("SELECT * FROM categories ORDER BY position, name").filter((x) => canRead(x, me));
    const rows = cats.map((x) => {
      const n = get("SELECT count(*) n, max(last_at) last FROM threads WHERE category_id = ? AND hidden = 0", x.id);
      const lock = x.read_need !== "all" ? `<span class="tag">${x.read_need === "product" ? "Early access" : x.read_need === "staff" ? "Team only" : "Members"}</span>` : "";
      return `<li><a href="/forum/c/${esc(x.slug)}"><strong>${esc(x.name)} ${lock}</strong><span>${esc(x.about)}</span><small>${n.n} topics${n.last ? ` · last ${when(n.last).replace(/<[^>]+>/g, "")}` : ""}</small></a></li>`;
    });
    const hiddenCount = all("SELECT id FROM categories").length - cats.length;
    return ctx.show(
      ctx.site.forumName,
      `<section><h1>${esc(ctx.site.forumName)}</h1>
${me ? "" : `<p class="lede"><a href="/account/">Sign in</a> or <a href="/account/join">make an account</a> to join in.</p>`}
${me && me.status === "pending" ? `<p class="flash warn">Your account is waiting for approval, so you can read but not post yet.</p>` : ""}
<ul class="cards">${rows.join("") || "<li><p>No categories yet.</p></li>"}</ul>
${hiddenCount > 0 && !me ? `<p class="muted small">Some areas are for members only.</p>` : ""}
</section>`,
      { flash: ctx.flashFrom() },
    );
  }

  const cm = p.match(/^\/forum\/c\/([a-z0-9-]{1,60})$/);
  if (cm) {
    const cat = get("SELECT * FROM categories WHERE slug = ?", cm[1]);
    if (!cat || !canRead(cat, me)) return me ? ctx.notFound() : ctx.go("/account/?next=" + encodeURIComponent(p));
    if (req.method === "POST") {
      if (!canPost(cat, me)) return ctx.go(p, "You can't start topics here.");
      const title = String(form.title || "").replace(/\s+/g, " ").trim();
      const problem = !title || title.length > 120 ? "Give the topic a title of up to 120 characters." : bodyProblem(me, form.body) || (hasLink(title) && !isStaff(me) && visiblePosts(me.id) < Number(setting("links_after")) ? "Leave links out of the title." : null);
      const wait = problem ? 0 : postLimits(me, "thread");
      if (problem || wait) return showCategory(ctx, cat, pageNo, { kind: "bad", text: problem || `You're posting fast. Wait ${waitText(wait)}.` }, { title, body: form.body });
      const tid = tx(() => {
        const now = Date.now();
        const t = run("INSERT INTO threads (category_id, user_id, title, created_at, last_at) VALUES (?, ?, ?, ?, ?)", cat.id, me.id, title, now, now);
        const id = Number(t.lastInsertRowid);
        run("INSERT INTO posts (thread_id, user_id, body, created_at) VALUES (?, ?, ?, ?)", id, me.id, String(form.body).trim(), now);
        return id;
      });
      return ctx.go(`/forum/t/${tid}`);
    }
    return showCategory(ctx, cat, pageNo, ctx.flashFrom());
  }

  const tm = p.match(/^\/forum\/t\/(\d+)(\/mod)?$/);
  if (tm) {
    const t = get("SELECT * FROM threads WHERE id = ?", Number(tm[1]));
    const cat = t && get("SELECT * FROM categories WHERE id = ?", t.category_id);
    if (!t || !cat || !canRead(cat, me) || (t.hidden && !isStaff(me))) return me || !t ? ctx.notFound() : ctx.go("/account/?next=" + encodeURIComponent(p));
    if (req.method === "POST" && tm[2]) {
      if (!isStaff(me)) return ctx.notFound();
      const a = String(form.action || "");
      const flip = { pin: ["pinned", 1], unpin: ["pinned", 0], lock: ["locked", 1], unlock: ["locked", 0], hide: ["hidden", 1], unhide: ["hidden", 0] }[a];
      if (flip) {
        run(`UPDATE threads SET ${flip[0]} = ? WHERE id = ?`, flip[1], t.id);
        log(me.id, `${a} topic`, `#${t.id} ${t.title}`);
        return ctx.go(`/forum/t/${t.id}`, "Done.");
      }
      if (a === "move") {
        const to = get("SELECT * FROM categories WHERE id = ?", Number(form.to));
        if (!to) return ctx.go(`/forum/t/${t.id}`, "Pick a category.");
        run("UPDATE threads SET category_id = ? WHERE id = ?", to.id, t.id);
        log(me.id, "moved topic", `#${t.id} to ${to.name}`);
        return ctx.go(`/forum/t/${t.id}`, `Moved to ${to.name}.`);
      }
      return ctx.go(`/forum/t/${t.id}`);
    }
    if (req.method === "POST") {
      if (!canPost(cat, me)) return ctx.go(`/forum/t/${t.id}`, "You can't reply here.");
      if (t.locked && !isStaff(me)) return ctx.go(`/forum/t/${t.id}`, "This topic is locked.");
      const problem = bodyProblem(me, form.body);
      const wait = problem ? 0 : postLimits(me, "reply");
      if (problem || wait) return showThread(ctx, t, cat, pageNo, { kind: "bad", text: problem || `You're posting fast. Wait ${waitText(wait)}.` }, form.body);
      tx(() => {
        const now = Date.now();
        run("INSERT INTO posts (thread_id, user_id, body, created_at) VALUES (?, ?, ?, ?)", t.id, me.id, String(form.body).trim(), now);
        run("UPDATE threads SET last_at = ?, replies = replies + 1 WHERE id = ?", now, t.id);
      });
      const n = get("SELECT count(*) n FROM posts WHERE thread_id = ?", t.id).n;
      return ctx.go(`/forum/t/${t.id}?page=${Math.ceil(n / PER_POSTS)}#end`);
    }
    return showThread(ctx, t, cat, pageNo, ctx.flashFrom());
  }

  const pm = p.match(/^\/forum\/p\/(\d+)\/(edit|remove|restore|report)$/);
  if (pm) {
    const post = get("SELECT * FROM posts WHERE id = ?", Number(pm[1]));
    const t = post && get("SELECT * FROM threads WHERE id = ?", post.thread_id);
    const cat = t && get("SELECT * FROM categories WHERE id = ?", t.category_id);
    if (!post || !cat || !canRead(cat, me) || (t.hidden && !isStaff(me))) return ctx.notFound();
    if (!me) return ctx.go("/account/");
    const mine = post.user_id === me.id;
    const back = `/forum/t/${t.id}#p${post.id}`;
    const act = pm[2];
    if (act === "edit") {
      if (!(mine && !post.hidden) && !canManage(me)) return ctx.notFound();
      if (req.method === "GET")
        return ctx.show(
          "Edit post",
          `<section class="reading"><h1>Edit post</h1><p class="meta">In <a href="/forum/t/${t.id}">${esc(t.title)}</a></p>
<form method="post" class="card stack">${hidden("csrf", c)}<label>Post<textarea name="body" rows="10" maxlength="10000" required>${esc(post.body)}</textarea></label><button class="btn">Save</button> <a href="${back}">Cancel</a></form></section>`,
        );
      if (req.method !== "POST") return ctx.notFound();
      const problem = bodyProblem(me, form.body);
      if (problem) return ctx.go(back, problem);
      run("UPDATE posts SET body = ?, edited_at = ? WHERE id = ?", String(form.body).trim(), Date.now(), post.id);
      if (!mine) log(me.id, "edited a post", `#${post.id}`);
      return ctx.go(back, "Saved.");
    }
    if (req.method !== "POST") return ctx.notFound();
    if (act === "remove") {
      if (!mine && !isStaff(me)) return ctx.notFound();
      run("UPDATE posts SET hidden = ? WHERE id = ?", mine ? "author" : "team", post.id);
      if (!mine) log(me.id, "hid a post", `#${post.id} in ${t.title}`);
      return ctx.go(back, "Post removed.");
    }
    if (act === "restore") {
      if (!isStaff(me)) return ctx.notFound();
      run("UPDATE posts SET hidden = NULL WHERE id = ?", post.id);
      log(me.id, "restored a post", `#${post.id}`);
      return ctx.go(back, "Post restored.");
    }
    if (act === "report") {
      const reason = String(form.reason || "").trim().slice(0, 300);
      if (!reason) return ctx.go(back, "Say briefly what's wrong with the post.");
      const wait = limits.take("report:" + me.id, 10, 3600e3);
      if (wait) return ctx.go(back, `Too many reports. Wait ${waitText(wait)}.`);
      if (get("SELECT 1 FROM reports WHERE post_id = ? AND user_id = ? AND closed_at IS NULL", post.id, me.id)) return ctx.go(back, "You've already reported this post.");
      run("INSERT INTO reports (post_id, user_id, reason, created_at) VALUES (?, ?, ?, ?)", post.id, me.id, reason, Date.now());
      return ctx.go(back, "Thanks. The site's team will look at it.");
    }
  }

  if (req.method === "GET" && p === "/forum/new") {
    const cats = all("SELECT * FROM categories ORDER BY position, name").filter((x) => canPost(x, me));
    if (!me) return ctx.go("/account/?next=/forum/new");
    if (!cats.length) return ctx.go("/forum/", "There's nowhere you can start a topic yet.");
    return ctx.go(`/forum/c/${cats[0].slug}#new`);
  }
  return ctx.notFound();
}

function showCategory(ctx, cat, pageNo, flash, draft = {}) {
  const { me } = ctx;
  const staff = isStaff(me);
  const total = get(`SELECT count(*) n FROM threads WHERE category_id = ?${staff ? "" : " AND hidden = 0"}`, cat.id).n;
  const rows = all(
    `SELECT t.*, u.name, u.avatar FROM threads t LEFT JOIN users u ON u.id = t.user_id
     WHERE t.category_id = ?${staff ? "" : " AND t.hidden = 0"} ORDER BY t.pinned DESC, t.last_at DESC LIMIT ? OFFSET ?`,
    cat.id,
    PER_THREADS,
    (pageNo - 1) * PER_THREADS,
  );
  const list = rows
    .map(
      (t) => `<li class="topic${t.hidden ? " is-hidden" : ""}">${avatar(t, 36)}<div><a href="/forum/t/${t.id}"><strong>${esc(t.title)}</strong></a>
${t.pinned ? `<span class="tag">Pinned</span>` : ""}${t.locked ? `<span class="tag">Locked</span>` : ""}${t.hidden ? `<span class="tag">Hidden</span>` : ""}
<p class="meta">${t.user_id ? `<a href="/account/u/${t.user_id}">${esc(t.name)}</a>` : "Deleted account"} · ${t.replies} ${t.replies === 1 ? "reply" : "replies"} · last ${when(t.last_at)}</p></div></li>`,
    )
    .join("");
  const can = canPost(cat, me);
  const newForm = can
    ? `<details id="new" class="card"${draft.title || draft.body ? " open" : ""}><summary class="btn">Start a topic</summary>
<form method="post" class="stack">${hidden("csrf", ctx.csrf())}
<label>Title<input name="title" required maxlength="120" value="${esc(draft.title || "")}"></label>
<label>Post<textarea name="body" rows="8" required maxlength="10000">${esc(draft.body || "")}</textarea></label>
<p class="muted small">Plain text. Web links are turned into links${isStaff(me) ? "" : ` once you've posted ${esc(setting("links_after"))} times`}.</p>
<button class="btn">Post topic</button></form></details>`
    : me
      ? me.status === "pending"
        ? `<p class="muted">Your account is waiting for approval before you can post.</p>`
        : `<p class="muted">Only some members can start topics here.</p>`
      : `<p><a href="/account/?next=/forum/c/${esc(cat.slug)}">Sign in</a> to start a topic.</p>`;
  return ctx.show(
    cat.name,
    `<section><p class="eyebrow"><a href="/forum/">${esc(ctx.site.forumName)}</a></p><h1>${esc(cat.name)}</h1>${cat.about ? `<p class="lede">${esc(cat.about)}</p>` : ""}
${newForm}
<ul class="topics">${list || `<li class="empty">No topics yet. Be the first.</li>`}</ul>
${pager(`/forum/c/${esc(cat.slug)}`, pageNo, total, PER_THREADS)}</section>`,
    { flash, status: flash && flash.kind === "bad" ? 400 : 200 },
  );
}

function showThread(ctx, t, cat, pageNo, flash, draft = "") {
  const { me } = ctx;
  const staff = isStaff(me);
  const c = ctx.csrf();
  const total = get("SELECT count(*) n FROM posts WHERE thread_id = ?", t.id).n;
  const posts = all(
    `SELECT p.*, u.name, u.avatar, u.role, u.status FROM posts p LEFT JOIN users u ON u.id = p.user_id
     WHERE p.thread_id = ? ORDER BY p.id LIMIT ? OFFSET ?`,
    t.id,
    PER_POSTS,
    (pageNo - 1) * PER_POSTS,
  );
  const html = posts
    .map((x) => {
      const mine = me && x.user_id === me.id;
      const who = x.user_id ? `<a href="/account/u/${x.user_id}">${esc(x.name)}</a>${x.role !== "member" ? ` <span class="tag">${esc(ROLE_NAMES[x.role])}</span>` : ""}` : "Deleted account";
      const removed = x.hidden ? `<p class="muted"><em>${x.hidden === "author" ? "Removed by its author." : "Hidden by the site's team."}</em></p>` : "";
      const body = x.hidden && !staff ? removed : `${removed}<div class="prose${x.hidden ? " is-hidden" : ""}">${richText(x.body)}</div>`;
      const tools = [];
      if (me && !x.hidden && (mine || canManage(me))) tools.push(`<a href="/forum/p/${x.id}/edit">Edit</a>`);
      if (me && !x.hidden && (mine || staff)) tools.push(`<form method="post" action="/forum/p/${x.id}/remove">${hidden("csrf", c)}<button class="link">${mine ? "Remove" : "Hide"}</button></form>`);
      if (staff && x.hidden) tools.push(`<form method="post" action="/forum/p/${x.id}/restore">${hidden("csrf", c)}<button class="link">Restore</button></form>`);
      if (me && !mine && !x.hidden && me.status === "active")
        tools.push(`<details class="report"><summary>Report</summary><form method="post" action="/forum/p/${x.id}/report" class="row">${hidden("csrf", c)}<input name="reason" maxlength="300" required placeholder="What's wrong?" aria-label="What's wrong with this post?"><button class="btn small">Send</button></form></details>`);
      return `<article class="post" id="p${x.id}">${avatar(x, 40)}<div class="post-main"><p class="meta">${who} · ${when(x.created_at)}${x.edited_at ? " · edited" : ""}</p>${body}${tools.length ? `<div class="tools">${tools.join("")}</div>` : ""}</div></article>`;
    })
    .join("");
  const can = canPost(cat, me) && (!t.locked || staff);
  const reply = can
    ? `<form method="post" class="card stack" id="end">${hidden("csrf", c)}<label>Your reply<textarea name="body" rows="6" required maxlength="10000">${esc(draft || "")}</textarea></label><button class="btn">Post reply</button></form>`
    : t.locked
      ? `<p class="muted" id="end">This topic is locked.</p>`
      : me
        ? `<p class="muted" id="end">${me.status === "pending" ? "Your account is waiting for approval before you can post." : "Only some members can reply here."}</p>`
        : `<p id="end"><a href="/account/?next=/forum/t/${t.id}">Sign in</a> to reply.</p>`;
  const mod = staff
    ? `<details class="card modbox"><summary>Team tools</summary><form method="post" action="/forum/t/${t.id}/mod" class="row wrap">${hidden("csrf", c)}
<button class="btn small" name="action" value="${t.pinned ? "unpin" : "pin"}">${t.pinned ? "Unpin" : "Pin"}</button>
<button class="btn small" name="action" value="${t.locked ? "unlock" : "lock"}">${t.locked ? "Unlock" : "Lock"}</button>
<button class="btn small" name="action" value="${t.hidden ? "unhide" : "hide"}">${t.hidden ? "Show topic" : "Hide topic"}</button>
</form><form method="post" action="/forum/t/${t.id}/mod" class="row">${hidden("csrf", c)}${hidden("action", "move")}
${select("to", t.category_id, all("SELECT id, name FROM categories ORDER BY position, name").map((x) => [x.id, x.name]), "Move to")}<button class="btn small">Move</button></form></details>`
    : "";
  return ctx.show(
    t.title,
    `<section class="thread"><p class="eyebrow"><a href="/forum/">${esc(ctx.site.forumName)}</a> › <a href="/forum/c/${esc(cat.slug)}">${esc(cat.name)}</a></p>
<h1>${esc(t.title)}</h1>
<p class="meta">${t.pinned ? `<span class="tag">Pinned</span> ` : ""}${t.locked ? `<span class="tag">Locked</span> ` : ""}${t.hidden ? `<span class="tag">Hidden</span> ` : ""}${total} ${total === 1 ? "post" : "posts"}</p>
${mod}
${html}
${pager(`/forum/t/${t.id}`, pageNo, total, PER_POSTS)}
${reply}</section>`,
    { flash, status: flash && flash.kind === "bad" ? 400 : 200 },
  );
}

// ---------- start ----------
const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    const status = e.status || 500;
    if (status === 500) console.error("people:", e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e);
    if (!res.headersSent) {
      res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(status === 413 ? "That was too big to send." : "Something went wrong. Try again.");
    }
  });
});
server.headersTimeout = 20000;
server.requestTimeout = 30000;
server.listen(PORT, "0.0.0.0", () => console.log(`Sprout people service on :${PORT}`));
