import {
  Color3,
  Color4,
  ColorCurves,
  DefaultRenderingPipeline,
  Engine,
  ImageProcessingConfiguration,
  Scene,
  Vector3,
} from '@babylonjs/core';
import {
  FRAGMENTS_PER_SECTOR,
  TOTAL_FRAGMENTS,
} from '../game/constants';
import { getFragmentRecord, TOTAL_ECHOES } from '../game/data/narrative';
import { AudioManager } from '../game/systems/AudioManager';
import { getEndingDefinition } from '../game/systems/EndingSystem';
import { GameBridge } from '../game/systems/GameBridge';
import { SaveManager } from '../game/systems/SaveManager';
import { TimeShiftSystem } from '../game/systems/TimeShiftSystem';
import type { EndingId, GraphicsQuality, SectorId } from '../game/types';
import { EnvironmentSystem } from './EnvironmentSystem';
import { PBRMaterialLibrary } from './PBRMaterialLibrary';
import { QUALITY_PRESETS } from './QualityConfig';
import { Rain3DSystem } from './Rain3DSystem';
import { buildSector3D, type BuiltSector3D } from './SectorBuilder3D';
import { ThirdPersonCamera } from './ThirdPersonCamera';
import { VesperCharacter3D, type VesperAnimState } from './VesperCharacter3D';
import { VolumetricFogPipeline } from './VolumetricFogPipeline';

const GRAVITY_3D = -22.5;
const MOVE_SPEED_3D = 7.4;
const JUMP_VEL_3D = 9.8;
const PLAYER_RADIUS = 0.42;
const PLAYER_HEIGHT = 1.85;

/**
 * Primary real-time 3D game engine controller powered by Babylon.js 9.x (WebGL2).
 * Integrates genuine RawCubeTexture IBL + atmospheric GLSL sky dome, packed ORM
 * PBR materials, thin-instanced architecture, dynamic planar MirrorTexture reflections,
 * HDR bloom + ACES filmic tone mapping + color grading, custom GLSL depth-aware
 * ray-marched volumetric fog, real 3D rain with ground-aware ripples, articulated
 * 3D Vesper rig, and third-person orbit camera.
 */
export class Game3DController {
  private canvas: HTMLCanvasElement;
  private engine: Engine;
  private scene: Scene;
  private envSystem!: EnvironmentSystem;
  private mats!: PBRMaterialLibrary;
  private cameraCtrl!: ThirdPersonCamera;
  private vesper!: VesperCharacter3D;
  private rain!: Rain3DSystem;
  private fogPipeline!: VolumetricFogPipeline;
  private renderPipeline!: DefaultRenderingPipeline;
  private sector!: BuiltSector3D;

  private chrono = new TimeShiftSystem();
  private quality: GraphicsQuality = SaveManager.getSettings().graphicsQuality;

  // Player 3D physics state
  private playerPos = new Vector3(0, 0.2, -3);
  private playerVel = new Vector3(0, 0, 0);
  private playerYaw = 0;
  private isGrounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private landingSquash = 0;
  private invulnTimer = 0;
  private damageFlash = 0;
  private respawnPos = new Vector3(0, 0.2, -3);
  private stepTimer = 0;

  // Reusable scratch objects (zero per-frame allocations)
  private readonly tmpVecA = new Vector3();
  private readonly tmpVecB = new Vector3();
  private readonly colCyan = new Color3(0.28, 0.92, 1.0);
  private readonly colRed = new Color3(1.0, 0.22, 0.34);
  private readonly colAmber = new Color3(1.0, 0.68, 0.25);

  // Input state
  private keys = new Set<string>();
  private jumpQueued = false;
  private shiftQueued = false;
  private interactQueued = false;

  // Stored listeners for deterministic cleanup
  private onKeyDownHandler!: (e: KeyboardEvent) => void;
  private onKeyUpHandler!: (e: KeyboardEvent) => void;
  private onDblClickHandler!: () => void;
  private onResizeHandler!: () => void;

  // Session state
  private mode: 'menu' | 'playing' | 'paused' | 'cinematic' = 'menu';
  private sectorId: SectorId = 1;
  private totalRunTimeMs = 0;
  private sectorElapsedMs = 0;
  private elapsed = 0;
  private lastHudPush = 0;
  private lastSaveSync = 0;
  private activeLore: { title: string; message: string; timer: number } | null = null;
  private statusBanner: { text: string; timer: number } | null = null;
  private exitUnlocked = false;
  private clockText = '02:17';
  private cinematicTimer = 0;
  private cinematicStage = 0;
  private activeEndingId: EndingId = 'awakening';
  private cinematicRainMult = 1.8;

  constructor(container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'afterlight-3d-canvas';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.canvas.style.outline = 'none';
    container.innerHTML = '';
    container.appendChild(this.canvas);

    this.engine = new Engine(this.canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
      powerPreference: 'high-performance',
    });

