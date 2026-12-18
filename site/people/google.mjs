// Sprout people service: "Sign in with Google" (OpenID Connect, code flow
// with PKCE). The site owner makes their own Google client and pastes its ID
// and secret in Manage → Settings; nothing here is registered for them.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import { createHash, createPublicKey, verify } from "node:crypto";
import { token } from "./auth.mjs";

const DISCOVERY = process.env.GOOGLE_DISCOVERY || "https://accounts.google.com/.well-known/openid-configuration";
const ISSUERS = (process.env.GOOGLE_ISSUERS || "https://accounts.google.com,accounts.google.com").split(",");

let disco = null, discoAt = 0, jwks = null, jwksAt = 0;
async function discovery() {
  if (disco && Date.now() - discoAt < 3600e3) return disco;
  const r = await fetch(DISCOVERY, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("Couldn't reach Google. Try again in a minute.");
  disco = await r.json();
  discoAt = Date.now();
  return disco;
}
async function keys(force) {
  if (jwks && !force && Date.now() - jwksAt < 3600e3) return jwks;
  const d = await discovery();
  const r = await fetch(d.jwks_uri, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("Couldn't check Google's answer. Try again in a minute.");
  jwks = (await r.json()).keys || [];
  jwksAt = Date.now();
  return jwks;
}

const b64json = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

async function checkIdToken(idToken, { clientId, nonce }) {
  const [h, p, s] = String(idToken || "").split(".");
  if (!h || !p || !s) throw new Error("Google's answer wasn't complete.");
  const header = b64json(h), claims = b64json(p);
  if (header.alg !== "RS256") throw new Error("Google's answer used an unexpected signature.");
  let jwk = (await keys()).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await keys(true)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("Couldn't check Google's answer.");
  const ok = verify("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(s, "base64url"));
  if (!ok) throw new Error("Google's answer didn't check out.");
  const now = Math.floor(Date.now() / 1000);
  if (!ISSUERS.includes(claims.iss)) throw new Error("That answer didn't come from Google.");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) throw new Error("That answer was for another site.");
  if (!(claims.exp > now - 60)) throw new Error("Google's answer had expired. Try again.");
  if (claims.nonce !== nonce) throw new Error("That sign-in didn't match. Try again.");
  if (!claims.sub || !claims.email) throw new Error("Google didn't share an email address.");
  if (claims.email_verified !== true && claims.email_verified !== "true") throw new Error("Your Google email address isn't verified yet.");
  return { sub: String(claims.sub), email: String(claims.email).toLowerCase(), name: String(claims.name || claims.given_name || "").slice(0, 60) };
}

export function makeGoogle() {
  const pending = new Map(); // state -> {verifier, nonce, link, at}
  setInterval(() => {
    for (const [k, v] of pending) if (Date.now() - v.at > 600e3) pending.delete(k);
  }, 60e3).unref();

  return {
    async start({ clientId, redirect, link }) {
      const d = await discovery();
      const state = token(24), nonce = token(24), verifier = token(48);
      pending.set(state, { verifier, nonce, link: link || null, at: Date.now() });
      const u = new URL(d.authorization_endpoint);
      u.search = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirect,
        scope: "openid email profile",
        state,
        nonce,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        prompt: "select_account",
      }).toString();
      return { url: u.toString(), state };
    },
    async finish({ clientId, secret, redirect, query, cookieState }) {
      const state = String(query.state || "");
      const p = pending.get(state);
      pending.delete(state);
      if (query.error) throw new Error(query.error === "access_denied" ? "You cancelled the Google sign-in." : "Google didn't sign you in. Try again.");
      if (!p || !cookieState || cookieState !== state) throw new Error("That sign-in had expired or came from another tab. Try again.");
      const d = await discovery();
      const r = await fetch(d.token_endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: String(query.code || ""),
          redirect_uri: redirect,
          client_id: clientId,
          client_secret: secret,
          code_verifier: p.verifier,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.id_token) throw new Error("Google didn't finish the sign-in. Check the client ID and secret in Manage → Settings.");
      return { ...(await checkIdToken(j.id_token, { clientId, nonce: p.nonce })), link: p.link };
    },
  };
}
