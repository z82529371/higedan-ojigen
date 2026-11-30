# Repository Guide

## Navigation

- Domain glossary & UI concepts: `CONTEXT.md`
- Architecture decisions: `docs/adr/`
- Playback & seek controller: `src/time/playback.ts`
- Lyrics alignment & line modal: `src/lyrics/alignment.ts`, `src/components/LyricLineModal.tsx`
- Lyrics projection & rendering: `src/lyrics/projection.ts`, `src/components/LyricsArea.tsx`
- PWA Service Worker: `public/sw.js`

## Environment & Commands

- Run tests and typecheck via `.\node_modules\.bin\vitest.cmd run` and `.\node_modules\.bin\tsc.cmd -b` when `pnpm` hits sandbox `.npmrc` permissions on Windows.
- `pnpm check` runs both typecheck and tests; `.githooks/pre-commit` runs the same pair, and `pnpm install` points `core.hooksPath` at `.githooks/` via the `prepare` script.
- Windows PowerShell 5.1 does not support `&&`; run commands separately or with `;`.
- `rg` may be unavailable on Windows; use `git ls-files src` (or `"*.json"`) with `Select-String` to avoid scanning `public/audio/`.
- Production audio is served remotely (`Range` / `206` requests); keep `preload`, `pendingSeek`, and `seeking` guards intact when changing `src/time/playback.ts`.
- The Service Worker (`public/sw.js`) only registers in production builds; verify PWA behavior with `pnpm build` + `pnpm preview`, never `pnpm dev`. It intentionally bypasses audio files and `/api/`, and the build injects the precache list in `vite.config.ts`.
- Deployment is Cloudflare Workers static assets (`wrangler.jsonc`); there is no GitHub Pages workflow, and dev-mode saves only exist on the local Vite server.
