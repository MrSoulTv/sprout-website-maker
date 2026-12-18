// The site's Connections: every AI this site may use, its locked key or sign-in,
// and the limits Sprout keeps to so a free plan is never run past its allowance.
// Each Sprout site has its own list. Nothing here is tied to any one outside account.
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { openVault, writeAtomic } from "./vault.mjs";

// What kinds of connection a site can add. Sprout never ships a key of its own:
// every connection uses the owner's own access, so each owner has their own limits.
// "keyless" works straight away with no sign-up. "free" ones have a real free tier
// the owner signs up for themselves (getKey is where); Sprout's own caps sit at or
// below that tier. Free-tier numbers change, so the owner can lower or raise each cap.
// vision: the service can look at a screenshot of the draft. jsonMode: ask for JSON output.
// tested: Sprout's own test suite has passed with it. Everything else is included
// so people can use it and help test it, and the page says so.
export const KINDS = {
  chatgpt: {
    name: "ChatGPT subscription",
    group: "plan",
    api: "chatgpt",
    noKey: true,
    vision: true,
    tested: true,
    about: "Continue with ChatGPT and use your own ChatGPT plan. Only you can use it here; visitors never can.",
  },
  pollinations: {
    name: "Pollinations free demo, no sign-up (experimental)",
    group: "keyless",
    api: "openai",
    base: "https://text.pollinations.ai/openai",
    chatUrl: "https://text.pollinations.ai/openai",
    models: [{ id: "openai-fast", name: "openai-fast (Pollinations' free anonymous model)" }],
    defaultModel: "openai-fast",
    noKey: true,
    maxPrompt: 15000, // the free no-key service takes about 16,000 characters in all
    noSystem: true,
    noTemperature: true,
    limits: { perMinute: 2, perDay: 0, tokensPerDay: 0 },
    about: "No account or key. Experimental: on 17 Dec 2026 this free service refused every real request, so it may not work for you. When it does work it allows one reply about every 45 seconds for each internet connection, and only short requests. A free Gemini or Groq key, or a model on your own computer (both above), is the dependable free choice.",
  },
  gemini: {
    name: "Google Gemini (free tier)",
    group: "free",
    api: "openai",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    getKey: "https://aistudio.google.com/apikey",
    defaultModel: "gemini-2.5-flash",
    vision: true,
    limits: { perMinute: 5, perDay: 100, tokensPerDay: 0 },
    resetZone: "America/Los_Angeles",
    about: "Free key from Google AI Studio (sign in with Google, no card). Can look at pictures of your draft. On the free tier Google may read and use your requests to improve its products, so don't put private details in them. 18+ only.",
  },
  groq: {
    name: "Groq (free tier)",
    group: "free",
    api: "openai",
    base: "https://api.groq.com/openai/v1",
    getKey: "https://console.groq.com/keys",
    defaultModel: "openai/gpt-oss-120b",
    jsonMode: true,
    limits: { perMinute: 10, perDay: 100, tokensPerDay: 200000 },
    about: "Free key from the Groq console (email sign-up, no card). Very fast. Free limits are per model; the Groq console shows yours.",
  },
  openrouter: {
    name: "OpenRouter free models",
    group: "free",
    api: "openai",
    base: "https://openrouter.ai/api/v1",
    getKey: "https://openrouter.ai/keys",
    limits: { perMinute: 20, perDay: 50, tokensPerDay: 0 },
    freeOnly: ":free",
    defaultModel: "z-ai/glm-5.3:free", // the strongest free model listed on 17 Dec; the free list changes often
    about: "Free key from OpenRouter. Only models ending in :free are offered, so nothing is charged. About 50 requests a day until you buy credits there. Some free models may keep your requests. The free list changes often; Sprout starts on GLM 5.3 and you can pick another.",
  },
  cloudflare: {
    name: "Cloudflare Workers AI (free daily allowance)",
    group: "free",
    api: "openai",
    base: "https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1",
    getKey: "https://dash.cloudflare.com/profile/api-tokens",
    needsAccount: true,
    // Cloudflare's OpenAI-style address has no model list, so Sprout offers a few from its catalogue (17 Dec 2026).
    models: [
      { id: "@cf/openai/gpt-oss-120b", name: "GPT-OSS 120B (good all-rounder)" },
      { id: "@cf/zai-org/glm-5.3-flash", name: "GLM 5.3 Flash (quick)" },
      { id: "@cf/meta/llama-4-scout-17b-16e-instruct", name: "Llama 4 Scout" },
      { id: "@cf/mistralai/mistral-small-3.1-24b-instruct", name: "Mistral Small 3.1" },
    ],
    defaultModel: "@cf/openai/gpt-oss-120b",
    limits: { perMinute: 30, perDay: 100, tokensPerDay: 0 },
    resetZone: "UTC",
    about: "Uses your Cloudflare account's free 10,000 daily units. Needs your account ID and an API token with Workers AI access.",
  },
  puter: {
    name: "Puter (free account, runs in your browser)",
    group: "signin",
    api: "browser",
    noKey: true,
    models: [{ id: "gpt-6-luna", name: "Puter's default model" }],
    defaultModel: "gpt-6-luna",
    limits: { perMinute: 20, perDay: 0, tokensPerDay: 0 },
    about: "No key: sign in with a free Puter account in a pop-up on Sprout's page. Puter gives each account a small free monthly allowance. It only works while Sprout's page is open in your browser, and Puter's own code runs on that page. Best opened at http://localhost.",
  },
  sambanova: {
    name: "SambaNova Cloud (free tier)",
    group: "free",
    api: "openai",
    base: "https://api.sambanova.ai/v1",
    getKey: "https://cloud.sambanova.ai/apis",
    defaultModel: "gpt-oss-120b",
    limits: { perMinute: 20, perDay: 20, tokensPerDay: 200000 },
    about: "Free key from SambaNova Cloud (no card). The free tier allows about 20 requests a day for each model, so it suits a page or two a day. Free models can change.",
  },
  openai: {
    name: "OpenAI API key",
    group: "key",
    api: "openai",
    base: "https://api.openai.com/v1",
    getKey: "https://platform.openai.com/api-keys",
    vision: true,
    jsonMode: true,
    limits: { perMinute: 0, perDay: 0, tokensPerDay: 0 },
    about: "Paid by use on your OpenAI account. Set a daily cap if you'd like one.",
  },
  anthropic: {
    name: "Anthropic (Claude) API key",
    group: "key",
    api: "anthropic",
    base: "https://api.anthropic.com/v1",
    getKey: "https://console.anthropic.com/settings/keys",
    limits: { perMinute: 0, perDay: 0, tokensPerDay: 0 },
    about: "Paid by use on your Anthropic account. Set a daily cap if you'd like one.",
  },
  mistral: {
    name: "Mistral API key",
    group: "key",
    api: "openai",
    base: "https://api.mistral.ai/v1",
    getKey: "https://console.mistral.ai/api-keys",
    jsonMode: true,
    limits: { perMinute: 0, perDay: 0, tokensPerDay: 0 },
    about: "Paid by use on your Mistral account (Mistral's free plan doesn't include the API).",
  },
  cerebras: {
    name: "Cerebras (trial credit)",
    group: "key",
    api: "openai",
    base: "https://api.cerebras.ai/v1",
    getKey: "https://cloud.cerebras.ai",
    defaultModel: "qwen-3.8-27b",
    limits: { perMinute: 0, perDay: 0, tokensPerDay: 0 },
    about: "Very fast. New accounts get a small trial credit for 30 days, and Cerebras asks for a payment method first. Paid by use after that, so set a daily cap if you'd like one.",
  },
  nvidia: {
    name: "NVIDIA build (trial credits)",
    group: "key",
    api: "openai",
    base: "https://integrate.api.nvidia.com/v1",
    getKey: "https://build.nvidia.com",
    models: [
      { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B" },
      { id: "meta/llama-3.3-70b-instruct", name: "Llama 3.3 70B" },
    ],
    defaultModel: "openai/gpt-oss-120b",
    limits: { perMinute: 0, perDay: 0, tokensPerDay: 0 },
    about: "Open a model's page on build.nvidia.com and choose Get API Key. New accounts get trial credits; NVIDIA's site shows how many are left.",
  },
  huggingface: {
    name: "Hugging Face (paid by use)",
    group: "key",
    api: "openai",
    base: "https://router.huggingface.co/v1",
    getKey: "https://huggingface.co/settings/tokens",
    limits: { perMinute: 0, perDay: 0, tokensPerDay: 0 },
    about: "Many open models through one key. Make a fine-grained token that can call Inference Providers. Paid by use on your Hugging Face account (a PRO plan includes a little each month).",
  },
  ollamacloud: {
    name: "Ollama Cloud (your Ollama account)",
    group: "key",
    api: "openai",
    base: "https://ollama.com/v1",
    getKey: "https://ollama.com/settings/keys",
    limits: { perMinute: 0, perDay: 0, tokensPerDay: 0 },
    about: "Ollama's bigger cloud models with a key from your Ollama account. What's included depends on your Ollama plan; Ollama's site shows it.",
  },
  local: {
    name: "Ollama on this computer",
    group: "local",
    api: "ollama",
    base: "http://127.0.0.1:11434",
    noKey: true,
    tested: true,
    about: "Free and private: runs a model on your own computer with Ollama (ollama.com). Pick a model of about 8B or bigger for good pages; small ones struggle with Sprout's page format.",
  },
  lmstudio: {
    name: "LM Studio on this computer",
    group: "local",
    api: "openai",
    base: "http://127.0.0.1:1234/v1",
    noKey: true,
    about: "Free and private: start LM Studio's local server (Developer tab) and load a model. Set the model's context length to 16,000 or more, because Sprout's instructions are long.",
  },
  llamacpp: {
    name: "llama.cpp server on this computer",
    group: "local",
    api: "openai",
    base: "http://127.0.0.1:8080/v1",
    noKey: true,
    about: "Free and private: start llama.cpp's llama-server with a model and a context of 16,000 or more (-c 16384). Sprout finds it at http://127.0.0.1:8080/v1 unless you changed the port.",
  },
  custom: {
    name: "Any OpenAI-style service",
    group: "local",
    api: "openai",
    base: "",
    tested: true,
    about: "Any address that speaks the OpenAI chat format, on this computer, your network or online (for example vLLM, llama.cpp server or a paid service). Add a key only if it needs one.",
  },
  odysseus: {
    name: "Odysseus (optional)",
    group: "other",
    api: "odysseus",
    base: "http://127.0.0.1:17050",
    about: "Only if you already run Odysseus. Needs an Odysseus API token with chat access.",
  },
};

const num = (v, max) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};

