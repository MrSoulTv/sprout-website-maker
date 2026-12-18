// "Download my site": every page as a plain web page, with the site's look, fonts
// and saved pictures, in one zip the owner can put on any free static host.
// Nothing here needs Docker or an internet connection. The zip is made in memory.
// Part of Sprout by ChudFungus. Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import { readFile, readdir } from "node:fs/promises";
import { deflateRawSync } from "node:zlib";
import path from "node:path";
import { MEDIA_NAME } from "./media.mjs";

// CRC-32 for the zip format (Node 18 has no zlib.crc32).
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// A small zip writer: deflate where it helps, store where it doesn't (fonts, pictures).
export function makeZip(files) {
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)) & 0xffff;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8");
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), "utf8");
    const crc = crc32(data);
    const packed = deflateRawSync(data, { level: 9 });
    const useDeflate = packed.length < data.length;
    const body = useDeflate ? packed : data;
    const method = useDeflate ? 8 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // names are UTF-8
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, name, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(method, 10);
    cen.writeUInt16LE(dosTime, 12);
    cen.writeUInt16LE(dosDate, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(body.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += local.length + name.length + body.length;
  }
  const cenBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cenBuf, end]);
}

const fileFor = (slug) => (slug === "home" ? "index.html" : `${slug}.html`);

const HOW_TO = (name) => `${name}: your website, made with Sprout by ChudFungus
===========================================================

This folder is your whole website. Every page is a plain web page, so it works
on any host that serves files. index.html is the home page.

Before you put it online
- Look for grey SAMPLE tags. They mark facts the AI made up (prices, phone
  numbers, opening hours). Change them in Sprout, then download again.
- Open index.html in your browser to check every page.

Free places to put it online (each needs its own free account)
- Netlify Drop: drag this unzipped folder onto https://app.netlify.com/drop
- Cloudflare Pages: Workers & Pages, Create, Pages, Upload assets
- GitHub Pages: put the files in a repository and turn on Pages

The fonts are under the SIL Open Font License (fonts/README.md).
`;

const missingNote = (missing, to) => (missing.size ? `
Buttons that point at pages you haven't made yet
Some buttons point at ${[...missing].sort().join(", ")}, which aren't pages yet. In this download they go to ${to} instead. Make those pages in Sprout and download again to fix them.
` : "");

// pages: [{ slug, title, blocks, ... }], site: settings with nav, renderPage/styleCss from the maker.
export async function exportSite({ pages, site, renderPage, styleCss, publicDir, mediaDir }) {
  const real = pages.filter((p) => p && p.slug && !/-compare$/.test(p.slug) && Array.isArray(p.blocks));
  if (!real.length) throw new Error("There are no pages to download yet. Make a page first.");
  real.sort((a, b) => (a.slug === "home" ? -1 : b.slug === "home" ? 1 : String(a.slug).localeCompare(String(b.slug))));
  // With no page called home, the first page becomes index.html.
  const homeSlug = real.some((p) => p.slug === "home") ? "home" : real[0].slug;
  const fileOf = (slug) => (slug === homeSlug ? "index.html" : fileFor(slug));
  const slugs = new Set(real.map((p) => p.slug));
  const fallback = slugs.has("contact") ? "contact" : homeSlug;
  const missing = new Set();
  const files = [];
  const media = new Set();
  for (const page of real) {
    let html = renderPage({ ...page, colors: site.colors || null, design: site.design || null }, site, { label: "" });
    html = html
      .replace(/<div class="draftbar">[\s\S]*?<\/div>\n?/, "")
      .replace(/href="\/preview\/([^"]+)"/g, (_, s) => `href="${fileOf(decodeURIComponent(s))}"`)
      .replace(/href="\/looks\.css"/g, 'href="looks.css"')
      .replace(/href="\/colors\.css\?[^"]*"/g, 'href="site.css"')
      // Buttons that point at another page of this site ("/contact", "/").
      .replace(/href="\/([a-z0-9-]*)(#[^"]*)?"/gi, (m, s, hash) => {
        const slug = s || homeSlug;
        if (slugs.has(slug)) return `href="${fileOf(slug)}${hash || ""}"`;
        // A button for a page that isn't made yet (say /signup) goes to the
        // contact page, or home, so nobody lands on a missing page.
        missing.add("/" + slug);
        return `href="${fileOf(fallback)}"`;
      })
      .replace(/(["'(])\/media\/([A-Za-z0-9._-]+)/g, (_, q, n) => {
        if (MEDIA_NAME.test(n)) media.add(n);
        return `${q}media/${n}`;
      });
    files.push({ name: fileOf(page.slug), data: html });
  }
  const fontsRel = (css) => css.replace(/url\(\/fonts\//g, "url(fonts/");
  files.push({ name: "looks.css", data: fontsRel(await readFile(path.join(publicDir, "looks.css"), "utf8")) });
  files.push({ name: "site.css", data: fontsRel(styleCss(site.colors, site.design)) });
  const fontDir = path.join(publicDir, "fonts");
  for (const f of await readdir(fontDir)) files.push({ name: `fonts/${f}`, data: await readFile(path.join(fontDir, f)) });
  for (const n of media) {
    try {
      files.push({ name: `media/${n}`, data: await readFile(path.join(mediaDir, n)) });
    } catch {}
  }
  files.push({ name: "HOW-TO-PUT-IT-ONLINE.txt", data: HOW_TO(site.siteName || "My site") + missingNote(missing, fileOf(fallback)) });
  const folder = (String(site.siteName || "my-site").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "my-site").slice(0, 40);
  return { zip: makeZip(files.map((f) => ({ ...f, name: `${folder}/${f.name}` }))), folder, pages: real.length, missing: [...missing] };
}
