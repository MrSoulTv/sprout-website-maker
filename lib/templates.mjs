// Stock templates: a ready-made starting site for each common kind of website.
// Each one is a full start: a look, a design, colours, an art direction and pages
// written for that kind of site. The site remembers which template it started from
// (settings.template), and the AI is told about it on every later change, so it keeps
// the template's plan and voice unless the owner asks for something different.
// Sample facts end with "(sample)" so the owner can find and swap them.
// Copyright (C) 2026 Mr Soul (MrSoulTv). AGPL-3.0-or-later.

const S = " (sample)";

export const TEMPLATES = {
  tradie: {
    name: "Tradie or service business",
    kind: "trade",
    blurb: "Plumbers, sparkies, cleaners, gardeners. Services and prices up front, a big call button, reviews and a contact block.",
    purpose: "Get local people to call or book a job. Trust first (licensed, reviews, clear prices), then one obvious way to get in touch.",
    look: "plain",
    design: { font: "geometric", corners: "soft", spacing: "comfy", width: "normal", align: "left", hero: "banner", sections: "shadow", mode: "light" },
    colors: { main: "#1f6feb", second: "#0f2a4a" },
    direction: "Straight-talking and reliable. Clean line icons of tools, a strong blue, short sentences and real prices.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "Licensed plumber · Brisbane north", title: "Leaks fixed today.", body: "Blocked drains, hot water and leaking taps sorted by a local plumber who turns up on time and cleans up after.", label: "Call (07) 5555 0123", href: "tel:0755550123", art: "line:toolbox" },
          { type: "Cards", layout: "list", style: "plain", title: "What we fix", items: [
            { title: "Blocked drains", body: "Camera check and high-pressure jetting, so it stays clear.", art: "line:wrench" },
            { title: "Hot water", body: "Repairs and same-day swaps for gas, electric and heat pump.", art: "line:flame" },
            { title: "Taps and toilets", body: "Drips, running cisterns and new fittings, done in one visit.", art: "line:droplet" },
            { title: "Emergencies", body: "Burst pipes after hours. We answer the phone.", art: "line:siren" },
          ] },
          { type: "Menu", layout: "list", style: "panel", title: "Straight prices", body: "No call-out surprises. We quote before we start.", items: [
            { name: "Call-out and first 30 minutes", price: "$99" + S },
            { name: "Blocked drain clear", price: "from $180" + S, note: "Includes a camera check" },
            { name: "Hot water system swap", price: "from $1,450" + S, note: "Supply, install and old unit taken away" },
            { name: "After-hours call-out", price: "$180" + S },
          ] },
          { type: "Stats", layout: "row", style: "plain", items: [ { value: "12", label: "years in the trade" + S }, { value: "4.9", label: "average review" + S }, { value: "2 hr", label: "usual arrival time" } ] },
          { type: "Quotes", layout: "grid", style: "plain", title: "What locals say", items: [
            { quote: "Turned up when he said, fixed the drain and showed me the camera footage.", name: "Karen L." + S, role: "Chermside" },
            { quote: "Fair price for a new hot water system and done before dinner.", name: "Dev P." + S, role: "Aspley" },
          ] },
          { type: "FAQ", style: "plain", title: "Good to know", items: [
            { q: "Do you charge to quote?", a: "No. We look, explain what's wrong and give you a price before any work starts." },
            { q: "Which suburbs do you cover?", a: "Brisbane's north side, from the river to Redcliffe." + S },
          ] },
          { type: "Contact", style: "panel", title: "Book a plumber", body: "Call for today, or send a message and we'll ring back within the hour.", phone: "(07) 5555 0123", email: "jobs@example.com", hours: "Mon to Sat, 7 am to 6 pm" + S, label: "Send a message", href: "/contact" },
          { type: "Banner", style: "accent", title: "Water where it shouldn't be?", body: "Call now and we'll be on our way.", label: "Call (07) 5555 0123", href: "tel:0755550123" },
        ],
      },
      {
        slug: "contact",
        title: "Contact",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Get a plumber out", body: "Tell us what's going on. Photos help us bring the right parts." },
          { type: "Contact", style: "panel", title: "Call or email", phone: "(07) 5555 0123", email: "jobs@example.com", address: "Servicing Brisbane north" + S, hours: "Mon to Sat, 7 am to 6 pm" + S },
          { type: "Hours", style: "plain", title: "When we work", items: [ { day: "Mon to Fri", time: "7 am to 6 pm" + S }, { day: "Saturday", time: "8 am to 2 pm" + S }, { day: "Emergencies", time: "Any time" } ] },
        ],
      },
    ],
  },

  cafe: {
    name: "Cafe or restaurant",
    kind: "food",
    blurb: "A warm menu with prices, opening hours, a few words about the place, reviews and how to find you.",
    purpose: "Make people hungry and get them through the door: the menu, the hours and where it is, all easy to find on a phone.",
    look: "plain",
    design: { font: "friendly", corners: "round", spacing: "comfy", width: "normal", align: "center", hero: "big", sections: "boxed", mode: "light", background: "#fbf4ea" },
    colors: { main: "#b5522b", second: "#3b2a20" },
    direction: "Warm and neighbourly. Terracotta and cream, rounded friendly lettering, simple food icons.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "cover", style: "accent", eyebrow: "Paddington · since 2015" + S, title: "Good coffee, slow mornings.", body: "A small corner cafe with big windows, house-baked bread and breakfast all day.", label: "See the menu", href: "#menu", art: "line:coffee" },
          { type: "Menu", layout: "columns", style: "plain", title: "On the menu", body: "Everything made here, every morning.", items: [
            { group: "Coffee", name: "Flat white", price: "$5.00" + S },
            { group: "Coffee", name: "Long black", price: "$4.50" + S },
            { group: "Coffee", name: "Chai latte", price: "$5.50" + S, note: "Brewed with real spices" },
            { group: "Breakfast", name: "Smashed avo", price: "$19" + S, note: "Feta, chilli, lemon, sourdough" },
            { group: "Breakfast", name: "Big brekkie", price: "$24" + S, note: "Eggs your way, bacon, mushrooms" },
            { group: "Breakfast", name: "Banana bread", price: "$8" + S, note: "Toasted, whipped butter" },
          ] },
          { type: "Cards", layout: "rows", style: "plain", title: "Why people come back", items: [
            { title: "Beans from down the road", body: "A roaster ten minutes away, and a new single origin every month.", art: "line:bean" },
            { title: "Dogs welcome", body: "Water bowls by the door and a biscuit jar on the counter.", art: "line:dog" },
          ] },
          { type: "Quotes", layout: "single", style: "panel", items: [ { quote: "Best flat white in the inner north, and they remember your order.", name: "Priya K." + S, role: "Regular" } ] },
          { type: "Hours", style: "plain", title: "Opening hours", items: [ { day: "Mon to Fri", time: "6:30 am to 3 pm" + S }, { day: "Saturday", time: "7 am to 2 pm" + S }, { day: "Sunday", time: "8 am to 1 pm" + S } ] },
          { type: "Contact", style: "plain", title: "Come and say hi", body: "On the corner by the park, with the green awning.", phone: "(07) 5555 0188", address: "12 Example St, Paddington" + S, label: "Get directions", href: "https://example.com/map" },
          { type: "Banner", style: "accent", title: "Hungry yet?", body: "Walk in, no booking needed.", label: "Find us", href: "/contact" },
        ],
      },
      {
        slug: "contact",
        title: "Find us",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Find us", body: "Two minutes from the bus stop, with bike racks out front." },
          { type: "Contact", style: "panel", title: "Where and when", phone: "(07) 5555 0188", email: "hello@example.com", address: "12 Example St, Paddington" + S, hours: "Every day from 6:30 am" + S },
          { type: "FAQ", style: "plain", title: "Questions", items: [ { q: "Do you take bookings?", a: "For six or more. Everyone else, just walk in." }, { q: "Is there plant milk?", a: "Oat, soy and almond, no extra charge." } ] },
        ],
      },
    ],
  },

  shop: {
    name: "Online shop",
    kind: "shop",
    blurb: "Products with prices and buy buttons, why buy here, reviews, and delivery questions answered.",
    purpose: "Show the products well and make buying feel safe: clear prices, delivery and returns answered, real reviews.",
    look: "clean-light",
    design: { font: "modern", corners: "soft", spacing: "comfy", width: "wide", align: "left", hero: "big", sections: "shadow", mode: "light" },
    colors: { main: "#0f766e", second: "#111827" },
    direction: "Fresh and confident. Deep teal on white, crisp modern type, simple line icons for each product.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "Small-batch, made in Australia", title: "Candles that smell like home.", body: "Soy wax, cotton wicks and scents blended by hand in our Fremantle studio.", label: "Shop the range", href: "#shop", art: "line:flame" },
          { type: "Products", layout: "grid", style: "plain", title: "Best sellers", items: [
            { name: "Salt and sage", price: "$38" + S, body: "Fresh, green and a little sea air.", label: "Buy", href: "/shop", art: "line:leaf" },
            { name: "Fig and tobacco", price: "$42" + S, body: "Warm and woody, for winter nights.", label: "Buy", href: "/shop", art: "line:flame" },
            { name: "Lemon myrtle", price: "$38" + S, body: "Bright and clean, our first ever scent.", label: "Buy", href: "/shop", art: "line:sun" },
          ] },
          { type: "Cards", layout: "columns", style: "plain", title: "Why people buy here", items: [
            { title: "60-hour burn", body: "A slow, even burn from the first light to the last." },
            { title: "Free delivery over $80", body: "Tracked, and packed in recycled boxes." + S },
            { title: "Refills", body: "Send the jar back and get 20% off your next candle." + S },
          ] },
          { type: "Quotes", layout: "grid", style: "panel", title: "Reviews", items: [
            { quote: "The salt and sage one makes the whole house smell like the beach.", name: "Mel R." + S, role: "Verified buyer" },
            { quote: "Arrived in two days and the packaging was gorgeous.", name: "Josh T." + S, role: "Verified buyer" },
          ] },
          { type: "FAQ", style: "plain", title: "Delivery and returns", items: [
            { q: "How long does delivery take?", a: "Two to five working days in Australia." + S },
            { q: "Can I return a candle?", a: "Unlit candles can come back within 30 days for a full refund." + S },
          ] },
          { type: "Banner", style: "accent", title: "Find your scent", body: "Not sure? The sample set has all six.", label: "Get the sample set", href: "/shop" },
        ],
      },
      {
        slug: "shop",
        title: "Shop",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "The full range", body: "Every candle is poured by hand in small batches." },
          { type: "Products", layout: "list", style: "plain", items: [
            { name: "Sample set of six", price: "$45" + S, body: "A small candle of every scent.", label: "Buy", href: "/shop" },
            { name: "Large candle", price: "$64" + S, body: "Two wicks, 90-hour burn.", label: "Buy", href: "/shop" },
          ] },
        ],
      },
    ],
  },

  portfolio: {
    name: "Portfolio",
    kind: "creative",
    blurb: "A bold gallery of work up front, a short about, clients and a way to get in touch.",
    purpose: "Let the work speak, show who has trusted you, and make it easy for the right client to get in touch.",
    look: "tiles",
    design: { font: "bold", corners: "round", spacing: "comfy", width: "wide", align: "left", hero: "big", sections: "shadow", mode: "light", background: "#f2efe9" },
    colors: { main: "#ff5a36", second: "#16161a" },
    direction: "Bold and graphic. Big black lettering, one hot orange, chunky tiles and simple shapes.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "center", style: "accent", eyebrow: "Brand and illustration studio", title: "Loud ideas, clear brands.", body: "I'm Sam, and I design brands and illustrations for small businesses with something to say." + S, label: "See the work", href: "#work" },
          { type: "Cards", layout: "gallery", style: "plain", title: "Selected work", items: [
            { title: "Hop Theory", body: "Brand and cans for a craft brewery.", art: "line:beer" },
            { title: "Little Fern", body: "Logo and signs for a plant shop.", art: "line:leaf" },
            { title: "Night Swim", body: "Poster series for a summer festival.", art: "line:moon-star" },
            { title: "Bright Side", body: "Illustrations for a kids' app.", art: "line:sun" },
          ] },
          { type: "Text", layout: "plain", style: "panel", title: "How I work", body: "Every project starts with a long chat and a short brief. You'll see rough ideas in a week, and we shape them together until they feel right." },
          { type: "Logos", style: "plain", title: "Clients", items: [ { name: "Hop Theory" + S }, { name: "Little Fern" + S }, { name: "Night Swim Fest" + S }, { name: "Bright Side" + S } ] },
          { type: "Quotes", layout: "single", style: "plain", items: [ { quote: "Sam got our brewery in one meeting. The cans sell themselves.", name: "Alex M." + S, role: "Hop Theory" } ] },
          { type: "Contact", style: "accent", title: "Got a project?", body: "Tell me about it. I reply within two working days.", email: "hello@example.com", label: "Email me", href: "mailto:hello@example.com" },
        ],
      },
      {
        slug: "about",
        title: "About",
        blocks: [
          { type: "Hero", layout: "split", style: "plain", title: "Hi, I'm Sam.", body: "Designer and illustrator in Melbourne. Ten years of brands, packaging and posters." + S, art: "line:pen-tool" },
          { type: "Cards", layout: "steps", style: "plain", title: "What working together looks like", items: [ { title: "Chat", body: "We talk about the business and who it's for." }, { title: "Sketch", body: "Rough ideas in a week." }, { title: "Shape", body: "Two rounds of changes." }, { title: "Launch", body: "Every file you need." } ] },
        ],
      },
    ],
  },

  band: {
    name: "Band, events or parties",
    kind: "events",
    blurb: "Upcoming dates with ticket buttons, a gallery, big numbers and a loud call to come along.",
    purpose: "Fill the room: upcoming dates and tickets first, then enough personality that people want to be there.",
    look: "dark-bento",
    design: { font: "bold", corners: "sharp", spacing: "comfy", width: "wide", align: "left", hero: "big", sections: "outlined", mode: "dark", background: "#120d1f", pattern: "stars" },
    colors: { main: "#f43f5e", second: "#fde68a" },
    direction: "Loud, late-night gig poster. Hot pink on near-black, heavy capitals, music icons and a starry background.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "cover", style: "accent", eyebrow: "New album out now", title: "The Late Trains.", body: "Four friends from Newcastle playing loud, sad songs you can dance to." + S, label: "Get tickets", href: "#dates", art: "line:guitar" },
          { type: "Events", layout: "list", style: "plain", title: "On tour", items: [
            { date: "Fri 6 Mar" + S, title: "The Zoo", place: "Brisbane, doors 8 pm", label: "Tickets", href: "https://example.com/tickets" },
            { date: "Sat 14 Mar" + S, title: "Oxford Art Factory", place: "Sydney, doors 8 pm", label: "Tickets", href: "https://example.com/tickets" },
            { date: "Fri 20 Mar" + S, title: "Corner Hotel", place: "Melbourne, doors 7:30 pm", label: "Tickets", href: "https://example.com/tickets" },
          ] },
          { type: "Cards", layout: "gallery", style: "plain", title: "Listen", items: [
            { title: "Platform Nine", body: "The new album, ten songs about leaving.", art: "line:disc-album" },
            { title: "Live at the Cambridge", body: "Recorded on our loudest night.", art: "line:mic" },
          ] },
          { type: "Stats", layout: "band", style: "accent", items: [ { value: "3", label: "albums" }, { value: "140", label: "shows played" + S }, { value: "1", label: "broken van" } ] },
          { type: "Quotes", layout: "single", style: "plain", items: [ { quote: "The best live band in the Hunter, and it's not close.", name: "Triple R" + S, role: "Radio" } ] },
          { type: "Banner", style: "accent", title: "Don't miss the tour", body: "Shows sell out. Grab a ticket while you can.", label: "Get tickets", href: "#dates" },
        ],
      },
      {
        slug: "contact",
        title: "Contact",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Booking and press", body: "For shows, festivals and interviews." },
          { type: "Contact", style: "panel", title: "Get in touch", email: "booking@example.com", label: "Email us", href: "mailto:booking@example.com" },
        ],
      },
    ],
  },

  gaming: {
    name: "Gaming community or club",
    kind: "community",
    blurb: "A home for a server, guild or club: what you play, game nights, member numbers, questions and a join button.",
    purpose: "Show what the group is like and get new people to join: the games, when you play, the rules, and one big join button.",
    look: "dark-bento",
    design: { font: "tech", corners: "sharp", spacing: "comfy", width: "wide", align: "left", hero: "big", sections: "outlined", mode: "dark", background: "#0b1020", pattern: "grid" },
    colors: { main: "#22d3ee", second: "#a78bfa" },
    direction: "Neon esports. Cyan and violet on deep navy, techy lettering, pixel icons and a grid behind everything.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "Aussie gaming community", title: "Squad up after work.", body: "A friendly server for grown-up gamers. Weeknight raids, weekend LAN-style nights and no toxic stuff." + S, label: "Join the Discord", href: "https://example.com/discord", art: "pixel:joystick" },
          { type: "Cards", layout: "gallery", style: "plain", title: "What we play", items: [
            { title: "Raid nights", body: "Tuesdays and Thursdays, all skill levels.", art: "pixel:trophy" },
            { title: "Retro Sundays", body: "Couch co-op classics on stream.", art: "pixel:gamepad" },
            { title: "Tournaments", body: "Monthly, with prizes from sponsors." + S, art: "pixel:crown" },
          ] },
          { type: "Stats", layout: "band", style: "accent", items: [ { value: "1,800", label: "members" + S }, { value: "4", label: "game nights a week" }, { value: "0", label: "tolerance for jerks" } ] },
          { type: "Events", layout: "cards", style: "plain", title: "Coming up", items: [
            { date: "Thu 8 pm AEST", title: "Raid night", place: "Voice channel 1" },
            { date: "Sat 2 pm AEST" + S, title: "Mario Kart cup", place: "Stream and voice", label: "Sign up", href: "https://example.com/signup" },
          ] },
          { type: "FAQ", style: "plain", title: "Before you join", items: [
            { q: "Do I need to be good?", a: "No. Half of us are terrible and having a great time." },
            { q: "Is there an age limit?", a: "18 and over." + S },
          ] },
          { type: "Banner", style: "accent", title: "Player two has entered", body: "Say hi in the welcome channel.", label: "Join the Discord", href: "https://example.com/discord" },
        ],
      },
      {
        slug: "rules",
        title: "Rules",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "House rules", body: "Short, so everyone reads them." },
          { type: "Cards", layout: "steps", style: "plain", items: [ { title: "Be kind", body: "Trash talk the game, not the person." }, { title: "No cheats", body: "Instant ban." }, { title: "Share the mic", body: "Let new people speak." } ] },
        ],
      },
    ],
  },

  nonprofit: {
    name: "Nonprofit or cause",
    kind: "cause",
    blurb: "A big mission, impact numbers, programs, partner logos and a clear way to donate or help.",
    purpose: "Show the good the group does, prove it with numbers and stories, and give people one easy way to help.",
    look: "plain",
    design: { font: "stylish", corners: "soft", spacing: "airy", width: "normal", align: "center", hero: "banner", sections: "flat", mode: "light" },
    colors: { main: "#15803d", second: "#14532d" },
    direction: "Hopeful and human. Deep green, an elegant serif for headings, open space and simple leaf and heart icons.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "cover", style: "accent", eyebrow: "Community food rescue", title: "No good food in the bin.", body: "We collect surplus food from shops and farms and share it with families who need it." + S, label: "Donate", href: "/donate" },
          { type: "Stats", layout: "band", style: "accent", items: [ { value: "42 t", label: "food rescued last year" + S }, { value: "380", label: "families each week" + S }, { value: "120", label: "volunteers" + S } ] },
          { type: "Cards", layout: "rows", style: "plain", title: "What we do", items: [
            { title: "Pick up", body: "Volunteers collect food from 30 shops and farms every morning.", art: "line:truck" },
            { title: "Sort", body: "Everything is checked and packed in our warehouse.", art: "line:package" },
            { title: "Share", body: "Free food hampers at five community pantries.", art: "line:heart-handshake" },
          ] },
          { type: "Quotes", layout: "single", style: "panel", items: [ { quote: "The hamper got us through the month my hours were cut.", name: "Jess" + S, role: "Pantry visitor" } ] },
          { type: "Logos", style: "plain", title: "Our partners", items: [ { name: "Fresh Market" + S }, { name: "Green Acres Farm" + S }, { name: "City Council" + S } ] },
          { type: "Banner", style: "accent", title: "$20 feeds a family for a week", body: "Every dollar goes to food and fuel." + S, label: "Donate now", href: "/donate" },
        ],
      },
      {
        slug: "volunteer",
        title: "Volunteer",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Give a morning", body: "Drivers, packers and pantry helpers. No experience needed." },
          { type: "FAQ", style: "plain", items: [ { q: "How much time?", a: "As little as one morning a month." }, { q: "Do I need a car?", a: "Only for pickup runs. We have plenty of packing jobs." } ] },
          { type: "Contact", style: "panel", title: "Sign up", email: "volunteer@example.com", label: "Email us", href: "mailto:volunteer@example.com" },
        ],
      },
    ],
  },

  app: {
    name: "App or product launch",
    kind: "launch",
    blurb: "A sharp headline, logos, features, numbers, reviews, questions and a sign-up button.",
    purpose: "Explain the product in one glance and get sign-ups: the problem, the features, proof, then a clear button.",
    look: "clean-light",
    design: { font: "modern", corners: "soft", spacing: "airy", width: "wide", align: "left", hero: "big", sections: "shadow", mode: "light" },
    colors: { main: "#6d28d9", second: "#111827" },
    direction: "Polished software launch. Violet on white, tight modern type, generous space and crisp line icons.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "Now in early access", title: "Your invoices, chased for you.", body: "Tally sends friendly reminders, takes card payments and tells you who's late, so you can get back to work." + S, label: "Start free", href: "/signup", art: "line:app-window" },
          { type: "Logos", style: "plain", title: "Used by small teams at", items: [ { name: "Northwind" + S }, { name: "Bluegum Studio" + S }, { name: "Coastal Builders" + S }, { name: "Paper Plane" + S } ] },
          { type: "Cards", layout: "rows", style: "plain", title: "What it does", items: [
            { title: "Polite reminders", body: "Three gentle emails, timed just right, written in your voice.", art: "line:mail" },
            { title: "One-tap payments", body: "Clients pay by card from the reminder.", art: "line:smartphone" },
            { title: "Who owes what", body: "One screen with every late invoice.", art: "line:clock" },
          ] },
          { type: "Stats", layout: "row", style: "panel", items: [ { value: "11 days", label: "faster payments on average" + S }, { value: "4 min", label: "to set up" }, { value: "$0", label: "for your first 20 invoices" + S } ] },
          { type: "Quotes", layout: "grid", style: "plain", title: "People like it", items: [
            { quote: "I used to spend Friday afternoons chasing money. Now I don't.", name: "Hannah W." + S, role: "Bookkeeper" },
            { quote: "Paid for itself in the first week.", name: "Marco D." + S, role: "Builder" },
          ] },
          { type: "FAQ", style: "plain", title: "Questions", items: [
            { q: "Does it work with my accounting app?", a: "It connects to the big ones, and you can upload a list if not." + S },
            { q: "Can I cancel any time?", a: "Yes, with one click." },
          ] },
          { type: "Banner", style: "accent", title: "Get paid this week", body: "Free for your first 20 invoices." + S, label: "Start free", href: "/signup" },
        ],
      },
      {
        slug: "pricing",
        title: "Pricing",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Simple pricing", body: "Start free. Pay only when it's working for you." },
          { type: "Products", layout: "grid", style: "plain", items: [
            { name: "Starter", price: "Free" + S, body: "Up to 20 invoices a month.", label: "Start free", href: "/signup" },
            { name: "Pro", price: "$19 a month" + S, body: "Unlimited invoices and card payments.", label: "Go Pro", href: "/signup" },
            { name: "Team", price: "$49 a month" + S, body: "Five people and shared reports.", label: "Start a team", href: "/signup" },
          ] },
        ],
      },
    ],
  },

  blog: {
    name: "Blog or personal site",
    kind: "writing",
    blurb: "A calm reading page: a short intro, recent posts, a favourite quote and a way to say hello.",
    purpose: "Let readers get to know the writer and find the latest posts, with nothing in the way of the words.",
    look: "journal",
    design: { font: "elegant", corners: "sharp", spacing: "airy", width: "narrow", align: "left", hero: "simple", sections: "flat", mode: "light" },
    colors: { main: "#7a4b2a", second: "#2b2118" },
    direction: "Quiet and bookish. Warm paper, brown ink, a classic serif and lots of white space. Few drawings.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", eyebrow: "Notes from the garden", title: "Slow growing.", body: "I'm Ruth. I write about veggie gardens, failed experiments and the odd good tomato." + S },
          { type: "Cards", layout: "list", style: "plain", title: "Recent posts", items: [
            { title: "The year of too many zucchinis", body: "What I learned planting eight when I needed two." },
            { title: "Worm farms for the impatient", body: "A beginner's guide that skips the boring bits." },
            { title: "Saving seeds from the shop tomato", body: "It worked, mostly. Here's how." },
          ] },
          { type: "Text", layout: "quote", style: "plain", title: "", body: "To plant a garden is to believe in tomorrow." },
          { type: "Text", layout: "plain", style: "plain", title: "About this blog", body: "I started writing here in 2019 to keep track of what I planted. Now it's mostly letters to other gardeners. New posts most Sundays." + S },
          { type: "Contact", style: "panel", title: "Say hello", body: "Questions, seed swaps and photos of your tomatoes are all welcome.", email: "ruth@example.com" },
        ],
      },
      {
        slug: "about",
        title: "About",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "About me", body: "Gardener, writer and owner of one very nosy chicken." },
          { type: "Text", layout: "plain", style: "plain", title: "", body: "I grow food in a small backyard in Toowoomba. Everything I know, I learned by getting it wrong first." + S },
        ],
      },
    ],
  },

  photographer: {
    name: "Photographer",
    kind: "photo",
    blurb: "A big picture first, galleries, packages with prices, a review and a booking button.",
    purpose: "Show the photos at their best, make packages and prices clear, and get booking enquiries.",
    look: "plain",
    design: { font: "stylish", corners: "sharp", spacing: "airy", width: "wide", align: "center", hero: "simple", sections: "flat", mode: "dark", background: "#111111" },
    colors: { main: "#d4a373", second: "#f5f0e8" },
    direction: "Gallery-quiet and moody. Near-black walls, warm gold, an elegant serif and plenty of space around every image.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", eyebrow: "Weddings and portraits · Byron Bay", title: "Light, kept.", body: "Natural, unposed photos of the people and days that matter to you." + S, label: "See packages", href: "#packages" },
          { type: "Image", caption: "Golden hour at Wategos" + S, alt: "A couple on a beach at sunset", art: "line:camera" },
          { type: "Cards", layout: "gallery", style: "plain", title: "Galleries", items: [
            { title: "Weddings", body: "Barefoot, backyard and everything in between.", art: "line:heart" },
            { title: "Families", body: "Relaxed sessions at the beach or at home.", art: "line:sun" },
            { title: "Portraits", body: "For your website, your book or just because.", art: "line:aperture" },
          ] },
          { type: "Menu", layout: "list", style: "panel", title: "Packages", items: [
            { name: "Portrait session", price: "$450" + S, note: "One hour, 40 edited photos" },
            { name: "Family session", price: "$550" + S, note: "90 minutes, everyone welcome, dogs too" },
            { name: "Wedding day", price: "from $3,200" + S, note: "Eight hours and an online gallery" },
          ] },
          { type: "Quotes", layout: "single", style: "plain", items: [ { quote: "We cried looking at the gallery. Every photo feels like the day felt.", name: "Ella and Tom" + S, role: "Married at Bangalow" } ] },
          { type: "Banner", style: "accent", title: "Tell me about your day", body: "I take a small number of weddings each year.", label: "Book a chat", href: "/contact" },
        ],
      },
      {
        slug: "contact",
        title: "Contact",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Let's talk", body: "Send a date and a few words about what you have in mind." },
          { type: "Contact", style: "panel", title: "Enquiries", email: "hello@example.com", phone: "(02) 5555 0142", label: "Email me", href: "mailto:hello@example.com" },
        ],
      },
    ],
  },

  arcade: {
    name: "Retro arcade or game",
    kind: "game",
    blurb: "Neon pixel style: the games, high scores, opening hours, events and a big press-start button.",
    purpose: "Bring the fun across instantly and get people to visit or play, with a strong retro arcade feel.",
    look: "dark-bento",
    design: { font: "tech", corners: "sharp", spacing: "comfy", width: "wide", align: "center", hero: "big", sections: "outlined", mode: "dark", background: "#210e3d", pattern: "retrogrid" },
    colors: { main: "#b04dff", second: "#f3e5ff" },
    direction: "80s synthwave arcade. Purple neon grid, pixel sprites, techy capitals and glowing highlights.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "center", style: "accent", eyebrow: "Insert coin", title: "Press start.", body: "Forty classic cabinets, pinball and air hockey, all set to free play." + S, label: "Plan a visit", href: "#hours", art: "pixel:joystick" },
          { type: "Cards", layout: "gallery", style: "plain", title: "On the floor", items: [
            { title: "Classic cabinets", body: "Shooters, racers and fighters from 1980 to 1999.", art: "pixel:alien" },
            { title: "Pinball row", body: "Twelve tables, serviced every week.", art: "pixel:zap" },
            { title: "Party room", body: "Birthdays with pizza and unlimited play.", art: "pixel:gift" },
          ] },
          { type: "Stats", layout: "band", style: "accent", items: [ { value: "40", label: "cabinets" + S }, { value: "999,950", label: "top score on Galaxy Raid" + S }, { value: "1", label: "price for all day" } ] },
          { type: "Menu", layout: "list", style: "plain", title: "Free play passes", items: [ { name: "Two hours", price: "$20" + S }, { name: "All day", price: "$35" + S }, { name: "Party package", price: "$30 each" + S, note: "Eight or more, pizza included" } ] },
          { type: "Hours", style: "panel", title: "Opening hours", items: [ { day: "Wed to Fri", time: "4 pm to 11 pm" + S }, { day: "Sat and Sun", time: "11 am to midnight" + S } ] },
          { type: "Banner", style: "accent", title: "Ready, player one?", body: "Walk in, grab a pass and play all day.", label: "Find us", href: "/contact" },
        ],
      },
      {
        slug: "contact",
        title: "Visit",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Find the arcade", body: "Downstairs, follow the glow." },
          { type: "Contact", style: "panel", title: "Where we are", address: "8 Example Lane, Fortitude Valley" + S, phone: "(07) 5555 0177", email: "play@example.com" },
        ],
      },
    ],
  },

  salon: {
    name: "Salon, studio or appointments",
    kind: "bookings",
    blurb: "For hair, beauty, massage, tutoring or fitness: services with prices, the team, hours and a book-now button.",
    purpose: "Show what you offer and what it costs, introduce the people, and make booking an appointment one tap.",
    look: "plain",
    design: { font: "elegant", corners: "round", spacing: "airy", width: "normal", align: "center", hero: "banner", sections: "boxed", mode: "light", background: "#fbf3f1" },
    colors: { main: "#be185d", second: "#4a1d32" },
    direction: "Soft and calm. Blush and deep rose, a graceful serif, rounded shapes and gentle line icons.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "center", style: "accent", eyebrow: "Hair and colour · New Farm" + S, title: "Look after yourself.", body: "A calm little salon with three chairs, good coffee and no rush." + S, label: "Book now", href: "https://example.com/book" },
          { type: "Menu", layout: "columns", style: "plain", title: "Services", items: [
            { group: "Cuts", name: "Cut and blow-dry", price: "$85" + S },
            { group: "Cuts", name: "Fringe trim", price: "$15" + S },
            { group: "Colour", name: "Full colour", price: "from $140" + S },
            { group: "Colour", name: "Balayage", price: "from $260" + S, note: "Includes toner and treatment" },
          ] },
          { type: "Team", layout: "grid", style: "plain", title: "Meet the team", items: [
            { name: "Lena" + S, role: "Owner and colourist", body: "Fifteen years of blondes." },
            { name: "Mai" + S, role: "Stylist", body: "Curly cuts are her favourite." },
            { name: "Zoe" + S, role: "Junior stylist", body: "Blow-dries that last all week." },
          ] },
          { type: "Quotes", layout: "single", style: "panel", items: [ { quote: "The only place I've ever relaxed in a salon chair.", name: "Claire B." + S, role: "Client" } ] },
          { type: "Hours", style: "plain", title: "Opening hours", items: [ { day: "Tue to Fri", time: "9 am to 7 pm" + S }, { day: "Saturday", time: "8 am to 3 pm" + S }, { day: "Sun and Mon", time: "Closed" } ] },
          { type: "Banner", style: "accent", title: "Ready for a change?", body: "Online booking takes a minute.", label: "Book now", href: "https://example.com/book" },
        ],
      },
      {
        slug: "contact",
        title: "Contact",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Visit the salon", body: "Street parking out front." },
          { type: "Contact", style: "panel", title: "Get in touch", phone: "(07) 5555 0166", email: "hello@example.com", address: "3 Example Rd, New Farm" + S, label: "Book online", href: "https://example.com/book" },
        ],
      },
    ],
  },

  wedding: {
    name: "Wedding or celebration",
    kind: "celebration",
    blurb: "The day, the place, what to wear, where to stay and an RSVP button, written warmly for guests.",
    purpose: "Tell guests everything they need for the day (when, where, what to wear, how to get there) and get their RSVP in on time.",
    look: "journal",
    design: { font: "stylish", corners: "soft", spacing: "airy", width: "narrow", align: "center", hero: "simple", sections: "flat", mode: "light", background: "#fbf7f0" },
    colors: { main: "#7c8b5a", second: "#3d3a2e" },
    direction: "Soft garden wedding. Sage and warm ivory, a magazine serif for names and dates, little leaf and ring line drawings, lots of space.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", eyebrow: "Saturday 10 April 2027" + S, title: "Sam & Priya are getting married.", body: "We'd love you to celebrate with us in the hills, with good food and a long dance floor." + S, label: "RSVP", href: "#rsvp", art: "line:heart" },
          { type: "Events", layout: "cards", style: "plain", title: "The day", items: [
            { date: "3 pm" + S, title: "Ceremony", place: "The gardens" + S, body: "Outdoors on the lawn. Please arrive by 2:45." },
            { date: "5:30 pm" + S, title: "Reception", place: "The old dairy" + S, body: "Dinner, speeches and dancing till late." },
          ] },
          { type: "Cards", layout: "columns", style: "plain", title: "Good to know", items: [
            { title: "What to wear", body: "Garden formal. Flat shoes are smart on the lawn.", art: "line:shirt" },
            { title: "Getting there", body: "A shuttle bus leaves town at 2:15 pm and brings everyone back.", art: "line:bus" },
            { title: "Where to stay", body: "We've held rooms at a lodge nearby. Mention our names when you book." + S, art: "line:bed" },
            { title: "Kids", body: "We love your little ones, but this one is adults only." + S, art: "line:baby" },
          ] },
          { type: "Text", layout: "quote", style: "plain", title: "", body: "Come for the vows, stay for the dancing." },
          { type: "FAQ", style: "plain", title: "Questions", items: [
            { q: "When do you need our RSVP?", a: "By 1 February, so we can tell the caterers." + S },
            { q: "Can we bring a plus one?", a: "If your invitation names one, yes." },
            { q: "Gifts?", a: "Your company is plenty. If you'd like to, there's a wishing well on the day." },
          ] },
          { type: "Banner", style: "accent", title: "Will you be there?", body: "Let us know by 1 February." + S, label: "RSVP", href: "mailto:rsvp@example.com" },
        ],
      },
    ],
  },

  realestate: {
    name: "Real estate or property",
    kind: "property",
    blurb: "Listings up front, what the agency is known for, sold results, the team and a free appraisal button.",
    purpose: "Win listings and enquiries: show recent results and local knowledge, introduce the agents, and make booking a free appraisal easy.",
    look: "clean-light",
    design: { font: "classic", corners: "soft", spacing: "airy", width: "wide", align: "left", hero: "big", sections: "shadow", mode: "light" },
    colors: { main: "#0f5257", second: "#1c2b2d" },
    direction: "Calm and upmarket coastal agency. Deep teal and white, a classic serif for headings, clean line icons of homes and keys, plenty of space.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "Sunshine Coast · local since 2009" + S, title: "Sell well. Move on happy.", body: "A small agency that knows every street, prices honestly and keeps you in the loop every week." + S, label: "Book a free appraisal", href: "/appraisal", art: "line:house" },
          { type: "Products", layout: "grid", style: "plain", title: "For sale now", items: [
            { name: "3 bed beach cottage", price: "$1.2m" + S, body: "Two streets from the sand, deep shady deck.", label: "View", href: "/listings", art: "line:house-plus" },
            { name: "4 bed family home", price: "Offers over $1.45m" + S, body: "Pool, big yard, walk to the school.", label: "View", href: "/listings", art: "line:trees" },
            { name: "2 bed apartment", price: "$725k" + S, body: "Ocean views from the top floor, lift and parking.", label: "View", href: "/listings", art: "line:building-2" },
          ] },
          { type: "Stats", layout: "band", style: "accent", items: [ { value: "212", label: "homes sold last year" + S }, { value: "21 days", label: "average time on market" + S }, { value: "98%", label: "of asking price" + S } ] },
          { type: "Cards", layout: "rows", style: "plain", title: "How we sell", items: [
            { title: "An honest price", body: "We show you the real sales next door, not a number to win the listing.", art: "line:scale" },
            { title: "Weekly updates", body: "Every Monday: who looked, what they said and what we're doing next.", art: "line:calendar-check" },
          ] },
          { type: "Team", layout: "grid", style: "plain", title: "Your agents", items: [
            { name: "Kate Moreno" + S, role: "Principal", body: "Fifteen years selling on the coast.", art: "line:user-round" },
            { name: "Tom Ellis" + S, role: "Sales agent", body: "Knows every apartment block by name.", art: "line:user-round" },
          ] },
          { type: "Quotes", layout: "single", style: "panel", items: [ { quote: "They sold our home in nine days and never once made us feel rushed.", name: "Jen and Ali R." + S, role: "Sold in Mooloolaba" } ] },
          { type: "Banner", style: "accent", title: "Thinking of selling?", body: "A free appraisal takes 30 minutes and there's no pressure.", label: "Book a free appraisal", href: "/appraisal" },
        ],
      },
      {
        slug: "contact",
        title: "Contact",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Talk to us", body: "Drop in, call or email. We answer the same day." },
          { type: "Contact", style: "panel", title: "Our office", phone: "(07) 5555 0140", email: "hello@example.com", address: "1 Example Pde, Mooloolaba" + S, hours: "Mon to Sat, 8:30 am to 5 pm" + S },
        ],
      },
    ],
  },

  gym: {
    name: "Gym, fitness or sport",
    kind: "fitness",
    blurb: "Memberships with prices, what's in the gym, the coaches, the timetable and a join button. Loud and strong.",
    purpose: "Get people through the door for a trial or a membership: clear prices, what they can use, who coaches, and one big join button.",
    look: "dark-bento",
    design: { font: "bold", corners: "sharp", spacing: "comfy", width: "wide", align: "left", hero: "big", sections: "outlined", mode: "dark", background: "#111111", pattern: "stripes" },
    colors: { main: "#f97316", second: "#fde047" },
    direction: "Raw strength gym. Safety orange on black, heavy capitals, chalky stripes and simple line icons of weights.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "cover", style: "accent", eyebrow: "Open 24/7" + S, title: "Lift heavy. No fuss.", body: "A no-frills strength gym with real platforms, real coaches and no mirrors to hide behind." + S, label: "Try a free session", href: "/join", art: "line:dumbbell" },
          { type: "Products", layout: "grid", style: "plain", title: "Memberships", items: [
            { name: "Weekly", price: "$18 a week" + S, body: "24/7 access, cancel any time.", label: "Join", href: "/join" },
            { name: "Yearly", price: "$15 a week" + S, body: "Best value, plus two coaching sessions.", label: "Join", href: "/join" },
            { name: "10 visit pass", price: "$120" + S, body: "For travellers and the in-between weeks.", label: "Buy", href: "/join" },
          ] },
          { type: "Cards", layout: "grid", style: "plain", title: "What's on the floor", items: [
            { title: "Platforms", body: "Six lifting platforms with calibrated plates.", art: "line:weight" },
            { title: "Strongman", body: "Yoke, logs, stones and a sled track.", art: "line:biceps-flexed" },
            { title: "Recovery", body: "A sauna and a quiet stretch room.", art: "line:flame" },
          ] },
          { type: "Team", layout: "list", style: "plain", title: "Coaches", items: [
            { name: "Dave" + S, role: "Powerlifting coach", body: "Has pulled 300 kg and will fix your deadlift.", art: "line:trophy" },
            { name: "Tess" + S, role: "Strength and conditioning", body: "Beginners welcome, ego left at the door.", art: "line:timer" },
          ] },
          { type: "Hours", style: "panel", title: "Staffed hours", body: "Members get in any time with their tag.", items: [ { day: "Mon to Fri", time: "6 am to 10 am, 4 pm to 8 pm" + S }, { day: "Saturday", time: "7 am to 12 pm" + S } ] },
          { type: "Banner", style: "accent", title: "First session is on us", body: "Come in, have a lift, meet the crew.", label: "Book a free session", href: "/join" },
        ],
      },
    ],
  },

  tattoo: {
    name: "Tattoo, barber or studio",
    kind: "studio",
    blurb: "Artists and their styles, a gallery, how booking and deposits work, aftercare questions and a book button.",
    purpose: "Show the artists' work and make booking clear: who does what style, how deposits work, and how to get a spot.",
    look: "dark-bento",
    design: { font: "stylish", corners: "sharp", spacing: "comfy", width: "normal", align: "left", hero: "big", sections: "outlined", mode: "dark", background: "#0c0a09" },
    colors: { main: "#dc2626", second: "#e7e5e4" },
    direction: "Dark and edgy studio. Blood red on near-black, a sharp magazine serif, thin outlines and bold line drawings.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "Custom tattoos · Newtown" + S, title: "Ink that lasts.", body: "Four artists, private rooms and designs drawn just for you." + S, label: "Book a consult", href: "/book", art: "line:pen-tool" },
          { type: "Team", layout: "grid", style: "plain", title: "Artists", items: [
            { name: "Rhea" + S, role: "Fine line and botanical", body: "Delicate work that heals clean.", art: "line:flower" },
            { name: "Jonah" + S, role: "Traditional", body: "Bold lines, bright colour, built to last.", art: "line:anchor" },
            { name: "Kai" + S, role: "Blackwork", body: "Big pieces and cover-ups.", art: "line:moon" },
          ] },
          { type: "Cards", layout: "steps", style: "plain", title: "How booking works", items: [
            { title: "Send your idea", body: "A few words, a reference picture and where it goes." },
            { title: "Pay a deposit", body: "$100 holds your spot and comes off the final price." + S },
            { title: "Get tattooed", body: "We draw it up and check it with you on the day." },
          ] },
          { type: "Menu", layout: "list", style: "panel", title: "Rates", items: [ { name: "Small piece", price: "from $150" + S }, { name: "Hourly rate", price: "$180 an hour" + S }, { name: "Full day", price: "$1,100" + S } ] },
          { type: "FAQ", style: "plain", title: "Questions", items: [
            { q: "Do you do walk-ins?", a: "On Saturdays, for small flash pieces." + S },
            { q: "How old do I need to be?", a: "18, with photo ID on the day." },
            { q: "How do I look after it?", a: "Wash gently, keep it moisturised and out of the sun for two weeks." },
          ] },
          { type: "Banner", style: "accent", title: "Got an idea?", body: "Tell us about it and we'll find the right artist.", label: "Book a consult", href: "/book" },
        ],
      },
    ],
  },

  tutor: {
    name: "Tutoring, classes or courses",
    kind: "education",
    blurb: "Subjects, prices, how lessons work, results, tutors, parents' questions and a free first lesson button.",
    purpose: "Reassure parents and students: what's taught, by whom, what it costs, how progress is shared, and an easy first lesson.",
    look: "tiles",
    design: { font: "friendly", corners: "round", spacing: "comfy", width: "normal", align: "left", hero: "banner", sections: "boxed", mode: "light", background: "#f4f8ff" },
    colors: { main: "#2563eb", second: "#f59e0b" },
    direction: "Bright, friendly and organised. Blue with a sunny yellow, rounded shapes and simple school line icons.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "Years 3 to 12 · maths and English" + S, title: "Confidence, one lesson at a time.", body: "Patient tutors, small groups and a short note to parents after every session." + S, label: "Book a free first lesson", href: "/book", art: "line:graduation-cap" },
          { type: "Cards", layout: "grid", style: "plain", title: "Subjects", items: [
            { title: "Maths", body: "From times tables to senior calculus.", art: "line:calculator" },
            { title: "English", body: "Reading, essays and exam writing.", art: "line:book-open" },
            { title: "Study skills", body: "Planning, notes and beating exam nerves.", art: "line:notebook-pen" },
          ] },
          { type: "Products", layout: "list", style: "plain", title: "Prices", items: [
            { name: "One on one", price: "$65 an hour" + S, body: "In person or online.", label: "Book", href: "/book" },
            { name: "Small group", price: "$35 an hour" + S, body: "Up to four students at the same level.", label: "Book", href: "/book" },
          ] },
          { type: "Stats", layout: "row", style: "panel", items: [ { value: "300+", label: "students helped" + S }, { value: "1 grade", label: "average lift in a term" + S }, { value: "Free", label: "first lesson" } ] },
          { type: "FAQ", style: "plain", title: "Parents ask", items: [
            { q: "Are your tutors checked?", a: "Every tutor holds a current working with children check." + S },
            { q: "How will I know it's working?", a: "You get a short report after every session." },
          ] },
          { type: "Banner", style: "accent", title: "Try a lesson free", body: "No sign-up fee and no lock-in.", label: "Book a free first lesson", href: "/book" },
        ],
      },
    ],
  },

  law: {
    name: "Law, accounting or professional services",
    kind: "professional",
    blurb: "Calm and trustworthy: areas of practice, how you work, fees, the people, and a first consultation button.",
    purpose: "Earn trust from people with a worry: plain-English areas of practice, how fees work, who they'll deal with, and an easy first call.",
    look: "plain",
    design: { font: "classic", corners: "sharp", spacing: "airy", width: "normal", align: "left", hero: "simple", sections: "flat", mode: "light", background: "#f8f7f4" },
    colors: { main: "#1e3a5f", second: "#8a6d3b" },
    direction: "Quiet confidence. Navy and muted gold, a classic serif, generous space and a few fine line icons.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "center", style: "accent", eyebrow: "Family lawyers · Brisbane" + S, title: "Clear advice when it matters.", body: "We help families through separation, parenting and property matters with care and plain English." + S, label: "Book a first consultation", href: "/contact", art: "line:scale" },
          { type: "Cards", layout: "list", style: "plain", title: "How we can help", items: [
            { title: "Separation and divorce", body: "What to do first, and what you're entitled to.", art: "line:file-text" },
            { title: "Parenting arrangements", body: "Plans that put the children first.", art: "line:users" },
            { title: "Property settlement", body: "A fair split, without a long fight.", art: "line:house" },
          ] },
          { type: "Text", layout: "split", style: "panel", title: "How we work", body: "You'll always know what's happening and what it will cost. We give you a written fee estimate before any work starts, and we answer your calls." },
          { type: "Team", layout: "list", style: "plain", title: "Our lawyers", items: [
            { name: "Anne Hartley" + S, role: "Principal, accredited family law specialist", body: "Twenty years helping families settle without court." },
            { name: "Ben Osei" + S, role: "Senior associate", body: "Parenting matters and mediation." },
          ] },
          { type: "FAQ", style: "plain", title: "Common questions", items: [
            { q: "What does a first consultation cost?", a: "A fixed fee for one hour, credited if you go ahead." + S },
            { q: "Do I have to go to court?", a: "Most matters settle without it. We'll tell you honestly if yours might not." },
          ] },
          { type: "Contact", style: "plain", title: "Talk to us", body: "Everything you tell us is confidential.", phone: "(07) 5555 0177", email: "hello@example.com", address: "Level 4, 1 Example St, Brisbane" + S },
        ],
      },
    ],
  },

  podcast: {
    name: "Podcast, YouTube or creator",
    kind: "creator",
    blurb: "The show in one line, latest episodes, where to listen, the hosts, numbers and a subscribe button.",
    purpose: "Turn a visitor into a listener: what the show is, the latest episodes, where to listen, and why the hosts are worth hearing.",
    look: "tiles",
    design: { font: "tech", corners: "soft", spacing: "comfy", width: "wide", align: "left", hero: "big", sections: "outlined", mode: "dark", background: "#0b1020", pattern: "dots" },
    colors: { main: "#a78bfa", second: "#22d3ee" },
    direction: "Late-night audio. Violet and cyan on deep navy, techy lettering, soft dots and microphone and waveform line icons.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "New episodes every Thursday" + S, title: "Mysteries, solved slowly.", body: "Two friends dig into unsolved cases, strange history and the stories nobody finished telling." + S, label: "Listen now", href: "#episodes", art: "line:mic" },
          { type: "Events", layout: "list", style: "plain", title: "Latest episodes", items: [
            { date: "Ep 48" + S, title: "The lighthouse that went dark", place: "52 minutes", label: "Play", href: "https://example.com/ep48" },
            { date: "Ep 47" + S, title: "The man with no name", place: "61 minutes", label: "Play", href: "https://example.com/ep47" },
            { date: "Ep 46" + S, title: "Letters from nowhere", place: "44 minutes", label: "Play", href: "https://example.com/ep46" },
          ] },
          { type: "Logos", style: "plain", title: "Listen on", items: [ { name: "Spotify" }, { name: "Apple Podcasts" }, { name: "YouTube" }, { name: "Pocket Casts" } ] },
          { type: "Stats", layout: "row", style: "panel", items: [ { value: "48", label: "episodes" + S }, { value: "1.2m", label: "listens" + S }, { value: "4.8", label: "average rating" + S } ] },
          { type: "Team", layout: "grid", style: "plain", title: "Your hosts", items: [
            { name: "Mel" + S, role: "Researcher", body: "Reads the court files so you don't have to.", art: "line:search" },
            { name: "Rob" + S, role: "Storyteller", body: "Asks the questions you're thinking.", art: "line:headphones" },
          ] },
          { type: "Banner", style: "accent", title: "Never miss an episode", body: "Follow the show wherever you listen.", label: "Subscribe", href: "https://example.com/subscribe" },
        ],
      },
    ],
  },

  farm: {
    name: "Farm, market or makers",
    kind: "produce",
    blurb: "What's in season, opening days, the story of the place, how to find the stall and an earthy, homemade feel.",
    purpose: "Bring people out to the farm gate or market: what's fresh now, when you're open, where to find you and why it's worth the drive.",
    look: "journal",
    design: { font: "handwritten", corners: "round", spacing: "comfy", width: "normal", align: "center", hero: "banner", sections: "boxed", mode: "light", background: "#f7f1e3" },
    colors: { main: "#4d7c0f", second: "#78350f" },
    direction: "Earthy and homemade. Leaf green and soil brown on cream, handwritten headings and friendly line drawings of eggs, bees and veg.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "cover", style: "accent", eyebrow: "Farm gate stall · open weekends" + S, title: "Fresh from our paddock.", body: "Free-range eggs, raw honey and whatever the garden gave us this week, sold from the shed by the road." + S, label: "What's in season", href: "#season", art: "line:sprout" },
          { type: "Menu", layout: "columns", style: "plain", title: "In the shed this week", items: [
            { group: "Eggs and honey", name: "Free-range eggs", price: "$8 a dozen" + S },
            { group: "Eggs and honey", name: "Raw honey, 500 g", price: "$14" + S },
            { group: "Veg", name: "Pumpkins", price: "$5 each" + S },
            { group: "Veg", name: "Mixed salad bag", price: "$6" + S },
          ] },
          { type: "Cards", layout: "rows", style: "plain", title: "About the farm", items: [
            { title: "Happy chooks", body: "Two hundred hens on open pasture, moved to fresh grass every week.", art: "line:egg" },
            { title: "Our own bees", body: "Twelve hives on the creek flats. The honey changes with the season.", art: "line:flower-2" },
          ] },
          { type: "Hours", style: "panel", title: "When we're open", body: "Honesty box when nobody's around.", items: [ { day: "Saturday", time: "7 am to 1 pm" + S }, { day: "Sunday", time: "7 am to 12 pm" + S } ] },
          { type: "Contact", style: "plain", title: "Find the stall", body: "Look for the yellow shed and the chalkboard sign.", phone: "(07) 5555 0155", address: "100 Example Rd, Wattle Creek" + S, label: "Get directions", href: "https://example.com/map" },
          { type: "Banner", style: "accent", title: "Come for the eggs, stay for a chat", body: "Bring a bag and some coins.", label: "Find us", href: "#find" },
        ],
      },
    ],
  },

  clinic: {
    name: "Clinic or health practice",
    kind: "health",
    blurb: "Treatments with prices, the practitioners, how a first visit works, health fund questions and a book button. Calm and trustworthy.",
    purpose: "Help people feel safe booking: what you treat, who they will see, what it costs, what happens at the first visit, and an easy way to book.",
    look: "clean-light",
    design: { font: "modern", corners: "round", spacing: "airy", width: "normal", align: "left", hero: "big", sections: "shadow", mode: "light" },
    colors: { main: "#0e7490", second: "#164e63" },
    direction: "Calm, clean clinic. Soft teal and white, rounded friendly sans, simple line icons of hearts, hands and calendars, nothing clinical or scary.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", eyebrow: "Physio and massage · Paddington" + S, title: "Move easier, feel better.", body: "Hands-on treatment and a clear plan, from people who take the time to listen." + S, label: "Book an appointment", href: "/book", art: "line:heart-pulse" },
          { type: "Cards", layout: "grid", style: "plain", title: "What we help with", items: [
            { title: "Back and neck pain", body: "Desk aches, stiff mornings and old injuries that keep coming back.", art: "line:activity" },
            { title: "Sports injuries", body: "Sprains, strains and getting you back to training safely.", art: "line:footprints" },
            { title: "After surgery", body: "Step-by-step rehab that fits around your surgeon's plan.", art: "line:shield-check" },
          ] },
          { type: "Menu", layout: "list", style: "panel", title: "Fees", body: "Health fund rebates are claimed on the spot.", items: [
            { name: "First visit, 45 minutes", price: "$110" + S, note: "Assessment, treatment and a plan" },
            { name: "Follow-up, 30 minutes", price: "$90" + S },
            { name: "Remedial massage, 60 minutes", price: "$120" + S },
          ] },
          { type: "Team", layout: "grid", style: "plain", title: "Your practitioners", items: [
            { name: "Dr Anna Lee" + S, role: "Physiotherapist", body: "Twelve years with runners and desk workers.", art: "line:user-round" },
            { name: "Ben Okafor" + S, role: "Remedial massage", body: "Firm hands and good chat, or quiet if you prefer.", art: "line:hand-heart" },
          ] },
          { type: "Cards", layout: "steps", style: "plain", title: "Your first visit", items: [
            { title: "Book online", body: "Pick a time that suits. No referral needed." },
            { title: "We listen", body: "We ask about your pain, your work and what you want to get back to." },
            { title: "Treat and plan", body: "Hands-on treatment, then a few simple exercises to take home." },
          ] },
          { type: "FAQ", style: "plain", title: "Questions", items: [
            { q: "Do I need a referral?", a: "No. You can book straight in." },
            { q: "Can I claim on my health fund?", a: "Yes. Bring your card and we claim it at the desk." + S },
            { q: "What should I wear?", a: "Something comfortable you can move in." },
          ] },
          { type: "Banner", style: "accent", title: "Ready to feel better?", body: "Appointments most days, including Saturday mornings." + S, label: "Book an appointment", href: "/book" },
        ],
      },
      {
        slug: "contact",
        title: "Contact",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Find the clinic", body: "Parking out the back and a ramp at the front door." + S },
          { type: "Contact", style: "panel", title: "Get in touch", phone: "(07) 5555 0160", email: "hello@example.com", address: "12 Example St, Paddington" + S, hours: "Mon to Fri 7 am to 7 pm, Sat 8 am to 12 pm" + S },
        ],
      },
    ],
  },

  stay: {
    name: "Holiday stay, B&B or hotel",
    kind: "accommodation",
    blurb: "The rooms with prices, what's included, the area, guest reviews and a check-availability button. Relaxed and inviting.",
    purpose: "Make guests picture themselves there and book: the rooms and rates, what's included, what's nearby, house rules and how to book.",
    look: "journal",
    design: { font: "classic", corners: "soft", spacing: "airy", width: "wide", align: "left", hero: "big", sections: "flat", mode: "light", background: "#f8f4ec" },
    colors: { main: "#9a3412", second: "#3f2a1d" },
    direction: "Slow weekend away. Warm terracotta and linen, a classic serif, line drawings of beds, coffee cups and hills, lots of breathing room.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "cover", style: "accent", eyebrow: "Two cottages · Montville" + S, title: "Slow mornings in the hills.", body: "Wood fires, big breakfasts and a view all the way to the coast." + S, label: "Check availability", href: "/book", art: "line:mountain" },
          { type: "Products", layout: "grid", style: "plain", title: "The cottages", items: [
            { name: "Fern Cottage", price: "from $260 a night" + S, body: "Sleeps two. Spa bath, fireplace and a deck over the valley.", label: "Check dates", href: "/book", art: "line:bed-double" },
            { name: "Creek House", price: "from $340 a night" + S, body: "Sleeps four. Two bedrooms and a garden down to the creek.", label: "Check dates", href: "/book", art: "line:house" },
          ] },
          { type: "Cards", layout: "grid", style: "plain", title: "Included with every stay", items: [
            { title: "Breakfast hamper", body: "Local eggs, bread and jam waiting in the fridge.", art: "line:coffee" },
            { title: "Wood for the fire", body: "Stacked and dry, with kindling and matches.", art: "line:flame" },
            { title: "Fast wifi", body: "If you really must check your email.", art: "line:wifi" },
          ] },
          { type: "Quotes", layout: "grid", style: "plain", title: "What guests say", items: [
            { quote: "We didn't leave the deck for two days. Perfect.", name: "Lucy and Mark" + S, role: "Stayed in June" },
            { quote: "The breakfast hamper alone is worth the drive.", name: "Sanjay P." + S, role: "Stayed in March" },
          ] },
          { type: "FAQ", style: "plain", title: "Good to know", items: [
            { q: "Check-in and check-out?", a: "Check in from 2 pm, check out by 10 am." + S },
            { q: "Are pets allowed?", a: "Small dogs are welcome in Creek House." + S },
            { q: "Is there a minimum stay?", a: "Two nights on weekends." + S },
          ] },
          { type: "Banner", style: "accent", title: "Your weekend is waiting", body: "Weekends book out a month ahead." + S, label: "Check availability", href: "/book" },
        ],
      },
      {
        slug: "area",
        title: "The area",
        blocks: [
          { type: "Hero", layout: "center", style: "plain", title: "Things to do nearby", body: "Everything here is a short drive from your door." },
          { type: "Cards", layout: "rows", style: "plain", items: [
            { title: "Waterfall walks", body: "A two-hour loop through rainforest, ten minutes away." + S, art: "line:trees" },
            { title: "Village cafes", body: "Pies, galleries and the best scones on the range." + S, art: "line:utensils" },
            { title: "Sunset lookout", body: "Bring a blanket. You can see the islands on a clear night." + S, art: "line:sunset" },
          ] },
        ],
      },
    ],
  },

  festival: {
    name: "Festival, market or fair",
    kind: "event",
    blurb: "Date and place in big type, the line-up, stalls or activities, tickets with prices, getting there and an FAQ. Bright and fun.",
    purpose: "Sell tickets and get people there: when and where, what's on, what it costs, how to get there and what to bring.",
    look: "poster",
    design: { font: "bold", corners: "round", spacing: "comfy", width: "wide", align: "left", hero: "big", sections: "flat", mode: "light", background: "#fff6e0" },
    colors: { main: "#ff5470", second: "#111111" },
    direction: "Loud summer street festival. Hot pink, sunshine yellow and sky blue on cream, thick black outlines, heavy type and playful line drawings of music, food and tents.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "cover", style: "accent", eyebrow: "Sat 6 March · West End" + S, title: "Bright Lanes Street Fest", body: "Three stages, sixty food stalls and the whole street closed to cars from noon till late." + S, label: "Get tickets", href: "/tickets", art: "line:party-popper" },
          { type: "Events", layout: "cards", style: "plain", title: "On the main stage", items: [
            { date: "2 pm" + S, title: "The Sun Rays", place: "Main stage", body: "Sunny surf pop to start the day." },
            { date: "5 pm" + S, title: "Kid Velvet", place: "Main stage", body: "Disco, brass and a lot of glitter." },
            { date: "8 pm" + S, title: "Lowtide Club", place: "Main stage", body: "The closing party. Bring your dancing shoes." },
          ] },
          { type: "Cards", layout: "grid", style: "plain", title: "Around the festival", items: [
            { title: "Food alley", body: "Sixty stalls from dumplings to doughnuts.", art: "line:utensils" },
            { title: "Makers market", body: "Prints, plants, vintage and handmade gifts.", art: "line:shopping-bag" },
            { title: "Kids corner", body: "Face paint, bubbles and a silent disco.", art: "line:smile" },
          ] },
          { type: "Products", layout: "grid", style: "panel", title: "Tickets", items: [
            { name: "Early bird", price: "$25" + S, body: "Limited, until 1 February.", label: "Buy", href: "/tickets" },
            { name: "General entry", price: "$35" + S, body: "All stages, all day.", label: "Buy", href: "/tickets" },
            { name: "Kids under 12", price: "Free" + S, body: "With a paying adult.", label: "Get a pass", href: "/tickets" },
          ] },
          { type: "FAQ", style: "plain", title: "Before you come", items: [
            { q: "How do I get there?", a: "Trains run every ten minutes to South Brisbane. Bikes park free at the gate." + S },
            { q: "Can I bring a picnic?", a: "Yes, but no glass and no alcohol." + S },
            { q: "What if it rains?", a: "We go ahead, rain or shine. Bring a poncho." },
          ] },
          { type: "Banner", style: "accent", title: "See you on the street", body: "Early bird tickets end 1 February." + S, label: "Get tickets", href: "/tickets" },
        ],
      },
    ],
  },

  pets: {
    name: "Pet grooming, walking or sitting",
    kind: "pets",
    blurb: "Services with prices, how a booking works, the people who care for the pets, happy-owner reviews and a book button. Warm and playful.",
    purpose: "Win owners' trust and bookings: what you offer, what it costs, who looks after their pet, and how easy it is to book.",
    look: "tiles",
    design: { font: "friendly", corners: "round", spacing: "comfy", width: "normal", align: "left", hero: "big", sections: "flat", mode: "light", background: "#f4f1ea", pattern: "dots" },
    colors: { main: "#ea580c", second: "#3b2416" },
    direction: "Happy dog wash. Warm orange and toasted brown on oatmeal, round friendly type, bouncy line drawings of paws, bones and bath tubs.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "split", style: "accent", eyebrow: "Dog grooming and walks · Bulimba" + S, title: "Clean, happy, tired dogs.", body: "Gentle grooming and small-group walks, with photos sent to you along the way." + S, label: "Book a groom", href: "/book", art: "line:dog" },
          { type: "Menu", layout: "columns", style: "plain", title: "Services and prices", items: [
            { group: "Grooming", name: "Wash and dry, small dog", price: "$55" + S },
            { group: "Grooming", name: "Full groom, medium dog", price: "$85" + S, note: "Wash, clip, nails and ears" },
            { group: "Grooming", name: "Nail trim", price: "$15" + S },
            { group: "Walks", name: "Group walk, one hour", price: "$30" + S, note: "Four dogs at most" },
            { group: "Walks", name: "Solo walk, 30 minutes", price: "$28" + S },
          ] },
          { type: "Cards", layout: "steps", style: "plain", title: "How it works", items: [
            { title: "Book online", body: "Pick a time and tell us about your dog." },
            { title: "Meet and greet", body: "A free ten-minute hello before the first visit." },
            { title: "Pick up a happy dog", body: "We send photos and a little report card." },
          ] },
          { type: "Team", layout: "grid", style: "plain", title: "Who looks after them", items: [
            { name: "Jo" + S, role: "Groomer", body: "Nervous dogs are her speciality.", art: "line:paw-print" },
            { name: "Liam" + S, role: "Dog walker", body: "Knows every off-lead park on the river.", art: "line:footprints" },
          ] },
          { type: "Quotes", layout: "single", style: "panel", items: [ { quote: "Biscuit used to hate baths. Now she drags me to the door.", name: "Hannah R." + S, role: "Biscuit's human" } ] },
          { type: "Banner", style: "accent", title: "First groom 20% off", body: "For new dogs this month." + S, label: "Book a groom", href: "/book" },
        ],
      },
    ],
  },

  kids: {
    name: "Kids parties, play or activities",
    kind: "kids",
    blurb: "Party packages with prices, what kids get to do, safety and supervision, parents' questions and a booking button. Bright and bouncy.",
    purpose: "Make parents say yes: clear packages and prices, what the kids will do, how they are kept safe, and an easy way to book a date.",
    look: "poster",
    design: { font: "friendly", corners: "round", spacing: "comfy", width: "wide", align: "center", hero: "big", sections: "flat", mode: "light", background: "#fff6e0" },
    colors: { main: "#2563eb", second: "#111111" },
    direction: "Birthday party energy. Primary blue, sunshine yellow and pink on cream, thick outlines, chunky round type and line drawings of cakes, balloons and stars.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { type: "Hero", layout: "cover", style: "accent", eyebrow: "Parties for ages 3 to 10" + S, title: "The best birthday ever.", body: "We bring the games, the bubbles and the fun. You bring the cake and take the photos." + S, label: "Book a party", href: "/book", art: "line:cake" },
          { type: "Products", layout: "grid", style: "plain", title: "Party packages", items: [
            { name: "Little party", price: "$290" + S, body: "One hour, up to 10 kids, games and bubbles.", label: "Book", href: "/book", art: "line:balloon" },
            { name: "Big party", price: "$420" + S, body: "Two hours, up to 20 kids, games, face paint and a piñata.", label: "Book", href: "/book", art: "line:party-popper" },
            { name: "Superstar", price: "$590" + S, body: "Everything, plus a magic show and a party bag for every kid.", label: "Book", href: "/book", art: "line:star" },
          ] },
          { type: "Cards", layout: "grid", style: "plain", title: "What the kids get up to", items: [
            { title: "Games", body: "Parachute, treasure hunts and freeze dance.", art: "line:puzzle" },
            { title: "Face paint", body: "Tigers, butterflies and superheroes.", art: "line:palette" },
            { title: "Bubbles", body: "Giant ones. Some kids fit inside.", art: "line:sparkles" },
          ] },
          { type: "Cards", layout: "rows", style: "plain", title: "Safe and simple", items: [
            { title: "Checked and trained", body: "Every host holds a working with children check and first aid." + S, art: "line:shield-check" },
            { title: "We tidy up", body: "We pack everything away so you can sit down at the end." , art: "line:smile" },
          ] },
          { type: "FAQ", style: "plain", title: "Parents ask", items: [
            { q: "Do you come to us?", a: "Yes. Any home, park or hall within 30 km of the city." + S },
            { q: "What about food?", a: "You bring food and cake. We can suggest a caterer." },
            { q: "How far ahead should I book?", a: "Saturdays fill up about six weeks out." + S },
          ] },
          { type: "Banner", style: "accent", title: "Pick a date", body: "A $50 deposit holds your party." + S, label: "Book a party", href: "/book" },
        ],
      },
    ],
  },
};

