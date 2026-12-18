// Try-before-download page. The AI runs in the visitor's own browser (WebLLM on
// WebGPU), so it costs the site owner nothing and nothing leaves the device.
// If the browser can't run it, a small capped cloud helper can be switched on
// later (see cloud-helper/ in the repo); until then visitors get a plain message.
import { FORMAT_GUIDE, extractJson, validatePage } from "/try/lib/blocks.mjs";
import { renderPage } from "/try/lib/render.mjs";

const WEBLLM = "https://esm.run/@mlc-ai/web-llm@0.2.89";
const MODELS = {
  small: ["Qwen3-0.6B-q4f16_1-MLC", "Qwen3-0.6B-q4f32_1-MLC"],
  better: ["Qwen3-1.7B-q4f16_1-MLC", "Qwen3-1.7B-q4f32_1-MLC"],
};
// Set this to a capped cloud helper's address once one exists (needs a free account).
const CLOUD_URL = "";

const FACTS = `Facts about Sprout by ChudFungus (Sprout for short), a website maker (answer only from these; if the answer isn't here, say you don't know and suggest the support page):
- It's a free download that runs a real website on your own computer. You click Start and a getting-started page walks you through six steps: welcome, name your site, pick a look, connect an AI, put it online, build your pages.
- You build pages by typing what you want into a prompt box, or by clicking and editing.
- Any AI you already use can build with it: a ChatGPT subscription (sign in from Connections), an AI service with a key (OpenRouter, Google AI Studio, OpenAI), or a free model on your own computer through Ollama.
- There's also a private AI link (an MCP connector) you can paste into AI apps such as Claude or ChatGPT so they can build pages too.
- AIs only ever make drafts. Nothing is published until you press Publish. AIs can't delete pages.
- Your site stays on your computer until you choose to put it online. Going online uses a free Cloudflare account and your own domain name (about the price of a domain, paid to whoever you buy it from). No router changes are needed.
- It's free to use. There's an optional support link (Patreon or donate) for people who want to support the project.
- You don't need to pay for an AI: a model on your own computer is free if your computer is strong enough; some AI services have free models with limits.
- This try-it page runs a small AI in your browser. Nothing you type here is sent anywhere.
- It's being built now; a download isn't ready yet.`;

const $ = (s) => document.querySelector(s);
let engine = null;
const mock = new URLSearchParams(location.search).has("mock");

function setEngineText(t) {
  $("#engineText").textContent = t;
}

async function hasWebGPU() {
  if (!navigator.gpu) return { ok: false };
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { ok: false };
    return { ok: true, f16: adapter.features.has("shader-f16") };
  } catch {
    return { ok: false };
  }
}

// A stand-in engine for testing the page without downloading a model.
function mockEngine() {
  return {
    chat: {
      completions: {
        async create({ messages, response_format }) {
          const last = messages.at(-1).content;
          const content = response_format
            ? JSON.stringify({ title: "Demo: " + last.slice(0, 30), blocks: [{ type: "Hero", title: "Paws & Paths", body: "Friendly dog walks.\n\n<b>not bold</b>", eyebrow: "Brisbane" }, { type: "Cards", title: "Prices", items: [{ title: "30 min", body: "[price]" }, { title: "60 min", body: "[price]" }] }, { type: "Button", label: "Book a walk", href: "javascript:alert(1)" }] })
            : "Yes. You can use a free model on your own computer, so you don't need to pay for an AI.";
          return { choices: [{ message: { content } }] };
        },
      },
    },
  };
}

async function start() {
  const gpu = mock ? { ok: true, f16: true } : await hasWebGPU();
  if (!gpu.ok) {
    setEngineText(
      CLOUD_URL
        ? "Your browser can't run the AI itself, so this page will use a small shared helper with a daily limit."
        : "Your browser can't run the AI here. It works in Chrome or Edge on most computers, so it's worth trying again on one.",
    );
    if (CLOUD_URL) enable();
    return;
  }
  setEngineText("Your browser can run a small AI. It downloads once and then stays on your device.");
  $("#engineChoice").classList.remove("hidden");
  $("#load").addEventListener("click", async () => {
    $("#load").disabled = true;
    if (mock) {
      engine = mockEngine();
      return enable();
    }
    const size = document.querySelector("input[name=size]:checked").value;
    const [f16, f32] = MODELS[size];
    const model = gpu.f16 ? f16 : f32;
    $("#barWrap").classList.remove("hidden");
    try {
      const webllm = await import(WEBLLM);
      engine = await webllm.CreateMLCEngine(model, {
        initProgressCallback: (r) => {
          $("#bar").style.width = Math.round((r.progress || 0) * 100) + "%";
          $("#loadText").textContent = r.text || "";
        },
      });
      enable();
    } catch (e) {
      $("#loadText").textContent = "The AI couldn't start on this device (" + (e.message || e) + "). A computer with more graphics memory may work better.";
      $("#load").disabled = false;
    }
  });
}

