# Testing Report — AFTERLIGHT: The Last Signal (3D Edition)

## Build & Type-Check Verification
- **Engine**: Babylon.js Core (`@babylonjs/core`) WebGL2
- **Command**: `npm run build` (`tsc --noEmit && vite build`)
- **Result**: **PASS** (exit code 0, zero TypeScript strict errors, 3,183 modules transformed)

## Live Browser Visual & Functional QA Verification
Tested in headless Chromium (`1280×712`) against `http://127.0.0.1:4173`:

| # | Check / Feature | Status | Live Evidence Observed |
| --- | --- | --- | --- |
| 1 | WebGL2 / Shader / Console Errors | **PASS** | Zero console, WebGL, or GLSL shader compilation errors across Main Menu, Settings, Gameplay, and Pause. |
| 2 | Real 3D Geometry | **PASS** | Multi-storey flanking buildings with recessed glowing amber/orange window grids, dark paneled wall textures, crosswalk, barriers, street lamps, and articulated 3D Vesper character (head, torso, arms, legs, glowing amber backpack core). |
| 3 | PBR Material Response | **PASS** | Wet dark asphalt road with dashed markings responding to ambient/lamp lights and metallic/roughness variation. |
| 4 | Dynamic Planar Reflections (`MirrorTexture`) | **PASS** | Live planar reflections clearly visible on wet asphalt showing Vesper's cyan/amber glow, distant beacons/fragments, and building windows. |
| 5 | Volumetric Fog & Light Cones | **PASS** | Deep slate-blue depth-aware ray-marched atmospheric fog fading distant street geometry + translucent street-lamp volumetric cones. |
| 6 | Real 3D Rain & Puddle Ripples | **PASS** | Vertical 3D rain streaks falling through world space with expanding cyan puddle ripple rings on the wet road. |
| 7 | HDR Bloom & Color Grading | **PASS** | Soft HDR bloom halos around glowing beacons, fragments, and Vesper's backpack core with cool nocturnal blue-teal color grading. |
| 8 | Graphics Quality Settings | **PASS** | `Settings` modal exposes `High (Full PBR / 1024px Reflections)`, `Medium (Balanced)`, and `Low (Performance)`. |
| 9 | 3D Movement & Jump | **PASS** | `KeyW` ran Vesper forward past crosswalk lines with animated stride; `Space` jumped cleanly. |
| 10 | 3D Chrono Shift | **PASS** | `Shift` switched HUD to `ACTIVE`, drained energy (`85% → 50% → recharged READY`), spawned cyan halo aura on Vesper, solidified cyan phase bridges, suspended rain streaks in cyan, and applied cyan edge vignette. |
| 11 | Pause & Resume | **PASS** | HUD `II PAUSE` button opened Pause modal and froze timer; `Resume` resumed gameplay cleanly. |

## Post-QA Polish Applied
- Softened street-lamp volumetric cone geometry (`tessellation: 28`, `alpha: 0.048`, `emissiveIntensity: 0.48`) to reduce hard triangle edge visibility.
- Added fallback `e.key` matching alongside `e.code` for `Q`, `K`, `Shift`, `E`, `Escape`, and `P` in `Game3DController.ts`.

## Unverified / Manual Checks Recommended
- Full manual playthrough collecting all 9 Signal Fragments across Sectors 02 and 03 and completing the Final Relay cinematic.
- Physical mobile device touch verification.
- Separate `Escape` key re-check after the `e.key` enhancement.
- GitHub Pages public deployment (not pushed in this step; awaits explicit authorization).
