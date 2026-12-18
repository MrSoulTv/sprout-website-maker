// Makes drawings safe to put in a page. An SVG from an AI (or anyone) is read tag by tag
// and written out again from scratch: only known drawing tags and attributes are kept,
// values are checked, and anything else (scripts, links, events, styles, outside images)
// is dropped. The result can never run code or load anything from elsewhere.
// No imports, so the try-it page can load this in the browser too.

const TAGS = new Set([
  "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "defs", "lineargradient", "radialgradient", "stop", "pattern", "clippath", "mask", "use",
  "text", "tspan", "title", "symbol",
]);
const CASE = { lineargradient: "linearGradient", radialgradient: "radialGradient", clippath: "clipPath" };
const ATTRS = new Set([
  "viewbox", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy",
  "d", "points", "transform", "fill", "fill-opacity", "fill-rule", "clip-rule", "stroke", "stroke-width",
  "stroke-linecap", "stroke-linejoin", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset",
  "stroke-miterlimit", "opacity", "offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform",
  "patternunits", "patterncontentunits", "patterntransform", "spreadmethod", "id", "clip-path", "mask", "href",
  "xlink:href", "font-size", "font-weight", "font-family", "text-anchor", "dominant-baseline", "letter-spacing",
  "shape-rendering", "preserveaspectratio", "vector-effect", "paint-order", "xmlns", "xmlns:xlink",
]);
const KEEP_CASE = {
  viewbox: "viewBox", gradientunits: "gradientUnits", gradienttransform: "gradientTransform",
  patternunits: "patternUnits", patterncontentunits: "patternContentUnits", patterntransform: "patternTransform",
  spreadmethod: "spreadMethod", preserveaspectratio: "preserveAspectRatio",
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const unesc = (s) => String(s).replace(/&(amp|lt|gt|quot|#39|apos);/g, (m, k) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" })[k]);

function okValue(name, v, ids) {
  if (v.length > 6000) return null;
  if (name === "xmlns") return "http://www.w3.org/2000/svg";
  if (name === "xmlns:xlink") return "http://www.w3.org/1999/xlink";
  if (name === "href" || name === "xlink:href") {
    const m = v.match(/^#([A-Za-z][\w-]{0,40})$/);
    return m && ids ? `#${ids(m[1])}` : null;
  }
  if (name === "id") return /^[A-Za-z][\w-]{0,40}$/.test(v) && ids ? ids(v) : null;
  if (name === "font-family") return /^[\w\s,'"-]{1,80}$/.test(v) ? v.replace(/["]/g, "'") : null;
  // url(...) only to a drawing's own gradient/pattern/clip (#id).
  if (/url\s*\(/i.test(v)) {
    const m = v.match(/^url\(\s*#([A-Za-z][\w-]{0,40})\s*\)$/);
    return m && ids ? `url(#${ids(m[1])})` : null;
  }
  if (/[<>`\\]|javascript|expression|@import/i.test(v)) return null;
  if (!/^[#\w\s.,%()+\-:;/]*$/.test(v)) return null;
  return v;
}

// Returns a clean <svg>…</svg> string, or "" if nothing usable was left.
// prefix keeps ids from clashing when several drawings share a page.
export function cleanSvg(input, { prefix = "a", maxLength = 20000 } = {}) {
  const all = String(input || "").slice(0, 60000);
  const start = all.search(/<svg[\s>]/i);
  if (start < 0) return "";
  const src = all.slice(start);
  const idMap = (raw) => `${prefix}-${raw}`.slice(0, 60);
  const out = [];
  const stack = [];
  let skipDepth = 0; // inside a dropped tag: drop all it holds
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!?[^>]*>|[^<]+/g;
  let m;
  let seenSvg = false;
  while ((m = re.exec(src))) {
    const tok = m[0];
    if (tok.startsWith("<!--") || tok.startsWith("<![CDATA[") || tok.startsWith("<!") || tok.startsWith("<?")) continue;
    if (tok[0] !== "<") {
      // Text is only kept inside <text>, <tspan> and <title>, escaped.
      const top = stack[stack.length - 1];
      if (!skipDepth && (top === "text" || top === "tspan" || top === "title")) out.push(esc(unesc(tok)).slice(0, 400));
      continue;
    }
    const close = tok.match(/^<\/\s*([A-Za-z][\w:-]*)\s*>$/);
    if (close) {
      const name = close[1].toLowerCase();
      if (skipDepth) {
        if (stack[stack.length - 1] === "#skip:" + name) {
          stack.pop();
          skipDepth--;
        }
        continue;
      }
      // Close only what is open, in order.
      const i = stack.lastIndexOf(name);
      if (i < 0) continue;
      while (stack.length > i) {
        const t = stack.pop();
        out.push(`</${CASE[t] || t}>`);
      }
      if (!stack.length) break;
      continue;
    }
    const open = tok.match(/^<\s*([A-Za-z][\w:-]*)([\s\S]*?)(\/?)\s*>$/);
    if (!open) continue;
    const name = open[1].toLowerCase();
    const selfClose = open[3] === "/";
    if (skipDepth || !TAGS.has(name) || (!seenSvg && name !== "svg")) {
      if (!selfClose) {
        skipDepth++;
        stack.push("#skip:" + name);
      }
      continue;
    }
    if (name === "svg") seenSvg = true;
    const attrs = [];
    const are = /([A-Za-z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
    let a;
    const seen = new Set();
    while ((a = are.exec(open[2]))) {
      const an = a[1].toLowerCase();
      if (!ATTRS.has(an) || seen.has(an)) continue;
      seen.add(an);
      const v = okValue(an, unesc(a[3] ?? a[4] ?? "").trim(), idMap);
      if (v == null) continue;
      attrs.push(`${KEEP_CASE[an] || an}="${esc(v)}"`);
    }
    if (name === "svg" && !seen.has("xmlns")) attrs.unshift('xmlns="http://www.w3.org/2000/svg"');
    if (name === "use" && !attrs.some((x) => /^(xlink:)?href=/.test(x))) continue;
    out.push(`<${CASE[name] || name}${attrs.length ? " " + attrs.join(" ") : ""}${selfClose ? "/>" : ">"}`);
    if (!selfClose) stack.push(name);
    if (out.join("").length > maxLength) return "";
  }
  if (!seenSvg) return "";
  while (stack.length) {
    const t = stack.pop();
    if (!t.startsWith("#skip:")) out.push(`</${CASE[t] || t}>`);
  }
  const svg = out.join("");
  return svg.length <= maxLength && /<(path|rect|circle|ellipse|line|polyline|polygon|use|text)\b/.test(svg) ? svg : "";
}

// Pixel art from rows of letters and a palette, as crisp squares.
// rows: ["..aa..", ".abba."], palette: { a: "#ff0000", b: "#00ff00" } ("." is empty).
export function pixelsToSvg(rows, palette) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 48) return "";
  const lines = rows.slice(0, 48).map((r) => String(r || "").slice(0, 48));
  const w = Math.max(...lines.map((r) => r.length));
  if (!w) return "";
  const pal = {};
  for (const [k, v] of Object.entries(palette || {})) {
    if (/^[A-Za-z0-9]$/.test(k) && (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v) || v === "currentColor")) pal[k] = v;
  }
  const byColour = {};
  lines.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const k = row[x];
      if (!pal[k]) {
        x++;
        continue;
      }
      let run = 1;
      while (row[x + run] === k) run++;
      (byColour[pal[k]] ||= []).push(`M${x} ${y}h${run}v1h-${run}z`);
      x += run;
    }
  });
  const paths = Object.entries(byColour).map(([c, d]) => `<path fill="${c}" d="${d.join("")}"/>`);
  if (!paths.length) return "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${lines.length}" shape-rendering="crispEdges">${paths.join("")}</svg>`;
}
