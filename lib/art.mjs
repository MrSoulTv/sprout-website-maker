// Drawings on pages: icons from Sprout's built-in sets, pixel art and simple SVG drawings
// the AI writes. All of it is drawn by the browser, so no graphics card is needed.
// Every drawing is cleaned by svg.mjs before it is kept.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanSvg, pixelsToSvg } from "./svg.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
let pack = null;
function icons() {
  if (!pack) {
    try {
      pack = JSON.parse(readFileSync(path.join(here, "..", "assets", "icons.json"), "utf8"));
    } catch {
      pack = { line: {}, pixel: {}, tags: {} };
    }
  }
  return pack;
}

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// One icon by name: "line:rocket", "pixel:heart", or "icon:rocket" (either set).
export function iconSvg(name) {
  const m = String(name || "").trim().toLowerCase().match(/^(line|pixel|icon):([a-z0-9-]{1,60})$/);
  if (!m) return null;
  const p = icons();
  if (m[1] !== "pixel" && p.line[m[2]]) return { from: `line:${m[2]}`, svg: p.line[m[2]] };
  if (m[1] !== "line" && p.pixel[m[2]]) return { from: `pixel:${m[2]}`, svg: p.pixel[m[2]] };
  return null;
}

// Turns what the AI wrote for "art" into { id, from, svg }, or null.
// existing: map of id -> art already on the page, for "keep:ID".
export function resolveArt(spec, existing = {}) {
  if (!spec) return null;
  if (typeof spec === "object" && typeof spec.svg === "string" && typeof spec.id === "string" && existing[spec.id]) return existing[spec.id];
  let from = "", svg = "";
  if (typeof spec === "string") {
    const s = spec.trim();
    const keep = s.match(/^keep:([a-z0-9]{1,20})$/i);
    if (keep) return existing[keep[1]] || null;
    if (s.startsWith("<")) {
      svg = cleanSvg(s);
      from = "drawn";
    } else {
      const ic = iconSvg(s);
      if (!ic) return null;
      ({ from, svg } = ic);
    }
  } else if (typeof spec === "object") {
    if (Array.isArray(spec.pixels)) {
      svg = pixelsToSvg(spec.pixels, spec.palette);
      from = "pixels";
    } else if (typeof spec.svg === "string") {
      svg = cleanSvg(spec.svg);
      from = "drawn";
    } else if (typeof spec.icon === "string") {
      const ic = iconSvg(spec.icon.includes(":") ? spec.icon : `icon:${spec.icon}`);
      if (!ic) return null;
      ({ from, svg } = ic);
    }
  }
  if (!svg) return null;
  const id = hash(svg).slice(0, 8);
  return { id, from, svg: cleanSvg(svg, { prefix: "d" + id }) || svg };
}

// Every drawing on a page, by id.
export function artOnPage(page) {
  const out = {};
  for (const b of page?.blocks || []) {
    if (b.art?.id) out[b.art.id] = b.art;
    for (const it of b.items || []) if (it.art?.id) out[it.art.id] = it.art;
  }
  return out;
}

// Cleans every "art" on a page the AI sent back. Returns how many drawings it kept and dropped.
export function resolvePageArt(page, existing = {}) {
  let kept = 0, dropped = 0;
  const fix = (holder) => {
    if (holder.art === undefined || holder.art === null || holder.art === "") {
      delete holder.art;
      return;
    }
    const a = resolveArt(holder.art, existing);
    if (a) {
      holder.art = a;
      kept++;
    } else {
      delete holder.art;
      dropped++;
    }
  };
  for (const b of page.blocks || []) {
    fix(b);
    for (const it of b.items || []) fix(it);
  }
  return { kept, dropped };
}

// The page as the AI sees it: icons by name, other drawings as "keep:ID", so the
// SVG isn't sent back and forth every time.
export function pageForAI(page) {
  const short = (a) => (a?.from && /^(line|pixel):/.test(a.from) ? a.from : a?.id ? `keep:${a.id}` : undefined);
  return {
    ...page,
    blocks: (page.blocks || []).map((b) => ({
      ...b,
      ...(b.art ? { art: short(b.art) } : {}),
      ...(b.items ? { items: b.items.map((it) => ({ ...it, ...(it.art ? { art: short(it.art) } : {}) })) } : {}),
    })),
  };
}

// Icon names that may fit a request, so the AI gets a short list instead of thousands.
const BASIC = {
  line: ["star", "heart", "phone", "mail", "map-pin", "clock", "calendar", "users", "check", "sparkles", "shield-check", "award", "camera", "gift", "smile", "sun", "leaf", "home", "shopping-bag", "message-circle"],
  pixel: ["heart", "star", "gamepad", "trophy", "coin", "zap", "gift", "music", "crown", "sparkles", "alien", "joystick"],
};
export function iconHints(text, { line = 50, pixel = 30 } = {}) {
  const p = icons();
  const words = [...new Set(String(text || "").toLowerCase().match(/[a-z]{3,}/g) || [])].filter((w) => !STOP.has(w)).slice(0, 60);
  const score = (name, tags = []) => {
    let s = 0;
    const parts = name.split("-");
    for (const w of words) {
      const stems = [...new Set([w, w.replace(/s$/, ""), w.replace(/(ies|es|ing|ed)$/, "")])].filter((x) => x.length >= 3);
      if (stems.some((x) => parts.includes(x))) s += 3;
      else if (stems.some((x) => x.length > 3 && name.includes(x))) s += 1;
      if (tags.some((t) => stems.includes(t))) s += 2;
    }
    return s;
  };
  const pick = (set, n, tags) =>
    Object.keys(set)
      .map((k) => [k, score(k, tags?.[k])])
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
      .slice(0, n)
      .map(([k]) => k);
  const keepKnown = (list, set) => list.filter((k) => set[k]);
  return {
    line: [...new Set([...pick(p.line, line, p.tags), ...keepKnown(BASIC.line, p.line)])],
    pixel: [...new Set([...pick(p.pixel, pixel), ...keepKnown(BASIC.pixel, p.pixel)])],
  };
}
const STOP = new Set("the and for with that this your you our are can make site page website change look whole add some more less into from about like want just could would should give have has its it's them they their there then than what when where which while will also only very much really kind little bit fit vibe".split(" "));
