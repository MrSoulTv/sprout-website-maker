// The page format every AI writes. Kept small on purpose so small free models
// can follow it. Every value is plain text; the renderer escapes it.

export const BLOCK_TYPES = {
  Hero: { title: 120, body: 600, eyebrow: 60, label: 60, href: 300 },
  Text: { title: 120, body: 4000 },
  Cards: { title: 120 }, // plus items: [{ title, body }]
  Stats: { title: 120 }, // plus items: [{ value, label }]
  Banner: { title: 120, body: 400, label: 60, href: 300 },
  Button: { label: 60, href: 300 },
  Image: { src: 300, alt: 200, caption: 200 },
  Divider: {},
  Menu: { title: 120, body: 400 }, // plus items: [{ name, note, price, group }]
  FAQ: { title: 120 }, // plus items: [{ q, a }]
  Quotes: { title: 120 }, // plus items: [{ quote, name, role }]
  Hours: { title: 120, body: 300 }, // plus items: [{ day, time }]
  Team: { title: 120 }, // plus items: [{ name, role, body, art }]
  Products: { title: 120 }, // plus items: [{ name, price, body, label, href, art }]
  Events: { title: 120 }, // plus items: [{ date, title, place, body, label, href }]
  Logos: { title: 120 }, // plus items: [{ name, art }]
  Contact: { title: 120, body: 400, email: 120, phone: 40, address: 200, hours: 200, label: 60, href: 300 },
};

// Blocks made of a list of items: each item's fields and longest text, the field
// an item can't do without, and how many items fit.
export const ITEM_BLOCKS = {
  Menu: { fields: { name: 80, note: 240, price: 40, group: 60 }, need: "name", min: 1, max: 30 },
  FAQ: { fields: { q: 200, a: 1200 }, need: "q", min: 1, max: 12 },
  Quotes: { fields: { quote: 600, name: 80, role: 80 }, need: "quote", min: 1, max: 6 },
  Hours: { fields: { day: 40, time: 60 }, need: "day", min: 1, max: 10 },
  Team: { fields: { name: 80, role: 80, body: 400 }, need: "name", min: 1, max: 8, art: true },
  Products: { fields: { name: 80, price: 40, body: 400, label: 40, href: 300 }, need: "name", min: 1, max: 9, art: true, links: true },
  Events: { fields: { date: 40, title: 120, place: 120, body: 400, label: 40, href: 300 }, need: "title", min: 1, max: 12, links: true },
  Logos: { fields: { name: 60 }, need: "name", min: 2, max: 10, art: true },
};

export const STYLES = ["plain", "panel", "accent"];

// How a block is laid out. The AI picks these so a page isn't one box repeated down it.
export const LAYOUTS = {
  Hero: ["split", "center", "cover"],
  Text: ["plain", "split", "quote"],
  Cards: ["grid", "list", "feature", "gallery", "steps", "rows", "columns"],
  Stats: ["row", "band"],
  Menu: ["list", "columns"],
  Quotes: ["grid", "single"],
  Team: ["grid", "list"],
  Products: ["grid", "list"],
  Events: ["list", "cards"],
};

// The longest text each field takes, in plain words (longer text is cut).
export function limitsText() {
  return (
    "Longest text per field: " +
    Object.entries(BLOCK_TYPES)
      .map(([k, f]) => `${k} (${Object.entries(f).map(([n, m]) => `${n} ${m}`).join(", ") || "no fields"}${k === "Cards" ? ", 2 to 6 items" : k === "Stats" ? ", 2 to 4 items" : ITEM_BLOCKS[k] ? `, ${ITEM_BLOCKS[k].min} to ${ITEM_BLOCKS[k].max} items of ${Object.entries(ITEM_BLOCKS[k].fields).map(([n, m]) => `${n} ${m}`).join(", ")}` : ""})`)
      .join("; ") +
    ". A block with no style is shown plain."
  );
}

