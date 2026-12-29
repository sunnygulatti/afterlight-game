import Phaser from 'phaser';
import {
  CHRONO,
  FRAGMENTS_PER_SECTOR,
  PHYSICS,
  TOTAL_FRAGMENTS,
} from '../constants';
import { getSectorDef } from '../data/sectors';
import { AudioManager } from '../systems/AudioManager';
import { GameBridge } from '../systems/GameBridge';
import { SaveManager } from '../systems/SaveManager';
import { TimeShiftSystem } from '../systems/TimeShiftSystem';
import type {
  CheckpointDef,
  FragmentDef,
  HazardDef,
  PlatformDef,
  SectorDef,
  SectorId,
  TerminalDef,
} from '../types';

interface PlatformEntity {
  def: PlatformDef;
  rect: Phaser.GameObjects.Rectangle;
  gfx: Phaser.GameObjects.Graphics;
  body: Phaser.Physics.Arcade.Body;
  baseX: number;
  baseY: number;
  prevX: number;
  prevY: number;
  simTime: number;
}

interface HazardEntity {
  def: HazardDef;
  sprite?: Phaser.GameObjects.Image;
  gfx: Phaser.GameObjects.Graphics;
  glow?: Phaser.GameObjects.Image;
  rect: { x: number; y: number; w: number; h: number };
  baseX: number;
  baseY: number;
  simTime: number;
  isDangerous: boolean;
}

interface FragmentEntity {
  def: FragmentDef;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  collected: boolean;
}

interface CheckpointEntity {
  def: CheckpointDef;
  sprite: Phaser.GameObjects.Image;
  activated: boolean;
}

interface TerminalEntity {
  def: TerminalDef;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
}

interface WorldRainDrop {
  sprite: Phaser.GameObjects.Image;
  speed: number;
  baseAlpha: number;
}

export class GameplayScene extends Phaser.Scene {
  private sectorId: SectorId = 1;
  private sector!: SectorDef;
  private chrono = new TimeShiftSystem();

  private player!: Phaser.Physics.Arcade.Sprite;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private platforms: PlatformEntity[] = [];
  private hazards: HazardEntity[] = [];
  private fragments: FragmentEntity[] = [];
  private checkpoints: CheckpointEntity[] = [];
  private terminals: TerminalEntity[] = [];
  private exitSprite!: Phaser.GameObjects.Image;
  private exitGlow!: Phaser.GameObjects.Image;
  private exitUnlocked = false;

  private rainDrops: WorldRainDrop[] = [];
  private waterGfx: Phaser.GameObjects.Graphics | null = null;
  private dynamicGfx!: Phaser.GameObjects.Graphics;
  private dustEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bgTime = 0;

  // Controls
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyShift!: Phaser.Input.Keyboard.Key;
  private keyQ!: Phaser.Input.Keyboard.Key;
  private keyK!: Phaser.Input.Keyboard.Key;
  private keyE!: Phaser.Input.Keyboard.Key;
  private keyEsc!: Phaser.Input.Keyboard.Key;
  private keyP!: Phaser.Input.Keyboard.Key;

  // Player feel state
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private wasOnFloor = false;
  private landingSquashTimer = 0;
  private stepTimer = 0;
  private invulnTimer = 0;
  private damageFlash = 0;
  private respawnPos = { x: 100, y: 500 };

  // Progression / timers
  private totalRunTimeMs = 0;
  private sectorElapsedMs = 0;
  private lastHudPush = 0;
  private lastSaveTimeSync = 0;
  private activeLore: { title: string; message: string; timer: number } | null = null;
  private statusBanner: { text: string; timer: number } | null = null;
  private isPaused = false;
  private isTransitioning = false;
  private isInCinematic = false;
  private cinematicRainSpeedMult = 1;
  private clockText = '02:17';

  constructor() {
    super({ key: 'GameplayScene' });
  }

  init(data: { sectorId?: SectorId; resumeCheckpoint?: boolean; freshRun?: boolean }): void {
    const save = SaveManager.getSave();
    this.sectorId = data.sectorId ?? save.currentSector ?? 1;
    this.sector = getSectorDef(this.sectorId);
    this.totalRunTimeMs = data.freshRun ? 0 : save.activeRunTimeMs;
    this.sectorElapsedMs = 0;
    this.isPaused = false;
    this.isTransitioning = false;
    this.isInCinematic = false;
    this.cinematicRainSpeedMult = 1;
    this.clockText = '02:17';
    this.activeLore = null;
    this.statusBanner = null;
    this.invulnTimer = 0;
    this.damageFlash = 0;
    this.exitUnlocked = false;
    this.platforms = [];
    this.hazards = [];
    this.fragments = [];
    this.checkpoints = [];
    this.terminals = [];
    this.rainDrops = [];
    this.waterGfx = null;
  }

  create(): void {
    this.chrono.reset();
    GameBridge.resetVirtualInput();
    AudioManager.setSectorAmbience(this.sectorId);

    this.physics.world.setBounds(0, 0, this.sector.worldWidth, this.sector.worldHeight);
    this.physics.world.gravity.y = PHYSICS.GRAVITY;

    // 1. Parallax backgrounds & atmospheric lighting
    this.buildParallaxBackground();

    // 2. Decorative storytelling props behind player
    this.buildProps();

    // 3. Platforms (solid, oneway, phase, moving, piston)
    this.buildPlatforms();

    // 4. Exit beacon (or Final Core Signal Relay in Sector 3)
    this.buildExitBeacon();

    // 5. Lore Terminals & Checkpoints
    this.buildTerminals();
    this.buildCheckpoints();

    // 6. Collectible Signal Fragments
    this.buildFragments();

    // 7. Hazards (drones, lasers, shocks, barriers, water)
    this.buildHazards();

    // 8. Determine spawn point (saved checkpoint if resuming)
    const save = SaveManager.getSave();
    this.respawnPos = { x: this.sector.spawn.x, y: this.sector.spawn.y };
    if (save.checkpointId && save.currentSector === this.sectorId) {
      const cp = this.checkpoints.find((c) => c.def.id === save.checkpointId);
      if (cp) {
        cp.activated = true;
        cp.sprite.setTexture('checkpoint_on');
        this.respawnPos = { x: cp.def.x, y: cp.def.y - 40 };
      }
    }

    // 9. Protagonist sprite & Arcade body
    this.player = this.physics.add.sprite(
      this.respawnPos.x,
      this.respawnPos.y,
      'player_idle_0'
    );
    this.player.setScale(0.95);
    this.player.setDepth(20);
    this.player.play('vesper_idle');

    this.playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setSize(PHYSICS.PLAYER_WIDTH, PHYSICS.PLAYER_HEIGHT);
    this.playerBody.setOffset(36, 44);
    this.playerBody.setMaxVelocity(PHYSICS.MOVE_SPEED * 1.4, PHYSICS.MAX_FALL_SPEED);
    this.playerBody.setCollideWorldBounds(true);

    // 10. Dynamic FX graphics & particle emitters
    this.dynamicGfx = this.add.graphics().setDepth(25);
    this.dustEmitter = this.add.particles(0, 0, 'dust_mote', {
      speed: { min: 18, max: 65 },
      angle: { min: 200, max: 340 },
      scale: { start: 0.55, end: 0 },
      alpha: { start: 0.5, end: 0 },
      lifespan: 420,
      emitting: false,
    });
    this.dustEmitter.setDepth(18);

    this.sparkEmitter = this.add.particles(0, 0, 'dust_mote', {
      speed: { min: 55, max: 180 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.95, end: 0 },
      tint: [0x4de0e8, 0xf5b864, 0xffffff],
      lifespan: 620,
      emitting: false,
    });
    this.sparkEmitter.setDepth(30);

    // 11. World rain & water overlays
    this.buildAtmosphereOverlays();

    // 12. Platform collisions
    for (const plat of this.platforms) {
      this.physics.add.collider(this.player, plat.rect);
    }

    // 13. Camera follow with smooth cinematic framing
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.sector.worldWidth, this.sector.worldHeight);
    cam.startFollow(this.player, true, 0.09, 0.09);
    cam.setDeadzone(40, 28);
    cam.fadeIn(500, 4, 8, 18);

