// Sprout people service: page layout and safe text.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Plain text in, safe HTML out: paragraphs, line breaks, and web links that
// can't run code. Nothing else is allowed through.
export function richText(text) {
  const blocks = String(text || "").replace(/\r\n?/g, "\n").trim().split(/\n{2,}/);
  return blocks
    .map((b) => {
      let h = esc(b);
      h = h.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => {
        const raw = u.replace(/&amp;/g, "&");
        return `<a href="${esc(raw)}" rel="nofollow ugc noopener noreferrer" target="_blank">${u}</a>`;
      });
      return `<p>${h.replace(/\n/g, "<br>")}</p>`;
    })
    .join("\n");
}

export const hasLink = (t) => /\bhttps?:\/\/|\bwww\.[a-z0-9-]+\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|ru|cn|top|info|biz)\b/i.test(String(t));

export function when(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const s = (Date.now() - ms) / 1000;
  const iso = d.toISOString();
  let rel;
  if (s < 60) rel = "just now";
  else if (s < 3600) rel = `${Math.floor(s / 60)} min ago`;
  else if (s < 86400) rel = `${Math.floor(s / 3600)} h ago`;
  else if (s < 86400 * 7) rel = `${Math.floor(s / 86400)} d ago`;
  else rel = d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
  return `<time datetime="${iso}">${rel}</time>`;
}

export function avatar(u, size = 40) {
  if (u && u.avatar) return `<img class="av" src="/account/avatar/${esc(u.avatar)}" width="${size}" height="${size}" alt="">`;
  const letter = esc(((u && u.name) || "?").trim().charAt(0).toUpperCase() || "?");
  return `<span class="av av-letter" style="width:${size}px;height:${size}px" aria-hidden="true">${letter}</span>`;
}

export function page({ site, title, me, body, flash, wide }) {
  const siteName = esc(site.name || "My site");
  const t = title ? `${esc(title)} · ${siteName}` : siteName;
  const who = me
    ? `<a href="/account/" class="acct">${avatar(me, 24)}<span>${esc(me.name)}</span></a>`
    : `<a href="/account/" class="acct">Sign in</a>`;
  const forumLink = site.forumOn ? `<a href="/forum/">${esc(site.forumName || "Forum")}</a>` : "";
  const staff = me && ["owner", "admin", "moderator"].includes(me.role) ? `<a href="/account/admin/">Manage</a>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="${title && /^(Sign in|Join|Your account|Manage)/.test(title) ? "noindex" : "index"}">
<title>${t}</title>
<link rel="stylesheet" href="/site.css">
<link rel="stylesheet" href="/account/people.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="shell top-row">
<a class="brand" href="/">${siteName}</a>
<nav aria-label="Main"><a href="/">Home</a>${forumLink}${staff}${who}</nav>
</div></header>
<main id="main" class="shell${wide ? " wide" : ""}">
${flash ? `<p class="flash ${esc(flash.kind || "ok")}" role="status">${esc(flash.text)}</p>` : ""}
${body}
</main>
<footer class="foot"><div class="shell foot-row"><p>${siteName}</p><nav aria-label="Footer"><a href="/help/">Help</a></nav></div></footer>
<script src="/account/people.js" defer></script>
</body>
</html>`;
}

export const hidden = (name, value) => `<input type="hidden" name="${esc(name)}" value="${esc(value)}">`;

export function select(name, value, options, label) {
  return `<select name="${esc(name)}"${label ? ` aria-label="${esc(label)}"` : ""}>${options
    .map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? " selected" : ""}>${esc(l)}</option>`)
    .join("")}</select>`;
}
