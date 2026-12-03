# Project: Hearable

Live speech transcription relay for people who are hard of hearing. Hosts open a private reading room (`/r/<roomId>`) and share a QR code, room ID, and 4-digit PIN; speakers join from their phone browser (`/sender`) without installing an app.

## Tech Stack

- **Runtime & Server**: Bun (or Node >= 20), built-in `http` + `ws` WebSockets + `qrcode` in CommonJS (`src/server.js`)
- **Frontend**: Static HTML + vanilla JS in `public/`, no frontend framework or JS bundler
- **Styling**: Tailwind CSS v4 CLI (`src/styles.css` -> `public/styles.css`)
- **Type Checking**: TypeScript `checkJs` (`tsc --noEmit` via `tsconfig.json` and `src/types.d.ts`)
- **Local AI**: In-browser Whisper module worker (`public/whisper-worker.js`) importing `@huggingface/transformers@3` from jsDelivr

## Commands

- Dev server (watch + uncached static files, default `http://localhost:8080`, override with `PORT`): `bun run dev`
- Production server (cached static files): `bun run start`
- Rebuild Tailwind CSS: `bun run build:css`
- Type check JS + `.d.ts`: `bun run typecheck`

## Project Map

- `src/server.js`: HTTP routes (`/`, `/new`, `/join`, `/r/:roomId`, `/sender`, `/shared.js`, `/styles.css`, `/whisper-worker.js`) and `/ws` WebSocket relay with room PIN/hostKey auth, lock/end controls, 200-item in-memory history, and 30s heartbeat.
- `src/types.d.ts`: Ambient TypeScript declarations for `window.Hearable` and `@huggingface/transformers@3`.
- `src/styles.css`: Tailwind v4 entrypoint (`@source "../public"`).
- `public/home.html`: Landing page to start a new conversation (`/new`) or join with room + PIN.
- `public/index.html`: Host reading screen with server-injected placeholders (`__ROOM_ID__`, `__HOST_KEY__`, `__PIN__`, `__QR_SVG__`, `__SENDER_URL__`), `A-`/`A+` text sizing, room lock/end controls, and local saved meetings.
- `public/join.html`: Room code + PIN entry page (`/join`) redirecting to `/sender`.
- `public/sender.html`: Mobile speaker page with name/PIN entry, Standard (Web Speech API) or Local AI (Whisper) mode, and Talk/Stop control.
- `public/shared.js`: Shared `window.Hearable` utilities (`initI18n`, `detectLang`, `speechLocaleFor`, `formatSentence`, `createTranscript`, `connectRoom`, `keepScreenAwake`).
- `public/whisper-worker.js`: ES module Web Worker loading `onnx-community/whisper-base` (WebGPU with WASM fallback).
- `public/styles.css`: Compiled minified CSS output from `bun run build:css`.
- `PRODUCT.md`: Product positioning, user flows, and accessibility principles.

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
