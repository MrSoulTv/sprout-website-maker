// Site design: the choices the owner (or the AI, when asked) makes about how the
// whole site looks, beyond colours. Each choice is one of a short list, so the
// AI can't add CSS or anything else; Sprout turns the choices into a stylesheet.
// The same stylesheet is used for previews and for the real site.
// Fonts ship with Sprout (public/fonts, SIL Open Font Licence), so nothing loads from elsewhere.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import { hex, cleanColors, colorsCss, inkFor, readableOn, HEADINGS } from "./colors.mjs";

export const DESIGN = {
  font: {
    classic: "Classic serif headings",
    modern: "Modern and clean",
    friendly: "Rounded and friendly",
    elegant: "Elegant, like a book",
    stylish: "Stylish, like a magazine",
    geometric: "Smart and geometric",
    handwritten: "Handwritten headings",
    bold: "Big and bold headings",
    tech: "Techy",
  },
  corners: { sharp: "Square corners", soft: "Slightly rounded", round: "Very rounded" },
  spacing: { compact: "Tight", comfy: "Normal", airy: "Lots of space" },
  width: { narrow: "Narrow, easy reading", normal: "Normal", wide: "Wide", full: "Very wide, fills big screens" },
  align: { left: "Left", center: "Centred headlines", all: "Everything centred" },
  hero: { simple: "Simple", big: "Big headline", banner: "Coloured banner" },
  sections: { flat: "No boxes", boxed: "Every section in a box", outlined: "Thin outlines", shadow: "Boxes with a soft shadow" },
  mode: { auto: "Match the visitor's device", light: "Always light", dark: "Always dark" },
  pattern: { none: "No pattern", dots: "Dots", grid: "Grid lines", stripes: "Stripes", checks: "Checks", pixels: "Pixel checks", waves: "Waves", stars: "Stars", retrogrid: "Retro neon grid" },
};

// Ready-made sets, for people who'd rather pick a feel than each setting.
export const PRESETS = {
  modern: { name: "Clean and modern", design: { font: "modern", corners: "soft", spacing: "comfy", width: "normal", align: "left", hero: "big", sections: "shadow" } },
  friendly: { name: "Warm and friendly", design: { font: "friendly", corners: "round", spacing: "airy", width: "normal", align: "center", hero: "banner", sections: "boxed" } },
  elegant: { name: "Calm and elegant", design: { font: "elegant", corners: "sharp", spacing: "airy", width: "narrow", align: "center", hero: "simple", sections: "flat" } },
  bold: { name: "Big and bold", design: { font: "bold", corners: "sharp", spacing: "comfy", width: "wide", align: "left", hero: "banner", sections: "outlined" } },
  techy: { name: "Dark and techy", design: { font: "tech", corners: "soft", spacing: "comfy", width: "wide", align: "left", hero: "big", sections: "outlined", mode: "dark" } },
};

// Keeps only known choices and a real #rrggbb background. Returns null when empty.
export function cleanDesign(d) {
  if (!d || typeof d !== "object") return null;
  const out = {};
  for (const [key, options] of Object.entries(DESIGN)) {
    const v = typeof d[key] === "string" ? d[key].trim().toLowerCase() : "";
    if (v && v in options) out[key] = v;
  }
  const bg = hex(d.background || d.bg);
  if (bg) out.background = bg;
  return Object.keys(out).length ? out : null;
}

export const LABELS = { font: "font", corners: "corners", spacing: "spacing", width: "page width", align: "headlines", hero: "top of the page", sections: "sections", mode: "light or dark", pattern: "background pattern" };

