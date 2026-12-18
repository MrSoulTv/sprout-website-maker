// Getting-started page logic. Talks only to this computer's own server.
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
let state = { step: 1 };

async function api(path, body) {
  const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, ...j };
}

async function save(patch) {
  state = { ...state, ...patch };
  const r = await api("/api/settings", patch).catch(() => null);
  if (r && r.ok) {
    state = r;
    $("#saved").textContent = "Saved.";
  } else $("#saved").textContent = "Couldn't save just now.";
  render();
}

function show(step) {
  $$("[data-panel]").forEach((p) => p.classList.toggle("hidden", Number(p.dataset.panel) !== step));
  $$("#stepList li").forEach((li) => {
    const n = Number(li.dataset.step);
    li.classList.toggle("current", n === step);
    li.classList.toggle("done", n < step);
  });
  if (step === 6) loadPages();
  if (step === 5) loadSite();
}

function render() {
  show(state.step || 1);
  for (const id of ["siteName", "tagline", "language", "domain", "supportLink"]) {
    const el = $("#" + id);
    if (el && state[id] !== undefined && document.activeElement !== el) el.value = state[id];
  }
  $$(".choices[data-field]").forEach((group) => {
    const field = group.dataset.field;
    group.querySelectorAll(".choice").forEach((b) => b.classList.toggle("picked", state[field] === b.dataset.value));
  });
  $("#cfNote").classList.toggle("hidden", state.online !== "cloudflare");
  const link = state.supportLink;
  for (const a of [$("#supportTop"), $("#supportInline")]) {
    a.classList.toggle("hidden", !link);
    if (link) a.href = link;
  }
  renderColors();
  renderDesign();
  renderTemplates();
  const g = $("#guide");
  if (g && document.activeElement !== g) g.value = state.guide || "";
  renderConn();
}

// Site colours (step 3).
function renderColors() {
  const c = state.colors || null;
  $("#cOwn").checked = Boolean(c);
  for (const id of ["#cMain", "#cSecond"]) $(id).disabled = !c;
  if (c?.main) $("#cMain").value = c.main;
  if (c?.second) $("#cSecond").value = c.second;
}
async function saveColors() {
  const colors = $("#cOwn").checked ? { main: $("#cMain").value, second: $("#cSecond").value } : null;
  await save({ colors });
  $("#cResult").textContent = colors ? "Saved. Previews use these colours now, and Finish setup puts them on your site." : "Back to the look's own colours.";
  refreshSample();
}

