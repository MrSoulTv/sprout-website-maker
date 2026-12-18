// The real site behind the Start button: the same Payload editor and Astro
// builder as chudfungus.com, run with Docker on this computer, but empty,
// with its own secrets, its own data folder and the website maker's own
// plain design (site/theme), not ChudFungus's. No shared accounts, no tunnel.
// Members and the forum run beside it in their own small container (site/people).
import { styleCss } from "./design.mjs";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, copyFile, chmod, access, rename, cp, rm, readdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";

const exists = (p) => access(p).then(() => true, () => false);

// The site's containers read the design as other users, so it must be readable by all.
async function openUp(dir) {
  await chmod(dir, 0o755);
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await openUp(p);
    else if (e.isFile()) await chmod(p, 0o644);
  }
}

export function makeSite({ dataDir, templateDir, host }) {
  const dir = path.join(dataDir, "site");
  const cfg = {
    project: process.env.MAKER_SITE_PROJECT || "websitemaker-site",
    cmsImage: process.env.MAKER_CMS_IMAGE || "sprout-cms:20261217",
    builderImage: process.env.MAKER_BUILDER_IMAGE || "chudfungus-builder:dark-bento-20261216",
    webImage: "nginx:stable-alpine",
    // Members and forum (site/people): plain Node with its built-in SQLite.
    peopleImage: process.env.MAKER_PEOPLE_IMAGE || "node:24-bookworm-slim",
    tunnelImage: process.env.MAKER_TUNNEL_IMAGE || "cloudflare/cloudflared:latest",
    // For testing on a computer that must not download anything new.
    noPull: process.env.MAKER_NO_PULL === "yes",
    bind: process.env.SITE_BIND || host || "127.0.0.1",
    port: Number(process.env.SITE_PORT || 18362),
  };
  const origin = `http://${cfg.bind}:${cfg.port}`;
  let job = { state: "idle", step: "", error: "", log: "" };

  function run(args, { input, timeout = 15 * 60 * 1000 } = {}) {
    return new Promise((resolve) => {
      const child = spawn("docker", args, { cwd: dir, stdio: ["pipe", "pipe", "pipe"] });
      let out = "", err = "";
      const t = setTimeout(() => child.kill("SIGTERM"), timeout);
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.on("error", (e) => (clearTimeout(t), resolve({ code: -1, out, err: String(e.message) })));
      child.on("close", (code) => (clearTimeout(t), resolve({ code, out, err })));
      child.stdin.end(input || "");
    });
  }
  const compose = (args, opts) => run(["compose", "-p", cfg.project, "-f", "compose.yaml", "--env-file", ".env", ...args], opts);
  const note = (s) => (job.log = (job.log + s + "\n").slice(-4000));

  async function online() {
    try {
      return JSON.parse(await readFile(path.join(dir, "online.json"), "utf8"));
    } catch {
      return null;
    }
  }

  // Set or remove one line of .env, keeping the rest (and the secrets) as they are.
  async function setEnv(key, value) {
    const file = path.join(dir, ".env");
    const lines = (await readFile(file, "utf8").catch(() => "")).split("\n").filter((l) => l && !l.startsWith(key + "="));
    if (value != null) lines.push(`${key}=${value}`);
    await writeFile(file, lines.join("\n") + "\n", { mode: 0o600 });
    await chmod(file, 0o600);
  }

  function composeFile(onl) {
    return `# Made by Sprout. Changes here are replaced on the next Start.
name: ${cfg.project}
services:
  web:
    image: ${cfg.webImage}
    restart: unless-stopped
    ports: ["${cfg.bind}:${cfg.port}:8080"]
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - output:/output:ro
    depends_on: [cms, people]
  cms:
    image: ${cfg.cmsImage}
    restart: unless-stopped
    env_file: .env
    environment:
      SQLITE_URL: file:/data/cms.sqlite
      MEDIA_DIR: /data/media
      QUEUE_DIR: /queue
      COPY_LOCAL_LOGIN: "yes"
      COPY_LABEL: website-maker
    volumes:
      - ./data:/data
      - queue:/queue
      - ./seed.json:/app/seed.json:ro
      - ./seed.ts:/app/seed.ts:ro
      - ./maker-owner.ts:/app/maker-owner.ts:ro
      - ./maker-pages.ts:/app/maker-pages.ts:ro
  builder:
    image: ${cfg.builderImage}
    restart: unless-stopped
    environment:
      BUILD_SECRET: \${BUILD_SECRET}
      SITE_ORIGIN: \${SITE_ORIGIN}
    volumes:
      - output:/output
      - queue:/queue
      - ./theme/src:/site/src:ro
      - ./theme/public:/site/public:ro
      - ./theme/astro.config.mjs:/site/astro.config.mjs:ro
    depends_on: [cms]
  people:
    image: ${cfg.peopleImage}
    restart: unless-stopped
${typeof process.getuid === "function" ? `    user: "${process.getuid()}:${process.getgid()}"\n` : ""}    command: ["node", "/app/server.mjs"]
    environment:
      PEOPLE_KEY: \${PEOPLE_KEY}
      SITE_ORIGIN: \${SITE_ORIGIN}
      TRUST_CF: "${onl ? "yes" : ""}"
      SITE_JSON: /data/site.json
    volumes:
      - ./people:/app:ro
      - ./people-data:/data
${onl ? `  tunnel:
    image: ${cfg.tunnelImage}
    restart: unless-stopped
    command: tunnel --no-autoupdate run
    environment:
      TUNNEL_TOKEN: \${TUNNEL_TOKEN}
    depends_on: [web]
` : ""}volumes: { output: {}, queue: {} }
`;
  }

  function seedFor(settings) {
    const name = settings.siteName || "My new site";
    const tagline = settings.tagline || "A new site, made with Sprout.";
    const page = (slug, title, summary, body) => ({ slug, title, summary, category: "pages", eyebrow: name, statusText: "", publishedAt: null, body });
    return {
      pages: [
        page("about", "About", tagline, `Welcome to ${name}. This page is a starting point: change it in the editor, or ask the AI to rewrite it.`),
        page("contact", "Contact", "How to get in touch.", "Add your contact details here."),
        page("404", "Page not found", "This page may have moved.", "Try the menu at the top of the page."),
      ],
      settings: {
        footer: name,
        nav: [{ label: "About", href: "/about/" }, { label: "Help", href: "/help/" }, { label: "Contact", href: "/contact/" }],
        sections: [],
        discord: "",
        donate: /^https:\/\//.test(settings.supportLink || "") ? settings.supportLink : "",
        announcement: "",
        maintenance: false,
        footerLinks: [{ label: "About", href: "/about/" }],
      },
      redirects: [],
    };
  }

  async function prepare(settings) {
    await mkdir(path.join(dir, "data"), { recursive: true });
    const onl = await online();
    const envFile = path.join(dir, ".env");
    if (!(await exists(envFile))) {
      const secret = () => randomBytes(32).toString("hex");
      await writeFile(envFile, `PAYLOAD_SECRET=${secret()}\nBUILD_SECRET=${secret()}\nSITE_ORIGIN=${origin}\n`, { mode: 0o600 });
    } else {
      // Keep the secrets; follow the address if it changed.
      await setEnv("SITE_ORIGIN", onl ? `https://${onl.hostname}` : origin);
    }
    // Older sites get the members' key on their next Start.
    if (!/^PEOPLE_KEY=/m.test(await readFile(envFile, "utf8"))) await setEnv("PEOPLE_KEY", randomBytes(32).toString("hex"));
    await chmod(envFile, 0o600);
    await writeFile(path.join(dir, "compose.yaml"), composeFile(onl));
    // Members and forum: the code is replaced on every Start; the data folder is kept.
    await rm(path.join(dir, "people"), { recursive: true, force: true });
    await cp(path.join(templateDir, "people"), path.join(dir, "people"), { recursive: true });
    await openUp(path.join(dir, "people"));
    await mkdir(path.join(dir, "people-data"), { recursive: true });
    await chmod(path.join(dir, "people-data"), 0o700);
    // Written in place (not replaced), so the running service sees a new name.
    await writeFile(path.join(dir, "people-data", "site.json"), JSON.stringify({ name: settings.siteName || "My new site" }), { mode: 0o600 });
    for (const f of ["nginx.conf", "seed.ts", "maker-owner.ts", "maker-pages.ts"]) await copyFile(path.join(templateDir, f), path.join(dir, f));
    // The design: replaced on every Start, so updates to the website maker reach the site.
    await rm(path.join(dir, "theme"), { recursive: true, force: true });
    await cp(path.join(templateDir, "theme"), path.join(dir, "theme"), { recursive: true });
    await writeFile(
      path.join(dir, "theme", "src", "site.json"),
      JSON.stringify({ name: settings.siteName || "My new site", tagline: settings.tagline || "" }),
    );
    await writeFile(path.join(dir, "theme", "public", "sprout-colors.css"), styleCss(settings.colors, settings.design));
    await openUp(path.join(dir, "theme"));
    // The starter pages only matter on the very first start.
    if (!(await exists(path.join(dir, "data", "cms.sqlite"))))
      await writeFile(path.join(dir, "seed.json"), JSON.stringify(seedFor(settings), null, 2));
    else if (!(await exists(path.join(dir, "seed.json")))) await writeFile(path.join(dir, "seed.json"), JSON.stringify(seedFor(settings)));
  }

  async function dockerVersion() {
    const r = await run(["version", "--format", "{{.Server.Version}}"], { timeout: 15000 }).catch(() => null);
    return r && r.code === 0 ? r.out.trim() : "";
  }

  async function missingImages() {
    const missing = [];
    for (const img of [cfg.cmsImage, cfg.builderImage, cfg.webImage, cfg.peopleImage, ...((await online()) && cfg.noPull ? [cfg.tunnelImage] : [])]) {
      const r = await run(["image", "inspect", "--format", "{{.Id}}", img], { timeout: 15000 });
      if (r.code !== 0) missing.push(img);
    }
    return missing;
  }

  async function containers() {
    if (!(await exists(path.join(dir, "compose.yaml")))) return [];
    const r = await compose(["ps", "-a", "--format", "json"], { timeout: 20000 });
    if (r.code !== 0) return [];
    const text = r.out.trim();
    if (!text) return [];
    const list = text.startsWith("[") ? JSON.parse(text) : text.split("\n").map((l) => JSON.parse(l));
    return list.map((c) => ({ service: c.Service, state: c.State, status: c.Status }));
  }

  async function owner() {
    try {
      return JSON.parse(await readFile(path.join(dir, "owner.json"), "utf8"));
    } catch {
      return null;
    }
  }

  // Can this computer run the full site? Checked at most once a minute, since
  // each check asks Docker. Without Docker or the site's parts, Sprout still
  // works: "Download my site" gives plain web pages instead.
  let readyCache = { at: 0, value: null };
  async function ready() {
    if (readyCache.value && Date.now() - readyCache.at < 60000) return readyCache.value;
    await mkdir(dir, { recursive: true }).catch(() => {});
    const docker = Boolean(await dockerVersion());
    const missing = docker ? await missingImages() : [];
    readyCache = { at: Date.now(), value: { docker, missing } };
    return readyCache.value;
  }

  async function status() {
    const list = await containers();
    const up = list.filter((c) => c.state === "running").map((c) => c.service);
    const running = ["web", "cms", "builder"].every((s) => up.includes(s));
    const own = await owner();
    const onl = await online();
    return {
      running,
      made: (await exists(path.join(dir, "seeded.json"))) || (await exists(path.join(dir, "data", "cms.sqlite"))),
      services: list,
      url: origin + "/",
      admin: origin + "/admin",
      owner: own ? { email: own.email, at: own.at } : null,
      members: up.includes("people"),
      online: onl
        ? { hostname: onl.hostname, url: `https://${onl.hostname}/`, admin: `https://${onl.hostname}/admin`, tunnel: (list.find((c) => c.service === "tunnel") || {}).state || "not running", at: onl.at }
        : null,
      job: { state: job.state, step: job.step, error: job.error },
      ready: await ready(),
    };
  }

  // Bump when site/seed.ts gains a form, so older sites get it on their next Start.
  const FORMS_VERSION = 2;

  async function startJob(settings) {
    if (job.state === "running") return;
    job = { state: "running", step: "Checking Docker", error: "", log: "" };
    try {
      await mkdir(dir, { recursive: true });
      if (!(await dockerVersion())) throw new Error("Docker isn't running on this computer. Start Docker, then press Start again.");
      job.step = "Checking the site's parts";
      const missing = await missingImages();
      if (missing.length) throw new Error("This computer doesn't have the site's parts yet: " + missing.join(", "));
      job.step = "Writing the site's settings";
      await prepare(settings);
      if (!(await exists(path.join(dir, "data", "cms.sqlite")))) {
        job.step = "Making the empty site (first start only)";
        const r = await compose(["run", "--rm", "--no-deps", "-T", "-e", "CMS_SCHEMA_INIT=yes", "cms", "sh", "init-cms.sh"]);
        note(r.out.slice(-1500) + r.err.slice(-1500));
        if (r.code !== 0) {
          // Move the half-made database aside, so the next Start can try again cleanly.
          const stamp = new Date().toISOString().replace(/[:.]/g, "-");
          for (const f of ["cms.sqlite", "cms.sqlite-journal"])
            await rename(path.join(dir, "data", f), path.join(dir, "data", `${f}.failed-${stamp}`)).catch(() => {});
          throw new Error("The first-time setup stopped. Details are in the log. Press Start to try again.");
        }
        await writeFile(path.join(dir, "seeded.json"), JSON.stringify({ at: new Date().toISOString(), forms: FORMS_VERSION }));
      } else {
        // Sites made before a new form existed (like the issue report) get it once.
        const mark = JSON.parse(await readFile(path.join(dir, "seeded.json"), "utf8").catch(() => "{}"));
        if ((mark.forms || 1) < FORMS_VERSION) {
          job.step = "Adding new forms";
          const r = await compose(["run", "--rm", "--no-deps", "-T", "-e", "SEED_FORMS_ONLY=yes", "cms", "npm", "run", "seed"]);
          note(r.out.slice(-1500) + r.err.slice(-1500));
          if (r.code === 0) await writeFile(path.join(dir, "seeded.json"), JSON.stringify({ ...mark, forms: FORMS_VERSION }));
        }
      }
      job.step = "Starting the site";
      const up = await compose(["up", "-d", "--remove-orphans", ...(cfg.noPull ? ["--pull", "never"] : [])]);
      note(up.err.slice(-1500));
      if (up.code !== 0) throw new Error("The site didn't start. Details are in the log.");
      // Rebuild the pages, so a new name or design shows straight away.
      await compose(["restart", "builder"], { timeout: 120000 });
      // Members and forum pick up their new code the same way.
      await compose(["restart", "people"], { timeout: 60000 });
      job = { ...job, state: "done", step: "Running" };
    } catch (e) {
      job = { ...job, state: "failed", error: e.message };
    }
  }

  // Cloudflare Tunnel: the person makes the tunnel in their own Cloudflare
  // account and pastes its install command here. Only the token is kept, in
  // .env (readable by this account only). Nothing here talks to Cloudflare's
  // own settings; the tunnel container just connects out.
  function readToken(text) {
    const m = String(text || "").match(/eyJ[A-Za-z0-9+/_=-]{40,}/);
    if (!m) return null;
    try {
      const j = JSON.parse(Buffer.from(m[0], "base64").toString("utf8"));
      return j && typeof j.t === "string" && typeof j.a === "string" && typeof j.s === "string" ? { token: m[0], tunnelId: j.t } : null;
    } catch {
      return null;
    }
  }
  const HOST_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

  async function goOnline(settings, { token: pasted, hostname }) {
    if (job.state === "running") return { error: "Wait for the current step to finish." };
    const host = String(hostname || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!HOST_RE.test(host)) return { error: "Type the address like www.mybakery.com, without https://." };
    const t = readToken(pasted);
    if (!t) return { error: "That doesn't look like a tunnel command from Cloudflare. Copy the whole command it shows and paste it again." };
    if (!(await exists(path.join(dir, "seeded.json"))) && !(await exists(path.join(dir, "data", "cms.sqlite"))))
      return { error: "Start your site first, then connect it." };
    job = { state: "running", step: "Connecting to Cloudflare", error: "", log: "" };
    const wasRunning = (await status()).running;
    (async () => {
      try {
        await setEnv("TUNNEL_TOKEN", t.token);
        await writeFile(path.join(dir, "online.json"), JSON.stringify({ hostname: host, tunnelId: t.tunnelId, at: new Date().toISOString() }), { mode: 0o600 });
        await prepare(settings);
        if (!cfg.noPull) job.step = "Getting Cloudflare's connector (first time only)";
        const up = await compose(["up", "-d", "--remove-orphans", ...(cfg.noPull ? ["--pull", "never"] : [])]);
        note(up.err.slice(-1500));
        if (up.code !== 0) throw new Error("The connection didn't start. Details are in the log.");
        await compose(["restart", "builder"], { timeout: 120000 });
        job = { ...job, state: "done", step: "Connected" };
      } catch (e) {
        // Put things back as they were, so a failed try leaves no half-connected site.
        await rm(path.join(dir, "online.json"), { force: true }).catch(() => {});
        await setEnv("TUNNEL_TOKEN", null).catch(() => {});
        await prepare(settings).catch(() => {});
        if (wasRunning) await compose(["up", "-d", "--remove-orphans", ...(cfg.noPull ? ["--pull", "never"] : [])]).catch(() => {});
        const noImage = /No such image|pull access denied|failed to resolve|i\/o timeout|TLS handshake/i.test(job.log);
        job = {
          ...job,
          state: "failed",
          error: noImage
            ? "Couldn't get Cloudflare's connector. Check this computer is online, then choose Connect again. Nothing was changed."
            : e.message + " Nothing was changed.",
        };
      }
    })();
    return { ok: true };
  }

  async function goOffline(settings) {
    if (job.state === "running") return { error: "Wait for the current step to finish." };
    await rm(path.join(dir, "online.json"), { force: true });
    await setEnv("TUNNEL_TOKEN", null);
    await prepare(settings);
    const r = await compose(["up", "-d", "--remove-orphans", ...(cfg.noPull ? ["--pull", "never"] : [])]);
    note(r.err.slice(-1500));
    return r.code === 0 ? { ok: true } : { error: "Disconnected, but the site didn't restart. Press Start." };
  }

  // Ask the public address for the home page, the way a visitor would.
  async function check() {
    const onl = await online();
    if (!onl) return { ok: false, text: "Your site isn't connected yet." };
    try {
      const r = await fetch(`https://${onl.hostname}/`, { redirect: "manual", signal: AbortSignal.timeout(12000) });
      const body = r.status === 200 ? await r.text() : "";
      const viaCf = /cloudflare/i.test(r.headers.get("server") || "");
      if (r.status === 200 && /<title>/i.test(body)) return { ok: true, text: `Your site is online at https://${onl.hostname}/.` };
      if (r.status === 530 || r.status === 502 || r.status === 1033)
        return { ok: false, text: "Cloudflare answered, but it can't reach this computer yet. Check the route's Service URL is http://web:8080, then try again in a minute." };
      if (r.status >= 300 && r.status < 400) return { ok: false, text: `The address sends visitors somewhere else (${r.status}). Check the route in Cloudflare.` };
      return { ok: false, text: `The address answered with code ${r.status}${viaCf ? " from Cloudflare" : ""}. Check the route in Cloudflare.` };
    } catch {
      return { ok: false, text: "That address didn't answer. A new domain can take a few hours to start working; check the route in Cloudflare too." };
    }
  }

  async function stop() {
    const r = await compose(["stop"], { timeout: 120000 });
    return r.code === 0;
  }

  // The simple editor's link to the site's pages (list, get, save). One
  // request at a time, so two saves never race each other.
  let pageQueue = Promise.resolve();
  function pages(request) {
    const run = pageQueue.then(async () => {
      const r = await compose(["exec", "-T", "cms", "npx", "--no-install", "tsx", "maker-pages.ts"], {
        input: JSON.stringify(request),
        timeout: 120000,
      });
      const last = r.out.trim().split("\n").pop() || "";
      try {
        return JSON.parse(last);
      } catch {
        return { ok: false, error: r.code === 0 ? "No answer from the site." : "Start your site on step 5 first." };
      }
    });
    pageQueue = run.catch(() => {});
    return run;
  }

  // The site's members and forum: Sprout's own small link to them.
  async function people(request) {
    const r = await compose(["exec", "-T", "people", "node", "/app/admin.mjs"], { input: JSON.stringify(request), timeout: 60000 });
    const last = r.out.trim().split("\n").pop() || "";
    try {
      return JSON.parse(last);
    } catch {
      return { ok: false, error: "Start your site on step 5 first." };
    }
  }

  async function setOwner(email, password) {
    const r = await compose(["exec", "-T", "cms", "npx", "--no-install", "tsx", "maker-owner.ts"], {
      input: JSON.stringify({ email, password }),
      timeout: 180000,
    });
    const last = r.out.trim().split("\n").pop() || "";
    let result;
    try {
      result = JSON.parse(last);
    } catch {
      result = { ok: false, error: r.code === 0 ? "No answer from the site." : "The site needs to be running first." };
    }
    if (result.ok) {
      await writeFile(path.join(dir, "owner.json"), JSON.stringify({ email: result.email, at: new Date().toISOString() }), { mode: 0o600 });
      // The same sign-in owns the members' area and forum. If that part isn't
      // running yet, the editor sign-in still counts; the next save catches up.
      const m = await people({ action: "owner", email, password });
      result.members = !!m.ok;
    }
    return result;
  }

  // Finish setup: puts the latest name, tagline and colours on the running site
  // and rebuilds its pages. Drafts are not touched; those go live with Publish.
  async function apply(settings) {
    const s = await status();
    if (!s.running) return { ok: false, error: "Start your site in step 5 first. Then Finish setup puts your choices on it." };
    const theme = path.join(dir, "theme");
    // The design is refreshed too, so updates to the website maker reach the site.
    await rm(theme, { recursive: true, force: true });
    await cp(path.join(templateDir, "theme"), theme, { recursive: true });
    await openUp(theme);
    await writeFile(path.join(theme, "src", "site.json"), JSON.stringify({ name: settings.siteName || "My new site", tagline: settings.tagline || "" }));
    await writeFile(path.join(theme, "public", "sprout-colors.css"), styleCss(settings.colors, settings.design));
    await chmod(path.join(theme, "src", "site.json"), 0o644);
    await chmod(path.join(theme, "public", "sprout-colors.css"), 0o644);
    await writeFile(path.join(dir, "people-data", "site.json"), JSON.stringify({ name: settings.siteName || "My new site" }), { mode: 0o600 });
    const r = await compose(["restart", "builder"], { timeout: 120000 });
    if (r.code !== 0) return { ok: false, error: "The site didn't rebuild just now. Try Finish setup again in a minute." };
    return { ok: true, url: s.url, admin: s.admin };
  }

  return {
    cfg,
    status,
    apply,
    start: (settings) => (startJob(settings), status()),
    stop,
    setOwner,
    people,
    pages,
    goOnline,
    goOffline,
    check,
    log: () => job.log,
  };
}
