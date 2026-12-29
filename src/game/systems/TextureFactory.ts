import Phaser from 'phaser';

/**
 * Generates crisp, high-resolution original procedural textures and spritesheets
 * for Vesper (the protagonist), Signal Fragments, Drones, Beacons, Glows, and UI props.
 * Drawn on offscreen canvases at high fidelity so zero primitive placeholders appear.
 */
export function buildProceduralTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('player_idle_0')) return;

  createPlayerFrames(scene);
  createFragmentTexture(scene);
  createDroneTexture(scene);
  createBeaconTextures(scene);
  createGlowTextures(scene);
  createRainTexture(scene);
  createParticleTextures(scene);
  createTerminalTexture(scene);
  createCheckpointTexture(scene);
}

interface Pose {
  legL: number; // hip angle rad
  legR: number;
  kneeL: number;
  kneeR: number;
  armL: number;
  armR: number;
  bobY: number;
  lean: number;
  scarfWave: number;
  cloakFlare: number;
  glowBoost?: number;
}

function drawPlayerPose(ctx: CanvasRenderingContext2D, pose: Pose, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  // Anchor feet near bottom center (feet bottom at y = h - 6)
  ctx.translate(w / 2, h - 26 + pose.bobY);
  ctx.rotate(pose.lean);

  // Subtle ambient rim glow behind protagonist
  const glow = ctx.createRadialGradient(0, -14, 2, 0, -14, 34);
  const alpha = pose.glowBoost ? 0.42 : 0.16;
  glow.addColorStop(0, `rgba(77, 224, 232, ${alpha})`);
  glow.addColorStop(1, 'rgba(77, 224, 232, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -14, 34, 0, Math.PI * 2);
  ctx.fill();

  // Flowing teal-lit scarf / signal ribbon behind body
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-4, -21);
  ctx.bezierCurveTo(
    -18,
    -19 + pose.scarfWave * 4,
    -26,
    -10 - pose.scarfWave * 5,
    -32 - pose.cloakFlare * 6,
    -14 + pose.scarfWave * 7
  );
  ctx.lineTo(-27 - pose.cloakFlare * 5, -9 + pose.scarfWave * 6);
  ctx.bezierCurveTo(
    -18,
    -6 - pose.scarfWave * 3,
    -12,
    -14 + pose.scarfWave * 2,
    -2,
    -16
  );
  ctx.closePath();
  const scarfGrad = ctx.createLinearGradient(-34, -20, 0, -10);
  scarfGrad.addColorStop(0, 'rgba(77, 224, 232, 0.92)');
  scarfGrad.addColorStop(0.55, '#19879c');
  scarfGrad.addColorStop(1, '#0e3c52');
  ctx.fillStyle = scarfGrad;
  ctx.fill();
  ctx.restore();

  // Back leg
  drawLeg(ctx, -2, 0, pose.legL, pose.kneeL, '#131f33', '#0b1422');
  // Front leg
  drawLeg(ctx, 2, 0, pose.legR, pose.kneeR, '#223654', '#16243b');

  // Back arm
  drawArm(ctx, -3, -17, pose.armL, '#182840');

  // Weather cloak / coat silhouette
  ctx.save();
  const coatGrad = ctx.createLinearGradient(-12, -24, 14, 10);
  coatGrad.addColorStop(0, '#2a4162');
  coatGrad.addColorStop(0.5, '#1a2a42');
  coatGrad.addColorStop(1, '#0c1524');
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.moveTo(-7, -21);
  ctx.lineTo(7, -21);
  ctx.lineTo(10 + pose.cloakFlare * 2, 6);
  ctx.lineTo(3, 8);
  ctx.lineTo(-1, 2);
  ctx.lineTo(-12 - pose.cloakFlare * 6, 9);
  ctx.closePath();
  ctx.fill();

  // Coat cyan trim along edge
  ctx.strokeStyle = 'rgba(77, 224, 232, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(7, -20);
  ctx.lineTo(9.5 + pose.cloakFlare * 2, 5.5);
  ctx.stroke();

  // Backpack / chrono capacitor unit
  ctx.fillStyle = '#0f1c2e';
  ctx.fillRect(-13, -18, 7, 13);
  ctx.fillStyle = pose.glowBoost ? '#9af7ff' : '#4de0e8';
  ctx.fillRect(-12, -15, 2.5, 7);
  // Warm amber core dot
  ctx.fillStyle = '#f5b864';
  ctx.beginPath();
  ctx.arc(-9.5, -15, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Front arm
  drawArm(ctx, 4, -17, pose.armR, '#2c4669');

  // Hooded head + stylized visor
  ctx.save();
  ctx.translate(1, -29);
  // Hood back
  const hoodGrad = ctx.createLinearGradient(-9, -11, 10, 8);
  hoodGrad.addColorStop(0, '#324d73');
  hoodGrad.addColorStop(1, '#121f33');
  ctx.fillStyle = hoodGrad;
  ctx.beginPath();
  ctx.arc(0, -1, 10.5, 0, Math.PI * 2);
  ctx.fill();
  // Dark interior face cavity
  ctx.fillStyle = '#08101c';
  ctx.beginPath();
  ctx.ellipse(3.5, 0, 5.8, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Glowing visor eye slit
  ctx.fillStyle = '#aef7ff';
  ctx.shadowColor = '#4de0e8';
  ctx.shadowBlur = pose.glowBoost ? 14 : 8;
  ctx.beginPath();
  ctx.roundRect(1.5, -2.5, 6.6, 3.2, 1.5);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Rim highlight on top of hood
  ctx.strokeStyle = 'rgba(130, 232, 240, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -1, 10.2, Math.PI * 1.15, Math.PI * 1.88);
  ctx.stroke();
  ctx.restore();

  // Chrono energy ring around waist when shifting
  if (pose.glowBoost) {
    ctx.strokeStyle = 'rgba(77, 224, 232, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -10, 24, 10, -0.15, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  hipAngle: number,
  kneeAngle: number,
  color: string,
  bootColor: string
): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(hipAngle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-3.2, -1, 6.4, 11.5, 2.5);
  ctx.fill();
  ctx.translate(0, 10);
  ctx.rotate(kneeAngle);
  ctx.fillStyle = bootColor;
  ctx.beginPath();
  ctx.roundRect(-3, -1, 6, 11.5, 2);
  ctx.fill();
  // Boot toe highlight
  ctx.fillStyle = '#334e73';
  ctx.fillRect(-1, 8.5, 5.5, 2.8);
  ctx.restore();
}

function drawArm(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  angle: number,
  color: string
): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-2.6, 0, 5.2, 13, 2.5);
  ctx.fill();
  ctx.fillStyle = '#4de0e8';
  ctx.fillRect(-1.5, 10.5, 3, 2);
  ctx.restore();
}

