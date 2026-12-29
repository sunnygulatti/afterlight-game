# Technical Architecture

## Stack
- **Language**: TypeScript 5.7 (strict mode enabled)
- **Game Engine**: Phaser 3.88 (WebGL with automatic Canvas fallback, Arcade Physics)
- **Bundler**: Vite 6 (`base: './'` for static hosting / GitHub Pages compatibility)
- **Audio**: Web Audio API procedural synthesis (`AudioManager.ts`)
- **UI**: Layered semantic HTML5/CSS3 overlay (`UIManager.ts`, `main.css`)
- **Persistence**: LocalStorage (`SaveManager.ts`) with schema validation and safe fallback

## Directory Structure
```text
src/
  main.ts                        # App bootstrap (UIManager + GameController)
  game/
    GameController.ts            # Phaser.Game lifecycle & bridge action wiring
    constants.ts                 # Physics, Chrono Shift, palette, and storage keys
    types.ts                     # Shared TypeScript definitions
    data/
      sectors.ts                 # Handcrafted Sector 01, 02, and 03 level data
    scenes/
      BootScene.ts               # Generates procedural textures & animations
      MenuScene.ts               # Live animated 02:17 AM skyline backdrop
      GameplayScene.ts           # Core loop, physics, Chrono Shift, hazards, cinematic
    systems/
      AudioManager.ts            # Procedural ambient music, rain bed, foley SFX
      GameBridge.ts              # Decoupled event bridge between Phaser and UI
      SaveManager.ts             # Safe versioned LocalStorage persistence
      TextureFactory.ts          # Offscreen canvas generator for all sprites/glows
      TimeShiftSystem.ts         # Chrono energy drain, regen, cooldown, DOM tint sync
  ui/
    UIManager.ts                 # Screens, HUD updates, modals, mobile touch controls
    styles/
      main.css                   # Cinematic glassmorphism, film grain, responsive CSS
```

## Key Engineering Decisions
1. **Zero External Runtime Asset Failures**: All sprites, animation frames, particle glows, volumetric cones, and audio effects are procedurally generated at runtime, eliminating missing asset errors and CORS issues.
2. **Decoupled UI Layer**: Phaser handles real-time world rendering and Arcade Physics, while a lightweight DOM overlay handles crisp typography, accessible buttons, sliders, and mobile touch controls via `GameBridge`.
3. **Relative Base Path (`base: './'`)**: Ensures the built `dist/` folder works on root domains, GitHub Pages subpaths (`/afterlight-game/`), and local previews without path rewriting.