    const preset = QUALITY_PRESETS[this.quality];
    this.engine.setHardwareScalingLevel(preset.hardwareScaling);

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.014, 0.028, 0.064, 1.0);
    // VolumetricFogPipeline is our single intentional fog model (no EXP2 muddying!)
    this.scene.fogMode = Scene.FOGMODE_NONE;

    // Initialize modular 3D subsystems
    this.envSystem = new EnvironmentSystem(this.scene);
    this.mats = new PBRMaterialLibrary(this.scene, preset.pbrTexSize);
    this.cameraCtrl = new ThirdPersonCamera(this.scene, this.canvas);
    this.vesper = new VesperCharacter3D(this.scene, this.mats);
    this.rain = new Rain3DSystem(this.scene, preset.rainCount, preset.splashCount);

    // Depth-aware GLSL ray-marched volumetric fog post-process
    this.fogPipeline = new VolumetricFogPipeline(
      this.scene,
      this.cameraCtrl.camera,
      preset.fogSamples,
      preset.fogScale
    );

    // HDR post-processing (single source of truth for bloom, ACES, grading, vignette & grain)
    this.setupHDRPostProcessing();

    // Load Sector 01 immediately for live animated 3D Main Menu
    this.loadSector(1, false);
    this.mode = 'menu';
    this.cameraCtrl.setMode('menu');
    GameBridge.emitScreen('menu');

    this.bindEvents();
    this.wireBridge();

    let lastMs = performance.now();
    this.engine.runRenderLoop(() => {
      const now = performance.now();
      const dt = Math.min((now - lastMs) / 1000, 0.05);
      lastMs = now;
      this.tick(dt);
      this.scene.render();
    });

    this.onResizeHandler = () => this.engine.resize();
    window.addEventListener('resize', this.onResizeHandler);
  }

  private setupHDRPostProcessing(): void {
    const preset = QUALITY_PRESETS[this.quality];
    this.renderPipeline = new DefaultRenderingPipeline(
      'AfterlightHDRPipeline',
      true, // HDR floating-point render targets!
      this.scene,
      [this.cameraCtrl.camera]
    );

    // Real HDR Emissive Bloom
    this.renderPipeline.bloomEnabled = preset.bloomEnabled;
    this.renderPipeline.bloomThreshold = 0.78;
    this.renderPipeline.bloomWeight = preset.bloomWeight;
    this.renderPipeline.bloomKernel = preset.bloomKernel;
    this.renderPipeline.bloomScale = 0.55;

    // Cinematic anti-aliasing & sharpening
    this.renderPipeline.fxaaEnabled = preset.fxaaEnabled;
    this.renderPipeline.sharpenEnabled = preset.sharpenEnabled;
    this.renderPipeline.sharpen.edgeAmount = 0.14;

    // Subtle film grain
    this.renderPipeline.grainEnabled = preset.grainIntensity > 0;
    this.renderPipeline.grain.intensity = preset.grainIntensity;
    this.renderPipeline.grain.animated = true;

    // ACES Filmic Tone Mapping + Color Grading + Vignette (single source of truth!)
    const ip = this.renderPipeline.imageProcessing;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.22;
    ip.contrast = 1.12;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.75;
    ip.vignetteColor = new Color4(0.015, 0.032, 0.062, 1);

    // Custom ColorCurves: deep navy shadows, cool teal midtones, warm amber highlights
    const curves = new ColorCurves();
    curves.globalSaturation = -4;
    curves.shadowsHue = 215;
    curves.shadowsDensity = 24;
    curves.shadowsSaturation = 20;
    curves.midtonesHue = 198;
    curves.midtonesDensity = 10;
    curves.midtonesSaturation = 8;
    curves.highlightsHue = 38;
    curves.highlightsDensity = 14;
    curves.highlightsSaturation = 16;
    ip.colorCurvesEnabled = true;
    ip.colorCurves = curves;
  }

  public applyGraphicsQuality(quality: GraphicsQuality): void {
    if (quality === this.quality) return;
    const prevPreset = QUALITY_PRESETS[this.quality];
    this.quality = quality;
    const preset = QUALITY_PRESETS[quality];
    this.engine.setHardwareScalingLevel(preset.hardwareScaling);
    this.renderPipeline.bloomEnabled = preset.bloomEnabled;
    this.renderPipeline.bloomWeight = preset.bloomWeight;
    this.renderPipeline.bloomKernel = preset.bloomKernel;
    this.renderPipeline.fxaaEnabled = preset.fxaaEnabled;
    this.renderPipeline.sharpenEnabled = preset.sharpenEnabled;
    this.renderPipeline.grainEnabled = preset.grainIntensity > 0;
    this.renderPipeline.grain.intensity = preset.grainIntensity;

    // Rebuild volumetric fog when scale changes
    if (prevPreset.fogScale !== preset.fogScale) {
      this.fogPipeline.dispose();
      this.fogPipeline = new VolumetricFogPipeline(
        this.scene,
        this.cameraCtrl.camera,
        preset.fogSamples,
        preset.fogScale
      );
    } else {
      this.fogPipeline.setSamples(preset.fogSamples);
    }

    // Rebuild PBR material library when texture resolution changes
    if (prevPreset.pbrTexSize !== preset.pbrTexSize) {
      this.mats.dispose();
      this.mats = new PBRMaterialLibrary(this.scene, preset.pbrTexSize);
      this.vesper.dispose();
      this.vesper = new VesperCharacter3D(this.scene, this.mats);
    }

    this.rain.dispose();
    this.rain = new Rain3DSystem(this.scene, preset.rainCount, preset.splashCount);
    this.loadSector(this.sectorId, false);
  }

  private loadSector(sectorId: SectorId, freshRun: boolean): void {
    if (this.sector) {
      this.sector.dispose();
    }
    this.sectorId = sectorId;
    this.chrono.reset();
    this.exitUnlocked = false;
    this.clockText = '02:17';
    this.cinematicTimer = 0;
    this.cinematicStage = 0;
    this.activeLore = null;
    this.statusBanner = null;
    this.invulnTimer = 0;
    this.damageFlash = 0;
    this.sectorElapsedMs = 0;
    if (freshRun) this.totalRunTimeMs = 0;

    const save = SaveManager.getSave();
    const preset = QUALITY_PRESETS[this.quality];

    // Apply genuine HDR IBL environment cubemap + matching atmospheric sky dome!
    this.envSystem.applySector(sectorId);

    this.sector = buildSector3D(
      this.scene,
      sectorId,
      this.mats,
      preset.reflectionSize,
      preset.reflectionRefreshRate,
      preset.shadowMapSize,
      save.collectedFragments,
      this.vesper.meshesForShadow
    );

    // Attach Vesper to live shadow generator
    for (const m of this.vesper.meshesForShadow) {
      this.sector.shadowGenerator.addShadowCaster(m);
    }

    // Configure depth-aware Volumetric Fog pipeline for this sector
    this.fogPipeline.configure({
      ...this.sector.fogConfig,
      lights: this.sector.fogLights,
    });

    // Configure real 3D rain volume with ground-aware puddle ripple surfaces!
    this.rain.configure(
      this.sector.sectorId === 2 ? -0.32 : 0.0,
      this.sector.rainIntensity,
      this.sector.rippleSurfaces
    );

    // Place player at spawn or saved checkpoint
    this.respawnPos.copyFrom(this.sector.spawn);
    if (!freshRun && save.checkpointId && save.currentSector === sectorId) {
      const cp = this.sector.checkpoints.find((c) => c.id === save.checkpointId);
      if (cp) {
        cp.activated = true;
        cp.orbMat.emissiveColor.set(0.32, 0.95, 1.0);
        cp.orbMat.emissiveIntensity = 3.2;
        this.respawnPos.copyFrom(cp.pos);
        this.respawnPos.y += 0.25;
      }
    }

    this.playerPos.copyFrom(this.respawnPos);
    this.playerVel.set(0, 0, 0);
    this.vesper.root.position.copyFrom(this.playerPos);
    this.cameraCtrl.snapToTarget(this.playerPos, 0);

    AudioManager.setSectorAmbience(sectorId);
    this.checkExitUnlock(true);
    this.syncPhaseMaterials();
    this.pushHud(true);
  }

  private bindEvents(): void {
    this.onKeyDownHandler = (e: KeyboardEvent) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (this.mode === 'playing') e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        const keyLower = e.key?.toLowerCase();
        if (e.code === 'Space' || e.key === ' ') this.jumpQueued = true;
        if (
          e.code === 'ShiftLeft' ||
          e.code === 'ShiftRight' ||
          e.code === 'KeyQ' ||
          e.code === 'KeyK' ||
          keyLower === 'q' ||
          keyLower === 'k' ||
          e.key === 'Shift'
        ) {
          this.shiftQueued = true;
        }
        if (e.code === 'KeyE' || keyLower === 'e') this.interactQueued = true;
        if (e.code === 'Escape' || e.key === 'Escape' || e.code === 'KeyP' || keyLower === 'p') {
          if (this.mode === 'playing') this.setPaused(true);
          else if (this.mode === 'paused') this.setPaused(false);
        }
      }
      this.keys.add(e.code);
    };

    this.onKeyUpHandler = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.onDblClickHandler = () => {
      if (this.mode === 'playing' && this.canvas.requestPointerLock) {
        try {
          this.canvas.requestPointerLock();
        } catch {
          // Ignore if unavailable
        }
      }
    };

    window.addEventListener('keydown', this.onKeyDownHandler);
    window.addEventListener('keyup', this.onKeyUpHandler);
    this.canvas.addEventListener('dblclick', this.onDblClickHandler);
  }

  private wireBridge(): void {
    GameBridge.startNewGame = () => {
      AudioManager.unlock();
      AudioManager.playMenuClick();
      SaveManager.startNewGame();
      this.loadSector(1, true);
      this.mode = 'playing';
      this.cameraCtrl.setMode('gameplay');
      GameBridge.emitScreen('hud');
      GameBridge.emitSectorTransition(
        this.sector.code,
        this.sector.title,
        this.sector.subtitle
      );
    };

    GameBridge.continueGame = () => {
      AudioManager.unlock();
      AudioManager.playMenuClick();
      const save = SaveManager.getSave();
      this.totalRunTimeMs = save.activeRunTimeMs;
      this.loadSector(save.currentSector, false);
      this.mode = 'playing';
      this.cameraCtrl.setMode('gameplay');
      GameBridge.emitScreen('hud');
      GameBridge.emitSectorTransition(
        this.sector.code,
        this.sector.title,
        this.sector.subtitle
      );
    };

    GameBridge.selectSector = (sectorId: SectorId) => {
      AudioManager.unlock();
      AudioManager.playMenuClick();
      SaveManager.setCurrentSector(sectorId, null);
      this.loadSector(sectorId, false);
      this.mode = 'playing';
      this.cameraCtrl.setMode('gameplay');
      GameBridge.emitScreen('hud');
      GameBridge.emitSectorTransition(
        this.sector.code,
        this.sector.title,
        this.sector.subtitle
      );
    };

    GameBridge.resumeGame = () => {
      AudioManager.playMenuClick();
      this.setPaused(false);
    };

    GameBridge.pauseGame = () => {
      AudioManager.playMenuClick();
      this.setPaused(true);
    };

    GameBridge.restartCheckpoint = () => {
      AudioManager.playMenuClick();
      this.setPaused(false);
      this.chrono.reset();
      this.syncPhaseMaterials();
      this.playerPos.copyFrom(this.respawnPos);
      this.playerVel.set(0, 0, 0);
      this.invulnTimer = 0.8;
      this.pushHud(true);
    };

    GameBridge.restartSector = () => {
      AudioManager.playMenuClick();
      SaveManager.setCurrentSector(this.sectorId, null);
      this.loadSector(this.sectorId, false);
      this.mode = 'playing';
      this.cameraCtrl.setMode('gameplay');
      GameBridge.emitScreen('hud');
    };

    GameBridge.returnToMenu = () => {
      AudioManager.playMenuClick();
      this.chrono.forceOff();
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
      this.mode = 'menu';
      this.cameraCtrl.setMode('menu');
      GameBridge.emitScreen('menu');
    };

    GameBridge.triggerChrono = () => {
      AudioManager.unlock();
      this.shiftQueued = true;
    };

    GameBridge.triggerInteract = () => {
      AudioManager.unlock();
      this.interactQueued = true;
    };

    GameBridge.chooseEnding = (endingId: EndingId) => {
      AudioManager.unlock();
      AudioManager.playCinematicFinale();
      this.activeEndingId = endingId;
      const def = getEndingDefinition(endingId);
      this.cinematicRainMult = def.rainSpeedMult;
      this.mode = 'cinematic';
      this.cinematicTimer = 0;
      this.cinematicStage = 0;
      this.cameraCtrl.setMode('cinematic');
      GameBridge.emitScreen('cinematic');
      GameBridge.emitCinematicSubtitle(def.captions[0] ?? 'The signal settles.');
    };

    GameBridge.onGraphicsQualityChange = (q: GraphicsQuality) => {
      this.applyGraphicsQuality(q);
    };

    GameBridge.onTouchCameraDelta = (dx: number, dy: number) => {
      this.cameraCtrl.addTouchOrbit(dx, dy);
    };
  }

  private setPaused(paused: boolean): void {
    if (paused) {
      this.mode = 'paused';
      this.chrono.forceOff();
      this.syncPhaseMaterials();
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
      GameBridge.emitScreen('pause');
    } else {
      this.mode = 'playing';
      GameBridge.emitScreen('hud');
    }
  }

  private syncPhaseMaterials(): void {
    const active = this.chrono.active;
    for (const c of this.sector.colliders) {
      if (c.kind === 'phase') {
        c.enabled = active;
        c.mesh.material = active ? this.mats.phaseBridgeActive : this.mats.phaseBridgeGhost;
      }
    }
  }

  private tick(dt: number): void {
    this.elapsed += dt;
    const settings = SaveManager.getSettings();
    this.cameraCtrl.setSensitivity(settings.controlSensitivity);

    // Animate water/puddle normal map distortion for dynamic planar reflections!
    const normSpeed = this.chrono.active ? 0.012 : 0.14;
    this.mats.waterNormalTex.uOffset += dt * normSpeed;
    this.mats.waterNormalTex.vOffset += dt * normSpeed * 0.7;

    // Update real 3D rain volume & puddle ripples
    this.rain.update(
      dt,
      this.playerPos,
      this.chrono.active,
      this.mode === 'cinematic' ? this.cinematicRainMult : 1.0
    );

    // Update custom GLSL depth-aware ray-marched volumetric fog & atmospheric sky dome
    this.fogPipeline.update(dt, this.chrono.active);
    this.envSystem.update(dt, this.chrono.active);

    // Slowly rotate crystals, reactor rings, and relay arches (freezes during Chrono Shift!)
    if (!this.chrono.active) {
      for (const rp of this.sector.rotatingProps) {
        rp.node.rotation[rp.axis] += rp.speed * dt;
      }
    }

    if (this.mode === 'menu') {
      this.vesper.update(dt, 'idle', 0.35, 0, false);
      this.cameraCtrl.update(dt, this.playerPos, false, false);
      return;
    }

    if (this.mode === 'paused') {
      return;
    }

    if (this.mode === 'cinematic') {
      this.updateCinematic(dt);
      this.vesper.update(dt, 'shift', this.playerYaw, 0, true);
      this.cameraCtrl.update(dt, this.sector.exitPos, false, false);
      return;
    }

    // Active 3D Gameplay Simulation
    this.totalRunTimeMs += dt * 1000;
    this.sectorElapsedMs += dt * 1000;

    if (this.elapsed - this.lastSaveSync > 2.5) {
      this.lastSaveSync = this.elapsed;
      SaveManager.setActiveRunTime(this.totalRunTimeMs);
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    if (this.landingSquash > 0) this.landingSquash = Math.max(0, this.landingSquash - dt);
    if (this.activeLore) {
      this.activeLore.timer -= dt;
      if (this.activeLore.timer <= 0) this.activeLore = null;
    }
    if (this.statusBanner) {
      this.statusBanner.timer -= dt;
      if (this.statusBanner.timer <= 0) this.statusBanner = null;
    }

    // Chrono Shift toggle
    const virtual = GameBridge.consumeVirtualPresses();
    if (this.shiftQueued || virtual.shift) {
      this.shiftQueued = false;
      const res = this.chrono.toggle();
      if (res.changed) {
        this.syncPhaseMaterials();
        if (settings.screenShake && !settings.reducedMotion) {
          this.cameraCtrl.triggerShake(0.14, 0.16);
        }
        this.pushHud(true);
      }
    }

    if (this.chrono.update(dt)) {
      this.syncPhaseMaterials();
    }

    // Update moving platforms & hazards (frozen during Chrono Shift!)
    this.updateMovingPlatforms(dt);
    this.updateHazards(dt);

    // Update 3D player movement & swept collision
    this.updatePlayer3D(dt, virtual.jump);

    // Interaction
    if (this.interactQueued || virtual.interact) {
      this.interactQueued = false;
      this.handleInteraction();
    }

    // Check pickups, checkpoints, hazards & water fall
    this.checkFragments();
    this.checkCheckpoints();
    this.checkHazardCollisions();

    if (this.playerPos.y < this.sector.waterY - 0.5) {
      this.damageAndRespawn();
    }

    // Update camera
    this.cameraCtrl.update(
      dt,
      this.playerPos,
      this.chrono.active,
      settings.screenShake && !settings.reducedMotion
    );

    // Push HUD snapshot (~20 Hz)
    if (this.elapsed - this.lastHudPush > 0.05) {
      this.pushHud(false);
    }
  }

  private updateMovingPlatforms(dt: number): void {
    const frozen = this.chrono.active;
    for (const c of this.sector.colliders) {
      if (c.kind !== 'moving' || !c.basePos || !c.moveOffset) continue;
      this.tmpVecA.copyFrom(c.mesh.position);
      if (!frozen) {
        c.simTime = (c.simTime ?? 0) + dt * (c.speed ?? 1);
        const wave = (Math.sin(c.simTime) + 1) * 0.5;
        c.moveOffset.scaleToRef(wave, this.tmpVecB);
        c.basePos.addToRef(this.tmpVecB, c.mesh.position);
      }
      const dx = c.mesh.position.x - this.tmpVecA.x;
      const dy = c.mesh.position.y - this.tmpVecA.y;
      const dz = c.mesh.position.z - this.tmpVecA.z;
      c.minX += dx;
      c.maxX += dx;
      c.minY += dy;
      c.maxY += dy;
      c.minZ += dz;
      c.maxZ += dz;
      c.deltaX = dx;
      c.deltaY = dy;
      c.deltaZ = dz;
    }
  }

  private updateHazards(dt: number): void {
    const frozen = this.chrono.active;
    for (const h of this.sector.hazards) {
      if (!frozen) h.simTime += dt;

      if (h.kind === 'drone') {
        const wave = (Math.sin(h.simTime * h.speed) + 1) * 0.5;
        h.moveOffset.scaleToRef(wave, this.tmpVecB);
        h.basePos.addToRef(this.tmpVecB, h.root.position);
        h.hitCenter.copyFrom(h.root.position);
        h.isDangerous = !frozen;
        if (h.glowMat) {
          h.glowMat.emissiveColor.copyFrom(frozen ? this.colCyan : this.colRed);
        }
      } else if (h.kind === 'laser' || h.kind === 'shock') {
        const cycle = h.simTime % (h.cycleOn + h.cycleOff);
        const activePulse = cycle < h.cycleOn;
        h.isDangerous = activePulse && !frozen;
        if (h.beamMesh) {
          h.beamMesh.isVisible = activePulse || frozen;
        }
        if (h.glowMat) {
          h.glowMat.alpha = frozen ? 0.22 : 0.85;
          h.glowMat.emissiveColor.copyFrom(
            frozen ? this.colCyan : h.kind === 'shock' ? this.colCyan : this.colRed
          );
        }
      } else if (h.kind === 'barrier') {
        h.isDangerous = !frozen;
        if (h.beamMesh) {
          h.beamMesh.isVisible = true;
        }
        if (h.glowMat) {
          h.glowMat.alpha = frozen ? 0.14 : 0.58;
          h.glowMat.emissiveColor.copyFrom(frozen ? this.colCyan : this.colAmber);
        }
      }
    }
  }

  private updatePlayer3D(dt: number, virtualJump: boolean): void {
    const forward = this.cameraCtrl.getForwardXZ();
    const right = this.cameraCtrl.getRightXZ();

    let inF = 0;
    let inR = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || GameBridge.virtualInput.right) inR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || GameBridge.virtualInput.left) inR -= 1;

    const moveDir = forward.scale(inF).add(right.scale(inR));
    const moveMag = Math.min(1, moveDir.length());
    if (moveMag > 0.01) {
      moveDir.normalize();
      this.playerYaw = Math.atan2(moveDir.x, moveDir.z);
    }

    const targetVx = moveDir.x * MOVE_SPEED_3D * moveMag;
    const targetVz = moveDir.z * MOVE_SPEED_3D * moveMag;
    const accel = this.isGrounded ? 14 : 6.5;
    this.playerVel.x += (targetVx - this.playerVel.x) * Math.min(1, dt * accel);
    this.playerVel.z += (targetVz - this.playerVel.z) * Math.min(1, dt * accel);

    // Coyote time & jump buffer
    if (this.isGrounded) this.coyoteTimer = 0.14;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpQueued || virtualJump) {
      this.jumpQueued = false;
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerVel.y = JUMP_VEL_3D;
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      this.isGrounded = false;
      AudioManager.playJump();
    }

    // Apply gravity
    this.playerVel.y += GRAVITY_3D * dt;
    if (this.playerVel.y < -28) this.playerVel.y = -28;

    const wasGrounded = this.isGrounded;
    this.isGrounded = false;

    // Move horizontally & resolve against solid platforms
    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.y += this.playerVel.y * dt;

    for (const c of this.sector.colliders) {
      if (!c.enabled) continue;
      const inX = this.playerPos.x + PLAYER_RADIUS > c.minX && this.playerPos.x - PLAYER_RADIUS < c.maxX;
      const inZ = this.playerPos.z + PLAYER_RADIUS > c.minZ && this.playerPos.z - PLAYER_RADIUS < c.maxZ;
      if (!inX || !inZ) continue;

      // Landing on top of platform
      if (
        this.playerVel.y <= 0 &&
        this.playerPos.y <= c.maxY &&
        this.playerPos.y >= c.maxY - 1.35
      ) {
        this.playerPos.y = c.maxY;
        this.playerVel.y = 0;
        this.isGrounded = true;
        if (c.kind === 'moving' && c.deltaX !== undefined && c.deltaY !== undefined && c.deltaZ !== undefined) {
          this.playerPos.x += c.deltaX;
          this.playerPos.y += c.deltaY;
          this.playerPos.z += c.deltaZ;
        }
      } else if (
        this.playerPos.y + PLAYER_HEIGHT > c.minY &&
        this.playerPos.y < c.maxY - 0.65
      ) {
        // Push out horizontally if bumping into side wall
        const penL = this.playerPos.x + PLAYER_RADIUS - c.minX;
        const penR = c.maxX - (this.playerPos.x - PLAYER_RADIUS);
        const penB = this.playerPos.z + PLAYER_RADIUS - c.minZ;
        const penF = c.maxZ - (this.playerPos.z - PLAYER_RADIUS);
        const minPen = Math.min(penL, penR, penB, penF);
        if (minPen === penL) this.playerPos.x = c.minX - PLAYER_RADIUS;
        else if (minPen === penR) this.playerPos.x = c.maxX + PLAYER_RADIUS;
        else if (minPen === penB) this.playerPos.z = c.minZ - PLAYER_RADIUS;
        else this.playerPos.z = c.maxZ + PLAYER_RADIUS;
      }
    }

    if (this.isGrounded && !wasGrounded) {
      this.landingSquash = 0.1;
      AudioManager.playLand(this.playerVel.y < -8);
      if (SaveManager.getSettings().screenShake && !SaveManager.getSettings().reducedMotion) {
        this.cameraCtrl.triggerLandingDip(Math.min(0.28, Math.abs(this.playerVel.y) * 0.018));
      }
      this.rain.triggerFootSplash(this.playerPos, 0.9);
    }

    // Footsteps & speed-reactive wet puddle splashes
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.isGrounded && horizSpeed > 1.8) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = horizSpeed > 5.0 ? 0.28 : 0.4;
        AudioManager.playFootstep(horizSpeed > 5.0);
        this.rain.triggerFootSplash(this.playerPos, Math.min(1, horizSpeed / MOVE_SPEED_3D));
      }
    }

    this.vesper.root.position.copyFrom(this.playerPos);

    // Choose 3D procedural animation state
    let anim: VesperAnimState = 'idle';
    if (this.invulnTimer > 0.95) anim = 'hurt';
    else if (this.chrono.active && horizSpeed < 0.8 && this.isGrounded) anim = 'shift';
    else if (!this.isGrounded) anim = this.playerVel.y > 0.4 ? 'jump' : 'fall';
    else if (this.landingSquash > 0) anim = 'land';
    else if (horizSpeed > 4.6) anim = 'run';
    else if (horizSpeed > 0.45) anim = 'walk';

    this.vesper.update(dt, anim, this.playerYaw, horizSpeed / MOVE_SPEED_3D, this.chrono.active);
  }

  private checkFragments(): void {
    this.tmpVecA.set(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z);
    for (const f of this.sector.fragments) {
      if (f.collected) continue;
      f.root.position.y = f.pos.y + Math.sin(this.elapsed * 2.6 + f.pos.x) * 0.22;
      const dist = Vector3.Distance(this.tmpVecA, f.root.position);
      if (dist < 1.85) {
        f.collected = true;
        f.root.setEnabled(false);
        SaveManager.collectFragment(f.id);
        const count = this.getSectorCollectedCount();
        AudioManager.playFragmentCollect(count);
        const rec = getFragmentRecord(f.id);
        this.statusBanner = { text: `${f.label} RECOVERED`, timer: 2.8 };
        if (rec) {
          this.activeLore = {
            title: `${rec.speaker} • ${rec.timestamp}`,
            message: rec.memory,
            timer: 7.2,
          };
        }
        if (SaveManager.getSettings().screenShake && !SaveManager.getSettings().reducedMotion) {
          this.cameraCtrl.triggerShake(0.14, 0.18);
        }
        this.checkExitUnlock(false);
        this.pushHud(true);
      }
    }
  }

  private checkCheckpoints(): void {
    for (const cp of this.sector.checkpoints) {
      if (cp.activated) continue;
      if (Vector3.Distance(this.playerPos, cp.pos) < 2.5) {
        cp.activated = true;
        cp.orbMat.emissiveColor.set(0.32, 0.95, 1.0);
        cp.orbMat.emissiveIntensity = 3.2;
        this.respawnPos.copyFrom(cp.pos);
        this.respawnPos.y += 0.25;
        SaveManager.setCheckpoint(cp.id);
        AudioManager.playCheckpoint();
        this.statusBanner = { text: `CHECKPOINT — ${cp.label}`, timer: 2.2 };
      }
    }
  }

  private checkHazardCollisions(): void {
    if (this.invulnTimer > 0) return;
    this.tmpVecA.set(this.playerPos.x, this.playerPos.y + 0.95, this.playerPos.z);
    for (const h of this.sector.hazards) {
      if (!h.isDangerous) continue;
      const dx = Math.abs(this.tmpVecA.x - h.hitCenter.x);
      const dy = Math.abs(this.tmpVecA.y - h.hitCenter.y);
      const dz = Math.abs(this.tmpVecA.z - h.hitCenter.z);
      if (dx < h.halfSize.x + 0.32 && dy < h.halfSize.y + 0.72 && dz < h.halfSize.z + 0.32) {
        this.damageAndRespawn();
        return;
      }
    }
  }

  private damageAndRespawn(): void {
    AudioManager.playHazardHit();
    this.damageFlash = 1.0;
    this.invulnTimer = 1.3;
    this.chrono.forceOff();
    this.syncPhaseMaterials();
    if (SaveManager.getSettings().screenShake && !SaveManager.getSettings().reducedMotion) {
      this.cameraCtrl.triggerShake(0.24, 0.28);
    }
    this.playerPos.copyFrom(this.respawnPos);
    this.playerVel.set(0, 0, 0);
    this.statusBanner = { text: 'SIGNAL DISRUPTED — REWINDING', timer: 1.8 };
    this.pushHud(true);
  }

  private checkExitUnlock(silent: boolean): void {
    if (this.getSectorCollectedCount() >= FRAGMENTS_PER_SECTOR && !this.exitUnlocked) {
      this.exitUnlocked = true;
      this.sector.exitBeaconMat.emissiveColor.set(1.0, 0.74, 0.34);
      this.sector.exitBeaconMat.emissiveIntensity = 3.2;
      this.sector.exitBeaconBeam.isVisible = true;
      if (!silent) {
        AudioManager.playBeaconUnlock();
        this.statusBanner = {
          text: this.sector.isFinalRelay
            ? 'CORE RELAY ARMED — CHOOSE YOUR ENDING'
            : 'SECTOR RELAY UNLOCKED',
          timer: 3.4,
        };
      }
    }
  }

  private getNearbyInteractable(): { prompt: string; action: () => void } | null {
    if (Vector3.Distance(this.playerPos, this.sector.exitPos) < 4.2) {
      if (this.exitUnlocked) {
        return {
          prompt: `E — ${this.sector.exitLabel}`,
          action: () => this.completeCurrentSector(),
        };
      }
      const rem = FRAGMENTS_PER_SECTOR - this.getSectorCollectedCount();
      return {
        prompt: `REQUIRES ${rem} MORE FRAGMENT${rem === 1 ? '' : 'S'}`,
        action: () => AudioManager.playChronoDenied(),
      };
    }

    for (const e of this.sector.echoes) {
      if (Vector3.Distance(this.playerPos, e.pos) < 3.1) {
        return {
          prompt: e.discovered ? 'E — REPLAY TEMPORAL ECHO' : 'E — RECORD TEMPORAL ECHO',
          action: () => {
            const isNew = SaveManager.discoverEcho(e.id);
            e.discovered = true;
            e.orbMat.emissiveColor.set(1.0, 0.7, 0.32);
            AudioManager.playTerminal();
            this.activeLore = {
              title: `${e.title} — ${e.speaker}`,
              message: e.memory,
              timer: 7.5,
            };
            if (isNew) {
              this.statusBanner = { text: 'TEMPORAL ECHO LOGGED', timer: 2.6 };
            }
            this.pushHud(true);
          },
        };
      }
    }

    for (const t of this.sector.terminals) {
      if (Vector3.Distance(this.playerPos, t.pos) < 3.0) {
        return {
          prompt: 'E — READ TRANSMISSION',
          action: () => {
            AudioManager.playTerminal();
            this.activeLore = { title: t.title, message: t.message, timer: 6.5 };
            this.pushHud(true);
          },
        };
      }
    }
    return null;
  }

  private handleInteraction(): void {
    this.getNearbyInteractable()?.action();
  }

  private completeCurrentSector(): void {
    this.chrono.forceOff();
    this.syncPhaseMaterials();
    SaveManager.completeSector(this.sectorId, this.sectorElapsedMs);
    SaveManager.setActiveRunTime(this.totalRunTimeMs);

    if (this.sector.isFinalRelay) {
      // Present the real 3-Ending Decision screen at the Core Signal Relay!
      this.mode = 'paused';
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
      GameBridge.emitScreen('choice');
      return;
    }

    AudioManager.playBeaconUnlock();
    const next = (this.sectorId + 1) as SectorId;
    SaveManager.setCurrentSector(next, null);
    this.loadSector(next, false);
    GameBridge.emitSectorTransition(
      this.sector.code,
      this.sector.title,
      this.sector.subtitle
    );
  }

  private updateCinematic(dt: number): void {
    this.cinematicTimer += dt;
    const def = getEndingDefinition(this.activeEndingId);
    const dawnT = Math.max(0, Math.min(1, (this.cinematicTimer - 1.2) / 4.2));
    this.envSystem.setDawnMix(dawnT * def.dawnMix);

    if (this.cinematicStage === 0 && this.cinematicTimer > 2.3) {
      this.cinematicStage = 1;
      this.clockText = def.clockEnd;
      this.renderPipeline.imageProcessing.exposure = def.exposure;
      GameBridge.emitCinematicSubtitle(def.captions[1] ?? def.title);
    } else if (this.cinematicStage === 1 && this.cinematicTimer > 4.7) {
      this.cinematicStage = 2;
      GameBridge.emitCinematicSubtitle(def.captions[2] ?? def.summary);
    } else if (this.cinematicStage === 2 && this.cinematicTimer > 7.2) {
      this.cinematicStage = 3;
      GameBridge.emitCinematicSubtitle(null);
      const res = SaveManager.completeGame(this.totalRunTimeMs, this.activeEndingId);
      const save = SaveManager.getSave();
      GameBridge.emitResults({
        totalTimeMs: this.totalRunTimeMs,
        bestTimeMs: res.bestTimeMs,
        isNewBest: res.isNewBest,
        totalFragments: save.collectedFragments.length,
        maxFragments: TOTAL_FRAGMENTS,
        echoesDiscovered: save.discoveredEchoes.length,
        echoesTotal: TOTAL_ECHOES,
        endingId: this.activeEndingId,
        endingTitle: def.title,
        endingSummary: def.summary,
        unlockedEndings: save.unlockedEndings,
        completedSectors: save.completedSectors,
        sectorTimesMs: save.sectorBestTimesMs,
      });
      this.mode = 'paused';
      GameBridge.emitScreen('results');
    }
  }

  private getSectorCollectedCount(): number {
    const saved = SaveManager.getSave().collectedFragments;
    return this.sector.fragments.filter((f) => saved.includes(f.id)).length;
  }

  private pushHud(force: boolean): void {
    if (!force && this.elapsed - this.lastHudPush < 0.05) return;
    this.lastHudPush = this.elapsed;
    const save = SaveManager.getSave();
    const near = this.getNearbyInteractable();

    GameBridge.emitHud({
      sectorId: this.sectorId,
      sectorCode: this.sector.code,
      sectorTitle: this.sector.title,
      objective: this.exitUnlocked
        ? this.sector.isFinalRelay
          ? 'Interact with Core Relay to choose an ending'
          : 'Proceed to the unlocked Sector Relay'
        : this.sector.objective,
      sectorFragments: this.getSectorCollectedCount(),
      sectorFragmentsTotal: FRAGMENTS_PER_SECTOR,
      totalFragments: save.collectedFragments.length,
      totalFragmentsMax: TOTAL_FRAGMENTS,
      chronoEnergy: this.chrono.energy,
      chronoActive: this.chrono.active,
      chronoCooldown: this.chrono.isExhausted,
      temporalState: this.chrono.active ? 'afterlight' : 'still',
      echoesDiscovered: save.discoveredEchoes.length,
      echoesTotal: TOTAL_ECHOES,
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

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownHandler);
    window.removeEventListener('keyup', this.onKeyUpHandler);
    window.removeEventListener('resize', this.onResizeHandler);
    this.canvas.removeEventListener('dblclick', this.onDblClickHandler);

    this.sector?.dispose();
    this.rain.dispose();
    this.fogPipeline.dispose();
    this.renderPipeline.dispose();
    this.vesper.dispose();
    this.cameraCtrl.dispose();
    this.envSystem.dispose();
    this.mats.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
