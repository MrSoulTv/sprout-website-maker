// Reads the site's content for one build. The builder passes the CMS
// snapshot as SITE_SNAPSHOT; site.json (written by the website maker on
// each Start) holds the site's name and tagline.
import fs from "node:fs";
import path from "node:path";

const readJson = (file, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
};

export const SITE = {
  name: "My new site",
  tagline: "",
  ...readJson(path.resolve("src/site.json"), {}),
};

const defaults = {
  footer: "",
  nav: [],
  footerLinks: [],
  donate: "",
  announcement: "",
  maintenance: false,
  forms: [],
};

let cached;
export function readCatalog() {
  if (cached) return cached;
  const file = process.env.SITE_SNAPSHOT;
  const data = file ? readJson(path.resolve(file), {}) : {};
  const pages = (data.pages || []).filter((p) => p && typeof p.slug === "string" && p._status !== "draft");
  cached = {
    pages,
    redirects: data.redirects || [],
    settings: { ...defaults, ...(data.settings || {}) },
    visualHomeParts: Array.isArray(data.visualHomeParts) ? data.visualHomeParts : null,
  };
  return cached;
}

export const findPage = (slug) => readCatalog().pages.find((p) => p.slug === slug);

// Only https links and links inside the site.
export const safeLink = (s) => (typeof s === "string" && /^(?:https:\/\/|\/(?!\/))/.test(s) ? s : "/");

export const esc = (s = "") =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function dateOf(page) {
  const d = page.publishedAt ? new Date(page.publishedAt) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

export const fmtDate = (d) => d.toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

// Posts: pages with a publish date, newest first.
export function posts() {
  return readCatalog()
    .pages.filter((p) => p.slug !== "404" && dateOf(p))
    .sort((a, b) => dateOf(b) - dateOf(a));
}

// Plain text from a page's markdown, for the help search.
export function plainText(md = "") {
  return String(md)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[*_`>#|~]+/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

// Passages for the help chat: each page cut into short pieces at its
// headings and paragraphs, so the helper can quote the right part.
export function passages() {
  const out = [];
  for (const p of readCatalog().pages) {
    if (p.slug === "404" || p.slug === "help") continue;
    const url = "/" + p.slug + "/";
    let heading = "";
    let buf = [];
    const flush = () => {
      const text = plainText(buf.join("\n")).replace(/\n{2,}/g, "\n");
      if (text.length > 20) out.push({ title: p.title, heading, url, text: text.slice(0, 900) });
      buf = [];
    };
    if (p.summary) out.push({ title: p.title, heading: "", url, text: plainText(p.summary) });
    for (const line of String(p.body || "").split("\n")) {
      const h = /^#{1,4}\s+(.*)/.exec(line);
      if (h) {
        flush();
        heading = plainText(h[1]);
        continue;
      }
      buf.push(line);
      if (buf.join("\n").length > 700 && line.trim() === "") flush();
    }
    flush();
  }
  return out.slice(0, 3000);
}

export const origin = () => (process.env.SITE_ORIGIN || "http://localhost").replace(/\/+$/, "");
