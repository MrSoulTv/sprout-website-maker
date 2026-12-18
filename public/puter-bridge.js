// The Puter bar. Only does anything when this site has a Puter connection.
// Puter's script runs in this page, signs the owner in to their own free Puter
// account (a popup that needs a click), and answers Sprout's requests from here.
// Sprout never sees the Puter sign-in.
(() => {
  const PUTER_JS = "https://js.puter.com/v2/";
  let bar = null;
  let loading = null;
  let running = false;
  let hadPuterAtLoad = null; // the page's security policy only allows Puter if it was connected when the page loaded

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "textContent") e.textContent = v;
      else e.setAttribute(k, v);
    }
    e.append(...kids);
    return e;
  }

  function show(text, button) {
    if (!bar) {
      bar = el("div", { class: "puterbar", role: "status" });
      document.body.append(bar);
    }
    bar.innerHTML = "";
    bar.append(el("span", { textContent: text }));
    if (button) bar.append(button);
  }

  function loadPuter() {
    if (window.puter) return Promise.resolve(window.puter);
    if (!loading)
      loading = new Promise((resolve, reject) => {
        const s = el("script", { src: PUTER_JS });
        s.onload = () => (window.puter ? resolve(window.puter) : reject(new Error("Puter didn't load.")));
        s.onerror = () => reject(new Error("Couldn't load Puter. Check this computer is online."));
        document.head.append(s);
      });
    return loading;
  }

  const textOf = (r) => {
    const c = r?.message?.content;
    if (typeof c === "string") return c;
    if (Array.isArray(c)) return c.map((p) => p?.text || "").join("");
    return typeof r === "string" ? r : String(r ?? "");
  };

  async function post(body) {
    const r = await fetch("/api/browser-ai/answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.ok;
  }

  // Ask Sprout for work, answer it with Puter, repeat.
  async function serve(puter) {
    if (running) return;
    running = true;
    show("Puter is signed in. Sprout can use it while this page stays open.");
    while (running) {
      let job = null;
      try {
        const r = await fetch("/api/browser-ai/next", { cache: "no-store" });
        if (r.status === 404) break; // the Puter connection was removed
        job = r.ok ? await r.json() : null;
      } catch {
        await new Promise((res) => setTimeout(res, 5000));
        continue;
      }
      if (!job || !job.id) continue;
      show("Puter is working on a request…");
      try {
        const opts = job.model ? { model: job.model } : {};
        const reply = await puter.ai.chat(job.messages, false, opts);
        await post({ id: job.id, text: textOf(reply) });
      } catch (e) {
        await post({ id: job.id, error: e?.message || e?.error?.message || String(e) });
      }
      show("Puter is signed in. Sprout can use it while this page stays open.");
    }
    running = false;
    bar?.remove();
    bar = null;
  }

  async function start() {
    let data;
    try {
      data = await fetch("/api/connections").then((r) => r.json());
    } catch {
      return;
    }
    const has = (data.items || []).some((i) => i.kind === "puter");
    if (hadPuterAtLoad === null) hadPuterAtLoad = has;
    if (!has) return;
    if (!hadPuterAtLoad) return location.reload();
    show("Loading Puter…");
    let puter;
    try {
      puter = await loadPuter();
    } catch (e) {
      return show(e.message);
    }
    if (puter.auth.isSignedIn()) return serve(puter);
    const b = el("button", { type: "button", textContent: "Sign in to Puter" });
    // The sign-in popup must come straight from a click, or the browser blocks it.
    b.addEventListener("click", async () => {
      try {
        await puter.auth.signIn();
        serve(puter);
      } catch (e) {
        show(e?.error === "popup_blocked" || /popup/i.test(e?.message || "") ? "Your browser blocked Puter's sign-in window. Allow pop-ups for this page, then try again." : "Puter sign-in didn't finish. Try again.", b);
      }
    });
    show("Sprout's Puter AI runs in this page. Sign in with your free Puter account to use it.", b);
  }

  document.addEventListener("sprout-connections", (e) => {
    if (!running && !loading && (e.detail?.items || []).some((i) => i.kind === "puter")) start();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
