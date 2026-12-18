// AI hookups. Every connection gets the same job: turn a request into a page in
// the format from blocks.mjs. Nothing here can publish; it only returns a page.
// Which AIs exist, their keys and their limits live in connections.mjs.
import { FORMAT_GUIDE, FORMAT_SHORT, extractJson, validatePage } from "./blocks.mjs";
import { templateBrief } from "./templates.mjs";
import { PERSONA, DESIGN_RULES, DESIGN_SHORT } from "./persona.mjs";
import { KINDS } from "./connections.mjs";
import { describeDesign } from "./design.mjs";

// A message's content can be text, or a list of {type:"text"} and {type:"image", dataUrl} parts.
// Services that can see (vision in connections.mjs) get the picture; the rest get the text alone.
const textOnly = (messages) => messages.map((m) => (Array.isArray(m.content) ? { ...m, content: m.content.filter((c) => c.type === "text").map((c) => c.text).join("\n\n") } : m));
// The OpenAI chat format for pictures.
const openaiParts = (messages) =>
  messages.map((m) =>
    Array.isArray(m.content)
      ? { ...m, content: m.content.map((c) => (c.type === "image" ? { type: "image_url", image_url: { url: c.dataUrl } } : { type: "text", text: c.text })) }
      : m,
  );
// Whether this connection can look at a screenshot of the draft.
export const canSee = (conn) => Boolean(conn && KINDS[conn.kind]?.vision);

const TIMEOUT_MS = 180_000;

class AiError extends Error {
  constructor(message, extra = {}) {
    super(message);
    Object.assign(this, extra);
  }
}

// A busy service that asks for a short wait (shared free services often do) gets up to two more tries.
async function call(url, opts = {}, tries = 0) {
  try {
    return await callOnce(url, opts);
  } catch (e) {
    if (tries < 3 && e.pauseSeconds && e.pauseSeconds <= 50) {
      await new Promise((r) => setTimeout(r, e.pauseSeconds * 1000));
      return call(url, opts, tries + 1);
    }
    throw e;
  }
}

async function callOnce(url, { method = "POST", body, headers = {} } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json", ...headers } : headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const text = await r.text();
    // Free services often say how long to wait, like "Retry after 17s".
    const said = Number((text.match(/retry after (\d+)\s*s/i) || [])[1]) || 0;
    if (said && [402, 429, 503].includes(r.status)) throw new AiError(`The AI service asks Sprout to wait about ${said} seconds.`, { pauseSeconds: said });
    if (r.status === 429) {
      const wait = Number(r.headers.get("retry-after")) || 60;
      throw new AiError(`The AI service says too many requests right now. Sprout will wait about ${Math.ceil(wait / 60)} minute(s) before using it again.`, { pauseSeconds: wait });
    }
    if (r.status === 401 || r.status === 403 || (r.status === 400 && /api[ _-]?key/i.test(text))) throw new AiError("The AI service didn't accept the saved key. Check it in Connections.");
    if (r.status === 413) throw new AiError("This is too much for this AI to read in one go (free no-sign-up services only take short requests). Try a shorter request, or a free-key AI in Connections for bigger pages.");
    if (r.status === 402) throw new AiError("The AI service says this needs credit or a paid plan there. Pick a free model, or another AI in Connections.");
    if (r.status === 503) throw new AiError("The AI service is busy right now. Try again in a minute, or pick another AI in Connections.", { pauseSeconds: Math.min(Number(r.headers.get("retry-after")) || 12, 60) });
    if (!r.ok) throw new AiError(`${r.status} from the AI service: ${text.slice(0, 200)}`);
    return JSON.parse(text);
  } catch (e) {
    if (e.name === "AbortError") throw new AiError("The AI took too long to answer.");
    // Nothing answered at that address: usually a local AI (Ollama, LM Studio) that isn't running.
    if (!(e instanceof AiError) && /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(`${e.message} ${e.cause?.code || ""}`)) {
      let where = url; try { where = new URL(url).host; } catch {}
      throw new AiError(`Nothing answered at ${where}. If this AI runs on your computer (Ollama or LM Studio), open it, load a model and turn on its server, then try again.`);
    }
    throw e;
  } finally {
    clearTimeout(t);
  }
}

const trimBase = (u) => String(u || "").trim().replace(/\/+$/, "");