function createPlayerFrames(scene: Phaser.Scene): void {
  const w = 96;
  const h = 96;

  const make = (key: string, pose: Pose) => {
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) return;
    drawPlayerPose(tex.getContext(), pose, w, h);
    tex.refresh();
  };

  // Idle (4 subtle breathing frames)
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * Math.PI * 2;
    make(`player_idle_${i}`, {
      legL: -0.05,
      legR: 0.08,
      kneeL: 0.02,
      kneeR: 0.02,
      armL: 0.14 + Math.sin(t) * 0.04,
      armR: -0.08 - Math.sin(t) * 0.04,
      bobY: Math.sin(t) * 1.4,
      lean: 0.02,
      scarfWave: Math.sin(t + 0.6),
      cloakFlare: 0.1 + Math.sin(t) * 0.08,
    });
  }

  // Run cycle (6 dynamic stride frames)
  const runAngles = [0.58, 0.25, -0.35, -0.62, -0.22, 0.36];
  for (let i = 0; i < 6; i++) {
    const phase = (i / 6) * Math.PI * 2;
    const legR = runAngles[i];
    const legL = runAngles[(i + 3) % 6];
    make(`player_run_${i}`, {
      legL,
      legR,
      kneeL: legL < 0 ? 0.55 : 0.12,
      kneeR: legR < 0 ? 0.55 : 0.12,
      armL: -legL * 0.72,
      armR: -legR * 0.72,
      bobY: Math.abs(Math.sin(phase)) * -3.5,
      lean: 0.17,
      scarfWave: Math.sin(phase * 1.5),
      cloakFlare: 0.85 + Math.sin(phase) * 0.2,
    });
  }

  // Jump
  make('player_jump', {
    legL: 0.32,
    legR: -0.46,
    kneeL: 0.6,
    kneeR: 0.28,
    armL: -0.55,
    armR: -0.85,
    bobY: -2,
    lean: 0.1,
    scarfWave: 0.8,
    cloakFlare: 0.9,
  });

  // Fall
  make('player_fall', {
    legL: -0.28,
    legR: 0.24,
    kneeL: 0.25,
    kneeR: 0.45,
    armL: -1.1,
    armR: -0.7,
    bobY: -1,
    lean: -0.04,
    scarfWave: -0.9,
    cloakFlare: 1.25,
  });

  // Land squash
  make('player_land', {
    legL: -0.35,
    legR: 0.35,
    kneeL: 0.55,
    kneeR: 0.55,
    armL: 0.45,
    armR: -0.35,
    bobY: 4,
    lean: 0.12,
    scarfWave: 0.2,
    cloakFlare: 1.1,
  });

  // Chrono shift pose
  make('player_shift', {
    legL: -0.18,
    legR: 0.18,
    kneeL: 0.18,
    kneeR: 0.15,
    armL: -0.5,
    armR: -1.15,
    bobY: -2,
    lean: 0.08,
    scarfWave: 1.0,
    cloakFlare: 1.35,
    glowBoost: 1,
  });

  // Register Phaser animations
  scene.anims.create({
    key: 'vesper_idle',
    frames: [0, 1, 2, 3].map((i) => ({ key: `player_idle_${i}` })),
    frameRate: 5,
    repeat: -1,
  });
  scene.anims.create({
    key: 'vesper_run',
    frames: [0, 1, 2, 3, 4, 5].map((i) => ({ key: `player_run_${i}` })),
    frameRate: 12,
    repeat: -1,
  });
}

