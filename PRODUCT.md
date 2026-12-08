# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary user: a person who is hard of hearing, acting as the conversation host reading live captions on their screen during 1-on-1 or small-group table conversations.

Secondary user: speakers sitting with the host who join from their own phones to talk into the shared transcript.

## Product Purpose

Hearable relays live spoken words from one or more speakers onto a shared, readable transcript screen so a hard-of-hearing person can follow in-person conversations without strain. Success means anyone at the table can start or join a private room in seconds and read every turn clearly with speaker attribution.

## Positioning

- Zero-install mobile web rooms: hosts create a room and share a QR code, room code, and 4-digit PIN; speakers join in any phone browser without downloading an app or creating an account.
- Multi-speaker attribution by name: each speaker enters a name, so the reading screen separates and labels turns rather than merging everyone into one stream.
- Privacy-first relay: no server-side audio storage, with a per-speaker choice between Standard (browser speech recognition) and Local AI (in-browser Whisper worker).
- Bilingual EN/NL out of the box: interface copy and speech recognition language switch between English and Dutch.

## Maker Context

Hearable is built by Martijn Bokma, who is hard of hearing himself. His daily experience with noisy rooms, fast turn-taking, and listening fatigue informs the product requirements. The bilingual `/about` page explains that personal motivation and invites practical feedback without inventing testimonials or usage metrics.

## Operating Context

- Used face-to-face at a table or in small-group conversations on phones, tablets, or laptops.
- Host opens the reading screen (`/r/<roomId>`), adjusts text size (`A-` / `A+`), optionally locks or ends the room, and can also speak from the reading screen.
- Speakers open the invite link or scan the QR code (`/sender`, or enter room + PIN via `/join`), enter their name (and PIN if prompted), choose Standard or Local AI, and tap a single Talk/Stop button.
- Transcripts can be saved locally as meetings and revisited from the reading screen.

## Capabilities and Constraints

- Lightweight stack: Bun/Node HTTP and WebSocket server (`src/server.js`) serving static HTML/JS pages (`public/home.html`, `public/about.html`, `public/index.html`, `public/join.html`, `public/sender.html`, `public/shared.js`, `public/whisper-worker.js`) with compiled Tailwind CSS v4 (`src/styles.css` -> `public/styles.css`).
- Room security: unguessable room ID, host key, 4-digit PIN gate, and room lock/end controls.
- Keep it lightweight with no app install, working reliably on mobile browsers.
- Preserve EN/NL bilingualism and local saved meetings.

## Brand Commitments

- Name: Hearable.
- Tone: calm, direct, and practical for real-time accessibility.

## Evidence on Hand

- Working implementation in `src/server.js` and `public/` (`home.html`, `about.html`, `index.html`, `join.html`, `sender.html`, `shared.js`, `whisper-worker.js`).
- No external testimonials, analytics, or production metrics exist in the repository; do not fabricate claims.

## Product Principles

- Readability first: captions must stay legible at a glance from across a table.
- One-tap participation: speakers should go from invite link to talking with minimal friction.
- Privacy by default: rooms are private via code and PIN, and audio stays on-device when using Local AI.
- Universal browser access: avoid heavy dependencies or native-only APIs that block phone browsers.

## Accessibility & Inclusion

- High-contrast, large-type readability and WCAG accessibility for hard-of-hearing users are core requirements, including user-controlled font sizing (`A-` / `A+`) and clear visual state indicators for connection and live listening.
