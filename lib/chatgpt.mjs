// "Continue with ChatGPT": the owner's own ChatGPT plan, through OpenAI's
// Sign in with ChatGPT flow for open-source, locally hosted tools.
//   - Sprout registers itself under its own name (no borrowed client IDs, no device codes).
//   - Tokens are sealed in this site's data folder on the owner's own machine.
//   - Only the owner's own actions use the plan. Visitors never can, and nothing runs in the background.
// Steps follow developers.openai.com/siwc (registration, token exchange, refresh, inference).
import { createHash, randomBytes, createPublicKey, verify as verifySig } from "node:crypto";
import http from "node:http";

const AUTH = (process.env.SPROUT_OPENAI_AUTH || "https://auth.openai.com").replace(/\/+$/, "");
const API = (process.env.SPROUT_OPENAI_API || "https://api.openai.com/v1").replace(/\/+$/, "");
const PORT = Number(process.env.SPROUT_SIWC_PORT || 18455);
const REDIRECT = `http://127.0.0.1:${PORT}/auth/callback`;
const RESOURCE = "https://api.openai.com/v1";
const SCOPE = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const PLAN_SCOPE = "chatgpt.tokens.use.direct";
export const MANAGE_USAGE = "https://chatgpt.com/#settings";

const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const fromB64url = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

// OpenAI wants the host ID as a URI. A bare UUID becomes "urn:uuid:<uuid>" (its listed alternative format).
const hostUri = (id) => (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id)) ? `urn:uuid:${String(id).toLowerCase()}` : String(id));

class PlanError extends Error {
  constructor(message, extra = {}) {
    super(message);
    Object.assign(this, extra);
  }
}

async function form(url, fields) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(fields).toString(),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await r.text();
  let j = {};
  try {
    j = JSON.parse(text);
  } catch {}
  return { status: r.status, ok: r.ok, j };
}

