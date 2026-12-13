# Repository Guide

## Navigation

- Domain glossary & UI concepts: `CONTEXT.md`
- UI & styling conventions: `CODING_STANDARDS.md`, `src/index.css`
- Architecture decisions: `docs/adr/README.md` (status index, then the ADR files)
- Song entry data: `public/songs.json`, `public/gestures.json`; per-song files: `public/data/<id>.json`; data completeness audit: `node scripts/audit-songs.mjs`
- Song loading & audio probing: `src/data/load.ts`, `src/data/useAppSongs.ts`
- Setlist filtering, stats & navigation: `src/data/setlist.ts`
- User preferences & My Setlist: `src/data/preferences.ts`
- Dev save API, song editing session & PWA precache injection: `src/data/save.ts`, `vite.config.ts`
- Playback, local audio fallback, wake lock & seek controller: `src/time/playback.ts`, `src/time/useLocalAudioFallback.ts`, `src/time/wakeLock.ts`
- Lyrics alignment, dev workspace & line modal: `src/lyrics/alignment.ts`, `src/lyrics/useDevAlignmentWorkspace.ts`, `src/components/LyricLineModal.tsx`
- Lyrics projection, smooth scroll & rendering: `src/lyrics/projection.ts`, `src/lyrics/smoothScroll.ts`, `src/components/LyricsArea.tsx`
- Ouen editor, practice jump/loop & post-line echo sync: `src/lyrics/ouenEditor.ts`, `src/lyrics/ouenPractice.ts`, `src/components/OuenEditorPanel.tsx`, `src/components/Player.tsx`
- Setlist drawer & usage guide modal: `src/components/SetlistDrawer.tsx`, `src/components/GuideModal.tsx`
- PWA Service Worker & update prompt: `public/sw.js`, `src/components/UpdatePrompt.tsx`
- Audio byte-range Worker: `src/worker.ts`
- CI check & build workflow: `.github/workflows/check.yml`

## Environment & Commands

- Run typecheck, lint, and tests via `.\node_modules\.bin\tsc.cmd -b`, `.\node_modules\.bin\eslint.cmd src --max-warnings=0`, and `.\node_modules\.bin\vitest.cmd run` when `pnpm` hits sandbox `.npmrc` permissions on Windows.
- `pnpm install` points `core.hooksPath` at `.githooks/` via `prepare`.
- Windows PowerShell 5.1 does not support `&&`; run commands separately or guard `;` chains with `if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }` so failed checks stop before running the full test suite.
- Prefer `read_file` and `git grep` (or Node with `'utf8'`) for repo text: Windows PowerShell `Get-Content`/`Select-String` mangle UTF-8 Chinese unless `-Encoding utf8` is passed, and `public/audio/` should never be scanned.
- Production audio is bundled from `public/audio/` and served via `src/worker.ts` (`Range` / `206` requests), with browser local-file import as a fallback; keep `preload`, `pendingSeek`, and `seeking` guards intact when changing `src/time/playback.ts`.
- After changing `src/index.css` or component layout, visually inspect rendered `375px` mobile and `1280px` desktop views in a real browser before finishing (let Vite auto-pick an open port if `5173` is in use).
- The Service Worker (`public/sw.js`) only registers in production builds; verify PWA behavior with `pnpm build` + `pnpm preview`, never `pnpm dev`. It intentionally bypasses audio files and `/api/`, and the build injects the precache list in `vite.config.ts`.
- Deployment is Cloudflare Workers static assets (`wrangler.jsonc`); there is no GitHub Pages workflow, and dev-mode saves only exist on the local Vite server.
