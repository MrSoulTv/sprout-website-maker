// A pretend Google sign-in server, only for testing the people service.
// Never point a real site at it.
import http from "node:http";
import { generateKeyPairSync, createHash, sign, randomBytes } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const ISS = "https://mock.test";
const codes = new Map();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const json = (o, s = 200) => (res.writeHead(s, { "content-type": "application/json" }), res.end(JSON.stringify(o)));
  if (u.pathname === "/.well-known/openid-configuration")
    return json({ issuer: ISS, authorization_endpoint: "http://127.0.0.1:18398/auth", token_endpoint: "http://wm-oidc:18398/token", jwks_uri: "http://wm-oidc:18398/jwks" });
  if (u.pathname === "/jwks") return json({ keys: [jwk] });
  if (u.pathname === "/auth") {
    const q = Object.fromEntries(u.searchParams);
    const code = randomBytes(12).toString("hex");
    codes.set(code, q);
    res.writeHead(302, { location: `${q.redirect_uri}?code=${code}&state=${encodeURIComponent(q.state)}` });
    return res.end();
  }
  if (u.pathname === "/token" && req.method === "POST") {
    let body = "";
    for await (const c of req) body += c;
    const f = Object.fromEntries(new URLSearchParams(body));
    const q = codes.get(f.code);
    codes.delete(f.code);
    if (!q || f.client_secret !== "test-secret" || f.client_id !== q.client_id) return json({ error: "invalid_grant" }, 400);
    if (createHash("sha256").update(f.code_verifier || "").digest("base64url") !== q.code_challenge) return json({ error: "bad_verifier" }, 400);
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: ISS, aud: q.bad === "aud" ? "someone-else" : q.client_id, sub: q.sub, email: q.email, email_verified: q.bad !== "unverified", name: q.gname || "Gina", iat: now, exp: now + 600, nonce: q.nonce };
    const h = b64({ alg: "RS256", kid: "k1", typ: "JWT" }), p = b64(claims);
    const s = sign("RSA-SHA256", Buffer.from(`${h}.${p}`), privateKey).toString("base64url");
    return json({ id_token: `${h}.${p}.${s}`, access_token: "x", token_type: "Bearer" });
  }
  json({ error: "not_found" }, 404);
}).listen(18398, "0.0.0.0", () => console.log("mock oidc on 18398"));
