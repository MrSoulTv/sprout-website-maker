# Parts this project uses

Sprout by ChudFungus, the website maker, is itself AGPL-3.0-or-later (see LICENSE). It runs or
loads the parts below, each under its own licence. All of them can be used
in an AGPL-3.0 project. Checked 16 Dec 2026 from the package files inside
the site images.

| Part | What it does | Licence |
| --- | --- | --- |
| Payload 3 and its plugins (form builder, SQLite adapter) | The site's editor and database | MIT |
| Puck | The visual page format | MIT |
| Astro | Builds the site's pages | MIT |
| nginx | Serves the site | BSD-2-Clause |
| cloudflared | Optional tunnel for putting the site online | Apache-2.0 |
| WebLLM (loaded in the visitor's browser) | Runs the small help and try-it AI | Apache-2.0 |
| Qwen3 0.6B / 1.7B weights (downloaded by the visitor's browser) | The small AI model | Apache-2.0 |
| sharp's libvips build | Image resizing in the editor | LGPL-3.0-or-later |
| lightningcss | CSS in the page builder | MPL-2.0 |
| dompurify | Cleans HTML in the editor | MPL-2.0 or Apache-2.0 |
| caniuse-lite | Browser support data | CC-BY-4.0 |
| Lucide icons 1.93.0 (assets/icons.json, `line:` names) | Outline icons the AI can put on pages | ISC (parts from Feather, MIT); full text in assets/ICONS-LICENSES.md |
| Pixelarticons 2.4.2 (assets/icons.json, `pixel:` names) | Retro pixel icons the AI can put on pages | MIT; full text in assets/ICONS-LICENSES.md |
| Inter, Nunito, Lora, Playfair Display, Montserrat, Space Grotesk, Caveat, Merriweather, Archivo Black (public/fonts, site/theme/public/fonts) | The fonts the design choices use | SIL Open Font License 1.1; see public/fonts/README |

Everything else in the two site images (about 800 packages) is MIT, ISC,
BSD, Apache-2.0, 0BSD, MIT-0, BlueOak-1.0.0, CC0-1.0, Python-2.0 or WTFPL.

The full site's editor is built on the ChudFungus site, by the same owner,
and is not part of this release.

Puter.js is not part of Sprout. If you add Puter in Connections, your browser
loads it from js.puter.com, and Puter's own terms apply to it.
