// The simple editor: click words to change them, a short block list, the AI
// prompt box, and one Publish button. Talks only to this computer's server.
// Page text is only ever set with textContent, never as HTML.
const $ = (s) => document.querySelector(s);
let page = null; // { slug, title, blocks, state, site }
let siteUrl = "";
let saveTimer = null;
let saving = Promise.resolve();

async function api(path, body) {
  const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, ...j };
}

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.className = v;
    else n.setAttribute(k, v);
  }
  for (const k of kids) if (k) n.append(k);
  return n;
};

const STATE = {
  live: ["live", "Live"],
  changed: ["changed", "Changes not live yet"],
  new: ["", "Not on your site yet"],
};
const KIND = {
  Hero: "Big heading", Text: "Text", Cards: "Cards", Stats: "Big numbers", Banner: "Call to action", Image: "Photo", Button: "Button", Divider: "Line",
  Menu: "Menu or price list", FAQ: "Questions and answers", Quotes: "Reviews", Hours: "Opening hours", Team: "People", Products: "Things for sale", Events: "Dates and events", Logos: "Logos or names", Contact: "Contact details",
};

// List blocks: each item's fields as [key, placeholder, one-line?], the most items, and the words on the add button.
const LISTS = {
  Menu: { fields: [["group", "Small heading, like Coffee (optional)", 1], ["name", "Dish or service", 1], ["price", "$12", 1], ["note", "A short note (optional)", 0]], max: 30, add: "Add an item", blank: { name: "", price: "" } },
  FAQ: { fields: [["q", "A question people ask", 1], ["a", "The answer", 0]], max: 12, add: "Add a question", blank: { q: "", a: "" } },
  Quotes: { fields: [["quote", "What they said", 0], ["name", "Who said it", 1], ["role", "Regular, client, etc. (optional)", 1]], max: 6, add: "Add a review", blank: { quote: "", name: "" } },
  Hours: { fields: [["day", "Mon to Fri", 1], ["time", "9 am to 5 pm", 1]], max: 10, add: "Add a row", blank: { day: "", time: "" } },
  Team: { fields: [["name", "Name", 1], ["role", "Role", 1], ["body", "A line about them (optional)", 0]], max: 8, add: "Add a person", blank: { name: "", role: "" } },
  Products: { fields: [["name", "Name", 1], ["price", "$24", 1], ["body", "A line about it", 0], ["label", "Button words, like Buy (optional)", 1], ["href", "Where it goes", 1]], max: 9, add: "Add a thing for sale", blank: { name: "", price: "" } },
  Events: { fields: [["date", "Sat 14 Feb", 1], ["title", "What's on", 1], ["place", "Where and when (optional)", 1], ["body", "A line about it (optional)", 0], ["label", "Button words, like Tickets (optional)", 1], ["href", "Where it goes", 1]], max: 12, add: "Add a date", blank: { date: "", title: "" } },
  Logos: { fields: [["name", "Name", 1]], max: 10, add: "Add a name", blank: { name: "" } },
};

// ---------- the page list ----------
async function loadList() {
  const r = await api("/api/edit", { action: "list" });
  const sp = $("#sitePages");
  sp.replaceChildren();
  const linked = new Map((r.drafts || []).filter((d) => d.site?.id).map((d) => [d.site.id, d]));
  if (r.site?.ok) {
    $("#siteMsg").textContent = r.site.pages.length ? "" : "Your site has no pages yet.";
    for (const p of r.site.pages) {
      const mine = linked.get(p.id);
      const pill = mine && page?.slug === mine.slug ? page.state : mine?.state === "changed" ? "changed" : p.status === "published" ? "live" : "changed";
      sp.append(
        el("li", {}, el("button", {
          type: "button",
          class: mine && page?.slug === mine.slug ? "on" : "",
          onclick: () => openSite(p.id),
        }, el("span", { class: "t", text: p.title }), el("span", { class: "pill " + pill, text: pill === "live" ? "Live" : pill === "changed" && p.status === "published" ? "Changed" : "Draft" }))),
      );
    }
  } else {
    $("#siteMsg").textContent = r.site?.error || "Start your site on step 5 to change its pages here.";
  }
  const dl = $("#drafts");
  dl.replaceChildren();
  const loose = (r.drafts || []).filter((d) => !d.site?.id);
  if (!loose.length) dl.append(el("li", { class: "muted", text: "None yet." }));
  for (const d of loose)
    dl.append(el("li", {}, el("button", { type: "button", class: page?.slug === d.slug ? "on" : "", onclick: () => openDraft(d.slug) }, el("span", { class: "t", text: d.title }), el("span", { class: "pill", text: "Draft" }))));
}

