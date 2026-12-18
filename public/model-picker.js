// A "Model" picker beside "AI to use". It lists the models the chosen AI offers and saves the pick,
// so nobody has to go back to Connections. Used on the getting-started page and in the editor.
(() => {
  const cache = new Map();
  async function post(body) {
    const r = await fetch("/api/connections", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, ...j };
  }
  window.sproutModelPicker = function (sel, getConn, onSaved) {
    const wrap = sel.closest("label") || sel;
    let token = 0;
    async function save(c, model) {
      const r = await post({ action: "update", id: c.id, model }).catch(() => ({}));
      if (r.ok) {
        c.model = model;
        onSaved?.();
      }
    }
    sel.addEventListener("change", () => {
      const c = getConn();
      if (c && sel.value) save(c, sel.value);
    });
    return async function show() {
      const c = getConn();
      const mine = ++token;
      if (!c) return wrap.classList.add("hidden");
      wrap.classList.remove("hidden");
      let list = cache.get(c.id);
      if (!list) {
        sel.replaceChildren(new Option(c.model || "Loading models…", c.model || ""));
        sel.disabled = true;
        const r = await post({ action: "models", id: c.id }).catch(() => ({}));
        list = Array.isArray(r.models) ? r.models : [];
        if (list.length) cache.set(c.id, list);
      }
      if (mine !== token) return;
      sel.replaceChildren();
      if (!list.length) {
        if (c.model) sel.append(new Option(c.model, c.model));
        else wrap.classList.add("hidden");
        sel.disabled = true;
        return;
      }
      for (const m of list) sel.append(new Option(m.name || m.id, m.id));
      if (c.model && !list.some((m) => m.id === c.model)) sel.append(new Option(c.model, c.model));
      sel.value = c.model || list[0].id;
      sel.disabled = false;
      // No model chosen yet: use the first one listed, so asking just works.
      if (!c.model) save(c, sel.value);
    };
  };
})();
