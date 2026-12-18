// Sprout (a website maker): getting-started page, prompt box and draft previews.
// Plain Node (18+), no packages to install. Everything stays on this computer in data/.
// AIs only make drafts here. There is no publish or delete for an AI.
import { scanLocal } from "./lib/localscan.mjs";
import { exportSite } from "./lib/export.mjs";
import { makeBrowserAi } from "./lib/browserai.mjs";
import { recordError, diagnostics, sproutVersion } from "./lib/diagnostics.mjs";
import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomBytes, createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeStore } from "./lib/store.mjs";
import { makeAI } from "./lib/ai.mjs";
import { makeConnections, KINDS } from "./lib/connections.mjs";
import { makeChatGPT, MANAGE_USAGE } from "./lib/chatgpt.mjs";
import { renderPage } from "./lib/render.mjs";
import { cleanColors, colorsCss } from "./lib/colors.mjs";
import { cleanDesign, describeDesign, styleCss, styleFromQuery, DESIGN, PRESETS } from "./lib/design.mjs";
import { handleRpc, newSecret, secretMatches } from "./lib/mcp.mjs";
import { accessConfig, checkAccess, viaCloudflare } from "./lib/access.mjs";
import { MEDIA_NAME, MEDIA_TYPES } from "./lib/media.mjs";
import { screenshot } from "./lib/sight.mjs";
import { makeSite } from "./lib/site.mjs";
import { validatePage } from "./lib/blocks.mjs";
import { toLayout, fromSite, fingerprint } from "./lib/bridge.mjs";
import { resolvePageArt, artOnPage, pageForAI, iconHints } from "./lib/art.mjs";
import { templateList, getTemplate } from "./lib/templates.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, "public");
const dataDir = process.env.DATA_DIR || path.join(here, "data");
const store = makeStore(dataDir);
// The site's Connections: keys and sign-ins are sealed; see lib/vault.mjs.
const connections = await makeConnections(dataDir);
const chatgpt = makeChatGPT(connections);
const browserAi = makeBrowserAi();
const ai = makeAI({ connections, chatgpt, browserAi });

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 18360);
const site = makeSite({ dataDir, templateDir: path.join(here, "site"), host: HOST });

const FIELDS = {
  step: "number",
  siteName: "string",
  tagline: "string",
  language: "string",
  look: "string",
  ai: "string",
  online: "string",
  domain: "string",
  supportLink: "string",
  done: "boolean",
  reviewRounds: "rounds",
};

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

// The page step 3 shows while the owner picks a look. Every word is filler.
const SAMPLE_PAGE = {
  title: "Sample page",
  slug: "sample",
  blocks: [
    { type: "Hero", eyebrow: "Welcome", title: "A headline for your site", body: "This is a sample page, so you can see your colours and design as you change them. Your real pages look the same.", style: "plain" },
    { type: "Cards", title: "What we do", style: "plain", items: [
      { title: "First thing", body: "A short line about something you offer." },
      { title: "Second thing", body: "Another short line, so you can see the boxes." },
      { title: "Third thing", body: "One more, to fill the row." },
    ] },
    { type: "Text", title: "A bit about us", body: "A paragraph of text looks like this. It shows the font, the spacing between lines and how wide the page reads.", style: "panel" },
    { type: "Button", label: "Get in touch", href: "/contact", style: "plain" },
  ],
};

