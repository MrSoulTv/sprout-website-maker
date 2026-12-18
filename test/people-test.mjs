// Self-test for the Sprout people service (accounts, roles, codes, forum).
// Run against a fresh members' area whose owner is owner@example.test with
// the password owner-test-password-1, and whose join mode is "open":
//   BASE=http://127.0.0.1:PORT node test/people-test.mjs
// The Google part needs test/mock-oidc.mjs running, and the people service
// started with GOOGLE_DISCOVERY and GOOGLE_ISSUERS pointing at it. Set
// SKIP_GOOGLE=1 to leave that part out. Needs Node 22.5 or newer.
const BASE = process.env.BASE || "http://127.0.0.1:18397";
const ORIGIN = BASE;
let fails = 0, passes = 0;
let r;
const ok = (cond, what) => { if (cond) passes++; else { fails++; const f = r && r.text ? (r.text.match(/class="flash[^"]*"[^>]*>([^<]*)/) || [])[1] : ""; console.log("FAIL:", what, "| status", r && r.status, "| flash:", f, "|", r && r.text ? r.text.replace(/\s+/g," ").slice(0,160) : ""); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Browser {
  constructor(name) { this.name = name; this.jar = {}; this.last = ""; }
  cookieHeader() { return Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; "); }
  take(res) {
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";"); const i = kv.indexOf("=");
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (!v || /Max-Age=0/i.test(c)) delete this.jar[k]; else this.jar[k] = v;
    }
  }
  async get(path) {
    const res = await fetch(BASE + path, { headers: { cookie: this.cookieHeader() }, redirect: "manual" });
    this.take(res);
    const text = await res.text();
    if (res.status === 303) return this.get(res.headers.get("location").replace(BASE, ""));
    this.last = text; this.status = res.status;
    return { status: res.status, text };
  }
  csrf() { const m = this.last.match(/name="csrf" value="([^"]+)"/); return m ? m[1] : ""; }
  async post(path, fields, { origin = ORIGIN, csrf = true } = {}) {
    const body = new URLSearchParams({ ...(csrf ? { csrf: this.csrf() } : {}), ...fields });
    const headers = { cookie: this.cookieHeader(), "content-type": "application/x-www-form-urlencoded" };
    if (origin) headers.origin = origin;
    const res = await fetch(BASE + path, { method: "POST", headers, body, redirect: "manual" });
    this.take(res);
    if (res.status === 303) { const loc = res.headers.get("location"); const r = await this.get(loc.replace(BASE, "")); r.location = loc; return r; }
    const text = await res.text(); this.last = text; this.status = res.status;
    return { status: res.status, text };
  }
}

async function join(b, name, email, password, extra = {}) {
  await b.get("/account/join");
  return b.post("/account/join", { name, email, password, t: String(Date.now() - 5000), website: "", ...extra });
}
async function signin(b, email, password) {
  await b.get("/account/");
  return b.post("/account/signin", { email, password, next: "" });
}

const owner = new Browser("owner"), alice = new Browser("alice"), bob = new Browser("bob");
const carol = new Browser("carol"), dave = new Browser("dave"), anon = new Browser("anon");

// --- sign-in and joining ---
r = await signin(owner, "owner@example.test", "owner-test-password-1");
ok(r.text.includes("Owner") && r.text.includes("/account/admin/"), "owner signs in and sees Manage");
r = await join(alice, "Alice", "alice@example.test", "green-tomato-1");
ok(r.text.includes("Your account is ready"), "alice joins (open)");
r = await join(bob, "Bob", "bob@example.test", "bob-password-11");
ok(r.text.includes("Your account is ready"), "bob joins");
let me = await (await fetch(BASE + "/account/me.json", { headers: { cookie: alice.cookieHeader() } })).json();
ok(me.signedIn && me.name === "Alice" && me.role === "member", "me.json shows alice");

// bot checks (these don't use up the join limit)
const bot = new Browser("bot");
r = await join(bot, "Botty", "bot@example.test", "bot-password-1", { website: "http://spam" });
ok(r.status === 400 && r.text.includes("wait a moment"), "honeypot refused");
await bot.get("/account/join");
r = await bot.post("/account/join", { name: "Botty", email: "bot@example.test", password: "bot-password-1", t: String(Date.now()) });
ok(r.status === 400, "instant submit refused");
r = await join(bot, "Al<script>", "bot2@example.test", "bot-password-1");
ok(r.status === 400 && !r.text.includes("<script>"), "bad name refused and escaped");

// cross-site and token checks
await alice.get("/account/");
r = await alice.post("/account/profile", { name: "Hacked", bio: "" }, { origin: "https://evil.example" });
ok(r.status === 403, "post from another site refused");
r = await alice.post("/account/profile", { name: "Hacked", bio: "" }, { csrf: false });
ok(r.status === 403, "post without form token refused");

await alice.get("/account/");
r = await alice.post("/account/password", { current: "green-tomato-1", password: "alice-garden-9" });
ok(r.text.includes("email name"), "password with email name refused");
await alice.get("/account/");
r = await alice.post("/account/password", { current: "wrong-one-123", password: "another-garden-9" });
ok(r.status >= 400 || r.text.includes("current password"), "password change needs current password");

// profile and picture
await alice.get("/account/");
r = await alice.post("/account/profile", { name: "Alice A", bio: "I grow <b>tomatoes</b>" });
ok(r.text.includes("Alice A"), "profile saved");
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
await alice.get("/account/");
r = await alice.post("/account/avatar", { image: "data:image/png;base64," + png });
const avm = r.text.match(/\/account\/avatar\/([a-f0-9]{32})\.png/);
ok(!!avm, "picture uploaded");
if (avm) { const a = await fetch(BASE + avm[0]); ok(a.status === 200 && a.headers.get("content-type") === "image/png", "picture served"); }
await alice.get("/account/");
r = await alice.post("/account/avatar", { image: "data:image/png;base64," + Buffer.from("<svg onload=alert(1)>").toString("base64") });
ok(r.text.includes("picture didn"), "fake picture refused");
r = await alice.get("/account/u/2");
ok(r.text.includes("&lt;b&gt;tomatoes") && !r.text.includes("<b>tomatoes"), "bio escaped on profile");

// --- access items and early-access codes ---
await owner.get("/account/admin/?tab=access");
r = await owner.post("/account/admin/product", { name: "Early access", link: "/early/", about: "Supporters' preview" });
ok(r.text.includes("Early access"), "access item added");
const pid = (r.text.match(/name="id" value="(\d+)"/) || [])[1];
await owner.get("/account/admin/?tab=codes");
r = await owner.post("/account/admin/codes", { count: "3", uses: "1", days: "", product: pid, note: "Test perk" });
const codes = ((r.text.match(/aria-label="New codes">([^<]*)</) || [])[1] || "").trim().split("\n").filter(Boolean);
ok(codes.length === 3 && /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(codes[0]), "3 codes made and shown once");
r = await owner.get("/account/admin/?tab=codes");
ok(!r.text.includes(codes[0]), "codes not shown again");
await alice.get("/account/");
r = await alice.post("/account/redeem", { code: codes[0].toLowerCase().replace(/-/g, " ") });
ok(r.text.includes("Supporters") || r.text.includes("/early/"), "alice redeems code and sees access item");
await bob.get("/account/");
r = await bob.post("/account/redeem", { code: codes[0] });
ok(r.text.includes("already been used"), "used code refused for bob");
await bob.get("/account/");
r = await bob.post("/account/redeem", { code: "ZZZZ-ZZZZ-ZZZZ" });
ok(r.text.includes("code didn"), "wrong code refused");

// --- forum: categories, posting, limits ---
await owner.get("/account/admin/?tab=forum");
r = await owner.post("/account/admin/category", { name: "Supporters", position: "1", about: "Early access chat", read_need: "product", post_need: "product", product: pid });
ok(r.text.includes("Supporters"), "product-only category added");
const slug = "supporters";
r = await alice.get(`/forum/c/${slug}`);
ok(r.status === 200, "alice (has access) reads supporters");
r = await bob.get(`/forum/c/${slug}`);
ok(r.status === 404, "bob (no access) can't read supporters");
r = await anon.get("/forum/");
ok(r.status === 200 && !r.text.includes("Supporters"), "visitors see forum without the supporters area");

r = await alice.get("/forum/c/general");
r = await alice.post("/forum/c/general", { title: "Hello <img src=x onerror=alert(1)>", body: "First post with <script>alert(1)</script>" });
const tid = (r.location || "").match(/\/forum\/t\/(\d+)/)?.[1];
ok(!!tid && r.text.includes("&lt;script&gt;") && !r.text.includes("<script>alert") && !r.text.includes("<img src=x"), "topic posted, script escaped");
await alice.get(`/forum/t/${tid}`);
r = await alice.post(`/forum/t/${tid}`, { body: "See https://example.com" });
ok(r.text.includes("can post links after"), "new member link refused");
await alice.get(`/forum/t/${tid}`);
r = await alice.post(`/forum/t/${tid}`, { body: "Second post" });
ok(r.text.includes("Second post"), "reply posted");
await alice.get(`/forum/t/${tid}`);
r = await alice.post(`/forum/t/${tid}`, { body: "Third post" });
ok(r.text.includes("posting fast"), "reply rate limit");
await alice.get("/forum/c/general");
r = await alice.post("/forum/c/general", { title: "Another", body: "x" });
ok(r.text.includes("posting fast"), "topic rate limit");
r = await anon.get(`/forum/t/${tid}`);
ok(r.status === 200 && !r.text.includes("Your reply"), "visitor reads topic, no reply box");
await anon.get("/forum/c/general");
r = await anon.post("/forum/c/general", { title: "Anon", body: "x" });
ok(!r.text.includes("Anon</"), "visitor can't post");

// reports and moderation
await bob.get(`/forum/t/${tid}`);
const firstPost = (bob.last.match(/id="p(\d+)"/) || [])[1];
r = await bob.post(`/forum/p/${firstPost}/report`, { reason: "Looks like spam" });
ok(r.status === 200, "bob reports a post");
r = await owner.get("/account/admin/?tab=reports");
ok(r.text.includes("Looks like spam"), "owner sees report");
const rid = (r.text.match(/action="\/account\/admin\/report"[^>]*>.*?name="id" value="(\d+)"/s) || [])[1];
r = await owner.post("/account/admin/report", { id: rid, outcome: "hide" });
r = await bob.get(`/forum/t/${tid}`);
ok(!r.text.includes("First post with"), "hidden post no longer shown to bob");
r = await owner.get(`/forum/t/${tid}`);
ok(r.text.includes("Restore"), "owner can restore hidden post");
await owner.get(`/forum/t/${tid}`);
r = await owner.post(`/forum/t/${tid}/mod`, { action: "lock" });
await alice.get(`/forum/t/${tid}`);
await sleep(16000);
r = await alice.post(`/forum/t/${tid}`, { body: "After lock" });
ok(r.text.includes("locked"), "locked topic refuses member reply");

// roles
const bobId = (await (await fetch(BASE + "/account/admin/?tab=members&q=Bob", { headers: { cookie: owner.cookieHeader() } })).text()).match(/tab=member&id=(\d+)/)?.[1];
await owner.get(`/account/admin/?tab=member&id=${bobId}`);
r = await owner.post("/account/admin/member", { id: bobId, role: "moderator", status: "active" });
r = await bob.get("/account/admin/?tab=codes");
ok(r.status === 200 && !r.text.includes("Make codes") && !r.text.includes("bob@example.test"), "moderator gets Manage but no codes or emails");
r = await bob.get(`/account/admin/?tab=member&id=1`);
ok(!r.text.includes('name="role"'), "moderator can't change the owner");
r = await alice.get("/account/admin/");
ok(r.status === 404, "member can't open Manage");
await bob.get(`/forum/t/${tid}`);
r = await bob.post(`/forum/t/${tid}/mod`, { action: "unlock" });
ok(r.text.includes("Done"), "moderator unlocks topic");

// approval mode
await owner.get("/account/admin/?tab=settings");
r = await owner.post("/account/admin/settings", { join_mode: "approval", links_after: "3", forum_on: "1", forum_name: "Garden talk" });
r = await join(carol, "Carol", "carol@example.test", "sunny-garden-1");
ok(r.text.includes("waiting for approval"), "carol joins as pending");
await carol.get("/account/");
r = await carol.post("/forum/c/general", { title: "Hi", body: "x" });
ok(r.text.includes("can't start topics") || r.text.includes("waiting for approval"), "pending member can't post");
r = await anon.get("/forum/");
ok(r.text.includes("Garden talk"), "forum name setting shows");
const carolId = (await owner.get("/account/admin/?tab=members&status=pending")).text.match(/name="id" value="(\d+)"/)?.[1];
r = await owner.post("/account/admin/approve", { id: carolId });
await carol.get("/forum/c/general");
r = await carol.post("/forum/c/general", { title: "Carol here", body: "Approved now" });
ok(r.text.includes("Approved now"), "approved member posts");

// code-only mode
await owner.get("/account/admin/?tab=settings");
await owner.post("/account/admin/settings", { join_mode: "code", links_after: "3", forum_on: "1", forum_name: "Garden talk" });
r = await join(dave, "Dave", "dave@example.test", "rainy-garden-1");
ok(r.text.includes("code"), "code needed to join");
r = await join(dave, "Dave", "dave@example.test", "rainy-garden-1", { code: codes[1] });
ok(r.text.includes("Your account is ready"), "dave joins with code");
r = await dave.get(`/forum/c/${slug}`);
ok(r.status === 200, "dave's code gave supporters access");
await owner.get("/account/admin/?tab=settings");
await owner.post("/account/admin/settings", { join_mode: "closed", links_after: "3", forum_on: "1", forum_name: "Garden talk" });
r = await anon.get("/account/join");
ok(r.text.includes("closed"), "closed mode");

// data download and delete
r = await dave.get("/account/data.json");
ok(r.text.includes("dave@example.test") && !r.text.includes("scrypt$"), "data download without password hash");
await dave.get("/account/");
r = await dave.post("/account/delete", { password: "rainy-garden-1", confirm: "DELETE" });
me = await (await fetch(BASE + "/account/me.json", { headers: { cookie: dave.cookieHeader() } })).json();
ok(!me.signedIn, "dave deleted and signed out");
r = await signin(dave, "dave@example.test", "rainy-garden-1");
ok(r.status === 401, "deleted account can't sign in");

// reset link
const aliceId = 2;
await owner.get(`/account/admin/?tab=member&id=${aliceId}`);
r = await owner.post("/account/admin/reset-link", { id: String(aliceId) });
const link = (r.text.match(/value="(http[^"]*\/account\/reset\?t=[^"]+)"/) || [])[1];
ok(!!link && !(r.location || "").includes("t="), "reset link shown on page, not in address");
const reset = new Browser("reset");
r = await reset.get(link.replace(/^https?:\/\/[^/]+/, ""));
ok(r.text.includes("Pick a new password"), "reset page opens");
r = await reset.post("/account/reset", { t: new URL(link).searchParams.get("t"), password: "fresh-garden-22" });
ok(r.text.includes("Password saved"), "password reset");
me = await (await fetch(BASE + "/account/me.json", { headers: { cookie: alice.cookieHeader() } })).json();
ok(!me.signedIn, "alice's old session ended");
r = await reset.get(link.replace(/^https?:\/\/[^/]+/, ""));
ok(r.status === 410, "reset link works once");

// ban
await owner.get(`/account/admin/?tab=member&id=${bobId}`);
r = await owner.post("/account/admin/member", { id: bobId, role: "member", status: "banned" });
me = await (await fetch(BASE + "/account/me.json", { headers: { cookie: bob.cookieHeader() } })).json();
ok(!me.signedIn, "banned bob signed out");
r = await signin(bob, "bob@example.test", "bob-password-11");
ok(r.status === 403, "banned bob can't sign in");


// --- more team tools ---
await owner.get("/account/admin/?tab=codes");
const codeRow = owner.last.match(/action="\/account\/admin\/code-off"[^>]*>\s*<input type="hidden" name="csrf" value="[^"]+"><input type="hidden" name="id" value="(\d+)"><input type="hidden" name="off" value="1">/);
ok(!!codeRow, "code list has turn-off buttons");
r = await owner.post("/account/admin/codes", { count: "1", uses: "5", days: "30", product: "", note: "Off test" });
const offCode = ((r.text.match(/aria-label="New codes">([^<]*)</) || [])[1] || "").trim();
const offId = (r.text.match(/name="id" value="(\d+)"><input type="hidden" name="off" value="1"><button class="btn small ghost">Turn off/) || [])[1];
r = await owner.post("/account/admin/code-off", { id: offId, off: "1" });
await carol.get("/account/");
r = await carol.post("/account/redeem", { code: offCode });
ok(r.text.includes("code didn"), "turned-off code refused");
r = await owner.get(`/forum/t/${tid}`);
r = await owner.post(`/forum/t/${tid}/mod`, { action: "move", to: "2" });
ok(r.text.includes("Moved to Supporters"), "team moves a topic");
r = await anon.get(`/forum/t/${tid}`);
ok(r.status !== 200 || !r.text.includes("Second post"), "moved topic follows the new category's rules");
await owner.get(`/forum/t/${tid}`);
await owner.post(`/forum/t/${tid}/mod`, { action: "move", to: "1" });
await owner.get("/account/admin/?tab=forum");
r = await owner.post("/account/admin/category", { id: "1", name: "General", position: "0", about: "", read_need: "all", post_need: "members", product: "", remove: "1" });
r = await anon.get("/forum/");
ok(r.text.includes("General"), "category with topics isn't removed");
r = await owner.get("/account/admin/?tab=log");
ok(r.text.includes("joined") && r.text.includes("moved topic"), "activity log lists actions");
// own post edit
const carolTopic = (await carol.get("/forum/c/general")).text.match(/href="\/forum\/t\/(\d+)"[^>]*>(?:<[^>]+>)*Carol here/)?.[1];
await carol.get(`/forum/t/${carolTopic}`);
const carolPost = carol.last.match(/id="p(\d+)"/)?.[1];
await carol.get(`/forum/p/${carolPost}/edit`);
r = await carol.post(`/forum/p/${carolPost}/edit`, { body: "Edited by Carol" });
ok(r.text.includes("Edited by Carol"), "member edits own post");

if (!process.env.SKIP_GOOGLE) {
// --- Google sign-in, against a pretend Google ---
await owner.get("/account/admin/?tab=settings");
r = await owner.post("/account/admin/settings", { join_mode: "open", links_after: "3", forum_on: "1", forum_name: "Garden talk", google_client_id: "cid-test-12345.apps.googleusercontent.com", google_secret: "test-secret" });
ok(!r.text.includes("test-secret"), "Google secret not shown back");
r = await anon.get("/account/");
ok(r.text.includes("Continue with Google"), "sign-in page offers Google");
async function googleRound(b, path, user) {
  const s = await fetch(BASE + path, { headers: { cookie: b.cookieHeader() }, redirect: "manual" });
  b.take(s);
  const authUrl = new URL(s.headers.get("location"));
  for (const [k, v] of Object.entries(user)) authUrl.searchParams.set(k, v);
  const a = await fetch(authUrl, { redirect: "manual" });
  const back = new URL(a.headers.get("location"));
  return b.get(back.pathname + back.search);
}
const gina = new Browser("gina");
r = await googleRound(gina, "/account/google", { sub: "g-1", email: "gina@example.test", gname: "Gina G" });
ok(r.text.includes("Finish joining") && r.text.includes("Gina G"), "new Google user gets the finish form");
r = await gina.post("/account/google/finish", { g: gina.last.match(/name="g" value="([^"]+)"/)[1], name: "Gina G", website: "" });
ok(r.text.includes("Your account is ready") && r.text.includes("gina@example.test"), "Google user joins");
await gina.get("/account/"); await gina.post("/account/signout", {});
r = await googleRound(gina, "/account/google", { sub: "g-1", email: "gina@example.test" });
ok(r.text.includes("gina@example.test") && r.text.includes("Sign out"), "returning Google user signs straight in");
const sneaky = new Browser("sneaky");
r = await googleRound(sneaky, "/account/google", { sub: "g-9", email: "carol@example.test" });
ok(r.status === 409 && r.text.includes("Connect Google"), "Google doesn't take over an existing email account");
r = await googleRound(new Browser("aud"), "/account/google", { sub: "g-8", email: "x8@example.test", bad: "aud" });
ok(r.status === 400 && r.text.includes("another site"), "wrong audience refused");
r = await googleRound(new Browser("unv"), "/account/google", { sub: "g-7", email: "x7@example.test", bad: "unverified" });
ok(r.status === 400 && r.text.includes("verified"), "unverified Google email refused");
const nostate = new Browser("nostate");
const s0 = await fetch(BASE + "/account/google", { redirect: "manual" });
const au = new URL(s0.headers.get("location")); au.searchParams.set("sub", "g-6"); au.searchParams.set("email", "x6@example.test");
const a0 = await fetch(au, { redirect: "manual" }); const bk = new URL(a0.headers.get("location"));
r = await nostate.get(bk.pathname + bk.search);
ok(r.status === 400 && r.text.includes("another tab"), "callback without its own state cookie refused");
await signin(alice, "alice@example.test", "fresh-garden-22");
r = await googleRound(alice, "/account/google?link=1", { sub: "g-2", email: "alice.other@example.test" });
ok(r.text.includes("Google connected"), "member connects Google to their account");
r = await alice.get(`/forum/p/${carolPost}/edit`);
ok(r.status === 404, "member can't edit someone else's post");
r = await alice.get("/account/");
ok(/\/account\/avatar\/[a-f0-9]{32}/.test(r.text), "picture still there before removal");
r = await alice.post("/account/avatar/remove", {});
ok(r.text.includes("Sign out") && !/\/account\/avatar\/[a-f0-9]{32}/.test(r.text), "picture removed");
await alice.get("/account/");
r = await alice.post("/account/signout", { all: "1" });
ok(r.text.includes("every device"), "sign out on every device");

}
// lockout
const eve = new Browser("eve");
for (let i = 0; i < 8; i++) await signin(eve, "carol@example.test", "wrong-password-" + i);
r = await signin(eve, "carol@example.test", "sunny-garden-1");
ok(r.status === 429, "lockout after 8 wrong passwords");

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