export const FORMAT_GUIDE = `Reply with ONE JSON object and nothing else:
{"direction": {...}, "title": "page title", "slug": "short-url-name", "blocks": [ ...1 to 16 blocks... ]}
"direction" comes first: your art direction, in short phrases, planned before you write the page:
{"mood": "...", "motif": "one visual idea that repeats", "type": "how the lettering feels", "palette": "...", "plan": "the sections in order, each with its layout"}
Each block is {"type": T, ...fields}. Allowed types and fields:
- Hero: title, body, eyebrow (optional small text above the title), label and href (optional main button),
  layout: "split" (text beside the drawing), "center" (centred, drawing above) or "cover" (a big centred statement)
- Text: title (optional), body (plain text, blank lines split paragraphs),
  layout: "plain", "split" (heading in a side column, text beside it) or "quote" (body is one short quote or testimonial shown big; title is who said it)
- Cards: title (optional), items: [{"title": "...", "body": "..."}] (2 to 6 items),
  layout: "grid", "list" (rows with the drawing on the left), "feature" (first card big, the rest beside it),
  "gallery" (big drawings with short captions) or "steps" (numbered steps)
  "rows" (big drawing beside the words, alternating sides: good for 2 to 4 key features) or "columns" (two airy columns of short features, no boxes)
- Stats: title (optional), items: [{"value": "120+", "label": "games to play"}] (2 to 4 items: big numbers, a scoreboard or key facts),
  layout: "row" (the usual) or "band" (a bold coloured strip of numbers)
- Banner: title, body, label, href (a bold coloured band with one button that asks the visitor to act; good near the end)
- Button: label, href (a page path like /contact or an https:// link, or tel:/mailto:)
- Image: src (leave "" if you have no real image), alt, caption
- Divider: no fields
Blocks real sites need (use them when the site calls for them instead of squeezing everything into Cards):
- Menu: title, body (optional short intro), items: [{"name": "Flat white", "note": "Double shot, house blend", "price": "$5", "group": "Coffee"}]
  (1 to 30: a food or drinks menu, or a price list for services; "group" puts items under small headings),
  layout: "list" or "columns" (two columns, good for long menus)
- FAQ: title, items: [{"q": "Do you take walk-ins?", "a": "Yes, until 4 pm."}] (1 to 12 questions and answers)
- Quotes: title (optional), items: [{"quote": "...", "name": "Sam P.", "role": "Regular since 2019"}] (1 to 6 short reviews or testimonials),
  layout: "grid" or "single" (one big quote)
- Hours: title, body (optional note like "Public holidays by appointment"), items: [{"day": "Mon to Fri", "time": "7 am to 3 pm"}] (1 to 10 rows)
- Team: title, items: [{"name": "...", "role": "...", "body": "one line about them", "art": ...}] (1 to 8 people), layout: "grid" or "list"
- Products: title, items: [{"name": "...", "price": "$24", "body": "one line", "label": "Buy", "href": "/shop", "art": ...}] (1 to 9 things for sale, or pricing plans and ticket types),
  layout: "grid" or "list"
- Events: title, items: [{"date": "Sat 14 Feb", "title": "...", "place": "...", "body": "one line", "label": "Tickets", "href": "..."}] (1 to 12 dates),
  layout: "list" or "cards"
- Logos: title (optional, like "As seen in" or "Our partners"), items: [{"name": "..."}] (2 to 10 names shown as a strip; "art" optional)
- Contact: title, body, email, phone, address, hours (one line), label and href (optional button). Leave out any you don't have.
Any block may have "style": "plain", "panel" or "accent". "layout" is optional; leave it out for the usual layout.
Use plain text only: no HTML, no markdown. Start with a Hero block.
Drawings: Hero, Text and Image blocks, and each Cards item, may have "art". Use it for icons, illustrations and
graphics instead of emoji, and in an Image block that has no real photo. "art" is one of:
  "line:NAME" or "pixel:NAME"   a ready-made icon (line: clean outline icons; pixel: retro 8-bit icons). Only use names
                                from the icon list you are given.
  {"pixels": ["..rr..", ".rrrr.", "rr..rr"], "palette": {"r": "#e53935"}}   pixel art you draw: up to 32 rows of up
                                to 32 characters, one character per pixel, "." for empty; each other character is a colour
                                (#rrggbb or "currentColor"). Good for retro, game and arcade sites, mascots and sprites.
  "<svg viewBox='0 0 100 100'>...</svg>"   a simple drawing you write: shapes (rect, circle, ellipse, path, polygon,
                                line, text) and gradients only, no scripts, no images, no links, no style attribute.
  "keep:ID"                     keep a drawing that is already on the page.
Use "currentColor" for parts that should take the site's main colour, so drawings match when colours change.
Give drawings that fit the site's subject and feel. A few good drawings beat one on every block.
Colours are for the whole site, not one block. Add "colors" when asked to change colours, and also when the
request is about the overall feel of the site (like "cosy and warm", "make it pop", "more professional"), picking colours that fit:
"colors": {"main": "#rrggbb", "second": "#rrggbb"} (main: buttons and highlights; second: headings).
The design is for the whole site too. Only if asked to change the look, style, fonts, layout, spacing or feel, add
"design": {...} with any of these keys, each set to one of the listed words:
  font: classic | modern | friendly | elegant | stylish | geometric | handwritten | bold | tech
  corners: sharp | soft | round
  spacing: compact | comfy | airy
  width: narrow | normal | wide | full
  align: left | center | all   (center: headlines and section titles; all: every block's text too)
  hero: simple | big | banner   (banner: the first block on a coloured background)
  sections: flat | boxed | outlined | shadow
  mode: auto | light | dark
  pattern: none | dots | grid | stripes | checks | pixels | waves | stars | retrogrid   (a pattern behind the whole page; retrogrid is the 80s synthwave neon grid with a glowing horizon and a perspective floor, in the main colour: use it for \"retro grid\", \"synthwave\", \"neon grid\", \"outrun\" or \"80s grid\" asks)
  background: "#rrggbb" (the page background behind everything; use it for "make the background pink" and the like)
Pick choices that fit the request and each other, and change only what was asked.
When asked for a different font, pick a different font word from the one the site has now.
Make look changes clearly visible: a "soft pink background" is a pink you can see (like #f9d9e4), not near-white.
A request only about the look changes "colors" and "design", not the blocks: send the blocks back as they are.
If you can't do part of the request with this format, keep the page as it is for that part and add
"note": "one short sentence saying what you couldn't do". Never say you changed something you didn't.`;

