// Sprout people service: the Manage pages for the site's team.
// Owners and admins manage everything; moderators handle reports and members.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
import { ROLES, ROLE_NAMES, STATUSES } from "./db.mjs";
import { token, sha, makeCode } from "./auth.mjs";
import { esc, when, avatar, hidden, select } from "./html.mjs";

const TABS = [
  ["members", "Members", "staff"],
  ["reports", "Reports", "staff"],
  ["codes", "Early-access codes", "manage"],
  ["access", "Access", "manage"],
  ["forum", "Forum", "manage"],
  ["settings", "Settings", "manage"],
  ["log", "Log", "staff"],
];
const STATUS_NAMES = { active: "Active", pending: "Waiting for approval", banned: "Banned" };
const NEEDS = [
  ["all", "Everyone, even signed out"],
  ["members", "Signed-in members"],
  ["product", "Members with an access item"],
  ["staff", "The site's team only"],
];
const POST_NEEDS = [
  ["members", "Any signed-in member"],
  ["product", "Members with an access item"],
  ["staff", "The site's team only"],
];
const linkOk = (s) => !s || /^https:\/\/[^\s"'<>]+$/i.test(s) || /^http:\/\/[^\s"'<>]+$/i.test(s) || /^\/[A-Za-z0-9/_.#?=&-]*$/.test(s);
const slugify = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);

function shell(ctx, tab, body, flash) {
  const { me } = ctx;
  const mine = TABS.filter(([, , need]) => need === "staff" || ctx.canManage(me));
  const open = ctx.store.get("SELECT count(*) n FROM reports WHERE closed_at IS NULL").n;
  const waiting = ctx.store.get("SELECT count(*) n FROM users WHERE status = 'pending'").n;
  const nav = mine
    .map(([id, name]) => {
      const badge = id === "reports" && open ? ` <span class="count">${open}</span>` : id === "members" && waiting ? ` <span class="count">${waiting}</span>` : "";
      return `<a href="/account/admin/?tab=${id}"${id === tab ? ' aria-current="page"' : ""}>${name}${badge}</a>`;
    })
    .join("");
  return ctx.show("Manage", `<section class="admin"><h1>Manage</h1><nav class="tabs" aria-label="Manage">${nav}</nav>${body}</section>`, {
    flash: flash || ctx.flashFrom(),
    wide: true,
  });
}

// Which roles this person may hand out to someone with role `target`.
function grantable(me, target) {
  if (target === "owner") return [];
  if (me.role === "owner") return ["admin", "moderator", "member"];
  if (me.role === "admin" && target !== "admin") return ["moderator", "member"];
  return [];
}
// Whether this person may change someone's status (approve, ban).
function canSetStatus(me, u) {
  if (u.id === me.id || u.role === "owner") return false;
  if (me.role === "owner") return true;
  if (me.role === "admin") return u.role !== "admin";
  return u.role === "member";
}

