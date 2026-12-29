# Gameplay Mechanics

## Movement & Platforming Physics
Physics constants are defined in `src/game/constants.ts`:
- **Gravity**: `1200 px/s²`
- **Move Speed**: `270 px/s` (scaled subtly by Control Sensitivity setting `0.6–1.5`)
- **Jump Velocity**: `-540 px/s` (max vertical reach ≈ `121.5 px`; max flat jump ≈ `243 px`)
- **Coyote Time**: `0.12 s` after leaving a ledge
- **Jump Buffer**: `0.13 s` before landing
- **Variable Jump Height**: Releasing jump early dampens upward velocity
- **Apex Hang Time**: Softened gravity near jump peak (`|vy| < 90 px/s`)
- **Moving Platform Carry**: Players standing on moving or piston platforms inherit platform displacement cleanly.

## Signature Mechanic — Chrono Shift
Activated via `Shift`, `Q`, `K`, or the mobile **TIME** button (toggle mode):
- **Energy Pool**: `100` max units
- **Drain Rate**: `20 / s` (~5 full seconds continuous)
- **Regeneration Rate**: `28 / s` after a `0.35 s` delay
- **Exhaustion Cooldown**: `0.75 s` lock if drained completely to `0`
- **Effects**:
  1. **Phase Platforms** (`phase`): Solidify from translucent blueprint outlines into walkable cyan bridges.
  2. **Arc Drones** (`drone`): Halt mid-patrol and enter harmless cyan stasis.
  3. **Laser & Shock Gates** (`laser`, `shock`): Freeze cycle and disable lethal beams.
  4. **Amber Phase Barriers** (`barrier`): De-phase so the player can pass safely.
  5. **Moving & Piston Platforms**: Lock in place for controlled traversal.
  6. **World Ambience**: Raindrops slow to near-stillness with cyan tinting; audio applies a resonant low-pass filter sweep.

## Progression & Checkpoints
- Each sector contains **3 Signal Fragments**, **2 Checkpoints**, **2 Lore Terminals** (`E`), and **1 Exit Relay Beacon**.
- Exit beacons unlock automatically once all 3 fragments of that sector are collected.
- Progress persists safely in `localStorage` under `afterlight_save_v1`; settings persist under `afterlight_settings_v1`.