async function openSite(id) {
  await flush();
  setMsg("Opening…");
  const r = await api("/api/edit", { action: "open", id });
  if (!r.ok) return setMsg(r.error || "That didn't open.");
  show(r);
}
async function openDraft(slug) {
  await flush();
  const r = await api("/api/edit", { action: "get", slug });
  if (!r.ok) return setMsg(r.error || "That didn't open.");
  show(r);
}

// ---------- showing a page ----------
function show(p) {
  page = p;
  history.replaceState(null, "", "#" + encodeURIComponent(p.slug));
  $("#empty").classList.add("hidden");
  $("#editor").classList.remove("hidden");
  $("#bar").classList.remove("hidden");
  $("#pubMsg").classList.add("hidden");
  $("#title").textContent = p.title;
  $("#preview").href = "/preview/" + encodeURIComponent(p.slug);
  showState();
  renderBlocks();
  setMsg(p.versions ? "Saved. Undo goes back one change." : "Saved.");
  loadList();
}

function showState() {
  const [cls, words] = STATE[page.state] || STATE.new;
  const st = $("#state");
  st.className = "state " + cls;
  st.textContent = words;
  const addr = "/" + (page.site?.slug || page.slug) + "/";
  $("#addr").textContent = page.site ? `Address on your site: ${addr}` : `Will go at ${addr} when you publish`;
}

function editable(tag, cls, value, ph, onChange) {
  const n = el(tag, { class: cls, contenteditable: "plaintext-only", spellcheck: "true", "data-ph": ph });
  n.textContent = value || "";
  n.addEventListener("input", () => onChange(n.innerText.replace(/\n$/, "")));
  // Enter in a one-line field moves on instead of adding a line.
  if (tag !== "div") n.addEventListener("keydown", (e) => e.key === "Enter" && (e.preventDefault(), n.blur()));
  return n;
}
function input(label, value, ph, onChange) {
  const i = el("input", { value: value || "", placeholder: ph });
  i.addEventListener("input", () => onChange(i.value));
  return el("label", { text: label }, i);
}

function renderBlocks() {
  const wrap = $("#blocks");
  wrap.replaceChildren();
  page.blocks.forEach((b, i) => wrap.append(renderBlock(b, i)));
}

