// Sign-in check for the AI link when it's reached through Cloudflare Access.
// Cloudflare Access signs everyone in (the owner's emailed code, or Claude/ChatGPT through
// Access's own OAuth) and passes a signed token in the Cf-Access-Jwt-Assertion header.
// Sprout checks that token itself, so the link can't be used by skipping Access.
// Turned on by two settings in Sprout's environment:
//   SPROUT_ACCESS_TEAM  the Zero Trust team name (the part before .cloudflareaccess.com)
//   SPROUT_ACCESS_AUD   the Access application's audience (AUD) tag
import { createPublicKey, createVerify } from "node:crypto";

let cache = { team: "", at: 0, keys: [] };

export function accessConfig(env = process.env) {
  const team = String(env.SPROUT_ACCESS_TEAM || "").trim().toLowerCase();
  const aud = String(env.SPROUT_ACCESS_AUD || "").trim();
  if (!team || !aud) return null;
  if (!/^[a-z0-9-]{1,63}$/.test(team)) throw new Error("SPROUT_ACCESS_TEAM should be just the team name, like chudfungus.");
  return { team, aud, issuer: `https://${team}.cloudflareaccess.com` };
}

async function keys(cfg, fresh = false) {
  if (!fresh && cache.team === cfg.team && Date.now() - cache.at < 3600_000 && cache.keys.length) return cache.keys;
  const res = await fetch(`${cfg.issuer}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Couldn't read Cloudflare Access keys (${res.status}).`);
  const body = await res.json();
  cache = { team: cfg.team, at: Date.now(), keys: Array.isArray(body.keys) ? body.keys : [] };
  return cache.keys;
}

const part = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

// Returns { ok: true, email } or { ok: false, why }.
export async function checkAccess(req, cfg, { now = Date.now() / 1000, getKeys = keys } = {}) {
  const token = req.headers["cf-access-jwt-assertion"];
  if (typeof token !== "string" || !token) return { ok: false, why: "no Access token" };
  const bits = token.split(".");
  if (bits.length !== 3) return { ok: false, why: "malformed token" };
  let head, body;
  try {
    head = part(bits[0]);
    body = part(bits[1]);
  } catch {
    return { ok: false, why: "malformed token" };
  }
  if (head.alg !== "RS256" || !head.kid) return { ok: false, why: "unexpected token type" };
  if (body.iss !== cfg.issuer) return { ok: false, why: "token from another team" };
  const auds = Array.isArray(body.aud) ? body.aud : [body.aud];
  if (!auds.includes(cfg.aud)) return { ok: false, why: "token for another application" };
  if (typeof body.exp !== "number" || body.exp < now - 30) return { ok: false, why: "token expired" };
  if (typeof body.nbf === "number" && body.nbf > now + 30) return { ok: false, why: "token not valid yet" };
  let list = await getKeys(cfg);
  let jwk = list.find((k) => k.kid === head.kid);
  if (!jwk) {
    list = await getKeys(cfg, true);
    jwk = list.find((k) => k.kid === head.kid);
  }
  if (!jwk) return { ok: false, why: "unknown signing key" };
  const good = createVerify("RSA-SHA256")
    .update(`${bits[0]}.${bits[1]}`)
    .verify(createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(bits[2], "base64url"));
  if (!good) return { ok: false, why: "bad signature" };
  return { ok: true, email: typeof body.email === "string" ? body.email : "" };
}

// A request came through Cloudflare (a tunnel or the proxy) rather than straight from the home network.
export function viaCloudflare(req) {
  return Boolean(req.headers["cf-ray"] || req.headers["cf-connecting-ip"] || req.headers["cf-access-jwt-assertion"]);
}
