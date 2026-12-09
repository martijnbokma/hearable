# Hearable

Live speech transcription relay for people who are hard of hearing or deaf.

Hearable lets a host open a private reading room (`/r/<roomId>`) with a QR code and 4-digit PIN. People at the table scan the code from their phone browser (`/sender` or `/join`) without installing an app or creating an account. Each speaker uses their own device as a microphone, so every turn appears on the host screen with a distinct name and color, even in noisy rooms.

## Features

- **Zero-install browser rooms**: Works in mobile and desktop browsers via QR code, room code, and 4-digit PIN.
- **Per-speaker attribution**: Separate names and colors per participant instead of merging all voices into one stream.
- **Privacy-first**: No server-side audio storage; speakers can choose browser speech recognition or in-browser **Local AI** (Whisper via `@huggingface/transformers`).
- **Accessible reading screen**: High-contrast dark/light themes, user-controlled text size (`A-` / `A+`), room lock/end controls, speak-back from the reading screen, and local transcript saving.
- **Bilingual EN/NL**: UI copy and speech recognition locales switch between English and Dutch.

## Maker Context

Hearable is built by Martijn Bokma, who is hard of hearing himself. The bilingual `/about` page explains how his everyday experience shapes the project and why practical feedback from deaf and hard-of-hearing people matters.

## Quick Start

Requires [Bun](https://bun.sh/) (or Node.js >= 20).

```bash
bun install
bun run dev
```

The server listens on `http://localhost:8080` by default (override with `PORT=<port>`).

## Self-hosting (Docker / Dokploy)

`docker-compose.yml` runs the full stack: the Bun relay plus the optional Python STT service that powers the **Server AI** speaker engine.

```bash
docker compose up -d --build
```

- `relay` serves the app on `HTTP_PORT` (default `8080`) and proxies `/ws-stt` to `stt` over the internal network (`STT_WS_URL=ws://stt:8765`, never public).
- `stt` keeps model downloads (~0.5-2 GB) in the `stt-cache` volume across restarts. Needs ~2 GB RAM for `STT_MODEL=small`; more for `large-v3-turbo`.
- Tunables via environment or `.env`: `STT_MODEL`, `STT_DENOISE` (`1` enables GTCRN for the "Noisy room" toggle), `STT_CORRECT` (`1` enables local LLM post-correction, needs ~4 GB extra RAM).
- **Dokploy:** create a Compose app from this repo, then attach a domain to the `relay` service on port `8080`. Traefik terminates TLS; WebSocket upgrade needs no extra config.

### Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start development server with `--watch` and uncached `public/` files |
| `bun run start` | Start production server (caches `public/` assets in memory at startup) |
| `bun run build:css` | Compile and minify `src/styles.css` into `public/styles.css` |
| `bun run typecheck` | Run TypeScript `checkJs` validation (`tsc --noEmit`) |

## Project Structure

- `src/server.js`: HTTP and `/ws` WebSocket relay server (`PORT` defaults to `8080`).
- `src/styles.css`: Tailwind CSS v4 entrypoint compiled to `public/styles.css`.
- `src/types.d.ts`: Ambient TypeScript declarations for `window.Hearable` and `@huggingface/transformers`.
- `public/home.html`: Landing page (`/`).
- `public/about.html`: Bilingual maker page (`/about`).
- `public/index.html`: Host reading screen (`/r/:roomId`).
- `public/join.html`: Room + PIN entry page (`/join`).
- `public/sender.html`: Mobile speaker page (`/sender`).
- `public/shared.js`: Shared client utilities (`initI18n`, `initTheme`, `connectRoom`, etc.).
- `public/whisper-worker.js`: In-browser Whisper Web Worker for Local AI transcription.

## Contributing

Contributions, real-world testing feedback, and accessibility improvements are welcome! Feel free to open an issue or submit a pull request on [GitHub](https://github.com/martijnbokma/hearable).

Before submitting changes:
1. Run `bun run build:css` if you edited `src/styles.css` or HTML classes.
2. Run `bun run typecheck` to verify JavaScript and type definitions.
