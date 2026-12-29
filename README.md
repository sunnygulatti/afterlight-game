# AFTERLIGHT — The Last Signal (3D Edition)

A cinematic, real-time **3D** time-manipulation puzzle-platform adventure built with **Babylon.js (WebGL2)**, **TypeScript**, **Vite**, and procedural **Web Audio API**.

At **02:17 AM**, the entire city stops moving. Rain hangs motionless in 3D space. Play as **Vesper**, an articulated 3D signal diver exploring three fully realized 3D environments—**The Quiet District**, **The Flooded Archive**, and **The Last Signal**—to recover nine Signal Fragments and restart the clock.

## Key 3D Features

- **Genuine Babylon.js WebGL2 3D Engine** with third-person perspective orbit camera (spring follow, mouse-drag/pointer-lock look, scroll zoom, raycast collision avoidance).
- **Detailed Modular 3D Architecture**: Multi-storey buildings with cornices and recessed glowing windows, sidewalks, road barriers, streetlamps with physical housings & volumetric light cones, monumental archive columns, server racks, and towering rotating Core Reactor rings.
- **Procedural Metallic-Roughness PBR Material Library** (`PBRMaterialLibrary.ts`): Real Albedo, tangent-space Normal, packed Metallic-Roughness, Ambient Occlusion, and HDR Emissive textures for 12 surface types.
- **Dynamic Planar Reflections** (`MirrorTexture`): Real-time reflections with animated normal distortion across Sector 01's rain-soaked asphalt, Sector 02's flooded archive water plane, and Sector 03's polished reactor deck.
- **Custom GLSL Depth-Aware Ray-Marched Volumetric Fog** (`VolumetricFogPipeline.ts`): World-ray reconstruction from scene depth, 3D drifting fBm noise, height-based falloff, forward Henyey-Greenstein god-ray glow, and scattering from live 3D lights.
- **HDR Emissive Bloom, ACES Tone Mapping & Color Grading**: Floating-point `DefaultRenderingPipeline` with ACES filmic tone mapping, `ColorCurves` grading (navy shadows / teal midtones / amber highlights), FXAA, sharpening, film grain, and vignette.
- **Real 3D World-Space Rain** (`Rain3DSystem.ts`): Hardware thin-instanced 3D raindrop volume + expanding ground puddle ripple rings that freeze mid-air during Chrono Shift.
- **Graphics Quality Tiers** (`High` / `Medium` / `Low`) selectable live inside **Settings**.
- **Synthesized Web Audio** (`AudioManager.ts`): Ambient sector pads, filtered rain bed, Chrono Shift low-pass sweep, and foley SFX.

## Quick Start

```bash
npm install
npm run dev      # Start local dev server
npm run build    # Type-check & build production dist/
npm run preview  # Preview production build locally
```

## Controls
- **Move (3D, camera-relative)**: `W / A / S / D` or Arrow keys
- **Camera Orbit**: Drag Mouse (or double-click for pointer lock) + Scroll Wheel
- **Jump**: `Space`
- **Chrono Shift**: `Shift` / `Q` / `K` (or mobile `TIME` button)
- **Interact**: `E`
- **Pause**: `Esc` / `P`

## Documentation
- [RENDERING_FEATURES.md](./RENDERING_FEATURES.md)
- [GAME_DESIGN_DOCUMENT.md](./GAME_DESIGN_DOCUMENT.md)
- [TECHNICAL_ARCHITECTURE.md](./TECHNICAL_ARCHITECTURE.md)
- [GAMEPLAY_MECHANICS.md](./GAMEPLAY_MECHANICS.md)
- [TESTING_REPORT.md](./TESTING_REPORT.md)
- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)
- [THIRD_PARTY_ASSETS.md](./THIRD_PARTY_ASSETS.md)
- [CHANGELOG.md](./CHANGELOG.md)