// Site design (step 3): ready-made sets, then each part on its own.
let designInfo = null;
const designLabels = { font: "Font", corners: "Corners", spacing: "Spacing", width: "Page width", align: "Headlines", hero: "Top of the page", sections: "Sections", mode: "Light or dark" };
function refreshSample() {
  const f = $("#sampleFrame");
  if (f) f.src = "/sample?t=" + Date.now();
  $$("#previews iframe").forEach((fr) => (fr.src = fr.src.replace(/\?.*$/, "") + "?t=" + Date.now()));
}
function renderDesign() {
  if (!designInfo) return;
  const d = state.design || {};
  const box = $("#presets");
  if (!box.childElementCount) {
    for (const [id, p] of Object.entries(designInfo.presets)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "preset";
      b.dataset.preset = id;
      b.textContent = p.name;
      b.addEventListener("click", () => saveDesign({ ...p.design, ...(state.design?.background ? { background: state.design.background } : {}) }, `${p.name} picked.`));
      box.append(b);
    }
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "preset quiet";
    reset.dataset.preset = "";
    reset.textContent = "The look's own design";
    reset.addEventListener("click", () => saveDesign(null, "Back to the look's own design."));
    box.append(reset);
  }
  const same = (a, b) => Object.keys(a).every((k) => a[k] === b[k]);
  box.querySelectorAll(".preset").forEach((b) => {
    const p = designInfo.presets[b.dataset.preset];
    b.classList.toggle("picked", p ? same(p.design, d) : !state.design);
  });
  const grid = $("#designGrid");
  if (!grid.childElementCount) {
    for (const [key, opts] of Object.entries(designInfo.options)) {
      const l = document.createElement("label");
      l.textContent = designLabels[key] || key;
      const sel = document.createElement("select");
      sel.dataset.key = key;
      sel.append(new Option("The look's own", ""));
      for (const [v, name] of Object.entries(opts)) sel.append(new Option(name, v));
      sel.addEventListener("change", () => {
        const next = { ...(state.design || {}) };
        if (sel.value) next[key] = sel.value;
        else delete next[key];
        saveDesign(Object.keys(next).length ? next : null, "Saved.");
      });
      l.append(sel);
      grid.append(l);
    }
  }
  grid.querySelectorAll("select").forEach((sel) => {
    if (document.activeElement !== sel) sel.value = d[sel.dataset.key] || "";
  });
}
async function saveDesign(design, msg) {
  await save({ design });
  $("#dResult").textContent = `${msg} The sample and your previews use it now, and Finish setup puts it on your site.`;
  refreshSample();
}
// Stock templates (step 3): pick one to start the whole site from it.
let templates = { templates: [], current: null };
function renderTemplates() {
  const box = $("#tplList");
  if (!box) return;
  const cur = templates.current?.id || "";
  if (!box.childElementCount) {
    for (const t of templates.templates) {
      const card = document.createElement("div");
      card.className = "tpl";
      card.dataset.id = t.id;
      card.dataset.find = `${t.name} ${t.kind || ""} ${t.blurb} ${t.pages.join(" ")} ${t.words || ""}`.toLowerCase();
      const thumb = document.createElement("div");
      thumb.className = "thumb";
      const fr = document.createElement("iframe");
      fr.loading = "lazy";
      fr.title = `${t.name} template`;
      fr.tabIndex = -1;
      fr.src = `/template/${encodeURIComponent(t.id)}`;
      thumb.append(fr);
      const name = document.createElement("b");
      name.textContent = t.name;
      const about = document.createElement("small");
      about.textContent = `${t.blurb} Pages: ${t.pages.join(", ")}.`;
      const row = document.createElement("div");
      row.className = "row";
      const use = document.createElement("button");
      use.type = "button";
      use.className = "usetpl";
      use.textContent = "Use this template";
      const look = document.createElement("a");
      look.href = `/template/${encodeURIComponent(t.id)}`;
      look.target = "_blank";
      look.rel = "noopener";
      look.textContent = "Look closer";
      row.append(use, look);
      card.append(thumb, name, about, row);
      box.append(card);
    }
  }
  box.querySelectorAll(".tpl").forEach((c) => {
    c.classList.toggle("picked", c.dataset.id === cur);
    const b = c.querySelector(".usetpl");
    if (!b.dataset.confirm) b.textContent = c.dataset.id === cur ? "Start again from this" : "Use this template";
  });
  if (templates.current && !$("#tplResult").textContent) $("#tplResult").textContent = `Your site started from the ${templates.current.name} template.`;
}
async function useTemplate(card, button) {
  // When the site already has pages, the first press asks, the second one starts.
  const pages = await api("/api/pages");
  const have = Array.isArray(pages) ? pages : Object.values(pages).filter((p) => p && p.slug);
  if (have.length && !button.dataset.confirm) {
    button.dataset.confirm = "1";
    button.textContent = "Yes, start from this";
    $("#tplResult").textContent = "Your site already has pages. Pages with the same name get the template's version, and Undo on each page brings yours back. Press again to go ahead.";
    return;
  }
  delete button.dataset.confirm;
  button.disabled = true;
  $("#tplResult").textContent = "Setting up your pages…";
  const r = await api("/api/templates", { id: card.dataset.id });
  button.disabled = false;
  if (!r.ok) {
    $("#tplResult").textContent = r.error || "Couldn't start from that template just now.";
    return;
  }
  $("#tplResult").textContent = `Done. Your site now has the ${r.template.name} pages (${r.pages.map((p) => p.title).join(", ")}) and its look. Swap the marked sample details for your own, or ask the AI to on step 6.`;
  templates.current = { id: r.template.id, name: r.template.name };
  const fresh = await api("/api/settings");
  if (fresh.ok) state = { ...state, ...fresh, step: state.step };
  render();
  refreshSample();
}
// The finder narrows the template list as they type. Every word has to match.
function findTemplates() {
  const words = ($("#tplFind")?.value || "").toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  document.querySelectorAll("#tplList .tpl").forEach((c) => {
    const hit = words.every((w) => c.dataset.find.includes(w));
    c.hidden = !hit;
    if (hit) shown++;
  });
  const none = $("#tplNone");
  if (none) none.hidden = shown > 0;
}
document.addEventListener("input", (e) => {
  if (e.target.id === "tplFind") findTemplates();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest(".tpl .usetpl");
  if (b) useTemplate(b.closest(".tpl"), b);
});
api("/api/templates").then((r) => {
  if (r.ok) {
    templates = r;
    renderTemplates();
    // A link like /?find=gym opens with the finder filled in.
    const want = new URLSearchParams(location.search).get("find");
    if (want && $("#tplFind")) {
      $("#tplFind").value = want.slice(0, 60);
      findTemplates();
    }
  }
});

