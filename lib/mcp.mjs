// The private AI link: a small MCP server (Streamable HTTP, JSON replies) so an
// outside AI (Claude, ChatGPT, a local agent) can build pages with the same
// tools as the prompt box. Drafts only: there is no publish and no delete.
// The link carries a long random secret; the owner can turn it off or make a new one.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { templateBrief } from "./templates.mjs";
import { BLOCK_TYPES, FORMAT_GUIDE, limitsText, validatePage, slugify } from "./blocks.mjs";
import { PERSONA, DESIGN_RULES } from "./persona.mjs";
import { fetchImage, saveImage } from "./media.mjs";

const PROTOCOL = "2025-06-18";
const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];

export function newSecret() {
  return randomBytes(24).toString("base64url");
}

export function secretMatches(given, real) {
  if (typeof given !== "string" || typeof real !== "string" || !real) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(real);
  return a.length === b.length && timingSafeEqual(a, b);
}

const pageSchema = {
  type: "object",
  properties: {
    title: { type: "string", description: "Page title" },
    slug: { type: "string", description: "Short address, like about or opening-hours" },
    blocks: {
      type: "array",
      description: `1 to 16 blocks. Types: ${Object.keys(BLOCK_TYPES).join(", ")}. See get_page_format.`,
      items: { type: "object", properties: { type: { type: "string", enum: Object.keys(BLOCK_TYPES) } }, required: ["type"] },
    },
  },
  required: ["title", "blocks"],
};

export const TOOLS = [
  {
    name: "get_site",
    description: "The site's name, one-line description, look, language, and the stock template it started from (its purpose, page plan and look).",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_page_format",
    description: "How a page is written: the block types and their fields. Read this before saving a draft.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "list_pages",
    description: "All draft pages, newest first.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_page",
    description: "One draft page's title and blocks.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"] },
    annotations: { readOnlyHint: true },
  },
  {
    name: "save_draft",
    description:
      "Save a page as a draft. Give a slug that already exists to change that page (the old version is kept and can be undone), or a new slug for a new page. Nothing is published; the owner publishes.",
    inputSchema: { type: "object", properties: { page: pageSchema }, required: ["page"] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  },
  {
    name: "undo_draft",
    description: "Put a draft page back to its previous version.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"] },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
  {
    name: "save_image",
    description:
      "Save a picture to the site so a page can show it. Give it as a file from the chat (image), a public https link (url), or base64 data (data). Returns a src like /media/ab12cd34ef56ab78.png: put that in an Image block's src (or a Hero or card picture) and save the page with save_draft. PNG, JPEG, WebP or GIF, up to 8 MB. Nothing is published.",
    inputSchema: {
      type: "object",
      properties: {
        image: {
          type: "object",
          description: "A picture file from the conversation.",
          properties: { download_url: { type: "string" }, file_id: { type: "string" }, mime_type: { type: "string" }, file_name: { type: "string" } },
        },
        url: { type: "string", description: "A public https link to the picture." },
        data: { type: "string", description: "The picture as base64 (no data: prefix needed)." },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    _meta: { "openai/fileParams": ["image"] },
  },
];

const text = (value, isError = false) => ({
  content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  isError,
});

async function callTool(store, name, args, label, ctx = {}) {
  args = args && typeof args === "object" ? args : {};
  if (name === "get_site") {
    const s = await store.settings();
    return text({ name: s.siteName || "", tagline: s.tagline || "", look: s.look || "", language: s.language || "", template: s.template?.id ? templateBrief(s.template.id) : "" });
  }
  if (name === "get_page_format") return text(FORMAT_GUIDE.replace(/^Reply with ONE JSON object and nothing else:\n/, "A page looks like this:\n") + "\n" + limitsText() + "\n\nSprout's design rules (follow them for every page):\n" + DESIGN_RULES);
  if (name === "list_pages") return text(await store.listPages());
  if (name === "get_page") {
    const p = await store.getPage(String(args.slug || ""));
    return p ? text({ title: p.title, slug: p.slug, blocks: p.blocks, updatedAt: p.updatedAt, by: p.by }) : text("No draft with that slug.", true);
  }
  if (name === "save_draft") {
    const { page, problems } = validatePage(args.page);
    if (!page) return text(`Not saved: ${problems.join(" ")}`, true);
    page.slug = slugify(args.page?.slug || page.slug);
    const saved = await store.saveDraft(page, { by: label, prompt: "(saved through the AI link)" });
    await store.logPrompt({ at: saved.updatedAt, slot: "mcp", by: label, slug: saved.slug, problems });
    return text({
      saved: true,
      status: "draft",
      slug: saved.slug,
      preview: `/preview/${saved.slug}`,
      fixedProblems: problems,
      note: "Saved as a draft. The owner reviews and publishes it.",
    });
  }
  if (name === "undo_draft") {
    const d = await store.undo(String(args.slug || ""));
    return d ? text({ undone: true, slug: d.slug, title: d.title }) : text("Nothing to undo for that page.", true);
  }
  if (name === "save_image") {
    if (!ctx.mediaDir) return text("Pictures can't be saved here.", true);
    let buf;
    const link = args.image?.download_url || args.url;
    if (typeof args.data === "string" && args.data) {
      const raw = args.data.replace(/^data:[^,]*,/, "");
      if (raw.length > 12 * 1024 * 1024) return text("That picture is over 8 MB.", true);
      buf = Buffer.from(raw, "base64");
    } else if (typeof link === "string" && link) {
      buf = await fetchImage(link);
    } else return text("Give the picture as image, url or data.", true);
    const saved = await saveImage(ctx.mediaDir, buf);
    await store.logPrompt({ at: new Date().toISOString(), slot: "mcp", by: label, image: saved.src, bytes: saved.bytes });
    return text({ saved: true, src: saved.src, kind: saved.kind, bytes: saved.bytes, note: "Use this src in an Image block, then save the page with save_draft." });
  }
  return text(`Unknown tool: ${name}`, true);
}

// Handles one JSON-RPC message. Returns the reply object, or null for a notification.
export async function handleRpc(store, msg, label = "Outside AI", ctx = {}) {
  const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(-32600, "Invalid request");
  const isNote = msg.id === undefined;
  switch (msg.method) {
    case "initialize": {
      const asked = msg.params?.protocolVersion;
      return reply({
        protocolVersion: SUPPORTED.includes(asked) ? asked : PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "sprout", title: "Sprout by ChudFungus", version: "0.1.0" },
        instructions: `${PERSONA}\n\nCall get_site and get_page_format first, and follow the design rules that get_page_format gives. To use a picture, save it with save_image and put the src it returns in a block. Pages are saved as drafts only; the owner publishes them.`,
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call":
      try {
        return reply(await callTool(store, msg.params?.name, msg.params?.arguments, label, ctx));
      } catch (e) {
        return reply(text("That didn't work: " + e.message, true));
      }
    default:
      if (isNote || msg.method.startsWith("notifications/")) return null;
      return fail(-32601, "Method not found");
  }
}

export { slugify };