function renderBlock(b, i) {
  const set = (k) => (v) => {
    b[k] = v;
    changed();
  };
  const box = el("section", { class: `blk st-${b.style || "plain"}` });
  const style = el("select", { "aria-label": "Block look" });
  for (const [v, t] of [["plain", "Plain"], ["panel", "Panel"], ["accent", "Accent"]]) style.append(el("option", { value: v, text: t }));
  style.value = b.style || "plain";
  style.addEventListener("change", () => {
    b.style = style.value;
    box.className = `blk st-${b.style}`;
    changed();
  });
  const tools = el(
    "div",
    { class: "tools" },
    b.type === "Divider" ? null : style,
    el("button", { type: "button", title: "Move up", "aria-label": "Move up", text: "↑", onclick: () => move(i, -1) }),
    el("button", { type: "button", title: "Move down", "aria-label": "Move down", text: "↓", onclick: () => move(i, 1) }),
    el("button", { type: "button", title: "Remove this block", "aria-label": "Remove this block", text: "Remove", onclick: () => removeBlock(i) }),
  );
  box.append(tools, el("div", { class: "kind", text: KIND[b.type] || b.type }));

  if (b.type === "Hero") {
    box.append(
      editable("p", "f-eyebrow", b.eyebrow, "Small words above (optional)", set("eyebrow")),
      editable("h2", "f-htitle", b.title, "Big heading", set("title")),
      editable("div", "f-body", b.body, "A sentence or two under it", set("body")),
      el("div", { class: "inrow" }, input("Button words (optional)", b.label, "Book now", set("label")), input("Where it goes", b.href, "/contact/ or https://…", set("href"))),
    );
  } else if (b.type === "Stats") {
    b.items = b.items || [];
    const grid = el("div", { class: "cards" });
    b.items.forEach((it, j) => {
      grid.append(
        el(
          "div",
          { class: "cardit" },
          el("button", { type: "button", class: "x", title: "Remove this number", "aria-label": "Remove this number", text: "×", onclick: () => (b.items.splice(j, 1), changed(), renderBlocks()) }),
          editable("h4", "f-title", it.value, "A number, like 120+", (v) => ((it.value = v), changed())),
          editable("div", "f-body", it.label, "What it counts", (v) => ((it.label = v), changed())),
        ),
      );
    });
    box.append(
      editable("h3", "f-title", b.title, "Heading (optional)", set("title")),
      grid,
      b.items.length < 4 ? el("button", { type: "button", class: "addcard", text: "Add a number", onclick: () => (b.items.push({ value: "", label: "" }), changed(), renderBlocks()) }) : "",
    );
  } else if (b.type === "Banner") {
    box.append(
      editable("h3", "f-title", b.title, "Heading", set("title")),
      editable("div", "f-body", b.body, "A sentence that gets people moving", set("body")),
      el("div", { class: "inrow" }, input("Words on the button", b.label, "Book now", set("label")), input("Where it goes", b.href, "/contact/ or https://…", set("href"))),
    );
  } else if (b.type === "Text") {
    box.append(editable("h3", "f-title", b.title, "Heading (optional)", set("title")), editable("div", "f-body", b.body, "Type your text here", set("body")));
  } else if (b.type === "Cards") {
    b.items = b.items || [];
    const grid = el("div", { class: "cards" });
    b.items.forEach((it, j) => {
      grid.append(
        el(
          "div",
          { class: "cardit" },
          el("button", { type: "button", class: "x", title: "Remove this card", "aria-label": "Remove this card", text: "×", onclick: () => (b.items.splice(j, 1), changed(), renderBlocks()) }),
          editable("h4", "f-title", it.title, "Card title", (v) => ((it.title = v), changed())),
          editable("div", "f-body", it.body, "A line or two", (v) => ((it.body = v), changed())),
        ),
      );
    });
    box.append(
      editable("h3", "f-title", b.title, "Heading (optional)", set("title")),
      grid,
      b.items.length < 6 ? el("button", { type: "button", class: "addcard", text: "Add a card", onclick: () => (b.items.push({ title: "", body: "" }), changed(), renderBlocks()) }) : "",
    );
  } else if (b.type === "Button") {
    const prev = el("span", { class: "btnprev", text: b.label || "Button" });
    box.append(
      el(
        "div",
        { class: "inrow" },
        input("Words on the button", b.label, "Call us", (v) => ((b.label = v), (prev.textContent = v || "Button"), changed())),
        input("Where it goes", b.href, "/contact/ or https://…", set("href")),
      ),
      prev,
    );
  } else if (b.type === "Image") {
    box.append(
      el(
        "div",
        { class: "inrow" },
        input("Photo address", b.src, "/api/media/file/shop.jpg", set("src")),
        input("What it shows (for people who can't see it)", b.alt, "The shop front on a sunny morning", set("alt")),
      ),
      input("Caption (optional)", b.caption, "", set("caption")),
      el("div", { class: "ph", text: b.src ? "Photo: " + b.src : "Upload a photo in your site's editor under Media, then paste its address here." }),
    );
  } else if (b.type === "Divider") {
    box.append(el("hr", { class: "line" }));
  } else if (LISTS[b.type]) {
    const spec = LISTS[b.type];
    b.items = b.items || [];
    const grid = el("div", { class: "cards" });
    b.items.forEach((it, j) => {
      grid.append(
        el(
          "div",
          { class: "cardit" },
          el("button", { type: "button", class: "x", title: "Remove", "aria-label": "Remove", text: "×", onclick: () => (b.items.splice(j, 1), changed(), renderBlocks()) }),
          ...spec.fields.map(([k, ph, line]) => editable(line ? "h4" : "div", line ? "f-title" : "f-body", it[k], ph, (v) => ((it[k] = v), changed()))),
        ),
      );
    });
    box.append(
      ...[
        b.type === "Logos" || b.type === "Quotes" ? editable("h3", "f-title", b.title, "Heading (optional)", set("title")) : editable("h3", "f-title", b.title, "Heading", set("title")),
        "body" in (NEW[b.type]?.() || {}) ? editable("div", "f-body", b.body, "A short note (optional)", set("body")) : null,
        grid,
        b.items.length < spec.max ? el("button", { type: "button", class: "addcard", text: spec.add, onclick: () => (b.items.push({ ...spec.blank }), changed(), renderBlocks()) }) : null,
      ].filter(Boolean),
    );
  } else if (b.type === "Contact") {
    box.append(
      editable("h3", "f-title", b.title, "Heading, like Get in touch", set("title")),
      editable("div", "f-body", b.body, "A sentence or two (optional)", set("body")),
      el("div", { class: "inrow" }, input("Phone", b.phone, "(07) 5555 0123", set("phone")), input("Email", b.email, "hello@example.com", set("email"))),
      el("div", { class: "inrow" }, input("Address", b.address, "12 Example St, Suburb", set("address")), input("Hours (one line)", b.hours, "Every day from 7 am", set("hours"))),
      el("div", { class: "inrow" }, input("Button words (optional)", b.label, "Get directions", set("label")), input("Where it goes", b.href, "https://…", set("href"))),
    );
  }
  return box;
}