    // 14. Input bindings
    this.setupInputs();

    // 15. Check if exit beacon is already unlocked (e.g. continuing after collecting all 3)
    this.checkExitUnlock(true);

    // 16. Show HUD & cinematic sector arrival card
    GameBridge.emitScreen('hud');
    GameBridge.emitSectorTransition(
      this.sector.code,
      this.sector.title,
      this.sector.subtitle
    );
    SaveManager.setCurrentSector(this.sectorId, save.checkpointId);
    this.pushHud(true);

    this.events.once('shutdown', () => {
      this.chrono.forceOff();
    });
  }

  private setupInputs(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    this.cursors = kb.createCursorKeys();
    this.keyA = kb.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD = kb.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyW = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keySpace = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyShift = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.keyQ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.keyK = kb.addKey(Phaser.Input.Keyboard.KeyCodes.K);
    this.keyE = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.keyEsc = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.keyP = kb.addKey(Phaser.Input.Keyboard.KeyCodes.P);

    // Prevent browser scrolling on arrow/space keys
    kb.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);
  }

  private buildParallaxBackground(): void {
    const { width, height } = this.scale;
    const skyTop = Phaser.Display.Color.HexStringToColor(this.sector.palette.skyTop).color;
    const skyBottom = Phaser.Display.Color.HexStringToColor(this.sector.palette.skyBottom).color;

    // Sky fixed to camera
    const sky = this.add.graphics().setScrollFactor(0).setDepth(-30);
    sky.fillGradientStyle(skyTop, skyTop, skyBottom, skyBottom, 1);
    sky.fillRect(0, 0, Math.max(width, 2200), Math.max(height, 1400));

    // Distant ambient glow orbs
    const glowA = this.add.image(420, 320, 'glow_cyan').setScrollFactor(0.05).setDepth(-28);
    glowA.setDisplaySize(900, 720).setAlpha(0.18);

    const glowB = this.add
      .image(1180, 260, this.sectorId === 3 ? 'glow_amber' : 'glow_cyan')
      .setScrollFactor(0.08)
      .setDepth(-28);
    glowB.setDisplaySize(860, 680).setAlpha(this.sectorId === 3 ? 0.24 : 0.14);

    // Layer 1: Distant architectural silhouettes (scroll 0.18)
    const far = this.add.graphics().setScrollFactor(0.18).setDepth(-22);
    if (this.sectorId === 1) {
      // Abandoned city skyscrapers at 02:17 AM
      far.fillStyle(0x071222, 0.92);
      for (let x = 0; x < 2400; x += 110) {
        const bw = 62 + Math.abs(Math.sin(x * 0.04)) * 42;
        const bh = 220 + Math.abs(Math.sin(x * 0.017)) * 280;
        far.fillRect(x, 760 - bh, bw, bh + 180);
        for (let wy = 760 - bh + 22; wy < 620; wy += 28) {
          for (let wx = x + 10; wx < x + bw - 14; wx += 20) {
            if (Math.sin(wx * 9.3 + wy * 3.1) > 0.72) {
              far.fillStyle(Math.cos(wx + wy) > 0.4 ? 0xf5b864 : 0x4de0e8, 0.28);
              far.fillRect(wx, wy, 5, 8);
              far.fillStyle(0x071222, 0.92);
            }
          }
        }
      }
    } else if (this.sectorId === 2) {
      // Subterranean flooded archive vaults & monumental columns
      far.fillStyle(0x071a29, 0.85);
      for (let x = 40; x < 2400; x += 190) {
        far.fillRect(x, 0, 56, 860);
        // Archive shelf glow slits
        far.fillStyle(0x4de0e8, 0.18);
        for (let y = 140; y < 650; y += 56) {
          far.fillRect(x + 8, y, 40, 4);
        }
        far.fillStyle(0x071a29, 0.85);
      }
      // Upper volumetric ceiling shafts
      for (let x = 140; x < 2200; x += 420) {
        const cone = this.add.image(x, 190, 'light_cone').setScrollFactor(0.24).setDepth(-21);
        cone.setDisplaySize(240, 560).setAlpha(0.22);
      }
    } else {
      // Geothermal power facility core rings & turbine towers
      far.lineStyle(2.5, 0x4de0e8, 0.15);
      far.strokeCircle(640, 380, 260);
      far.strokeCircle(640, 380, 340);
      far.lineStyle(2, 0xf5b864, 0.18);
      far.strokeCircle(1240, 340, 210);
      far.fillStyle(0x091020, 0.9);
      for (let x = 0; x < 2400; x += 260) {
        far.fillRect(x, 0, 44, 880);
      }
    }

    // Layer 2: Midground silhouettes (scroll 0.38)
    const mid = this.add.graphics().setScrollFactor(0.38).setDepth(-15);
    mid.fillStyle(
      this.sectorId === 2 ? 0x0a2130 : this.sectorId === 3 ? 0x0d1528 : 0x0b1a2e,
      0.72
    );
    if (this.sectorId === 1) {
      // Elevated monorail girder
      mid.fillRect(0, 470, 2800, 12);
      for (let x = 0; x < 2800; x += 320) {
        mid.fillRect(x, 470, 18, 420);
      }
    } else if (this.sectorId === 2) {
      for (let x = 0; x < 2800; x += 240) {
        mid.fillRect(x, 180, 16, 680);
        mid.fillRect(x + 16, 280 + (x % 3) * 40, 120, 8);
      }
    } else {
      for (let x = 0; x < 2800; x += 220) {
        mid.fillRect(x, 120, 24, 760);
        mid.fillStyle(0xf5b864, 0.16);
        mid.fillRect(x + 8, 200, 8, 480);
        mid.fillStyle(0x0d1528, 0.72);
      }
    }
  }

  private buildProps(): void {
    const gfx = this.add.graphics().setDepth(2);
    for (const prop of this.sector.props) {
      const { x, y, kind } = prop;
      if (kind === 'lamp') {
        gfx.fillStyle(0x162740, 1);
        gfx.fillRect(x - 2, y - 140, 4, 140);
        gfx.fillRect(x - 16, y - 140, 22, 4);
        gfx.fillStyle(0xffeec2, 1);
        gfx.fillRect(x - 14, y - 136, 12, 3);
        const cone = this.add.image(x - 8, y - 45, 'light_cone').setDepth(1);
        cone.setDisplaySize(145, 180).setAlpha(0.35);
      } else if (kind === 'clock') {
        gfx.fillStyle(0x132238, 1);
        gfx.fillRect(x - 3, y - 110, 6, 110);
        gfx.fillStyle(0x091321, 1);
        gfx.lineStyle(2, 0x4de0e8, 0.65);
        gfx.fillRoundedRect(x - 38, y - 148, 76, 38, 5);
        gfx.strokeRoundedRect(x - 38, y - 148, 76, 38, 5);
        this.add
          .text(x, y - 129, prop.text ?? '02:17', {
            fontFamily: 'ui-monospace, SFMono-Regular, monospace',
            fontSize: '15px',
            color: '#f5b864',
          })
          .setOrigin(0.5)
          .setDepth(3);
      } else if (kind === 'sign') {
        gfx.fillStyle(0x14243a, 1);
        gfx.fillRect(x - 2, y - 70, 4, 70);
        gfx.fillStyle(0x0c1a2e, 0.95);
        gfx.lineStyle(1.5, 0x4de0e8, 0.55);
        gfx.fillRoundedRect(x - 42, y - 92, 84, 24, 3);
        gfx.strokeRoundedRect(x - 42, y - 92, 84, 24, 3);
        this.add
          .text(x, y - 80, prop.text ?? 'EXIT ->', {
            fontFamily: 'ui-monospace, monospace',
            fontSize: '10px',
            color: '#aef7ff',
          })
          .setOrigin(0.5)
          .setDepth(3);
      } else if (kind === 'pillar') {
        gfx.fillStyle(0x112536, 0.95);
        gfx.fillRect(x - 16, y - 240, 32, 240);
        gfx.fillStyle(0x28566d, 0.55);
        gfx.fillRect(x - 2, y - 240, 4, 240);
      } else if (kind === 'shelf') {
        gfx.fillStyle(0x0f2233, 0.9);
        gfx.fillRect(x - 34, y - 110, 68, 110);
        for (let sy = y - 94; sy < y - 14; sy += 22) {
          gfx.fillStyle(0x4de0e8, 0.3);
          gfx.fillRect(x - 26, sy, 52, 4);
        }
      } else if (kind === 'pipe') {
        gfx.fillStyle(0x1b2b42, 1);
        gfx.fillRect(x - 10, y - 220, 20, 220);
        gfx.fillStyle(0x365075, 0.8);
        gfx.fillRect(x - 14, y - 160, 28, 8);
        gfx.fillRect(x - 14, y - 80, 28, 8);
      } else if (kind === 'antenna') {
        gfx.fillStyle(0x192b45, 1);
        gfx.fillRect(x - 2, y - 170, 4, 170);
        gfx.fillStyle(0xef5b6c, 0.85);
        gfx.fillCircle(x, y - 170, 4);
        const g = this.add.image(x, y - 170, 'glow_red').setDepth(3);
        g.setDisplaySize(44, 44).setAlpha(0.5);
      } else if (kind === 'console') {
        gfx.fillStyle(0x18263d, 1);
        gfx.fillRoundedRect(x - 26, y - 48, 52, 48, 4);
        gfx.fillStyle(0xf5b864, 0.65);
        gfx.fillRect(x - 18, y - 38, 36, 12);
      } else if (kind === 'silhouette') {
        // Frozen citizen silhouette mid-stride (02:17 storytelling!)
        gfx.fillStyle(0x0b1626, 0.72);
        gfx.fillCircle(x, y - 48, 6);
        gfx.fillRoundedRect(x - 6, y - 40, 12, 24, 4);
        gfx.lineStyle(4, 0x0b1626, 0.72);
        gfx.lineBetween(x - 2, y - 18, x - 9, y);
        gfx.lineBetween(x + 2, y - 18, x + 10, y);
      }
    }
  }

  private buildPlatforms(): void {
    const topColor = Phaser.Display.Color.HexStringToColor(this.sector.palette.platformTop).color;
    const bodyColor = Phaser.Display.Color.HexStringToColor(this.sector.palette.platformBody).color;

    for (const def of this.sector.platforms) {
      const rect = this.add.rectangle(def.x + def.w / 2, def.y + def.h / 2, def.w, def.h, bodyColor, 0);
      this.physics.add.existing(rect, false);
      const body = rect.body as Phaser.Physics.Arcade.Body;
      body.setImmovable(true);
      body.setAllowGravity(false);

      if (def.kind === 'oneway') {
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
      }

      if (def.kind === 'phase') {
        body.enable = false; // Solidifies only when Chrono Shift is active!
      }

      const gfx = this.add.graphics().setDepth(def.kind === 'phase' ? 12 : 8);
      const entity: PlatformEntity = {
        def,
        rect,
        gfx,
        body,
        baseX: def.x + def.w / 2,
        baseY: def.y + def.h / 2,
        prevX: def.x + def.w / 2,
        prevY: def.y + def.h / 2,
        simTime: def.phaseOffset ?? 0,
      };
      this.drawPlatform(entity, topColor, bodyColor, this.chrono.active);
      this.platforms.push(entity);
    }
  }

  private drawPlatform(
    p: PlatformEntity,
    topColor: number,
    bodyColor: number,
    chronoActive: boolean
  ): void {
    const { def, rect, gfx } = p;
    const x = rect.x - def.w / 2;
    const y = rect.y - def.h / 2;
    gfx.clear();

    if (def.kind === 'phase') {
      if (chronoActive) {
        // Solidified glowing cyan Chrono Bridge
        gfx.fillStyle(0x134254, 0.92);
        gfx.fillRoundedRect(x, y, def.w, def.h, 3);
        gfx.fillStyle(0x7af4ff, 0.95);
        gfx.fillRect(x, y, def.w, 3);
        gfx.lineStyle(1.5, 0x4de0e8, 0.9);
        gfx.strokeRoundedRect(x, y, def.w, def.h, 3);
        // Subtle vertical energy ribs
        gfx.lineStyle(1, 0x4de0e8, 0.35);
        for (let rx = x + 18; rx < x + def.w - 10; rx += 22) {
          gfx.lineBetween(rx, y + 3, rx, y + def.h - 2);
        }
      } else {
        // Ghost blueprint silhouette (clear affordance to press Shift!)
        gfx.lineStyle(1.5, 0x4de0e8, 0.38);
        for (let dx = x; dx < x + def.w; dx += 14) {
          gfx.lineBetween(dx, y, Math.min(dx + 8, x + def.w), y);
          gfx.lineBetween(dx, y + def.h, Math.min(dx + 8, x + def.w), y + def.h);
        }
        gfx.fillStyle(0x4de0e8, 0.06);
        gfx.fillRect(x, y, def.w, def.h);
      }
      return;
    }

    if (def.kind === 'oneway') {
      gfx.fillStyle(0x182b44, 0.94);
      gfx.fillRoundedRect(x, y, def.w, 10, 2);
      gfx.fillStyle(0x4de0e8, 0.65);
      gfx.fillRect(x, y, def.w, 2.5);
      // Support brackets
      gfx.lineStyle(1.5, 0x2a4569, 0.8);
      gfx.lineBetween(x + 8, y + 10, x + 18, y + def.h);
      gfx.lineBetween(x + def.w - 8, y + 10, x + def.w - 18, y + def.h);
      return;
    }

    if (def.kind === 'moving' || def.kind === 'piston') {
      gfx.fillStyle(chronoActive ? 0x16394a : 0x1c2e48, 0.96);
      gfx.fillRoundedRect(x, y, def.w, def.h, 3);
      gfx.fillStyle(chronoActive ? 0x4de0e8 : 0xf5b864, 0.92);
      gfx.fillRect(x + 4, y, def.w - 8, 3);
      gfx.lineStyle(1.5, chronoActive ? 0x4de0e8 : 0x47658c, 0.75);
      gfx.strokeRoundedRect(x, y, def.w, def.h, 3);
      return;
    }

    // Solid architectural platform
    gfx.fillStyle(bodyColor, 1);
    gfx.fillRect(x, y, def.w, def.h);
    gfx.fillStyle(topColor, 1);
    gfx.fillRect(x, y, def.w, 4);
    gfx.fillStyle(0xffffff, 0.08);
    gfx.fillRect(x, y, def.w, 1.5);

    // Subtle structural panel lines
    gfx.lineStyle(1, 0x1b304d, 0.45);
    for (let px = x + 64; px < x + def.w; px += 64) {
      gfx.lineBetween(px, y + 4, px, y + Math.min(def.h, 80));
    }
  }

  private buildExitBeacon(): void {
    const { x, y } = this.sector.exit;
    this.exitGlow = this.add.image(x, y - 58, 'glow_cyan').setDepth(6);
    this.exitGlow.setDisplaySize(160, 220).setAlpha(0.18);

    this.exitSprite = this.add.image(x, y - 62, 'beacon_locked').setDepth(7);
    if (this.sector.exit.isFinalRelay) {
      this.exitSprite.setScale(1.18);
    }
  }

  private buildTerminals(): void {
    for (const def of this.sector.terminals) {
      const glow = this.add.image(def.x, def.y - 34, 'glow_cyan').setDepth(6);
      glow.setDisplaySize(70, 70).setAlpha(0.28);
      const sprite = this.add.image(def.x, def.y - 26, 'lore_terminal').setDepth(7);
      this.terminals.push({ def, sprite, glow });
    }
  }

  private buildCheckpoints(): void {
    for (const def of this.sector.checkpoints) {
      const sprite = this.add.image(def.x, def.y - 32, 'checkpoint_off').setDepth(7);
      this.checkpoints.push({ def, sprite, activated: false });
    }
  }

  private buildFragments(): void {
    const saved = SaveManager.getSave().collectedFragments;
    for (const def of this.sector.fragments) {
      const already = saved.includes(def.id);
      const glow = this.add.image(def.x, def.y, 'glow_amber').setDepth(13);
      glow.setDisplaySize(110, 110).setAlpha(already ? 0 : 0.42);

      const sprite = this.add.image(def.x, def.y, 'signal_fragment').setDepth(14);
      sprite.setScale(0.86);
      sprite.setVisible(!already);
      this.fragments.push({ def, sprite, glow, collected: already });
    }
  }

  private buildHazards(): void {
    for (const def of this.sector.hazards) {
      const gfx = this.add.graphics().setDepth(15);
      const entity: HazardEntity = {
        def,
        gfx,
        rect: { x: def.x, y: def.y, w: def.w, h: def.h },
        baseX: def.x,
        baseY: def.y,
        simTime: def.phaseOffset ?? 0,
        isDangerous: true,
      };

      if (def.kind === 'drone') {
        entity.sprite = this.add.image(def.x + def.w / 2, def.y + def.h / 2, 'arc_drone').setDepth(16);
        entity.glow = this.add.image(def.x + def.w / 2, def.y + def.h / 2, 'glow_red').setDepth(14);
        entity.glow.setDisplaySize(90, 68).setAlpha(0.38);
      }

      this.hazards.push(entity);
    }
  }

  private buildAtmosphereOverlays(): void {
    const { width, height } = this.scale;
    // Rain droplets (heavy in Sector 1, misty in Sector 2, embers/sparks in Sector 3)
    const count = this.sectorId === 1 ? 65 : this.sectorId === 2 ? 42 : 28;
    for (let i = 0; i < count; i++) {
      const sprite = this.add
        .image(Math.random() * width, Math.random() * height, this.sectorId === 3 ? 'dust_mote' : 'rain_drop')
        .setScrollFactor(0)
        .setDepth(40);
      const baseAlpha = this.sectorId === 3 ? 0.25 + Math.random() * 0.4 : 0.14 + Math.random() * 0.28;
      sprite.setAlpha(baseAlpha);
      if (this.sectorId === 3) {
        sprite.setTint(i % 2 === 0 ? 0xf5b864 : 0x4de0e8);
        sprite.setScale(0.35 + Math.random() * 0.45);
      } else {
        sprite.setScale(0.6 + Math.random() * 0.55);
      }
      this.rainDrops.push({
        sprite,
        speed: this.sectorId === 3 ? 18 + Math.random() * 28 : 260 + Math.random() * 190,
        baseAlpha,
      });
    }

    if (this.sector.waterLevel !== undefined) {
      this.waterGfx = this.add.graphics().setDepth(32);
    }
  }

  private triggerChronoToggle(): void {
    if (this.isPaused || this.isTransitioning || this.isInCinematic) return;
    const res = this.chrono.toggle();
    if (res.changed) {
      // Visual shockwave ring radiating from player
      const ring = this.add.circle(this.player.x, this.player.y, 18, 0x4de0e8, 0).setDepth(38);
      ring.setStrokeStyle(res.active ? 3.2 : 2.2, res.active ? 0x4de0e8 : 0xf5b864, 0.9);
      this.tweens.add({
        targets: ring,
        radius: 340,
        alpha: 0,
        duration: 420,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });

      if (SaveManager.getSettings().screenShake && !SaveManager.getSettings().reducedMotion) {
        this.cameras.main.shake(110, 0.003);
      }

      // Immediately toggle phase platform bodies
      this.syncPhasePlatforms();
      this.pushHud(true);
    }
  }

  private syncPhasePlatforms(): void {
    const active = this.chrono.active;
    const topColor = Phaser.Display.Color.HexStringToColor(this.sector.palette.platformTop).color;
    const bodyColor = Phaser.Display.Color.HexStringToColor(this.sector.palette.platformBody).color;

    for (const p of this.platforms) {
      if (p.def.kind === 'phase') {
        p.body.enable = active;
        if (active) {
          // If player was slightly inside the phase bridge when activated, pop them cleanly on top
          const pTop = p.rect.y - p.def.h / 2;
          const pLeft = p.rect.x - p.def.w / 2;
          const pRight = p.rect.x + p.def.w / 2;
          if (
            this.player.x > pLeft - 10 &&
            this.player.x < pRight + 10 &&
            this.playerBody.bottom > pTop &&
            this.playerBody.top < pTop + p.def.h
          ) {
            this.player.y = pTop - this.playerBody.height / 2 - 2;
            this.playerBody.setVelocityY(Math.min(0, this.playerBody.velocity.y));
          }
        }
        this.drawPlatform(p, topColor, bodyColor, active);
      } else if (p.def.kind === 'moving' || p.def.kind === 'piston') {
        this.drawPlatform(p, topColor, bodyColor, active);
      }
    }
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    this.physics.world.isPaused = paused;
    if (paused) {
      this.chrono.forceOff();
      GameBridge.emitScreen('pause');
    } else {
      GameBridge.emitScreen('hud');
    }
  }

  public restartAtCheckpoint(): void {
    this.setPaused(false);
    this.chrono.reset();
    this.syncPhasePlatforms();
    this.player.setPosition(this.respawnPos.x, this.respawnPos.y);
    this.playerBody.setVelocity(0, 0);
    this.invulnTimer = 0.8;
    this.damageFlash = 0;
    this.pushHud(true);
  }

  public toggleChronoExternal(): void {
    this.triggerChronoToggle();
  }

  public triggerInteractExternal(): void {
    this.handleInteraction();
  }

  update(_time: number, delta: number): void {
    const rawDt = Math.min(delta / 1000, 0.05);
    this.bgTime += rawDt;

    // Handle Pause shortcut even before early exit
    if (
      Phaser.Input.Keyboard.JustDown(this.keyEsc) ||
      Phaser.Input.Keyboard.JustDown(this.keyP)
    ) {
      if (!this.isTransitioning && !this.isInCinematic) {
        this.setPaused(!this.isPaused);
      }
      return;
    }

    if (this.isPaused) return;

    // Update ambient rain (freezes hauntingly when Chrono Shift is active!)
    this.updateAtmosphere(rawDt);

    if (this.isInCinematic) {
      this.updateDynamicOverlays(rawDt);
      return;
    }

    // Track elapsed run time
    this.totalRunTimeMs += delta;
    this.sectorElapsedMs += delta;

    // Sync run time occasionally
    if (this.bgTime - this.lastSaveTimeSync > 2.5) {
      this.lastSaveTimeSync = this.bgTime;
      SaveManager.setActiveRunTime(this.totalRunTimeMs);
    }

    // Update timers
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - rawDt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.4);
    if (this.activeLore) {
      this.activeLore.timer -= rawDt;
      if (this.activeLore.timer <= 0) this.activeLore = null;
    }
    if (this.statusBanner) {
      this.statusBanner.timer -= rawDt;
      if (this.statusBanner.timer <= 0) this.statusBanner = null;
    }

    // Chrono Shift toggle input
    const virtual = GameBridge.consumeVirtualPresses();
    const shiftPressed =
      Phaser.Input.Keyboard.JustDown(this.keyShift) ||
      Phaser.Input.Keyboard.JustDown(this.keyQ) ||
      Phaser.Input.Keyboard.JustDown(this.keyK) ||
      virtual.shift;

    if (shiftPressed) {
      this.triggerChronoToggle();
    }

    // Update Chrono Shift energy drain/regen
    const chronoChanged = this.chrono.update(rawDt);
    if (chronoChanged) {
      this.syncPhasePlatforms();
    }

    // Update moving platforms & hazards (freeze during Chrono Shift!)
    this.updateMovingPlatforms(rawDt);
    this.updateHazards(rawDt);

    // Update player movement & physics feel
    this.updatePlayer(rawDt, virtual.jump);

    // Check interactable proximity + E press
    if (Phaser.Input.Keyboard.JustDown(this.keyE) || virtual.interact) {
      this.handleInteraction();
    }

    // Check pickups, checkpoints, hazards
    this.checkFragments(rawDt);
    this.checkCheckpoints();
    this.checkHazardCollisions();

    // Water / abyss fallback check
    if (this.player.y > this.sector.worldHeight - 16) {
      this.damageAndRespawn();
    }

    // Draw dynamic water & hazard glows
    this.updateDynamicOverlays(rawDt);

    // Throttled HUD updates (~20 Hz for silky crisp meters without DOM churn)
    if (this.bgTime - this.lastHudPush > 0.05) {
      this.pushHud(false);
    }
  }

  private updateAtmosphere(dt: number): void {
    const { width, height } = this.scale;
    const scale = this.isInCinematic
      ? this.cinematicRainSpeedMult
      : this.chrono.active
      ? CHRONO.WORLD_TIME_SCALE * 0.25
      : 1;

    for (const drop of this.rainDrops) {
      drop.sprite.y += drop.speed * scale * dt;
      if (this.sectorId !== 3) {
        drop.sprite.x -= 28 * scale * dt;
      }
      if (this.chrono.active) {
        drop.sprite.setTint(0x9bf8ff);
        drop.sprite.setAlpha(drop.baseAlpha * 1.45);
      } else {
        drop.sprite.clearTint();
        drop.sprite.setAlpha(drop.baseAlpha);
      }
      if (drop.sprite.y > height + 30) {
        drop.sprite.y = -20;
        drop.sprite.x = Math.random() * width;
      }
      if (drop.sprite.x < -20) {
        drop.sprite.x = width + 10;
      }
    }
  }

  private updateMovingPlatforms(dt: number): void {
    const topColor = Phaser.Display.Color.HexStringToColor(this.sector.palette.platformTop).color;
    const bodyColor = Phaser.Display.Color.HexStringToColor(this.sector.palette.platformBody).color;

    for (const p of this.platforms) {
      if (p.def.kind !== 'moving' && p.def.kind !== 'piston') continue;
      p.prevX = p.rect.x;
      p.prevY = p.rect.y;

      if (!this.chrono.active) {
        p.simTime += dt * (p.def.speed ?? 1);
        const wave = (Math.sin(p.simTime) + 1) * 0.5;
        const targetX = p.baseX + (p.def.moveX ?? 0) * wave;
        const targetY = p.baseY + (p.def.moveY ?? 0) * wave;
        p.rect.x = targetX;
        p.rect.y = targetY;
        p.body.updateFromGameObject();
        this.drawPlatform(p, topColor, bodyColor, false);

        // Carry player cleanly when standing on top
        const dx = p.rect.x - p.prevX;
        const dy = p.rect.y - p.prevY;
        const platTop = p.rect.y - p.def.h / 2;
        const onTop =
          this.playerBody.blocked.down &&
          Math.abs(this.playerBody.bottom - platTop) < 16 &&
          this.player.x >= p.rect.x - p.def.w / 2 - 12 &&
          this.player.x <= p.rect.x + p.def.w / 2 + 12;
        if (onTop) {
          this.player.x += dx;
          this.player.y += dy;
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    const frozen = this.chrono.active;

    for (const h of this.hazards) {
      h.gfx.clear();

      if (h.def.kind === 'water') {
        h.isDangerous = true;
        continue;
      }

      if (!frozen) {
        h.simTime += dt;
      }

      if (h.def.kind === 'drone') {
        const wave = (Math.sin(h.simTime * (h.def.speed ?? 1.2)) + 1) * 0.5;
        h.rect.x = h.baseX + (h.def.moveX ?? 0) * wave;
        h.rect.y = h.baseY + (h.def.moveY ?? 0) * wave;
        h.isDangerous = !frozen;

        if (h.sprite) {
          h.sprite.setPosition(h.rect.x + h.def.w / 2, h.rect.y + h.def.h / 2);
          h.sprite.setTint(frozen ? 0x8ef5ff : 0xffffff);
          h.sprite.setAlpha(frozen ? 0.72 : 1);
        }
        if (h.glow) {
          h.glow.setPosition(h.rect.x + h.def.w / 2, h.rect.y + h.def.h / 2);
          h.glow.setTint(frozen ? 0x4de0e8 : 0xef5b6c);
          h.glow.setAlpha(frozen ? 0.22 : 0.38 + Math.sin(this.bgTime * 7) * 0.1);
        }
        // Subtle stasis outline ring when frozen
        if (frozen) {
          h.gfx.lineStyle(1.6, 0x4de0e8, 0.75);
          h.gfx.strokeCircle(h.rect.x + h.def.w / 2, h.rect.y + h.def.h / 2, 32);
        }
      } else if (h.def.kind === 'laser' || h.def.kind === 'shock') {
        const on = h.def.cycleOn ?? 1.8;
        const off = h.def.cycleOff ?? 1.2;
        const cycle = (h.simTime % (on + off));
        const activePulse = cycle < on;
        h.isDangerous = activePulse && !frozen;

        const { x, y, w, h: hh } = h.rect;
        // Emitter caps
        h.gfx.fillStyle(0x1e304a, 1);
        h.gfx.fillRect(x - 4, y - 6, w + 8, 8);
        h.gfx.fillRect(x - 4, y + hh - 2, w + 8, 8);

        if (frozen) {
          h.gfx.fillStyle(0x4de0e8, 0.24);
          h.gfx.fillRect(x + w / 2 - 2, y, 4, hh);
          h.gfx.lineStyle(1.5, 0x4de0e8, 0.55);
          h.gfx.strokeRect(x + w / 2 - 5, y, 10, hh);
        } else if (activePulse) {
          const color = h.def.kind === 'shock' ? 0x5be8ff : 0xef5b6c;
          h.gfx.fillStyle(color, 0.28 + Math.sin(this.bgTime * 28) * 0.12);
          h.gfx.fillRect(x - 2, y, w + 4, hh);
          h.gfx.fillStyle(0xffffff, 0.92);
          if (h.def.kind === 'shock') {
            h.gfx.lineStyle(3, 0x8ef5ff, 0.95);
            h.gfx.beginPath();
            h.gfx.moveTo(x + w / 2, y);
            for (let sy = y + 14; sy < y + hh; sy += 14) {
              h.gfx.lineTo(x + w / 2 + (Math.random() - 0.5) * 14, sy);
            }
            h.gfx.lineTo(x + w / 2, y + hh);
            h.gfx.strokePath();
          } else {
            h.gfx.fillRect(x + w / 2 - 2.5, y, 5, hh);
          }
        } else {
          // Safe charging indicator
          h.gfx.fillStyle(0xf5b864, 0.15);
          h.gfx.fillRect(x + w / 2 - 1, y, 2, hh);
        }
      } else if (h.def.kind === 'barrier') {
        h.isDangerous = !frozen;
        const { x, y, w, h: hh } = h.rect;
        if (frozen) {
          h.gfx.lineStyle(1.5, 0x4de0e8, 0.35);
          h.gfx.strokeRect(x, y, w, hh);
        } else {
          h.gfx.fillStyle(0xf5b864, 0.32 + Math.sin(this.bgTime * 10) * 0.1);
          h.gfx.fillRect(x, y, w, hh);
          h.gfx.lineStyle(2, 0xffd58a, 0.9);
          h.gfx.strokeRect(x, y, w, hh);
        }
      }
    }
  }

  private updatePlayer(dt: number, virtualJumpPressed: boolean): void {
    const sens = SaveManager.getSettings().controlSensitivity;
    const moveLeft =
      this.cursors.left.isDown || this.keyA.isDown || GameBridge.virtualInput.left;
    const moveRight =
      this.cursors.right.isDown || this.keyD.isDown || GameBridge.virtualInput.right;
    const inputDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

    const onFloor = this.playerBody.blocked.down;

    // Coyote time & jump buffer
    if (onFloor) {
      this.coyoteTimer = PHYSICS.COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    const jumpJustPressed =
      Phaser.Input.Keyboard.JustDown(this.cursors.up) ||
      Phaser.Input.Keyboard.JustDown(this.keyW) ||
      Phaser.Input.Keyboard.JustDown(this.keySpace) ||
      virtualJumpPressed;

    const jumpHeld =
      this.cursors.up.isDown ||
      this.keyW.isDown ||
      this.keySpace.isDown ||
      GameBridge.virtualInput.jumpHeld;

    if (jumpJustPressed) {
      this.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Horizontal acceleration & deceleration
    const maxSpeed = PHYSICS.MOVE_SPEED * (0.85 + 0.15 * sens);
    const accel = onFloor ? PHYSICS.ACCEL_GROUND : PHYSICS.ACCEL_AIR;
    const decel = onFloor ? PHYSICS.DECEL_GROUND : PHYSICS.DECEL_AIR;
    let vx = this.playerBody.velocity.x;

    if (inputDir !== 0) {
      vx += inputDir * accel * dt;
      vx = Phaser.Math.Clamp(vx, -maxSpeed, maxSpeed);
      this.player.setFlipX(inputDir < 0);
    } else {
      if (Math.abs(vx) <= decel * dt) {
        vx = 0;
      } else {
        vx -= Math.sign(vx) * decel * dt;
      }
    }
    this.playerBody.setVelocityX(vx);

    // Jump execution with coyote + buffer
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerBody.setVelocityY(PHYSICS.JUMP_VELOCITY);
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      AudioManager.playJump();
      this.dustEmitter.emitParticleAt(this.player.x, this.playerBody.bottom, 6);
    }

    // Variable jump height on release
    if (!jumpHeld && this.playerBody.velocity.y < -120) {
      this.playerBody.setVelocityY(this.playerBody.velocity.y * Math.pow(PHYSICS.JUMP_CUT_MULTIPLIER, dt * 12));
    }

    // Apex hang-time gravity polish
    if (!onFloor && Math.abs(this.playerBody.velocity.y) < PHYSICS.APEX_VELOCITY_THRESHOLD) {
      this.playerBody.setGravityY(PHYSICS.GRAVITY * (PHYSICS.APEX_GRAVITY_MULT - 1));
    } else {
      this.playerBody.setGravityY(0);
    }

    // Landing feel & dust
    if (onFloor && !this.wasOnFloor) {
      this.landingSquashTimer = 0.09;
      AudioManager.playLand(this.playerBody.velocity.y > 450);
      this.dustEmitter.emitParticleAt(this.player.x, this.playerBody.bottom, 7);
    }
    this.wasOnFloor = onFloor;

    if (this.landingSquashTimer > 0) {
      this.landingSquashTimer = Math.max(0, this.landingSquashTimer - dt);
    }

    // Footstep foley & subtle sprint dust
    if (onFloor && Math.abs(vx) > 60) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = Math.abs(vx) > 190 ? 0.27 : 0.36;
        AudioManager.playFootstep(Math.abs(vx) > 190);
        this.dustEmitter.emitParticleAt(this.player.x, this.playerBody.bottom, 2);
      }
    } else {
      this.stepTimer = 0.1;
    }

    // Invulnerability blink
    if (this.invulnTimer > 0) {
      this.player.setAlpha(Math.sin(this.bgTime * 28) > 0 ? 0.55 : 1);
    } else {
      this.player.setAlpha(1);
    }

    // Choose crisp animation state
    if (this.chrono.active && Math.abs(vx) < 20 && onFloor) {
      this.player.anims.stop();
      this.player.setTexture('player_shift');
    } else if (!onFloor) {
      this.player.anims.stop();
      this.player.setTexture(this.playerBody.velocity.y < 0 ? 'player_jump' : 'player_fall');
    } else if (this.landingSquashTimer > 0) {
      this.player.anims.stop();
      this.player.setTexture('player_land');
    } else if (Math.abs(vx) > 28) {
      if (this.player.anims.currentAnim?.key !== 'vesper_run') {
        this.player.play('vesper_run', true);
      }
    } else {
      if (this.player.anims.currentAnim?.key !== 'vesper_idle') {
        this.player.play('vesper_idle', true);
      }
    }

    // Soft cyan tint when Chrono Shift is active
    this.player.setTint(this.chrono.active ? 0xc2fcff : 0xffffff);
  }

  private checkFragments(_dt: number): void {
    const px = this.player.x;
    const py = this.player.y;

    for (const f of this.fragments) {
      if (f.collected) continue;
      // Gentle hover animation
      f.sprite.y = f.def.y + Math.sin(this.bgTime * 2.8 + f.def.x) * 7;
      f.glow.y = f.sprite.y;

      const dist = Phaser.Math.Distance.Between(px, py, f.sprite.x, f.sprite.y);
      if (dist < 42) {
        f.collected = true;
        f.sprite.setVisible(false);
        f.glow.setAlpha(0);

        SaveManager.collectFragment(f.def.id);
        const sectorCount = this.getSectorCollectedCount();
        AudioManager.playFragmentCollect(sectorCount);
        this.sparkEmitter.emitParticleAt(f.sprite.x, f.sprite.y, 20);
        this.statusBanner = { text: `${f.def.label} RECOVERED`, timer: 2.6 };

        if (SaveManager.getSettings().screenShake && !SaveManager.getSettings().reducedMotion) {
          this.cameras.main.shake(120, 0.004);
        }

        this.checkExitUnlock(false);
        this.pushHud(true);
      }
    }
  }

  private checkCheckpoints(): void {
    for (const cp of this.checkpoints) {
      if (cp.activated) continue;
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        cp.def.x,
        cp.def.y - 26
      );
      if (dist < 56) {
        cp.activated = true;
        cp.sprite.setTexture('checkpoint_on');
        this.respawnPos = { x: cp.def.x, y: cp.def.y - 44 };
        SaveManager.setCheckpoint(cp.def.id);
        AudioManager.playCheckpoint();
        this.sparkEmitter.emitParticleAt(cp.def.x, cp.def.y - 46, 12);
        this.statusBanner = { text: `CHECKPOINT — ${cp.def.label}`, timer: 2.2 };
      }
    }
  }

  private checkHazardCollisions(): void {
    if (this.invulnTimer > 0) return;

    const pb = this.playerBody;
    // Slightly forgiving player hurtbox (fair indie platformer rule!)
    const px = pb.x + 4;
    const py = pb.y + 4;
    const pw = pb.width - 8;
    const ph = pb.height - 6;

    for (const h of this.hazards) {
      if (!h.isDangerous) continue;
      const { x, y, w, h: hh } = h.rect;
      const overlap = px < x + w && px + pw > x && py < y + hh && py + ph > y;
      if (overlap) {
        this.damageAndRespawn();
        return;
      }
    }
  }

  private damageAndRespawn(): void {
    AudioManager.playHazardHit();
    this.damageFlash = 1;
    this.invulnTimer = 1.25;
    this.chrono.forceOff();
    this.syncPhasePlatforms();
    this.sparkEmitter.emitParticleAt(this.player.x, this.player.y, 14);
    if (SaveManager.getSettings().screenShake && !SaveManager.getSettings().reducedMotion) {
      this.cameras.main.shake(220, 0.008);
    }

    // Brief respawn at last checkpoint
    this.player.setPosition(this.respawnPos.x, this.respawnPos.y);
    this.playerBody.setVelocity(0, -120);
    this.statusBanner = { text: 'SIGNAL DISRUPTED — REWINDING', timer: 1.8 };
    this.pushHud(true);
  }

  private checkExitUnlock(silent: boolean): void {
    const count = this.getSectorCollectedCount();
    if (count >= FRAGMENTS_PER_SECTOR && !this.exitUnlocked) {
      this.exitUnlocked = true;
      this.exitSprite.setTexture('beacon_unlocked');
      this.exitGlow.setAlpha(0.58);
      if (!silent) {
        AudioManager.playBeaconUnlock();
        this.statusBanner = {
          text: this.sector.exit.isFinalRelay
            ? 'CORE RELAY ARMED — PROCEED TO SUMMIT'
            : 'SECTOR RELAY UNLOCKED',
          timer: 3.4,
        };
      }
    }
  }

  private getNearbyInteractable(): { prompt: string; action: () => void } | null {
    // Exit beacon
    const exitDist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.sector.exit.x,
      this.sector.exit.y - 45
    );
    if (exitDist < 78) {
      if (this.exitUnlocked) {
        return {
          prompt: `E — ${this.sector.exit.label}`,
          action: () => this.completeCurrentSector(),
        };
      }
      const remaining = FRAGMENTS_PER_SECTOR - this.getSectorCollectedCount();
      return {
        prompt: `REQUIRES ${remaining} MORE FRAGMENT${remaining === 1 ? '' : 'S'}`,
        action: () => {
          AudioManager.playChronoDenied();
          this.statusBanner = {
            text: `COLLECT ${remaining} MORE SIGNAL FRAGMENT${remaining === 1 ? '' : 'S'}`,
            timer: 2.0,
          };
        },
      };
    }

    // Lore Terminals
    for (const t of this.terminals) {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        t.def.x,
        t.def.y - 26
      );
      if (dist < 62) {
        return {
          prompt: 'E — READ TRANSMISSION',
          action: () => {
            AudioManager.playTerminal();
            this.activeLore = {
              title: t.def.title,
              message: t.def.message,
              timer: 6.5,
            };
            this.pushHud(true);
          },
        };
      }
    }

    return null;
  }

  private handleInteraction(): void {
    const near = this.getNearbyInteractable();
    if (near) {
      near.action();
    }
  }

  private completeCurrentSector(): void {
    if (this.isTransitioning || this.isInCinematic) return;
    this.isTransitioning = true;
    this.chrono.forceOff();
    this.syncPhasePlatforms();

    SaveManager.completeSector(this.sectorId, this.sectorElapsedMs);
    SaveManager.setActiveRunTime(this.totalRunTimeMs);

    if (this.sector.exit.isFinalRelay) {
      this.playFinalCinematic();
      return;
    }

    AudioManager.playBeaconUnlock();
    this.cameras.main.fadeOut(650, 4, 10, 20);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      const nextSector = (this.sectorId + 1) as SectorId;
      SaveManager.setCurrentSector(nextSector, null);
      this.scene.restart({ sectorId: nextSector, freshRun: false });
    });
  }

  private playFinalCinematic(): void {
    this.isInCinematic = true;
    this.playerBody.setVelocity(0, 0);
    this.player.anims.stop();
    this.player.setTexture('player_shift');
    GameBridge.emitScreen('cinematic');
    AudioManager.playCinematicFinale();

    // Step 1: Shockwave beam from Core Relay
    const relayX = this.sector.exit.x;
    const relayY = this.sector.exit.y - 68;
    const shock = this.add.circle(relayX, relayY, 20, 0xf5b864, 0.35).setDepth(45);
    shock.setStrokeStyle(4, 0x4de0e8, 0.95);
    this.tweens.add({
      targets: shock,
      radius: 900,
      alpha: 0,
      duration: 2400,
      ease: 'Cubic.easeOut',
      onComplete: () => shock.destroy(),
    });

    // Golden-cyan sky dawn bloom overlay
    const dawn = this.add
      .rectangle(0, 0, this.scale.width * 2, this.scale.height * 2, 0x7ef2ff, 0)
      .setScrollFactor(0)
      .setOrigin(0, 0)
      .setDepth(44);

    this.sparkEmitter.emitParticleAt(relayX, relayY, 45);
    GameBridge.emitCinematicSubtitle('Nine fragments converge beneath the silent city.');

    this.time.delayedCall(2100, () => {
      this.clockText = '02:18';
      this.cinematicRainSpeedMult = 2.1; // Rain resumes falling!
      GameBridge.emitCinematicSubtitle('02:18 AM — The signal breathes again.');
      this.tweens.add({
        targets: dawn,
        alpha: 0.24,
        duration: 2200,
        ease: 'Sine.easeInOut',
      });
    });

    this.time.delayedCall(4600, () => {
      GameBridge.emitCinematicSubtitle('Every light across the skyline flickers back to life.');
      this.cameras.main.fadeOut(1400, 12, 26, 44);
    });

    this.time.delayedCall(6200, () => {
      GameBridge.emitCinematicSubtitle(null);
      const result = SaveManager.completeGame(this.totalRunTimeMs);
      const save = SaveManager.getSave();
      GameBridge.emitResults({
        totalTimeMs: this.totalRunTimeMs,
        bestTimeMs: result.bestTimeMs,
        isNewBest: result.isNewBest,
        totalFragments: save.collectedFragments.length,
        maxFragments: TOTAL_FRAGMENTS,
        completedSectors: save.completedSectors,
        sectorTimesMs: save.sectorBestTimesMs,
      });
      GameBridge.emitScreen('results');
    });
  }

  private updateDynamicOverlays(_dt: number): void {
    this.dynamicGfx.clear();

    // Chrono shimmer pulse around protagonist
    if (this.chrono.active) {
      const r = 34 + Math.sin(this.bgTime * 6) * 4;
      this.dynamicGfx.lineStyle(1.4, 0x4de0e8, 0.55);
      this.dynamicGfx.strokeCircle(this.player.x, this.player.y, r);
    }

    // Animated flooded water surface (Sector 2 & abyss haze Sector 3)
    if (this.waterGfx && this.sector.waterLevel !== undefined) {
      const wl = this.sector.waterLevel;
      this.waterGfx.clear();
      this.waterGfx.fillStyle(this.sectorId === 2 ? 0x0e4d66 : 0x1e243d, 0.58);
      this.waterGfx.fillRect(0, wl, this.sector.worldWidth, this.sector.worldHeight - wl + 60);
      this.waterGfx.lineStyle(2, this.sectorId === 2 ? 0x4de0e8 : 0xf5b864, 0.5);
      this.waterGfx.beginPath();
      const step = 48;
      for (let x = 0; x <= this.sector.worldWidth; x += step) {
        const waveY = wl + Math.sin(x * 0.02 + this.bgTime * (this.chrono.active ? 0.25 : 2.1)) * 4;
        if (x === 0) this.waterGfx.moveTo(x, waveY);
        else this.waterGfx.lineTo(x, waveY);
      }
      this.waterGfx.strokePath();
    }
  }

  private getSectorCollectedCount(): number {
    const saved = SaveManager.getSave().collectedFragments;
    return this.sector.fragments.filter((f) => saved.includes(f.id)).length;
  }

  private pushHud(force: boolean): void {
    if (!force && this.bgTime - this.lastHudPush < 0.05) return;
    this.lastHudPush = this.bgTime;

    const save = SaveManager.getSave();
    const near = this.getNearbyInteractable();

    GameBridge.emitHud({
      sectorId: this.sectorId,
      sectorCode: this.sector.code,
      sectorTitle: this.sector.title,
      objective: this.exitUnlocked
        ? this.sector.exit.isFinalRelay
          ? 'Reach the Core Relay summit and restore the signal'
          : 'Proceed to the unlocked Sector Relay'
        : this.sector.objective,
      sectorFragments: this.getSectorCollectedCount(),
      sectorFragmentsTotal: FRAGMENTS_PER_SECTOR,
      totalFragments: save.collectedFragments.length,
      totalFragmentsMax: TOTAL_FRAGMENTS,
      chronoEnergy: this.chrono.energy,
      chronoActive: this.chrono.active,
      chronoCooldown: this.chrono.isExhausted,
      elapsedMs: this.totalRunTimeMs,
      interactPrompt: near ? near.prompt : null,
      loreTitle: this.activeLore?.title ?? null,
      loreMessage: this.activeLore?.message ?? null,
      statusBanner: this.statusBanner?.text ?? null,
      exitUnlocked: this.exitUnlocked,
      clockText: this.clockText,
      damageFlash: this.damageFlash,
    });
  }
}
