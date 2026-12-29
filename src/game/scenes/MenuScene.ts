import Phaser from 'phaser';
import { AudioManager } from '../systems/AudioManager';
import { GameBridge } from '../systems/GameBridge';
import { SaveManager } from '../systems/SaveManager';

interface MenuRainDrop {
  sprite: Phaser.GameObjects.Image;
  speed: number;
  baseAlpha: number;
}

export class MenuScene extends Phaser.Scene {
  private rainDrops: MenuRainDrop[] = [];
  private dust: { x: number; y: number; r: number; speedY: number; phase: number }[] = [];
  private dustGfx!: Phaser.GameObjects.Graphics;
  private pulseRing!: Phaser.GameObjects.Arc;
  private ambientTimer = 0;

  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    const { width, height } = this.scale;
    this.rainDrops = [];
    this.dust = [];
    this.ambientTimer = 0;

    AudioManager.setSectorAmbience('menu');
    AudioManager.setChronoState(false);

    // Deep atmospheric sky gradient
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x030712, 0x030712, 0x0b1c34, 0x0e2440, 1);
    sky.fillRect(0, 0, width, height);

    // Soft horizon glow behind the distant skyline
    const horizonGlow = this.add.image(width * 0.68, height * 0.66, 'glow_cyan');
    horizonGlow.setDisplaySize(width * 1.15, height * 0.9);
    horizonGlow.setAlpha(0.28);

    const warmGlow = this.add.image(width * 0.22, height * 0.72, 'glow_amber');
    warmGlow.setDisplaySize(width * 0.75, height * 0.65);
    warmGlow.setAlpha(0.22);

    // Distant skyline layer 1
    const bg1 = this.add.graphics();
    bg1.fillStyle(0x071222, 0.9);
    let bx = 0;
    while (bx < width + 120) {
      const bw = 46 + Math.sin(bx * 0.13) * 24 + 28;
      const bh = 120 + Math.abs(Math.sin(bx * 0.017)) * (height * 0.42);
      bg1.fillRect(bx, height - bh - 40, bw, bh + 80);
      // Sparse warm/cyan windows
      for (let wy = height - bh - 12; wy < height - 100; wy += 24) {
        for (let wx = bx + 10; wx < bx + bw - 12; wx += 18) {
          if (Math.sin(wx * 12.98 + wy * 78.23) > 0.72) {
            bg1.fillStyle(
              Math.cos(wx * 3.1 + wy) > 0.45 ? 0xf5b864 : 0x4de0e8,
              0.32
            );
            bg1.fillRect(wx, wy, 4, 7);
            bg1.fillStyle(0x071222, 0.9);
          }
        }
      }
      bx += bw + 12;
    }

    // Mid skyline layer 2 + monorail silhouette
    const bg2 = this.add.graphics();
    bg2.fillStyle(0x0a172b, 1);
    bg2.fillRect(0, height * 0.63, width, 14);
    bx = 20;
    while (bx < width + 100) {
      const bw = 64 + Math.abs(Math.cos(bx * 0.05)) * 45;
      const bh = 80 + Math.abs(Math.cos(bx * 0.023 + 1.2)) * (height * 0.25);
      bg2.fillRect(bx, height - bh, bw, bh + 20);
      bx += bw + 34;
    }

    // Foreground ground terrace
    const groundY = height * 0.81;
    const ground = this.add.graphics();
    ground.fillStyle(0x07101e, 1);
    ground.fillRect(0, groundY, width, height - groundY);
    ground.fillStyle(0x284568, 0.8);
    ground.fillRect(0, groundY, width, 2);

    // Volumetric streetlamp on the right side
    const lampX = width * 0.73;
    const lampTopY = groundY - 210;
    const lampGfx = this.add.graphics();
    lampGfx.fillStyle(0x16263d, 1);
    lampGfx.fillRect(lampX - 3, lampTopY, 6, 210);
    lampGfx.fillRect(lampX - 24, lampTopY, 28, 5);
    lampGfx.fillStyle(0xfff0c4, 1);
    lampGfx.fillRect(lampX - 22, lampTopY + 5, 16, 4);

    const cone = this.add.image(lampX - 14, lampTopY + 120, 'light_cone');
    cone.setDisplaySize(210, 230);
    cone.setAlpha(0.55);

    // Reflective puddle highlight on terrace
    const puddle = this.add.graphics();
    puddle.fillStyle(0x4de0e8, 0.14);
    puddle.fillEllipse(lampX - 14, groundY + 18, 170, 14);

    // Subtle pulsing chrono ring around protagonist
    this.pulseRing = this.add.circle(lampX - 58, groundY - 36, 18, 0x4de0e8, 0);
    this.pulseRing.setStrokeStyle(1.6, 0x4de0e8, 0.55);

    // Protagonist idle silhouette standing under the lamp
    const hero = this.add.sprite(lampX - 58, groundY - 38, 'player_idle_0');
    hero.setScale(1.18);
    hero.play('vesper_idle');

    // Floating Signal Fragment shimmering in the distance
    const frag = this.add.image(width * 0.84, groundY - 125, 'signal_fragment');
    frag.setScale(0.95);
    if (!SaveManager.getSettings().reducedMotion) {
      this.tweens.add({
        targets: frag,
        y: frag.y - 14,
        alpha: { from: 0.85, to: 1 },
        duration: 2400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Floating suspended rain droplets (almost frozen in time at 02:17 AM!)
    const rainCount = Math.min(72, Math.floor(width / 18));
    for (let i = 0; i < rainCount; i++) {
      const sprite = this.add.image(
        Math.random() * width,
        Math.random() * height,
        'rain_drop'
      );
      const baseAlpha = 0.14 + Math.random() * 0.35;
      sprite.setAlpha(baseAlpha);
      sprite.setScale(0.7 + Math.random() * 0.65);
      this.rainDrops.push({
        sprite,
        speed: 14 + Math.random() * 26, // hauntingly slow suspended rain
        baseAlpha,
      });
    }

    // Drifting ambient dust motes
    this.dustGfx = this.add.graphics();
    for (let i = 0; i < 36; i++) {
      this.dust.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1 + Math.random() * 2.2,
        speedY: 4 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Ensure menu UI is shown cleanly
    GameBridge.emitScreen('menu');

    this.scale.on('resize', this.handleResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.handleResize, this);
    });
  }

  private handleResize(): void {
    if (this.scene.isActive('MenuScene')) {
      this.scene.restart();
    }
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    const { width, height } = this.scale;
    const reduced = SaveManager.getSettings().reducedMotion;

    this.ambientTimer += dt;

    // Slowly drifting rain droplets
    if (!reduced) {
      for (const drop of this.rainDrops) {
        drop.sprite.y += drop.speed * dt;
        drop.sprite.alpha =
          drop.baseAlpha * (0.75 + Math.sin(this.ambientTimer * 1.6 + drop.sprite.x) * 0.25);
        if (drop.sprite.y > height + 20) {
          drop.sprite.y = -20;
          drop.sprite.x = Math.random() * width;
        }
      }

      // Soft dust motes
      this.dustGfx.clear();
      for (const m of this.dust) {
        m.y -= m.speedY * dt;
        const driftX = Math.sin(this.ambientTimer * 0.8 + m.phase) * 14;
        if (m.y < -10) {
          m.y = height + 10;
          m.x = Math.random() * width;
        }
        this.dustGfx.fillStyle(0x7be9f2, 0.28 + Math.sin(this.ambientTimer + m.phase) * 0.14);
        this.dustGfx.fillCircle(m.x + driftX, m.y, m.r);
      }

      // Subtle repeating time-pulse ring
      const pulseProgress = (this.ambientTimer * 0.35) % 1;
      this.pulseRing.setRadius(18 + pulseProgress * 78);
      this.pulseRing.setStrokeStyle(1.4, 0x4de0e8, (1 - pulseProgress) * 0.42);
    }
  }
}