let discovery = null;
async function discover() {
  if (discovery && discovery.at > Date.now() - 3600_000) return discovery.doc;
  const r = await fetch(`${AUTH}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new PlanError("Couldn't reach ChatGPT's sign-in service just now. Try again in a minute.");
  const doc = await r.json();
  discovery = { at: Date.now(), doc };
  return doc;
}

// Checks the ID token's signature and claims before anything is saved.
async function checkIdToken(idToken, clientId, nonce) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) throw new PlanError("ChatGPT's sign-in answer was incomplete. Try again.");
  const header = JSON.parse(fromB64url(parts[0]).toString("utf8"));
  const claims = JSON.parse(fromB64url(parts[1]).toString("utf8"));
  const doc = await discover();
  const jwks = await (await fetch(doc.jwks_uri, { signal: AbortSignal.timeout(15_000) })).json();
  const keys = jwks.keys || [];
  const jwk = keys.find((k) => k.kid === header.kid) || (keys.length === 1 && !header.kid ? keys[0] : null);
  if (!jwk) throw new PlanError("Couldn't check ChatGPT's sign-in answer (unknown key).");
  const key = createPublicKey({ key: jwk, format: "jwk" });
  const data = Buffer.from(`${parts[0]}.${parts[1]}`);
  const sig = fromB64url(parts[2]);
  const algs = { RS256: ["RSA-SHA256", {}], ES256: ["SHA256", { dsaEncoding: "ieee-p1363" }], PS256: ["RSA-SHA256", { padding: 6, saltLength: 32 }] };
  const a = algs[header.alg];
  if (!a) throw new PlanError("ChatGPT's sign-in answer used an unexpected signature type.");
  const ok = verifySig(a[0], data, { key, ...a[1] }, sig);
  if (!ok) throw new PlanError("ChatGPT's sign-in answer didn't pass its signature check, so it wasn't saved.");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (doc.issuer && claims.iss !== doc.issuer) throw new PlanError("ChatGPT's sign-in answer came from an unexpected issuer, so it wasn't saved.");
  if (!aud.includes(clientId)) throw new PlanError("ChatGPT's sign-in answer was for a different app, so it wasn't saved.");
  if (!claims.exp || claims.exp * 1000 < Date.now() - 60_000) throw new PlanError("ChatGPT's sign-in answer had expired. Try again.");
  if (nonce && claims.nonce !== nonce) throw new PlanError("ChatGPT's sign-in answer didn't match this sign-in. Try again.");
  return claims;
}

export function makeChatGPT(connections) {
  const pending = new Map(); // state -> { connId, verifier, nonce, clientId, at }
  const refreshing = new Map(); // connId -> Promise
  let listener = null;

  function clearOld() {
    for (const [s, p] of pending) if (p.at < Date.now() - 15 * 60_000) pending.delete(s);
    if (!pending.size && listener) {
      listener.close();
      listener = null;
    }
  }

  // If the owner's browser is on this same computer, the sign-in comes straight back here.
  // Otherwise they paste the address their browser ends on.
  function listen() {
    if (listener) return;
    listener = http.createServer(async (req, res) => {
      const url = new URL(req.url, REDIRECT);
      if (url.pathname !== "/auth/callback") return res.writeHead(404).end();
      let msg;
      try {
        await finish(url.href);
        msg = "Signed in. You can close this tab and go back to Sprout.";
      } catch (e) {
        msg = e.message;
      }
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      res.end(msg);
    });
    listener.on("error", () => (listener = null));
    listener.listen(PORT, "127.0.0.1");
  }

  async function start(connId) {
    const conn = await connections.get(connId);
    if (!conn || conn.kind !== "chatgpt") throw new PlanError("That isn't a ChatGPT connection.");
    clearOld();
    const s = conn.secrets || {};
    const verifier = b64url(randomBytes(48));
    const state = b64url(randomBytes(24));
    const nonce = b64url(randomBytes(24));
    const clientId = s.client_id || "dynamic_agent_client";
    const q = {
      client_id: clientId,
      ext_agent_host_id: hostUri(s.ext_agent_host_id || (await connections.hostId())),
      response_type: "code",
      redirect_uri: REDIRECT,
      scope: SCOPE,
      resource: RESOURCE,
      state,
      nonce,
      code_challenge_method: "S256",
      code_challenge: b64url(createHash("sha256").update(verifier).digest()),
    };
    if (clientId === "dynamic_agent_client") q.agent_name_hint = "Sprout";
    if (s.id_token) q.id_token_hint = s.id_token;
    if (s.email) q.login_hint = s.email;
    pending.set(state, { connId, verifier, nonce, clientId, hostId: q.ext_agent_host_id, at: Date.now() });
    listen();
    return { url: `${AUTH}/api/accounts/authorize?${new URLSearchParams(q).toString()}`, redirect: REDIRECT };
  }

  // Takes the address the browser ended on (http://127.0.0.1:.../auth/callback?code=...).
  async function finish(address) {
    let url;
    try {
      url = new URL(String(address || "").trim());
    } catch {
      throw new PlanError("Paste the whole address from your browser's address bar, starting with http://127.0.0.1");
    }
    if (url.origin !== new URL(REDIRECT).origin || url.pathname !== "/auth/callback")
      throw new PlanError("That isn't the address ChatGPT sends you back to. It starts with " + REDIRECT);
    const state = url.searchParams.get("state");
    const p = state && pending.get(state);
    if (!p) throw new PlanError("That sign-in is out of date. Press Continue with ChatGPT again.");
    pending.delete(state);
    clearOld();
    if (url.searchParams.get("error")) throw new PlanError("You chose not to sign in, so nothing was saved.");
    const code = url.searchParams.get("code");
    if (!code) throw new PlanError("The address had no sign-in code in it. Try again.");
    const returned = url.searchParams.get("client_id");
    let clientId = p.clientId;
    if (p.clientId === "dynamic_agent_client") {
      if (!returned || returned === "dynamic_agent_client") throw new PlanError("ChatGPT didn't finish registering Sprout. Try again.");
      clientId = returned;
    } else if (returned && returned !== p.clientId) {
      throw new PlanError("ChatGPT answered for a different registration, so nothing was saved. Sign out of this connection and try again.");
    }
    const t = await form(`${AUTH}/api/accounts/oauth/token`, {
      grant_type: "authorization_code",
      client_id: clientId,
      code,
      code_verifier: p.verifier,
      redirect_uri: REDIRECT,
      resource: RESOURCE,
    });
    if (!t.ok) throw new PlanError(t.j?.error === "invalid_grant" ? "That sign-in code was already used or expired. Press Continue with ChatGPT again." : "ChatGPT's sign-in service said no just now. Try again.");
    const claims = await checkIdToken(t.j.id_token, clientId, p.nonce);
    const scopes = String(t.j.scope || "").split(/\s+/).filter(Boolean);
    if (!scopes.includes(PLAN_SCOPE)) throw new PlanError("You signed in, but ChatGPT didn't allow plan use for Sprout. Check that your plan includes this.");
    const now = Date.now();
    await connections.setSecrets(p.connId, {
      client_id: clientId,
      ext_agent_host_id: p.hostId,
      issuer: claims.iss,
      subject: claims.sub,
      email: claims.email || "",
      id_token: t.j.id_token,
      access_token: t.j.access_token,
      refresh_token: t.j.refresh_token,
      token_type: t.j.token_type || "Bearer",
      expires_at: now + (Number(t.j.expires_in) || 3600) * 1000,
      earliest_refresh_at: t.j.earliest_refresh_at ? Number(t.j.earliest_refresh_at) * 1000 : 0,
      scopes,
      saved_at: new Date(now).toISOString(),
    });
    // Pick a model right away so the prompt box works without a trip to Connections.
    const model = await defaultModel(p.connId).catch(() => "");
    return { email: claims.email || "", model };
  }

  // The first model ChatGPT lists for this account (its own order), saved if none is chosen yet.
  async function defaultModel(connId) {
    const conn = await connections.get(connId);
    if (conn?.model) return conn.model;
    const list = await models(connId);
    if (!list.length) return "";
    await connections.update(connId, { model: list[0].id });
    return list[0].id;
  }

  // A current access token, refreshed when needed. Refreshes for one connection run one at a time.
  async function accessToken(connId, force = false) {
    const conn = await connections.get(connId);
    const s = conn?.secrets || {};
    if (!s.refresh_token) throw new PlanError("Sign in with ChatGPT first (Connections).");
    const fresh = s.expires_at - 120_000 > Date.now();
    const tooEarly = s.earliest_refresh_at && Date.now() < s.earliest_refresh_at && s.expires_at > Date.now();
    if ((fresh && !force) || tooEarly) return s.access_token;
    if (!refreshing.has(connId)) {
      refreshing.set(
        connId,
        (async () => {
          const t = await form(`${AUTH}/api/accounts/oauth/token`, {
            grant_type: "refresh_token",
            client_id: s.client_id,
            refresh_token: s.refresh_token,
            resource: RESOURCE,
          });
          if (!t.ok) {
            if (t.j?.error === "invalid_grant") {
              // Keep the registration so the next sign-in reuses it; drop the dead tokens.
              await connections.setSecrets(connId, { client_id: s.client_id, ext_agent_host_id: s.ext_agent_host_id, email: s.email });
              throw new PlanError("Your ChatGPT sign-in has ended. Press Continue with ChatGPT to sign in again.");
            }
            throw new PlanError("Couldn't renew the ChatGPT sign-in just now. Try again in a minute.");
          }
          const now = Date.now();
          const next = {
            ...s,
            access_token: t.j.access_token,
            refresh_token: t.j.refresh_token || s.refresh_token,
            expires_at: now + (Number(t.j.expires_in) || 3600) * 1000,
            earliest_refresh_at: t.j.earliest_refresh_at ? Number(t.j.earliest_refresh_at) * 1000 : 0,
            scopes: t.j.scope ? String(t.j.scope).split(/\s+/).filter(Boolean) : s.scopes,
            saved_at: new Date(now).toISOString(),
          };
          await connections.setSecrets(connId, next);
          return next.access_token;
        })().finally(() => refreshing.delete(connId)),
      );
    }
    return refreshing.get(connId);
  }

  async function models(connId) {
    const token = await accessToken(connId);
    const r = await fetch(`${API}/models`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new PlanError("Couldn't load the models your ChatGPT plan offers just now.");
    const j = await r.json();
    const list = Array.isArray(j.models) ? j.models.filter((m) => m.visibility === "list").map((m) => ({ id: m.slug, name: m.display_name || m.slug })) : (j.data || []).map((m) => ({ id: m.id, name: m.id }));
    return list;
  }

  // One request for the owner, on the owner's own plan. Returns { text, tokens }.
  async function respond(conn, messages, { owner } = {}) {
    if (owner !== true) throw new PlanError("A ChatGPT plan can only be used by its owner, so this request was refused.");
    if (!conn.model) conn = { ...conn, model: await defaultModel(conn.id).catch(() => "") };
    if (!conn.model) throw new PlanError("ChatGPT didn't list any models for your plan just now. Try again in a minute.");
    const instructions = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    // A message may carry a screenshot: text and image parts become input_text and input_image.
    const part = (c) => (c.type === "image" ? { type: "input_image", image_url: c.dataUrl } : { type: "input_text", text: c.text });
    const input = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: Array.isArray(m.content) && m.role !== "assistant" ? m.content.map(part) : m.content }));
    const body = { model: conn.model, instructions, input, store: false, stream: true };
    let token = await accessToken(conn.id);
    let r;
    for (let attempt = 0; attempt < 2; attempt++) {
      r = await fetch(`${API}/responses`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(180_000),
      });
      if (r.status === 401 && attempt === 0) {
        token = await accessToken(conn.id, true);
        continue;
      }
      break;
    }
    if (r.status === 429) throw new PlanError("Usage limit reached. Review your plan or this app's limit in ChatGPT settings.", { usageLimit: true, pauseSeconds: Number(r.headers.get("retry-after")) || 300 });
    if (!r.ok) {
      const text = await r.text().catch(() => "");
      throw new PlanError(`ChatGPT said no (${r.status}). ${text.slice(0, 160)}`);
    }
    let out = "";
    let done = false;
    let tokens = 0;
    let buf = "";
    const dec = new TextDecoder();
    const reader = r.body.getReader();
    const handle = (ev) => {
      if (ev.type === "response.output_text.delta") out += ev.delta || "";
      else if (ev.type === "response.completed") {
        done = true;
        tokens = ev.response?.usage?.total_tokens || 0;
      } else if (ev.type === "response.failed" || ev.type === "error" || ev.type === "response.incomplete") {
        const code = ev.response?.error?.code || ev.error?.code || ev.code || "";
        if (code === "subscription_sharing_usage_limit_exceeded" || code === "subscription_sharing_usage_unavailable")
          throw new PlanError("Usage limit reached. Review your plan or this app's limit in ChatGPT settings.", { usageLimit: true });
        throw new PlanError("ChatGPT stopped before finishing the page. Try again.");
      }
    };
    for (;;) {
      const { value, done: end } = await reader.read();
      if (value) buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = block
          .split("\n")
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trim())
          .join("\n");
        if (!data || data === "[DONE]") continue;
        let ev;
        try {
          ev = JSON.parse(data);
        } catch {
          continue;
        }
        handle(ev);
      }
      if (end) break;
    }
    if (!done) throw new PlanError("ChatGPT's answer was cut off. Try again.");
    return { text: out, tokens };
  }

  // Draws one picture with ChatGPT's own image tool, on the owner's plan (no API credit).
  // Returns { png: base64 } or throws PlanError; { unsupported: true } when the plan
  // route doesn't offer the image tool.
  async function picture(conn, prompt, { owner, size = "1536x1024" } = {}) {
    if (owner !== true) throw new PlanError("A ChatGPT plan can only be used by its owner, so this request was refused.");
    if (!conn.model) conn = { ...conn, model: await defaultModel(conn.id).catch(() => "") };
    const body = {
      model: conn.model,
      instructions: "Draw the picture the user describes with the image tool. No text in the picture unless asked.",
      input: [{ role: "user", content: String(prompt).slice(0, 1500) }],
      tools: [{ type: "image_generation", size, quality: "medium", output_format: "png" }],
      tool_choice: { type: "image_generation" },
      store: false,
      stream: true,
    };
    let token = await accessToken(conn.id);
    let r;
    for (let attempt = 0; attempt < 2; attempt++) {
      r = await fetch(`${API}/responses`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(240_000),
      });
      if (r.status === 401 && attempt === 0) {
        token = await accessToken(conn.id, true);
        continue;
      }
      break;
    }
    if (r.status === 429) throw new PlanError("Usage limit reached. Review your plan or this app's limit in ChatGPT settings.", { usageLimit: true, pauseSeconds: Number(r.headers.get("retry-after")) || 300 });
    if (!r.ok) {
      const text = await r.text().catch(() => "");
      const e = new PlanError(`ChatGPT said no to drawing (${r.status}). ${text.slice(0, 200)}`);
      if (r.status === 400 || r.status === 403 || r.status === 404) e.unsupported = true;
      throw e;
    }
    let png = "", buf = "", failed = "";
    const dec = new TextDecoder();
    const reader = r.body.getReader();
    for (;;) {
      const { value, done: end } = await reader.read();
      if (value) buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const data = buf.slice(0, i).split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
        buf = buf.slice(i + 2);
        if (!data || data === "[DONE]") continue;
        let ev;
        try { ev = JSON.parse(data); } catch { continue; }
        if (ev.type === "response.output_item.done" && ev.item?.type === "image_generation_call" && ev.item.result) png = ev.item.result;
        else if (ev.type === "response.failed" || ev.type === "error") failed = ev.response?.error?.code || ev.error?.code || ev.code || ev.response?.error?.message || "failed";
      }
      if (end) break;
    }
    if (!png) {
      const e = new PlanError(`ChatGPT didn't send a picture back${failed ? ` (${failed})` : ""}.`);
      if (/usage_limit/.test(failed)) e.usageLimit = true;
      throw e;
    }
    return { png };
  }

  async function signOut(connId) {
    const conn = await connections.get(connId);
    const s = conn?.secrets || {};
    let confirmed = true;
    if (s.refresh_token) {
      confirmed = false;
      try {
        const doc = await discover();
        if (doc.revocation_endpoint) {
          for (let i = 0; i < 3 && !confirmed; i++) {
            const t = await form(doc.revocation_endpoint, { token: s.refresh_token, token_type_hint: "refresh_token", client_id: s.client_id });
            if (t.status === 200) confirmed = true;
            else if (t.status < 500) break;
            else await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
          }
        }
      } catch {}
    }
    // Tokens are cleared here either way; the registration is kept so a later sign-in reuses it.
    await connections.setSecrets(connId, s.client_id ? { client_id: s.client_id, ext_agent_host_id: s.ext_agent_host_id } : null);
    return { confirmed };
  }

  return { start, finish, models, respond, picture, signOut, redirect: REDIRECT };
}
