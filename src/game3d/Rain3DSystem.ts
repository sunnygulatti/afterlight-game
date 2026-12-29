import {
  Color3,
  Matrix,
  Mesh,
  MeshBuilder,
  Quaternion,
  type Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { RippleSurface } from './SectorBuilder3D';

interface DropData {
  x: number;
  y: number;
  z: number;
  speed: number;
  len: number;
}

interface RippleData {
  x: number;
  y: number;
  z: number;
  age: number;
  maxAge: number;
  scale: number;
}

/**
 * Upgraded 3D world-space rain volume with zero per-frame allocations,
 * wind gust variation, ground-aware puddle ripples restricted strictly
 * to valid ground/water surfaces, subtle player splash rings, and
 * instantaneous Chrono Shift mid-air suspension.
 */
export class Rain3DSystem {
  private dropMesh: Mesh;
  private dropMat: StandardMaterial;
  private rippleMesh: Mesh;
  private rippleMat: StandardMaterial;

  private drops: DropData[] = [];
  private ripples: RippleData[] = [];
  private dropMatrices: Float32Array;
  private rippleMatrices: Float32Array;
  private dropCount: number;
  private rippleCount: number;
  private volumeWidth = 42;
  private volumeHeight = 26;
  private baseWindX = 2.4;
  private baseWindZ = 1.3;
  private groundY = 0;
  private intensity = 1.0;
  private elapsed = 0;
  private surfaces: RippleSurface[] = [];

  // Reusable scratch objects (zero GC churn inside render loop!)
  private readonly tmpPos = new Vector3();
  private readonly tmpScale = new Vector3();
  private readonly tmpQuat = new Quaternion();
  private readonly qIdent = Quaternion.Identity();
  private readonly tmpMat = new Matrix();
  private readonly colFlowing = new Color3(0.68, 0.87, 0.98);
  private readonly colChrono = new Color3(0.38, 0.96, 1.0);

  constructor(scene: Scene, rainCount: number, rippleCount: number) {
    this.dropCount = Math.max(80, rainCount);
    this.rippleCount = Math.max(20, rippleCount);

    this.dropMesh = MeshBuilder.CreateBox(
      'rain_drop_3d',
      { width: 0.02, height: 0.88, depth: 0.02 },
      scene
    );
    this.dropMat = new StandardMaterial('mat_rain_3d', scene);
    this.dropMat.emissiveColor.copyFrom(this.colFlowing);
    this.dropMat.diffuseColor.set(0.45, 0.72, 0.9);
    this.dropMat.alpha = 0.36;
    this.dropMat.disableLighting = true;
    this.dropMesh.material = this.dropMat;
    this.dropMesh.alwaysSelectAsActiveMesh = true;
    this.dropMesh.isPickable = false;

    this.dropMatrices = new Float32Array(this.dropCount * 16);
    for (let i = 0; i < this.dropCount; i++) {
      this.drops.push({
        x: (Math.random() - 0.5) * this.volumeWidth,
        y: Math.random() * this.volumeHeight,
        z: (Math.random() - 0.5) * this.volumeWidth,
        speed: 17 + Math.random() * 11,
        len: 0.65 + Math.random() * 0.95,
      });
    }
    this.dropMesh.thinInstanceSetBuffer('matrix', this.dropMatrices, 16, false);

    this.rippleMesh = MeshBuilder.CreateTorus(
      'rain_ripple_3d',
      { diameter: 0.5, thickness: 0.026, tessellation: 18 },
      scene
    );
    this.rippleMat = new StandardMaterial('mat_ripple_3d', scene);
    this.rippleMat.emissiveColor.copyFrom(this.colFlowing);
    this.rippleMat.alpha = 0.44;
    this.rippleMat.disableLighting = true;
    this.rippleMesh.material = this.rippleMat;
    this.rippleMesh.alwaysSelectAsActiveMesh = true;
    this.rippleMesh.isPickable = false;

    this.rippleMatrices = new Float32Array(this.rippleCount * 16);
    for (let i = 0; i < this.rippleCount; i++) {
      this.ripples.push({
        x: 0,
        y: -100,
        z: 0,
        age: Math.random() * 0.6,
        maxAge: 0.45 + Math.random() * 0.45,
        scale: 0.35 + Math.random() * 0.85,
      });
    }
    this.rippleMesh.thinInstanceSetBuffer('matrix', this.rippleMatrices, 16, false);

    this.updateWindQuaternion(this.baseWindX, this.baseWindZ);
  }

  private updateWindQuaternion(wx: number, wz: number): void {
    const pitch = Math.atan2(-wz, 20);
    const roll = -Math.atan2(-wx, 20);
    Quaternion.RotationYawPitchRollToRef(0, pitch, roll, this.tmpQuat);
  }

  configure(groundY: number, intensity: number, surfaces: RippleSurface[]): void {
    this.groundY = groundY;
    this.intensity = intensity;
    this.surfaces = surfaces;
    this.dropMesh.setEnabled(intensity > 0.02);
    this.rippleMesh.setEnabled(intensity > 0.02 && surfaces.length > 0);
    // Reset ripples onto valid surfaces immediately
    for (const r of this.ripples) {
      this.respawnRipple(r, 0, 0);
    }
  }

  private nextFootRipple = 0;

  /** Spawns a subtle speed-scaled water ripple directly beneath Vesper's boots on wet surfaces. */
  triggerFootSplash(pos: Vector3, speedNorm: number): void {
    if (this.surfaces.length === 0 || speedNorm < 0.2) return;
    // Confirm player stands on a valid wet surface
    const onWet = this.surfaces.some(
      (s) =>
        pos.x >= s.minX &&
        pos.x <= s.maxX &&
        pos.z >= s.minZ &&
        pos.z <= s.maxZ &&
        Math.abs(pos.y - s.y) < 0.45
    );
    if (!onWet) return;
    const r = this.ripples[this.nextFootRipple % this.ripples.length];
    this.nextFootRipple++;
    r.x = pos.x + (Math.random() - 0.5) * 0.28;
    r.z = pos.z + (Math.random() - 0.5) * 0.28;
    r.y = pos.y + 0.025;
    r.age = 0;
    r.maxAge = 0.42;
    r.scale = 0.55 + speedNorm * 0.65;
  }

  private respawnRipple(r: RippleData, anchorX: number, anchorZ: number): void {
    r.age = 0;
    r.maxAge = 0.42 + Math.random() * 0.48;
    r.scale = 0.32 + Math.random() * 0.82;

    if (this.surfaces.length === 0) {
      r.y = -100;
      return;
    }

    // Try picking a point inside an actual ground/water surface near the player
    for (let attempt = 0; attempt < 4; attempt++) {
      const s = this.surfaces[Math.floor(Math.random() * this.surfaces.length)];
      const rx = Math.max(s.minX, Math.min(s.maxX, anchorX + (Math.random() - 0.5) * 28));
      const rz = Math.max(s.minZ, Math.min(s.maxZ, anchorZ + (Math.random() - 0.5) * 28));
      if (rx >= s.minX && rx <= s.maxX && rz >= s.minZ && rz <= s.maxZ) {
        r.x = rx;
        r.y = s.y;
        r.z = rz;
        return;
      }
    }

    // Fallback: random point inside first surface
    const s = this.surfaces[0];
    r.x = s.minX + Math.random() * (s.maxX - s.minX);
    r.z = s.minZ + Math.random() * (s.maxZ - s.minZ);
    r.y = s.y;
  }

  update(dt: number, anchor: Vector3, chronoActive: boolean, speedMult = 1.0): void {
    if (this.intensity <= 0.02) return;

    this.elapsed += dt;
    const gust = 1.0 + Math.sin(this.elapsed * 0.55) * 0.22;
    const wx = this.baseWindX * gust;
    const wz = this.baseWindZ * gust;
    const timeScale = chronoActive ? 0.025 : speedMult;
    const hw = this.volumeWidth * 0.5;
    const visibleDrops = Math.floor(this.dropCount * Math.min(1, this.intensity));

    this.updateWindQuaternion(wx, wz);
    this.dropMat.emissiveColor.copyFrom(chronoActive ? this.colChrono : this.colFlowing);
    this.dropMat.alpha = chronoActive ? 0.68 : 0.34;
    this.rippleMat.emissiveColor.copyFrom(chronoActive ? this.colChrono : this.colFlowing);

    for (let i = 0; i < this.dropCount; i++) {
      const d = this.drops[i];
      if (i >= visibleDrops) {
        this.tmpScale.set(0, 0, 0);
        this.tmpPos.set(0, -100, 0);
      } else {
        d.x -= wx * timeScale * dt;
        d.z -= wz * timeScale * dt;
        d.y -= d.speed * timeScale * dt;

        if (d.y < this.groundY - 1.5) {
          d.y = anchor.y + this.volumeHeight * 0.72 + Math.random() * 6;
          d.x = anchor.x + (Math.random() - 0.5) * this.volumeWidth;
          d.z = anchor.z + (Math.random() - 0.5) * this.volumeWidth;
        }
        if (d.x - anchor.x > hw) d.x -= this.volumeWidth;
        if (d.x - anchor.x < -hw) d.x += this.volumeWidth;
        if (d.z - anchor.z > hw) d.z -= this.volumeWidth;
        if (d.z - anchor.z < -hw) d.z += this.volumeWidth;

        this.tmpPos.set(d.x, d.y, d.z);
        this.tmpScale.set(1, d.len * (chronoActive ? 0.62 : 1.0), 1);
      }
      Matrix.ComposeToRef(this.tmpScale, this.tmpQuat, this.tmpPos, this.tmpMat);
      this.tmpMat.copyToArray(this.dropMatrices, i * 16);
    }
    this.dropMesh.thinInstanceBufferUpdated('matrix');

    // Ground-aware puddle ripples (strictly inside valid surface rectangles!)
    if (this.surfaces.length === 0) return;
    const visibleRipples = Math.floor(this.rippleCount * Math.min(1, this.intensity));
    for (let i = 0; i < this.rippleCount; i++) {
      const r = this.ripples[i];
      if (i >= visibleRipples || r.y < -50) {
        this.tmpScale.set(0, 0, 0);
        this.tmpPos.set(0, -100, 0);
      } else {
        r.age += dt * (chronoActive ? 0.03 : 1.0);
        if (r.age >= r.maxAge) {
          this.respawnRipple(r, anchor.x, anchor.z);
        }
        const prog = r.age / r.maxAge;
        const rad = prog * r.scale * 1.4;
        const thickness = Math.max(0.01, (1 - prog) * 0.9);
        this.tmpPos.set(r.x, r.y, r.z);
        this.tmpScale.set(rad, thickness, rad);
      }
      Matrix.ComposeToRef(this.tmpScale, this.qIdent, this.tmpPos, this.tmpMat);
      this.tmpMat.copyToArray(this.rippleMatrices, i * 16);
    }
    this.rippleMesh.thinInstanceBufferUpdated('matrix');
  }

  dispose(): void {
    this.dropMesh.dispose();
    this.rippleMesh.dispose();
    this.dropMat.dispose();
    this.rippleMat.dispose();
  }
}