function baseOf(conn) {
  const k = KINDS[conn.kind] || {};
  let base = trimBase(conn.baseUrl) || k.base || "";
  if (k.needsAccount) base = base.replace("{account}", encodeURIComponent(conn.account || ""));
  return trimBase(base);
}

export function makeAI({ connections, chatgpt, browserAi }) {
  // One chat call. ctx.owner must be true for anything that spends the owner's own plan.
  // Returns the reply text. Limits are checked before, and use is counted after.
  async function chat(conn, messages, ctx = {}) {
    if (!conn || !conn.kind) throw new AiError("No AI is connected yet. Add one in Connections.");
    const k = KINDS[conn.kind];
    if (!k) throw new AiError("Unknown AI choice.");
    await connections.checkLimits(conn);
    const key = conn.secrets?.apiKey || "";
    if (!k.vision) messages = textOnly(messages);
    // Some free services take no system message: put the instructions at the top of the first request.
    if (k.noSystem) {
      const sys = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
      messages = messages.filter((m) => m.role !== "system");
      if (sys && messages[0]) messages[0] = { ...messages[0], content: `${sys}\n\n---\n\n${messages[0].content}` };
    }
    else if (k.api === "openai") messages = openaiParts(messages);
    try {
      let text = "";
      let tokens = 0;
      if (k.api === "chatgpt") {
        ({ text, tokens } = await chatgpt.respond(conn, messages, ctx));
      } else if (k.api === "ollama") {
        const j = await call(`${baseOf(conn)}/api/chat`, {
          // Sprout's instructions are long, so ask for a big enough context (Ollama's default cuts them off).
          body: { model: conn.model || "qwen3.5:4b", messages, stream: false, format: "json", think: false, keep_alive: "2m", options: { temperature: 0.4, num_ctx: 16384 } },
        });
        text = j?.message?.content || "";
        tokens = (j?.prompt_eval_count || 0) + (j?.eval_count || 0);
      } else if (k.api === "openai") {
        const base = baseOf(conn);
        if (!base) throw new AiError("Add the service's address in Connections.");
        if (!conn.model) throw new AiError("Pick a model for this connection in Connections.");
        if (k.freeOnly && !conn.model.endsWith(k.freeOnly)) throw new AiError(`Only free models (ending in ${k.freeOnly}) can be used with this connection.`);
        const url = k.chatUrl || `${base}/chat/completions`;
        const headers = key ? { Authorization: `Bearer ${key}` } : {};
        const body = k.noTemperature ? { model: conn.model, messages } : { model: conn.model, messages, temperature: 0.4 };
        let j;
        try {
          j = await call(url, { body: k.jsonMode ? { ...body, response_format: { type: "json_object" } } : body, headers });
        } catch (e) {
          // Some models refuse JSON mode; ask again without it.
          if (!k.jsonMode || !/response_format|json/i.test(e.message) || e.pauseSeconds) throw e;
          j = await call(url, { body, headers });
        }
        text = j?.choices?.[0]?.message?.content || "";
        tokens = j?.usage?.total_tokens || 0;
      } else if (k.api === "browser") {
        // Puter: the owner's own browser answers (lib/browserai.mjs, public/puter-bridge.js).
        if (!browserAi) throw new AiError("This AI needs Sprout's page open in your browser.");
        const plain = messages.map((m) => ({ role: m.role, content: typeof m.content === "string" ? m.content : String(m.content) }));
        text = await browserAi.ask({ kind: conn.kind, model: conn.model || k.defaultModel || "", messages: plain }).catch((e) => {
          throw new AiError(e.message);
        });
      } else if (k.api === "anthropic") {
        if (!key) throw new AiError("Add your Anthropic API key in Connections.");
        if (!conn.model) throw new AiError("Pick a model for this connection in Connections.");
        const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
        const j = await call(`${baseOf(conn)}/messages`, {
          body: { model: conn.model, max_tokens: 8000, system, messages: messages.filter((m) => m.role !== "system"), temperature: 0.4 },
          headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
        });
        text = (j?.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
        tokens = (j?.usage?.input_tokens || 0) + (j?.usage?.output_tokens || 0);
      } else if (k.api === "odysseus") {
        if (!key) throw new AiError("Add an Odysseus API token (chat scope) in Connections.");
        // Odysseus's sync chat takes one message, so the instructions go in front of it.
        const message = messages.map((m) => (m.role === "user" ? m.content : `[${m.role}]\n${m.content}`)).join("\n\n");
        const body = { message };
        if (conn.model) body.model = conn.model;
        const j = await call(`${baseOf(conn)}/api/v1/chat`, { body, headers: { Authorization: `Bearer ${key}` } });
        text = j?.response || "";
      }
      await connections.recordUse(conn, { tokens });
      return text;
    } catch (e) {
      // A refused or limited request still counts, so a busy service isn't hammered.
      if (e.pauseSeconds || e.usageLimit) await connections.recordUse(conn, { pauseSeconds: e.pauseSeconds || 0 });
      throw e;
    }
  }

  // The models a connection offers, for the picker. Free-only connections list free models only.
  async function listModels(conn) {
    const k = KINDS[conn.kind];
    const key = conn.secrets?.apiKey || "";
    if (k.api === "chatgpt") return chatgpt.models(conn.id);
    if (k.models) return k.models;
    if (k.api === "ollama") {
      const j = await call(`${baseOf(conn)}/api/tags`, { method: "GET" });
      return (j.models || []).map((m) => ({ id: m.name, name: m.name }));
    }
    if (k.api === "anthropic") {
      if (!key) throw new AiError("Save your key first.");
      const j = await call(`${baseOf(conn)}/models?limit=100`, { method: "GET", headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } });
      return (j.data || []).map((m) => ({ id: m.id, name: m.display_name || m.id }));
    }
    if (k.api === "openai") {
      const j = await call(`${baseOf(conn)}/models`, { method: "GET", headers: key ? { Authorization: `Bearer ${key}` } : {} });
      let list = (j.data || []).map((m) => ({ id: String(m.id).replace(/^models\//, ""), name: m.name || String(m.id).replace(/^models\//, "") }));
      if (k.freeOnly) list = list.filter((m) => m.id.endsWith(k.freeOnly));
      return list.sort((a, b) => a.id.localeCompare(b.id));
    }
    return [];
  }

  // Ask for a page; if the reply breaks the format, ask once more with the problems.
  // ctx.picture: optional {dataUrl, what} screenshot of the page as it looks now, for AIs that can see.
  async function makePage(conn, request, site, current, ctx = {}) {
    // Services that only take short instructions get the short rules and format (same skills, fewer words).
    const short = Boolean(KINDS[conn?.kind]?.maxPrompt);
    const icons = iconList(ctx.icons, short ? 24 : 0);
    const ask =
      (current
        ? `Here is the current draft as JSON:\n${JSON.stringify(current)}\n\nChange it like this: ${request}` +
          (ctx.noNew
            ? ""
            : "\n\n" +
              'If the owner asks for a new or separate page (not a change to this one), reply with only that new page, with its own title and blocks, and add "newPage": true. ' +
              "This page then stays as it is, and the new page appears in the site's menu by itself. " +
              'If they ask for a new page and a change to this page too, make the new page and put the change for this page, as one short instruction in the owner\'s words, in "thenChange" (for example "Add a link to the new Fostering page in the Banner"). It is done straight after.')
        : request) + icons;
    const sees = ctx.picture && canSee(conn);
    const messages = [
      { role: "system", content: short ? shortPrompt(site, KINDS[conn.kind].maxPrompt - ask.length) : systemPrompt(site) },
      {
        role: "user",
        content: sees
          ? [
              { type: "text", text: `The attached picture is a screenshot of ${ctx.picture.what}, as it looks right now with the site's current colours and design. Look at it before you decide what to change, and make sure your change will be visible.` },
              { type: "image", dataUrl: ctx.picture.dataUrl },
              { type: "text", text: ask },
            ]
          : ask,
      },
    ];
    const started = Date.now();
    let reply = await chat(conn, messages, ctx);
    let { page, problems } = validatePage(extractJson(reply));
    let tries = 1;
    if (!page || problems.length) {
      tries = 2;
      const fix = `${(problems.length ? problems : ["It was not valid JSON."]).join("\n- ")}`;
      if (short) {
        // No room to send the bad reply back, so ask again with what to avoid.
        messages[1] = { role: "user", content: `${ask}\n\nA first try had these problems, so avoid them:\n- ${fix}\nReply with only the JSON object.` };
      } else {
        messages.push({ role: "assistant", content: reply.slice(0, 6000) });
        messages.push({ role: "user", content: `That reply had problems:\n- ${fix}\nReply again with only the fixed JSON object.` });
      }
      try {
        reply = await chat(conn, messages, ctx);
        const second = validatePage(extractJson(reply));
        if (second.page) ({ page, problems } = second);
      } catch (e) {
        // A limit hit on the second try keeps the first draft if there was one.
        if (!page) throw e;
      }
    }
    if (!page) {
      // Keep the start of what came back, so a failure like this can be looked into later.
      console.error(`[makePage] no page after ${tries} tries; last reply starts: ${String(reply || "").slice(0, 400).replace(/\s+/g, " ")}`);
      throw new AiError("The AI didn't return a page this time. Try again, or try a different model.");
    }
    const raw = extractJson(reply);
    const newPage = Boolean(current) && !ctx.noNew && raw?.newPage === true;
    const thenChange = newPage && typeof raw?.thenChange === "string" ? raw.thenChange.trim().slice(0, 500) : "";
    return { page, problems, tries, newPage, thenChange, seconds: Math.round((Date.now() - started) / 1000), saw: Boolean(sees) };
  }

  // The AI looks at pictures of the draft it made (computer, and phone when there is one),
  // scores it against a short design checklist and the request, and fixes what scored low.
  // Returns { ok: true, scores } when it looks right, or { page, fixes, scores } with a corrected page.
  // Costs one more request on the owner's plan, so the server caps how often it runs.
  async function reviewPage(conn, request, site, candidate, picture, ctx = {}) {
    const messages = [
      { role: "system", content: systemPrompt(site) },
      {
        role: "user",
        content: [
          {
            type: "text",
            text:
              `You just made this page for the request: "${request}"\n\nThe page as JSON (with the site colours and design it will use):\n${JSON.stringify(candidate)}\n\n` +
              `The attached picture${picture.phone ? "s are screenshots" : " is a screenshot"} of exactly that page as a visitor will see it${picture.phone ? ": the first on a computer, the second on a phone" : ""}. ` +
              "Score it from 1 to 10 on each of these, honestly, like a picky senior designer would:\n" +
              "- match: does it do everything the request asked, part by part? (a retro neon grid asked for, and checks or dots shown, is a 2.) Check the design keys too.\n" +
              "- hierarchy: is it clear what matters most, with one main action to take?\n" +
              "- variety: do the sections have rhythm and different layouts, or is it the same box repeated down the page, or a generic template order?\n" +
              "- spacing: is the space balanced, with no big empty areas and nothing crowded?\n" +
              "- contrast: is every bit of text easy to read on its background?\n" +
              "- art: do the drawings look right, fit the site and stay inside their frames? Are there empty grey photo boxes?\n" +
              (picture.phone ? "- phone: does it still look good and read well on the phone?\n" : "") +
              'If every score is 8 or more, reply with exactly {"ok": true, "scores": {...}}. Otherwise fix the lowest scores first and reply with the whole corrected page JSON in the same format, ' +
              'plus "scores": {...} (for the page as it was) and "fixes": "one short sentence on what you fixed". Only fix real problems you can see; don\'t redo what\'s fine.' +
              iconList(ctx.icons),
          },
          { type: "image", dataUrl: picture.dataUrl },
          ...(picture.phone ? [{ type: "image", dataUrl: picture.phone }] : []),
        ],
      },
    ];
    const started = Date.now();
    const reply = await chat(conn, messages, ctx);
    const j = extractJson(reply);
    const seconds = Math.round((Date.now() - started) / 1000);
    const scores = {};
    if (j?.scores && typeof j.scores === "object")
      for (const [k, v] of Object.entries(j.scores).slice(0, 10)) if (Number.isFinite(Number(v))) scores[String(k).slice(0, 20)] = Math.max(0, Math.min(10, Number(v)));
    if (j && j.ok === true && !Array.isArray(j.blocks)) return { ok: true, seconds, scores };
    const { page } = validatePage(j);
    if (!page) return { ok: true, seconds, scores, unreadable: true };
    const fixes = typeof j.fixes === "string" ? j.fixes.trim().slice(0, 300) : "";
    return { ok: false, page, fixes, seconds, scores };
  }

  return { chat, listModels, makePage, reviewPage };
}

// The icon names the AI may use for this request (from art.mjs iconHints).
function iconList(icons, max = 0) {
  if (!icons || (!icons.line?.length && !icons.pixel?.length)) return "";
  const cut = (l) => (max ? (l || []).slice(0, max) : l || []);
  return `\n\nReady-made icons you can use as "art" (use only these names): line: ${cut(icons.line).join(", ")}. pixel: ${cut(icons.pixel).join(", ")}.`;
}

// The short instructions: the same persona, skills and format in fewer words, kept under room characters.
function shortPrompt(site, room) {
  const facts = [
    "You are Sprout, a friendly website designer. Build one web page as a draft and reply with the page JSON only.",
    site?.siteName ? `The site is called "${site.siteName}".` : "",
    site?.tagline ? `It is about: ${site.tagline}.` : "",
    site?.guide ? `The owner's notes: ${String(site.guide).slice(0, 400)}` : "",
    site?.colors?.main ? `Site colours now: main ${site.colors.main}, second ${site.colors.second || "default"}.` : "",
    site?.design && Object.keys(site.design).length ? `Site design now: ${Object.entries(site.design).map(([k, v]) => `${k} ${v}`).join(", ")}. Keep it unless asked to change the look.` : "",
    !site?.colors?.main && !(site?.design && Object.keys(site.design).length) ? 'The site has no colours or design yet: add "colors" and "design" that fit this kind of site.' : "",
    site?.template?.id ? `The site started from Sprout's "${site.template.id}" template; keep its feel unless asked to change it.` : "",
    site?.direction ? `Art direction so far: ${String(site.direction).slice(0, 300)}` : "",
  ];
  const extra = [
    Array.isArray(site?.recent) && site.recent.length ? `Lately: ${site.recent.slice(-3).map((r) => r.text).join(" ")}` : "",
    site?.pages?.length ? `Other pages: ${site.pages.slice(0, 8).map((p) => `${p.title} (/${p.slug})`).join(", ")}` : "",
  ];
  const core = [...facts, DESIGN_SHORT, FORMAT_SHORT].filter(Boolean).join("\n");
  let out = [...facts, ...extra, DESIGN_SHORT, FORMAT_SHORT].filter(Boolean).join("\n");
  if (out.length > room) out = core;
  return out.slice(0, Math.max(room, 2000));
}

function systemPrompt(site) {
  return [
    PERSONA,
    "",
    "Right now your job is to build one web page as a draft. Reply with the page itself, not a chat message.",
    site?.siteName ? `The site is called "${site.siteName}".` : "",
    site?.tagline ? `It is about: ${site.tagline}.` : "",
    site?.guide ? `The owner's notes for every page on this site (follow them):\n${site.guide}` : "",
    site?.colors?.main || site?.colors?.second
      ? `The site's colours are main ${site.colors.main || "(look default)"} and second ${site.colors.second || "(look default)"}.`
      : "",
    site?.design && Object.keys(site.design).length
      ? `The site's design right now (design keys): ${Object.entries(site.design).map(([k, v]) => `${k} ${v}`).join(", ")} (in words: ${describeDesign(site.design)}). Keep it unless asked to change the look.`
      : "The site uses its look's own design (no design keys set yet).",
    // A fresh site on the default look gets its own colours and design, so two kinds of site never come out the same.
    !site?.colors?.main && !(site?.design && Object.keys(site.design).length) && (!site?.look || site.look === "plain")
      ? 'This site has no colours or design of its own yet, so give it some now even though nobody asked: add "colors" and "design" that fit this kind of site and your direction (font, corners, hero, sections, and a background or pattern if it suits). A candle shop, a motorbike blog and a law firm should not share a palette or font.'
      : "",
    Array.isArray(site?.recent) && site.recent.length
      ? `What happened on the site lately, oldest first (the last line is the newest; an Undo means the page and look went back a step):\n${site.recent.map((r) => `- ${r.text}`).join("\n")}`
      : "",
    site?.pages?.length
      ? `Other pages on this site (link to these with /slug, and keep the same voice):\n${site.pages.map((p) => `- ${p.title} (/${p.slug})`).join("\n")}`
      : "",
    site?.voice ? `How the site sounds so far (match this voice): ${site.voice}` : "",
    site?.template?.id ? templateBrief(site.template.id) : "",
    site?.direction ? `The site's art direction so far (keep to it unless asked to change the look): ${site.direction}` : "",
    DESIGN_RULES,
    FORMAT_GUIDE,
  ]
    .filter(Boolean)
    .join("\n");
}
