import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  type Scene,
  TransformNode,
  type ShadowGenerator,
} from '@babylonjs/core';
import type { PBRMaterialLibrary } from './PBRMaterialLibrary';

export type VesperAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'land'
  | 'shift'
  | 'interact'
  | 'hurt';

/**
 * Fully articulated 3D protagonist mesh for Vesper (Signal Diver).
 * Features layered weather-cloak, hooded helmet with HDR glowing visor,
 * articulated shoulders/arms/legs/boots, Chrono capacitor backpack, and
 * flowing animated scarf ribbon — zero 2D sprites or flat billboards.
 */
export class VesperCharacter3D {
  public root: TransformNode;
  private bodyPivot: TransformNode;
  private headPivot: TransformNode;
  private armLPivot: TransformNode;
  private armRPivot: TransformNode;
  private legLPivot: TransformNode;
  private legRPivot: TransformNode;
  private scarfNodes: Mesh[] = [];
  private visorMat: PBRMaterial;
  private chronoCoreMat: PBRMaterial;
  private shiftRing: Mesh;

  private animTime = 0;
  private currentYaw = 0;
  public meshesForShadow: Mesh[] = [];

  constructor(scene: Scene, mats: PBRMaterialLibrary, shadowGen?: ShadowGenerator) {
    this.root = new TransformNode('vesper_root', scene);
    this.bodyPivot = new TransformNode('vesper_body_pivot', scene);
    this.bodyPivot.parent = this.root;
    this.bodyPivot.position.y = 0.92;

    // Dedicated glowing visor & backpack core materials
    this.visorMat = new PBRMaterial('vesper_visor_mat', scene);
    this.visorMat.albedoColor = new Color3(0.45, 0.96, 1.0);
    this.visorMat.emissiveColor = new Color3(0.32, 0.92, 1.0);
    this.visorMat.emissiveIntensity = 3.2;
    this.visorMat.roughness = 0.08;

    this.chronoCoreMat = new PBRMaterial('vesper_core_mat', scene);
    this.chronoCoreMat.albedoColor = new Color3(1.0, 0.72, 0.34);
    this.chronoCoreMat.emissiveColor = new Color3(1.0, 0.68, 0.25);
    this.chronoCoreMat.emissiveIntensity = 2.4;

    const addPart = (mesh: Mesh, parent: TransformNode, mat: PBRMaterial) => {
      mesh.material = mat;
      mesh.parent = parent;
      mesh.receiveShadows = true;
      if (shadowGen) shadowGen.addShadowCaster(mesh);
      this.meshesForShadow.push(mesh);
      return mesh;
    };

    // Torso armor core
    const torso = addPart(
      MeshBuilder.CreateCylinder(
        'vesper_torso',
        { diameterTop: 0.44, diameterBottom: 0.38, height: 0.56, tessellation: 12 },
        scene
      ),
      this.bodyPivot,
      mats.characterCloak
    );
    torso.position.y = 0.12;
    torso.scaling.z = 0.72;

    // Chest harness armor plate & diagonal shoulder straps
    const chest = addPart(
      MeshBuilder.CreateBox('vesper_chest_plate', { width: 0.36, height: 0.26, depth: 0.3 }, scene),
      this.bodyPivot,
      mats.characterArmor
    );
    chest.position.set(0, 0.2, 0.04);

    for (const sx of [-0.14, 0.14]) {
      const strap = addPart(
        MeshBuilder.CreateBox(`vesper_strap_${sx}`, { width: 0.05, height: 0.34, depth: 0.36 }, scene),
        this.bodyPivot,
        mats.characterTrim
      );
      strap.position.set(sx, 0.24, 0.0);
    }

    // Subtle glowing chest telemetry strip
    const chestStrip = addPart(
      MeshBuilder.CreateBox('vesper_chest_glow', { width: 0.16, height: 0.032, depth: 0.04 }, scene),
      this.bodyPivot,
      this.visorMat
    );
    chestStrip.position.set(0, 0.24, 0.195);

    // High collar rim framing hood silhouette
    const collar = addPart(
      MeshBuilder.CreateTorus('vesper_collar', { diameter: 0.42, thickness: 0.055, tessellation: 18 }, scene),
      this.bodyPivot,
      mats.characterTrim
    );
    collar.position.set(0, 0.4, 0.0);

    // Flared lower weather-cloak coat
    const coat = addPart(
      MeshBuilder.CreateCylinder(
        'vesper_coat',
        { diameterTop: 0.4, diameterBottom: 0.68, height: 0.54, tessellation: 16 },
        scene
      ),
      this.bodyPivot,
      mats.characterCloak
    );
    coat.position.set(0, -0.26, -0.02);
    coat.scaling.z = 0.78;

    // Chrono Capacitor Backpack with dual metallic vent rails
    const pack = addPart(
      MeshBuilder.CreateBox('vesper_backpack', { width: 0.34, height: 0.46, depth: 0.18 }, scene),
      this.bodyPivot,
      mats.characterArmor
    );
    pack.position.set(0, 0.14, -0.22);

    for (const sx of [-0.14, 0.14]) {
      const rail = addPart(
        MeshBuilder.CreateBox(`vesper_pack_rail_${sx}`, { width: 0.05, height: 0.4, depth: 0.06 }, scene),
        this.bodyPivot,
        mats.characterTrim
      );
      rail.position.set(sx, 0.14, -0.31);
    }

    const core = addPart(
      MeshBuilder.CreateCylinder('vesper_pack_core', { diameter: 0.11, height: 0.28, tessellation: 12 }, scene),
      this.bodyPivot,
      this.chronoCoreMat
    );
    core.position.set(0, 0.14, -0.33);

    // Hooded Head + Helmet + Metallic Visor Bezel + Glowing Visor Slit
    this.headPivot = new TransformNode('vesper_head_pivot', scene);
    this.headPivot.parent = this.bodyPivot;
    this.headPivot.position.y = 0.48;

    const hood = addPart(
      MeshBuilder.CreateSphere('vesper_hood', { diameter: 0.37, segments: 16 }, scene),
      this.headPivot,
      mats.characterCloak
    );
    hood.position.set(0, 0.1, -0.01);
    hood.scaling.set(0.96, 1.05, 1.09);

    const visorFrame = addPart(
      MeshBuilder.CreateBox('vesper_visor_frame', { width: 0.27, height: 0.095, depth: 0.12 }, scene),
      this.headPivot,
      mats.characterTrim
    );
    visorFrame.position.set(0, 0.11, 0.13);

    const visor = addPart(
      MeshBuilder.CreateBox('vesper_visor', { width: 0.23, height: 0.056, depth: 0.1 }, scene),
      this.headPivot,
      this.visorMat
    );
    visor.position.set(0, 0.11, 0.155);

    // Shoulder pauldrons & articulated Arms
    this.armLPivot = new TransformNode('vesper_arm_l', scene);
    this.armLPivot.parent = this.bodyPivot;
    this.armLPivot.position.set(-0.29, 0.32, 0);

    this.armRPivot = new TransformNode('vesper_arm_r', scene);
    this.armRPivot.parent = this.bodyPivot;
    this.armRPivot.position.set(0.29, 0.32, 0);

    for (const [side, pivot] of [
      ['l', this.armLPivot],
      ['r', this.armRPivot],
    ] as const) {
      const pauldron = addPart(
        MeshBuilder.CreateSphere(`vesper_pauldron_${side}`, { diameter: 0.17, segments: 12 }, scene),
        pivot,
        mats.characterTrim
      );
      pauldron.position.y = 0;

      const arm = addPart(
        MeshBuilder.CreateCylinder(
          `vesper_arm_mesh_${side}`,
          { diameterTop: 0.11, diameterBottom: 0.085, height: 0.52, tessellation: 12 },
          scene
        ),
        pivot,
        mats.characterCloak
      );
      arm.position.y = -0.26;

      const elbow = addPart(
        MeshBuilder.CreateSphere(`vesper_elbow_${side}`, { diameter: 0.115, segments: 10 }, scene),
        pivot,
        mats.characterArmor
      );
      elbow.position.y = -0.25;

      const cuff = addPart(
        MeshBuilder.CreateTorus(`vesper_cuff_${side}`, { diameter: 0.095, thickness: 0.02, tessellation: 12 }, scene),
        pivot,
        this.visorMat
      );
      cuff.position.y = -0.49;
    }

    // Articulated Legs, Knee Guards & Boots
    this.legLPivot = new TransformNode('vesper_leg_l', scene);
    this.legLPivot.parent = this.bodyPivot;
    this.legLPivot.position.set(-0.12, -0.34, 0);

    this.legRPivot = new TransformNode('vesper_leg_r', scene);
    this.legRPivot.parent = this.bodyPivot;
    this.legRPivot.position.set(0.12, -0.34, 0);

    for (const [side, pivot] of [
      ['l', this.legLPivot],
      ['r', this.legRPivot],
    ] as const) {
      const leg = addPart(
        MeshBuilder.CreateCylinder(
          `vesper_leg_mesh_${side}`,
          { diameterTop: 0.145, diameterBottom: 0.108, height: 0.46, tessellation: 12 },
          scene
        ),
        pivot,
        mats.characterArmor
      );
      leg.position.y = -0.22;

      const knee = addPart(
        MeshBuilder.CreateBox(`vesper_knee_${side}`, { width: 0.12, height: 0.11, depth: 0.08 }, scene),
        pivot,
        mats.characterTrim
      );
      knee.position.set(0, -0.24, 0.075);

      const boot = addPart(
        MeshBuilder.CreateBox(`vesper_boot_${side}`, { width: 0.135, height: 0.125, depth: 0.25 }, scene),
        pivot,
        mats.characterArmor
      );
      boot.position.set(0, -0.5, 0.055);
    }

    // Flowing tapered glowing cyan scarf segments trailing behind Vesper
    for (let i = 0; i < 4; i++) {
      const seg = addPart(
        MeshBuilder.CreateBox(
          `vesper_scarf_${i}`,
          { width: 0.16 - i * 0.025, height: 0.028 - i * 0.003, depth: 0.24 },
          scene
        ),
        this.bodyPivot,
        i === 3 ? this.visorMat : mats.characterCloak
      );
      seg.position.set(0, 0.37 - i * 0.06, -0.22 - i * 0.2);
      this.scarfNodes.push(seg);
    }

    // Chrono Shift energy halo ring
    this.shiftRing = MeshBuilder.CreateTorus(
      'vesper_shift_ring',
      { diameter: 1.55, thickness: 0.045, tessellation: 32 },
      scene
    );
    this.shiftRing.parent = this.root;
    this.shiftRing.position.y = 0.95;
    this.shiftRing.material = this.visorMat;
    this.shiftRing.isVisible = false;
    this.shiftRing.isPickable = false;
  }