api("/api/design").then((r) => {
  if (r.ok) {
    designInfo = r;
    renderDesign();
  }
});

// The "AI to use" picker on the prompt box. The main AI is chosen first.
function renderConn() {
  const d = window.sproutConnections?.get() || { items: [], picks: {} };
  const sel = $("#useConn");
  const keep = sel.value || d.picks.main || "";
  sel.innerHTML = "";
  if (!d.items.length) sel.append(new Option("Add an AI in Connections (step 4)", ""));
  for (const c of d.items) sel.append(new Option(`${c.label}${c.model ? " · " + c.model : ""}`, c.id));
  sel.value = [...sel.options].some((o) => o.value === keep) ? keep : d.picks.main || "";
  const c = d.items.find((i) => i.id === sel.value);
  $("#planNote").classList.toggle("hidden", c?.kind !== "chatgpt");
  $("#planManage").href = d.manageUsage || "#";
  $("#compare").disabled = !d.picks.compare;
  showModels();
}
const showModels = window.sproutModelPicker($("#useModel"), () => (window.sproutConnections?.get().items || []).find((i) => i.id === $("#useConn").value), () => window.sproutConnections?.load());
document.addEventListener("sprout-connections", renderConn);
$("#useConn").addEventListener("change", renderConn);

async function loadPages(selectSlug) {
  const pages = await fetch("/api/pages").then((r) => r.json()).catch(() => []);
  const sel = $("#pageSelect");
  const keep = selectSlug ?? sel.value;
  sel.innerHTML = "";
  sel.append(new Option("A new page", ""));
  for (const p of pages.filter((p) => !p.slug.endsWith("-compare"))) sel.append(new Option(`Change: ${p.title}`, p.slug));
  sel.value = [...sel.options].some((o) => o.value === keep) ? keep : "";
  $("#prompt").placeholder = sel.value
    ? "Say what to change, for example: make the heading shorter and add our opening hours"
    : "A home page for my bakery with our opening hours, a photo of the shop and a button to call us";
}

