// Moved pages: a small page at the old address that sends visitors on.
import { readCatalog } from "../lib/catalog.mjs";
export function getStaticPaths() {
  const { pages, redirects } = readCatalog();
  return redirects
    .filter(
      (r) =>
        r &&
        /^[a-z0-9]+(?:[-/][a-z0-9]+)*$/.test(r.from) &&
        /^\/(?!\/)[a-z0-9/-]*$/.test(r.to) &&
        !pages.some((p) => p.slug === r.from),
    )
    .map((r) => ({ params: { redirect: r.from + "/index.html" }, props: r }));
}
export function GET({ props }) {
  const to = props.to;
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${to}">` +
      `<link rel="canonical" href="${to}"></head><body><a href="${to}">This page has moved</a></body></html>`,
  );
}
