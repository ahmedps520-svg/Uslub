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
| Email | info@uslub-sa.com | profile cover |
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
The open/closed badge on each office card is worked out live in Riyadh time from the hours above.

## What's on the page

Veil intro (the logo's converging lines assemble the mark, once per session) · Hero with a self-drawing
elevation · Licences title block (4 numbers, click to copy) · The practice (section drawing that draws as you
scroll) · **7 services** as a "drawing index": each row previews its own sheet, and opens a full detail sheet
(`<dialog>`, prev/next, deep links like `#svc-survey`) · Sequence of work (4 steps) · Their words (dark band with
the logo's three bands) · One client review · Two offices with maps, live status, directions and call buttons ·
Contact form · Footer with the wordmark drawing itself and the Mamar credit. Phones get a bottom dock (call, email, start a project).

The contact form has no backend. It opens the visitor's email app with the message filled in, addressed to
info@uslub-sa.com (subject and body include the service and nearest office).

## Design system

- **Palette** from their cover: paper `#F6F3EE`, graphite `#1F2023`, bronze `#B08A55` (deep `#957240`, ink `#7E5E2E`), night `#18191C`.
- **Type:** Zain (Arabic) + Jost (Latin, the wide-tracked caps echo the cover's "ENGINEERING CONSULTANCY").
- **Signature:** architectural line drawings that draw themselves, either on load (hero) or scrubbed by scroll
  (section, footer wordmark), plus title-block details (crop marks, sheet numbers, a bronze scroll rail like the
  cover's bronze edge, a drafting crosshair over the hero on desktop).
- `prefers-reduced-motion`: no veil, no movement, every drawing shown complete.

## Things to confirm with Uslub Al-Umran

- **Jeddah hours.** Google shows Sun–Thu 11:00 AM–5:30 PM, but Monday is listed as "11 AM–5:30 AM" (a typo).
  The site uses 11:00 AM–5:30 PM for all five days. The 11:00 start is unusual for an office, so check it.
- **"4451" in the Jeddah address** is taken as the building number from the national address (JERB4451). Confirm.
- **WhatsApp:** no number is published, so there is no WhatsApp button. Both Jeddah numbers are mobiles; if one is
  on WhatsApp, a dock button is a one-line addition.
- **Makkah email:** a Gmail address (uslub.makkah@…) turned up in search but isn't on any official listing, so it's left out.
  The Makkah card shows Instagram instead.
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
- **Reviews:** only one 5-star review is quoted (Anas Melly, Makkah listing, verbatim Arabic with an English
  translation). The Jeddah listing (4.0, 3 ratings) has star-only reviews with no text. Most other 5-star Makkah
  reviews (4.4, 30 ratings) praise a named engineer, and the house rule is no named employees. The aggregate
  rating is deliberately not shown.
- **No projects, client names, years founded or counters** are on the page. None were published.
- **Launch:** remove `<meta name="robots" content="noindex, nofollow">`, add a canonical + `og:url` for the real domain, and
  point `og.jpg` at an absolute URL.

## Files

```
index.html             all markup, Arabic in place, English in data-en attributes
assets/css/style.css   tokens, layout, drawing styles, reduced-motion + print
assets/js/main.js      language toggle, word split, line-drawing engine, veil, services sheet, office status, form
assets/img/            name lockups (dark + light), favicon, app icons, og.jpg
assets/brand/          originals supplied: logo, mark, company-profile cover
```

## Attendance system (`attendance/`)

The company's attendance and HR system lives beside this site:

- Employees: `/attendance/`. Check in and out with a selfie, accepted only inside the office area.
- HR dashboard: `/attendance/admin.html`
- Server: `worker/` (Cloudflare Worker + D1). Tests: `tests/`. Details: [attendance/README.md](attendance/README.md).
