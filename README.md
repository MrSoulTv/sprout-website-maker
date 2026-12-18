# Sprout by ChudFungus

A free website maker that runs on your own computer. Tell it what your site is
for, pick a look, connect an AI you already have (or a free one), and it drafts
the pages for you. You change anything by clicking on it, then download the
finished site as a folder of plain web pages you can put online anywhere.

This is **v0.1, a test release**. It works, but it's early. We'd love to hear
what breaks: there's a **Report a problem** link at the top of every page.

## What you need

- A computer with [Node.js](https://nodejs.org/) 18 or newer (Windows, Mac or Linux).
- An AI to write with. See [Pick an AI](#pick-an-ai) below; several are free.

Nothing else to install. Sprout has no packages to download.

## Start it

1. Download this repository (the green **Code** button, then **Download ZIP**) and unzip it.
2. Open a terminal in the folder and run:

   ```sh
   node server.mjs
   ```

   On Mac or Linux you can run `./start.sh` instead.
3. Open <http://127.0.0.1:18360/> in your browser.

Sprout only answers on your own computer. To open it from another computer on
your home network, start it with your computer's home-network address, for
example `HOST=192.168.0.20 node server.mjs`.

Your answers, drafts and connections are saved in the `data` folder next to
Sprout. Keys and sign-ins in there are sealed, and the key that unlocks them is
kept apart from the folder (see [Your keys stay yours](#your-keys-stay-yours)).

## What it does in v0.1

- **Six setup steps:** your site's name and purpose, a look, your AI, and your first pages.
- **Ask for pages in plain words:** "a home page for my dog-walking business" makes a draft. Ask for changes the same way, and undo any change.
- **Edit by clicking:** change words, move and restyle blocks, add cards, photos, buttons and more.
- **Starter templates:** cafes, portfolios, weddings, trades, gaming and more, ready to change.
- **Download my site** (step 6): a zip of plain HTML pages with the fonts and pictures, and a short guide to putting it online for free (for example Cloudflare Pages, Netlify or GitHub Pages).
- **Your own AI link** (optional): a private connector address so Claude Code or another AI app on your computer can read your pages and save drafts. It can't publish or delete anything.
- **Report a problem:** writes up what happened with the details Sprout needs, without your keys or what you typed.

Not in this release: running the full site with its own editor, members and
forum. That needs parts we haven't published yet. Sprout tells you this on
step 6 and offers **Download my site** instead.

## Pick an AI

Each person brings their own access. Sprout never ships a shared key, so your
limits are your own.

**Tested by us:**

| Choice | What it costs |
| --- | --- |
| Your ChatGPT subscription (sign in with ChatGPT) | Your plan |
| A model on your own computer (Ollama, or any OpenAI-style server) | Free |

**Included, still being tested.** These are in Sprout and should work, but we
haven't put them through our full test set yet. If you try one, please tell us
how it went with **Report a problem** (pick "How an AI choice worked"):

| Choice | What it costs |
| --- | --- |
| Puter (sign in, runs through your browser) | Free account with a small monthly allowance |
| Google Gemini, Groq, OpenRouter free models, SambaNova, Cloudflare Workers AI | Free key, daily limits |
| Cerebras, NVIDIA | Trial credits |
| LM Studio, llama.cpp server | Free, on your computer |
| OpenAI, Anthropic, Mistral, Hugging Face, Ollama Cloud | Your own key, paid by use |
| Pollinations | Free, no sign-up; often refuses requests |

Step-by-step setup for each one: [docs/connect-your-ai.md](docs/connect-your-ai.md).
What we found when we tested them: [docs/what-to-expect.md](docs/what-to-expect.md).

## Your keys stay yours

- Keys and sign-ins are sealed with AES-256-GCM in `data/connections.json`.
- The key that unlocks them is kept apart, in `~/.config/sprout/keys/` (or
  wherever `SPROUT_KEY_FILE` points), so a copied `data` folder holds nothing usable.
- Nothing secret is logged, shown in the browser or put in a problem report.
- Sprout keeps under each free service's limits and tells you when they reset.

## Settings you can change

| Setting | What it does |
| --- | --- |
| `PORT` | The port Sprout listens on (default 18360) |
| `HOST` | The address Sprout listens on (default 127.0.0.1) |
| `DATA_DIR` | Where your answers, drafts and connections are saved |
| `SPROUT_KEY_FILE` | Where the unlocking key is kept |
| `SPROUT_ISSUES_URL` | The GitHub issues page that Report a problem opens (default: this project's; set it empty to hide the button) |

## Check it works

```sh
node test/export-test.mjs      # Download my site, on every template
node test/browser-ai-test.mjs  # the in-browser AI path
node test/report-test.mjs      # Report a problem and error handling
bash tests/run_mcp_full.sh     # your own AI link (needs Python 3)
```

Each test starts its own Sprout on a spare port with an empty data folder, so
it never touches your own.

## For AI helpers

- `skills/sprout/SKILL.md`: a Claude skill for planning and building Sprout pages
- `skills/prompts/chatgpt.txt`: the same for ChatGPT instructions
- `skills/prompts/local-model.txt`: a short system prompt for a model on your computer
- `docs/mcp-tools.md`: what each tool on your own AI link does

## Licence

Sprout by ChudFungus. Copyright (C) 2026 Mr Soul (MrSoulTv).

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option) any
later version. It is distributed in the hope that it will be useful, but
WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
FITNESS FOR A PARTICULAR PURPOSE. See the full text in [LICENSE](LICENSE).

In plain words: anyone may use, change, build on and sell it, but if they share
a changed copy, or run a changed copy as a website other people use, they must
offer their source code under the same licence.

Parts Sprout uses, and their own licences, are listed in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
