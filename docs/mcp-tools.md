# Sprout's AI tools

Sprout by ChudFungus gives each site a private AI link: an MCP server at `/mcp/<secret>` on Sprout's getting-started page (turn it on under "Your private AI link" on step 4). Any AI app that takes an MCP connector can use it. The link only makes drafts: there is no publish tool and no delete tool, and the owner can turn the link off or make a new one at any time.

This page is made from the tools' own definitions by `node tools/make-skill-pack.mjs`, so it always matches the code.

## Tools

### get_site

The site's name, one-line description, look, language, and the stock template it started from (its purpose, page plan and look).

Reads only.

No inputs.

### get_page_format

How a page is written: the block types and their fields. Read this before saving a draft.

Reads only.

No inputs.

### list_pages

All draft pages, newest first.

Reads only.

No inputs.

### get_page

One draft page's title and blocks.

Reads only.

| Input | Needed | Type | What it is |
|---|---|---|---|
| slug | yes | string |  |

### save_draft

Save a page as a draft. Give a slug that already exists to change that page (the old version is kept and can be undone), or a new slug for a new page. Nothing is published; the owner publishes.

Saves a draft; never publishes.

| Input | Needed | Type | What it is |
|---|---|---|---|
| page | yes | object |  |

### undo_draft

Put a draft page back to its previous version.

Saves a draft; never publishes.

| Input | Needed | Type | What it is |
|---|---|---|---|
| slug | yes | string |  |

### save_image

Save a picture to the site so a page can show it. Give it as a file from the chat (image), a public https link (url), or base64 data (data). Returns a src like /media/ab12cd34ef56ab78.png: put that in an Image block's src (or a Hero or card picture) and save the page with save_draft. PNG, JPEG, WebP or GIF, up to 8 MB. Nothing is published.

Saves a draft; never publishes.

| Input | Needed | Type | What it is |
|---|---|---|---|
| image | no | object | A picture file from the conversation. |
| url | no | string | A public https link to the picture. |
| data | no | string | The picture as base64 (no data: prefix needed). |

## The page format

{"direction": {...}, "title": "page title", "slug": "short-url-name", "blocks": [ ...1 to 16 blocks... ]}
"direction" comes first: your art direction, in short phrases, planned before you write the page:
{"mood": "...", "motif": "one visual idea that repeats", "type": "how the lettering feels", "palette": "...", "plan": "the sections in order, each with its layout"}
Each block is {"type": T, ...fields}. Allowed types and fields:
- Hero: title, body, eyebrow (optional small text above the title), label and href (optional main button),
  layout: "split" (text beside the drawing), "center" (centred, drawing above) or "cover" (a big centred statement)
- Text: title (optional), body (plain text, blank lines split paragraphs),
  layout: "plain", "split" (heading in a side column, text beside it) or "quote" (body is one short quote or testimonial shown big; title is who said it)
- Cards: title (optional), items: [{"title": "...", "body": "..."}] (2 to 6 items),
  layout: "grid", "list" (rows with the drawing on the left), "feature" (first card big, the rest beside it),
  "gallery" (big drawings with short captions) or "steps" (numbered steps)
  "rows" (big drawing beside the words, alternating sides: good for 2 to 4 key features) or "columns" (two airy columns of short features, no boxes)
- Stats: title (optional), items: [{"value": "120+", "label": "games to play"}] (2 to 4 items: big numbers, a scoreboard or key facts),
  layout: "row" (the usual) or "band" (a bold coloured strip of numbers)