const NEW = {
  Hero: () => ({ type: "Hero", eyebrow: "", title: "", body: "", style: "plain" }),
  Text: () => ({ type: "Text", title: "", body: "", style: "plain" }),
  Cards: () => ({ type: "Cards", title: "", items: [{ title: "", body: "" }, { title: "", body: "" }, { title: "", body: "" }], style: "plain" }),
  Image: () => ({ type: "Image", src: "", alt: "", caption: "", style: "plain" }),
  Button: () => ({ type: "Button", label: "", href: "", style: "plain" }),
  Divider: () => ({ type: "Divider", style: "plain" }),
  Menu: () => ({ type: "Menu", title: "", body: "", items: [{ name: "", price: "" }, { name: "", price: "" }, { name: "", price: "" }], style: "plain" }),
  FAQ: () => ({ type: "FAQ", title: "Questions", items: [{ q: "", a: "" }, { q: "", a: "" }], style: "plain" }),
  Quotes: () => ({ type: "Quotes", title: "", items: [{ quote: "", name: "" }, { quote: "", name: "" }], style: "plain" }),
  Hours: () => ({ type: "Hours", title: "Opening hours", body: "", items: [{ day: "Mon to Fri", time: "" }, { day: "Saturday", time: "" }, { day: "Sunday", time: "" }], style: "plain" }),
  Team: () => ({ type: "Team", title: "", items: [{ name: "", role: "" }, { name: "", role: "" }], style: "plain" }),
  Products: () => ({ type: "Products", title: "", items: [{ name: "", price: "" }, { name: "", price: "" }, { name: "", price: "" }], style: "plain" }),
  Events: () => ({ type: "Events", title: "", items: [{ date: "", title: "" }, { date: "", title: "" }], style: "plain" }),
  Logos: () => ({ type: "Logos", title: "", items: [{ name: "" }, { name: "" }, { name: "" }], style: "plain" }),
  Contact: () => ({ type: "Contact", title: "Get in touch", body: "", phone: "", email: "", address: "", hours: "", label: "", href: "", style: "panel" }),
};