export function adminPage(ctx) {
  const { url, me, store } = ctx;
  const { get, all, setting } = store;
  const manage = ctx.canManage(me);
  let tab = url.searchParams.get("tab") || "members";
  const def = TABS.find((t) => t[0] === tab) || (tab === "member" ? ["member", "", "staff"] : null);
  if (!def || (def[2] === "manage" && !manage)) tab = "members";
  const c = ctx.csrf();

  if (tab === "member") {
    const u = get("SELECT * FROM users WHERE id = ?", Number(url.searchParams.get("id")));
    if (!u) return ctx.go("/account/admin/?tab=members", "That account isn't here.");
    const prods = all("SELECT * FROM products ORDER BY name");
    const have = new Set(all("SELECT product_id FROM user_products WHERE user_id = ?", u.id).map((r) => r.product_id));
    const roles = grantable(me, u.role);
    const posts = get("SELECT count(*) n FROM posts WHERE user_id = ? AND hidden IS NULL", u.id).n;
    const sessions = get("SELECT count(*) n FROM sessions WHERE user_id = ? AND expires_at > ?", u.id, Date.now()).n;
    const reset = ctx.out.resetLink;
    return shell(
      ctx,
      "members",
      `<p><a href="/account/admin/?tab=members">← All members</a></p>
<div class="acct-head">${avatar(u, 64)}<div><h2>${esc(u.name)}</h2><p class="meta">${manage ? esc(u.email) + " · " : ""}${esc(ROLE_NAMES[u.role])} · ${esc(STATUS_NAMES[u.status])} · joined ${when(u.created_at)} · last seen ${when(u.last_seen) || "never"} · ${posts} posts · ${sessions} signed-in devices${u.google_sub ? " · Google" : ""}</p><p><a href="/account/u/${u.id}">Public profile</a></p></div></div>
${reset ? `<div class="card"><p><strong>Reset link for ${esc(u.name)}</strong> (works once, for 24 hours). Send it to them yourself, for example by email:</p><p><input class="copy" readonly value="${esc(reset)}" aria-label="Reset link"></p><p class="muted small">This link isn't shown again.</p></div>` : ""}
<form method="post" action="/account/admin/member" class="card stack">${hidden("csrf", c)}${hidden("id", u.id)}
${roles.length ? `<label>Role ${select("role", u.role, roles.map((r) => [r, ROLE_NAMES[r]]))}</label>` : `<p class="small">Role: <strong>${esc(ROLE_NAMES[u.role])}</strong>${u.role === "owner" ? " (change the owner in Sprout)" : ""}</p>`}
${canSetStatus(me, u) ? `<label>Status ${select("status", u.status, STATUSES.map((s) => [s, STATUS_NAMES[s]]))}</label>` : ""}
${manage && prods.length ? `<fieldset><legend>Access</legend>${prods.map((x) => `<label class="check"><input type="checkbox" name="p${x.id}" value="1"${have.has(x.id) ? " checked" : ""}> ${esc(x.name)}</label>`).join("")}</fieldset>` : ""}
<button class="btn">Save</button></form>
${manage && u.role !== "owner" && (me.role === "owner" || u.role !== "admin") ? `<form method="post" action="/account/admin/reset-link" class="row">${hidden("csrf", c)}${hidden("id", u.id)}<button class="btn ghost">Make a password reset link</button><span class="muted small">Signs them out everywhere once they use it.</span></form>` : ""}`,
    );
  }

  if (tab === "members") {
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    const st = url.searchParams.get("status") || "";
    const where = [], args = [];
    if (q) {
      where.push(manage ? "(name LIKE ? OR email LIKE ?)" : "name LIKE ?");
      args.push(`%${q}%`);
      if (manage) args.push(`%${q}%`);
    }
    if (STATUSES.includes(st)) where.push("status = ?"), args.push(st);
    const rows = all(`SELECT * FROM users ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY status = 'pending' DESC, created_at DESC LIMIT 200`, ...args);
    const total = get("SELECT count(*) n FROM users").n;
    return shell(
      ctx,
      "members",
      `<form class="row wrap" method="get" action="/account/admin/">${hidden("tab", "members")}
<input name="q" value="${esc(q)}" placeholder="${manage ? "Name or email" : "Name"}" aria-label="Search members">
${select("status", st, [["", "Everyone"], ...STATUSES.map((s) => [s, STATUS_NAMES[s]])], "Status")}<button class="btn small">Find</button></form>
<p class="muted small">${total} accounts${rows.length < total ? `, showing ${rows.length}` : ""}.</p>
<table class="list"><thead><tr><th>Name</th>${manage ? "<th>Email</th>" : ""}<th>Role</th><th>Status</th><th>Joined</th><th></th></tr></thead><tbody>
${rows
  .map(
    (u) => `<tr><td>${avatar(u, 24)} ${esc(u.name)}</td>${manage ? `<td>${esc(u.email)}</td>` : ""}<td>${esc(ROLE_NAMES[u.role])}</td><td>${esc(STATUS_NAMES[u.status])}</td><td>${when(u.created_at)}</td>
<td class="right">${u.status === "pending" && canSetStatus(me, u) ? `<form method="post" action="/account/admin/approve" class="inline">${hidden("csrf", c)}${hidden("id", u.id)}<button class="btn small">Approve</button></form> ` : ""}<a href="/account/admin/?tab=member&id=${u.id}">Open</a></td></tr>`,
  )
  .join("")}
</tbody></table>`,
    );
  }

  if (tab === "reports") {
    const rows = all(
      `SELECT r.*, p.body, p.hidden, p.thread_id, t.title, a.name author, a.id author_id, b.name reporter
       FROM reports r JOIN posts p ON p.id = r.post_id JOIN threads t ON t.id = p.thread_id
       LEFT JOIN users a ON a.id = p.user_id LEFT JOIN users b ON b.id = r.user_id
       WHERE r.closed_at IS NULL ORDER BY r.created_at LIMIT 100`,
    );
    return shell(
      ctx,
      "reports",
      rows.length
        ? rows
            .map(
              (r) => `<div class="card stack"><p class="meta">${esc(r.reporter || "Deleted account")} reported a post by ${r.author_id ? `<a href="/account/admin/?tab=member&id=${r.author_id}">${esc(r.author)}</a>` : "a deleted account"} in <a href="/forum/t/${r.thread_id}#p${r.post_id}">${esc(r.title)}</a> · ${when(r.created_at)}</p>
<p><strong>Reason:</strong> ${esc(r.reason)}</p><blockquote class="excerpt">${esc(r.body.slice(0, 600))}${r.body.length > 600 ? "…" : ""}</blockquote>
<form method="post" action="/account/admin/report" class="row wrap">${hidden("csrf", c)}${hidden("id", r.id)}
${r.hidden ? `<span class="muted small">Already hidden.</span>` : `<button class="btn small" name="outcome" value="hide">Hide the post</button>`}
<button class="btn small ghost" name="outcome" value="keep">Keep the post</button></form></div>`,
            )
            .join("")
        : `<p class="lede">No open reports.</p>`,
    );
  }

  if (tab === "codes") {
    const prods = all("SELECT * FROM products ORDER BY name");
    const rows = all("SELECT c.*, p.name product FROM codes c LEFT JOIN products p ON p.id = c.product_id ORDER BY c.created_at DESC LIMIT 300");
    const made = ctx.out.madeCodes;
    return shell(
      ctx,
      "codes",
      `${made ? `<div class="card"><p><strong>Your new codes.</strong> Copy them now; they aren't shown again.</p><textarea class="copy" readonly rows="${Math.min(12, made.length + 1)}" aria-label="New codes">${esc(made.join("\n"))}</textarea></div>` : ""}
<form method="post" action="/account/admin/codes" class="card stack">${hidden("csrf", c)}
<h2>Make codes</h2>
<p class="muted small">Give a code to someone (for example as a Patreon perk). They type it on their account page${setting("join_mode") === "code" ? ", or when they join" : ""}, and get the access you pick here.</p>
<div class="row wrap">
<label>How many<input type="number" name="count" min="1" max="200" value="10" required></label>
<label>Uses per code<input type="number" name="uses" min="1" max="100000" value="1" placeholder="1"></label>
<label>Works for (days)<input type="number" name="days" min="1" max="3650" placeholder="No end"></label>
</div>
<label>Gives ${select("product", "", [["", "Nothing extra (only lets someone join)"], ...prods.map((x) => [x.id, x.name])])}</label>
<label>Note for you <small>(optional)</small><input name="note" maxlength="100" placeholder="December Patreon perk"></label>
<button class="btn">Make codes</button></form>
<table class="list"><thead><tr><th>Code</th><th>Gives</th><th>Used</th><th>Left</th><th>Ends</th><th>Note</th><th></th></tr></thead><tbody>
${rows
  .map(
    (r) => `<tr${r.off ? ' class="is-hidden"' : ""}><td>…${esc(r.hint)}</td><td>${esc(r.product || "Joining only")}</td><td>${r.used}</td><td>${r.uses_left ?? "No limit"}</td><td>${r.expires_at ? new Date(r.expires_at).toLocaleDateString("en-AU") : "Never"}</td><td>${esc(r.note)}</td>
<td class="right"><form method="post" action="/account/admin/code-off" class="inline">${hidden("csrf", c)}${hidden("id", r.id)}${hidden("off", r.off ? "0" : "1")}<button class="btn small ghost">${r.off ? "Turn on" : "Turn off"}</button></form></td></tr>`,
  )
  .join("") || `<tr><td colspan="7" class="muted">No codes yet.</td></tr>`}
</tbody></table>`,
    );
  }

  if (tab === "access") {
    const rows = all("SELECT p.*, (SELECT count(*) FROM user_products up WHERE up.product_id = p.id) people FROM products p ORDER BY name");
    return shell(
      ctx,
      "access",
      `<p class="muted">Access items are things you can give some members, like early access to a product, a supporters' area or a download. Members see theirs on their account page, with its link. Forum categories can be limited to one.</p>
${rows
  .map(
    (x) => `<form method="post" action="/account/admin/product" class="card stack">${hidden("csrf", c)}${hidden("id", x.id)}
<div class="row wrap"><label class="grow">Name<input name="name" value="${esc(x.name)}" required maxlength="60"></label><label class="grow">Link <small>(optional)</small><input name="link" value="${esc(x.link)}" maxlength="300" placeholder="https://… or /page/"></label></div>
<label>About <small>(optional)</small><input name="about" value="${esc(x.about)}" maxlength="200"></label>
<div class="row"><button class="btn small">Save</button><span class="muted small">${x.people} members have it.</span><button class="btn small danger" name="remove" value="1">Remove</button></div></form>`,
  )
  .join("")}
<form method="post" action="/account/admin/product" class="card stack">${hidden("csrf", c)}<h2>Add an access item</h2>
<div class="row wrap"><label class="grow">Name<input name="name" required maxlength="60" placeholder="Early access"></label><label class="grow">Link <small>(optional)</small><input name="link" maxlength="300" placeholder="https://… or /page/"></label></div>
<label>About <small>(optional)</small><input name="about" maxlength="200"></label><button class="btn">Add</button></form>`,
    );
  }

  if (tab === "forum") {
    const prods = all("SELECT * FROM products ORDER BY name");
    const rows = all("SELECT c.*, (SELECT count(*) FROM threads t WHERE t.category_id = c.id) topics FROM categories c ORDER BY position, name");
    const catForm = (x) => `<form method="post" action="/account/admin/category" class="card stack">${hidden("csrf", c)}${x ? hidden("id", x.id) : ""}
${x ? "" : "<h2>Add a category</h2>"}
<div class="row wrap"><label class="grow">Name<input name="name" value="${esc(x ? x.name : "")}" required maxlength="60"></label><label>Order<input type="number" name="position" value="${x ? x.position : rows.length}" min="0" max="999"></label></div>
<label>About <small>(optional)</small><input name="about" value="${esc(x ? x.about : "")}" maxlength="200"></label>
<div class="row wrap"><label>Who can read ${select("read_need", x ? x.read_need : "all", NEEDS)}</label><label>Who can post ${select("post_need", x ? x.post_need : "members", POST_NEEDS)}</label>
${prods.length ? `<label>Access item ${select("product", x ? x.product_id || "" : "", [["", "None"], ...prods.map((p) => [p.id, p.name])])}</label>` : ""}</div>
<div class="row"><button class="btn small">${x ? "Save" : "Add"}</button>${x ? `<span class="muted small">${x.topics} topics · <a href="/forum/c/${esc(x.slug)}">Open</a></span>${x.topics ? "" : `<button class="btn small danger" name="remove" value="1">Remove</button>`}` : ""}</div></form>`;
    return shell(
      ctx,
      "forum",
      `<p class="muted">The forum is ${setting("forum_on") === "1" ? "on" : "off"} (change it under Settings). A category with topics can't be removed; move or hide its topics first.</p>
${!prods.length ? `<p class="muted small">To keep a category for some members, add an access item under Access first.</p>` : ""}
${rows.map(catForm).join("")}${catForm(null)}`,
    );
  }

  if (tab === "settings") {
    const gid = setting("google_client_id");
    const gset = !!setting("google_secret");
    return shell(
      ctx,
      "settings",
      `<form method="post" action="/account/admin/settings" class="card stack">${hidden("csrf", c)}
<h2>Joining</h2>
<label>Who can make an account ${select("join_mode", setting("join_mode"), [
        ["open", "Anyone"],
        ["approval", "Anyone, but the team approves them before they post"],
        ["code", "Only people with an early-access code"],
        ["closed", "Nobody for now"],
      ])}</label>
<label>Posts before a member can share links<input type="number" name="links_after" min="0" max="100" value="${esc(setting("links_after"))}"></label>
<h2>Forum</h2>
<label class="check"><input type="checkbox" name="forum_on" value="1"${setting("forum_on") === "1" ? " checked" : ""}> Show the forum</label>
<label>Forum name<input name="forum_name" value="${esc(setting("forum_name"))}" maxlength="40"></label>
<h2>Sign in with Google <small>(optional)</small></h2>
${ctx.ORIGIN.startsWith("https://")
  ? `<p class="small">In your own Google Cloud account, make an OAuth client of type "Web application" and add this as an authorised redirect URI:</p><p><input class="copy" readonly value="${esc(ctx.ORIGIN)}/account/google/callback" aria-label="Redirect URI"></p>`
  : `<p class="small warn-text">Google only works once the site is online with an https address (Sprout step 5). Your site's address now is ${esc(ctx.ORIGIN || "not set")}.</p>`}
<label>Client ID<input name="google_client_id" value="${esc(gid)}" maxlength="200" autocomplete="off" spellcheck="false"></label>
<label>Client secret <small>${gset ? "(saved; leave empty to keep it)" : ""}</small><input type="password" name="google_secret" maxlength="200" autocomplete="off"></label>
${gid || gset ? `<label class="check"><input type="checkbox" name="google_clear" value="1"> Turn Google sign-in off and forget the ID and secret</label>` : ""}
<button class="btn">Save settings</button></form>`,
    );
  }

  if (tab === "log") {
    const rows = all("SELECT l.*, u.name FROM log l LEFT JOIN users u ON u.id = l.actor_id ORDER BY l.id DESC LIMIT 200");
    return shell(
      ctx,
      "log",
      `<table class="list"><thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead><tbody>${rows
        .map((r) => `<tr><td>${when(r.at)}</td><td>${esc(r.name || (r.actor_id ? "Deleted account" : "Sprout"))}</td><td>${esc(r.action)}${r.detail ? ` <span class="muted">${esc(r.detail)}</span>` : ""}</td></tr>`)
        .join("") || `<tr><td colspan="3" class="muted">Nothing yet.</td></tr>`}</tbody></table>`,
    );
  }
  return ctx.notFound();
}

export function adminPost(ctx) {
  const { form, me, store, url } = ctx;
  const { get, run, tx, setting, setSetting, log, all } = store;
  const manage = ctx.canManage(me);
  const action = url.pathname.replace(/^\/account\/admin\/?/, "");
  const back = (tab, msg, extra = "") => ctx.go(`/account/admin/?tab=${tab}${extra}`, msg);

  if (action === "member" || action === "approve") {
    const u = get("SELECT * FROM users WHERE id = ?", Number(form.id));
    if (!u) return back("members", "That account isn't here.");
    const changes = [];
    const status = action === "approve" ? "active" : form.status;
    if (status && status !== u.status) {
      if (!canSetStatus(me, u) || !STATUSES.includes(status)) return back("members", "You can't change that account.");
      run("UPDATE users SET status = ? WHERE id = ?", status, u.id);
      if (status === "banned") run("DELETE FROM sessions WHERE user_id = ?", u.id);
      changes.push(status === "active" ? (u.status === "pending" ? "approved" : "unbanned") : status === "banned" ? "banned" : "set to waiting");
    }
    if (form.role && form.role !== u.role) {
      if (!grantable(me, u.role).includes(form.role) || !ROLES.includes(form.role)) return back("members", "You can't give that role.");
      run("UPDATE users SET role = ? WHERE id = ?", form.role, u.id);
      changes.push(`role ${ROLE_NAMES[form.role]}`);
    }
    if (manage && action === "member") {
      const prods = all("SELECT id, name FROM products");
      tx(() => {
        for (const x of prods) {
          const want = form[`p${x.id}`] === "1";
          const has = !!get("SELECT 1 FROM user_products WHERE user_id = ? AND product_id = ?", u.id, x.id);
          if (want && !has) run("INSERT INTO user_products (user_id, product_id, source, at) VALUES (?, ?, 'team', ?)", u.id, x.id, Date.now()), changes.push(`gave ${x.name}`);
          if (!want && has) run("DELETE FROM user_products WHERE user_id = ? AND product_id = ?", u.id, x.id), changes.push(`took ${x.name}`);
        }
      });
    }
    if (changes.length) log(me.id, `${u.name}: ${changes.join(", ")}`, `#${u.id}`);
    return action === "approve" ? back("members", `${u.name} approved.`) : back("member", changes.length ? "Saved." : "Nothing changed.", `&id=${u.id}`);
  }

  if (action === "report") {
    const r = get("SELECT * FROM reports WHERE id = ? AND closed_at IS NULL", Number(form.id));
    if (!r) return back("reports", "That report was already handled.");
    const hide = form.outcome === "hide";
    tx(() => {
      if (hide) run("UPDATE posts SET hidden = 'team' WHERE id = ? AND hidden IS NULL", r.post_id);
      run("UPDATE reports SET closed_at = ?, closed_by = ?, outcome = ? WHERE post_id = ? AND closed_at IS NULL", Date.now(), me.id, hide ? "hidden" : "kept", r.post_id);
    });
    log(me.id, hide ? "hid a reported post" : "kept a reported post", `#${r.post_id}`);
    return back("reports", hide ? "Post hidden." : "Report closed.");
  }

  if (!manage) return ctx.notFound();

  if (action === "reset-link") {
    const u = get("SELECT * FROM users WHERE id = ?", Number(form.id));
    if (!u || u.role === "owner" || (u.role === "admin" && me.role !== "owner")) return back("members", "You can't make a link for that account.");
    const t = token(32);
    run("DELETE FROM resets WHERE user_id = ?", u.id);
    run("INSERT INTO resets (hash, user_id, expires_at) VALUES (?, ?, ?)", sha(t), u.id, Date.now() + 864e5);
    log(me.id, `made a reset link for ${u.name}`, `#${u.id}`);
    const base = ctx.ORIGIN || `${ctx.req.headers["x-forwarded-proto"] === "https" ? "https" : "http"}://${ctx.req.headers.host}`;
    // Shown once on this page (not in an address, so it stays out of logs), never stored in the clear.
    ctx.out.resetLink = `${base}/account/reset?t=${t}`;
    ctx.url.search = `?tab=member&id=${u.id}`;
    return adminPage(ctx);
  }

  if (action === "codes") {
    const count = Math.max(1, Math.min(200, parseInt(form.count, 10) || 1));
    const uses = form.uses === "" || form.uses == null ? 1 : Math.max(1, Math.min(100000, parseInt(form.uses, 10) || 1));
    const days = parseInt(form.days, 10);
    const product = form.product ? get("SELECT id FROM products WHERE id = ?", Number(form.product)) : null;
    const note = String(form.note || "").slice(0, 100);
    const made = [];
    tx(() => {
      for (let i = 0; i < count; i++) {
        const code = makeCode();
        made.push(code);
        run(
          "INSERT INTO codes (hash, hint, product_id, uses_left, expires_at, note, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          sha(code),
          code.slice(-4),
          product ? product.id : null,
          uses,
          days > 0 ? Date.now() + days * 864e5 : null,
          note,
          Date.now(),
          me.id,
        );
      }
    });
    log(me.id, `made ${count} codes`, note);
    ctx.out.madeCodes = made;
    ctx.url.searchParams.set("tab", "codes");
    ctx.url.searchParams.delete("m");
    return adminPage(ctx);
  }
  if (action === "code-off") {
    run("UPDATE codes SET off = ? WHERE id = ?", form.off === "1" ? 1 : 0, Number(form.id));
    log(me.id, form.off === "1" ? "turned a code off" : "turned a code on", `#${form.id}`);
    return back("codes", "Saved.");
  }

  if (action === "product") {
    const id = Number(form.id) || null;
    if (id && form.remove) {
      const x = get("SELECT name FROM products WHERE id = ?", id);
      run("DELETE FROM products WHERE id = ?", id);
      if (x) log(me.id, `removed access item ${x.name}`);
      return back("access", "Removed.");
    }
    const name = String(form.name || "").trim().slice(0, 60);
    const link = String(form.link || "").trim().slice(0, 300);
    if (!name) return back("access", "Give it a name.");
    if (!linkOk(link)) return back("access", "The link should start with https://, http:// or /.");
    if (id) run("UPDATE products SET name = ?, about = ?, link = ? WHERE id = ?", name, String(form.about || "").slice(0, 200), link, id);
    else run("INSERT INTO products (name, about, link, created_at) VALUES (?, ?, ?, ?)", name, String(form.about || "").slice(0, 200), link, Date.now());
    log(me.id, `${id ? "saved" : "added"} access item ${name}`);
    return back("access", "Saved.");
  }

  if (action === "category") {
    const id = Number(form.id) || null;
    if (id && form.remove) {
      if (get("SELECT 1 FROM threads WHERE category_id = ? LIMIT 1", id)) return back("forum", "Move or hide its topics first.");
      const x = get("SELECT name FROM categories WHERE id = ?", id);
      run("DELETE FROM categories WHERE id = ?", id);
      if (x) log(me.id, `removed category ${x.name}`);
      return back("forum", "Removed.");
    }
    const name = String(form.name || "").trim().slice(0, 60);
    if (!name) return back("forum", "Give the category a name.");
    const read = NEEDS.some(([v]) => v === form.read_need) ? form.read_need : "all";
    const post = POST_NEEDS.some(([v]) => v === form.post_need) ? form.post_need : "members";
    const product = form.product ? get("SELECT id FROM products WHERE id = ?", Number(form.product)) : null;
    if ((read === "product" || post === "product") && !product) return back("forum", "Pick the access item this category needs.");
    const position = Math.max(0, Math.min(999, parseInt(form.position, 10) || 0));
    const about = String(form.about || "").slice(0, 200);
    if (id) run("UPDATE categories SET name = ?, about = ?, position = ?, read_need = ?, post_need = ?, product_id = ? WHERE id = ?", name, about, position, read, post, product ? product.id : null, id);
    else {
      let slug = slugify(name) || "category";
      for (let i = 2; get("SELECT 1 FROM categories WHERE slug = ?", slug); i++) slug = `${slugify(name) || "category"}-${i}`;
      run("INSERT INTO categories (slug, name, about, position, read_need, post_need, product_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", slug, name, about, position, read, post, product ? product.id : null, Date.now());
    }
    log(me.id, `${id ? "saved" : "added"} category ${name}`);
    return back("forum", "Saved.");
  }

  if (action === "settings") {
    const mode = ["open", "approval", "code", "closed"].includes(form.join_mode) ? form.join_mode : "open";
    setSetting("join_mode", mode);
    setSetting("links_after", Math.max(0, Math.min(100, parseInt(form.links_after, 10) || 0)));
    setSetting("forum_on", form.forum_on === "1" ? "1" : "0");
    setSetting("forum_name", String(form.forum_name || "").trim().slice(0, 40) || "Forum");
    if (form.google_clear === "1") {
      setSetting("google_client_id", "");
      setSetting("google_secret", "");
    } else {
      const gid = String(form.google_client_id || "").trim();
      if (gid && !/^[A-Za-z0-9._-]{10,200}$/.test(gid)) return back("settings", "That client ID doesn't look right.");
      setSetting("google_client_id", gid);
      const sec = String(form.google_secret || "").trim();
      if (sec) {
        try {
          setSetting("google_secret", ctx.sealer.seal(sec));
        } catch (e) {
          return back("settings", e.message);
        }
      }
    }
    log(me.id, "changed settings", `joining: ${mode}`);
    return back("settings", "Settings saved.");
  }
  return ctx.notFound();
}
