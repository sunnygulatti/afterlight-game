# Testing Report — AFTERLIGHT: The Last Signal

## Build & Type-Check Verification
- **Command**: `npm run build` (`tsc --noEmit && vite build`)
- **Result**: **PASS** (exit code 0, zero TypeScript strict errors, zero build errors)
- **Production Output**:
  - `dist/index.html` — 1.48 kB (gzip: 0.77 kB)
  - `dist/assets/index-*.css` — 13.05 kB (gzip: 3.56 kB)
  - `dist/assets/index-*.js` — 88.93 kB (gzip: 25.28 kB)
  - `dist/assets/phaser-*.js` — 1,481.77 kB (gzip: 339.84 kB)

## Live Browser QA Verification
Tested against the production build served via `npx vite preview --port 4173 --host 127.0.0.1` in a headless Chromium browser viewport (`1280×712`):

| # | Check | Status | Details |
| --- | --- | --- | --- |
| 1 | Initial load & live animated Menu scene | **PASS** | HTTP 200; animated night skyline, suspended rain, streetlight cone, protagonist sprite, and floating fragment rendered cleanly. |
| 2 | Browser console errors | **PASS** | Zero console errors across all tested steps. |
| 3 | Settings modal | **PASS** | Opened cleanly with 4 sliders (Master, Music, SFX, Sensitivity) and 2 toggles (Screen Shake, Reduced Motion); closed via **Done**. |
| 4 | How to Play modal | **PASS** | Opened cleanly with full keyboard control reference and Chrono Shift description; closed via **Understood**. |
| 5 | New Game & Sector Arrival card | **PASS** | Entered Sector 01 with `SECTOR 01 — THE QUIET DISTRICT / 02:17 AM — Surface Perimeter` transition card. |
| 6 | Gameplay HUD | **PASS** | Displayed Sector 01 title, `0/9` fragments, `02:17 AM` clock, live timer, `II PAUSE`, and Chrono Shift meter. |
| 7 | Movement, Jump & Chrono Shift | **PASS** | `ArrowRight` moved protagonist, `Space` jumped, `Shift` toggled Chrono Shift to `ACTIVE`, drained energy bar (`76%`), activated cyan vignette and player ring, and solidified phase bridges. |
| 8 | Pause & Resume | **PASS** | `Escape` paused timer and opened Pause modal; **Resume** dismissed modal and resumed timer. |

## Post-QA Polish Applied
- Increased `.chrono-widget` `min-width` to `248px` and added `gap: 14px` to `.chrono-label-row` to prevent `[SHIFT]` and `READY`/`ACTIVE` from sitting tightly together.

## Unverified / Manual Checks Recommended
- Full end-to-end manual playthrough of all 9 Signal Fragments across Sectors 02 and 03 including the Final Relay cinematic sequence.
- Real physical mobile device touch testing (touch buttons are implemented and responsive CSS media queries are active).
- Public GitHub Pages deployment (not yet pushed/deployed per workspace rule requiring explicit authorization before committing/pushing to Git).
- Network request capture API was unavailable on the headless browser QA surface, though zero asset errors appeared in the console or rendered scene.
