# Rendering Features — AFTERLIGHT: The Last Signal (3D)

This document details the real-time 3D rendering pipeline powered by **Babylon.js WebGL2**.

## 1. Real 3D Engine & Perspective Camera
- **Engine**: `@babylonjs/core` WebGL2 (`Engine`, `Scene`, `FreeCamera`).
- **Camera**: `ThirdPersonCamera.ts` — spring-follow perspective orbit camera with mouse-drag look, optional pointer-lock, scroll zoom, pitch clamp, Chrono Shift FOV punch, and scene raycast collision avoidance.
- **No 2D Gameplay Plane**: Vesper moves across true 3D X/Y/Z world space with multi-storey buildings, balconies, overhead trusses, moving lifts, and elevated fragment spurs.

## 2. Procedural Metallic-Roughness PBR Material Library
Implemented in `src/game3d/PBRMaterialLibrary.ts`. Generates real Albedo, tangent-space Normal (Sobel-derived from heightmaps), GLTF-packed Metallic-Roughness (`G = roughness`, `B = metallic`), Ambient Occlusion, and HDR Emissive textures for 12 material families:
1. Wet Asphalt (clearcoat + puddle smoothness variation)
2. Cracked Concrete
3. Painted Industrial Metal
4. Brushed Steel
5. Oxidized / Weathered Metal
6. Architectural Glass
7. Animated Water Normal Map (`waterNormalTex` scrolled dynamically)
8. Industrial Grated Flooring
9. Ceramic Archive Tiles
10. Character Technical Clothing (`characterCloak`, `characterArmor`)
11. Electronic Equipment Panels
12. HDR Emissive Energy Surfaces (`emissiveCyan`, `emissiveAmber`, `emissiveCoral`, warm/cool windows, phase bridge states)

## 3. Genuine Dynamic Planar Reflections
Implemented in `src/game3d/SectorBuilder3D.ts` via Babylon.js `MirrorTexture`:
- **Sector 01**: Rain-soaked asphalt avenue reflector (`s1_road_mirror`) reflecting real buildings, glowing windows, streetlamps, barriers, and Vesper.
- **Sector 02**: Subterranean flooded archive water plane (`s2_water_mirror`) with animated normal distortion reflecting monumental columns, glowing server strips, and hazards.
- **Sector 03**: Polished industrial reactor deck (`s3_core_mirror`) reflecting the rotating Core Reactor rings, conduits, and summit relay.
- Clipping plane: `new Plane(0, -1, 0, y)` with `renderList` populated by live 3D meshes and Vesper.

## 4. Custom GLSL Depth-Aware Ray-Marched Volumetric Fog
Implemented in `src/game3d/VolumetricFogPipeline.ts`:
- Uses Babylon's `DepthRenderer` (`depthSampler`) to reconstruct per-pixel world-space rays via `uInvViewProj` and `uCameraPos`.
- Marches **10 / 16 / 24 samples** (`Low` / `Medium` / `High`) with interleaved gradient noise jitter to eliminate banding.
- Evaluates height-based atmospheric stratification, drifting 3D fBm noise, Henyey-Greenstein forward scattering god-ray glow, and real-time scattering from up to 6 live 3D point/reactor lights.
- Smoothly shifts toward suspended cyan scattering during Chrono Shift.

## 5. HDR Emissive Bloom, Tone Mapping & Color Grading
Implemented in `src/game3d/Game3DController.ts` via `DefaultRenderingPipeline` (floating-point HDR render target):
- **Bloom**: `bloomEnabled = true`, threshold `0.72`, quality-scaled weight/kernel (`0.30–0.48`, `32–64`).
- **Tone Mapping**: ACES Filmic (`TONEMAPPING_ACES`, exposure `1.18`, contrast `1.14`).
- **Color Grading**: Custom `ColorCurves` (deep navy shadows hue `215`, cool teal midtones hue `198`, warm amber highlights hue `38`).
- **Post FX**: FXAA, edge sharpening (`Medium`/`High`), subtle animated film grain, and cinematic vignette.

## 6. Real 3D World-Space Rain & Puddle Ripples
Implemented in `src/game3d/Rain3DSystem.ts`:
- Hardware thin-instanced 3D raindrop streaks inside a camera-relative volume (`240 / 520 / 950` drops per quality tier) with directional wind slant and depth response.
- Ground impact puddle ripple torus rings (`40 / 90 / 160` rings) expanding across wet surfaces.
- **Chrono Shift Integration**: Suspends rain velocity to `3%` and shifts streaks/ripples to glistening cyan mid-air.

## 7. Quality Tiers
Defined in `src/game3d/QualityConfig.ts` and selectable live inside **Settings → Graphics Quality**:
- **High**: `1024px` reflections, `2048px` shadows, `24` fog samples, `950` raindrops, full grain & bloom.
- **Medium**: `512px` reflections, `1024px` shadows, `16` fog samples, `520` raindrops.
- **Low**: `256px` reflections, `512px` shadows, `10` fog samples, `240` raindrops, `1.25x` hardware scaling.