function previewCard(r, title) {
  const box = document.createElement("div");
  box.className = "pv";
  if (r.error) {
    box.innerHTML = `<h3></h3><p class="err"></p>`;
    box.querySelector("h3").textContent = title;
    box.querySelector("p").textContent = r.error;
    return box;
  }
  box.innerHTML = `<div class="pvhead"><b></b><span class="muted"></span><a target="_blank" rel="noopener">Open</a><button type="button" class="undo">Undo</button></div><iframe title="Draft preview" loading="lazy"></iframe>`;
  // ChatGPT could draw the empty picture spots, but on 17 Dec 2026 a ChatGPT plan connection
  // refused picture drawing (only web search and a few tools are allowed). The server sets
  // canDraw once that changes; until then the AI uses drawings and icons instead.
  if (r.canDraw && title === "Main AI") {
    const draw = document.createElement("button");
    draw.type = "button";
    draw.textContent = "Draw pictures";
    draw.title = "ChatGPT draws the empty picture spots on this page (up to 3). Each one uses your ChatGPT plan.";
    box.querySelector(".pvhead").append(draw);
    draw.addEventListener("click", async () => {
      draw.disabled = true;
      draw.textContent = "Drawing…";
      $("#promptResult").textContent = "ChatGPT is drawing the pictures. This can take a minute or two for each one.";
      const d = await api("/api/draw", { slug: r.slug });
      draw.disabled = false;
      draw.textContent = "Draw pictures";
      $("#promptResult").textContent = d.ok
        ? d.made
          ? `ChatGPT drew ${d.made} picture${d.made === 1 ? "" : "s"}.${d.left ? ` ${d.left} more spot${d.left === 1 ? " is" : "s are"} still empty: press again to draw ${d.left === 1 ? "it" : "them"}.` : ""} Undo takes them off.`
          : d.note
        : d.error;
      box.querySelector("iframe").src = r.preview + "?t=" + Date.now();
    });
  }
  box.querySelector("b").textContent = r.title;
  box.querySelector("span").textContent = `${r.by} · ${r.seconds}s${r.tries > 1 ? " · needed a second try" : ""}${r.reviewed ? ` · checked by picture${r.reviewed.fixes?.length ? " and fixed" : ""}` : ""}`;
  box.querySelector("a").href = r.preview;
  box.querySelector("iframe").src = r.preview + "?t=" + Date.now();
  box.querySelector("button.undo").addEventListener("click", async () => {
    const u = await api("/api/undo", { slug: r.slug });
    $("#promptResult").textContent = !u.ok
      ? u.error
      : u.removed
        ? `Took away the new page "${u.title}"${u.look ? ", and the site's look went back too" : ""}. It's kept in Sprout's trash folder in case you want it back.`
        : `Went back one step on "${u.title}"${u.look ? ", and the site's look went back too" : ""}.${u.versions ? ` Undo again to go back further (${u.versions} more).` : ""}`;
    if (u.ok && u.removed) {
      box.remove();
      loadPages();
    }
    if (u.ok && u.look) {
      const fresh = await api("/api/settings");
      if (fresh.ok) state = { ...state, ...fresh, step: state.step };
      renderColors();
      renderDesign();
      refreshSample();
    }
    box.querySelector("iframe").src = r.preview + "?t=" + Date.now();
  });
  return box;
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button, li[data-step]");
  if (!t || t.closest("form") || t.closest(".pv")) return;
  if (t.matches("[data-next]")) save({ step: Math.min(6, (state.step || 1) + 1) });
  else if (t.matches("[data-back]")) save({ step: Math.max(1, (state.step || 1) - 1) });
  else if (t.matches("li[data-step]")) save({ step: Number(t.dataset.step) });
  else if (t.matches(".choices[data-field] .choice")) save({ [t.closest(".choices").dataset.field]: t.dataset.value });
});

for (const id of ["siteName", "tagline", "language", "domain", "supportLink"]) {
  $("#" + id).addEventListener("change", (e) => save({ [id]: e.target.value }));
}

$("#pageSelect").addEventListener("change", () => loadPages());

// The private AI link.
function renderMcp(m) {
  const on = Boolean(m.on);
  $("#mcpOn").classList.toggle("hidden", !on);
  $("#mcpNew").classList.toggle("hidden", !on);
  $("#mcpToggle").textContent = on ? "Turn off the link" : "Turn on the link";
  $("#mcpUrl").value = on ? location.origin + m.path : "";
  $("#mcpWhere").textContent = on
    ? "This address works for AI apps on this computer or your home network. ChatGPT and Claude on the web can't reach it yet; that comes later."
    : "";
}
async function mcpAction(action) {
  renderMcp(await api("/api/mcp", { action }));
}
$("#mcpToggle").addEventListener("click", () => mcpAction($("#mcpToggle").textContent.includes("off") ? "off" : "on"));
$("#mcpNew").addEventListener("click", () => mcpAction("new"));
$("#mcpCopy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("#mcpUrl").value);
    $("#mcpCopy").textContent = "Copied";
  } catch {
    $("#mcpUrl").select();
  }
});
api("/api/mcp").then(renderMcp);

$("#cOwn").addEventListener("change", saveColors);
$("#cMain").addEventListener("change", saveColors);
$("#cSecond").addEventListener("change", saveColors);

$("#guideSave").addEventListener("click", async () => {
  await save({ guide: $("#guide").value });
  $("#guideResult").textContent = "Saved. The AI uses these notes for every page.";
});

