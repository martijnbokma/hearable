# DESIGN.md — Hearable

## Mood
Warm, calm, high-contrast, editorial — built for effortless real-time reading at a table.

## Colour
| Token | Dark Value | Light Value | Use |
|---|---|---|---|
| bg (`--cnl-bg`) | `#100d0b` | `#f8f5f0` | page background |
| surface (`--cnl-card`) | `#181412` | `#ffffff` | cards, transcript surfaces |
| surface-elev (`--cnl-card-elev`) | `#241e1a` | `#f1ece4` | elevated cards, active step tabs |
| soft (`--cnl-soft`) | `#221c18` | `#eee8df` | secondary pills, icon buttons |
| ink (`--cnl-ink`) | `#f3eee8` | `#141210` | primary text |
| ink-muted (`--cnl-mute`) | `#a89f96` | `#5c5751` | secondary text |
| ink-faint (`--cnl-faint`) | `#7c746c` | `#78726a` | timestamps, subtle labels |
| accent (`--cnl-accent`) | `#d9480f` | `#d9480f` | ember dot, active indicator, speaking state |
| agent (`--cnl-agent`) | `#2dd4bf` | `#0f7c6e` | live connection, comparison highlights, focus ring |
| line (`--cnl-line`) | `rgba(255, 255, 255, 0.11)` | `rgba(20, 18, 16, 0.11)` | borders, section dividers |

Image grading: warm tungsten and natural evening light, rich espresso shadows (`#100d0b`), subtle amber/ember highlights (`#d9480f`), natural skin tones, soft depth of field without cold blue casts.

## Typography
- Display: `Space Grotesk`, 500, tracking `-0.018em`, `text-wrap: balance`
- Body: `Atkinson Hyperlegible Next`, 400–700, scale: `12 / 13.5 / 14 / 15.5 / 16 / 18 / 20 / 24 / 30 / 36 / 48–78 px` (`12` is the floor; `13.5` = `text-caption`, `15.5` = `text-detail`, other steps map to Tailwind `xs/sm/base/lg/xl/2xl/3xl/4xl/5xl`)
- Eyebrows (`.cnl-kicker`/`.hr-kicker`): `Space Grotesk`, 500, uppercase, tracking `0.09em`
- Mono: `Atkinson Hyperlegible Mono`, 400–700 (numbered step labels, PINs, timestamps, toggles)
- Line-height: body `1.5–1.75`, display `leading-display` (`1.05`; hero may tighten to `0.95`)

## Spacing & layout
- Base unit `4px`; section padding `80–128px` (`py-20`/`py-24` mobile, `sm:py-28`/`sm:py-32` desktop); the hero `#top` is a vista with its own rhythm (`pt-6 pb-6`)
- Touch targets aim for ~40px on mobile (nav pills `h-10`, tabs `py-2.5`, footer links `py-1.5`, primary CTAs 46px)
- Container max-width `1152px` (`max-w-6xl`) for content, `1280px` (`max-w-7xl`) for navbar and vistas, `896px` (`max-w-4xl`) for prose sections (FAQ accordion); 12-column grid with `16–40px` gaps
- Horizontal gutter `20px` mobile (`px-5`), `28px` at ≥640px (`sm:px-7`), identical across all width tiers so section edges align on mobile

## Shape
- Radius: card `14–16px`, vista `16px` (scroll-expanding hero `clip-path` `14px` to `0px`), pill `999px`
- Shadows: `1px` borders (`--cnl-line`) on flat cards; deep soft shadows (`shadow-2xl`) on floating transcript cards inside vistas

## Motion
- Easing: `cubic-bezier(0.22, 1, 0.36, 1)`; durations `200ms` (hover), `480ms` (rolling pill text), `900–1400ms` (GSAP intro/reveal)
- Scroll: GSAP ScrollTrigger scrub for vista expansion, word-by-word heading opacity, and parallax depth; `prefers-reduced-motion: reduce` disables all scrub, intro, and drift animations
- Hover: rolling-text pill CTA, sliding nav pill indicator, subtle card border highlight

## Components & patterns
- Sticky glass navbar (`68px`) with sliding pill hover indicator, theme toggle, NL/EN toggle, and primary CTA
- Scroll-expanding Ember Vista containers framing live interactive product previews (hero conversation switcher, 3-step interactive dock, scripted call replay, final CTA)
- Custom 3-bar stacked SVG wordmark (`Hearable`)
- Bilingual EN/NL `I18N` dictionary via `Hearable.initI18n`