  update(
    dt: number,
    state: VesperAnimState,
    targetYaw: number,
    speedNorm: number,
    chronoActive: boolean
  ): void {
    this.animTime += dt;

    // Smooth yaw turn
    let diff = targetYaw - this.currentYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.currentYaw += diff * Math.min(1, dt * 12);
    this.root.rotation.y = this.currentYaw;

    // Chrono visual boost
    this.visorMat.emissiveIntensity = chronoActive ? 5.2 : 3.0;
    this.chronoCoreMat.emissiveColor = chronoActive
      ? new Color3(0.32, 0.95, 1.0)
      : new Color3(1.0, 0.68, 0.25);
    this.shiftRing.isVisible = chronoActive;
    if (chronoActive) {
      this.shiftRing.rotation.y += dt * 3.4;
      this.shiftRing.rotation.x = Math.sin(this.animTime * 4) * 0.22;
      const pulse = 1.0 + Math.sin(this.animTime * 8) * 0.06;
      this.shiftRing.scaling.set(pulse, pulse, pulse);
    }

    // Reset neutral offsets
    let bodyY = 0.92;
    let bodyLeanX = 0;
    let legLX = 0;
    let legRX = 0;
    let armLX = 0;
    let armRX = 0;

    if (state === 'idle') {
      bodyY = 0.92 + Math.sin(this.animTime * 2.2) * 0.025;
      armLX = Math.sin(this.animTime * 1.9) * 0.05;
      armRX = -Math.sin(this.animTime * 1.9) * 0.05;
    } else if (state === 'walk' || state === 'run') {
      const freq = state === 'run' ? 11.5 : 7.5;
      const amp = state === 'run' ? 0.72 : 0.44;
      const s = Math.sin(this.animTime * freq);
      legLX = s * amp;
      legRX = -s * amp;
      armLX = -s * amp * 0.75;
      armRX = s * amp * 0.75;
      bodyY = 0.92 + Math.abs(Math.cos(this.animTime * freq)) * 0.065;
      bodyLeanX = state === 'run' ? 0.2 * Math.max(0.4, speedNorm) : 0.08;
    } else if (state === 'jump') {
      legLX = 0.35;
      legRX = -0.45;
      armLX = -0.65;
      armRX = -0.85;
      bodyLeanX = 0.1;
    } else if (state === 'fall') {
      legLX = -0.22;
      legRX = 0.28;
      armLX = -1.1;
      armRX = -0.9;
      bodyLeanX = -0.06;
    } else if (state === 'land') {
      bodyY = 0.78;
      legLX = 0.32;
      legRX = 0.32;
      bodyLeanX = 0.14;
    } else if (state === 'shift') {
      bodyY = 0.96 + Math.sin(this.animTime * 5) * 0.03;
      armLX = -0.6;
      armRX = -1.15;
      bodyLeanX = 0.08;
    } else if (state === 'interact') {
      armRX = -1.25;
      bodyLeanX = 0.12;
    } else if (state === 'hurt') {
      bodyLeanX = -0.25;
      armLX = -0.5;
      armRX = -0.5;
    }

    this.bodyPivot.position.y += (bodyY - this.bodyPivot.position.y) * Math.min(1, dt * 16);
    this.bodyPivot.rotation.x += (bodyLeanX - this.bodyPivot.rotation.x) * Math.min(1, dt * 14);
    this.legLPivot.rotation.x += (legLX - this.legLPivot.rotation.x) * Math.min(1, dt * 18);
    this.legRPivot.rotation.x += (legRX - this.legRPivot.rotation.x) * Math.min(1, dt * 18);
    this.armLPivot.rotation.x += (armLX - this.armLPivot.rotation.x) * Math.min(1, dt * 18);
    this.armRPivot.rotation.x += (armRX - this.armRPivot.rotation.x) * Math.min(1, dt * 18);

    // Scarf ribbon wave
    const waveSpeed = state === 'run' ? 9.5 : 3.2;
    const waveAmp = state === 'run' ? 0.16 : 0.06;
    for (let i = 0; i < this.scarfNodes.length; i++) {
      const seg = this.scarfNodes[i];
      const phase = this.animTime * waveSpeed - i * 0.7;
      seg.position.x = Math.sin(phase) * waveAmp * (i + 1) * 0.65;
      seg.position.y = 0.36 - i * (state === 'run' ? 0.03 : 0.075) + Math.cos(phase) * 0.025;
      seg.rotation.y = Math.cos(phase) * 0.25;
    }
  }

  dispose(): void {
    this.root.dispose();
    this.visorMat.dispose();
    this.chronoCoreMat.dispose();
    this.shiftRing.dispose();
  }
}
