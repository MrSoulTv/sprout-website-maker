// Builds Sprout's skill pack from its sources, so every AI gets the same
// persona, page format and tool list:
//   skills/persona.md + skills/src/planning.md + lib/mcp.mjs + lib/blocks.mjs
//   -> skills/sprout/SKILL.md      (a Claude skill)
//   -> skills/prompts/chatgpt.txt  (ChatGPT custom instructions or a GPT)
//   -> skills/prompts/local-model.txt (a system prompt for a model on your own computer)
//   -> docs/mcp-tools.md           (the private AI link's tool reference)
// Run: node tools/make-skill-pack.mjs        (writes the files)
//      node tools/make-skill-pack.mjs --check (fails if they're out of date)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { TOOLS } from "../lib/mcp.mjs";
import { FORMAT_GUIDE, limitsText } from "../lib/blocks.mjs";
import { PERSONA, DESIGN_RULES } from "../lib/persona.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const planning = read("skills/src/planning.md").trim();
const design = read("skills/src/design.md").trim();
const format = FORMAT_GUIDE.replace(/^Reply with ONE JSON object and nothing else:\n/, "").trim();
const licence = "Part of Sprout by ChudFungus. Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.";

function argsOf(t) {
  const props = t.inputSchema?.properties || {};
  const req = new Set(t.inputSchema?.required || []);
  const names = Object.keys(props);
  if (!names.length) return "none";
  return names.map((n) => `${n}${req.has(n) ? "" : " (optional)"}`).join(", ");
}

const toolLines = TOOLS.map((t) => `- ${t.name}: ${t.description} Takes: ${argsOf(t)}.`).join("\n");

const skill = `---
name: sprout
description: Plan and build pages for a website made with Sprout by ChudFungus, using Sprout's tools (get_site, get_page_format, list_pages, get_page, save_draft, undo_draft). Use when the owner asks to plan a site, make or change a page, or when Sprout's tools are connected.
---

${PERSONA}

${planning}

${design}

## Sprout's tools

These come from the owner's private AI link (an MCP connector).

${toolLines}

## The page format

${format}

${limitsText()}

${licence}
`;

const chatgpt = `${PERSONA}

${planning.replace(/```json[\s\S]*?```/, "(See the page format below for how a page is written.)")}

${design}

Sprout's tools, when the owner has added Sprout's private AI link as a connector:
${toolLines}

If Sprout's tools aren't connected, don't pretend to save anything. Help the owner plan, and tell them they can connect Sprout's private AI link, or type their request into the prompt box in Sprout.

The page format:
${format}

${licence}
`;

const localModel = `${PERSONA}

Steps: call get_site, then get_page_format, then list_pages. To change a page, call get_page first. Save with save_draft (whole page). Then tell the owner in one or two sentences what you saved and what they need to fill in. If they don't like it, call undo_draft.

Tools:
${toolLines}

Design rules:
${DESIGN_RULES}

Page format:
${format}

${licence}
`;

const ref = `# Sprout's AI tools

Sprout by ChudFungus gives each site a private AI link: an MCP server at \`/mcp/<secret>\` on Sprout's getting-started page (turn it on under "Your private AI link" on step 4). Any AI app that takes an MCP connector can use it. The link only makes drafts: there is no publish tool and no delete tool, and the owner can turn the link off or make a new one at any time.

This page is made from the tools' own definitions by \`node tools/make-skill-pack.mjs\`, so it always matches the code.

## Tools

${TOOLS.map((t) => {
  const props = t.inputSchema?.properties || {};
  const rows = Object.entries(props).map(([n, s]) => `| ${n} | ${(t.inputSchema.required || []).includes(n) ? "yes" : "no"} | ${s.type || ""} | ${(s.description || "").replace(/\|/g, "/")} |`);
  return `### ${t.name}

${t.description}

${t.annotations?.readOnlyHint ? "Reads only." : "Saves a draft; never publishes."}

${rows.length ? `| Input | Needed | Type | What it is |\n|---|---|---|---|\n${rows.join("\n")}` : "No inputs."}`;
}).join("\n\n")}

## The page format

${format}

## Trying it by hand

\`\`\`sh
LINK=http://127.0.0.1:18360/mcp/<secret>
curl -s $LINK -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
curl -s $LINK -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_site","arguments":{}}}'
\`\`\`

${licence}
`;

const outputs = {
  "skills/sprout/SKILL.md": skill,
  "skills/prompts/chatgpt.txt": chatgpt,
  "skills/prompts/local-model.txt": localModel,
  "docs/mcp-tools.md": ref,
};

const check = process.argv.includes("--check");
let stale = 0;
for (const [p, text] of Object.entries(outputs)) {
  const url = new URL(p, root);
  if (check) {
    let now = "";
    try { now = readFileSync(url, "utf8"); } catch {}
    if (now !== text) { console.log("Out of date:", p); stale++; }
  } else {
    mkdirSync(dirname(url.pathname), { recursive: true });
    writeFileSync(url, text);
    console.log("Wrote", p, `(${text.length} characters)`);
  }
}
if (check && stale) { console.log("Run: node tools/make-skill-pack.mjs"); process.exit(1); }
if (check) console.log("Skill pack is up to date.");