export function dayIn(zone = "UTC", at = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export async function makeConnections(dataDir) {
  const file = path.join(dataDir, "connections.json");
  const usageFile = path.join(dataDir, "usage.json");
  const vault = await openVault(dataDir);

  const readJson = async (f, fallback) => {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      return fallback;
    }
  };

  // One change at a time, so two requests never write over each other.
  let queue = Promise.resolve();
  const locked = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  async function load() {
    const db = await readJson(file, null);
    if (db?.v === 1) return db;
    return { v: 1, hostId: randomUUID(), picks: {}, items: [] };
  }
  const save = (db) => writeAtomic(file, JSON.stringify(db, null, 2));

  // Old plain-text connections (before Connections existed) are locked away and the old file removed.
  await locked(async () => {
    const oldFile = path.join(dataDir, "ai-connections.json");
    const old = await readJson(oldFile, null);
    if (!old) return;
    const db = await load();
    const map = { local: "local", openai: "custom", odysseus: "odysseus" };
    for (const [slot, c] of Object.entries(old)) {
      if (!c?.provider || !map[c.provider]) continue;
      const id = randomUUID();
      db.items.push({
        id,
        kind: map[c.provider],
        label: c.label || KINDS[map[c.provider]].name,
        baseUrl: c.baseUrl || "",
        model: c.model || "",
        account: "",
        limits: { perMinute: 0, perDay: 0, tokensPerDay: 0 },
        createdAt: new Date().toISOString(),
        secret: c.apiKey ? vault.seal({ apiKey: c.apiKey }) : null,
      });
      db.picks[slot === "compare" ? "compare" : "main"] = id;
    }
    await save(db);
    await unlink(oldFile).catch(() => {});
  });

  async function usageOf(item, all) {
    const u = (all || (await readJson(usageFile, {})))[item.id] || {};
    const today = dayIn(KINDS[item.kind]?.resetZone || "UTC");
    const fresh = u.day === today;
    const minuteAgo = Date.now() - 60_000;
    return {
      day: today,
      requests: fresh ? u.requests || 0 : 0,
      tokens: fresh ? u.tokens || 0 : 0,
      lastMinute: (u.recent || []).filter((t) => t > minuteAgo).length,
      pausedUntil: u.pausedUntil && u.pausedUntil > Date.now() ? u.pausedUntil : 0,
    };
  }

  // What the browser may see: everything but secrets.
  async function publicView(item, db, usageAll) {
    const opened = item.secret ? vault.open(item.secret) : null;
    return {
      id: item.id,
      kind: item.kind,
      kindName: KINDS[item.kind]?.name || item.kind,
      group: KINDS[item.kind]?.group || "other",
      label: item.label,
      baseUrl: item.baseUrl,
      model: item.model,
      account: item.account || "",
      limits: item.limits,
      hasKey: Boolean(opened?.apiKey),
      signedIn: item.kind === "chatgpt" ? Boolean(opened?.refresh_token) : undefined,
      signedInAs: item.kind === "chatgpt" ? opened?.email || "" : undefined,
      welcomed: Boolean(item.welcomed),
      usage: await usageOf(item, usageAll),
      picks: Object.entries(db.picks || {})
        .filter(([, id]) => id === item.id)
        .map(([slot]) => slot),
    };
  }

  function clean(input, kind) {
    const k = KINDS[kind];
    let baseUrl = typeof input.baseUrl === "string" ? input.baseUrl.trim().slice(0, 300) : "";
    if (baseUrl && !/^https?:\/\/[^\s"'<>]+$/i.test(baseUrl)) throw new Error("The address should start with http:// or https://");
    const account = typeof input.account === "string" ? input.account.trim().slice(0, 64) : "";
    if (account && !/^[a-f0-9]{16,64}$/i.test(account)) throw new Error("That Cloudflare account ID doesn't look right. It's 32 letters and numbers.");
    const lim = input.limits || {};
    const defaults = k.limits || { perMinute: 0, perDay: 0, tokensPerDay: 0 };
    return {
      label: (typeof input.label === "string" && input.label.trim().slice(0, 60)) || k.name,
      baseUrl: k.api === "chatgpt" ? "" : baseUrl,
      model: (typeof input.model === "string" && input.model.trim().slice(0, 160)) || k.defaultModel || "",
      account,
      limits: {
        perMinute: lim.perMinute === undefined ? defaults.perMinute : num(lim.perMinute, 10_000),
        perDay: lim.perDay === undefined ? defaults.perDay : num(lim.perDay, 1_000_000),
        tokensPerDay: lim.tokensPerDay === undefined ? defaults.tokensPerDay : num(lim.tokensPerDay, 1_000_000_000),
      },
    };
  }

  const api = {
    KINDS,
    hostId: async () => (await load()).hostId,

    async list() {
      const db = await load();
      const usageAll = await readJson(usageFile, {});
      return { items: await Promise.all(db.items.map((i) => publicView(i, db, usageAll))), picks: db.picks || {} };
    },

    // Full connection with its secret opened. Server-side only.
    async get(id) {
      const db = await load();
      const item = db.items.find((i) => i.id === id);
      if (!item) return null;
      return { ...item, secret: undefined, ...(item.secret ? { secrets: vault.open(item.secret) || {} } : { secrets: {} }) };
    },
    async pick(slot) {
      const db = await load();
      const id = db.picks?.[slot];
      return id ? api.get(id) : null;
    },

    add: (input) =>
      locked(async () => {
        const kind = KINDS[input.kind] ? input.kind : null;
        if (!kind) throw new Error("Pick what kind of AI this is.");
        const db = await load();
        const item = { id: randomUUID(), kind, ...clean(input, kind), createdAt: new Date().toISOString(), secret: null };
        if (KINDS[kind].api === "openai" && !item.baseUrl) item.baseUrl = KINDS[kind].base || "";
        if (KINDS[kind].api === "ollama" && !item.baseUrl) item.baseUrl = KINDS[kind].base;
        if (KINDS[kind].api === "odysseus" && !item.baseUrl) item.baseUrl = KINDS[kind].base;
        if (KINDS[kind].api === "anthropic" && !item.baseUrl) item.baseUrl = KINDS[kind].base;
        if (KINDS[kind].needsAccount && !item.account) throw new Error("Add your Cloudflare account ID.");
        if (kind === "custom" && !item.baseUrl) throw new Error("Add the service's address.");
        const key = typeof input.apiKey === "string" ? input.apiKey.trim().slice(0, 400) : "";
        if (key) item.secret = vault.seal({ apiKey: key });
        db.items.push(item);
        // The first AI added becomes the main one.
        if (!db.picks.main) db.picks.main = item.id;
        await save(db);
        return publicView(item, db);
      }),

    update: (id, input) =>
      locked(async () => {
        const db = await load();
        const item = db.items.find((i) => i.id === id);
        if (!item) throw new Error("That connection is gone.");
        Object.assign(item, clean({ ...item, ...input, limits: { ...item.limits, ...(input.limits || {}) } }, item.kind));
        if (KINDS[item.kind].needsAccount && !item.account) throw new Error("Add your Cloudflare account ID.");
        const key = typeof input.apiKey === "string" ? input.apiKey.trim().slice(0, 400) : "";
        // An empty key field means "keep the key I already saved".
        if (key && KINDS[item.kind].api !== "chatgpt") item.secret = vault.seal({ ...(vault.open(item.secret) || {}), apiKey: key });
        await save(db);
        return publicView(item, db);
      }),

    // Server-side: replace the sealed secrets of one connection (used by the ChatGPT sign-in).
    setSecrets: (id, secrets) =>
      locked(async () => {
        const db = await load();
        const item = db.items.find((i) => i.id === id);
        if (!item) throw new Error("That connection is gone.");
        item.secret = secrets ? vault.seal(secrets) : null;
        await save(db);
      }),

    markWelcomed: (id) =>
      locked(async () => {
        const db = await load();
        const item = db.items.find((i) => i.id === id);
        if (item) item.welcomed = true;
        await save(db);
      }),

    remove: (id) =>
      locked(async () => {
        const db = await load();
        db.items = db.items.filter((i) => i.id !== id);
        for (const [slot, pid] of Object.entries(db.picks)) if (pid === id) delete db.picks[slot];
        await save(db);
        const usage = await readJson(usageFile, {});
        delete usage[id];
        await writeAtomic(usageFile, JSON.stringify(usage));
      }),

    setPick: (slot, id) =>
      locked(async () => {
        if (!["main", "compare"].includes(slot)) throw new Error("Unknown slot.");
        const db = await load();
        if (id && !db.items.some((i) => i.id === id)) throw new Error("That connection is gone.");
        if (id) db.picks[slot] = id;
        else delete db.picks[slot];
        await save(db);
        return db.picks;
      }),

    // Before a call: stop if this connection has used up its caps.
    async checkLimits(conn) {
      const u = await usageOf(conn);
      const l = conn.limits || {};
      const name = conn.label || KINDS[conn.kind]?.name;
      if (u.pausedUntil) {
        const mins = Math.max(1, Math.ceil((u.pausedUntil - Date.now()) / 60000));
        throw new Error(`${name} asked Sprout to slow down. Try again in about ${mins} minute${mins > 1 ? "s" : ""}, or pick another AI.`);
      }
      if (l.perDay && u.requests >= l.perDay)
        throw new Error(`${name} has used today's ${l.perDay} requests. It starts again tomorrow, or you can pick another AI.`);
      if (l.tokensPerDay && u.tokens >= l.tokensPerDay)
        throw new Error(`${name} has used today's ${l.tokensPerDay.toLocaleString("en")} tokens. It starts again tomorrow, or you can pick another AI.`);
      if (l.perMinute && u.lastMinute >= l.perMinute)
        throw new Error(`${name} allows ${l.perMinute} requests a minute. Wait a minute and try again.`);
    },

    // After a call (or a refusal), count it. pauseSeconds comes from a "too many requests" answer.
    recordUse: (conn, { tokens = 0, pauseSeconds = 0 } = {}) =>
      locked(async () => {
        const all = await readJson(usageFile, {});
        const today = dayIn(KINDS[conn.kind]?.resetZone || "UTC");
        const u = all[conn.id] && all[conn.id].day === today ? all[conn.id] : { day: today, requests: 0, tokens: 0, recent: [] };
        const now = Date.now();
        u.requests += 1;
        u.tokens += Math.max(0, Math.round(tokens) || 0);
        u.recent = [...(u.recent || []).filter((t) => t > now - 60_000), now];
        if (pauseSeconds) u.pausedUntil = now + Math.min(pauseSeconds, 24 * 3600) * 1000;
        all[conn.id] = u;
        await writeAtomic(usageFile, JSON.stringify(all));
      }),
  };
  return api;
}
