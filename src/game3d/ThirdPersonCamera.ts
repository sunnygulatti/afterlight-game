import { FreeCamera, Ray, type Scene, Vector3 } from '@babylonjs/core';

/**
 * Smooth third-person perspective orbit camera with zero per-frame allocations,
 * spring follow, mouse/pointer-lock orbit, touch drag rotation, pitch clamping,
 * Chrono Shift FOV punch, scene raycast collision avoidance, and full dispose().
 */
export class ThirdPersonCamera {
  public camera: FreeCamera;
  public yaw = 0;
  public pitch = 0.24;
  public distance = 8.4;
  public targetOffset = new Vector3(0, 1.85, 0);

  private currentLookAt = new Vector3(0, 2, 0);
  private currentPos = new Vector3(0, 4, -8);
  private baseFov = 0.96;
  private shakeTimer = 0;
  private shakeStrength = 0;
  private landingDip = 0;
  private bobTime = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private sensitivity = 1.0;
  private canvas: HTMLCanvasElement;
  private scene: Scene;
  private mode: 'menu' | 'gameplay' | 'cinematic' = 'menu';
  private menuOrbitTime = 0;

  // Reusable scratch objects (zero per-frame allocations)
  private readonly tmpFocus = new Vector3();
  private readonly tmpIdeal = new Vector3();
  private readonly tmpRayDir = new Vector3();
  private readonly tmpForward = new Vector3();
  private readonly tmpRight = new Vector3();
  private readonly tmpRay = new Ray(Vector3.Zero(), Vector3.Forward(), 1);

  // Stored listeners for deterministic cleanup
  private onPointerDown: (e: PointerEvent) => void;
  private onPointerMove: (e: PointerEvent) => void;
  private onPointerUp: () => void;
  private onWheel: (e: WheelEvent) => void;

