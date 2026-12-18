// What goes in a problem report: Sprout's version, this computer's basics, which
// kinds of AI are connected, and the last few errors. Never keys, sign-ins,
// prompts, page words or the names people gave things. The owner sees all of it
// on the Report a problem page before anything leaves this computer, and it only
// leaves if they copy it or open the issue page themselves.
import os from "node:os";
import { readFileSync } from "node:fs";

const MAX = 30;
const recent = [];

// Anything that looks like a key, token or address with a secret gets blanked.
export function scrub(text) {
  return String(text ?? "")
    .replace(/\b(sk|pk|rk|gsk|xai|hf|csk|nvapi)[-_][A-Za-z0-9_-]{8,}/g, "[key removed]")
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [removed]")
    .replace(/\b[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\b/g, "[token removed]")
    .replace(/\/mcp\/[A-Za-z0-9_-]{8,}/g, "/mcp/[secret removed]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email removed]")
    .replace(/\b(api[_-]?key|token|password|secret)=([^&\s"]+)/gi, "$1=[removed]")
    .slice(0, 400);
}

export function recordError({ where = "", status = 0, message = "" }) {
  recent.push({ at: new Date().toISOString(), where: scrub(where).slice(0, 80), status, message: scrub(message) });
  while (recent.length > MAX) recent.shift();
}

export const recentErrors = () => recent.slice();

let version = "";
export function sproutVersion(root) {
  if (!version) {
    try {
      version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version || "unknown";
    } catch {
      version = "unknown";
    }
  }
  return version;
}

// items: the connections list (no secrets in it), kinds: KINDS.
export function diagnostics({ items = [], kinds = {}, pages = 0, site = null }) {
  return {
    sprout: sproutVersion(),
    node: process.version,
    system: `${os.platform()} ${os.release()} (${os.arch()})`,
    upMinutes: Math.round(process.uptime() / 60),
    pages,
    fullSite: site ? { docker: Boolean(site.docker), missingParts: (site.missing || []).length } : null,
    ais: items.map((i) => ({
      kind: i.kind,
      tested: Boolean(kinds[i.kind]?.tested),
      model: scrub(i.model || "").slice(0, 80),
      ...(i.kind === "chatgpt" ? { signedIn: Boolean(i.signedIn) } : {}),
    })),
    recentErrors: recentErrors(),
  };
}