- Banner: title, body, label, href (a bold coloured band with one button that asks the visitor to act; good near the end)
- Button: label, href (a page path like /contact or an https:// link, or tel:/mailto:)
- Image: src (leave "" if you have no real image), alt, caption
- Divider: no fields
Blocks real sites need (use them when the site calls for them instead of squeezing everything into Cards):
- Menu: title, body (optional short intro), items: [{"name": "Flat white", "note": "Double shot, house blend", "price": "$5", "group": "Coffee"}]
  (1 to 30: a food or drinks menu, or a price list for services; "group" puts items under small headings),
  layout: "list" or "columns" (two columns, good for long menus)
- FAQ: title, items: [{"q": "Do you take walk-ins?", "a": "Yes, until 4 pm."}] (1 to 12 questions and answers)
- Quotes: title (optional), items: [{"quote": "...", "name": "Sam P.", "role": "Regular since 2019"}] (1 to 6 short reviews or testimonials),
  layout: "grid" or "single" (one big quote)
- Hours: title, body (optional note like "Public holidays by appointment"), items: [{"day": "Mon to Fri", "time": "7 am to 3 pm"}] (1 to 10 rows)
- Team: title, items: [{"name": "...", "role": "...", "body": "one line about them", "art": ...}] (1 to 8 people), layout: "grid" or "list"
- Products: title, items: [{"name": "...", "price": "$24", "body": "one line", "label": "Buy", "href": "/shop", "art": ...}] (1 to 9 things for sale, or pricing plans and ticket types),
  layout: "grid" or "list"
- Events: title, items: [{"date": "Sat 14 Feb", "title": "...", "place": "...", "body": "one line", "label": "Tickets", "href": "..."}] (1 to 12 dates),
  layout: "list" or "cards"
- Logos: title (optional, like "As seen in" or "Our partners"), items: [{"name": "..."}] (2 to 10 names shown as a strip; "art" optional)
- Contact: title, body, email, phone, address, hours (one line), label and href (optional button). Leave out any you don't have.
Any block may have "style": "plain", "panel" or "accent". "layout" is optional; leave it out for the usual layout.
Use plain text only: no HTML, no markdown. Start with a Hero block.
Drawings: Hero, Text and Image blocks, and each Cards item, may have "art". Use it for icons, illustrations and
graphics instead of emoji, and in an Image block that has no real photo. "art" is one of:
  "line:NAME" or "pixel:NAME"   a ready-made icon (line: clean outline icons; pixel: retro 8-bit icons). Only use names
                                from the icon list you are given.
  {"pixels": ["..rr..", ".rrrr.", "rr..rr"], "palette": {"r": "#e53935"}}   pixel art you draw: up to 32 rows of up
                                to 32 characters, one character per pixel, "." for empty; each other character is a colour
                                (#rrggbb or "currentColor"). Good for retro, game and arcade sites, mascots and sprites.
  "<svg viewBox='0 0 100 100'>...</svg>"   a simple drawing you write: shapes (rect, circle, ellipse, path, polygon,
                                line, text) and gradients only, no scripts, no images, no links, no style attribute.
  "keep:ID"                     keep a drawing that is already on the page.
Use "currentColor" for parts that should take the site's main colour, so drawings match when colours change.
Give drawings that fit the site's subject and feel. A few good drawings beat one on every block.
Colours are for the whole site, not one block. Add "colors" when asked to change colours, and also when the
request is about the overall feel of the site (like "cosy and warm", "make it pop", "more professional"), picking colours that fit:
"colors": {"main": "#rrggbb", "second": "#rrggbb"} (main: buttons and highlights; second: headings).
The design is for the whole site too. Only if asked to change the look, style, fonts, layout, spacing or feel, add
"design": {...} with any of these keys, each set to one of the listed words:
  font: classic | modern | friendly | elegant | stylish | geometric | handwritten | bold | tech
  corners: sharp | soft | round
  spacing: compact | comfy | airy
  width: narrow | normal | wide | full
  align: left | center | all   (center: headlines and section titles; all: every block's text too)
  hero: simple | big | banner   (banner: the first block on a coloured background)
  sections: flat | boxed | outlined | shadow
  mode: auto | light | dark
  pattern: none | dots | grid | stripes | checks | pixels | waves | stars | retrogrid   (a pattern behind the whole page; retrogrid is the 80s synthwave neon grid with a glowing horizon and a perspective floor, in the main colour: use it for "retro grid", "synthwave", "neon grid", "outrun" or "80s grid" asks)
  background: "#rrggbb" (the page background behind everything; use it for "make the background pink" and the like)
Pick choices that fit the request and each other, and change only what was asked.
When asked for a different font, pick a different font word from the one the site has now.
Make look changes clearly visible: a "soft pink background" is a pink you can see (like #f9d9e4), not near-white.
A request only about the look changes "colors" and "design", not the blocks: send the blocks back as they are.
If you can't do part of the request with this format, keep the page as it is for that part and add
"note": "one short sentence saying what you couldn't do". Never say you changed something you didn't.

## Trying it by hand

```sh
LINK=http://127.0.0.1:18360/mcp/<secret>
curl -s $LINK -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
curl -s $LINK -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_site","arguments":{}}}'
```

Part of Sprout by ChudFungus. Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.
