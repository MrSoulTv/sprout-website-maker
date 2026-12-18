// Unit test for lib/access.mjs with a key made here (no Cloudflare calls).
import { generateKeyPairSync, createSign } from "node:crypto";
const { checkAccess, accessConfig } = await import(process.argv[2] + "/lib/access.mjs");
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" };
const cfg = accessConfig({ SPROUT_ACCESS_TEAM: "demo", SPROUT_ACCESS_AUD: "aud123" });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
function token(body, key = privateKey, kid = "k1") {
  const h = b64({ alg: "RS256", kid, typ: "JWT" }), p = b64(body);
  const sig = createSign("RSA-SHA256").update(`${h}.${p}`).sign(key).toString("base64url");
  return `${h}.${p}.${sig}`;
}
const good = { iss: "https://demo.cloudflareaccess.com", aud: ["aud123"], exp: now + 600, nbf: now - 10, email: "owner@example.com" };
const getKeys = async () => [jwk];
const cases = [
  ["valid token", token(good), true],
  ["no token", "", false],
  ["wrong audience", token({ ...good, aud: ["other"] }), false],
  ["wrong team", token({ ...good, iss: "https://evil.cloudflareaccess.com" }), false],
  ["expired", token({ ...good, exp: now - 600 }), false],
  ["signed by another key", token(good, other.privateKey), false],
  ["unknown key id", token(good, privateKey, "k9"), false],
  ["tampered body", (() => { const t = token(good).split("."); t[1] = b64({ ...good, email: "x@example.com" }); return t.join("."); })(), false],
  ["alg none", `${b64({ alg: "none", kid: "k1" })}.${b64(good)}.`, false],
];
let pass = 0;
for (const [name, t, want] of cases) {
  const r = await checkAccess({ headers: t ? { "cf-access-jwt-assertion": t } : {} }, cfg, { getKeys });
  const ok = r.ok === want;
  pass += ok;
  console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(r));
}
let bad = false;
try { accessConfig({ SPROUT_ACCESS_TEAM: "evil.com/x", SPROUT_ACCESS_AUD: "a" }); } catch { bad = true; }
pass += bad; console.log(bad ? "PASS" : "FAIL", "odd team name refused");
console.log(`RESULT ${pass}/${cases.length + 1} passed`);
