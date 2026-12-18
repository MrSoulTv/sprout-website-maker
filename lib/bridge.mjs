// Moves pages between the maker's block format (blocks.mjs) and the site's
// page layout (the CMS visual layout: {content:[{type, props}]}).
// The site's layout has no Cards block and only takes uploaded images and
// local or https links, so those turn into something it does take, and every
// change is listed so the owner sees it before publishing.
import { validatePage } from "./blocks.mjs";

const STYLE = (s) => (["plain", "panel", "accent"].includes(s) ? s : "plain");
const cut = (v, n) => String(v ?? "").slice(0, n);
const localImage = (src) => /^\/(api\/media\/file|media|art)\/[^\s"'<>\\]*$/.test(src || "");
// How each list block reads as plain lines on the site, which has no such blocks.
const LISTS = {
  Menu: (it) => `${it.group ? `[${it.group}] ` : ""}${it.name}${it.price ? ` · ${it.price}` : ""}${it.note ? ` · ${it.note}` : ""}`,
  FAQ: (it) => `Q: ${it.q}\nA: ${it.a || ""}\n`,
  Quotes: (it) => `"${it.quote}"${it.name ? ` (${it.name}${it.role ? `, ${it.role}` : ""})` : ""}\n`,
  Hours: (it) => `${it.day}: ${it.time || ""}`,
  Team: (it) => `${it.name}${it.role ? `, ${it.role}` : ""}${it.body ? `: ${it.body}` : ""}`,
  Products: (it) => `${it.name}${it.price ? ` · ${it.price}` : ""}${it.body ? ` · ${it.body}` : ""}`,
  Events: (it) => `${it.date ? `${it.date}: ` : ""}${it.title}${it.place ? ` (${it.place})` : ""}${it.body ? ` · ${it.body}` : ""}`,
  Logos: (it) => it.name,
};
const okLink = (href) => /^\/(?!\/)[^\s\\]*$/.test(href || "") || /^https:\/\/[^\s\\]+$/i.test(href || "");

// Maker page -> site layout. Returns { layout, notes } (notes = what changed on the way).
export function toLayout(page) {
  const content = [];
  const notes = [];
  let n = 0;
  const add = (type, props) => content.push({ type, props: { id: `b${++n}`, ...props } });
  const drawn = /^\/media\/[a-f0-9]{16}\.png$/; // pictures ChatGPT drew, kept in Sprout for now
  for (const b of page.blocks || []) {
    const style = STYLE(b.style);
    if (b.art || (b.items || []).some((it) => it.art)) notes.push("Drawings and icons show in Sprout's previews, but don't go onto the published site yet.");
    if (b.layout) notes.push("Layouts (side by side, steps, gallery and so on) show in Sprout's previews; the site shows blocks one under another.");
    if (b.type === "Hero") {
      add("Hero", { eyebrow: cut(b.eyebrow, 100), title: cut(b.title, 200), body: cut(b.body, 1600), style });
      if (b.label && okLink(b.href)) add("Button", { label: cut(b.label, 120), href: cut(b.href, 400), style: "plain" });
    } else if (b.type === "Stats") {
      add("Text", { title: cut(b.title, 200), body: (b.items || []).map((it) => `${it.value} ${it.label}`.trim()).join("\n"), style });
      notes.push("Big numbers show as a short list on the site.");
    } else if (b.type === "Banner") {
      add("Text", { title: cut(b.title, 200), body: cut(b.body, 2000), style: "accent" });
      if (b.label && okLink(b.href)) add("Button", { label: cut(b.label, 120), href: cut(b.href, 400), style: "plain" });
    }
    else if (b.type === "Text") add("Text", { title: cut(b.title, 200), body: cut(b.body, 10000), style });
    else if (b.type === "Cards") {
      if (b.title) add("Text", { title: cut(b.title, 200), body: "", style });
      for (const it of b.items || []) add("Text", { title: cut(it.title, 200), body: cut(it.body, 10000), style: "panel" });
      notes.push("Cards show as boxes one under another on the site.");
    } else if (b.type === "Button") {
      if (okLink(b.href)) add("Button", { label: cut(b.label, 120), href: cut(b.href, 400), style });
      else {
        add("Text", { title: "", body: `${cut(b.label, 120)}: ${cut(b.href.replace(/^(tel|mailto):/i, ""), 300)}`, style });
        notes.push(`The "${b.label}" button shows as text, because the site's buttons only link to pages and https addresses.`);
      }
    } else if (b.type === "Image") {
      if (drawn.test(b.src || "")) notes.push("Pictures ChatGPT drew show in Sprout's previews, but don't go onto the published site yet.");
      else if (localImage(b.src)) add("Image", { src: cut(b.src, 400), alt: cut(b.alt, 250), caption: cut(b.caption, 350), style });
      else notes.push(`A photo${b.alt ? ` ("${b.alt}")` : ""} was left out: upload it in the site's editor under Media first, then use its address.`);
    } else if (b.type === "Divider") add("Divider", {});
    else if (LISTS[b.type]) {
      const body = (b.items || []).map(LISTS[b.type]).filter(Boolean).join("\n");
      add("Text", { title: cut(b.title, 200), body: cut([b.body, body].filter(Boolean).join("\n\n"), 10000), style });
      notes.push("Menus, questions, reviews, hours, people, products, dates and logos show as a short list on the site.");
      for (const it of b.items || []) if (it.label && okLink(it.href)) {
        add("Button", { label: cut(`${it.label}: ${it.name || it.title || ""}`.replace(/: $/, ""), 120), href: cut(it.href, 400), style: "plain" });
      }
    } else if (b.type === "Contact") {
      const lines = [b.body, b.phone && `Phone: ${b.phone}`, b.email && `Email: ${b.email}`, b.address && `Find us: ${b.address}`, b.hours && `Hours: ${b.hours}`].filter(Boolean);
      add("Text", { title: cut(b.title, 200), body: cut(lines.join("\n"), 4000), style });
      if (b.label && okLink(b.href)) add("Button", { label: cut(b.label, 120), href: cut(b.href, 400), style: "plain" });
    }
  }
  if (content.length > 24) {
    notes.push("The site takes up to 24 blocks, so the last ones were left out.");
    content.length = 24;
  }
  if (!content.length) add("Text", { title: page.title || "New page", body: "", style: "plain" });
  return { layout: { root: { props: {} }, content }, notes: [...new Set(notes)] };
}

// Site page -> maker page. Visual layouts map block for block; a page written
// as plain text becomes Text blocks split at its headings.
export function fromSite(doc) {
  const blocks = [];
  const content = doc.visualLayout?.content;
  if (Array.isArray(content) && content.length) {
    for (const { type, props: p = {} } of content) {
      if (type === "Hero" || type === "HomeSection") blocks.push({ type: "Hero", eyebrow: p.eyebrow, title: p.title, body: p.body, style: p.style });
      else if (type === "Text") blocks.push({ type: "Text", title: p.title, body: p.body, style: p.style });
      else if (type === "Image") blocks.push({ type: "Image", src: p.src, alt: p.alt, caption: p.caption, style: p.style });
      else if (type === "Button") blocks.push({ type: "Button", label: p.label, href: p.href, style: p.style });
      else if (type === "Divider") blocks.push({ type: "Divider" });
      else if (type === "ArticleBody") blocks.push({ type: "Text", title: "", body: htmlToText(p.body), style: "plain" });
    }
  } else {
    blocks.push({ type: "Hero", eyebrow: doc.eyebrow || "", title: doc.title || "", body: doc.summary || "" });
    for (const part of markdownParts(doc.body || "")) blocks.push({ type: "Text", title: part.title, body: part.body });
  }
  const { page } = validatePage({ title: doc.title, slug: doc.slug, blocks: blocks.length ? blocks : [{ type: "Hero", title: doc.title || "New page" }] });
  // validatePage would rename a nested address like guides/setup; keep the site's own.
  return page ? { ...page, slug: doc.slug } : null;
}

function markdownParts(md) {
  const parts = [];
  let cur = { title: "", lines: [] };
  for (const line of String(md).split(/\r?\n/)) {
    const h = line.match(/^#{1,4}\s+(.*)$/);
    if (h) {
      if (cur.title || cur.lines.join("").trim()) parts.push(cur);
      cur = { title: h[1].trim(), lines: [] };
    } else cur.lines.push(line);
  }
  if (cur.title || cur.lines.join("").trim()) parts.push(cur);
  return parts.map((p) => ({ title: plain(p.title), body: plain(p.lines.join("\n")).replace(/\n{3,}/g, "\n\n").trim() }));
}

const plain = (s) =>
  String(s)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, "$1 ($2)")
    .replace(/(\*\*|__|`)/g, "")
    .replace(/^\s*[-*+]\s+/gm, "• ");

const htmlToText = (h) =>
  String(h || "")
    .replace(/<\/(p|h\d|li|blockquote)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

// A short fingerprint of what would go live, to tell "live" from "changed since".
export function fingerprint(page) {
  const s = JSON.stringify({ t: page.title, b: page.blocks });
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