function createFragmentTexture(scene: Phaser.Scene): void {
  const s = 72;
  const tex = scene.textures.createCanvas('signal_fragment', s, s);
  if (!tex) return;
  const ctx = tex.getContext();
  const c = s / 2;

  // Outer halo
  const halo = ctx.createRadialGradient(c, c, 3, c, c, 34);
  halo.addColorStop(0, 'rgba(245, 184, 100, 0.9)');
  halo.addColorStop(0.32, 'rgba(77, 224, 232, 0.5)');
  halo.addColorStop(0.7, 'rgba(77, 224, 232, 0.12)');
  halo.addColorStop(1, 'rgba(77, 224, 232, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(c, c, 34, 0, Math.PI * 2);
  ctx.fill();

  // Orbit ring
  ctx.strokeStyle = 'rgba(77, 224, 232, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(c, c, 21, 9, -0.45, 0, Math.PI * 2);
  ctx.stroke();

  // Crystal diamond core
  ctx.save();
  ctx.translate(c, c);
  const bodyGrad = ctx.createLinearGradient(0, -18, 0, 18);
  bodyGrad.addColorStop(0, '#fff3d6');
  bodyGrad.addColorStop(0.45, '#f5b864');
  bodyGrad.addColorStop(1, '#4de0e8');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(12, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(-12, 0);
  ctx.closePath();
  ctx.fill();

  // Facet highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(5, -1);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, -1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  tex.refresh();
}

function createDroneTexture(scene: Phaser.Scene): void {
  const w = 64;
  const h = 44;
  const tex = scene.textures.createCanvas('arc_drone', w, h);
  if (!tex) return;
  const ctx = tex.getContext();

  // Thruster / scanner glow
  const g = ctx.createRadialGradient(w / 2, h / 2 + 4, 2, w / 2, h / 2 + 4, 24);
  g.addColorStop(0, 'rgba(239, 91, 108, 0.65)');
  g.addColorStop(1, 'rgba(239, 91, 108, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Chassis wings
  ctx.fillStyle = '#182436';
  ctx.strokeStyle = '#3b5375';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(8, 22);
  ctx.lineTo(22, 12);
  ctx.lineTo(42, 12);
  ctx.lineTo(56, 22);
  ctx.lineTo(44, 30);
  ctx.lineTo(20, 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Red/coral core eye
  ctx.fillStyle = '#ef5b6c';
  ctx.beginPath();
  ctx.arc(w / 2, 22, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd6dc';
  ctx.beginPath();
  ctx.arc(w / 2 - 1.5, 20.5, 2, 0, Math.PI * 2);
  ctx.fill();

  tex.refresh();
}

function createBeaconTextures(scene: Phaser.Scene): void {
  for (const unlocked of [false, true]) {
    const w = 96;
    const h = 136;
    const key = unlocked ? 'beacon_unlocked' : 'beacon_locked';
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) continue;
    const ctx = tex.getContext();
    const cx = w / 2;

    if (unlocked) {
      const beam = ctx.createLinearGradient(0, 0, 0, h);
      beam.addColorStop(0, 'rgba(77, 224, 232, 0)');
      beam.addColorStop(0.5, 'rgba(77, 224, 232, 0.25)');
      beam.addColorStop(1, 'rgba(245, 184, 100, 0.5)');
      ctx.fillStyle = beam;
      ctx.fillRect(cx - 26, 0, 52, h - 10);
    }

    // Pedestal base
    ctx.fillStyle = '#152236';
    ctx.beginPath();
    ctx.roundRect(cx - 26, h - 18, 52, 16, 4);
    ctx.fill();
    ctx.fillStyle = unlocked ? '#4de0e8' : '#3d5170';
    ctx.fillRect(cx - 22, h - 17, 44, 3);

    // Arch pylons
    ctx.fillStyle = '#1e304a';
    ctx.fillRect(cx - 20, 32, 7, h - 48);
    ctx.fillRect(cx + 13, 32, 7, h - 48);

    // Top halo arch
    ctx.strokeStyle = unlocked ? '#4de0e8' : '#3f5678';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, 36, 17, Math.PI, 0);
    ctx.stroke();

    // Inner core diamond
    ctx.fillStyle = unlocked ? '#f5b864' : '#263854';
    ctx.beginPath();
    ctx.moveTo(cx, 48);
    ctx.lineTo(cx + 10, 68);
    ctx.lineTo(cx, 88);
    ctx.lineTo(cx - 10, 68);
    ctx.closePath();
    ctx.fill();

    if (unlocked) {
      ctx.strokeStyle = 'rgba(255, 228, 170, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    tex.refresh();
  }
}

function createTerminalTexture(scene: Phaser.Scene): void {
  const w = 40;
  const h = 56;
  const tex = scene.textures.createCanvas('lore_terminal', w, h);
  if (!tex) return;
  const ctx = tex.getContext();

  // Stand
  ctx.fillStyle = '#162438';
  ctx.fillRect(16, 26, 8, 28);
  ctx.fillRect(10, 50, 20, 4);

  // Screen frame
  ctx.fillStyle = '#243854';
  ctx.beginPath();
  ctx.roundRect(6, 8, 28, 20, 3);
  ctx.fill();

  // Screen glow
  ctx.fillStyle = '#4de0e8';
  ctx.fillRect(9, 11, 22, 14);
  ctx.fillStyle = '#082032';
  ctx.fillRect(11, 14, 14, 2);
  ctx.fillRect(11, 18, 18, 2);
  ctx.fillRect(11, 22, 10, 2);

  tex.refresh();
}

function createCheckpointTexture(scene: Phaser.Scene): void {
  for (const active of [false, true]) {
    const w = 36;
    const h = 68;
    const tex = scene.textures.createCanvas(active ? 'checkpoint_on' : 'checkpoint_off', w, h);
    if (!tex) continue;
    const ctx = tex.getContext();
    const cx = w / 2;

    if (active) {
      const g = ctx.createRadialGradient(cx, 20, 2, cx, 20, 18);
      g.addColorStop(0, 'rgba(77, 224, 232, 0.75)');
      g.addColorStop(1, 'rgba(77, 224, 232, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, 20, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#1a2c44';
    ctx.fillRect(cx - 2.5, 22, 5, 42);
    ctx.fillRect(cx - 10, 62, 20, 4);

    ctx.fillStyle = active ? '#4de0e8' : '#3a4f6e';
    ctx.beginPath();
    ctx.arc(cx, 18, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = active ? '#e9fdff' : '#1c2b40';
    ctx.beginPath();
    ctx.arc(cx, 18, 3, 0, Math.PI * 2);
    ctx.fill();

    tex.refresh();
  }
}

function createGlowTextures(scene: Phaser.Scene): void {
  const s = 128;
  const makeGlow = (key: string, r: number, g: number, b: number, maxAlpha: number) => {
    const tex = scene.textures.createCanvas(key, s, s);
    if (!tex) return;
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${maxAlpha})`);
    grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${maxAlpha * 0.35})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    tex.refresh();
  };

  makeGlow('glow_cyan', 77, 224, 232, 0.55);
  makeGlow('glow_amber', 245, 184, 100, 0.55);
  makeGlow('glow_red', 239, 91, 108, 0.5);

  // Volumetric cone texture
  const cw = 180;
  const ch = 260;
  const coneTex = scene.textures.createCanvas('light_cone', cw, ch);
  if (coneTex) {
    const ctx = coneTex.getContext();
    const grad = ctx.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, 'rgba(130, 228, 240, 0.24)');
    grad.addColorStop(0.7, 'rgba(77, 224, 232, 0.05)');
    grad.addColorStop(1, 'rgba(77, 224, 232, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cw / 2 - 12, 0);
    ctx.lineTo(cw / 2 + 12, 0);
    ctx.lineTo(cw - 8, ch);
    ctx.lineTo(8, ch);
    ctx.closePath();
    ctx.fill();
    coneTex.refresh();
  }
}

function createRainTexture(scene: Phaser.Scene): void {
  const tex = scene.textures.createCanvas('rain_drop', 3, 24);
  if (!tex) return;
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, 24);
  grad.addColorStop(0, 'rgba(160, 235, 245, 0)');
  grad.addColorStop(0.8, 'rgba(160, 235, 245, 0.55)');
  grad.addColorStop(1, 'rgba(220, 250, 255, 0.85)');
  ctx.fillStyle = grad;
  ctx.fillRect(0.8, 0, 1.4, 24);
  tex.refresh();
}

function createParticleTextures(scene: Phaser.Scene): void {
  const tex = scene.textures.createCanvas('dust_mote', 12, 12);
  if (!tex) return;
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(6, 6, 0, 6, 6, 6);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.5, 'rgba(130, 230, 240, 0.45)');
  g.addColorStop(1, 'rgba(130, 230, 240, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 12, 12);
  tex.refresh();
}
