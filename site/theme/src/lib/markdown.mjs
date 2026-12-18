// Page text is Markdown. Only plain formatting tags and safe links survive.
import { markdownToHast } from "satteri";
import { toHtml } from "hast-util-to-html";

const allowed = new Set(
  "p h2 h3 h4 a strong em code pre blockquote ul ol li hr br table thead tbody tr th td del".split(" "),
);

function clean(node) {
  if (node.type === "text") return node;
  if (node.type !== "element" && node.type !== "root") return { type: "text", value: "" };
  const children = (node.children || []).map(clean);
  if (node.type === "root") return { type: "root", children };
  // A page title is the only h1, so headings in the text start at h2.
  const tagName = node.tagName === "h1" ? "h2" : node.tagName;
  if (!allowed.has(tagName)) return { type: "root", children };
  const href = node.properties?.href;
  const properties =
    tagName === "a" && typeof href === "string" && /^(https?:\/\/|\/(?!\/)|#|mailto:)/i.test(href) ? { href } : {};
  return { type: "element", tagName, properties, children };
}

export function markdown(text) {
  return toHtml(clean(markdownToHast(text || "", { features: { gfm: true } })));
}
