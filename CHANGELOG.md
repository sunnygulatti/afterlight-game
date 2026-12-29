# Changelog

All notable changes to **AFTERLIGHT: The Last Signal** are documented here.

## [1.0.0] — Initial Competition-Ready Release

### Added
- Complete Vite + TypeScript + Phaser 3 static web architecture (`base: './'` for GitHub Pages).
- Procedural high-resolution `TextureFactory` generating Vesper protagonist animations (`idle`, `run`, `jump`, `fall`, `land`, `shift`), Signal Fragments, Arc Drones, Exit Beacons, Lore Terminals, Checkpoints, volumetric light cones, rain droplets, and glow particles.
- Procedural Web Audio `AudioManager` synthesizing ambient sector pads, filtered rain bed, acoustic Chrono Shift time-dilation, and full gameplay foley SFX.
- Signature **Chrono Shift** system (`TimeShiftSystem.ts`) with energy drain, regeneration, exhaustion cooldown, shockwave pulse, phase bridge materialization, drone/laser/shock/barrier stasis, and world rain freeze.
- Three complete, jump-math-verified sectors (**The Quiet District**, **The Flooded Archive**, **The Last Signal**) with 9 Signal Fragments, 6 Checkpoints, 6 Lore Terminals, and a final signal restoration cinematic sequence (`02:17 AM → 02:18 AM`).
- Cinematic glassmorphic UI (`UIManager.ts`, `main.css`): animated Main Menu, Gameplay HUD, Pause Menu, Settings (persisted), How to Play, Credits, Results screen, Sector Arrival cards, film grain, vignette, Chrono tint, and responsive mobile touch controls.
- Safe, versioned LocalStorage persistence (`SaveManager.ts`).
- Full project documentation (`README.md`, `GAME_DESIGN_DOCUMENT.md`, `TECHNICAL_ARCHITECTURE.md`, `GAMEPLAY_MECHANICS.md`, `TESTING_REPORT.md`, `DEPLOYMENT_GUIDE.md`, `THIRD_PARTY_ASSETS.md`).
