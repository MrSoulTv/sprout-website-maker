// Local storage for settings and draft pages. AI connections live in connections.mjs (locked).
// Everything lives in data/ (never committed). Keys are kept apart and never sent back to the browser.
import { readFile, writeFile, mkdir, readdir, chmod, rename } from "node:fs/promises";
import path from "node:path";
import { slugify } from "./blocks.mjs";

export function makeStore(dataDir) {
  const f = (name) => path.join(dataDir, name);
  const pagesDir = path.join(dataDir, "pages");

  async function readJson(file, fallback) {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch {
      return fallback;
    }
  }
  async function writeJson(file, value, secret = false) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(value, null, 2));
    if (secret) await chmod(file, 0o600);
  }

  return {
    settings: () => readJson(f("settings.json"), { step: 1 }),
    saveSettings: (s) => writeJson(f("settings.json"), s),

    // The private AI link: { on, secret, madeAt }. The secret is the password in the link.
    mcp: () => readJson(f("mcp.json"), { on: false, secret: "" }),
    saveMcp: (m) => writeJson(f("mcp.json"), m, true),

    async listPages() {
      let names = [];
      try {
        names = (await readdir(pagesDir)).filter((n) => n.endsWith(".json"));
      } catch {}
      const pages = [];
      for (const n of names) {
        const p = await readJson(path.join(pagesDir, n), null);
        if (p) pages.push({ slug: p.slug, title: p.title, updatedAt: p.updatedAt, by: p.by, versions: p.history?.length || 0, site: p.site || null });
      }
      return pages.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    },
    async getPage(slug) {
      return readJson(path.join(pagesDir, slugify(slug) + ".json"), null);
    },
    // Saves a new draft version. Older versions are kept so a change can be undone.
    // look is the site's colours and design just before this change, so Undo can put them back too.
    async saveDraft(page, meta, look) {
      const slug = slugify(page.slug);
      const file = path.join(pagesDir, slug + ".json");
      const old = await readJson(file, null);
      const step = { title: old?.title, blocks: old?.blocks, updatedAt: old?.updatedAt, by: old?.by, prompt: old?.prompt };
      if (look) step.look = look;
      // A brand-new page keeps one step too, so Undo can take the new page away (and put the look back).
      const history = old ? [...(old.history || []), step].slice(-20) : [{ ...step, isNew: true }];
      // The link to the site's own page (site: {id, slug, hash}) survives AI changes.
      const doc = { ...page, slug, status: "draft", updatedAt: new Date().toISOString(), site: old?.site, ...meta, history };
      await writeJson(file, doc);
      return doc;
    },
    // Records what went live, without adding an undo step.
    async setSite(slug, site) {
      const file = path.join(pagesDir, slugify(slug) + ".json");
      const doc = await readJson(file, null);
      if (!doc) return null;
      doc.site = site;
      await writeJson(file, doc);
      return doc;
    },
    // Undo one step. On a brand-new page that step is making the page, so the page is set aside in
    // data/trash/ (kept, never deleted) when opts.allowRemove is true and it is safe: not the home page,
    // not linked to the live site, and not the only page. Otherwise only the look goes back.
    async undo(slug, opts = {}) {
      const file = path.join(pagesDir, slugify(slug) + ".json");
      const doc = await readJson(file, null);
      if (!doc?.history?.length) return null;
      const last = doc.history[doc.history.length - 1];
      if (last.isNew) {
        let others = 0;
        try {
          others = (await readdir(pagesDir)).filter((n) => n.endsWith(".json") && n !== slugify(slug) + ".json").length;
        } catch {}
        const removable = opts.allowRemove && doc.slug !== "home" && !doc.site && others > 0;
        if (removable) {
          const trash = path.join(dataDir, "trash");
          await mkdir(trash, { recursive: true });
          const stamp = new Date().toISOString().replace(/[:.]/g, "-");
          await rename(file, path.join(trash, `${slugify(slug)}-${stamp}.json`));
          return { ...doc, history: [], removed: true, undoneLook: last.look || null, undoneNew: true };
        }
        // Nothing earlier to go back to, and no look to put back.
        if (!last.look) return null;
      }
      const prev = doc.history.pop();
      const { look, isNew, ...pageBits } = prev;
      const restored = { ...doc, ...(isNew ? {} : pageBits), history: doc.history, updatedAt: new Date().toISOString() };
      // A page that kept its "made new" step with no look has nothing more to undo.
      if (isNew) restored.history = [];
      await writeJson(file, restored);
      return { ...restored, undoneLook: look || null, undoneNew: Boolean(isNew) };
    },
    async logPrompt(entry) {
      await mkdir(dataDir, { recursive: true });
      const { appendFile } = await import("node:fs/promises");
      await appendFile(f("prompt-log.jsonl"), JSON.stringify(entry) + "\n");
    },
  };
}