// One line in plain words, for notes to the owner.
export function describeDesign(d) {
  const dd = cleanDesign(d);
  if (!dd) return "";
  const parts = [];
  for (const [key, options] of Object.entries(DESIGN)) if (dd[key]) parts.push(`${LABELS[key]}: ${options[dd[key]].toLowerCase()}`);
  if (dd.background) parts.push(`background colour ${dd.background}`);
  return parts.join(", ");
}

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
// Fonts bundled in public/fonts and site/theme/public/fonts. weight is a range for variable fonts.
const FILES = {
  Inter: ["inter-vf.woff2", "100 900"],
  Nunito: ["nunito-vf.woff2", "200 1000"],
  Lora: ["lora-vf.woff2", "400 700"],
  "Playfair Display": ["playfair-display-vf.woff2", "400 900"],
  Montserrat: ["montserrat-vf.woff2", "100 900"],
  "Space Grotesk": ["space-grotesk-vf.woff2", "300 700"],
  Caveat: ["caveat-vf.woff2", "400 700"],
  Merriweather: ["merriweather-vf.woff2", "300 900"],
  "Archivo Black": ["archivo-black-400.woff2", "400"],
};
const FONTS = {
  classic: { uses: ["Merriweather"], body: SANS, head: `Merriweather, Georgia, serif`, weight: 800, extra: "" },
  modern: { uses: ["Inter"], body: `Inter, ${SANS}`, head: `Inter, ${SANS}`, weight: 750, extra: "letter-spacing:-0.025em;" },
  friendly: { uses: ["Nunito"], body: `Nunito, ${SANS}`, head: `Nunito, ${SANS}`, weight: 850, extra: "" },
  elegant: { uses: ["Lora"], body: `Lora, Georgia, serif`, head: `Lora, Georgia, serif`, weight: 500, extra: "letter-spacing:0.005em;" },
  stylish: { uses: ["Playfair Display", "Inter"], body: `Inter, ${SANS}`, head: `"Playfair Display", Georgia, serif`, weight: 700, extra: "letter-spacing:-0.01em;" },
  geometric: { uses: ["Montserrat"], body: `Montserrat, ${SANS}`, head: `Montserrat, ${SANS}`, weight: 800, extra: "letter-spacing:-0.01em;" },
  handwritten: { uses: ["Caveat", "Nunito"], body: `Nunito, ${SANS}`, head: `Caveat, "Segoe Print", cursive`, weight: 700, extra: "letter-spacing:0;font-size:1.25em;" },
  bold: { uses: ["Archivo Black", "Inter"], body: `Inter, ${SANS}`, head: `"Archivo Black", "Arial Black", Impact, ${SANS}`, weight: 400, extra: "letter-spacing:-0.01em;" },
  tech: { uses: ["Space Grotesk"], body: `"Space Grotesk", ${SANS}`, head: `"Space Grotesk", ui-monospace, monospace`, weight: 700, extra: "letter-spacing:-0.02em;" },
};
function fontFaces(names) {
  return names
    .map((n) => `@font-face{font-family:"${n}";src:url(/fonts/${FILES[n][0]}) format("woff2");font-weight:${FILES[n][1]};font-style:normal;font-display:swap}`)
    .join("\n");
}
const RADIUS = { sharp: { box: "2px", btn: "2px" }, soft: { box: "10px", btn: "10px" }, round: { box: "24px", btn: "999px" } };
const SPACE = { compact: { gap: "10px", pad: "18px", top: "24px", lh: "1.5" }, airy: { gap: "36px", pad: "44px", top: "72px", lh: "1.75" } };
const WIDTH = { narrow: "760px", normal: "1040px", wide: "1240px", full: "1560px" };

// Mixes two #rrggbb colours; amount is how much of b.
function mix(a, b, amount) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (shift) => Math.round(((pa >> shift) & 255) * (1 - amount) + ((pb >> shift) & 255) * amount);
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("");
}

function palette(dd) {
  if (dd.background) {
    const bg = dd.background;
    const ink = inkFor(bg) === "#ffffff" ? "#f1f1ee" : "#1c1b19";
    return { bg, surface: mix(bg, ink, 0.06), ink, muted: mix(ink, bg, 0.35), line: mix(bg, ink, 0.16) };
  }
  if (dd.mode === "light") return { bg: "#fbfaf7", surface: "#ffffff", ink: "#1c1b19", muted: "#5d5a54", line: "#e4e0d8" };
  if (dd.mode === "dark") return { bg: "#141413", surface: "#1d1d1b", ink: "#eeece6", muted: "#a9a59c", line: "#34332f" };
  return null;
}

