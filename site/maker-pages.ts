// Website maker: list, read and save the site's pages for the maker's simple
// editor. Reads one JSON request from standard input and prints one JSON line.
// Runs inside the site's cms container, on this computer only (the maker
// calls it with `docker compose exec`). Saving goes through Payload's own
// checks: the slug rules and the visual layout validator.
import { getPayload } from "payload";
import config from "./payload.config";
import { convertLexicalToMarkdown, editorConfigFactory } from "@payloadcms/richtext-lexical";

const out = (v: unknown) => console.log(JSON.stringify(v));
const chunks: Buffer[] = [];
for await (const c of process.stdin) chunks.push(c as Buffer);
let input: any = {};
try {
  input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
} catch {}

const payload = await getPayload({ config });
const HIDDEN = new Set(["404", "help", "visual-home", "visual-account"]);
const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

try {
  if (input.action === "list") {
    const r = await payload.find({
      collection: "content" as any,
      limit: 200,
      depth: 0,
      draft: true,
      sort: "-updatedAt",
      overrideAccess: true,
      select: { title: true, slug: true, _status: true, updatedAt: true, category: true, visualLayout: true } as any,
    });
    out({
      ok: true,
      pages: r.docs
        .filter((d: any) => !HIDDEN.has(d.slug))
        .map((d: any) => ({
          id: d.id,
          slug: d.slug,
          title: d.title,
          status: d._status,
          category: d.category,
          updatedAt: d.updatedAt,
          visual: Boolean(d.visualLayout?.content?.length),
        })),
    });
  } else if (input.action === "get") {
    const id = Number(input.id);
    const d: any = await payload.findByID({ collection: "content" as any, id, draft: true, depth: 0, overrideAccess: true, disableErrors: true });
    if (!d) throw Error("That page isn't on the site any more.");
    const bodyConfig = await editorConfigFactory.default({ config: payload.config });
    out({
      ok: true,
      page: {
        id: d.id,
        slug: d.slug,
        title: d.title,
        summary: d.summary || "",
        eyebrow: d.eyebrow || "",
        status: d._status,
        visualLayout: d.visualLayout || null,
        body: d.body ? convertLexicalToMarkdown({ editorConfig: bodyConfig, data: d.body }) : "",
      },
    });
  } else if (input.action === "save") {
    const publish = input.publish === true;
    const data: any = {
      title: str(input.title, 200).trim() || "New page",
      slug: str(input.slug, 120),
      visualLayout: input.layout,
      _status: publish ? "published" : "draft",
    };
    if (typeof input.summary === "string") data.summary = str(input.summary, 600);
    if (typeof input.eyebrow === "string") data.eyebrow = str(input.eyebrow, 100);
    // The maker's blocks now hold the page's words, so the old text body goes
    // (it stays in the page's history in the site's editor).
    data.body = null;
    let doc: any;
    const id = Number(input.id);
    if (Number.isSafeInteger(id) && id > 0) {
      doc = await payload.update({ collection: "content" as any, id, data, draft: !publish, overrideAccess: true, depth: 0 });
    } else {
      const taken = await payload.find({ collection: "content" as any, where: { slug: { equals: data.slug } }, limit: 1, draft: true, overrideAccess: true, depth: 0 });
      if (taken.totalDocs) throw Error(`The site already has a page at /${data.slug}/. Open that page instead, or change this one's address.`);
      doc = await payload.create({ collection: "content" as any, data: { ...data, category: "pages" }, draft: !publish, overrideAccess: true, depth: 0 });
    }
    out({ ok: true, id: doc.id, slug: doc.slug, status: doc._status, updatedAt: doc.updatedAt });
  } else {
    out({ ok: false, error: "Unknown request." });
  }
} catch (e: any) {
  const msg = String(e?.data?.errors?.[0]?.message || e?.message || e).slice(0, 300);
  out({ ok: false, error: msg });
}
await payload.destroy();
process.exit(0);
