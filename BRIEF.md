# BRIEF.md

## Product
Hearable is a live speech transcription relay for people who are hard of hearing or deaf, acting as the conversation host during 1-on-1 or small-group table conversations. Everyone at the table speaks into their own phone browser (via QR code and 4-digit PIN, no app or account needed) so every sentence appears live on the host's screen with the speaker's name and color.
Tone: calm, direct, practical, inclusive (no hype or fabricated metrics). Bilingual NL/EN.

## Sections (in order)
1. Hero: badge, serif headline, concise explanation, primary CTA (`/new`) + secondary CTA (`/join`), and scroll-expanding Vista with interactive multi-speaker preview (`A-`/`A+`, scenario chips, simulated speaking indicator).
2. How it works (`#hoe-het-werkt`): interactive 3-step tabs (open room, speakers scan & talk with Standard or Local AI, read every turn by speaker) paired with a Vista housing live interactive card previews.
3. Listen in (`#luister-mee`): scripted multi-speaker table conversation replay with play/pause/replay controls, waveform indicator, and room status card.
4. What sets Hearable apart (`#onderscheidend`): 4 capability cards + comparison table against single-phone caption apps.
5. Who & situations (`#situaties`): host vs. speaker roles + 4 real-world situation cards (pub/party, doctor/advisor, work/study meeting, on the go) with contextual visual slots.
6. Open source (`#open-source`): GitHub repository + feedback links, transparency & real-world iteration cards, plus a quiet maker-story teaser linking to `/about`.
7. Final CTA Vista: night-time conversation backdrop with primary/secondary CTAs and trust bullets.
8. Footer: privacy summary, section links, oversized `Hearable` wordmark.

## Interactions
- GSAP ScrollTrigger vista expansion, word-scrub headings, pointer parallax on hero vista, and staggered card reveals (all gated behind `prefers-reduced-motion: no-preference`).
- Interactive hero scenario switcher (table, doctor, meeting, pub), `A-`/`A+` text size preview, 3-step tablist with mini Talk/Stop + Standard/Local AI toggle, and scripted conversation player.
- Hover/focus video playback on situation cards when videos are generated.

## Polish
Quality bar: editorial accessibility studio, with calm typography, crisp contrast, zero visual clutter, and grounded real-world photography instead of generic nature stock photos.

## Details
- Custom 3-bar SVG logo + `Hearable` wordmark
- Fully responsive (`360px` to `1536px`) with accessible mobile drawer (`inert` + focus trap)
- Contextual media slots (`data-media` + `data-prompt`) for every Vista backdrop and situation card
- Bilingual EN/NL (`Hearable.initI18n`) and Light/Dark theme (`Hearable.initTheme`)

## Constraints
- No stock photo URLs (remove all Unsplash URLs). All imagery via `data-media` slots + `media/media.json`.
- Follow `DESIGN.md` tokens and `PRODUCT.md` principles (no fabricated testimonials, metrics, invented personal anecdotes, or server-side audio storage claims).