// Preview pages use public/looks.css (body.look-*, .page, .blk, .card, .btn);
// the real site uses site/theme/public/site.css (.shell, CSS variables, chud-visual-*).
// Every rule below covers both, and comes after them, so it wins.
export function designCss(d, colors) {
  const dd = cleanDesign(d);
  if (!dd) return "";
  const cc = cleanColors(colors) || {};
  const SITE_BLOCKS = ".sections > .chud-visual-block:not(hr):not(figure):not(p)";
  const SITE_FIRST = ".sections > .chud-visual-block:first-child:not(hr):not(figure):not(p)";
  let css = "/* Sprout: design picked for this site. */\n";

  const pal = palette(dd);
  if (pal) {
    const vars = `--bg:${pal.bg};--surface:${pal.surface};--ink:${pal.ink};--muted:${pal.muted};--line:${pal.line};color-scheme:${inkFor(pal.bg) === "#ffffff" ? "dark" : "light"};`;
    css += `:root{${vars}}\n@media (prefers-color-scheme: dark){:root{${vars}}}\n`;
    css += `body{background:${pal.bg} !important;color:${pal.ink} !important}\n`;
    css += `.blk.st-panel,.card,.ph,.blk.hero:not(.st-accent){background:${pal.surface} !important;border-color:${pal.line} !important}\nhr.blk{background:${pal.line} !important}\n`;
    if (cc.second) {
      const head = readableOn(cc.second, [pal.bg, pal.surface]);
      css += `${HEADINGS}{color:${head}}\n@media (prefers-color-scheme: dark){${HEADINGS}{color:${head}}}\n`;
    }
  }
  const surface = pal ? pal.surface : "rgba(127,127,127,.08)";
  const line = pal ? pal.line : "rgba(127,127,127,.28)";

  if (dd.font) {
    const f = FONTS[dd.font];
    css = fontFaces(f.uses) + "\n" + css;
    css += `:root{--font:${f.body};--serif:${f.head}}\n`;
    css += `body,.btn{font-family:${f.body} !important}\n`;
    css += `h1,h2,h3,.brand,.cards strong{font-family:${f.head} !important;font-weight:${f.weight};${f.extra}}\n`;
    if (dd.font === "bold") css += `h1{text-transform:uppercase;line-height:1.02}\n`;
    if (dd.font === "tech") css += `.eyebrow,.kicker{font-family:ui-monospace, "Cascadia Code", Menlo, Consolas, monospace !important}\n`;
  }
  if (dd.corners) {
    const r = RADIUS[dd.corners];
    css += `:root{--radius:${r.box}}\n`;
    css += `.blk,.card,.ph,figure.blk,.cards a,.chud-visual-panel,figure.chud-visual-block img,.form-card{border-radius:${r.box} !important}\n`;
    css += `.btn,p.chud-visual-block a{border-radius:${r.btn} !important}\n`;
  }
  if (dd.spacing && SPACE[dd.spacing]) {
    const s = SPACE[dd.spacing];
    css += `.page,.sections{gap:${s.gap} !important}\n.blk{padding:${s.pad}}\n.card,.chud-visual-panel{padding:${dd.spacing === "airy" ? "26px" : "14px"} !important}\n`;
    css += `main.shell{padding-top:${s.top} !important}\nbody{line-height:${s.lh}}\n`;
  }
  if (dd.width) {
    const w = WIDTH[dd.width];
    css += `.page,header.site,footer.site,.shell,.look-journal .page{max-width:${w} !important}\n`;
    if (dd.width === "wide" || dd.width === "full") css += `.reading,main.shell > .hero{max-width:900px}\n`;
  }
  if (dd.sections) {
    const panels = `.blk:not(.hero):not(.divider):not(.button):not(figure):not(.st-accent),${SITE_BLOCKS}:not(.chud-visual-accent)`;
    if (dd.sections === "flat") css += `.blk:not(.hero):not(.st-accent):not(figure),.chud-visual-panel{background:transparent !important;border:0 !important;box-shadow:none !important;padding:4px 0 !important}\n`;
    if (dd.sections === "boxed") css += `${panels}{background:${surface} !important;border:1px solid ${line} !important;padding:28px}\n`;
    if (dd.sections === "outlined") css += `${panels},.card{background:transparent !important;border:1px solid ${line} !important;padding:28px}\n`;
    if (dd.sections === "shadow") css += `${panels},.card,.cards a{background:${surface} !important;border:0 !important;box-shadow:0 6px 24px rgba(0,0,0,.10),0 1px 3px rgba(0,0,0,.08) !important;padding:28px}\n`;
  }
  if (dd.hero === "big") css += `.blk.hero h1,.hero h1,${SITE_FIRST} h1{font-size:clamp(44px,8vw,86px) !important;line-height:1.02}\n.blk.hero,.hero{padding-top:56px;padding-bottom:56px}\n`;
  if (dd.hero === "banner") {
    const bg = cc.main || "var(--accent, #2f6f5e)";
    const ink = cc.main ? inkFor(cc.main) : "var(--accent-ink, #ffffff)";
    css += `.blk.hero,.blk.hero:not(.st-accent),${SITE_FIRST},main > .hero{background:${bg} !important;color:${ink} !important;padding:56px 40px !important;border-radius:var(--radius, 18px);border:0 !important;max-width:none !important;width:100% !important;box-sizing:border-box}\n`;
    css += `.blk.hero *,${SITE_FIRST} *,main > .hero *{color:${ink} !important}\n`;
    css += `.blk.hero .btn{background:${ink} !important;color:${bg} !important}\n`;
  }
  if (dd.align === "all") {
    css += `.blk,.blk p,.card,.cards a,.sections > *,.sections p,.sections li,main.shell,header.site{text-align:center}\n.blk ul,.sections ul{list-style-position:inside;padding-left:0}\n.hero{margin-left:auto;margin-right:auto;width:100%;box-sizing:border-box}\n`;
  }
  if (dd.align === "center" || dd.align === "all") {
    css += `.blk.hero,.hero,${SITE_FIRST},.blk.button,p.chud-visual-block{text-align:center}\n.hero{margin-left:auto;margin-right:auto;width:100%;box-sizing:border-box}\n`;
    css += `.blk h2,.sections h2{text-align:center}\n.blk-head{justify-content:center}\n`;
  }
  if (dd.pattern === "retrogrid") {
    // 80s synthwave: a glowing horizon, a faint grid over the whole page and a neon
    // floor grid running away in perspective. CSS only, fixed behind the content.
    const neon = cc.main || "#b04dff";
    const line = `color-mix(in srgb, ${neon} 22%, transparent)`;
    const floor = `color-mix(in srgb, ${neon} 85%, transparent)`;
    const glow = `color-mix(in srgb, ${neon} 45%, transparent)`;
    css += `body{background-image:radial-gradient(ellipse 90% 40% at 50% 100%, ${glow}, transparent 75%),linear-gradient(${line} 1px, transparent 1px),linear-gradient(90deg, ${line} 1px, transparent 1px) !important;background-size:100% 100%,48px 48px,48px 48px !important;background-position:0 0,0 0,0 0 !important;background-attachment:fixed !important}\n`;
    css += `body::before{content:"";position:fixed;left:-60%;right:-60%;bottom:0;height:40vh;z-index:-1;pointer-events:none;background-image:linear-gradient(${floor} 2px, transparent 2px),linear-gradient(90deg, ${floor} 2px, transparent 2px);background-size:80px 80px;transform:perspective(260px) rotateX(62deg);transform-origin:50% 100%;-webkit-mask-image:linear-gradient(to top,#000 50%,transparent);mask-image:linear-gradient(to top,#000 50%,transparent)}\n`;
  } else if (dd.pattern && dd.pattern !== "none" && PATTERNS[dd.pattern]) {
    const [img, size, pos] = PATTERNS[dd.pattern];
    css += `body{background-image:${img} !important;background-size:${size} !important;background-position:${pos} !important;background-attachment:fixed !important}\n`;
  }
  return css;
}