function enable() {
  $("#make").disabled = false;
  $("#ask").disabled = false;
  $("#engineChoice").classList.add("hidden");
  $("#loadText").textContent = "Ready.";
}

async function ask(messages, json) {
  if (engine) {
    const r = await engine.chat.completions.create({
      messages,
      temperature: 0.4,
      max_tokens: json ? 1200 : 300,
      ...(json ? { response_format: { type: "json_object" } } : {}),
      extra_body: { enable_thinking: false },
    });
    return r.choices[0].message.content || "";
  }
  if (CLOUD_URL) {
    const r = await fetch(CLOUD_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages, json }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "The helper is busy. Please come back tomorrow.");
    return j.text || "";
  }
  throw new Error("The AI isn't running yet.");
}

$("#make").addEventListener("click", async () => {
  const request = $("#makePrompt").value.trim();
  if (!request) return ($("#makeResult").textContent = "Describe your page first.");
  $("#make").disabled = true;
  $("#makeResult").textContent = "Making your demo…";
  const started = performance.now();
  try {
    const messages = [
      { role: "system", content: "You build one demo web page. Write friendly, specific text. Use placeholders like [phone number] instead of inventing details.\n" + FORMAT_GUIDE },
      { role: "user", content: request + " /no_think" },
    ];
    let { page, problems } = validatePage(extractJson(await ask(messages, true)));
    if (!page) {
      messages.push({ role: "user", content: "That wasn't valid. Reply with only the JSON object. " + problems.join(" ") });
      ({ page } = validatePage(extractJson(await ask(messages, true))));
    }
    if (!page) throw new Error("The small AI didn't manage a page this time. Try again or reword it.");
    const look = $("#look").value;
    const html = renderPage(page, { look, siteName: page.title }, { label: "Demo made in your browser" });
    const frame = $("#demo");
    frame.srcdoc = html.replace("<head>", `<head><base href="${location.origin}/">`);
    frame.classList.remove("hidden");
    $("#makeResult").textContent = `Done in ${Math.round((performance.now() - started) / 1000)}s. The full Sprout website maker can do much more with a bigger AI.`;
  } catch (e) {
    $("#makeResult").textContent = e.message;
  }
  $("#make").disabled = false;
});

const history = [];
function addMsg(who, text) {
  const d = document.createElement("div");
  d.className = "msg " + who;
  d.textContent = text;
  $("#chat").append(d);
  $("#chat").scrollTop = $("#chat").scrollHeight;
}
$("#askForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("#askPrompt").value.trim();
  if (!q) return;
  $("#askPrompt").value = "";
  addMsg("me", q);
  history.push({ role: "user", content: q });
  $("#ask").disabled = true;
  try {
    const messages = [
      { role: "system", content: "You are a helpful guide on the download page for Sprout, a website maker. Keep answers to 1 to 3 short sentences, in plain words.\n" + FACTS },
      ...history.slice(-6).map((m, i, a) => (i === a.length - 1 ? { ...m, content: m.content + " /no_think" } : m)),
    ];
    const a = (await ask(messages, false)).replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    history.push({ role: "assistant", content: a });
    addMsg("ai", a || "Sorry, I don't know.");
  } catch (err) {
    addMsg("ai", err.message);
  }
  $("#ask").disabled = false;
});

document.querySelectorAll(".tab").forEach((t) =>
  t.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => {
      x.classList.toggle("on", x === t);
      x.setAttribute("aria-selected", x === t);
    });
    document.querySelectorAll("[data-pane]").forEach((p) => p.classList.toggle("hidden", p.dataset.pane !== t.dataset.tab));
  }),
);

await start();

// ?mock=auto runs the whole page once with the stand-in AI (used for testing).
if (new URLSearchParams(location.search).get("mock") === "auto") {
  $("#load").click();
  await new Promise((r) => setTimeout(r, 50));
  $("#makePrompt").value = "A dog walking page";
  $("#make").click();
  await new Promise((r) => setTimeout(r, 200));
  $("#askPrompt").value = "Do I need to pay for an AI?";
  $("#askForm").requestSubmit();
}