// An AI's look suggestion (colours and/or design) waits here until the owner picks it.
let suggested = null;
function showSuggestion(m) {
  suggested = m && (m.colors || m.design) ? { colors: m.colors || null, design: m.design || null } : null;
  $("#colorSuggest").classList.toggle("hidden", !suggested);
  if (!suggested) return;
  const t = $("#colorSuggestText");
  t.textContent = "Suggested look:";
  for (const v of [suggested.colors?.main, suggested.colors?.second].filter(Boolean)) {
    const d = document.createElement("span");
    d.className = "swatchdot";
    d.style.background = v;
    d.title = v;
    t.append(d);
  }
  if (suggested.design && designInfo) {
    const words = Object.entries(suggested.design)
      .map(([k, v]) => designInfo.options[k]?.[v])
      .filter(Boolean)
      .join(", ");
    if (words) t.append(" " + words.toLowerCase());
  }
  $("#colorSuggestPreview").href = m.previewColors || m.preview;
}
$("#colorSuggestUse").addEventListener("click", async () => {
  if (!suggested) return;
  const patch = {};
  if (suggested.colors) {
    const cur = state.colors || {};
    patch.colors = { main: suggested.colors.main || cur.main || $("#cMain").value, second: suggested.colors.second || cur.second || $("#cSecond").value };
  }
  if (suggested.design) patch.design = { ...(state.design || {}), ...suggested.design };
  await save(patch);
  $("#colorSuggest").classList.add("hidden");
  $("#promptResult").textContent = "Look saved. Previews use it now, and Finish setup puts it on your site.";
  refreshSample();
});

// Idea buttons fill the prompt box, so nobody has to start from a blank box.
$$("#ideas .idea").forEach((b) =>
  b.addEventListener("click", () => {
    const sel = $("#pageSelect");
    if (b.dataset.new) sel.value = "";
    // A change of look needs a page to show it on; the first page will do.
    if (b.dataset.look && !sel.value && sel.options.length > 1) sel.value = sel.options[1].value;
    const box = $("#prompt");
    box.value = b.dataset.text + (b.dataset.look ? "" : " ");
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
    if (b.dataset.look) $("#promptResult").textContent = "Say how you'd like it to feel, for example: warm and friendly, rounded corners and lots of space. The whole site changes, and step 3 can change it back.";
  }),
);

$("#sendPrompt").addEventListener("click", async () => {
  const prompt = $("#prompt").value;
  const slug = $("#pageSelect").value || undefined;
  const btn = $("#sendPrompt");
  btn.disabled = true;
  $("#promptResult").textContent = "Making your draft. A model on this computer can take a minute…";
  const r = await api("/api/prompt", { prompt, slug, use: $("#useConn").value, compare: $("#compare").checked });
  window.sproutConnections?.load();
  btn.disabled = false;
  if (r.main?.usageLimit) {
    $("#promptResult").innerHTML = "";
    const a = document.createElement("a");
    a.href = window.sproutConnections?.get().manageUsage || "#";
    a.target = "_blank";
    a.rel = "noopener";
    a.className = "primary btnish";
    a.textContent = "Manage usage";
    $("#promptResult").append("Usage limit reached. Review your plan or this app's limit in ChatGPT settings. ", a);
    return;
  }
  if (r.error && !r.main) {
    $("#promptResult").textContent = r.error;
    return;
  }
  const m = r.main || {};
  $("#promptResult").textContent = m.error
    ? "That didn't work this time."
    : m.unchanged
      ? m.note
      : `Draft ready: "${m.title}". It's not published.${m.note ? " " + m.note : ""}`;
  showSuggestion(m.error ? null : m);
  if (m.colorsApplied || m.designApplied) {
    const fresh = await api("/api/settings");
    if (fresh.ok) state = { ...state, ...fresh, step: state.step };
    renderColors();
    renderDesign();
    refreshSample();
  }
  const pv = $("#previews");
  pv.innerHTML = "";
  pv.append(previewCard(r.main, "Main AI"));
  // A request for a new page and a change to the page they were on shows both.
  if (r.main?.also && !r.main.also.unchanged) pv.append(previewCard(r.main.also, "Also changed"));
  if (r.compare) pv.append(previewCard(r.compare, "Second AI"));
  pv.classList.toggle("two", Boolean(r.compare || (r.main?.also && !r.main.also.unchanged)));
  if (r.main?.slug) {
    $("#prompt").value = "";
    loadPages(r.main.slug);
  }
});

