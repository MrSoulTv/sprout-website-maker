import { readCatalog, origin } from "../lib/catalog.mjs";
export function GET() {
  const base = origin();
  const urls = ["", ...readCatalog().pages.filter((p) => p.slug !== "404").map((p) => p.slug + "/")];
  return new Response(
    '<?xml version="1.0" encoding="utf-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      urls.map((u) => `<url><loc>${base}/${encodeURI(u)}</loc></url>`).join("") +
      "</urlset>",
    { headers: { "content-type": "application/xml; charset=utf-8" } },
  );
}
