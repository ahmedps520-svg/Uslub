# Uslub Al-Umran Engineering Consultancy — شركة أسلوب العمران للاستشارات الهندسية

Proposed site for **Uslub Al-Umran Engineering Consultancy**, a professional LLC with offices in Jeddah (Al Rawdah) and Makkah (Al Awali).
Built from their company-profile cover, logo, Google Maps listings and Instagram bio. Their own domain, uslub-sa.com, only shows "Under Construction".
Plain HTML/CSS/JS, no build step, no dependencies. Marked `noindex`: this is a pitch, not their official site yet.

## Run it

```bash
npx --yes serve -l 5440 uslub
```

(or `preview_start uslub`, which is in `.claude/launch.json`)

## Business details baked in

| Field | Value | Source |
|---|---|---|
| SCE licence | 5110005140 (Architectural · Civil · Electrical) | profile cover |
| Jeddah Municipality reg. | 3900072049 (Architectural · Structural · Electrical · Surveying) | profile cover |
| Unified national no. | 7003874224, professional LLC | profile cover |
| VAT | 311990365400003 | profile cover |
| Jeddah office | Al Rawdah, Prince Saud Al Faisal St · 4451 · JERB4451 | profile cover + Google |
| Jeddah phones | 059 999 7373 · 055 655 9209 | profile cover |
| Email | work@uslub-sa.com | profile cover |
| Jeddah hours | Sun–Thu 11:00 AM–5:30 PM, Fri–Sat closed | Google listing (see "confirm") |
| Jeddah map | 21.5629439, 39.166641 · place_id ChIJcZTFppXRwxURhdaQT2SsU-g | Google |
| Makkah office | Al Awali, corner of Ibrahim Al Juffali St and Sheikh Mohammed bin Manea St · 9V4R+52 | Google |
| Makkah phones | 012 550 6117 · 012 550 6118 | Google |
| Makkah hours | Sat–Wed 8:30 AM–6:00 PM, Thu 8:00 AM–2:00 PM, Fri closed | Google |
| Makkah map | 21.3554723, 39.8900609 · place_id ChIJ4ztRc-YFwhUR11Qtxp2cohE | Google |
| Instagram | @uslub.alomran | Instagram |
| Team disciplines | Planners, architects, land surveying, supervision, interior design, project management, engineering arbitration | Instagram bio |
| Tagline | "لنصنع تصميمًا يحافظ على هوية المكان، بلغةٍ تناسب الحاضر" | Instagram bio |

Arabic is the default and ships in the markup. The EN toggle is remembered in `localStorage` as `uslub-lang`.
Switching language plays a full-screen **drawing-sheet transition** (~1.9 s): a night blueprint sheet, led by a bronze band,
sweeps across the way the new language reads (left to right into English, right to left into Arabic) and plots itself
(sheet border, centre lines, compass circles, a protractor ring, a radius dimension, the language name dimensioned, a title
block with the date); the page changes only while the sheet fully covers it, then the sheet clears the same way.
Taps during the transition are ignored. Built in `switchLang` in main.js section 1, styled under `.lx` in style.css.
The open/closed badge on each office card is worked out live in Riyadh time from the hours above.

## What's on the page

Veil intro (the logo's converging lines assemble the mark on every load, refreshes included) · **Film** (22 Dec) ·
Hero with a self-drawing
elevation and a **blueprint slider** (the same drawing as a night blueprint; drag the handle across, it sweeps once
when first seen) · Licences title block (4 numbers, click to copy) · The practice (section drawing that draws as you
scroll) · **Disciplines ticker** (drifts, speeds up and turns with the scroll) · **7 services** as a "drawing index": each row previews its own sheet, and opens a full detail sheet
(`<dialog>`, prev/next, deep links like `#svc-survey`) · **Project route planner** (03): pick where your project stands
(6 situations) and a life-cycle diagram draws the services you need in order; any step opens its sheet, and "request this
route" fills the contact form · Sequence of work (4 steps) · Their words (dark band with
the logo's three bands) · Locations: a **coverage plot** (both offices at their real coordinates,
the ≈78 km between them, live lat/lon under the cursor, "service area: unlimited"), then Makkah and Jeddah with maps, live open/closed status and directions ·
Contact form · Footer with the Mamar credit. Phones get a bottom dock (call, email, start a project).
Desktop extras: cards light up under the cursor, buttons lean towards it, section numbers decode like a plotter.
9 Dec motion round: the dark quote band opens from an inset frame to full width and its words ink in as you scroll;
a bronze survey marker rides the sequence-of-work line and each step rules a line under its number when reached; the project brief has a 5-part completion gauge (name, mobile, service, location,
description) along its header rule.
12 Dec: all copy rewritten in a warmer, plainer voice (singular, first person, no stacked formal phrases), and Shatha's
prompt asks for the same tone; smaller disciplines ticker; A·01 drawn as a villa elevation; review and footer wordmark removed;
email is work@uslub-sa.com. Search meta descriptions stay as keyword lists on purpose.