// The real site (Docker on this computer).
let siteTimer = null;
function renderSite(s) {
  const j = s.job || {};
  let text;
  const cfJob = /Cloudflare|Connect/.test(j.step || "");
  if (j.state === "running") text = (j.step || "Working") + "…";
  else if (j.state === "failed" && !cfJob) text = j.error;
  else if (s.running)
    text = s.owner
      ? `Your site is running. Editor sign-in: ${s.owner.email}.`
      : "Your site is running. Pages can take a minute to appear the first time. Make your editor sign-in below.";
  else text = s.made ? "Your site is stopped." : "Not started yet. The first start takes a few minutes.";
  // No Docker, or not the site's parts: the full site can't start here yet.
  const r = s.ready || {};
  const cantStart = !s.running && j.state !== "running" && (r.docker === false || (r.missing || []).length > 0);
  if (cantStart)
    text = r.docker === false
      ? "The full site with its own editor needs Docker, and this computer doesn't have it running. You don't need it to make a site: in step 6, Download my site gives you every page as plain web pages to put on any free host."
      : "The full site with its own editor isn't part of this test version yet. In step 6, Download my site gives you every page as plain web pages to put on any free host.";
  $("#siteState").textContent = text;
  $("#siteStart").classList.toggle("hidden", Boolean(s.running) || j.state === "running" || cantStart);
  $("#siteStop").classList.toggle("hidden", !s.running);
  for (const [id, href] of [["#siteOpen", s.url], ["#siteAdmin", s.admin]]) {
    const a = $(id);
    if (href) a.href = href;
    a.classList.toggle("hidden", !s.running);
  }
  $("#ownerForm").classList.toggle("hidden", !s.running);
  const showMembers = Boolean(s.running && s.owner && s.members);
  $("#membersBox").classList.toggle("hidden", !showMembers);
  if (showMembers && !membersLoaded) loadMembers(s);
  const onl = s.online;
  if (cfJob && j.state !== "idle")
    $("#cfResult").textContent = j.state === "running" ? (j.step || "Connecting") + "…" : j.state === "failed" ? j.error : `Connected as ${onl ? onl.hostname : "your address"}. Now add the route in Cloudflare (step 5), then choose Check.`;
  $("#cfConnect").textContent = onl ? "Connect again" : "Connect";
  for (const id of ["#cfCheck", "#cfOff"]) $(id).classList.toggle("hidden", !onl);
  $("#cfOpen").classList.toggle("hidden", !onl);
  if (onl) {
    $("#cfOpen").href = onl.url;
    if (!$("#cfHost").value) $("#cfHost").value = onl.hostname;
    if (!$("#cfResult").textContent)
      $("#cfResult").textContent = onl.tunnel === "running" ? `Connected as ${onl.hostname}. Choose Check to see it from the internet.` : `Set up for ${onl.hostname}, but the connection isn't running. Start your site.`;
  }
  if (s.owner && !$("#oEmail").value) $("#oEmail").value = s.owner.email;
  $("#ownerSave").textContent = s.owner ? "Change password" : "Save sign-in";
  clearTimeout(siteTimer);
  if (j.state === "running") siteTimer = setTimeout(loadSite, 3000);
}
// Members and forum on the started site.
let membersLoaded = false;
async function loadMembers(s) {
  membersLoaded = true;
  const base = (s.online ? s.online.url : s.url).replace(/\/$/, "");
  $("#mManage").href = base + "/account/admin/";
  $("#mForumLink").href = base + "/forum/";
  const m = await api("/api/site", { action: "members" });
  if (!m.ok) {
    membersLoaded = false;
    return ($("#membersState").textContent = m.error || "Couldn't reach the members' area yet.");
  }
  $("#mJoin").value = m.join_mode;
  $("#mForum").checked = m.forum_on;
  const n = (x, one, many) => `${x} ${x === 1 ? one : many}`;
  if (!m.owner) return ($("#membersState").textContent = "Save your editor sign-in again above, so you can open Manage with it.");
  $("#membersState").textContent =
    `${n(m.accounts, "account", "accounts")}, ${n(m.topics, "forum topic", "forum topics")}.` +
    (m.waiting ? ` ${n(m.waiting, "person is", "people are")} waiting for approval.` : "") +
    (m.reports ? ` ${n(m.reports, "report needs", "reports need")} a look.` : "");
}
$("#membersBox").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#membersState").textContent = "Saving…";
  const r = await api("/api/site", { action: "members-save", join_mode: $("#mJoin").value, forum_on: $("#mForum").checked });
  membersLoaded = false;
  if (!r.ok) return ($("#membersState").textContent = r.error || "That didn't work.");
  loadSite();
});
async function loadSite() {
  renderSite(await api("/api/site"));
}
$("#siteStart").addEventListener("click", async () => {
  $("#siteStart").disabled = true;
  renderSite(await api("/api/site", { action: "start" }));
  $("#siteStart").disabled = false;
});
$("#siteStop").addEventListener("click", async () => {
  $("#siteState").textContent = "Stopping…";
  renderSite(await api("/api/site", { action: "stop" }));
});
$("#ownerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("#oPass").value !== $("#oPass2").value) return ($("#ownerResult").textContent = "The two passwords don't match.");
  $("#ownerResult").textContent = "Saving…";
  const r = await api("/api/site", { action: "owner", email: $("#oEmail").value, password: $("#oPass").value });
  $("#oPass").value = "";
  $("#oPass2").value = "";
  $("#ownerResult").textContent = r.ok
    ? (r.made ? "Sign-in made. Use it on the editor's sign-in page" : "Password changed for the editor") +
      (r.members ? " and on your site's Manage page." : ". The members' area isn't running yet, so save this again once it is.")
    : r.error;
  loadSite();
});

