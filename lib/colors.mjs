// Site colours. Two optional colours the owner picks (or accepts from an AI's
// suggestion): "main" for buttons, links and highlights, "second" for headings.
// The same stylesheet is used for previews and for the real site.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.

export const hex = (v) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : "");

// Keeps only real #rrggbb colours. Returns null when there are none.
export function cleanColors(c) {
  if (!c || typeof c !== "object") return null;
  const main = hex(c.main);
  const second = hex(c.second);
  return main || second ? { ...(main ? { main } : {}), ...(second ? { second } : {}) } : null;
}

function lum(color) {
  const n = parseInt(color.slice(1), 16);
  const lin = (x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

// Black or white text, whichever reads better on the colour.
export function inkFor(color) {
  return lum(color) > 0.36 ? "#111111" : "#ffffff";
}

// How well two colours read against each other (1 to 21).
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function blend(a, b, amount) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - amount) + ((pb >> s) & 255) * amount);
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("");
}

// The owner's colour, darkened (or lightened) just enough to read on every
// background given. A colour that already reads well comes back unchanged.
export function readableOn(color, backgrounds, min = 4) {
  const bgs = [].concat(backgrounds);
  const ok = (c) => bgs.every((bg) => contrast(c, bg) >= min);
  if (ok(color)) return color;
  const to = lum(bgs[0]) > 0.4 ? "#000000" : "#ffffff";
  for (let i = 1; i <= 20; i++) {
    const c = blend(color, to, i * 0.05);
    if (ok(c)) return c;
  }
  return to;
}

// Worst cases among the looks: the darkest light page and the lightest dark card.
export const LIGHT_BGS = ["#f2efe9", "#ffffff"];
export const DARK_BGS = ["#0e1013", "#1d1d1b"];
const ALL_LOOKS = ".look-plain,.look-clean-light,.look-journal,.look-tiles,.look-poster,.look-dark-bento,.shell";
export const HEADINGS = `:is(${ALL_LOOKS}) :is(h2,h3)`;

export function colorsCss(c) {
  const cc = cleanColors(c);
  if (!cc) return "/* Sprout: this site uses its look's own colours. */\n";
  let css = "/* Sprout: colours picked by the site's owner. */\n";
  if (cc.main) {
    const ink = inkFor(cc.main);
    const vars = `--accent:${cc.main};--accent-ink:${ink};`;
    css += `:root{${vars}}\n@media (prefers-color-scheme: dark){:root{${vars}}}\n`;
    css += `.btn,.blk.st-accent{background:${cc.main} !important;color:${ink} !important}\n`;
    css += `.eyebrow{color:${cc.main} !important}\n`;
  }
  if (cc.second) {
    // Headings use the second colour, but never so pale (or so dark) that they
    // vanish into the page: a light pick is darkened on light pages, and the
    // other way round on dark ones.
    const onLight = readableOn(cc.second, LIGHT_BGS), onDark = readableOn(cc.second, DARK_BGS);
    css += `h2,h3{color:${onLight}}\n`;
    css += `.look-dark-bento :is(h2,h3){color:${onDark}}\n`;
    css += `@media (prefers-color-scheme: dark){:is(.look-plain,.shell) :is(h2,h3){color:${onDark}}}\n`;
    css += `.blk.hero{border-left:4px solid ${cc.second}}\n`;
  }
  return css;
}
