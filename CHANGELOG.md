# Changelog

All notable changes to **AFTERLIGHT: The Last Signal** are documented here.

## [2.0.0] — Full Real-Time 3D Overhaul (Babylon.js WebGL2)

### Changed
- Replaced the legacy Phaser 3 2D renderer with **Babylon.js WebGL2 (`@babylonjs/core`)** real-time 3D rendering.
- Rebuilt the protagonist **Vesper** as a fully articulated 3D character mesh (`VesperCharacter3D.ts`) with procedural animations (`idle`, `walk`, `run`, `jump`, `fall`, `land`, `shift`, `interact`, `hurt`), HDR glowing visor, Chrono capacitor backpack, and flowing ribbon scarf.
- Added spring-follow **ThirdPersonCamera** with mouse-drag / pointer-lock orbit, scroll zoom, pitch clamping, Chrono Shift FOV punch, and scene raycast collision pull-in.
- Replaced flat 2D levels with three full 3D worlds (`SectorBuilder3D.ts`): **The Quiet District**, **The Flooded Archive**, and **The Last Signal**, each containing 3 Signal Fragments (9 total), checkpoints, lore terminals, hazards, and exit relay beacons.

### Added
- **Procedural PBR Material Library** (`PBRMaterialLibrary.ts`) generating Albedo, Normal, packed Metallic-Roughness, AO, and HDR Emissive maps for 12 material families.
- **Dynamic Planar Reflections** (`MirrorTexture`) on wet asphalt (Sector 01), flooded water (Sector 02), and polished reactor flooring (Sector 03) with animated normal distortion.
- **Custom GLSL Depth-Aware Ray-Marched Volumetric Fog** (`VolumetricFogPipeline.ts`) with 3D drifting fBm noise, height density, Henyey-Greenstein forward scattering, and live multi-light scattering.
- **HDR Emissive Bloom, ACES Filmic Tone Mapping & `ColorCurves` Color Grading** via `DefaultRenderingPipeline` with subtle film grain and vignette.
- **Real 3D World-Space Rain & Puddle Ripples** (`Rain3DSystem.ts`) using hardware thin-instanced geometry that suspends mid-air during Chrono Shift.
- **Graphics Quality Tiers** (`High`, `Medium`, `Low`) persisted in LocalStorage and selectable live inside **Settings**.
- Added [RENDERING_FEATURES.md](./RENDERING_FEATURES.md).

## [1.0.0] — Initial 2D Release (Phaser 3)
- Initial 2D prototype with three sectors, Chrono Shift system, Web Audio synthesis, UI overlay, and LocalStorage persistence.