function addBlock(type) {
  if (page.blocks.length >= 16) return setMsg("A page holds up to 16 blocks.");
  page.blocks.push(NEW[type]());
  renderBlocks();
  changed();
  const last = $("#blocks").lastElementChild;
  last?.scrollIntoView({ behavior: "smooth", block: "center" });
  last?.querySelector("[contenteditable], input")?.focus();
}
function move(i, d) {
  const j = i + d;
  if (j < 0 || j >= page.blocks.length) return;
  [page.blocks[i], page.blocks[j]] = [page.blocks[j], page.blocks[i]];
  renderBlocks();
  changed();
}
function removeBlock(i) {
  if (page.blocks.length <= 1) return setMsg("A page needs at least one block.");
  page.blocks.splice(i, 1);
  renderBlocks();
  changed();
  setMsg("Block removed. Undo brings it back.");
}

// ---------- saving ----------
function setMsg(t) {
  $("#saved").textContent = t;
}
function changed() {
  setMsg("Saving…");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 900);
}
function save() {
  saveTimer = null;
  const snap = { action: "save", slug: page.slug, title: $("#title").innerText.trim() || "New page", blocks: page.blocks };
  saving = saving.then(async () => {
    const r = await api("/api/edit", snap);
    if (!r.ok) return setMsg(r.error || "Couldn't save. Your changes are still on this screen.");
    page.state = r.state;
    page.versions = r.versions;
    showState();
    setMsg("Saved.");
  });
  return saving;
}
async function flush() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    await save();
  } else await saving;
}

$("#title").addEventListener("input", changed);
$("#title").addEventListener("keydown", (e) => e.key === "Enter" && (e.preventDefault(), e.target.blur()));
document.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => addBlock(b.dataset.add)));

$("#undo").addEventListener("click", async () => {
  await flush();
  const r = await api("/api/undo", { slug: page.slug });
  if (!r.ok) return setMsg(r.error || "Nothing to undo.");
  await openDraft(page.slug);
  // The site's look may have gone back too, so reload Sprout's stylesheet.
  document.querySelectorAll('link[href*="colors.css"]').forEach((l) => (l.href = l.href.replace(/([?&])t=\d+/, "").replace(/\?$/, "") + (l.href.includes("?") ? "&" : "?") + "t=" + Date.now()));
  setMsg(r.look ? "Went back one change, and the site's look went back too." : "Went back one change.");
});

$("#newPage").addEventListener("click", async () => {
  await flush().catch(() => {});
  const r = await api("/api/edit", { action: "new", title: "New page" });
  if (!r.ok) return setMsg(r.error || "Couldn't make a page.");
  show(r);
  const t = $("#title");
  t.focus();
  getSelection().selectAllChildren(t);
});