function cleanSettings(input) {
  const out = {};
  for (const [key, type] of Object.entries(FIELDS)) {
    if (!(key in input)) continue;
    const v = input[key];
    if (type === "string" && typeof v === "string") out[key] = v.slice(0, 300).trim();
    if (type === "number" && Number.isInteger(v) && v >= 1 && v <= 6) out[key] = v;
    if (type === "boolean" && typeof v === "boolean") out[key] = v;
    if (type === "rounds" && Number.isInteger(v) && v >= 0 && v <= 2) out[key] = v;
  }
  if (out.supportLink && !/^https:\/\/[^\s"'<>]+$/i.test(out.supportLink)) out.supportLink = "";
  // Site colours ({} or null puts the look's own colours back).
  if ("colors" in input) out.colors = cleanColors(input.colors);
  // Site design (fonts, corners, spacing and so on; null puts the look's own back).
  if ("design" in input) out.design = cleanDesign(input.design);
  // The owner's notes for the AI, used for every page.
  if (typeof input.guide === "string") out.guide = input.guide.slice(0, 2000).trim();
  return out;
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      // Too big: stop keeping it, but let it finish arriving so a clear answer can go back.
      if (size > limit) reject(Object.assign(new Error("That's too big for Sprout to take in one go."), { status: 413 }));
      else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
const json = async (req, limit) => {
  const text = await readBody(req, limit);
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw Object.assign(new Error("Sprout couldn't read that request."), { status: 400 });
  }
};

// Owner pages with a Puter connection may load Puter's script, talk to Puter
// and open its sign-in. Only then; every other page keeps the strict policy.
const PUTER_CSP = (frame) =>
  `default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; script-src 'self' https://js.puter.com; connect-src 'self' https://*.puter.com wss://*.puter.com https://puter.com; frame-src https://*.puter.com https://puter.com; frame-ancestors ${frame}`;
// The try-it page loads the in-browser AI from a CDN and its model files from Hugging Face.
const TRY_CSP =
  "default-src 'self'; img-src 'self' https: data:; style-src 'self'; script-src 'self' https://esm.run https://cdn.jsdelivr.net 'wasm-unsafe-eval'; connect-src 'self' https:; worker-src 'self' blob:; frame-src 'self'; frame-ancestors 'none'";

function send(res, code, body, type = "application/json; charset=utf-8", frame = "'none'", csp = null) {
  res.writeHead(code, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": csp || `default-src 'self'; img-src 'self' https: data:; style-src 'self'; script-src 'self'; frame-ancestors ${frame}`,
  });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  // Keep the last few errors (no keys or content) for the Report a problem page.
  if (code >= 400 && body && typeof body === "object" && body.error && res.req)
    recordError({ where: `${res.req.method} ${String(res.req.url || "").split("?")[0]}`, status: code, message: body.error });
}

// A mistake in one request must not stop Sprout. Log it and keep going.
process.on("unhandledRejection", (e) => {
  console.error("Sprout: unexpected problem:", e);
  recordError({ where: "background", status: 0, message: e?.message || String(e) });
});

// Where Report a problem sends people. Set SPROUT_ISSUES_URL once the public
// repository exists (for example https://github.com/<owner>/<repo>/issues).
const DEFAULT_ISSUES_URL = "https://github.com/MrSoulTv/sprout-website-maker/issues";
const ISSUES_URL = process.env.SPROUT_ISSUES_URL === undefined
  ? DEFAULT_ISSUES_URL
  : /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues$/.test(process.env.SPROUT_ISSUES_URL) ? process.env.SPROUT_ISSUES_URL : "";

// One AI job at a time, so a local model never runs twice at once on this computer.
let busy = Promise.resolve();
function oneAtATime(fn) {
  const run = busy.then(fn, fn);
  busy = run.catch(() => {});
  return run;
}

// A new page never takes over an existing page's address.
async function freeSlug(slug) {
  let s = slug || "page";
  for (let i = 2; await store.getPage(s); i++) s = `${slug}-${i}`;
  return s;
}

// A short, dated list of what changed on the site, newest last, so the AI knows what the
// site looks like now, including when the owner went back a step with Undo.
async function noteChange(text) {
  const s = await store.settings();
  const recent = [...(Array.isArray(s.recent) ? s.recent : []), { at: new Date().toISOString(), text: String(text).slice(0, 300) }].slice(-12);
  await store.saveSettings({ ...s, recent });
}

// How many times the AI looks at a picture of its draft and fixes it (0 to 2, default 2).
// The second look only happens when the first one found real problems (a score under 7).
const reviewRounds = (s) => (Number.isInteger(s.reviewRounds) && s.reviewRounds >= 0 && s.reviewRounds <= 2 ? s.reviewRounds : 2);
const lowest = (scores) => {
  const v = Object.values(scores || {}).filter((n) => Number.isFinite(n));
  return v.length ? Math.min(...v) : 0;
};

// Starts the site from a stock template: its pages become drafts (an existing page with the
// same address keeps its old version in Undo), and the site takes the template's look,
// design, colours and art direction. The site remembers the template, and the AI is told
// about it on every later change.
async function useTemplate(id) {
  const t = getTemplate(id);
  if (!t) return { error: "There's no template with that name." };
  const before = await store.settings();
  const look = { colors: before.colors || null, design: before.design || null };
  const made = [];
  for (const tp of t.pages) {
    const { page } = validatePage(structuredClone(tp));
    if (!page) continue;
    page.slug = tp.slug;
    resolvePageArt(page, {});
    const doc = await store.saveDraft(page, { by: `Template: ${t.name}`, prompt: "" }, made.length ? null : look);
    made.push({ slug: doc.slug, title: doc.title });
  }
  const now = await store.settings();
  await store.saveSettings({
    ...now,
    look: t.look,
    colors: cleanColors(t.colors),
    design: cleanDesign(t.design),
    direction: t.direction,
    template: { id, name: t.name, at: new Date().toISOString() },
  });
  await noteChange(`The owner started the site from the "${t.name}" template: pages ${made.map((p) => `"${p.title}"`).join(", ")} and the template's look.`);
  return { template: { id, name: t.name }, pages: made };
}

// A template's page as it would look, for the picker on the start page. Nothing is saved.
function templatePreview(id, slug) {
  const t = getTemplate(id);
  const tp = t && (t.pages.find((p) => p.slug === slug) || t.pages[0]);
  if (!tp) return null;
  const { page } = validatePage(structuredClone(tp));
  if (!page) return null;
  resolvePageArt(page, {});
  page.colors = t.colors;
  page.design = t.design;
  const nav = t.pages.map((p) => ({ title: p.title, slug: p.slug }));
  return renderPage(page, { siteName: t.name, tagline: t.blurb.split(".")[0], look: t.look, nav, colors: t.colors, design: t.design }, { label: `Template: ${t.name}` });
}

// The site's draft pages for the header and footer links, home first.
async function navFor() {
  const all = (await store.listPages()).filter((p) => !/-compare$/.test(p.slug));
  all.sort((a, b) => (a.slug === "home" ? -1 : b.slug === "home" ? 1 : 0));
  return all.slice(0, 6).map((p) => ({ title: p.title, slug: p.slug }));
}
const selfUrl = () => `http://${HOST === "0.0.0.0" ? "127.0.0.1" : HOST}:${PORT}`;

// Pages that exist only long enough to be photographed, at /candidate/<token>.
const candidates = new Map();
// Returns { desktop, phone } pictures, or null when Sprout can't take pictures here.
async function candidateShot(page, s) {
  const token = randomBytes(16).toString("hex");
  candidates.set(token, renderPage(page, { ...s, nav: await navFor() }, { label: "Draft check" }));
  try {
    const url = `${selfUrl()}/candidate/${token}`;
    const desktop = await screenshot(url);
    if (!desktop) return null;
    const phone = await screenshot(url, { width: 390, height: 1600 });
    return { desktop, phone };
  } finally {
    candidates.delete(token);
  }
}

async function draftFromPrompt({ prompt, slug, slot, use, saveAs, noNew }) {
  const settings = await store.settings();
  // What the AI is told about the rest of the site, so every page fits together.
  const all = await store.listPages();
  const homeDoc = await store.getPage("home");
  const hero = homeDoc?.blocks?.find((b) => b.type === "Hero");
  const site = {
    ...settings,
    pages: all.filter((p) => p.slug !== slug && !/-compare$/.test(p.slug)).slice(0, 20).map((p) => ({ title: p.title, slug: p.slug })),
    voice: hero && slug !== "home" ? `${hero.title}. ${hero.body || ""}`.slice(0, 300) : "",
  };
  const conn = use ? await connections.get(use) : await connections.pick(slot);
  if (!conn) throw new Error(slot === "compare" ? "Pick a second AI in Connections to compare." : "Add an AI in Connections first.");
  let current = slug ? await store.getPage(slug) : null;
  // Let the AI see the page as it looks now (ChatGPT plan only): the page being changed,
  // or for a new page the home page, or else the sample page, in the site's current look.
  let picture = null;
  if (KINDS[conn.kind]?.vision && slot === "main") {
    const self = selfUrl();
    const target = current ? `/preview/${encodeURIComponent(current.slug)}` : homeDoc ? "/preview/home" : "/sample";
    const what = current ? `the page being changed ("${current.title}")` : homeDoc ? "the site's home page (the new page should fit with it)" : "a sample page in the site's current look";
    const dataUrl = await screenshot(self + target);
    if (dataUrl) picture = { dataUrl, what };
  }
  // A short list of icon names that may fit, so the AI can use ready-made drawings.
  const icons = iconHints(`${prompt} ${settings.guide || ""} ${settings.siteName || ""} ${settings.tagline || ""}`);
  const result = await oneAtATime(() =>
    // owner: true, because only the site's owner can reach the prompt box.
    ai.makePage(conn, prompt, site, current ? { title: current.title, slug: current.slug, blocks: pageForAI(current).blocks } : null, { owner: true, picture, icons, noNew }),
  );
  // Asked for a new page while on another one: the AI makes the new page and this one stays as it is.
  const madeNew = Boolean(result.newPage && current && !saveAs);
  const wasOn = current;
  if (madeNew) current = null;
  // A change keeps the page's address; a compare draft sits next to its main page.
  result.page.slug = saveAs || (current ? current.slug : await freeSlug(result.page.slug));
  const by = `${conn.label || KINDS[conn.kind]?.name}${conn.model ? " · " + conn.model : ""}`;
  let { colors: suggested, design: rawDesign, note: aiNote, direction, ...page } = result.page;
  let designIdea = cleanDesign(rawDesign);
  // Drawings: icon names and pixel art become clean SVG; "keep:ID" keeps one already there.
  const existingArt = current ? artOnPage(current) : {};
  const artCount = resolvePageArt(page, existingArt);
  const who = conn.label || "The AI";
  // Never report a change that didn't happen.
  const same = current && JSON.stringify({ t: current.title, b: current.blocks }) === JSON.stringify({ t: page.title, b: page.blocks });
  const askedColours = /\b(colou?rs?|scheme|palette|theme|orange|teal|blue|green|red|purple|pink|yellow)\b/i.test(prompt);
  const askedDesign = /\b(design|look|looks|style|styl\w*|fonts?|typefaces?|layout|spac\w*|roomy|tight|compact|corners?|rounded|square|modern|elegant|fancy|friendly|bold|minimal\w*|clean|sleek|retro|techy?|dark|light|wide|narrow|cent(er|re)\w*|banner|hero|headline|shadows?|boxe?s?|boxed|outlined?|feel|vibe|professional|playful)\b/i.test(prompt);
  const notes = [];
  if (madeNew) notes.push(`${who} made a new page, "${page.title}", and left the page you were on as it was.`);
  if (aiNote) notes.push(`${who} says: ${aiNote}`);
  if (askedColours && !suggested && !designIdea) notes.push(`${who} didn't suggest any colours. You can pick colours yourself on step 3 (Pick a look).`);
  if (askedDesign && !designIdea && !askedColours) notes.push(`${who} didn't change the design. You can pick fonts, corners and layout yourself on step 3 (Pick a look).`);
  // A draft can always be undone, so the look the AI sends is used straight away on the main
  // draft (it used to wait for "Use this look"). The look before the change is kept with the
  // page's undo step. A compare draft only suggests, because two AIs can't both set the site's look.
  const before = await store.settings();
  const prevLook = { colors: before.colors || null, design: before.design || null };
  const live = slot === "main";
  let nextColors = suggested ? { ...(before.colors || {}), ...suggested } : before.colors || null;
  let nextDesign = designIdea ? cleanDesign({ ...(before.design || {}), ...designIdea }) : before.design || null;
  const colorsChanged = live && suggested && JSON.stringify(nextColors) !== JSON.stringify(before.colors || null);
  const designChanged = live && designIdea && JSON.stringify(nextDesign) !== JSON.stringify(before.design || null);
  let applyColours = Boolean(colorsChanged);
  let applyDesign = Boolean(designChanged);
  if (same && !applyColours && !applyDesign && (live || (!suggested && !designIdea))) {
    await store.logPrompt({ at: new Date().toISOString(), slot, by, prompt: prompt.slice(0, 1000), slug: current.slug, tries: result.tries, seconds: result.seconds, problems: result.problems, unchanged: true });
    return { slug: current.slug, title: current.title, by, plan: conn.kind === "chatgpt", seconds: result.seconds, tries: result.tries, preview: `/preview/${current.slug}`, unchanged: true, note: [`${who} sent the page back unchanged, so nothing changed.`, ...notes].join(" ") };
  }
  // The AI looks at a picture of what it made and fixes what doesn't look right, before it's
  // saved, so Undo is still one step (ChatGPT plan only; each round is one more request).
  const rounds = live && KINDS[conn.kind]?.vision ? reviewRounds(settings) : 0;
  let reviewed = null;
  for (let round = 0; round < rounds; round++) {
    const shot = await candidateShot({ ...page, colors: nextColors, design: nextDesign }, settings);
    if (!shot) break;
    let r;
    try {
      r = await oneAtATime(() =>
        ai.reviewPage(conn, prompt, site, { title: page.title, blocks: pageForAI(page).blocks, colors: nextColors, design: nextDesign }, { dataUrl: shot.desktop, phone: shot.phone }, { owner: true, icons }),
      );
    } catch (e) {
      notes.push(`${who} couldn't check a picture of the draft this time (${String(e.message).slice(0, 120)}).`);
      break;
    }
    reviewed = { rounds: round + 1, seconds: (reviewed?.seconds || 0) + r.seconds, fixes: reviewed?.fixes || [], scores: [...(reviewed?.scores || []), r.scores || {}] };
    if (r.ok) break;
    const fixed = r.page;
    resolvePageArt(fixed, { ...existingArt, ...artOnPage(page) });
    page = { ...page, title: fixed.title || page.title, blocks: fixed.blocks };
    if (fixed.colors) {
      suggested = { ...(suggested || {}), ...fixed.colors };
      nextColors = { ...(nextColors || {}), ...fixed.colors };
    }
    const fd = cleanDesign(fixed.design);
    if (fd) {
      designIdea = cleanDesign({ ...(designIdea || {}), ...fd });
      nextDesign = cleanDesign({ ...(nextDesign || {}), ...fd });
    }
    reviewed.fixes.push(r.fixes || "small fixes to how it looked.");
    // Only look again when the first look found something really wrong.
    if (lowest(r.scores) >= 7) break;
  }
  if (reviewed) {
    applyColours = Boolean(suggested && JSON.stringify(nextColors) !== JSON.stringify(before.colors || null));
    applyDesign = Boolean(designIdea && JSON.stringify(nextDesign) !== JSON.stringify(before.design || null));
    notes.push(reviewed.fixes.length ? `${who} looked at a picture of the draft and fixed this: ${reviewed.fixes.join(" ")}` : `${who} looked at a picture of the draft and it looked right.`);
  }
  if (artCount.dropped) notes.push(`${artCount.dropped} drawing${artCount.dropped === 1 ? "" : "s"} couldn't be used and ${artCount.dropped === 1 ? "was" : "were"} left out.`);
  if (applyColours || applyDesign) await store.saveSettings({ ...(await store.settings()), ...(applyColours ? { colors: nextColors } : {}), ...(applyDesign ? { design: nextDesign } : {}) });
  // The art direction is set by the first page, and changes only when the look is asked to change.
  if (live && direction && (!settings.direction || askedDesign || askedColours)) await store.saveSettings({ ...(await store.settings()), direction });
  const saved = await store.saveDraft(
    page,
    {
      by,
      prompt: prompt.slice(0, 1000),
      suggestedColors: live ? null : suggested || null,
      suggestedDesign: live ? null : designIdea || null,
    },
    applyColours || applyDesign ? prevLook : null,
  );
  if (applyDesign) notes.push(`${who} changed your site's design (${describeDesign(designIdea)}).`);
  else if (designIdea && !live) notes.push(`${who} suggests a new design for the whole site (${describeDesign(designIdea)}). It's only used if you press Use this look.`);
  if (applyColours) notes.push(`${who} set your site's colours (main ${nextColors.main || "unchanged"}, second ${nextColors.second || "unchanged"}).`);
  else if (suggested && !live) notes.push(`${who} suggests new colours for the whole site. They're only used if you press Use these colours.`);
  if (applyColours || applyDesign) notes.push("Undo puts the page and the look back as they were. Finish setup puts the new look on your site.");
  if (live) await noteChange(`${current ? `Changed "${page.title}"` : `Made a new page "${page.title}"`} from the request: ${prompt.slice(0, 200)}${applyColours || applyDesign ? ". The site's look changed too." : ""}`);
  const samples = (JSON.stringify(page).match(/\(sample\)/gi) || []).length;
  if (samples) notes.push(`${samples} made-up detail${samples === 1 ? " is" : "s are"} marked "(sample)" for you to swap for your own.`);
  await store.logPrompt({ at: new Date().toISOString(), slot, by, prompt: prompt.slice(0, 1000), slug: saved.slug, tries: result.tries, seconds: result.seconds, problems: result.problems, saw: result.saw, review: reviewed || undefined, art: artCount.kept || undefined, colors: suggested || undefined, design: designIdea || undefined, note: aiNote || undefined });
  // The first request becomes the starting point of the owner's notes for the AI. Only a request that
  // made a page counts: on a site started from a template, the first request is usually an edit
  // ("change the name to ..."), which says nothing about what the site is for.
  if (!settings.guide && slot === "main" && !current) await store.saveSettings({ ...(await store.settings()), guide: `What the site is for, in the owner's words: ${prompt.slice(0, 500)}` });
  // Asked for a new page and a change to the page they were on: make the change too, as its own step.
  let also = null;
  if (madeNew && live && result.thenChange && wasOn) {
    try {
      const second = await draftFromPrompt({ prompt: result.thenChange, slug: wasOn.slug, slot, use, noNew: true });
      also = { slug: second.slug, title: second.title, preview: second.preview, unchanged: second.unchanged, prompt: result.thenChange, by: second.by, seconds: second.seconds, tries: second.tries, reviewed: second.reviewed };
      notes.push(
        second.unchanged
          ? `${who} also tried to change "${wasOn.title}" (${result.thenChange}) but sent it back unchanged.`
          : `${who} also changed "${second.title}": ${result.thenChange}. Each page has its own Undo.`,
      );
    } catch (e) {
      notes.push(`${who} made the new page but couldn't make the change to "${wasOn.title}" this time (${String(e.message).slice(0, 120)}). You can ask for it again on that page.`);
    }
  }
  return {
    also,
    slug: saved.slug,
    title: saved.title,
    by,
    plan: conn.kind === "chatgpt",
    seconds: result.seconds,
    tries: result.tries,
    preview: `/preview/${saved.slug}`,
    unchanged: Boolean(same),
    saw: Boolean(result.saw),
    reviewed,
    colors: live ? null : suggested || null,
    colorsApplied: applyColours ? nextColors : null,
    design: live ? null : designIdea || null,
    designApplied: applyDesign ? designIdea : null,
    previewColors: !live && (suggested || designIdea) ? `/preview/${saved.slug}?suggested=1` : null,
    note: notes.join(" "),
  };
}

// Pictures for the Image blocks that have no photo yet, drawn by ChatGPT on the owner's plan.
// At most 3 per press, and nothing happens without a ChatGPT plan connection.
const mediaDir = path.join(dataDir, "media");
async function drawPictures(slug) {
  const doc = await store.getPage(slug);
  if (!doc) throw new Error("No draft with that name.");
  const conn = await connections.pick("main");
  if (!conn || KINDS[conn.kind]?.api !== "chatgpt") throw new Error("Drawing pictures needs your ChatGPT plan as the main AI in Connections.");
  const s = await store.settings();
  const todo = doc.blocks.map((b, i) => [b, i]).filter(([b]) => b.type === "Image" && !b.src).slice(0, 3);
  if (!todo.length) return { made: 0, note: "This page has no empty picture spots. Ask for an image on the page first, then press Draw pictures." };
  const style = [s.siteName && `for a website called "${s.siteName}"`, s.tagline, s.guide && s.guide.slice(0, 300), describeDesign(s.design), s.colors?.main && `use the colour ${s.colors.main} as an accent`]
    .filter(Boolean)
    .join("; ");
  const blocks = structuredClone(doc.blocks);
  let made = 0;
  for (const [b, i] of todo) {
    await connections.checkLimits(conn);
    const prompt = `A wide picture for a web page: ${b.alt || b.caption || doc.title}. Style: ${style}. No words, letters or logos in the picture.`;
    let png;
    try {
      ({ png } = await oneAtATime(() => chatgpt.picture(conn, prompt, { owner: true })));
      await connections.recordUse(conn, {});
    } catch (e) {
      if (e.usageLimit) await connections.recordUse(conn, { pauseSeconds: e.pauseSeconds || 0 });
      if (e.unsupported) e.message = "Your ChatGPT plan can't draw pictures for other apps yet: OpenAI only lets a plan connection use web search and a few other tools. Sprout's AI uses drawings and icons instead, which cost nothing extra.";
      if (made) break;
      throw e;
    }
    const buf = Buffer.from(png, "base64");
    const name = createHash("sha256").update(buf).digest("hex").slice(0, 16) + ".png";
    await mkdir(mediaDir, { recursive: true });
    await writeFile(path.join(mediaDir, name), buf);
    blocks[i] = { ...blocks[i], src: `/media/${name}` };
    made++;
  }
  const saved = await store.saveDraft({ title: doc.title, slug: doc.slug, blocks }, { by: `${doc.by || "You"} · pictures by ChatGPT` });
  await noteChange(`ChatGPT drew ${made} picture${made === 1 ? "" : "s"} for the empty image spots on "${doc.title}".`);
  return { made, slug: saved.slug, preview: `/preview/${saved.slug}`, left: doc.blocks.filter((b) => b.type === "Image" && !b.src).length - made };
}

// What the editor shows about one draft: its blocks and whether it's live.
function editView(doc) {
  if (!doc) return null;
  const live = doc.site?.hash && doc.site.hash === fingerprint(doc);
  const state = !doc.site?.id ? "new" : live ? "live" : "changed";
  return {
    slug: doc.slug,
    title: doc.title,
    blocks: doc.blocks,
    by: doc.by || "",
    updatedAt: doc.updatedAt,
    versions: doc.history?.length || 0,
    site: doc.site ? { id: doc.site.id, slug: doc.site.slug, at: doc.site.at } : null,
    state,
  };
}

// The simple editor. Drafts live here; Publish copies one onto the site.
async function editAction(body) {
  const a = body.action;
  if (a === "list") {
    const [drafts, sitePages] = await Promise.all([store.listPages(), site.pages({ action: "list" })]);
    const mine = drafts.filter((d) => !d.slug.endsWith("-compare"));
    // Say whether each page made here matches what's live, so the list can show it.
    for (const d of mine) d.state = d.site?.id ? editView(await store.getPage(d.slug))?.state || "changed" : "new";
    return { drafts: mine, site: sitePages };
  }
  if (a === "get") return editView(await store.getPage(String(body.slug || ""))) || { error: "No draft with that name." };
  if (a === "open") {
    const id = Number(body.id);
    // Work already started on this page here stays as it is.
    const mine = (await store.listPages()).find((d) => d.site?.id === id);
    if (mine) return editView(await store.getPage(mine.slug));
    const r = await site.pages({ action: "get", id });
    if (!r.ok) return { error: r.error };
    const page = fromSite(r.page);
    if (!page) return { error: "That page couldn't be opened here." };
    let slug = page.slug.replace(/\//g, "-");
    for (let i = 2; await store.getPage(slug); i++) slug = `${page.slug.replace(/\//g, "-")}-${i}`;
    const fromLive = r.page.status === "published";
    const doc = await store.saveDraft(
      { ...page, slug },
      { by: "Your site", site: { id: r.page.id, slug: r.page.slug, hash: fromLive ? fingerprint(page) : "", at: new Date().toISOString() } },
    );
    return editView(doc);
  }
  if (a === "new") {
    const title = String(body.title || "").trim().slice(0, 120) || "New page";
    const { page } = validatePage({ title, slug: title, blocks: [{ type: "Hero", title, body: "" }] });
    page.slug = await freeSlug(page.slug);
    return editView(await store.saveDraft(page, { by: "You" }));
  }
  if (a === "save") {
    const slug = String(body.slug || "");
    const old = await store.getPage(slug);
    if (!old) return { error: "No draft with that name." };
    const { page } = validatePage({ title: body.title, slug, blocks: body.blocks });
    if (!page) return { error: "A page needs at least one block." };
    resolvePageArt(page, artOnPage(old));
    page.slug = old.slug;
    return editView(await store.saveDraft(page, { by: "You" }));
  }
  if (a === "publish") {
    const doc = await store.getPage(String(body.slug || ""));
    if (!doc) return { error: "No draft with that name." };
    const { layout, notes } = toLayout(doc);
    const siteSlug = doc.site?.slug || doc.slug;
    const hero = doc.blocks[0]?.type === "Hero" ? doc.blocks[0] : null;
    const r = await site.pages({
      action: "save",
      id: doc.site?.id,
      title: doc.title,
      slug: siteSlug,
      layout,
      summary: (hero?.body || "").split(/\n\s*\n/)[0].slice(0, 300),
      eyebrow: hero?.eyebrow || "",
      publish: true,
    });
    if (!r.ok) return { error: r.error };
    const saved = await store.setSite(doc.slug, { id: r.id, slug: r.slug, hash: fingerprint(doc), at: new Date().toISOString() });
    return { ...editView(saved), notes, url: `/${r.slug}/` };
  }
  return { error: "Unknown action" };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const p = url.pathname;

    // The owner pages and /api are for this computer only. Block other websites
    // from poking them through the owner's browser (wrong Host, or a form post
    // that isn't JSON).
    if (p.startsWith("/api/")) {
      const host = String(req.headers.host || "").toLowerCase();
      const okHost = [`${HOST}:${PORT}`, `127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(host);
      const isJson = String(req.headers["content-type"] || "").startsWith("application/json");
      if (!okHost || (req.method !== "GET" && !isJson)) return send(res, 403, { error: "Not allowed from here." });
    }

    if (p === "/api/settings" && req.method === "GET") return send(res, 200, await store.settings());
    if (p === "/api/settings" && req.method === "POST") {
      const merged = { ...(await store.settings()), ...cleanSettings(await json(req)), savedAt: new Date().toISOString() };
      await store.saveSettings(merged);
      return send(res, 200, merged);
    }

    // Connections: which AIs this site may use. Keys and sign-ins never come back out.
    if (p === "/api/connections" && req.method === "GET") {
      const kinds = Object.fromEntries(
        Object.entries(KINDS).map(([id, k]) => [id, { name: k.name, group: k.group, about: k.about, base: k.base || "", noKey: Boolean(k.noKey), needsAccount: Boolean(k.needsAccount), limits: k.limits || null, freeOnly: k.freeOnly || "", getKey: k.getKey || "", vision: Boolean(k.vision), defaultModel: k.defaultModel || "", tested: Boolean(k.tested) }]),
      );
      return send(res, 200, { kinds, ...(await connections.list()), manageUsage: MANAGE_USAGE, redirect: chatgpt.redirect });
    }
    if (p === "/api/connections" && req.method === "POST") {
      const b = await json(req);
      const id = typeof b.id === "string" ? b.id : "";
      try {
        if (b.action === "add") return send(res, 200, { item: await connections.add(b) });
        if (b.action === "update") return send(res, 200, { item: await connections.update(id, b) });
        if (b.action === "pick") return send(res, 200, { picks: await connections.setPick(b.slot, id || null) });
        if (b.action === "models") {
          const conn = await connections.get(id);
          if (!conn) return send(res, 404, { error: "That connection is gone." });
          return send(res, 200, { models: (await ai.listModels(conn)).slice(0, 300) });
        }
        if (b.action === "scan-local") return send(res, 200, await scanLocal());
        if (b.action === "signin") return send(res, 200, await chatgpt.start(id));
        if (b.action === "finish") return send(res, 200, await chatgpt.finish(b.address));
        if (b.action === "welcomed") return send(res, 200, (await connections.markWelcomed(id), {}));
        if (b.action === "signout") return send(res, 200, await chatgpt.signOut(id));
        if (b.action === "remove") {
          const conn = await connections.get(id);
          let confirmed = true;
          if (conn?.kind === "chatgpt" && conn.secrets?.refresh_token) ({ confirmed } = await chatgpt.signOut(id));
          await connections.remove(id);
          return send(res, 200, { removed: true, confirmed });
        }
        return send(res, 400, { error: "Unknown action" });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }

    // The prompt box. Makes (or changes) a draft page with the connected AI.
    if (p === "/api/prompt" && req.method === "POST") {
      const { prompt, slug, compare, use } = await json(req);
      if (typeof prompt !== "string" || !prompt.trim()) return send(res, 400, { error: "Type what you'd like first." });
      const text = prompt.trim().slice(0, 2000);
      const main = await draftFromPrompt({ prompt: text, slug, slot: "main", use: typeof use === "string" ? use : "" }).catch((e) => ({ error: e.message, usageLimit: Boolean(e.usageLimit) }));
      let other = null;
      if (compare && (await connections.pick("compare"))) {
        const base = main.slug || slug;
        const otherSlug = base ? base + "-compare" : undefined;
        const existing = otherSlug && (await store.getPage(otherSlug)) ? otherSlug : undefined;
        other = await draftFromPrompt({ prompt: text, slug: existing, slot: "compare", saveAs: otherSlug }).catch((e) => ({ error: e.message }));
      } else if (compare) other = { error: "Pick a second AI in Connections to compare." };
      return send(res, main.error ? 502 : 200, { main, compare: other });
    }

    // The private AI link. /mcp/<secret>, POST only, JSON-RPC.
    // Reached through Cloudflare it can live under /sprout/mcp/<secret> on your own domain.
    const mcpPath = p.startsWith("/sprout/mcp/") ? p.slice(7) : p;
    if (mcpPath.startsWith("/mcp/")) {
      const m = await store.mcp();
      if (!m.on || !secretMatches(mcpPath.slice(5), m.secret)) return send(res, 404, { error: "Not found" });
      // From outside the home network only with a valid Cloudflare Access sign-in.
      const acc = accessConfig();
      if (acc) {
        const who = await checkAccess(req, acc).catch((e) => ({ ok: false, why: e.message }));
        if (!who.ok) return send(res, 403, { error: "Sign-in needed: " + who.why });
      } else if (viaCloudflare(req)) return send(res, 403, { error: "The AI link only works on the home network until the sign-in check is set up." });
      if (req.method === "DELETE") return send(res, 200, {});
      if (req.method !== "POST") {
        res.writeHead(405, { Allow: "POST", "Cache-Control": "no-store" });
        return res.end();
      }
      const body = JSON.parse((await readBody(req, 12 * 1024 * 1024)) || "null");
      const label = "Outside AI (link)";
      const ctx = { mediaDir };
      if (Array.isArray(body)) {
        const out = (await Promise.all(body.map((msg) => handleRpc(store, msg, label, ctx)))).filter(Boolean);
        if (!out.length) return (res.writeHead(202), res.end());
        return send(res, 200, out);
      }
      const out = await handleRpc(store, body, label, ctx);
      if (!out) return (res.writeHead(202), res.end());
      return send(res, 200, out);
    }
    // Owner controls for the link (this page only).
    if (p === "/api/mcp" && req.method === "GET") {
      const m = await store.mcp();
      return send(res, 200, { on: Boolean(m.on), path: m.on ? `/mcp/${m.secret}` : "", madeAt: m.madeAt || null, signInCheck: Boolean(accessConfig()) });
    }
    if (p === "/api/mcp" && req.method === "POST") {
      const { action } = await json(req);
      const m = await store.mcp();
      let next = m;
      if (action === "on") next = { on: true, secret: m.secret || newSecret(), madeAt: m.madeAt || new Date().toISOString() };
      else if (action === "new") next = { on: true, secret: newSecret(), madeAt: new Date().toISOString() };
      else if (action === "off") next = { on: false, secret: "", madeAt: null };
      else return send(res, 400, { error: "Unknown action" });
      await store.saveMcp(next);
      return send(res, 200, { on: next.on, path: next.on ? `/mcp/${next.secret}` : "", madeAt: next.madeAt });
    }

    // The real site behind the Start button (Docker on this computer).
    if (p === "/api/site" && req.method === "GET") return send(res, 200, await site.status());
    if (p === "/api/site" && req.method === "POST") {
      const body = await json(req);
      if (body.action === "start") return send(res, 200, await site.start(await store.settings()));
      if (body.action === "stop") return send(res, (await site.stop()) ? 200 : 500, await site.status());
      if (body.action === "log") return send(res, 200, { log: site.log() });
      if (body.action === "online") {
        const r = await site.goOnline(await store.settings(), {
          token: typeof body.token === "string" ? body.token.slice(0, 4000) : "",
          hostname: typeof body.hostname === "string" ? body.hostname.slice(0, 260) : "",
        });
        return send(res, r.ok ? 200 : 400, r.ok ? await site.status() : r);
      }
      if (body.action === "offline") {
        const r = await site.goOffline(await store.settings());
        return send(res, r.ok ? 200 : 500, r.ok ? await site.status() : r);
      }
      if (body.action === "check") return send(res, 200, await site.check());
      if (body.action === "apply") {
        const r = await site.apply(await store.settings());
        return send(res, r.ok ? 200 : 400, r);
      }
      if (body.action === "owner") {
        const email = typeof body.email === "string" ? body.email.trim().slice(0, 200) : "";
        const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
        const r = await site.setOwner(email, password);
        return send(res, r.ok ? 200 : 400, r.ok ? { ok: true, made: r.made, email: r.email, members: r.members } : { error: r.error || "That didn't work." });
      }
      // Members and forum: a summary, and the two choices shown on step 5.
      if (body.action === "members") {
        const r = await site.people({ action: "status" });
        return send(res, 200, r.ok ? { ok: true, accounts: r.accounts, waiting: r.waiting, reports: r.reports, topics: r.topics, join_mode: r.join_mode, forum_on: r.forum_on, owner: !!r.owner } : { ok: false, error: r.error });
      }
      if (body.action === "members-save") {
        const mode = ["open", "approval", "code", "closed"].includes(body.join_mode) ? body.join_mode : null;
        if (!mode) return send(res, 400, { error: "Pick who can make an account." });
        const r = await site.people({ action: "settings", join_mode: mode, forum_on: body.forum_on === true });
        return send(res, r.ok ? 200 : 400, r.ok ? { ok: true } : { error: r.error || "That didn't work." });
      }
      return send(res, 400, { error: "Unknown action" });
    }

    if (p === "/api/edit" && req.method === "POST") {
      const r = await editAction(await json(req, 256 * 1024));
      return send(res, r?.error ? 400 : 200, r);
    }

    if (p === "/api/pages" && req.method === "GET") return send(res, 200, await store.listPages());
    // Report a problem: what goes in a report (no keys, prompts or page words).
    if (p === "/api/diagnostics" && req.method === "GET") {
      const { items } = await connections.list();
      const st = await site.status().catch(() => null);
      return send(res, 200, { ...diagnostics({ items, kinds: KINDS, pages: (await store.listPages()).length, site: st?.ready || null }), issuesUrl: ISSUES_URL });
    }
    // Puter in the owner's browser: the page asks for work and posts answers.
    if (p === "/api/browser-ai/next" && req.method === "GET") {
      if (!(await connections.list()).items.some((i) => KINDS[i.kind]?.api === "browser")) return send(res, 404, { error: "No in-browser AI is connected." });
      return send(res, 200, (await browserAi.next()) || {});
    }
    if (p === "/api/browser-ai/answer" && req.method === "POST") {
      const b = await json(req, 2 * 1024 * 1024);
      return send(res, browserAi.answer(b.id, { text: b.text, error: b.error }) ? 200 : 404, { ok: true });
    }
    // Download my site: every page as plain web pages in one zip (no Docker needed).
    if (p === "/api/export" && req.method === "GET") {
      const s = await store.settings();
      const pages = [];
      for (const it of await store.listPages()) {
        const pg = await store.getPage(it.slug);
        if (pg) pages.push(pg);
      }
      const r = await exportSite({ pages, site: { ...s, nav: await navFor() }, renderPage, styleCss, publicDir, mediaDir }).catch((e) => ({ error: e.message }));
      if (r.error) return send(res, 400, { error: r.error });
      res.writeHead(200, { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${r.folder}.zip"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      return res.end(r.zip);
    }
    // Stock templates: the list for the picker, and starting the site from one.
    if (p === "/api/templates" && req.method === "GET") return send(res, 200, { templates: templateList(), current: (await store.settings()).template || null });
    if (p === "/api/templates" && req.method === "POST") {
      const r = await useTemplate(String((await json(req)).id || ""));
      return send(res, r.error ? 404 : 200, r);
    }
    if (p === "/api/undo" && req.method === "POST") {
      const { slug } = await json(req);
      const doc = await store.undo(String(slug || ""), { allowRemove: true });
      if (!doc) return send(res, 404, { error: "Nothing to undo." });
      // The look before that change comes back too, and the AI is told what happened.
      if (doc.undoneLook) {
        const now = await store.settings();
        await store.saveSettings({ ...now, colors: doc.undoneLook.colors || null, design: doc.undoneLook.design || null });
      }
      const after = await store.settings();
      const what = doc.removed
        ? `the new page "${doc.title}" was taken away${doc.undoneLook ? " and the site's look" : ""}`
        : doc.undoneNew
          ? `the site's look`
          : doc.undoneLook
            ? `"${doc.title}" and the site's look`
            : `"${doc.title}"`;
      await noteChange(`The owner pressed Undo: ${what}${doc.removed ? "" : " went back one step"}.${doc.undoneLook ? ` The look is now: ${describeDesign(after.design) || "the look's own design"}; colours ${after.colors?.main ? `main ${after.colors.main}, second ${after.colors.second || "default"}` : "the look's own"}.` : ""} Treat the page as it is now, not as it was before the Undo.`);
      return send(res, 200, { slug: doc.slug, title: doc.title, look: Boolean(doc.undoneLook), removed: Boolean(doc.removed), versions: doc.history?.length || 0 });
    }

    // ChatGPT draws the empty picture spots on a page (ChatGPT plan only, owner only).
    if (p === "/api/draw" && req.method === "POST") {
      const { slug } = await json(req);
      const r = await drawPictures(String(slug || "")).catch((e) => ({ error: e.message, unsupported: Boolean(e.unsupported), usageLimit: Boolean(e.usageLimit) }));
      return send(res, r.error ? 502 : 200, r);
    }

    // A draft being checked by the AI, photographed once and then gone.
    if (p.startsWith("/candidate/") && req.method === "GET") {
      const html = candidates.get(p.slice(11));
      if (!html) return send(res, 404, "Not found", "text/plain");
      return send(res, 200, html, TYPES[".html"], "'self'");
    }

    // Pictures ChatGPT drew for this site.
    if (p.startsWith("/media/") && req.method === "GET") {
      const name = p.slice(7);
      if (!MEDIA_NAME.test(name) || !existsSync(path.join(mediaDir, name))) return send(res, 404, "Not found", "text/plain");
      return send(res, 200, await readFile(path.join(mediaDir, name)), MEDIA_TYPES[name.split(".").pop()]);
    }

    if (p.startsWith("/template/") && req.method === "GET") {
      const [id, slug] = p.slice(10).split("/").map((s) => decodeURIComponent(s || ""));
      const html = templatePreview(id, slug);
      if (!html) return send(res, 404, "No template with that name.", "text/plain");
      return send(res, 200, html, TYPES[".html"], "'self'");
    }
    if (p.startsWith("/preview/") && req.method === "GET") {
      const page = await store.getPage(decodeURIComponent(p.slice(9)));
      if (!page) return send(res, 404, "No draft with that name.", "text/plain");
      const s = await store.settings();
      const trySuggested = url.searchParams.get("suggested") === "1" && (page.suggestedColors || page.suggestedDesign);
      const shown = {
        ...page,
        colors: trySuggested && page.suggestedColors ? page.suggestedColors : s.colors || null,
        design: trySuggested && page.suggestedDesign ? { ...(s.design || {}), ...page.suggestedDesign } : s.design || null,
      };
      return send(res, 200, renderPage(shown, { ...s, nav: await navFor() }, { label: `Draft by ${page.by || "you"}${trySuggested ? " · suggested look" : ""}` }), TYPES[".html"], "'self'");
    }

    if (req.method !== "GET") return send(res, 405, { error: "Not allowed" });

    // The design choices and ready-made sets, for step 3.
    if (p === "/api/design") return send(res, 200, { options: DESIGN, presets: PRESETS });
    // A sample page in the current look, so step 3 shows each change straight away.
    if (p === "/sample") {
      const s = await store.settings();
      return send(res, 200, renderPage({ ...SAMPLE_PAGE, colors: s.colors || null, design: s.design || null }, s, { label: "Sample page" }), TYPES[".html"], "'self'");
    }
    if (p === "/colors.css") {
      const q = styleFromQuery(url.searchParams);
      const s = q.given ? q : await store.settings();
      return send(res, 200, styleCss(s.colors, s.design), TYPES[".css"]);
    }

    // The try-it page shares the page format and renderer with the server.
    if (p === "/try/lib/blocks.mjs" || p === "/try/lib/render.mjs" || p === "/try/lib/svg.mjs") {
      return send(res, 200, await readFile(path.join(here, "lib", path.basename(p))), TYPES[".js"]);
    }
    // Sprout's skill pack, for pasting into an AI app.
    if (p.startsWith("/pack/")) {
      const PACK = {
        "connect-your-ai.md": "docs/connect-your-ai.md",
        "SKILL.md": "skills/sprout/SKILL.md",
        "chatgpt.txt": "skills/prompts/chatgpt.txt",
        "local-model.txt": "skills/prompts/local-model.txt",
        "mcp-tools.md": "docs/mcp-tools.md",
        "persona.md": "skills/persona.md",
      };
      const f = PACK[p.slice(6)];
      if (!f) return send(res, 404, "Not found", "text/plain");
      return send(res, 200, await readFile(path.join(here, f)), "text/plain; charset=utf-8");
    }
    let rel = decodeURIComponent(p);
    if (rel === "/") rel = "/index.html";
    if (rel === "/try" || rel === "/try/") rel = "/try/index.html";
    if (rel === "/edit" || rel === "/edit/") rel = "/edit/index.html";
    let tryCsp = rel.startsWith("/try/") ? TRY_CSP : null;
    if ((rel === "/index.html" || rel === "/edit/index.html") && (await connections.list()).items.some((i) => KINDS[i.kind]?.api === "browser")) tryCsp = PUTER_CSP("'none'");
    const file = path.normalize(path.join(publicDir, rel));
    if (!file.startsWith(publicDir + path.sep) || !existsSync(file)) return send(res, 404, "Not found", "text/plain");
    return send(res, 200, await readFile(file), TYPES[path.extname(file)] || "application/octet-stream", "'none'", tryCsp);
  } catch (err) {
    if (err.status) return send(res, err.status, { error: err.message });
    console.error("Sprout:", err);
    return send(res, 500, { error: "Something went wrong: " + err.message + " If it keeps happening, use Report a problem." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Sprout: http://${HOST}:${PORT}/`);
});
