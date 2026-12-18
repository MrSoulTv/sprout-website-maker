// "Find models on this computer": looks for AI servers running on this same
// computer (Ollama, LM Studio, llama.cpp server) at their usual addresses and
// lists their models, so the owner can pick one without typing anything.
// It only reads the lists those servers already publish. It never loads,
// downloads or runs a model, and it only ever looks at this computer.

const DEFAULT_PROBES = [
  { kind: "local", name: "Ollama", type: "ollama", base: "http://127.0.0.1:11434" },
  { kind: "lmstudio", name: "LM Studio", type: "openai", base: "http://127.0.0.1:1234/v1" },
  { kind: "llamacpp", name: "llama.cpp server", type: "openai", base: "http://127.0.0.1:8080/v1" },
];

// Tests can point the scan somewhere else with SPROUT_LOCAL_PROBES (a JSON list
// like the one above). Only addresses on this computer are allowed.
function probes() {
  const raw = process.env.SPROUT_LOCAL_PROBES;
  if (!raw) return DEFAULT_PROBES;
  try {
    const list = JSON.parse(raw);
    return list.filter((p) => p && /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+(\/|$)/.test(String(p.base)));
  } catch {
    return DEFAULT_PROBES;
  }
}

async function getJson(url, ms = 1500) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function scanOne(p) {
  if (p.type === "ollama") {
    const tags = await getJson(`${p.base}/api/tags`);
    if (!tags) return null;
    const ps = await getJson(`${p.base}/api/ps`);
    const running = new Set((ps?.models || []).map((m) => m.name || m.model));
    const models = (tags.models || [])
      .map((m) => ({ id: m.name || m.model, running: running.has(m.name || m.model), size: m.details?.parameter_size || "" }))
      .filter((m) => m.id);
    return { ...p, models };
  }
  const j = await getJson(`${p.base}/models`);
  if (!j) return null;
  // A server that answers here has its models ready to use, so count them as running.
  const models = (j.data || []).map((m) => ({ id: String(m.id || ""), running: true, size: "" })).filter((m) => m.id);
  return { ...p, models };
}

export async function scanLocal() {
  const list = probes();
  const results = await Promise.all(list.map((p) => scanOne(p).catch(() => null)));
  const found = results
    .filter(Boolean)
    .map(({ kind, name, base, models }) => ({ kind, name, base, models: models.sort((a, b) => Number(b.running) - Number(a.running) || a.id.localeCompare(b.id)).slice(0, 100) }));
  return { found, looked: list.map((p) => `${p.name} (${p.base.replace(/^http:\/\//, "")})`) };
}