  constructor(scene: Scene, canvas: HTMLCanvasElement) {
    this.scene = scene;
    this.canvas = canvas;
    this.camera = new FreeCamera('afterlight_tp_cam', new Vector3(0, 4, -10), scene);
    this.camera.minZ = 0.25;
    this.camera.maxZ = 280;
    this.camera.fov = this.baseFov;
    scene.activeCamera = this.camera;

    this.onPointerDown = (e: PointerEvent) => {
      if (this.mode !== 'gameplay' || e.target !== this.canvas) return;
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };

    this.onPointerMove = (e: PointerEvent) => {
      if (this.mode !== 'gameplay') return;
      if (document.pointerLockElement === this.canvas) {
        this.yaw += e.movementX * 0.0028 * this.sensitivity;
        this.pitch = Math.max(-0.12, Math.min(0.85, this.pitch + e.movementY * 0.0024 * this.sensitivity));
      } else if (this.isDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.yaw += dx * 0.0052 * this.sensitivity;
        this.pitch = Math.max(-0.12, Math.min(0.85, this.pitch + dy * 0.0042 * this.sensitivity));
      }
    };

    this.onPointerUp = () => {
      this.isDragging = false;
    };

    this.onWheel = (e: WheelEvent) => {
      if (this.mode !== 'gameplay') return;
      this.distance = Math.max(4.8, Math.min(13.5, this.distance + e.deltaY * 0.004));
    };

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: true });
  }

  setMode(mode: 'menu' | 'gameplay' | 'cinematic'): void {
    this.mode = mode;
    if (mode !== 'gameplay') this.isDragging = false;
  }

  setSensitivity(val: number): void {
    this.sensitivity = val;
  }

  triggerShake(duration: number, strength: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeStrength = Math.max(this.shakeStrength, strength);
  }

  triggerLandingDip(strength = 0.22): void {
    this.landingDip = Math.max(this.landingDip, strength);
  }

  snapToTarget(targetPos: Vector3, yaw = 0): void {
    this.yaw = yaw;
    targetPos.addToRef(this.targetOffset, this.tmpFocus);
    this.currentLookAt.copyFrom(this.tmpFocus);
    const horiz = Math.cos(this.pitch) * this.distance;
    this.currentPos.set(
      this.tmpFocus.x - Math.sin(this.yaw) * horiz,
      this.tmpFocus.y + Math.sin(this.pitch) * this.distance,
      this.tmpFocus.z - Math.cos(this.yaw) * horiz
    );
    this.camera.position.copyFrom(this.currentPos);
    this.camera.setTarget(this.currentLookAt);
  }

  getForwardXZ(): Vector3 {
    this.tmpForward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.tmpForward.normalize();
    return this.tmpForward;
  }

  getRightXZ(): Vector3 {
    this.tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.tmpRight.normalize();
    return this.tmpRight;
  }

  addTouchOrbit(dx: number, dy: number): void {
    this.yaw += dx * 0.006 * this.sensitivity;
    this.pitch = Math.max(-0.12, Math.min(0.85, this.pitch + dy * 0.005 * this.sensitivity));
  }

  update(dt: number, targetPos: Vector3, chronoActive: boolean, allowShake: boolean): void {
    const targetFov = chronoActive ? this.baseFov + 0.08 : this.baseFov;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);

    if (this.mode === 'menu') {
      this.menuOrbitTime += dt;
      this.tmpFocus.set(targetPos.x + 1.4, targetPos.y + 2.4, targetPos.z + 6.0);
      const orbitAngle = Math.sin(this.menuOrbitTime * 0.16) * 0.24 - 0.36;
      this.tmpIdeal.set(
        targetPos.x + Math.sin(orbitAngle) * 10.5 - 2.2,
        targetPos.y + 2.95 + Math.sin(this.menuOrbitTime * 0.28) * 0.22,
        targetPos.z - 8.2
      );
      Vector3.LerpToRef(this.currentPos, this.tmpIdeal, Math.min(1, dt * 2.5), this.currentPos);
      Vector3.LerpToRef(this.currentLookAt, this.tmpFocus, Math.min(1, dt * 2.5), this.currentLookAt);
      this.camera.position.copyFrom(this.currentPos);
      this.camera.setTarget(this.currentLookAt);
      return;
    }

    if (this.mode === 'cinematic') {
      this.menuOrbitTime += dt;
      this.tmpFocus.set(targetPos.x, targetPos.y + 2.6, targetPos.z);
      this.tmpIdeal.set(
        targetPos.x + Math.sin(this.menuOrbitTime * 0.35) * 11,
        targetPos.y + 4.4,
        targetPos.z - Math.cos(this.menuOrbitTime * 0.35) * 11
      );
      Vector3.LerpToRef(this.currentPos, this.tmpIdeal, Math.min(1, dt * 2.2), this.currentPos);
      Vector3.LerpToRef(this.currentLookAt, this.tmpFocus, Math.min(1, dt * 3.0), this.currentLookAt);
      this.camera.position.copyFrom(this.currentPos);
      this.camera.setTarget(this.currentLookAt);
      return;
    }

    targetPos.addToRef(this.targetOffset, this.tmpFocus);
    const horiz = Math.cos(this.pitch) * this.distance;
    this.tmpIdeal.set(
      this.tmpFocus.x - Math.sin(this.yaw) * horiz,
      this.tmpFocus.y + Math.sin(this.pitch) * this.distance,
      this.tmpFocus.z - Math.cos(this.yaw) * horiz
    );

    this.tmpIdeal.subtractToRef(this.tmpFocus, this.tmpRayDir);
    const rayLen = this.tmpRayDir.length();
    if (rayLen > 0.2) {
      this.tmpRay.origin.copyFrom(this.tmpFocus);
      this.tmpRayDir.scaleToRef(1 / rayLen, this.tmpRay.direction);
      this.tmpRay.length = rayLen;
      const hit = this.scene.pickWithRay(
        this.tmpRay,
        (m) => m.isPickable && m.metadata?.cameraCollider === true
      );
      if (hit?.hit && hit.distance < rayLen && hit.distance > 1.2) {
        const pull = (hit.distance - 0.35) / rayLen;
        this.tmpFocus.addToRef(this.tmpRayDir.scaleToRef(pull, this.tmpRayDir), this.tmpIdeal);
      }
    }

    // Smooth spring interpolation + restrained landing dip & breath sway
    Vector3.LerpToRef(this.currentPos, this.tmpIdeal, Math.min(1, dt * 9.5), this.currentPos);
    Vector3.LerpToRef(this.currentLookAt, this.tmpFocus, Math.min(1, dt * 14), this.currentLookAt);

    this.landingDip *= Math.max(0, 1 - dt * 9.5);
    this.bobTime += dt;
    const subtleSway = allowShake ? Math.sin(this.bobTime * 1.4) * 0.018 : 0;

    this.camera.position.copyFrom(this.currentPos);
    this.camera.position.y += subtleSway - this.landingDip;

    if (this.shakeTimer > 0 && allowShake) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shakeStrength;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeStrength;
    }

    this.camera.setTarget(this.currentLookAt);
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.camera.dispose();
  }
}