// ---------- the AI ----------
$("#askForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const prompt = $("#ask").value.trim();
  if (!prompt) return;
  await flush();
  const btn = $("#askBtn");
  btn.disabled = true;
  $("#askMsg").textContent = "The AI is working on it. This can take a minute.";
  const r = await api("/api/prompt", { prompt, slug: page.slug, use: $("#askUse").value });
  loadConns();
  btn.disabled = false;
  if (r.main?.usageLimit) {
    $("#askMsg").replaceChildren("Usage limit reached. Review your plan or this app's limit in ChatGPT settings. ", el("a", { href: conns.manageUsage || "#", target: "_blank", rel: "noopener", text: "Manage usage" }));
    return;
  }
  if (!r.ok || r.main?.error) {
    $("#askMsg").textContent = r.main?.error || r.error || "The AI didn't answer.";
    return;
  }
  $("#ask").value = "";
  $("#askMsg").textContent = r.main.unchanged
    ? r.main.note
    : `Done in ${r.main.seconds} seconds by ${r.main.by}. Check it over; Undo puts it back.${r.main.note ? " " + r.main.note : ""}${r.main.colors ? " Colours apply to the whole site: use them on step 3 of the getting-started page." : ""}${r.main.colorsApplied || r.main.designApplied ? " Press Publish, then Finish setup on the getting-started page, to see the new look on your live site." : ""}${r.main.design ? " The suggested design is only used if you pick it on step 3 of the getting-started page." : ""}`;
  await openDraft(page.slug);
});

// ---------- which AI ----------
// Picks from the site's Connections (added on the getting-started page). Keys never reach this page.
let conns = { items: [], picks: {} };
async function loadConns() {
  conns = await api("/api/connections").catch(() => conns);
  const sel = $("#askUse");
  const keep = sel.value || conns.picks?.main || "";
  sel.replaceChildren();
  if (!conns.items?.length) sel.append(new Option("Add an AI in Connections first", ""));
  for (const c of conns.items || []) sel.append(new Option(`${c.label}${c.model ? " · " + c.model : ""}`, c.id));
  sel.value = [...sel.options].some((o) => o.value === keep) ? keep : conns.picks?.main || "";
  const c = (conns.items || []).find((i) => i.id === sel.value);
  $("#askPlan").classList.toggle("hidden", c?.kind !== "chatgpt");
  $("#askManage").href = conns.manageUsage || "#";
  showAskModels();
}
const showAskModels = window.sproutModelPicker($("#askModel"), () => (conns.items || []).find((i) => i.id === $("#askUse").value), () => loadConns());
$("#askUse").addEventListener("change", () => loadConns());

// ---------- publishing ----------
$("#publish").addEventListener("click", async () => {
  await flush();
  const btn = $("#publish");
  btn.disabled = true;
  setMsg("Publishing…");
  const r = await api("/api/edit", { action: "publish", slug: page.slug });
  btn.disabled = false;
  const box = $("#pubMsg");
  box.replaceChildren();
  box.classList.remove("hidden");
  if (!r.ok) {
    box.append(el("p", { text: r.error || "That didn't publish." }));
    setMsg("Not published.");
    return;
  }
  page = { ...page, ...r };
  showState();
  setMsg("Published.");
  const link = siteUrl ? el("a", { href: siteUrl.replace(/\/$/, "") + r.url, target: "_blank", rel: "noopener", text: "See it on your site" }) : null;
  box.append(el("p", {}, "It's live. Your site updates in about a minute. ", link));
  if (r.notes?.length) {
    const ul = el("ul");
    for (const n of r.notes) ul.append(el("li", { text: n }));
    box.append(el("p", { class: "muted small", text: "A few things look a little different on the site:" }), ul);
  }
  box.append(el("button", { type: "button", text: "Close", onclick: () => box.classList.add("hidden") }));
  loadList();
});

window.addEventListener("beforeunload", (e) => {
  if (saveTimer) {
    save();
    e.preventDefault();
  }
});

// ---------- start ----------
(async () => {
  const st = await api("/api/site").catch(() => ({}));
  siteUrl = st.online?.url || st.url || "";
  if (st.running && siteUrl) {
    $("#siteLink").href = siteUrl;
    $("#siteLink").classList.remove("hidden");
  }
  await loadList();
  loadConns();
  const want = decodeURIComponent(location.hash.slice(1));
  if (want) openDraft(want);
})();
