# Connect your AI to Sprout

Sprout by ChudFungus works with the AI you already use. There are two ways in:

- **The prompt box** inside Sprout. Step 4, "Connections", is where you add the AIs your site may use, and the prompt box has an "AI to use" picker. Sprout's helper persona is built in, so there's nothing to paste.
- **Your private AI link** (step 4, "Your private AI link"). Paste it into an AI app as a connector, sometimes called an MCP server. That AI can then read your pages and save drafts. It can't publish or delete anything.

Whichever way you pick, the AI only makes drafts. You look at them in Sprout's editor and press Publish yourself.

The skill pack has the same helper for every AI:

- `skills/sprout/SKILL.md`: a skill for Claude
- `skills/prompts/chatgpt.txt`: instructions for ChatGPT
- `skills/prompts/local-model.txt`: a short system prompt for a model on your computer
- `docs/mcp-tools.md`: what each tool on the private AI link does

On the getting-started page you can open all of these from step 4.

## Claude

**Claude Code on the same computer** (works today):

1. On step 4, turn on your private AI link and copy it.
2. Run `claude mcp add --transport http sprout <your link>`.
3. Copy the `skills/sprout` folder into `~/.claude/skills/`, so Claude knows how to plan and build Sprout pages.
4. Ask Claude something like "Plan a home page for my site with Sprout."

**The Claude app** (web, desktop or phone): Claude adds custom connectors in its settings, but it reaches them over the internet, so the link has to work from outside your home over https. Sprout's private AI link only works on your own computer or home network for now. Putting it online safely is on Sprout's to-do list. Until then, use the prompt box or Claude Code. Where your Claude app lets you add skills, you can still upload the `skills/sprout` folder (zipped) so Claude can help you plan.

## ChatGPT

**Your ChatGPT plan in the prompt box** (optional; needs your own paid ChatGPT plan):

1. On step 4, "Connections", under "Add an AI", pick "ChatGPT subscription" and press "Add, then Continue with ChatGPT".
2. Press "Continue with ChatGPT" on it and sign in to ChatGPT in the tab that opens. This uses OpenAI's own "Sign in with ChatGPT" for open-source tools, under Sprout's own name.
3. Your browser then goes to an address starting with http://127.0.0.1:18455. If you're signing in on the computer Sprout runs on, Sprout picks it up by itself. Otherwise the page won't load; copy that whole address from the address bar, paste it into Sprout and press "Finish signing in".
4. Press "Load models", pick one and press "Save model". Then type what you want on step 6, "Build your pages".

Your sign-in is locked in this site's own data and only your own requests use it. Your site's visitors never use your plan, and Sprout never uses it in the background. "Manage usage" next to the prompt box opens your ChatGPT settings. Sign out or Remove ends it.

**Through Odysseus** (only if you already run it): add "Odysseus (optional)" in Connections with its address and an Odysseus API token that can chat.

**In ChatGPT itself**: paste `skills/prompts/chatgpt.txt` into a GPT's or a project's instructions so it plans and writes the way Sprout's helper does. To let it save drafts, ChatGPT needs the private AI link as a connector, and like Claude it reaches connectors over the internet. That waits for the same "put the link online safely" step.

## Tested, and still being tested

We've tested Sprout with a ChatGPT subscription and with models on our own computer. Everything else below is included so you can use it now, but it's **still being tested**. In Connections each choice shows a "Tested" or "Still being tested" badge. If you try one, please use **Report a problem** in Sprout (pick "How an AI choice worked") to tell us how it went, good or bad.

## Free AI choices

Sprout never ships an AI key of its own. Every choice below uses your own free access, so the limits are yours and nobody else's testing uses them up. In Sprout, open step 4, "Connections", pick the service under "Add an AI", follow the "Get your key here" link to the service's own key page, paste the key and press Add. Sprout picks a sensible model for you, and "Load models" shows the rest.

| Choice | What you need | Free limits (Dec 2026, check the service's page) | Good to know |
|---|---|---|---|
| Google Gemini | Google sign-in, no card, 18+ | about 5 a minute, 100 a day | Can look at a picture of your draft. Google may read free-tier requests to improve its products. Not free in the EU, EEA or UK. |
| Groq | Email sign-up, no card | about 10 a minute, 100 a day | Very fast. Groq says it doesn't train on your requests. |
| OpenRouter (free models) | Email sign-up, no card | about 20 a minute, 50 a day | Sprout only offers models ending in `:free`, so nothing is charged. The free list changes often. |
| Cloudflare Workers AI | Cloudflare account, account ID and an API token with Workers AI access | 10,000 free units a day | Bigger models use the daily units faster. |
| SambaNova Cloud | Email sign-up, no card | about 20 a minute, 20 a day | Big open models, free. |
| Pollinations (experimental) | Nothing | one reply about every 45 seconds | No account at all, but on 17 Dec 2026 it refused every real request. Treat it as a maybe. |

**Puter** (free account, no key): add "Puter" in Connections. A bar appears at the top of Sprout's page with **Sign in to Puter**; press it and sign in or make a free Puter account in the window that opens. Puter's AI then runs through Sprout's page in your browser, so keep that page open while it writes. Free Puter accounts get a small monthly allowance; Puter's own terms apply.

**Trial credits:** Cerebras and NVIDIA give new accounts some free credit. Sprout works with them until the credit runs out. Cerebras asks for a card when you sign up.

**Your own paid key:** OpenAI, Anthropic, Mistral, Hugging Face and Ollama Cloud charge for what you use, on your own account.

Sprout keeps under each limit, stops before you run out and says when it starts again. You can change the limits under "Key and limits". Paid keys (OpenAI, Anthropic, Mistral) and your own ChatGPT plan work too.

Keep your key to yourself. Don't put it in a shared folder, a screenshot or a GitHub post.

## An AI on your own computer

A model on your own computer is free, private and has no daily limit. It needs a computer with enough memory; models of about 8 billion parameters or more give usable pages.

**Ollama**: install Ollama, run `ollama pull` with a model name, then add "Ollama on this computer" in Connections and press "Load models".

**LM Studio**: download a model in LM Studio, turn on its local server (Developer tab), and set the context length to 16,000 or more. Then add "LM Studio on this computer" in Connections. Its address is http://127.0.0.1:1234/v1 unless you changed it.

**llama.cpp server**: start `llama-server` with your model and a context of 16,000 or more (`-c 16384`). Then add "llama.cpp server on this computer". Its address is http://127.0.0.1:8080/v1 unless you changed the port.

**Find models on this computer**: if Ollama, LM Studio or llama.cpp server is already running, press "Find models on this computer" in Connections. Sprout lists their models, marks the ones running now, and adds the one you pick. It only reads the lists; it never downloads or starts a model.

**Anything else that speaks the OpenAI format** (llama.cpp's server, vLLM, a service you host): add "Any OpenAI-style service", put its address ending in `/v1`, add a key if it needs one, then pick the model.

If Sprout says "Nothing answered at …", the program isn't running or its server is off.

Small models can be slow and make plainer pages. Sprout gives them a shorter set of instructions when a service asks for it, and checks every page they make; if a page breaks Sprout's format it asks the AI once more before giving up.

## Sprout's skills go with every AI

Whatever AI you connect, Sprout sends it the same helper skills: how to plan a site, the design rules and the page format. You don't paste anything. The same skills are in the skill pack (above) for AIs you use outside Sprout.

Part of Sprout by ChudFungus. Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
