# Coding Standards

Judgement-call conventions for `higedan-ojigen` (checked during review). Domain rules live in [`CONTEXT.md`](./CONTEXT.md).

## UI & Styling

- **Custom modals only**: Use `.ouen-editor-panel.ouen-modal` as the modal shell instead of browser-native `window.alert`, `window.confirm`, or `window.prompt`. For fan-facing modals and drawers, follow the ticket-stub header and clean hierarchy in `src/components/SetlistDrawer.tsx` and `src/components/GuideModal.tsx`; reserve `src/components/LyricLineModal.tsx` / `src/components/OuenEditorPanel.tsx` form styles for dev-mode tools.
- **Co-locate CSS `@media` overrides**: Place every `@media` rule immediately after the base selector it overrides in `src/index.css` (missing static `className` definitions are checked automatically by `src/data/cssClasses.test.ts`).
- **Reuse ticket design tokens**: Use CSS classes and variables (`--bg`, `--surface`, `--brand`, `--brand-ink`, `--border-strong`, `--radius`, `--shadow-slip`, `--shadow-btn`) in `src/index.css` across all UI components (production banners, drawers, and dev modals) instead of hardcoding new hex palettes, blur shadows, or rounded pill styles.
- **Respect fixed-layer `z-index` hierarchy**: Floating/fixed UI (toasts, update prompts, drawers) must check `src/index.css` `z-index` layers so they are not covered by `.song-bottom-bar` (`90`) or overlap modals (`100`/`120`).
- **Input sizing inside flex-column modals**: `.ouen-text-input` sets `flex: 1 1 180px` for horizontal toolbars; any vertical modal container must override `flex: none; width: 100%;` so single-line `<input>` elements keep normal height.
- **Clean user-facing copy**: Keep dev-mode labels and checkboxes in plain Traditional Chinese without raw markdown backticks or internal field names.

## Timeline & Data Invariants

- **Never produce invalid song data**: Every mutation in `src/lyrics/alignment.ts` must keep non-`overlap` lines strictly non-overlapping and non-negative so the output passes `parseSong` in `src/data/validate.ts`.
- **Overlap (`overlap: true`) ouen isolation**: In `src/lyrics/projection.ts`, an `ouenPoint` whose range matches an `overlap: true` line attaches only to that line without leaking to surrounding main lines; main-line `ouenPoints` skip `overlap: true` lines.
- **Conflict-safe persistence**: Dev-mode saves (`src/data/save.ts` → `vite.config.ts`) send `expectedHash` so external edits to `public/data/*.json` trigger `409 Conflict` instead of silent overwrite.
- **Full-width space for Japanese phrase merges**: When joining lyric lines (e.g. `mergeLyricLines` and `LyricLineModal`), default to full-width space (`\u3000`) rather than half-width `" "` to match `public/data/*.json`.

## Testing

- **Cover new UI interactions**: When adding interactive UI controls, filters, or mode branches, add at least one interaction or state-transition test in the corresponding `*.test.tsx` file alongside any pure-logic unit tests.
- **Visual viewport check for layout/CSS changes**: After changing layout or `src/index.css`, inspect rendered screenshots at both desktop (`1280px`) and mobile (`375px`) widths in a real browser—checking long song titles (e.g., `犬かキャットかで死ぬまで喧嘩しよう！`) and active romaji wrapping—before finishing.