// Faint patterns behind the page, drawn with CSS only, in the text colour.
const PC = "color-mix(in srgb, currentColor 6%, transparent)";
const PATTERNS = {
  dots: [`radial-gradient(circle, ${PC} 1.6px, transparent 2px)`, "22px 22px", "0 0"],
  grid: [`linear-gradient(${PC} 1px, transparent 1px), linear-gradient(90deg, ${PC} 1px, transparent 1px)`, "32px 32px, 32px 32px", "0 0, 0 0"],
  stripes: [`repeating-linear-gradient(45deg, ${PC} 0 2px, transparent 2px 18px)`, "auto", "0 0"],
  checks: [`conic-gradient(${PC} 25%, transparent 0 50%, ${PC} 0 75%, transparent 0)`, "48px 48px", "0 0"],
  pixels: [`conic-gradient(${PC} 25%, transparent 0 50%, ${PC} 0 75%, transparent 0), conic-gradient(${PC} 25%, transparent 0 50%, ${PC} 0 75%, transparent 0)`, "16px 16px, 64px 64px", "0 0, 8px 8px"],
  waves: [`radial-gradient(circle at 50% 100%, transparent 13px, ${PC} 14px, ${PC} 16px, transparent 17px)`, "36px 18px", "0 0"],
  stars: [`radial-gradient(circle, ${PC} 1.2px, transparent 1.8px), radial-gradient(circle, ${PC} 2px, transparent 2.6px)`, "47px 47px, 113px 113px", "0 0, 31px 59px"],
};

// The whole stylesheet Sprout adds after the look: colours, then design.
export function styleCss(colors, design) {
  return colorsCss(colors) + designCss(design, colors);
}

// Query string for a preview stylesheet, and back again.
export function styleQuery(colors, design) {
  const q = new URLSearchParams();
  const cc = cleanColors(colors);
  if (cc?.main) q.set("main", cc.main);
  if (cc?.second) q.set("second", cc.second);
  const dd = cleanDesign(design);
  for (const [k, v] of Object.entries(dd || {})) q.set(k, v);
  return q.toString();
}
export function styleFromQuery(params) {
  const q = Object.fromEntries(params);
  return { colors: cleanColors(q), design: cleanDesign(q), given: [...params.keys()].length > 0 };
}