$("#cfForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#cfResult").textContent = "Connecting…";
  const r = await api("/api/site", { action: "online", token: $("#cfToken").value, hostname: $("#cfHost").value });
  if (r.error) return ($("#cfResult").textContent = r.error);
  $("#cfToken").value = "";
  $("#cfResult").textContent = "Connecting. When it's done, add the route in Cloudflare (step 5), then choose Check.";
  save({ domain: $("#cfHost").value.trim().toLowerCase().replace(/^www\./, "") });
  renderSite(r);
});
$("#cfCheck").addEventListener("click", async () => {
  $("#cfResult").textContent = "Checking from the internet…";
  const r = await api("/api/site", { action: "check" });
  $("#cfResult").textContent = r.text || r.error;
});
$("#cfOff").addEventListener("click", async () => {
  $("#cfResult").textContent = "Disconnecting…";
  const r = await api("/api/site", { action: "offline" });
  $("#cfResult").textContent = r.error || "Disconnected. Your site is only on this computer again. You can delete the tunnel in Cloudflare if you like.";
  if (!r.error) renderSite(r);
});

$("#finish").addEventListener("click", async () => {
  const btn = $("#finish");
  btn.disabled = true;
  await save({ guide: $("#guide").value, done: true });
  const out = $("#finishResult");
  out.textContent = "Putting your choices on your site…";
  const r = await api("/api/site", { action: "apply" });
  btn.disabled = false;
  if (!r.ok) {
    out.textContent = r.error || "That didn't work just now. Try again in a minute.";
    return;
  }
  out.textContent = "Done. Your site now has your name, tagline and colours (pages take a minute to rebuild). Your new pages are still drafts: open Edit pages to check them and press Publish. ";
  const edit = document.createElement("a");
  edit.href = "/edit/";
  edit.className = "primary btnish";
  edit.textContent = "Edit pages";
  const open = document.createElement("a");
  open.href = r.url;
  open.target = "_blank";
  open.rel = "noopener";
  open.textContent = "Open my site";
  out.append(edit, " ", open);
});

fetch("/api/settings")
  .then((r) => r.json())
  .then((s) => {
    state = { step: 1, ...s };
    render();
    window.sproutConnections?.load();
  });

// Download my site: every page as plain web pages in one zip.
$("#downloadSite")?.addEventListener("click", async () => {
  const out = $("#downloadResult");
  out.textContent = "Making the zip...";
  try {
    const r = await fetch("/api/export");
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      out.textContent = j.error || "Sprout couldn't make the zip. Try again.";
      return;
    }
    const name = (/filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "") || [])[1] || "my-site.zip";
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    out.textContent = `Downloaded ${name}. Unzip it and open HOW-TO-PUT-IT-ONLINE.txt.`;
  } catch {
    out.textContent = "Sprout couldn't make the zip. Is Sprout still running?";
  }
});