// The short list for the start page picker (no page content).
// Extra words people might type into the template finder, so "lawyer" finds the law template.
const FIND_WORDS = {
  tradie: "plumber electrician sparky builder carpenter cleaner gardener landscaper handyman mechanic painter roofer pest",
  cafe: "restaurant coffee bakery bar pub food takeaway menu bistro diner pizza",
  shop: "store ecommerce products candles clothing jewellery handmade online sell",
  portfolio: "designer illustrator artist freelancer agency brand",
  band: "music musician gig concert dj singer tour party event festival",
  gaming: "games discord esports clan guild club community lan",
  nonprofit: "charity donate volunteer rescue foundation church community fundraiser",
  app: "startup saas software product launch landing pricing",
  blog: "personal writer journal newsletter diary",
  photographer: "photography photos videographer wedding portrait",
  arcade: "retro games pinball amusement fun centre kids",
  salon: "hair beauty nails barber spa massage bookings",
  wedding: "marriage engagement party rsvp celebration birthday anniversary",
  realestate: "real estate agent property agency homes rentals listings realtor",
  gym: "fitness personal trainer coach yoga pilates crossfit studio martial arts boxing",
  tattoo: "piercing barber studio ink artist",
  tutor: "tutoring teacher school lessons classes courses music lessons driving",
  law: "lawyer solicitor legal accountant accounting tax bookkeeper consultant advisor financial",
  podcast: "youtube creator youtuber streamer influencer show channel",
  farm: "market produce stall eggs honey makers craft garden nursery",
  clinic: "physio physiotherapy chiropractor dentist dental doctor gp clinic health massage osteo podiatrist psychologist counsellor vet naturopath",
  stay: "accommodation airbnb holiday rental bnb b&b hotel motel cottage cabin guesthouse retreat glamping lodge",
  festival: "fair fete market night market street festival carnival show expo fun run tickets",
  pets: "dog cat pet grooming groomer walker walking sitter sitting daycare boarding kennel",
  kids: "children kids party parties birthday play centre playgroup daycare childcare holiday program entertainer magician",
};