// Cuts text to n characters. A " (sample)" mark at the end survives the cut, so a long sample
// price or name never ends in a broken "(samp".
const MARK = /\s*\(sample\)\s*$/i;
const clip = (v, n) => {
  if (typeof v !== "string") return "";
  const t = v.trim();
  if (t.length <= n) return t;
  if (MARK.test(t) && n > 20) return `${t.replace(MARK, "").slice(0, n - 9).trim()} (sample)`;
  return t.slice(0, n).trim();
};

export function slugify(s) {
  return (
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "page"
  );
}

function safeHref(h) {
  const v = clip(h, 300);
  if (/^(https:\/\/|mailto:|tel:)/i.test(v)) return v;
  if (/^\/[a-z0-9\-/#?=&.]*$/i.test(v)) return v;
  return "#";
}

// Blocks that can carry a drawing ("art"), and each card in Cards.
const ART_TYPES = ["Hero", "Text", "Image"];

// Keeps the shape of a drawing the AI asked for, size-limited. The server turns it into
// clean SVG (lib/art.mjs) and the renderer cleans it again before showing it.
function cleanArtSpec(v) {
  if (typeof v === "string") return v.trim() ? v.trim().slice(0, 20000) : null;
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  if (Array.isArray(v.pixels)) {
    const palette = {};
    if (v.palette && typeof v.palette === "object")
      for (const [k, c] of Object.entries(v.palette).slice(0, 16)) if (typeof c === "string") palette[String(k).slice(0, 1)] = c.slice(0, 20);
    return { pixels: v.pixels.slice(0, 48).map((r) => String(r ?? "").slice(0, 48)), palette };
  }
  if (typeof v.svg === "string") {
    const out = { svg: v.svg.slice(0, 20000) };
    if (typeof v.id === "string") out.id = v.id.slice(0, 20);
    if (typeof v.from === "string") out.from = v.from.slice(0, 80);
    return out;
  }
  if (typeof v.icon === "string") return { icon: v.icon.slice(0, 80) };
  return null;
}

// Returns { page, problems }. page is cleaned; problems lists what was wrong,
// so the AI can be asked once to fix it.
export function validatePage(raw) {
  const problems = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { page: null, problems: ["The reply was not a JSON object."] };
  }
  const blocksIn = Array.isArray(raw.blocks) ? raw.blocks : [];
  if (!blocksIn.length) problems.push('"blocks" must be a list with at least one block.');
  if (blocksIn.length > 16) problems.push("Use at most 16 blocks.");

  const blocks = [];
  blocksIn.slice(0, 16).forEach((b, i) => {
    const type = b && typeof b.type === "string" ? b.type.trim() : "";
    const fields = BLOCK_TYPES[type];
    if (!fields) {
      problems.push(`Block ${i + 1} has unknown type "${type}". Use one of ${Object.keys(BLOCK_TYPES).join(", ")}.`);
      return;
    }
    const out = { type };
    for (const [k, n] of Object.entries(fields)) out[k] = clip(b[k], n);
    if (type === "Button" || type === "Banner") out.href = safeHref(b.href);
    if (type === "Hero") {
      if (out.label) out.href = safeHref(b.href);
      else delete out.label, delete out.href;
    }
    if (LAYOUTS[type]?.includes(b.layout)) out.layout = b.layout;
    if (type === "Stats") {
      const items = Array.isArray(b.items) ? b.items : [];
      out.items = items.slice(0, 4).map((it) => ({ value: clip(String(it?.value ?? ""), 24), label: clip(it?.label, 80) })).filter((it) => it.value);
      if (out.items.length < 2) problems.push(`Block ${i + 1} (Stats) needs 2 to 4 items, each with a "value".`);
    }
    if (type === "Banner" && (!out.title || !out.label)) problems.push(`Block ${i + 1} (Banner) needs a title and a button label.`);
    if (type === "Image") out.src = /^(https:\/\/|\/)[^\s"'<>]*$/i.test(out.src) ? out.src : "";
    if (ART_TYPES.includes(type)) {
      const a = cleanArtSpec(b.art);
      if (a) out.art = a;
    }
    if (type === "Cards") {
      const items = Array.isArray(b.items) ? b.items : [];
      out.items = items.slice(0, 6).map((it) => {
        const item = { title: clip(it?.title, 120), body: clip(it?.body, 600) };
        const a = cleanArtSpec(it?.art);
        if (a) item.art = a;
        return item;
      });
      if (out.items.length < 1) problems.push(`Block ${i + 1} (Cards) needs an "items" list.`);
    }
    const spec = ITEM_BLOCKS[type];
    if (spec) {
      const items = Array.isArray(b.items) ? b.items : [];
      out.items = items
        .slice(0, spec.max)
        .map((it) => {
          const item = {};
          for (const [k, n] of Object.entries(spec.fields)) {
            const v = clip(typeof it?.[k] === "number" ? String(it[k]) : it?.[k], n);
            if (v) item[k] = v;
          }
          if (spec.links) {
            if (item.label) item.href = safeHref(it?.href);
            else delete item.href;
          }
          if (spec.art) {
            const a = cleanArtSpec(it?.art);
            if (a) item.art = a;
          }
          return item;
        })
        .filter((it) => it[spec.need]);
      if (out.items.length < spec.min) problems.push(`Block ${i + 1} (${type}) needs ${spec.min} to ${spec.max} items, each with "${spec.need}".`);
    }
    if (type === "Contact") {
      out.email = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(out.email) ? out.email : "";
      out.phone = /^[0-9+()\-. ]{5,40}$/.test(out.phone) ? out.phone : "";
      if (out.label) out.href = safeHref(b.href);
      else delete out.label, delete out.href;
      for (const k of ["body", "email", "phone", "address", "hours"]) if (!out[k]) delete out[k];
      if (!out.email && !out.phone && !out.address && !out.label) problems.push(`Block ${i + 1} (Contact) needs at least an email, phone, address or button.`);
    }
    if (type === "Hero" && !out.title) problems.push(`Block ${i + 1} (Hero) needs a title.`);
    if (type === "Text" && !out.body) problems.push(`Block ${i + 1} (Text) needs a body.`);
    if (type === "Button" && !out.label) problems.push(`Block ${i + 1} (Button) needs a label.`);
    out.style = STYLES.includes(b.style) ? b.style : "plain";
    blocks.push(out);
  });

  const title = clip(raw.title, 120) || blocks.find((b) => b.title)?.title || "New page";
  const page = { title, slug: slugify(raw.slug || title), blocks };
  // Suggested site colours (the owner decides whether to use them).
  const hex = (v) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : "");
  if (raw.colors && typeof raw.colors === "object") {
    const main = hex(raw.colors.main), second = hex(raw.colors.second);
    if (main || second) page.colors = { ...(main ? { main } : {}), ...(second ? { second } : {}) };
  }
  // Suggested site design: words only; the server keeps the known ones.
  if (raw.design && typeof raw.design === "object" && !Array.isArray(raw.design)) {
    const d = {};
    for (const k of ["font", "corners", "spacing", "width", "align", "hero", "sections", "mode", "background", "pattern"])
      if (typeof raw.design[k] === "string" && raw.design[k].trim()) d[k] = clip(raw.design[k], 20).toLowerCase();
    if (Object.keys(d).length) page.design = d;
  }
  if (typeof raw.note === "string" && raw.note.trim()) page.note = clip(raw.note, 300);
  // The AI's art direction for the site, kept so later pages stay on the same look.
  if (raw.direction && typeof raw.direction === "object" && !Array.isArray(raw.direction)) {
    const dir = Object.entries(raw.direction)
      .filter(([k, v]) => typeof v === "string" && v.trim())
      .slice(0, 6)
      .map(([k, v]) => `${clip(k, 20)}: ${clip(v, 200)}`)
      .join("; ");
    if (dir) page.direction = dir.slice(0, 700);
  } else if (typeof raw.direction === "string" && raw.direction.trim()) page.direction = clip(raw.direction, 700);
  return { page: blocks.length ? page : null, problems };
}

// Small models often wrap JSON in prose or code fences. Pull out the first object.
export function extractJson(text) {
  if (typeof text !== "string") return null;
  const t = text.replace(/<think>[\s\S]*?<\/think>/g, "");
  try {
    return JSON.parse(t);
  } catch {}
  const start = t.indexOf("{");
  if (start < 0) return null;
  let depth = 0,
    inStr = false,
    esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(t.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

// A shorter page format for AIs that only take short instructions (like free no-sign-up services).
// Same format as FORMAT_GUIDE, fewer words.
export const FORMAT_SHORT = `Reply with ONE JSON object and nothing else:
{"direction": {"mood": "...", "motif": "...", "type": "...", "palette": "..."}, "title": "page title", "slug": "short-url-name", "blocks": [ ...4 to 12 blocks... ]}
Each block is {"type": T, ...fields, "style": optional "plain" | "panel" | "accent", "layout": optional}. Types:
- Hero: title, body, eyebrow, label, href, art; layout split | center | cover
- Text: title, body; layout plain | split | quote
- Cards: title, items [{title, body, art}] (2 to 6); layout grid | list | feature | gallery | steps | rows | columns
- Stats: title, items [{value, label}] (2 to 4); layout row | band
- Banner: title, body, label, href
- Menu: title, items [{name, note, price, group}]; layout list | columns
- Products: title, items [{name, price, body, label, href}]; layout grid | list
- Events: title, items [{date, title, place, body, label, href}]; layout list | cards
- FAQ: title, items [{q, a}]
- Quotes: title, items [{quote, name, role}]; layout grid | single
- Hours: title, items [{day, time}]
- Team: title, items [{name, role, body}]; layout grid | list
- Logos: title, items [{name}]
- Contact: title, body, email, phone, address, hours, label, href
- Button: label, href.  Image: src ("" if none), alt, caption, art.  Divider.
Start with a Hero. Plain text only, no HTML or markdown.
"art" is "line:NAME" or "pixel:NAME" from the icon list you are given, or "keep:ID" to keep a drawing already on the page.
Site-wide colours, only when asked about colours or the feel: "colors": {"main": "#rrggbb", "second": "#rrggbb"}.
Site-wide design, only when asked about the look: "design": {"font": classic|modern|friendly|elegant|stylish|geometric|handwritten|bold|tech, "corners": sharp|soft|round, "spacing": compact|comfy|airy, "hero": simple|big|banner, "sections": flat|boxed|outlined|shadow, "mode": auto|light|dark, "pattern": none|dots|grid|stripes|checks|pixels|waves|stars|retrogrid, "background": "#rrggbb"}.
A request only about the look changes "colors" and "design" and sends the blocks back as they are.
If you can't do part of the request, add "note": "one short sentence". Never say you changed something you didn't.
`;
