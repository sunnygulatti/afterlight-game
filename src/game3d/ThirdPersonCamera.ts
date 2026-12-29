import { FreeCamera, Ray, type Scene, Vector3 } from '@babylonjs/core';

/**
 * Smooth third-person perspective orbit camera with spring follow,
 * mouse/pointer-lock orbit, touch drag rotation, pitch clamping,
 * Chrono Shift FOV punch, and scene raycast collision avoidance.
 */
export class ThirdPersonCamera {
  public camera: FreeCamera;
  public yaw = 0; // Radians around world Y
  public pitch = 0.24; // Radians vertical angle
  public distance = 8.4;
  public targetOffset = new Vector3(0, 1.85, 0);

  private currentLookAt = new Vector3(0, 2, 0);
  private currentPos = new Vector3(0, 4, -8);
  private baseFov = 0.96; // ~55 deg cinematic FOV
  private shakeTimer = 0;
  private shakeStrength = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private sensitivity = 1.0;
  private canvas: HTMLCanvasElement;
  private scene: Scene;
  private mode: 'menu' | 'gameplay' | 'cinematic' = 'menu';
  private menuOrbitTime = 0;

  constructor(scene: Scene, canvas: HTMLCanvasElement) {
    this.scene = scene;
    this.canvas = canvas;
    this.camera = new FreeCamera('afterlight_tp_cam', new Vector3(0, 4, -10), scene);
    this.camera.minZ = 0.25;
    this.camera.maxZ = 220;
    this.camera.fov = this.baseFov;
    scene.activeCamera = this.camera;

    this.bindInput();
  }

  private bindInput(): void {
    const onPointerDown = (e: PointerEvent) => {
      if (this.mode !== 'gameplay') return;
      if (e.target !== this.canvas) return;
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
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

    const onPointerUp = () => {
      this.isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (this.mode !== 'gameplay') return;
      this.distance = Math.max(4.8, Math.min(13.5, this.distance + e.deltaY * 0.004));
    };

    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    this.canvas.addEventListener('wheel', onWheel, { passive: true });
  }

  setMode(mode: 'menu' | 'gameplay' | 'cinematic'): void {
    this.mode = mode;
    if (mode !== 'gameplay') {
      this.isDragging = false;
    }
  }

  setSensitivity(val: number): void {
    this.sensitivity = val;
  }

  triggerShake(duration: number, strength: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeStrength = Math.max(this.shakeStrength, strength);
  }

  snapToTarget(targetPos: Vector3, yaw = 0): void {
    this.yaw = yaw;
    const focus = targetPos.add(this.targetOffset);
    this.currentLookAt.copyFrom(focus);
    this.currentPos.set(
      focus.x - Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance,
      focus.y + Math.sin(this.pitch) * this.distance,
      focus.z - Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance
    );
    this.camera.position.copyFrom(this.currentPos);
    this.camera.setTarget(this.currentLookAt);
  }

  getForwardXZ(): Vector3 {
    return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
  }

  getRightXZ(): Vector3 {
    return new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
  }

  addTouchOrbit(dx: number, dy: number): void {
    this.yaw += dx * 0.006 * this.sensitivity;
    this.pitch = Math.max(-0.12, Math.min(0.85, this.pitch + dy * 0.005 * this.sensitivity));
  }

  update(dt: number, targetPos: Vector3, chronoActive: boolean, allowShake: boolean): void {
    // FOV shift punch on Chrono Shift
    const targetFov = chronoActive ? this.baseFov + 0.08 : this.baseFov;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);

    if (this.mode === 'menu') {
      // Sweeping heroic camera framing Vesper, wet street reflection, buildings & volumetric fog
      this.menuOrbitTime += dt;
      const focus = new Vector3(targetPos.x + 1.4, targetPos.y + 2.4, targetPos.z + 6.0);
      const orbitAngle = Math.sin(this.menuOrbitTime * 0.16) * 0.24 - 0.36;
      const camPos = new Vector3(
        targetPos.x + Math.sin(orbitAngle) * 10.5 - 2.2,
        targetPos.y + 2.95 + Math.sin(this.menuOrbitTime * 0.28) * 0.22,
        targetPos.z - 8.2
      );
      this.currentPos = Vector3.Lerp(this.currentPos, camPos, Math.min(1, dt * 2.5));
      this.currentLookAt = Vector3.Lerp(this.currentLookAt, focus, Math.min(1, dt * 2.5));
      this.camera.position.copyFrom(this.currentPos);
      this.camera.setTarget(this.currentLookAt);
      return;
    }

    if (this.mode === 'cinematic') {
      this.menuOrbitTime += dt;
      const focus = new Vector3(targetPos.x, targetPos.y + 2.6, targetPos.z);
      const camPos = new Vector3(
        targetPos.x + Math.sin(this.menuOrbitTime * 0.35) * 11,
        targetPos.y + 4.4,
        targetPos.z - Math.cos(this.menuOrbitTime * 0.35) * 11
      );
      this.currentPos = Vector3.Lerp(this.currentPos, camPos, Math.min(1, dt * 2.2));
      this.currentLookAt = Vector3.Lerp(this.currentLookAt, focus, Math.min(1, dt * 3.0));
      this.camera.position.copyFrom(this.currentPos);
      this.camera.setTarget(this.currentLookAt);
      return;
    }

    const focus = targetPos.add(this.targetOffset);
    const horiz = Math.cos(this.pitch) * this.distance;
    const ideal = new Vector3(
      focus.x - Math.sin(this.yaw) * horiz,
      focus.y + Math.sin(this.pitch) * this.distance,
      focus.z - Math.cos(this.yaw) * horiz
    );

    // Camera collision pull-in against solid world architecture
    const rayDir = ideal.subtract(focus);
    const rayLen = rayDir.length();
    if (rayLen > 0.2) {
      const ray = new Ray(focus, rayDir.scale(1 / rayLen), rayLen);
      const hit = this.scene.pickWithRay(ray, (m) => m.isPickable && m.metadata?.cameraCollider === true);
      if (hit?.hit && hit.distance < rayLen && hit.distance > 1.2) {
        ideal.copyFrom(focus.add(rayDir.scale((hit.distance - 0.35) / rayLen)));
      }
    }

    // Smooth spring interpolation
    const t = Math.min(1, dt * 9.5);
    this.currentPos = Vector3.Lerp(this.currentPos, ideal, t);
    this.currentLookAt = Vector3.Lerp(this.currentLookAt, focus, Math.min(1, dt * 14));

    this.camera.position.copyFrom(this.currentPos);

    if (this.shakeTimer > 0 && allowShake) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shakeStrength;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeStrength;
    }

    this.camera.setTarget(this.currentLookAt);
  }
}
