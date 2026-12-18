## Planning a site

Before building, find out four things. Ask only what you can't already see with get_site and list_pages.

1. What the site is about, in one sentence.
2. Who will visit it, and what they most want to do there (find opening hours, buy something, read posts, get in touch).
3. Which pages it needs. Most small sites start with three to five: a home page, an about page, one page for what they offer, and a contact page.
4. Anything real the pages must say: names, services, prices, hours. Use only what the owner gives you.

Then suggest a short page list and check it with the owner before you build more than one page. If the owner asks for one clear page, you can draft it straight away with placeholders, then ask your questions one at a time.

## Building a good page

Follow Sprout's design rules (below, and in get_page_format). In short:

- Pick a page plan that fits this kind of site, and use the block made for the job (Menu for price lists, Products for things to buy or plans, Events for dates, Hours, Quotes, FAQ, Team, Logos, Contact).
- Make the top bold and give the page rhythm: never two blocks in a row with the same type and layout.
- Keep a page to about 5 to 9 blocks and end with a Banner that asks the visitor to do something real.
- Write believable sample details instead of gaps, and mark each one with " (sample)" so the owner can swap it.
- Use drawings ("art") instead of empty photo boxes when there's no real picture.

## Working with Sprout's tools

1. Call get_site to learn the site's name and what it's about.
2. Call get_page_format once, so you follow the current page format.
3. Call list_pages to see what already exists. To change a page, call get_page first and keep what the owner wrote unless they asked you to change it.
4. Call save_draft with the whole page. Using an existing slug changes that page and keeps the old version, so it can be undone. A new slug makes a new page.
5. Tell the owner what you saved, which placeholders they need to fill in, and that they can look at it and press Publish in Sprout's editor when they're happy. save_draft's reply has a preview address to share. If it lists fixedProblems, Sprout tidied something in your page, so mention that in plain words.
6. A new page isn't in the site's menu yet. Tell the owner they can add it to the menu in the site's settings, or offer to add a Button to it on another page.
7. If they don't like a change, call undo_draft for that page.

## Example

Owner: "Make a home page for my bakery, Rise & Shine, in Wynnum. We do sourdough and pastries."

A good draft to save:

```json
{
  "title": "Rise & Shine Bakery",
  "slug": "home",
  "blocks": [
    {"type": "Hero", "eyebrow": "Wynnum's neighbourhood bakery", "title": "Fresh sourdough and pastries, baked every morning", "body": "Rise & Shine is a small bakery in Wynnum. Come in early for the best pick of the day."},
    {"type": "Cards", "title": "What we bake", "items": [
      {"title": "Sourdough", "body": "Slow-rising loaves with a crisp crust."},
      {"title": "Pastries", "body": "Flaky, buttery treats for breakfast or later."}
    ]},
    {"type": "Hours", "title": "Opening hours", "items": [{"day": "Tuesday to Friday", "time": "6am to 2pm (sample)"}, {"day": "Saturday and Sunday", "time": "7am to 1pm (sample)"}]},
    {"type": "Banner", "title": "Come in early for the best pick", "label": "Find us", "href": "/contact"}
  ]
}
```

Then tell the owner: "I've saved a draft home page. The opening hours are samples, marked (sample). Can you send me your real hours so I can swap them in? You can look at it in Sprout's editor and press Publish when you're happy."
