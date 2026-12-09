# Project: Hearable

Live speech transcription relay for people who are hard of hearing. Hosts open a private reading room (`/r/<roomId>`) and share a QR code, room ID, and 4-digit PIN; speakers join from their phone browser (`/sender`) without installing an app.

## Tech Stack

- **Runtime & Server**: Bun (or Node >= 20), built-in `http` + `ws` WebSockets + `qrcode` in CommonJS (`src/server.js`)
- **Frontend**: Static HTML + vanilla JS in `public/`, no frontend framework or JS bundler
- **Styling**: Tailwind CSS v4 CLI (`src/styles.css` -> `public/styles.css`)
- **Type Checking**: TypeScript `checkJs` (`tsc --noEmit` via `tsconfig.json` and `src/types.d.ts`)
- **Local AI**: In-browser Whisper module worker (`public/whisper-worker.js`) importing `@huggingface/transformers@4` from jsDelivr

## Commands

- Dev server (watch + uncached static files, default `http://localhost:8080`, override with `PORT`): `bun run dev`
- Production server (cached static files): `bun run start`
- Rebuild Tailwind CSS: `bun run build:css`
- Type check JS + `.d.ts`: `bun run typecheck`
- Run tests: `bun run test`

## Project Map

- `src/server.js`: HTTP routes (`/`, `/about`, `/new`, `/join`, `/r/:roomId`, `/sender`, `/shared.js`, `/styles.css`, `/whisper-worker.js`, `/whisper-policy.js`) and `/ws` WebSocket relay with room PIN/hostKey auth, lock/end controls, 200-item in-memory history, and 30s heartbeat.
- `src/types.d.ts`: Ambient TypeScript declarations for `window.Hearable` and `@huggingface/transformers@4`.
- `src/styles.css`: Tailwind v4 entrypoint (`@source "../public"`).
- `public/home.html`: Landing page to start a new conversation (`/new`) or join with room + PIN.
- `public/about.html`: Bilingual maker page (`/about`) explaining Martijn Bokma's personal hard-of-hearing motivation, with copy in `public/about.js` and portrait asset registration in `media/media.json`.
- `public/index.html`: Host reading screen with server-injected placeholders (`__ROOM_ID__`, `__HOST_KEY__`, `__PIN__`, `__QR_SVG__`, `__SENDER_URL__`), `A-`/`A+` text sizing, room lock/end controls, and local saved meetings.
- `public/join.html`: Room code + PIN entry page (`/join`) redirecting to `/sender`.
- `public/sender.html`: Mobile speaker page with name/PIN entry, Standard (Web Speech API) or Local AI (Whisper) mode, and Talk/Stop control.
- `public/shared.js`: Shared `window.Hearable` utilities (`initI18n`, `detectLang`, `speechLocaleFor`, `formatSentence`, `createTranscript`, `connectRoom`, `keepScreenAwake`).
- `public/whisper-worker.js`: ES module Web Worker using `public/whisper-policy.js` to select Whisper models. Desktop WebGPU uses turbo or small models; mobile browsers stay on `onnx-community/whisper-tiny` q8 WASM.
- `public/styles.css`: Compiled minified CSS output from `bun run build:css`.
- `public/sw.js`: Service worker for offline shell caching (network-first for `shared.js` and `styles.css`).
- `stt-service/`: Optional zero-storage streaming STT microservice (Python/FastAPI + Silero VAD + faster-whisper), see `stt-service/README.md`.
- `tests/server.test.js`: Integration tests for HTTP routes and WebSocket relay (spawned server on random port).
- `tests/shared.test.js`: Unit tests for `window.Hearable` utilities with mock DOM elements.
- `PRODUCT.md`: Product positioning, user flows, and accessibility principles.

## Context Loading Guide

Load only the docs and files relevant to the current task. Do not read all docs upfront.

| Task type | Load these first |
|---|---|
| Server / WebSocket / routing changes | `src/server.js`, `tests/server.test.js`, `src/types.d.ts` |
| Host reading screen (`/r/:roomId`) | `public/index.html`, `public/shared.js` (transcript + room sections), `src/server.js` (template injection) |
| Sender / speaker page | `public/sender.html`, `public/shared.js` (speech + connectRoom sections), `public/whisper-worker.js` |
| Landing page (`/`) | `public/home.html`, `BRIEF.md`, `DESIGN.md` |
| Maker page (`/about`) | `public/about.html`, `public/about.js`, `media/media.json` |
| Styling / design changes | `src/styles.css`, `DESIGN.md`, relevant HTML file(s), then run `bun run build:css` |
| STT / Whisper / latency work | `SPEC.md` (relevant phase), `RESEARCH-STT.md`, `public/whisper-worker.js`, `public/sender.html`, `stt-service/` |
| i18n / copy changes | `public/shared.js` (I18N section), all HTML files with UI copy |
| New feature / architecture decision | `SPEC.md`, `PRODUCT.md`, then relevant source files |
| Test changes | `tests/server.test.js` or `tests/shared.test.js`, plus the file under test |

Large files: read selectively, do not load end-to-end unless editing them wholesale:
- `public/home.html` (3000+ lines): read the section you are editing
- `public/shared.js` (1600+ lines): grep for the function name first
- `src/styles.css` (1700+ lines): search for the class/token before reading

## Code Conventions

- **Server (`src/server.js`)**: CommonJS (`'use strict'`), `require()`, `const`/`let`, JSDoc `@typedef`/`@type` annotations for `checkJs` compatibility.
- **Shared client (`public/shared.js`)**: ES5-compatible IIFE `(function (global) { 'use strict'; ... })(window)` using `var` and `function` declarations for broad mobile browser support.
- **Worker (`public/whisper-worker.js`)**: ES module (`import ...`).
- **XSS safety**: Always pass untrusted or live speech text through `escapeHtml()` before assigning `innerHTML`, or use `textContent`.
- **Bilingual EN/NL**: Keep all UI copy in `I18N` dictionaries wired through `Hearable.initI18n(...)`, and use `Hearable.speechLocaleFor(lang)` for speech recognition locales.
- **Caching in `src/server.js`**: `NODE_ENV=development` reads files from `public/` on each request; production caches them in `cachedPublic` at startup.

## Boundaries

- Never store audio on the server or add accounts/tracking.
- Never edit `public/styles.css` directly; edit `src/styles.css` or HTML classes and run `bun run build:css`.
- Update `src/types.d.ts` whenever `window.Hearable` methods or signatures change.
- Run `bun run typecheck` before finishing any JavaScript or type-definition change.
- Never commit `.env*`, `node_modules/`, or `.impeccable/`.
- Branch convention: `develop` is the working branch; `main` is for PRs. Feature worktrees live in `../hearable-worktrees/`.
