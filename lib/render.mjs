// Turns a page (blocks.mjs format) into a full HTML preview in the chosen look.
// Every value is escaped; AI text can never add HTML or scripts. Drawings are SVG that
// svg.mjs rebuilds from a short list of safe shapes, here and again on the server.
import { cleanSvg, pixelsToSvg } from "./svg.mjs";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Made-up details the AI marked "(sample)" get a small, quiet tag, so they're easy to spot and swap.
const TAG = '<span class="sample" title="A made-up detail: swap it for your own">sample</span>';
const txt = (s) => esc(s).replace(/\s?\(sample\)/gi, " " + TAG);

// One sample tag per card or section is enough: more just clutters the page.
function oneSample(html) {
  const n = html.split(TAG).length - 1;
  if (n <= 1) return html;
  let seen = false;
  return html.split(" " + TAG).map((part, i) => (i === 0 ? part : (seen ? "" : ((seen = true), " " + TAG)) + part)).join("");
}

// A section heading with its small drawing beside it, so the drawing never floats alone.
const head = (a, title) => {
  const pic = art(a, "text-art");
  const h = title ? `<h2>${txt(title)}</h2>` : "";
  return pic ? `<div class="blk-head">${pic}${h}</div>` : h;
};

const paras = (s) =>
  String(s || "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${txt(p).replace(/\n/g, "<br>")}</p>`)
    .join("");

// A drawing ("art") on a block or card. Only already-drawn art is shown here: icon names
// are turned into drawings on the server, so the try-it page shows those as nothing.
function art(a, cls) {
  if (!a || typeof a !== "object") return "";
  let svg = "";
  if (typeof a.svg === "string") svg = cleanSvg(a.svg, { prefix: "r" + String(a.id || "x").replace(/[^a-z0-9]/gi, "") });
  else if (Array.isArray(a.pixels)) svg = cleanSvg(pixelsToSvg(a.pixels, a.palette), { prefix: "p" });
  // A plain line icon reads best smaller than a full drawing in the big art spots.
  const icon = typeof a.from === "string" && a.from.startsWith("line:") ? " is-line" : "";
  return svg ? `<div class="art ${cls}${icon}" aria-hidden="true">${svg}</div>` : "";
}

export const LOOKS = ["plain", "dark-bento", "clean-light", "journal", "tiles", "poster"];

const initials = (name) =>
  String(name || "")
    .replace(/\(sample\)/gi, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();

function block(b) {
  // A band of numbers is always filled with the main colour.
  const style = b.type === "Stats" && b.layout === "band" ? "accent" : b.style || "plain";
  const cls = `blk ${esc(b.type.toLowerCase())} st-${esc(style)}${b.layout ? ` lay-${esc(b.layout)}` : ""}`;
  switch (b.type) {
    case "Hero":
    {
      const pic = art(b.art, "hero-art");
      const btn = b.label ? `<p class="hero-cta"><a class="btn" href="${esc(b.href || "#")}">${esc(b.label)}</a></p>` : "";
      const inner = `${b.eyebrow ? `<div class="eyebrow">${esc(b.eyebrow)}</div>` : ""}<h1>${txt(b.title)}</h1>${paras(b.body)}${btn}`;
      if (pic && (!b.layout || b.layout === "split")) return `<section class="${cls} has-art"><div class="hero-text">${inner}</div>${pic}</section>`;
      return `<section class="${cls}">${pic}<div class="hero-text">${inner}</div></section>`;
    }
    case "Text":
      if (b.layout === "quote")
        return oneSample(`<section class="${cls}"><blockquote>${paras(b.body)}${b.title ? `<cite>${txt(b.title)}</cite>` : ""}</blockquote></section>`);
      if (b.layout === "split") return oneSample(`<section class="${cls}"><div class="side">${head(b.art, b.title)}</div><div class="main">${paras(b.body)}</div></section>`);
      return oneSample(`<section class="${cls}">${head(b.art, b.title)}${paras(b.body)}</section>`);
    case "Stats":
      return `<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}<div class="stat-row">${(b.items || [])
        .map((it) => `<div class="stat"><b>${txt(it.value)}</b><span>${txt(it.label)}</span></div>`)
        .join("")}</div></section>`;
    case "Banner":
      return oneSample(
        `<section class="${cls.replace(/st-[a-z]+/, "st-accent")}"><div class="banner-text"><h2>${txt(b.title)}</h2>${paras(b.body)}</div>${b.label ? `<a class="btn" href="${esc(b.href || "#")}">${esc(b.label)}</a>` : ""}</section>`,
      );
    case "Cards":
      return `<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}<div class="grid">${(b.items || [])
        .map((it) => oneSample(b.layout === "rows" ? `<div class="card row-card">${art(it.art, "row-art")}<div class="row-text"><h3>${txt(it.title)}</h3>${paras(it.body)}</div></div>` : `<div class="card">${art(it.art, "card-art")}<h3>${txt(it.title)}</h3>${paras(it.body)}</div>`))
        .join("")}</div></section>`;
    case "Button":
      return `<section class="${cls}"><a class="btn" href="${esc(b.href)}">${esc(b.label)}</a></section>`;
    case "Image":
      return b.src
        ? `<figure class="${cls}"><img src="${esc(b.src)}" alt="${esc(b.alt)}">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}</figure>`
        : b.art && art(b.art, "big")
          ? `<figure class="${cls} drawn">${art(b.art, "big")}${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}</figure>`
          : `<figure class="${cls} empty"><div class="ph">Photo: ${esc(b.alt || "add an image")}</div>${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}</figure>`;
    case "Divider":
      return `<hr class="${cls}">`;
    case "Menu": {
      let group = null;
      const rows = (b.items || [])
        .map((it) => {
          const g = it.group && it.group !== group ? ((group = it.group), `<h3 class="menu-group">${txt(it.group)}</h3>`) : "";
          return `${g}<div class="menu-item"><div class="mi-top"><span class="mi-name">${txt(it.name)}</span><span class="mi-dots" aria-hidden="true"></span>${it.price ? `<span class="mi-price">${txt(it.price)}</span>` : ""}</div>${it.note ? `<p class="mi-note">${txt(it.note)}</p>` : ""}</div>`;
        })
        .join("");
      return oneSample(`<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}${b.body ? `<div class="intro">${paras(b.body)}</div>` : ""}<div class="menu-list">${rows}</div></section>`);
    }
    case "FAQ":
      return `<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}<div class="faq-list">${(b.items || [])
        .map((it, j) => `<details class="faq-item"${j === 0 ? " open" : ""}><summary>${txt(it.q)}</summary><div class="faq-a">${paras(it.a)}</div></details>`)
        .join("")}</div></section>`;
    case "Quotes":
      return `<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}<div class="quote-grid">${(b.items || [])
        .map((it) => oneSample(`<figure class="card quote-card"><blockquote>${paras(it.quote)}</blockquote>${it.name || it.role ? `<figcaption>${it.name ? `<b>${txt(it.name)}</b>` : ""}${it.role ? `<span>${txt(it.role)}</span>` : ""}</figcaption>` : ""}</figure>`))
        .join("")}</div></section>`;
    case "Hours":
      return oneSample(`<section class="${cls}"><div class="hours-main">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}${b.body ? `<div class="hours-note">${paras(b.body)}</div>` : ""}</div><dl class="hours-list">${(b.items || [])
        .map((it) => `<div class="hours-row"><dt>${txt(it.day)}</dt><dd>${txt(it.time || "")}</dd></div>`)
        .join("")}</dl></section>`);
    case "Team":
      return `<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}<div class="grid team-grid">${(b.items || [])
        .map((it) => oneSample(`<div class="card person">${art(it.art, "person-art") || `<div class="avatar" aria-hidden="true">${esc(initials(it.name))}</div>`}<div class="person-text"><h3>${txt(it.name)}</h3>${it.role ? `<div class="role">${txt(it.role)}</div>` : ""}${paras(it.body)}</div></div>`))
        .join("")}</div></section>`;
    case "Products":
      return `<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}<div class="grid product-grid">${(b.items || [])
        .map((it) => oneSample(`<div class="card product">${art(it.art, "product-art")}<div class="product-text"><div class="product-top"><h3>${txt(it.name)}</h3>${it.price ? `<span class="price">${txt(it.price)}</span>` : ""}</div>${paras(it.body)}${it.label ? `<a class="btn small" href="${esc(it.href || "#")}">${esc(it.label)}</a>` : ""}</div></div>`))
        .join("")}</div></section>`;
    case "Events":
      return `<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}<div class="event-list">${(b.items || [])
        .map((it) => oneSample(`<div class="card event"><div class="event-date">${txt(it.date || "")}</div><div class="event-text"><h3>${txt(it.title)}</h3>${it.place ? `<div class="place">${txt(it.place)}</div>` : ""}${paras(it.body)}</div>${it.label ? `<a class="btn small" href="${esc(it.href || "#")}">${esc(it.label)}</a>` : ""}</div>`))
        .join("")}</div></section>`;
    case "Logos":
      return `<section class="${cls}">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}<div class="logo-strip">${(b.items || [])
        .map((it) => `<div class="logo">${art(it.art, "logo-art")}<span>${txt(it.name)}</span></div>`)
        .join("")}</div></section>`;
    case "Contact": {
      const rows = [
        b.phone ? `<div class="c-row"><span class="c-label">Phone</span><a href="tel:${esc(b.phone.replace(/[^0-9+]/g, ""))}">${txt(b.phone)}</a></div>` : "",
        b.email ? `<div class="c-row"><span class="c-label">Email</span><a href="mailto:${esc(b.email)}">${txt(b.email)}</a></div>` : "",
        b.address ? `<div class="c-row"><span class="c-label">Find us</span><span>${txt(b.address)}</span></div>` : "",
        b.hours ? `<div class="c-row"><span class="c-label">Hours</span><span>${txt(b.hours)}</span></div>` : "",
      ].join("");
      return `<section class="${cls}"><div class="contact-main">${b.title ? `<h2>${txt(b.title)}</h2>` : ""}${oneSample(paras(b.body))}${b.label ? `<a class="btn" href="${esc(b.href || "#")}">${esc(b.label)}</a>` : ""}</div><div class="contact-rows">${rows}</div></section>`;
    }
    default:
      return "";
  }
}

// The site's colours and design; a draft with a suggested style previews that instead.
// (Built by hand so the try-it page, which loads this file in the browser, needs no other module.)
function styleHref(c, d) {
  const q = new URLSearchParams();
  if (c?.main) q.set("main", c.main);
  if (c?.second) q.set("second", c.second);
  for (const [k, v] of Object.entries(d || {})) if (typeof v === "string") q.set(k, v);
  q.set("v", "1");
  return "/colors.css?" + q.toString();
}

// Links to the site's other draft pages, for the header and footer.
const navLinks = (nav) =>
  Array.isArray(nav) && nav.length > 1
    ? `<nav>${nav.slice(0, 6).map((n) => `<a href="/preview/${encodeURIComponent(n.slug)}">${esc(String(n.title || n.slug).slice(0, 28))}</a>`).join("")}</nav>`
    : "";

// "Made with Sprout by ChudFungus" on every site Sprout draws. The link goes to
// Sprout's own page once there is one; for now chudfungus.com (one setting).
// (The try-it page loads this file in the browser, where there is no process.)
const creditSetting = typeof process !== "undefined" ? process.env?.SPROUT_CREDIT_URL || "" : "";
export const CREDIT_URL = /^https:\/\/[^\s"'<>]+$/.test(creditSetting) ? creditSetting : "https://chudfungus.com/";
const credit = () =>
  `<p class="made-with">Made with Sprout by <a href="${esc(CREDIT_URL)}" rel="noopener">ChudFungus</a></p>`;

// The Tiles look sets short blocks side by side in pairs, like a mosaic. A short block
// with no short neighbour stays full width, so there's never a gap.
const isShort = (b) =>
  ["Hours", "Contact", "FAQ", "Image"].includes(b.type) ||
  (b.type === "Text" && b.layout !== "split") ||
  (b.type === "Quotes" && b.layout === "single") ||
  (b.type === "Stats" && b.layout !== "band");
function tiled(blocks) {
  const html = blocks.map(block);
  for (let i = 0; i < blocks.length - 1; i++) {
    if (isShort(blocks[i]) && isShort(blocks[i + 1])) {
      for (const j of [i, i + 1]) html[j] = html[j].replace('class="blk ', 'class="blk tile-half ');
      i++;
    }
  }
  return html;
}

export function renderPage(page, site = {}, { label = "Draft preview" } = {}) {
  const look = LOOKS.includes(site.look) ? site.look : "plain";
  const name = esc(site.siteName || "My site");
  return `<!doctype html><html lang="${esc(site.language || "en-AU")}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title)} · ${esc(site.siteName || "My site")}</title>
<link rel="stylesheet" href="/looks.css"><link rel="stylesheet" href="${esc(styleHref(page.colors, page.design))}"></head>
<body class="look-${look}">
<div class="draftbar">${esc(label)} · not published</div>
<header class="site"><b>${name}</b>${site.tagline ? `<span>${esc(site.tagline)}</span>` : ""}${navLinks(site.nav)}</header>
<main class="page">${(look === "tiles" ? tiled(page.blocks) : page.blocks.map(block)).join("\n")}</main>
<footer class="site"><div class="brand"><b>${name}</b>${site.tagline ? `<span>${esc(site.tagline)}</span>` : ""}</div>${navLinks(site.nav)}<small>© ${new Date().getFullYear()} ${name}${site.supportLink ? ` · <a href="${esc(site.supportLink)}">Support this project</a>` : ""}</small>${credit()}</footer>
</body></html>`;
}