export function templateList() {
  return Object.entries(TEMPLATES).map(([id, t]) => ({ id, name: t.name, kind: t.kind, blurb: t.blurb, look: t.look, colors: t.colors, pages: t.pages.map((p) => p.title), words: FIND_WORDS[id] || "" }));
}

export function getTemplate(id) {
  return typeof id === "string" && Object.hasOwn(TEMPLATES, id) ? TEMPLATES[id] : null;
}

// What the AI is told about the template a site started from, on every later change.
// Plain text, about 1 KB, so it fits every model's prompt.
export function templateBrief(id) {
  const t = getTemplate(id);
  if (!t) return "";
  const plan = (p) =>
    p.blocks
      .map((b) => `${b.type}${b.layout ? ` (${b.layout})` : ""}${b.style && b.style !== "plain" ? ` ${b.style}` : ""}${b.title ? `: "${b.title}"` : ""}`)
      .join(", ");
  return [
    `This site started from Sprout's "${t.name}" template.`,
    `What the template is for: ${t.purpose}`,
    `Its art direction: ${t.direction}`,
    `Its look: ${t.look}; design keys ${Object.entries(t.design).map(([k, v]) => `${k} ${v}`).join(", ")}; colours main ${t.colors.main}, second ${t.colors.second}.`,
    ...t.pages.map((p) => `Template page "${p.title}" (/${p.slug}): ${plan(p)}.`),
    "Text from the template is sample content. When the owner gives real details (names, prices, hours, contact details), replace the sample text and drop its (sample) mark. Keep the template's page plan, voice and look unless the owner asks for something different, and use the same kinds of blocks for new pages.",
  ].join("\n");
}