Copy tone (Ahmed, 8 Dec, replacing 7 Dec): professional engineering language everywhere, addressing the visitor in the
**singular** (خدمتك، مشروعك) for consistency with "في خدمتك، في أي مكان", which is now the locations title (EN "At your service,
anywhere."). The offices are still Makkah, then Jeddah, and the team goes to the project site wherever it is. Tagline:
"دقّة التصميم، وانضباط التنفيذ" (Precise design. Disciplined delivery.). Service sheets are written as scope of work
(نطاق الأعمال). Phone numbers are never tied to an office: all four are listed together as "our numbers" in the contact
section and footer, and the location cards carry only address and hours.

## Contact form (12 Dec)

The form sends the request from the page itself: no email app opens. It posts to **FormSubmit**
(`data-endpoint` on `#form`: `https://formsubmit.co/ajax/work@uslub-sa.com`), a free service that emails it to
work@uslub-sa.com. Nothing of ours sits in between (not ForgeBase, not Ahmed's PC), so it works for as long as GitHub
Pages and FormSubmit are up. The email is a table, always in Arabic for the office (name, mobile, email, service,
project location, description, and the visitor's language), with the subject "طلب مشروع من الموقع — service — name".
If the visitor gave an email, replying answers them directly.

- **One-time activation:** the first request sent to a new address makes FormSubmit email work@uslub-sa.com an
  "Activate Form" link. Someone at the company must click it; until then requests aren't delivered. Send one test
  from the live page, then click the link in that inbox. Moving to uslub-sa.com may ask for activation once more.
  After activating, FormSubmit's email offers a random alias; putting it in `data-endpoint` hides the address from bots.
- **If sending fails** (not activated yet, FormSubmit down, no connection): the note offers the same request ready in the
  visitor's email app (a mailto link) and the 059 999 7373 call link, and keeps what they typed.
- A hidden `_honey` field catches form bots: if it's filled, the page thanks the bot and sends nothing.
- Shatha's prompt describes the form the same way (`backend/shatha/index.js`).

## Search (SEO, 12 Dec)

Goal: first result for "uslub", "Uslub Al-Umran" and "أسلوب العمران". Set up like invtra.store:
brand-first title in both scripts (`أسلوب العمران | Uslub Al-Umran — …`), the Latin name in the description, canonical,
`og:url`, absolute `og:image` with size and alt, Twitter card tags, and two JSON-LD blocks: `ProfessionalService` (both
offices, licences, hours, areas served, `alternateName` spellings incl. "Uslub Al Omran") and `WebSite` (the name Google
shows as the site name). `robots.txt` keeps the internal tools (attendance, hub, brain, worker…) out of search and points
to `sitemap.xml`. Google reads robots.txt only at a domain's root, so it takes effect on uslub-sa.com.

The page still carries `noindex`: Google ignores it until that line goes.

### Launch on uslub-sa.com

1. Replace `https://projects.mamar.site/Uslub/` with `https://uslub-sa.com/` in `index.html` (head + JSON-LD),
   `robots.txt` and `sitemap.xml`, and remove `<meta name="robots" content="noindex, nofollow">`.
2. Add a `CNAME` file containing `uslub-sa.com`, point the domain's DNS at GitHub Pages, and tick "Enforce HTTPS".
   Old projects.mamar.site/Uslub/ links then redirect to the domain.
3. Google Search Console: add the uslub-sa.com domain property (verified through DNS) and submit `sitemap.xml`.
4. Set the website on both Google Maps listings (Makkah and Jeddah) and on Instagram to https://uslub-sa.com.
   Links from their own profiles are what make a brand name rank first.
5. Re-send a test from the form (FormSubmit may ask for activation again on the new domain).

## المهندسة شذى (Engineer Shatha), the AI assistant

A floating surveying instrument (theodolite reticle, protractor ticks, a sweeping scan arc) in a lower corner.
Drag it anywhere: it glides to the nearer side and remembers the spot (`localStorage` `uslub-shatha-pos`; arrow keys
move it too). Tap it to open a drafting-sheet chat: beside the instrument on a desktop (its header drags the pair),
rising from the bottom on a phone. Four suggested questions, answers streamed as they're written, phone numbers and emails
turned into links, and a "project form" button when a visitor wants to start a project. The conversation lasts for the
browser session (`sessionStorage`). A name tag shows briefly once per visit. Arabic and English follow the site's toggle.

- **Backend:** `POST /shatha` on the Mamar API, a Cloudflare Worker (public, no API key):
  `https://mamar-api.alfikr.workers.dev/shatha`. Its source is `platform/server/api/shatha.js` in the mamar repo (moved off ForgeBase on 17 Dec 2026).
  The endpoint is the `data-endpoint` attribute on `#shatha` in `index.html`.
- **Model:** Claude Haiku 5.5 (`claude-haiku-5-5`), low effort, thinking off, answers capped at 600 tokens, last 10 turns only,
  500 characters per message. Everything she knows is in the function's system prompt (the facts on this page). She
  introduces herself by name in her first answer, refers to herself in the feminine, addresses the visitor formally in the singular
  in an engineering register, never gives prices, durations or regulations, and turns away anything off topic.
  After editing `platform/server/api/shatha.js`, run `npx wrangler deploy` in `mamar/platform/server` for the change to go live.
- **Limits:** 20 messages a day per visitor (a SHA-256 of their IP, never the IP) and 300 a day for the whole site, per Riyadh day,
  counted in the `shatha_usage` table of the Mamar database. Change them with the Worker vars `SHATHA_PER_VISITOR` / `SHATHA_PER_DAY`.
  Only the GitHub Pages site, uslub-sa.com and localhost may call it.
- **To switch it on** (until then she says she's unavailable and gives the phone and email): in `mamar\platform\server` run
  `npx wrangler secret put ANTHROPIC_API_KEY` and paste the key. This is also the key the mamar.site assistant reads.
- iPhone note: the chat input is 16px so Safari never zooms in when it's focused.

## iPhone "zoomed in, drags sideways" fix (7 Dec)

Safari on iPhone lets a finger pan into anything only the viewport hides, and then opens the page looking zoomed in.
`html, body { overflow-x: clip }` now clips at the page boxes too (clip makes no scroll container, so window scrolling and the
sticky service preview are unchanged), and `touch-action: manipulation` stops accidental double-tap zoom while keeping pinch zoom.
Emulated iPhones (WebKit) showed no overflow before or after; check it on a real iPhone.

## The film at the top

A 10-second AI flight (Higgsfield, from the company's own design renders) past their villas and buildings, sunset to
night, ending on a logo card. It starts muted when the veil lifts, plays **once** and rests on the card; it pauses off
screen, and the bar under it has sound and pause/replay. Phones (≤ 700px) get a square crop so the card's lettering
fits. With reduced motion, data saver or iPhone Low Power Mode it waits for a tap. The caption calls it an artistic
visualisation on purpose: these are designs, not photos of finished buildings. To replace it, export the same three
files into `assets/video/` (`film.mp4` 16:9, `film-phone.mp4` 1:1 centre crop, `film-poster.jpg` first frame) and
check the `.film__v` crop limits in style.css against the new last frame.

When style.css or main.js changes, bump its `?v=` in index.html: browsers keep the old file for 10 minutes, and an old
script on a new page leaves the film stopped.

## Design system

- **Palette** from their cover: paper `#F6F3EE`, graphite `#1F2023`, bronze `#B08A55` (deep `#957240`, ink `#7E5E2E`), night `#18191C`.
- **Type:** Zain (Arabic) + Jost (Latin, the wide-tracked caps echo the cover's "ENGINEERING CONSULTANCY").
- **Signature:** architectural line drawings that draw themselves, either on load (hero) or scrubbed by scroll
  (section), plus title-block details (crop marks, sheet numbers, a bronze scroll rail like the
  cover's bronze edge, a drafting crosshair over the hero on desktop). Interactive pieces stay in that language:
  blueprint vs elevation, a life-cycle route drawn like a section line, a coordinate plot for the offices.
- `prefers-reduced-motion`: no veil, the language switches instantly with no sheet, no movement, every drawing shown complete, the ticker stands still and the blueprint
  slider rests at 42% (it still drags).

## Things to confirm with Uslub Al-Umran

- **Jeddah hours.** Google shows Sun–Thu 11:00 AM–5:30 PM, but Monday is listed as "11 AM–5:30 AM" (a typo).
  The site uses 11:00 AM–5:30 PM for all five days. The 11:00 start is unusual for an office, so check it.
- **"4451" in the Jeddah address** is taken as the building number from the national address (JERB4451). Confirm.
- **WhatsApp:** no number is published, so there is no WhatsApp button. Both Jeddah numbers are mobiles; if one is
  on WhatsApp, a dock button is a one-line addition.
- **Makkah email:** a Gmail address (uslub.makkah@…) turned up in search but isn't on any official listing, so it's left out.
  Instagram is listed in the contact section and footer.
- **Facebook / TikTok:** a Facebook page is linked from the Makkah Google listing, and a TikTok account turned up
  in search that looks personal. Neither is linked, since neither is clearly an official company account. Add them if they are.
- **Service detail sheets:** the 7 services come from their cover and Instagram bio. The "what's included" lists
  under each are written from standard Saudi practice (Balady permits, survey decisions, supervision, etc.).
  They're not copied from Uslub material, so they need a read-through.
- **"Registered with Jeddah Municipality"** is used in the building-permits sheet, based on the registration
  number on their cover.
- **Drawings are illustrative.** The elevation, section and service sheets are concept drawings in their style,
  not their projects. All dimension and level numbers on them are decorative. Instagram has real project posts
  ("تصاميمنا", "إشراف وتنفيذ"), and with permission those images could replace or sit beside the drawings.
- **Reviews:** none on the page since 12 Dec (Ahmed asked to remove the client review). The Jeddah listing (4.0, 3 ratings) has star-only reviews with no text. Most other 5-star Makkah
  reviews (4.4, 30 ratings) praise a named engineer, and the house rule is no named employees. The aggregate
  rating is deliberately not shown.
- **No projects, client names, years founded or counters** are on the page. None were published.
- **"في خدمتك في أي مكان" (8 Dec, Ahmed's line):** the page now says the team reaches the project site wherever it is,
  and the coverage plot reads "service area: unlimited". Confirm they take projects outside Makkah and Jeddah.
- **Saudi Building Code** is named in the practice intro (designs comply with it) and in the ticker.
- **Route planner sequences** (e.g. land → survey → architectural design → permit → supervision) follow standard Saudi
  practice, not Uslub's own process. Worth a read-through with them.
- **Launch:** see "Launch on uslub-sa.com" above.

## Files

```
index.html             all markup, Arabic in place, English in data-en attributes
robots.txt             search crawler rules (active at a domain root: uslub-sa.com)
sitemap.xml            the page list for Google
assets/css/style.css   tokens, layout, drawing styles, reduced-motion + print
assets/js/main.js      language toggle, word split, line-drawing engine, veil, services sheet, office status, form,
                       hero blueprint slider, ticker, route planner, coverage plot (sections 15-19)
assets/css/shatha.css  the floating assistant: instrument, chat sheet, phone layout
assets/js/shatha.js    the assistant: drag + remembered position, chat, streaming, limits messages
assets/video/          the film (wide + phone) and its poster
assets/img/            name lockups (dark + light), favicon, app icons, og.jpg
assets/brand/          originals supplied: logo, mark, company-profile cover
```

## Attendance system (`attendance/`)

The company's attendance and HR system lives beside this site:

- Employees: `/attendance/`. Check in and out with a selfie, accepted only inside the office area.
- HR dashboard: `/attendance/admin.html`
- Server: `worker/` (Cloudflare Worker + D1). Tests: `tests/`. Details: [attendance/README.md](attendance/README.md).

## Uslub ecosystem
- `hub/`: ecosystem hub, linking everything ([/hub/](https://ahmedps520-svg.github.io/Uslub/hub/))
- `attendance/` + `worker/`: attendance app and HR dashboard (see `attendance/README.md`)
- `brain/`: Uslub Brain, Claude's persistent memory for the CEO (remote MCP server + dashboard; see `brain/README.md`)
