# Technical Architecture — 3D Edition

## Stack
- **3D Engine**: Babylon.js Core (`@babylonjs/core`) on WebGL2
- **Language**: TypeScript 5.7 (strict mode)
- **Bundler**: Vite 6 (`base: './'` for static hosting / GitHub Pages compatibility)
- **Audio**: Procedural Web Audio API (`AudioManager.ts`)
- **UI**: Layered semantic HTML5/CSS3 overlay (`UIManager.ts`, `main.css`)
- **Persistence**: LocalStorage (`SaveManager.ts`) with validated schema & quality tier persistence

## Directory Structure
```text
src/
  main.ts                          # Bootstraps UIManager + Game3DController
  game3d/
    Game3DController.ts            # WebGL2 engine, HDR pipeline, 3D loop, physics, Chrono Shift
    QualityConfig.ts               # High / Medium / Low rendering tier presets
    PBRMaterialLibrary.ts          # Procedural PBR maps (Albedo, Normal, Metallic/Roughness, AO, Emissive)
    VolumetricFogPipeline.ts       # Custom GLSL depth-aware ray-marched volumetric fog shader
    Rain3DSystem.ts                # Thin-instanced 3D rain streaks & puddle impact ripples
    VesperCharacter3D.ts           # Articulated 3D protagonist rig & procedural animations
    ThirdPersonCamera.ts           # Spring-follow orbit camera with collision pull-in
    SectorBuilder3D.ts             # Detailed 3D architecture, MirrorTexture reflectors, hazards, 9 fragments
  game/
    constants.ts                   # Shared constants & storage keys
    types.ts                       # Shared TypeScript interfaces incl. GraphicsQuality
    systems/
      AudioManager.ts              # Synthesized ambient music, rain bed, foley SFX
      GameBridge.ts                # Decoupled event bridge between 3D engine & DOM UI
      SaveManager.ts               # Safe versioned LocalStorage persistence
      TimeShiftSystem.ts           # Chrono Shift energy drain, regen, cooldown
  ui/
    UIManager.ts                   # Menus, HUD, Graphics Quality selector, Pause, Results, Touch UI
    styles/
      main.css                     # Cinematic glassmorphism & responsive layout
```
