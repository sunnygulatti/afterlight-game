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
 * Genuine 3D world-space rain volume using hardware thin-instanced streaks
 * around the active player/camera, complete with wind slant, ground splash
 * rings on reflective surfaces, and instant Chrono Shift mid-air suspension.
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
  private windX = 2.6;
  private windZ = 1.4;
  private groundY = 0;
  private intensity = 1.0;

  private tmpPos = new Vector3();
  private tmpScale = new Vector3();
  private tmpQuat = new Quaternion();
  private tmpMat = new Matrix();

  constructor(scene: Scene, rainCount: number, rippleCount: number) {
    this.dropCount = Math.max(80, rainCount);
    this.rippleCount = Math.max(20, rippleCount);

    // Real 3D elongated raindrop geometry
    this.dropMesh = MeshBuilder.CreateBox(
      'rain_drop_3d',
      { width: 0.022, height: 0.85, depth: 0.022 },
      scene
    );
    this.dropMat = new StandardMaterial('mat_rain_3d', scene);
    this.dropMat.emissiveColor = new Color3(0.68, 0.9, 1.0);
    this.dropMat.diffuseColor = new Color3(0.5, 0.78, 0.95);
    this.dropMat.alpha = 0.42;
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
        speed: 17 + Math.random() * 10,
        len: 0.65 + Math.random() * 0.9,
      });
    }
    this.dropMesh.thinInstanceSetBuffer('matrix', this.dropMatrices, 16, false);

    // Real 3D ground puddle impact rings
    this.rippleMesh = MeshBuilder.CreateTorus(
      'rain_ripple_3d',
      { diameter: 0.55, thickness: 0.032, tessellation: 18 },
      scene
    );
    this.rippleMat = new StandardMaterial('mat_ripple_3d', scene);
    this.rippleMat.emissiveColor = new Color3(0.55, 0.92, 1.0);
    this.rippleMat.alpha = 0.5;
    this.rippleMat.disableLighting = true;
    this.rippleMesh.material = this.rippleMat;
    this.rippleMesh.alwaysSelectAsActiveMesh = true;
    this.rippleMesh.isPickable = false;

    this.rippleMatrices = new Float32Array(this.rippleCount * 16);
    for (let i = 0; i < this.rippleCount; i++) {
      this.ripples.push({
        x: (Math.random() - 0.5) * 32,
        y: 0.03,
        z: (Math.random() - 0.5) * 32,
        age: Math.random() * 0.7,
        maxAge: 0.45 + Math.random() * 0.45,
        scale: 0.35 + Math.random() * 0.9,
      });
    }
    this.rippleMesh.thinInstanceSetBuffer('matrix', this.rippleMatrices, 16, false);

    // Precompute slant quaternion matching wind vector
    const dir = new Vector3(-this.windX, -20, -this.windZ).normalize();
    Quaternion.RotationYawPitchRollToRef(0, Math.atan2(dir.z, Math.abs(dir.y)), -Math.atan2(dir.x, Math.abs(dir.y)), this.tmpQuat);
  }

  configure(groundY: number, intensity: number, tintColor?: Color3): void {
    this.groundY = groundY;
    this.intensity = intensity;
    this.dropMesh.setEnabled(intensity > 0.02);
    this.rippleMesh.setEnabled(intensity > 0.02);
    if (tintColor) {
      this.dropMat.emissiveColor = tintColor;
      this.rippleMat.emissiveColor = tintColor;
    }
  }

  update(dt: number, anchor: Vector3, chronoActive: boolean, speedMult = 1.0): void {
    if (this.intensity <= 0.02) return;

    const timeScale = chronoActive ? 0.03 : speedMult;
    const hw = this.volumeWidth * 0.5;
    const visibleDrops = Math.floor(this.dropCount * Math.min(1, this.intensity));

    this.dropMat.emissiveColor = chronoActive
      ? new Color3(0.42, 0.98, 1.0)
      : new Color3(0.7, 0.88, 1.0);
    this.dropMat.alpha = chronoActive ? 0.72 : 0.4;

    for (let i = 0; i < this.dropCount; i++) {
      const d = this.drops[i];
      if (i >= visibleDrops) {
        this.tmpScale.set(0, 0, 0);
        this.tmpPos.set(0, -100, 0);
        Matrix.ComposeToRef(this.tmpScale, this.tmpQuat, this.tmpPos, this.tmpMat);
        this.tmpMat.copyToArray(this.dropMatrices, i * 16);
        continue;
      }

      d.x -= this.windX * timeScale * dt;
      d.z -= this.windZ * timeScale * dt;
      d.y -= d.speed * timeScale * dt;

      // Wrap relative to camera/player anchor
      if (d.y < this.groundY - 1.5) {
        d.y = anchor.y + this.volumeHeight * 0.75 + Math.random() * 6;
        d.x = anchor.x + (Math.random() - 0.5) * this.volumeWidth;
        d.z = anchor.z + (Math.random() - 0.5) * this.volumeWidth;
      }
      if (d.x - anchor.x > hw) d.x -= this.volumeWidth;
      if (d.x - anchor.x < -hw) d.x += this.volumeWidth;
      if (d.z - anchor.z > hw) d.z -= this.volumeWidth;
      if (d.z - anchor.z < -hw) d.z += this.volumeWidth;

      this.tmpPos.set(d.x, d.y, d.z);
      this.tmpScale.set(1, d.len * (chronoActive ? 0.65 : 1.0), 1);
      Matrix.ComposeToRef(this.tmpScale, this.tmpQuat, this.tmpPos, this.tmpMat);
      this.tmpMat.copyToArray(this.dropMatrices, i * 16);
    }
    this.dropMesh.thinInstanceBufferUpdated('matrix');

    // Update puddle impact ripples
    const qIdent = Quaternion.Identity();
    const visibleRipples = Math.floor(this.rippleCount * Math.min(1, this.intensity));
    for (let i = 0; i < this.rippleCount; i++) {
      const r = this.ripples[i];
      if (i >= visibleRipples) {
        this.tmpScale.set(0, 0, 0);
        this.tmpPos.set(0, -100, 0);
      } else {
        r.age += dt * (chronoActive ? 0.04 : 1.0);
        if (r.age >= r.maxAge) {
          r.age = 0;
          r.x = anchor.x + (Math.random() - 0.5) * 30;
          r.z = anchor.z + (Math.random() - 0.5) * 30;
          r.y = this.groundY + 0.035;
          r.maxAge = 0.45 + Math.random() * 0.45;
          r.scale = 0.35 + Math.random() * 0.9;
        }
        const prog = r.age / r.maxAge;
        const rad = prog * r.scale * 1.45;
        const thickness = Math.max(0.01, (1 - prog) * 0.95);
        this.tmpPos.set(r.x, this.groundY + 0.035, r.z);
        this.tmpScale.set(rad, thickness, rad);
      }
      Matrix.ComposeToRef(this.tmpScale, qIdent, this.tmpPos, this.tmpMat);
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
