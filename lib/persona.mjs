// Sprout's helper persona: written once in skills/persona.md and used by the
// prompt box, the private AI link and the skill pack.
import { readFileSync } from "node:fs";

const raw = readFileSync(new URL("../skills/persona.md", import.meta.url), "utf8");

// The persona without its heading, ready to put in front of an AI's instructions.
export const PERSONA = raw.replace(/^# .*\n+/, "").trim();

// Sprout's design rules: written once in skills/src/design.md and given to every AI
// that builds pages (the built-in AI, whichever service it is, the private AI link and the skill pack).
const design = readFileSync(new URL("../skills/src/design.md", import.meta.url), "utf8");
export const DESIGN_RULES = design.replace(/^## .*\n+(These rules are part of Sprout\..*\n+)?/, "").trim();

// The short version, for AIs that only take short instructions.
const designShort = readFileSync(new URL("../skills/src/design-short.md", import.meta.url), "utf8");
export const DESIGN_SHORT = designShort.replace(/^## .*\n+(Sprout gives this short version.*\n+)?/, "").trim();
