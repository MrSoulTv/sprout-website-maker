// Website maker copy of the site's first-run seed: the footer links come from
// seed.json instead of being built in. Mounted over /app/seed.ts on first start.
import {
  convertMarkdownToLexical,
  editorConfigFactory,
} from "@payloadcms/richtext-lexical";
import { getPayload } from "payload";
import config from "./payload.config";
import { readFile } from "node:fs/promises";
const { pages, settings } = JSON.parse(
  await readFile("/app/seed.json", "utf8"),
);
const p = await getPayload({ config });
// SEED_FORMS_ONLY=yes adds any missing forms to an existing site and leaves
// its pages and settings alone (so a page the owner deleted stays deleted).
const formsOnly = process.env.SEED_FORMS_ONLY === "yes";
const bodyConfig = await editorConfigFactory.default({ config: p.config });
for (const doc of formsOnly ? [] : pages) {
  if (
    !(
      await p.find({
        collection: "content",
        where: { slug: { equals: doc.slug } },
        limit: 1,
      })
    ).totalDocs
  )
    await p.create({
      collection: "content",
      data: {
        ...doc,
        body: convertMarkdownToLexical({
          editorConfig: bodyConfig,
          markdown: doc.body || "",
        }),
        _status: "published",
      },
      draft: false,
    });
}
const current = await p.findGlobal({ slug: "site-settings" });
if (!formsOnly && !current.nav?.length)
  await p.updateGlobal({
    slug: "site-settings",
    data: {
      ...settings,
      footerLinks: settings.footerLinks || [],
    },
  });
for (const [title, fields] of [
  [
    "Contact",
    [
      {
        blockType: "email",
        name: "email",
        label: "Your email",
        required: true,
      },
      {
        blockType: "textarea",
        name: "message",
        label: "Message",
        required: true,
      },
    ],
  ],
  [
    "Issue report",
    [
      { blockType: "text", name: "product", label: "Which product", required: true },
      { blockType: "textarea", name: "what", label: "What happened", required: true },
      { blockType: "textarea", name: "steps", label: "Steps to make it happen", required: false },
      { blockType: "email", name: "contact", label: "Email for a reply", required: false },
    ],
  ],
  [
    "Newsletter signup",
    [
      {
        blockType: "email",
        name: "email",
        label: "Email address",
        required: true,
      },
    ],
  ],
] as const) {
  if (
    !(
      await p.find({
        collection: "forms",
        where: { title: { equals: title } },
        limit: 1,
      })
    ).totalDocs
  ) {
    const emails =
      process.env.CONTACT_RECIPIENT && process.env.SMTP_HOST
        ? [
            {
              emailTo: process.env.CONTACT_RECIPIENT,
              subject: "New " + title + " submission",
            },
          ]
        : [];
    await p.create({
      collection: "forms",
      data: {
        title,
        fields: [...fields],
        confirmationType: "message",
        confirmationMessage: {
          root: {
            type: "root",
            children: [
              {
                type: "paragraph",
                children: [{ type: "text", text: "Thank you.", version: 1 }],
                version: 1,
              },
            ],
            direction: "ltr",
            format: "",
            indent: 0,
            version: 1,
          },
        },
        emails,
      } as any,
    });
  }
}
await p.destroy();
