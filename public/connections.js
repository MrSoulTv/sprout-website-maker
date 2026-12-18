// Connections: the AIs this site may use. Keys and sign-ins are locked on the
// server and never come back to this page; it only sees names, models and usage.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  let data = { kinds: {}, items: [], picks: {} };
  let adding = "";
  let waiting = null; // a ChatGPT sign-in in progress: { id, timer }
  const GROUPS = [
    ["free", "Free cloud options (you get your own free key, no card)"],
    ["signin", "Free with an account, no key (runs in your browser)"],
    ["local", "On this computer (free, private, no limits)"],
    ["plan", "Your ChatGPT plan"],
    ["key", "With your own key (trial credits or paid by use)"],
    ["keyless", "Free, no sign-up (experimental, may not work)"],
    ["other", "Other"],
  ];

  async function post(body) {
    const r = await fetch("/api/connections", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, ...j };
  }
  async function load() {
    data = await fetch("/api/connections").then((r) => r.json());
    render();
    document.dispatchEvent(new CustomEvent("sprout-connections", { detail: data }));
    return data;
  }
  window.sproutConnections = { load, get: () => data };

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k.startsWith("data-") || k === "for" || k === "list" || k === "aria-label") e.setAttribute(k, v);
      else e[k] = v;
    }
    for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
    return e;
  }

  function usageText(c) {
    const u = c.usage || {};
    const l = c.limits || {};
    const parts = [`${u.requests || 0}${l.perDay ? ` of ${l.perDay}` : ""} requests today`];
    if (l.tokensPerDay) parts.push(`${(u.tokens || 0).toLocaleString()} of ${l.tokensPerDay.toLocaleString()} tokens`);
    else if (u.tokens) parts.push(`${u.tokens.toLocaleString()} tokens`);
    if (l.perMinute) parts.push(`up to ${l.perMinute} a minute`);
    if (u.pausedUntil) parts.push("resting after a \"too many requests\" answer");
    return parts.join(" · ");
  }

  function limitsForm(c) {
    const f = el("form", { class: "limits", autocomplete: "off" });
    const field = (name, label, value) => el("label", {}, label, el("input", { type: "number", min: "0", step: "1", name, value: String(value || 0) }));
    f.append(
      el("p", { class: "muted", textContent: "Sprout stops using this AI when it reaches these numbers, so a plan is never run past its allowance. 0 means no limit from Sprout." }),
      field("perMinute", "Requests a minute", c.limits?.perMinute),
      field("perDay", "Requests a day", c.limits?.perDay),
      field("tokensPerDay", "Tokens a day", c.limits?.tokensPerDay),
      el("div", { class: "row" }, el("button", { type: "submit", textContent: "Save limits" }), el("span", { class: "result", role: "status" })),
    );
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      const r = await post({ action: "update", id: c.id, limits: { perMinute: fd.get("perMinute"), perDay: fd.get("perDay"), tokensPerDay: fd.get("tokensPerDay") } });
      f.querySelector(".result").textContent = r.ok ? "Saved." : r.error;
      if (r.ok) load();
    });
    return f;
  }

  function modelForm(c) {
    const listId = `models-${c.id}`;
    const f = el("form", { class: "modelrow", autocomplete: "off" });
    const input = el("input", { name: "model", value: c.model || "", maxLength: 160, list: listId, placeholder: data.kinds[c.kind]?.freeOnly ? `a model ending in ${data.kinds[c.kind].freeOnly}` : "model name", "aria-label": "Model" });
    const dl = el("datalist", { id: listId });
    const status = el("span", { class: "result", role: "status" });
    const loadBtn = el("button", { type: "button", textContent: "Load models" });
    loadBtn.addEventListener("click", async () => {
      status.textContent = "Loading…";
      const r = await post({ action: "models", id: c.id });
      if (!r.ok) return (status.textContent = r.error);
      dl.innerHTML = "";
      for (const m of r.models) dl.append(el("option", { value: m.id, textContent: m.name !== m.id ? m.name : "" }));
      status.textContent = r.models.length ? `${r.models.length} models. Start typing to pick one.` : "No models found.";
    });
    f.append(el("label", {}, "Model", input), dl, el("div", { class: "row" }, el("button", { type: "submit", textContent: "Save model" }), loadBtn, status));
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const r = await post({ action: "update", id: c.id, model: input.value });
      status.textContent = r.ok ? "Saved." : r.error;
      if (r.ok) load();
    });
    return f;
  }

  function keyForm(c) {
    const k = data.kinds[c.kind] || {};
    if (k.noKey) return null;
    const f = el("form", { class: "keyrow", autocomplete: "off" });
    const input = el("input", { type: "password", name: "apiKey", maxLength: 400, autocomplete: "new-password", placeholder: c.hasKey ? "saved and locked (type a new one to replace it)" : "paste the key here", "aria-label": "Key" });
    const status = el("span", { class: "result", role: "status" });
    f.append(el("label", {}, c.kind === "odysseus" ? "Odysseus token" : "Key", input), el("div", { class: "row" }, el("button", { type: "submit", textContent: "Save key" }), status));
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!input.value.trim()) return (status.textContent = "Type a key first.");
      const r = await post({ action: "update", id: c.id, apiKey: input.value });
      input.value = "";
      status.textContent = r.ok ? "Saved and locked." : r.error;
      if (r.ok) load();
    });
    return f;
  }

  function chatgptBlock(c) {
    const box = el("div", { class: "plan" });
    if (c.signedIn) {
      const out = el("button", { type: "button", textContent: "Sign out" });
      out.addEventListener("click", async () => {
        const r = await post({ action: "signout", id: c.id });
        box.append(el("p", { class: "muted", textContent: r.confirmed ? "Signed out." : "Signed out here. ChatGPT didn't confirm the sign-out, so you can also remove Sprout in your ChatGPT settings." }));
        load();
      });
      box.append(
        el("p", {}, `Signed in${c.signedInAs ? ` as ${c.signedInAs}` : ""}. `, el("a", { href: data.manageUsage, target: "_blank", rel: "noopener", textContent: "Manage usage" })),
        el("div", { class: "row" }, out),
      );
      return box;
    }
    const go = el("button", { type: "button", class: "primary", textContent: "Continue with ChatGPT" });
    const paste = el("form", { class: "paste hidden", autocomplete: "off" });
    const addr = el("input", { name: "address", placeholder: data.redirect + "?code=…", "aria-label": "Address your browser ended on" });
    const status = el("span", { class: "result", role: "status" });
    paste.append(
      el("p", { class: "muted", textContent: `If Sprout runs on this computer, you're done: it notices the sign-in by itself. If Sprout runs on another computer, ChatGPT can only send you back to ${data.redirect} on this one, so that tab says it can't connect. Copy its whole address (click the address bar, Ctrl+C), come back here and press Ctrl+V anywhere. Sprout finishes by itself.` }),
      el("label", {}, "Address your browser ended on", addr),
      el("div", { class: "row" }, el("button", { type: "submit", class: "primary", textContent: "Finish signing in" }), status),
    );
    go.addEventListener("click", async () => {
      // Open the tab first so the browser doesn't block it, then point it at ChatGPT.
      const tab = window.open("about:blank", "_blank");
      if (tab) tab.opener = null;
      const r = await post({ action: "signin", id: c.id });
      if (!r.ok) {
        tab?.close();
        status.textContent = r.error;
        paste.classList.remove("hidden");
        return;
      }
      if (tab) tab.location = r.url;
      else window.location.assign(r.url);
      paste.classList.remove("hidden");
      waitForSignIn(c.id);
    });
    // A pasted sign-in address finishes by itself, in the box or anywhere on the page.
    const looksDone = (t) => String(t || "").trim().startsWith(data.redirect) && /[?&](code|error)=/.test(t);
    const auto = () => looksDone(addr.value) && paste.requestSubmit();
    addr.addEventListener("input", auto);
    const onPaste = (e) => {
      if (!document.body.contains(paste)) return document.removeEventListener("paste", onPaste);
      const t = e.clipboardData?.getData("text") || "";
      if (!looksDone(t) || e.target === addr) return;
      e.preventDefault();
      addr.value = t.trim();
      paste.classList.remove("hidden");
      paste.requestSubmit();
    };
    document.addEventListener("paste", onPaste);
    paste.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (status.textContent === "Checking…") return;
      status.textContent = "Checking…";
      const r = await post({ action: "finish", address: addr.value });
      status.textContent = r.ok ? `Signed in.${r.model ? ` Using ${r.model}; you can change it beside "AI to use".` : ""}` : r.error;
      if (r.ok) load().then(() => maybeWelcome(c.id));
    });
    box.append(
      el("p", {}, el("b", { textContent: "Use your ChatGPT plan. " }), "Complete eligible AI requests in this app with usage included in your ChatGPT plan or credits balance."),
      el("p", { class: "muted", textContent: "Optional. Sprout never charges for this. Only you can use it here: your site's visitors never use your plan, and Sprout never uses it in the background." }),
      el("div", { class: "row" }, go),
      paste,
    );
    return box;
  }

  // If the sign-in comes straight back to this computer, notice it without a paste.
  function waitForSignIn(id) {
    if (waiting) clearInterval(waiting.timer);
    let n = 0;
    waiting = {
      id,
      timer: setInterval(async () => {
        n++;
        const d = await fetch("/api/connections").then((r) => r.json()).catch(() => null);
        const c = d?.items?.find((i) => i.id === id);
        if (c?.signedIn || n > 200) {
          clearInterval(waiting.timer);
          waiting = null;
          if (c?.signedIn) load().then(() => maybeWelcome(id));
        }
      }, 3000),
    };
  }

  function maybeWelcome(id) {
    const c = data.items.find((i) => i.id === id);
    const dlg = $("#planWelcome");
    if (!c || !c.signedIn || c.welcomed || !dlg) return;
    dlg.showModal();
    $("#planWelcomeOk").onclick = async () => {
      dlg.close();
      await post({ action: "welcomed", id });
      load();
    };
  }

  function card(c) {
    const k = data.kinds[c.kind] || {};
    const isMain = data.picks.main === c.id;
    const isCompare = data.picks.compare === c.id;
    const head = el(
      "div",
      { class: "connhead" },
      el("b", { textContent: c.label }),
      el("span", { class: "muted", textContent: `${k.name || c.kind}${c.model ? " · " + c.model : ""}` }),
      isMain ? el("span", { class: "tag", textContent: "Main" }) : null,
      isCompare ? el("span", { class: "tag", textContent: "Second" }) : null,
    );
    const actions = el("div", { class: "row" });
    if (!isMain) {
      const b = el("button", { type: "button", textContent: "Use as main AI" });
      b.addEventListener("click", () => post({ action: "pick", slot: "main", id: c.id }).then(load));
      actions.append(b);
    }
    if (!isMain) {
      const b = el("button", { type: "button", textContent: isCompare ? "Stop comparing" : "Use as second AI" });
      b.addEventListener("click", () => post({ action: "pick", slot: "compare", id: isCompare ? "" : c.id }).then(load));
      actions.append(b);
    }
    const rm = el("button", { type: "button", class: "danger", textContent: "Remove" });
    rm.addEventListener("click", async () => {
      if (!confirm(`Remove ${c.label}? Its saved key or sign-in is deleted from this site.`)) return;
      await post({ action: "remove", id: c.id });
      load();
    });
    actions.append(rm);
    const box = el("div", { class: "conn", "data-id": c.id }, head, el("p", { class: "muted usage", textContent: usageText(c) }));
    if (c.kind === "chatgpt") box.append(chatgptBlock(c));
    else if (!k.noKey && !c.hasKey && c.kind !== "custom") box.append(el("p", { class: "warn", textContent: "Add a key before this AI can be used." }));
    if (c.kind !== "chatgpt" || c.signedIn) box.append(modelForm(c));
    const more = el("details", { class: "extra" }, el("summary", { textContent: k.noKey ? "Limits" : "Key and limits" }));
    const kf = keyForm(c);
    if (kf) more.append(kf);
    more.append(limitsForm(c));
    box.append(more, actions);
    return box;
  }

  function addForm(kindId) {
    const k = data.kinds[kindId];
    const f = $("#addForm");
    f.innerHTML = "";
    f.classList.toggle("hidden", !kindId);
    if (!k) return;
    const label = el("input", { name: "label", value: k.name.replace(/ \(.*\)$/, ""), maxLength: 60 });
    f.append(el("p", { class: "muted", textContent: k.about }));
    if (k.getKey)
      f.append(el("p", { class: "muted" }, "Get your key here (it opens in a new tab): ", el("a", { href: k.getKey, target: "_blank", rel: "noopener noreferrer", textContent: k.getKey.replace(/^https:\/\//, "") }), ". Then paste it below."));
    f.append(el("label", {}, "Name to show on drafts", label));
    let base, account, key;
    if (kindId !== "chatgpt") {
      base = el("input", { name: "baseUrl", value: k.base || "", maxLength: 300, placeholder: kindId === "custom" ? "for example http://127.0.0.1:18083/v1" : "" });
      if (["custom", "local", "lmstudio", "odysseus"].includes(kindId)) f.append(el("label", {}, "Address", base));
      if (k.needsAccount) f.append(el("label", {}, "Cloudflare account ID", (account = el("input", { name: "account", maxLength: 64 }))));
      if (!k.noKey) f.append(el("label", {}, kindId === "odysseus" ? "Odysseus token" : kindId === "cloudflare" ? "API token" : kindId === "custom" ? "Key (if it needs one)" : "Key", (key = el("input", { name: "apiKey", type: "password", maxLength: 400, autocomplete: "new-password" }))));
    }
    if (k.limits && (k.limits.perDay || k.limits.perMinute))
      f.append(el("p", { class: "muted", textContent: `Sprout will keep to ${k.limits.perMinute ? `${k.limits.perMinute} requests a minute and ` : ""}${k.limits.perDay} a day${k.limits.tokensPerDay ? ` and ${k.limits.tokensPerDay.toLocaleString()} tokens a day` : ""}. You can change this after.` }));
    const status = el("span", { class: "result", role: "status" });
    f.append(el("div", { class: "row" }, el("button", { type: "submit", class: "primary", textContent: kindId === "chatgpt" ? "Add, then Continue with ChatGPT" : "Add this AI" }), status));
    f.onsubmit = async (e) => {
      e.preventDefault();
      const r = await post({ action: "add", kind: kindId, label: label.value, baseUrl: base?.value, account: account?.value, apiKey: key?.value });
      if (key) key.value = "";
      if (!r.ok) return (status.textContent = r.error);
      adding = "";
      renderKinds();
      f.classList.add("hidden");
      await load();
      if (k.group === "signin") $("#connStatus").textContent = "Added. Sign in to Puter in the bar at the bottom of this page.";
      else $("#connStatus").textContent = kindId === "chatgpt" ? "Added. Press Continue with ChatGPT on it to sign in." : k.defaultModel ? `Added, using ${k.defaultModel}. You can pick another model on it.` : "Added. Now pick a model for it.";
    };
  }

  // "Find models on this computer": lists AI servers already running here
  // (Ollama, LM Studio, llama.cpp server) and adds the one picked.
  let finderBox = null;
  function localFinder() {
    if (finderBox) return finderBox;
    const box = (finderBox = el("div", { id: "localScan", class: "localscan" }));
    const status = el("span", { class: "result", role: "status" });
    const out = el("div", { class: "choices" });
    const btn = el("button", { type: "button", textContent: "Find models on this computer" });
    btn.addEventListener("click", async () => {
      status.textContent = "Looking…";
      out.innerHTML = "";
      const r = await post({ action: "scan-local" });
      if (!r.ok) return (status.textContent = r.error);
      const all = r.found.flatMap((s) => s.models.map((m) => ({ ...m, server: s })));
      if (!all.length) {
        status.textContent = r.found.length
          ? `Found ${r.found.map((s) => s.name).join(" and ")}, but no models in it yet. Download one there, then look again.`
          : `Nothing running here yet. Sprout looked for ${r.looked.join(", ")}. Start one of them with a model, then look again.`;
        return;
      }
      const runningCount = all.filter((m) => m.running).length;
      status.textContent = `${all.length} model${all.length === 1 ? "" : "s"} found${runningCount ? `, ${runningCount} running now` : ""}. Pick one to add it.`;
      for (const m of all) {
        const b = el("button", { type: "button", class: "choice" }, el("b", { textContent: m.id }), el("small", { textContent: `${m.server.name}${m.size ? `, ${m.size}` : ""}${m.running ? ", running now" : ", installed"}` }));
        b.addEventListener("click", async () => {
          const a = await post({ action: "add", kind: m.server.kind, label: `${m.id} (${m.server.name})`, baseUrl: m.server.base, model: m.id });
          if (!a.ok) return (status.textContent = a.error);
          await load();
          $("#connStatus").textContent = `Added ${m.id} from ${m.server.name}. Small models can be slow and make plainer pages; about 8B or bigger works best.`;
        });
        out.append(b);
      }
    });
    box.append(el("h3", { textContent: "Models on this computer" }), el("p", { class: "muted", textContent: "Already running Ollama, LM Studio or llama.cpp? Sprout can list their models so you can pick one. Nothing is downloaded or started." }), el("div", { class: "row" }, btn, status), out);
    return box;
  }

  function renderKinds() {
    const box = $("#kindChoices");
    if (!box) return;
    box.innerHTML = "";
    box.append(localFinder());
    box.append(el("p", { class: "muted" }, "So far Sprout has been tested with a ChatGPT plan and with models running on our own computer. Every other choice is included so you can use it, and we're still testing it. If one doesn't work for you, ", el("a", { href: "/report.html", target: "_blank", rel: "noopener", textContent: "tell us with Report a problem" }), ". That helps us fix it for everyone."));
    for (const [g, title] of GROUPS) {
      const kinds = Object.entries(data.kinds).filter(([, k]) => k.group === g);
      if (!kinds.length) continue;
      const row = el("div", { class: "choices" });
      for (const [id, k] of kinds) {
        const badge = el("span", { class: "badge" + (k.tested ? " tested" : ""), textContent: k.tested ? "Tested" : "Still being tested" });
        const b = el("button", { type: "button", class: "choice" + (adding === id ? " picked" : ""), "data-kind": id }, el("b", { textContent: k.name }, badge), el("small", { textContent: k.about }));
        b.addEventListener("click", () => {
          adding = adding === id ? "" : id;
          renderKinds();
          addForm(adding);
        });
        row.append(b);
      }
      box.append(el("h3", { textContent: title }), row);
    }
  }

  function render() {
    const list = $("#connList");
    if (!list) return;
    list.innerHTML = "";
    if (!data.items.length) list.append(el("p", { class: "muted", textContent: "No AI added yet. The quickest free start is Google Gemini: a free key takes about two minutes and needs no card. Or pick a model on this computer below." }));
    for (const c of data.items) list.append(card(c));
    if (!$("#kindChoices").childElementCount) renderKinds();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load);
  else load();
})();
