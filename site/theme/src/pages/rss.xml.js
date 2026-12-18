import { SITE, posts, esc, origin, dateOf } from "../lib/catalog.mjs";
export function GET() {
  const base = origin();
  const items = posts()
    .slice(0, 50)
    .map(
      (p) =>
        `<item><title>${esc(p.title)}</title><link>${base}/${p.slug}/</link><guid>${base}/${p.slug}/</guid>` +
        `<description>${esc(p.summary || "")}</description><pubDate>${dateOf(p).toUTCString()}</pubDate></item>`,
    )
    .join("");
  return new Response(
    `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>${esc(SITE.name)}</title>` +
      `<link>${base}/</link><description>${esc(SITE.tagline || SITE.name)}</description>${items}</channel></rss>`,
    { headers: { "content-type": "application/rss+xml; charset=utf-8" } },
  );
}
