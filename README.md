# AFTERLIGHT — The Last Signal

A cinematic, atmospheric, time-manipulation puzzle-platform adventure built with **TypeScript**, **Phaser 3**, **Vite**, and procedural **Web Audio API**.

At **02:17 AM**, the entire city stops moving. Rain hangs motionless in the air. The protagonist wakes beneath a flickering streetlamp and traces a fragmented signal beneath the city across three handcrafted sectors—**The Quiet District**, **The Flooded Archive**, and **The Last Signal**—to recover nine Signal Fragments and restart the clock.

## Features

- **Atmospheric Sci-Fi World**: Deep navy & slate palette, volumetric lighting cones, drifting dust motes, animated rain that freezes mid-air during Chrono Shift, multi-layer parallax backgrounds, film grain, and vignette overlays.
- **Chrono Shift Signature Mechanic**: Toggle time suspension (`Shift` / `Q` / `K` / Touch `TIME`) to solidify ghostly cyan phase bridges, freeze patrolling drones, halt laser & shock gates, de-phase amber barriers, and stabilize moving platforms.
- **Three Handcrafted Sectors & Nine Fragments**:
  - **Sector 01 — The Quiet District**: Abandoned rainy skyline, overpass balconies, phase bridge intro, patrol drone plaza, and transit laser gate.
  - **Sector 02 — The Flooded Archive**: Subterranean flooded stacks, animated reflective water plane, electrical shock pylons, phase barriers, and vertical piston lifts.
  - **Sector 03 — The Last Signal**: Geothermal core facility combining every mechanic into a dramatic summit ascent and cinematic signal restoration sequence (`02:17 AM → 02:18 AM`).
- **Original Procedural Art & Audio**: High-resolution offscreen-canvas protagonist sprite animations (`idle`, `run`, `jump`, `fall`, `land`, `shift`), glowing fragments, beacons, drones, and synthesized Web Audio ambient pads, filtered rain bed, and foley SFX. Zero broken external assets.
- **Full Persistence & Accessibility**: LocalStorage saves for unlocked sectors, collected fragments, checkpoints, best times, and settings (Master/Music/SFX volume, Control Sensitivity, Screen Shake, Reduced Motion).
- **Desktop & Mobile Ready**: Full keyboard controls (`WASD`/Arrows, `Space`, `Shift`/`Q`/`K`, `E`, `Esc`/`P`) plus responsive touch controls on mobile viewports.

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Locally (Development)
```bash
npm run dev
```

### 3. Build for Production
```bash
npm run build
```

### 4. Preview Production Build
```bash
npm run preview
```

## Deploy to GitHub Pages

1. Push this repository to a public GitHub repository (e.g., `afterlight-game`).
2. Vite is already configured with `base: './'` in `vite.config.ts`, so static assets resolve properly under GitHub Pages subpaths.
3. Run `npm run build` to produce `dist/`, or add the GitHub Actions workflow described in [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md).
4. In GitHub **Settings → Pages**, select **GitHub Actions** (or serve from the `gh-pages` branch).
5. Open your public GitHub Pages URL and test New Game, audio unlock, Chrono Shift, and LocalStorage persistence.

## Documentation

- [GAME_DESIGN_DOCUMENT.md](./GAME_DESIGN_DOCUMENT.md)
- [TECHNICAL_ARCHITECTURE.md](./TECHNICAL_ARCHITECTURE.md)
- [GAMEPLAY_MECHANICS.md](./GAMEPLAY_MECHANICS.md)
- [TESTING_REPORT.md](./TESTING_REPORT.md)
- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)
- [THIRD_PARTY_ASSETS.md](./THIRD_PARTY_ASSETS.md)
- [CHANGELOG.md](./CHANGELOG.md)
