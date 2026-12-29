import {
  Color3,
  DirectionalLight,
  Effect,
  HemisphericLight,
  Matrix,
  Mesh,
  MeshBuilder,
  MirrorTexture,
  PBRMaterial,
  Plane,
  PointLight,
  type Scene,
  ShaderMaterial,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { getEchoesForSector } from '../game/data/narrative';
import type { SectorId } from '../game/types';
import type { PBRMaterialLibrary } from './PBRMaterialLibrary';
import type { FogLightSource } from './VolumetricFogPipeline';

export interface Echo3D {
  id: string;
  title: string;
  speaker: string;
  memory: string;
  pos: Vector3;
  orbMat: PBRMaterial;
  discovered: boolean;
}

const LAMP_SHAFT_SHADER = 'afterlightLampShaft';

const LAMP_SHAFT_VERT = /* glsl */ `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec2 uv;
  uniform mat4 world;
  uniform mat4 worldViewProjection;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main(void) {
    vUv = uv;
    vNormalW = normalize(mat3(world) * normal);
    vec4 wp = world * vec4(position, 1.0);
    vPosW = wp.xyz;
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }
`;

const LAMP_SHAFT_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  uniform vec3 uColor;
  uniform vec3 uCameraPos;
  uniform float uIntensity;
  void main(void) {
    vec3 viewDir = normalize(uCameraPos - vPosW);
    // Soft Fresnel edge fade removes hard geometric cylinder silhouette completely
    float ndotv = abs(dot(normalize(vNormalW), viewDir));
    float edgeFade = pow(clamp(ndotv, 0.0, 1.0), 2.35);
    // Vertical feather from fixture (top) down to wet street pool (bottom)
    float vertFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
    float alpha = edgeFade * vertFade * uIntensity;
    gl_FragColor = vec4(uColor * alpha * 1.4, alpha);
  }
`;

export interface RippleSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface BoxCollider {
  id: string;
  mesh: Mesh;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  kind: 'solid' | 'phase' | 'moving' | 'barrier';
  enabled: boolean;
  basePos?: Vector3;
  moveOffset?: Vector3;
  speed?: number;
  phaseOffset?: number;
  simTime?: number;
  deltaX?: number;
  deltaY?: number;
  deltaZ?: number;
}

export interface Hazard3D {
  id: string;
  kind: 'drone' | 'laser' | 'shock' | 'barrier' | 'water';
  root: TransformNode;
  hitCenter: Vector3;
  halfSize: Vector3;
  basePos: Vector3;
  moveOffset: Vector3;
  speed: number;
  cycleOn: number;
  cycleOff: number;
  simTime: number;
  isDangerous: boolean;
  beamMesh?: Mesh;
  glowMat?: PBRMaterial;
}

export interface Fragment3D {
  id: string;
  label: string;
  root: TransformNode;
  pos: Vector3;
  collected: boolean;
}

export interface Checkpoint3D {
  id: string;
  label: string;
  pos: Vector3;
  orbMesh: Mesh;
  orbMat: PBRMaterial;
  activated: boolean;
}

export interface Terminal3D {
  id: string;
  title: string;
  message: string;
  pos: Vector3;
}

export interface BuiltSector3D {
  sectorId: SectorId;
  code: string;
  title: string;
  subtitle: string;
  objective: string;
  spawn: Vector3;
  exitPos: Vector3;
  exitLabel: string;
  isFinalRelay: boolean;
  exitBeaconOrb: Mesh;
  exitBeaconBeam: Mesh;
  exitBeaconMat: PBRMaterial;
  waterY: number;
  rainIntensity: number;
  colliders: BoxCollider[];
  hazards: Hazard3D[];
  fragments: Fragment3D[];
  checkpoints: Checkpoint3D[];
  terminals: Terminal3D[];
  echoes: Echo3D[];
  rippleSurfaces: RippleSurface[];
  rotatingProps: { node: TransformNode; axis: 'x' | 'y' | 'z'; speed: number }[];
  mirrorTextures: MirrorTexture[];
  shadowGenerator: ShadowGenerator;
  fogLights: FogLightSource[];
  lampLightPositions: { pos: Vector3; warm: boolean }[];
  fogConfig: {
    density: number;
    heightFalloff: number;
    baseHeight: number;
    fogColor: Color3;
    scatterColor: Color3;
  };
  rootNode: TransformNode;
  dispose: () => void;
}

/** Collects transforms and flushes them as a single thin-instanced Babylon Mesh. */
class ThinInstanceBatch {
  private matrices: number[] = [];
  private tmpMat = Matrix.Identity();

  addBox(x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY = 0, rotX = 0, rotZ = 0): void {
    const q = Matrix.RotationYawPitchRoll(rotY, rotX, rotZ);
    const s = Matrix.Scaling(sx, sy, sz);
    const t = Matrix.Translation(x, y, z);
    s.multiplyToRef(q, this.tmpMat);
    this.tmpMat.multiplyToRef(t, this.tmpMat);
    for (let i = 0; i < 16; i++) this.matrices.push(this.tmpMat.m[i]);
  }

  get count(): number {
    return this.matrices.length / 16;
  }

  flush(
    scene: Scene,
    name: string,
    shape: 'box' | 'cylinder',
    mat: PBRMaterial,
    parent: TransformNode,
    reflectedList?: Mesh[],
    shadowGen?: ShadowGenerator,
    receiveShadows = false
  ): Mesh | null {
    if (this.matrices.length === 0) return null;
    const mesh =
      shape === 'box'
        ? MeshBuilder.CreateBox(name, { size: 1 }, scene)
        : MeshBuilder.CreateCylinder(name, { diameter: 1, height: 1, tessellation: 10 }, scene);
    mesh.material = mat;
    mesh.parent = parent;
    mesh.receiveShadows = receiveShadows;
    mesh.thinInstanceSetBuffer('matrix', new Float32Array(this.matrices), 16, true);
    mesh.thinInstanceRefreshBoundingInfo(true);
    mesh.isPickable = false;
    if (shadowGen) shadowGen.addShadowCaster(mesh);
    if (reflectedList) reflectedList.push(mesh);
    return mesh;
  }
}

export function buildSector3D(
  scene: Scene,
  sectorId: SectorId,
  mats: PBRMaterialLibrary,
  reflectionSize: number,
  reflectionRefreshRate: number,
  shadowMapSize: number,
  collectedIds: string[],
  vesperMeshes: Mesh[]
): BuiltSector3D {
  const rootNode = new TransformNode(`sector_${sectorId}_root`, scene);
  const colliders: BoxCollider[] = [];
  const hazards: Hazard3D[] = [];
  const fragments: Fragment3D[] = [];
  const checkpoints: Checkpoint3D[] = [];
  const terminals: Terminal3D[] = [];
  const rippleSurfaces: RippleSurface[] = [];
  const rotatingProps: { node: TransformNode; axis: 'x' | 'y' | 'z'; speed: number }[] = [];
  const mirrorTextures: MirrorTexture[] = [];
  const reflectedMeshes: Mesh[] = [...vesperMeshes];
  const fogLights: FogLightSource[] = [];
  const lampLightPositions: { pos: Vector3; warm: boolean }[] = [];
  const localDisposables: { dispose: () => void }[] = [];

  if (!Effect.ShadersStore[`${LAMP_SHAFT_SHADER}VertexShader`]) {
    Effect.ShadersStore[`${LAMP_SHAFT_SHADER}VertexShader`] = LAMP_SHAFT_VERT;
    Effect.ShadersStore[`${LAMP_SHAFT_SHADER}FragmentShader`] = LAMP_SHAFT_FRAG;
  }

  // Thin-instance batches for dramatic draw-call reduction!
  const ledgeBatch = new ThinInstanceBatch();
  const trimBatch = new ThinInstanceBatch();
  const frameBatch = new ThinInstanceBatch();
  const glassBatch = new ThinInstanceBatch();
  const winWarmBatch = new ThinInstanceBatch();
  const winCoolBatch = new ThinInstanceBatch();
  const steelDetailBatch = new ThinInstanceBatch();
  const oxidizedBatch = new ThinInstanceBatch();
  const concretePropBatch = new ThinInstanceBatch();
  const chevronBatch = new ThinInstanceBatch();
  const cyanStripBatch = new ThinInstanceBatch();
  const amberStripBatch = new ThinInstanceBatch();
  const pipeBatch = new ThinInstanceBatch();

  // Primary moonlight / core lighting + shadows
  const hemi = new HemisphericLight(`s${sectorId}_hemi`, new Vector3(0, 1, 0), scene);
  hemi.intensity = sectorId === 2 ? 0.42 : sectorId === 3 ? 0.44 : 0.46;
  hemi.diffuse = sectorId === 3 ? new Color3(0.42, 0.58, 0.82) : new Color3(0.32, 0.56, 0.78);
  hemi.groundColor = new Color3(0.06, 0.1, 0.16);
  hemi.parent = rootNode;

  const dirLight = new DirectionalLight(
    `s${sectorId}_dir`,
    new Vector3(-0.35, -0.78, 0.52).normalize(),
    scene
  );
  dirLight.position = new Vector3(18, 38, -22);
  dirLight.intensity = sectorId === 3 ? 1.45 : 1.3;
  dirLight.diffuse = sectorId === 3 ? new Color3(0.76, 0.86, 1.0) : new Color3(0.56, 0.78, 0.96);
  dirLight.parent = rootNode;

  const shadowGenerator = new ShadowGenerator(shadowMapSize, dirLight);
  shadowGenerator.useBlurExponentialShadowMap = true;
  shadowGenerator.blurKernel = shadowMapSize >= 1024 ? 14 : 8;
  shadowGenerator.bias = 0.0005;

  const addPlatform = (
    id: string,
    cx: number,
    topY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: PBRMaterial,
    kind: BoxCollider['kind'] = 'solid',
    opts?: { moveOffset?: Vector3; speed?: number; phaseOffset?: number; skipTrim?: boolean }
  ): BoxCollider => {
    const cy = topY - h / 2;
    const mesh = MeshBuilder.CreateBox(id, { width: w, height: h, depth: d }, scene);
    mesh.position.set(cx, cy, cz);
    mesh.material = kind === 'phase' ? mats.phaseBridgeGhost : mat;
    mesh.receiveShadows = true;
    mesh.parent = rootNode;
    mesh.metadata = { cameraCollider: kind === 'solid' };
    shadowGenerator.addShadowCaster(mesh);
    reflectedMeshes.push(mesh);

    // Batch static trim strips into thin instances (moving/phase keep parented strips)
    if (!opts?.skipTrim) {
      if (kind === 'solid') {
        trimBatch.addBox(cx - w / 2 + 0.07, topY - 0.05, cz, 0.14, 0.12, d + 0.06);
        trimBatch.addBox(cx + w / 2 - 0.07, topY - 0.05, cz, 0.14, 0.12, d + 0.06);
      } else {
        const stripMat = kind === 'phase' ? mats.emissiveCyan : mats.brushedSteel;
        const sL = MeshBuilder.CreateBox(`${id}_trimL`, { width: 0.14, height: 0.1, depth: d + 0.06 }, scene);
        sL.position.set(-w / 2 + 0.07, h / 2 - 0.04, 0);
        sL.material = stripMat;
        sL.parent = mesh;
        const sR = MeshBuilder.CreateBox(`${id}_trimR`, { width: 0.14, height: 0.1, depth: d + 0.06 }, scene);
        sR.position.set(w / 2 - 0.07, h / 2 - 0.04, 0);
        sR.material = stripMat;
        sR.parent = mesh;
      }
    }

    const col: BoxCollider = {
      id,
      mesh,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minY: cy - h / 2,
      maxY: topY,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      kind,
      enabled: kind !== 'phase',
      basePos: new Vector3(cx, cy, cz),
      moveOffset: opts?.moveOffset,
      speed: opts?.speed ?? 1.0,
      phaseOffset: opts?.phaseOffset ?? 0,
      simTime: opts?.phaseOffset ?? 0,
      deltaX: 0,
      deltaY: 0,
      deltaZ: 0,
    };
    colliders.push(col);
    return col;
  };

  // Helper: add metal safety railing run (instanced posts + top/mid bars)
  const addRailingRun = (x: number, y: number, zStart: number, zEnd: number) => {
    const len = Math.abs(zEnd - zStart);
    const zMid = (zStart + zEnd) * 0.5;
    steelDetailBatch.addBox(x, y + 1.05, zMid, 0.06, 0.06, len);
    steelDetailBatch.addBox(x, y + 0.55, zMid, 0.04, 0.04, len);
    const steps = Math.max(2, Math.floor(len / 3.2));
    for (let i = 0; i <= steps; i++) {
      const pz = zStart + (zEnd - zStart) * (i / steps);
      steelDetailBatch.addBox(x, y + 0.52, pz, 0.065, 1.05, 0.065);
    }
  };

  // Soft Fresnel-feathered street lamp volumetric light shaft shader
  const addStreetLamp = (x: number, y: number, z: number, warm = true) => {
    const lamp = new TransformNode(`lamp_${x}_${z}`, scene);
    lamp.parent = rootNode;
    lamp.position.set(x, y, z);

    const pole = MeshBuilder.CreateCylinder('pole', { diameterTop: 0.14, diameterBottom: 0.24, height: 5.8, tessellation: 10 }, scene);
    pole.position.y = 2.9;
    pole.material = mats.paintedMetal;
    pole.parent = lamp;
    shadowGenerator.addShadowCaster(pole);
    reflectedMeshes.push(pole);

    const armDir = z > 0 ? -1 : 1;
    const arm = MeshBuilder.CreateBox('arm', { width: 0.14, height: 0.14, depth: 1.9 }, scene);
    arm.position.set(0, 5.7, armDir * 0.9);
    arm.material = mats.brushedSteel;
    arm.parent = lamp;

    const housing = MeshBuilder.CreateBox('housing', { width: 0.56, height: 0.18, depth: 0.88 }, scene);
    housing.position.set(0, 5.62, armDir * 1.55);
    housing.material = mats.characterArmor;
    housing.parent = lamp;

    const bulb = MeshBuilder.CreateBox('bulb', { width: 0.42, height: 0.08, depth: 0.7 }, scene);
    bulb.position.set(0, 5.51, armDir * 1.55);
    bulb.material = warm ? mats.emissiveAmber : mats.emissiveCyan;
    bulb.parent = lamp;
    reflectedMeshes.push(bulb);

    // Custom GLSL Fresnel + vertical feathered volumetric light shaft
    const cone = MeshBuilder.CreateCylinder('beam_cone', { diameterTop: 0.45, diameterBottom: 5.6, height: 5.4, tessellation: 28, hasRings: true }, scene);
    cone.position.set(0, 2.8, armDir * 1.55);
    const shaftMat = new ShaderMaterial(`shaft_mat_${x}_${z}`, scene, LAMP_SHAFT_SHADER, {
      attributes: ['position', 'normal', 'uv'],
      uniforms: ['world', 'worldViewProjection', 'uColor', 'uCameraPos', 'uIntensity'],
      needAlphaBlending: true,
    });
    shaftMat.setColor3('uColor', warm ? new Color3(1.0, 0.72, 0.34) : new Color3(0.32, 0.9, 1.0));
    shaftMat.setFloat('uIntensity', 0.15);
    shaftMat.backFaceCulling = false;
    shaftMat.disableDepthWrite = true;
    shaftMat.onBindObservable.add(() => {
      const cam = scene.activeCamera;
      if (cam) shaftMat.setVector3('uCameraPos', cam.globalPosition);
    });
    cone.material = shaftMat;
    cone.isPickable = false;
    cone.parent = lamp;
    localDisposables.push(shaftMat);

    const lightWorldPos = new Vector3(x, y + 5.2, z + armDir * 1.55);
    lampLightPositions.push({ pos: lightWorldPos, warm });

    if (fogLights.length < 6) {
      const pl = new PointLight(`pl_lamp_${x}_${z}`, lightWorldPos, scene);
      pl.diffuse = warm ? new Color3(1.0, 0.72, 0.38) : new Color3(0.36, 0.92, 1.0);
      pl.intensity = 20;
      pl.range = 25;
      pl.parent = rootNode;
      fogLights.push({
        position: pl.position.clone(),
        color: pl.diffuse.clone(),
        intensity: 1.0,
      });
    }
  };

  // Multi-storey building with varied brick/concrete/metal facades, recessed glass windows, fire escapes, storefronts, pipes & HVAC
  const addBuilding = (x: number, baseY: number, z: number, w: number, h: number, d: number, seed: number) => {
    const main = MeshBuilder.CreateBox(`bldg_${x}_${z}`, { width: w, height: h, depth: d }, scene);
    main.position.set(x, baseY + h / 2, z);
    const matChoice = Math.abs(seed) % 3;
    main.material =
      matChoice === 0 ? mats.crackedConcrete : matChoice === 1 ? mats.brick : mats.paintedMetal;
    main.receiveShadows = true;
    main.parent = rootNode;
    shadowGenerator.addShadowCaster(main);
    reflectedMeshes.push(main);

    // Stone foundation plinth
    ledgeBatch.addBox(x, baseY + 0.5, z, w + 0.25, 1.0, d + 0.25);

    // Cornice ledge bands (thin-instanced)
    for (let cy = 4.2; cy < h; cy += 4.2) {
      ledgeBatch.addBox(x, baseY + cy, z, w + 0.48, 0.28, d + 0.48);
    }
    // Parapet cap
    ledgeBatch.addBox(x, baseY + h + 0.35, z, w + 0.55, 0.7, d + 0.55);

    const faceDir = z > 0 ? -1 : 1;
    const faceZ = z + faceDir * (d / 2);

    // Ground-floor storefront awning overhang + dark dirty glass shopfront
    oxidizedBatch.addBox(x, baseY + 3.55, faceZ + faceDir * 0.65, w * 0.88, 0.16, 1.35);
    glassBatch.addBox(x, baseY + 1.85, faceZ + faceDir * 0.04, w * 0.72, 2.5, 0.08);

    // Vertical drainage pipe on facade corner
    pipeBatch.addBox(x - w * 0.44, baseY + h * 0.5, faceZ + faceDir * 0.16, 0.18, h, 0.18);

    // Cantilevered fire-escape balconies on alternating buildings
    if (matChoice !== 2 && h >= 14) {
      for (let by = 7.4; by < h - 3; by += 7.6) {
        steelDetailBatch.addBox(x + w * 0.2, baseY + by, faceZ + faceDir * 0.78, 3.2, 0.14, 1.3);
        steelDetailBatch.addBox(x + w * 0.2, baseY + by + 0.95, faceZ + faceDir * 1.4, 3.2, 0.06, 0.06);
        steelDetailBatch.addBox(x + w * 0.2 - 1.55, baseY + by + 0.48, faceZ + faceDir * 1.4, 0.06, 0.96, 0.06);
        steelDetailBatch.addBox(x + w * 0.2 + 1.55, baseY + by + 0.48, faceZ + faceDir * 1.4, 0.06, 0.96, 0.06);
      }
    }

    // Recessed window bays: outer frame + reflective glass pane + selective warm/cool interior glow
    const cols = Math.max(2, Math.floor(w / 2.7));
    const rows = Math.max(2, Math.floor((h - 3.5) / 3.8));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = Math.sin(r * 19.7 + c * 43.3 + seed * 7.1);
        const wx = x - w / 2 + (c + 0.5) * (w / cols);
        const wy = baseY + 5.2 + r * 3.8;
        frameBatch.addBox(wx, wy, faceZ + faceDir * 0.06, 1.48, 2.08, 0.14);
        frameBatch.addBox(wx, wy - 1.02, faceZ + faceDir * 0.14, 1.62, 0.14, 0.28);
        frameBatch.addBox(wx, wy, faceZ + faceDir * 0.1, 0.07, 1.95, 0.1);

        if (hash > 0.35) {
          winWarmBatch.addBox(wx, wy, faceZ + faceDir * 0.04, 1.24, 1.84, 0.08);
        } else if (hash > -0.15) {
          winCoolBatch.addBox(wx, wy, faceZ + faceDir * 0.04, 1.24, 1.84, 0.08);
        } else {
          glassBatch.addBox(wx, wy, faceZ + faceDir * 0.05, 1.24, 1.84, 0.06);
        }
      }
    }

    // Rooftop HVAC & antenna silhouette (instanced)
    steelDetailBatch.addBox(x + w * 0.18, baseY + h + 0.9, z, Math.min(2.8, w * 0.34), 1.2, 2.1);
    oxidizedBatch.addBox(x - w * 0.22, baseY + h + 2.4, z, 0.16, 4.6, 0.16);
  };

  // Abandoned rain-soaked 3D sedan parked along wet street shoulders
  const addAbandonedCar = (x: number, y: number, z: number, yaw = 0) => {
    const car = new TransformNode(`car_${x}_${z}`, scene);
    car.parent = rootNode;
    car.position.set(x, y, z);
    car.rotation.y = yaw;

    const lower = MeshBuilder.CreateBox('car_lower', { width: 1.9, height: 0.68, depth: 4.3 }, scene);
    lower.position.y = 0.68;
    lower.material = mats.vehicleBody;
    lower.parent = car;
    shadowGenerator.addShadowCaster(lower);
    reflectedMeshes.push(lower);

    const cabin = MeshBuilder.CreateBox('car_cabin', { width: 1.66, height: 0.58, depth: 2.15 }, scene);
    cabin.position.set(0, 1.28, -0.2);
    cabin.material = mats.dirtyGlass;
    cabin.parent = car;
    reflectedMeshes.push(cabin);

    const roof = MeshBuilder.CreateBox('car_roof', { width: 1.62, height: 0.1, depth: 1.95 }, scene);
    roof.position.set(0, 1.59, -0.2);
    roof.material = mats.vehicleBody;
    roof.parent = car;

    for (const [wx, wz] of [[-0.95, 1.32], [0.95, 1.32], [-0.95, -1.32], [0.95, -1.32]]) {
      const wheel = MeshBuilder.CreateCylinder('car_wheel', { diameter: 0.66, height: 0.24, tessellation: 14 }, scene);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.34, wz);
      wheel.material = mats.rubberTire;
      wheel.parent = car;
    }

    // Restrained glowing amber hazard tail-lights reflecting in wet asphalt!
    for (const lx of [-0.68, 0.68]) {
      const tail = MeshBuilder.CreateBox('car_tail', { width: 0.32, height: 0.12, depth: 0.08 }, scene);
      tail.position.set(lx, 0.78, -2.16);
      tail.material = mats.emissiveAmber;
      tail.parent = car;
      reflectedMeshes.push(tail);
    }
  };

  // Helper: planar MirrorTexture reflector respecting quality refreshRate
  const createPlanarReflector = (
    name: string,
    cx: number,
    y: number,
    cz: number,
    w: number,
    d: number,
    baseTint: Color3,
    alpha: number,
    roughness: number,
    bumpScale = 0.06,
    addAsRippleSurface = true
  ) => {
    const plane = MeshBuilder.CreateGround(name, { width: w, height: d, subdivisions: 2 }, scene);
    plane.position.set(cx, y, cz);
    plane.parent = rootNode;
    plane.receiveShadows = true;

    const mat = new PBRMaterial(`${name}_mat`, scene);
    mat.albedoColor = baseTint;
    mat.metallic = 0.72;
    mat.roughness = roughness;
    mat.alpha = alpha;
    mat.environmentIntensity = 1.1;
    if (alpha < 0.99) {
      mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    }

    const mirror = new MirrorTexture(`${name}_mirror`, reflectionSize, scene, true);
    mirror.mirrorPlane = new Plane(0, -1, 0, y);
    mirror.renderList = reflectedMeshes;
    mirror.level = 0.72;
    mirror.adaptiveBlurKernel = 8;
    mirror.refreshRate = reflectionRefreshRate === 1 ? 1 : 2;

    mat.reflectionTexture = mirror;
    mat.bumpTexture = mats.waterNormalTex;
    mat.bumpTexture.level = bumpScale;

    plane.material = mat;
    mirrorTextures.push(mirror);
    localDisposables.push(mat);

    if (addAsRippleSurface) {
      rippleSurfaces.push({
        minX: cx - w / 2 + 0.4,
        maxX: cx + w / 2 - 0.4,
        minZ: cz - d / 2 + 0.4,
        maxZ: cz + d / 2 - 0.4,
        y: y + 0.02,
      });
    }
    return plane;
  };

  // Collectible Signal Fragment
  const addFragment = (id: string, label: string, x: number, y: number, z: number) => {
    const fRoot = new TransformNode(`frag_${id}`, scene);
    fRoot.parent = rootNode;
    fRoot.position.set(x, y, z);

    const crystal = MeshBuilder.CreatePolyhedron('crystal', { type: 1, size: 0.56 }, scene);
    crystal.material = mats.emissiveAmber;
    crystal.parent = fRoot;
    reflectedMeshes.push(crystal);

    const ring1 = MeshBuilder.CreateTorus('f_ring1', { diameter: 1.55, thickness: 0.055, tessellation: 28 }, scene);
    ring1.material = mats.emissiveCyan;
    ring1.parent = fRoot;
    reflectedMeshes.push(ring1);

    const ring2 = MeshBuilder.CreateTorus('f_ring2', { diameter: 1.15, thickness: 0.04, tessellation: 24 }, scene);
    ring2.rotation.x = Math.PI * 0.4;
    ring2.material = mats.emissiveAmber;
    ring2.parent = fRoot;

    rotatingProps.push({ node: crystal, axis: 'y', speed: 1.6 });
    rotatingProps.push({ node: ring1, axis: 'z', speed: 1.1 });
    rotatingProps.push({ node: ring2, axis: 'x', speed: -1.4 });

    const collected = collectedIds.includes(id);
    fRoot.setEnabled(!collected);
    fragments.push({ id, label, root: fRoot, pos: new Vector3(x, y, z), collected });
  };

  const addCheckpoint = (id: string, label: string, x: number, y: number, z: number) => {
    const cpRoot = new TransformNode(`cp_${id}`, scene);
    cpRoot.parent = rootNode;
    cpRoot.position.set(x, y, z);

    const base = MeshBuilder.CreateCylinder('cp_base', { diameterTop: 0.7, diameterBottom: 0.9, height: 0.25, tessellation: 12 }, scene);
    base.position.y = 0.12;
    base.material = mats.brushedSteel;
    base.parent = cpRoot;

    const post = MeshBuilder.CreateCylinder('cp_post', { diameter: 0.18, height: 1.8, tessellation: 10 }, scene);
    post.position.y = 1.05;
    post.material = mats.paintedMetal;
    post.parent = cpRoot;

    const orbMat = new PBRMaterial(`cp_orb_mat_${id}`, scene);
    orbMat.albedoColor = new Color3(0.35, 0.48, 0.6);
    orbMat.emissiveColor = new Color3(0.2, 0.55, 0.7);
    orbMat.emissiveIntensity = 0.8;
    localDisposables.push(orbMat);

    const orb = MeshBuilder.CreateSphere('cp_orb', { diameter: 0.42, segments: 12 }, scene);
    orb.position.y = 2.05;
    orb.material = orbMat;
    orb.parent = cpRoot;
    reflectedMeshes.push(orb);

    checkpoints.push({ id, label, pos: new Vector3(x, y, z), orbMesh: orb, orbMat, activated: false });
  };

  const addTerminal = (id: string, title: string, message: string, x: number, y: number, z: number) => {
    const tRoot = new TransformNode(`term_${id}`, scene);
    tRoot.parent = rootNode;
    tRoot.position.set(x, y, z);

    const stand = MeshBuilder.CreateBox('t_stand', { width: 0.78, height: 1.38, depth: 0.46 }, scene);
    stand.position.y = 0.69;
    stand.material = mats.electronics;
    stand.parent = tRoot;
    shadowGenerator.addShadowCaster(stand);

    const screen = MeshBuilder.CreateBox('t_screen', { width: 0.68, height: 0.44, depth: 0.08 }, scene);
    screen.position.set(0, 1.34, -0.22);
    screen.rotation.x = -0.35;
    screen.material = mats.emissiveCyan;
    screen.parent = tRoot;
    reflectedMeshes.push(screen);

    terminals.push({ id, title, message, pos: new Vector3(x, y, z) });
  };

  const addDrone = (id: string, x: number, y: number, z: number, moveOffset: Vector3, speed: number) => {
    const dRoot = new TransformNode(`drone_${id}`, scene);
    dRoot.parent = rootNode;
    dRoot.position.set(x, y, z);

    const hull = MeshBuilder.CreateBox('d_hull', { width: 1.5, height: 0.48, depth: 0.9 }, scene);
    hull.material = mats.brushedSteel;
    hull.parent = dRoot;
    reflectedMeshes.push(hull);

    const wingL = MeshBuilder.CreateBox('d_wingL', { width: 0.7, height: 0.14, depth: 1.35 }, scene);
    wingL.position.x = -0.9;
    wingL.material = mats.paintedMetal;
    wingL.parent = dRoot;

    const wingR = MeshBuilder.CreateBox('d_wingR', { width: 0.7, height: 0.14, depth: 1.35 }, scene);
    wingR.position.x = 0.9;
    wingR.material = mats.paintedMetal;
    wingR.parent = dRoot;

    const eyeMat = new PBRMaterial(`drone_eye_${id}`, scene);
    eyeMat.albedoColor = new Color3(1.0, 0.25, 0.35);
    eyeMat.emissiveColor = new Color3(1.0, 0.22, 0.32);
    eyeMat.emissiveIntensity = 2.6;
    localDisposables.push(eyeMat);

    const eye = MeshBuilder.CreateSphere('d_eye', { diameter: 0.42, segments: 12 }, scene);
    eye.position.set(0, -0.04, 0.44);
    eye.material = eyeMat;
    eye.parent = dRoot;

    hazards.push({
      id,
      kind: 'drone',
      root: dRoot,
      hitCenter: new Vector3(x, y, z),
      halfSize: new Vector3(1.05, 0.52, 0.75),
      basePos: new Vector3(x, y, z),
      moveOffset,
      speed,
      cycleOn: 99,
      cycleOff: 0,
      simTime: 0,
      isDangerous: true,
      glowMat: eyeMat,
    });
  };

  const addLaserGate = (
    id: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    kind: 'laser' | 'shock' | 'barrier',
    cycleOn = 2.0,
    cycleOff = 1.4
  ) => {
    const gRoot = new TransformNode(`gate_${id}`, scene);
    gRoot.parent = rootNode;
    gRoot.position.set(x, y, z);

    const capL = MeshBuilder.CreateBox('capL', { width: 0.45, height, depth: 0.45 }, scene);
    capL.position.set(-width / 2, height / 2, 0);
    capL.material = mats.oxidizedMetal;
    capL.parent = gRoot;
    const capR = MeshBuilder.CreateBox('capR', { width: 0.45, height, depth: 0.45 }, scene);
    capR.position.set(width / 2, height / 2, 0);
    capR.material = mats.oxidizedMetal;
    capR.parent = gRoot;

    const beamMat = new PBRMaterial(`gate_mat_${id}`, scene);
    const col =
      kind === 'shock'
        ? new Color3(0.32, 0.88, 1.0)
        : kind === 'barrier'
        ? new Color3(1.0, 0.68, 0.25)
        : new Color3(1.0, 0.22, 0.34);
    beamMat.albedoColor = col;
    beamMat.emissiveColor = col;
    beamMat.emissiveIntensity = 2.6;
    beamMat.alpha = kind === 'barrier' ? 0.54 : 0.82;
    beamMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    localDisposables.push(beamMat);

    const beam = MeshBuilder.CreateBox('beam', { width: width - 0.3, height: height - 0.25, depth: 0.16 }, scene);
    beam.position.y = height / 2;
    beam.material = beamMat;
    beam.parent = gRoot;
    reflectedMeshes.push(beam);

    hazards.push({
      id,
      kind,
      root: gRoot,
      hitCenter: new Vector3(x, y + height / 2, z),
      halfSize: new Vector3(width / 2 - 0.15, height / 2, 0.45),
      basePos: new Vector3(x, y, z),
      moveOffset: Vector3.Zero(),
      speed: 1,
      cycleOn,
      cycleOff,
      simTime: 0,
      isDangerous: true,
      beamMesh: beam,
      glowMat: beamMat,
    });
  };

  const buildExitBeacon = (x: number, y: number, z: number, isFinal: boolean) => {
    const bRoot = new TransformNode(`exit_beacon_${sectorId}`, scene);
    bRoot.parent = rootNode;
    bRoot.position.set(x, y, z);

    const scale = isFinal ? 1.55 : 1.0;
    const base = MeshBuilder.CreateCylinder('eb_base', { diameterTop: 2.2 * scale, diameterBottom: 2.8 * scale, height: 0.45, tessellation: 20 }, scene);
    base.position.y = 0.22;
    base.material = mats.brushedSteel;
    base.parent = bRoot;
    reflectedMeshes.push(base);

    const arch = MeshBuilder.CreateTorus('eb_arch', { diameter: 3.4 * scale, thickness: 0.22, tessellation: 32 }, scene);
    arch.position.y = 2.6 * scale;
    arch.material = mats.paintedMetal;
    arch.parent = bRoot;
    reflectedMeshes.push(arch);
    rotatingProps.push({ node: arch, axis: 'y', speed: isFinal ? 0.55 : 0.28 });

    const orbMat = new PBRMaterial(`eb_orb_mat_${sectorId}`, scene);
    orbMat.albedoColor = new Color3(0.3, 0.45, 0.6);
    orbMat.emissiveColor = new Color3(0.25, 0.5, 0.7);
    orbMat.emissiveIntensity = 0.9;
    localDisposables.push(orbMat);

    const orb = MeshBuilder.CreatePolyhedron('eb_orb', { type: 1, size: 0.72 * scale }, scene);
    orb.position.y = 2.6 * scale;
    orb.material = orbMat;
    orb.parent = bRoot;
    reflectedMeshes.push(orb);
    rotatingProps.push({ node: orb, axis: 'y', speed: 1.4 });

    const beam = MeshBuilder.CreateCylinder('eb_beam', { diameterTop: 0.55 * scale, diameterBottom: 1.35 * scale, height: 42, tessellation: 16 }, scene);
    beam.position.y = 21;
    beam.material = mats.emissiveCyan;
    beam.isVisible = false;
    beam.isPickable = false;
    beam.parent = bRoot;

    return { orb, beam, orbMat };
  };

  let code = 'SECTOR 01';
  let title = 'THE QUIET DISTRICT';
  let subtitle = '02:17 AM — Surface Perimeter';
  let objective = 'Recover 3 Signal Fragments and activate the Sector Relay';
  let spawn = new Vector3(0, 0.2, -3);
  let exitPos = new Vector3(0, 0, 62);
  let exitLabel = 'DESCEND TO ARCHIVE';
  let isFinalRelay = false;
  let waterY = -5;
  let rainIntensity = 1.0;
  let fogConfig = {
    density: 0.019,
    heightFalloff: 0.14,
    baseHeight: 0.4,
    fogColor: new Color3(0.045, 0.105, 0.18),
    scatterColor: new Color3(0.16, 0.48, 0.62),
  };

  if (sectorId === 1) {
    // ============ SECTOR 01 — THE QUIET DISTRICT ============
    code = 'SECTOR 01';
    title = 'THE QUIET DISTRICT';
    subtitle = '02:17 AM — Surface Perimeter';
    objective = 'Recover 3 Signal Fragments and activate the Sector Relay';
    spawn = new Vector3(0, 0.2, -3);
    exitPos = new Vector3(0, 0, 62);
    exitLabel = 'DESCEND TO ARCHIVE';
    waterY = -5;
    rainIntensity = 1.0;

    // Road segment A (z: -9 .. 33) + North Plaza (z: 45 .. 67)
    addPlatform('s1_road_a', 0, 0, 12, 16, 1.2, 42, mats.wetAsphalt, 'solid');
    addPlatform('s1_plaza_n', 0, 0, 56, 18, 1.2, 22, mats.wetAsphalt, 'solid');

    // CRITICAL FIX: Split planar reflectors strictly onto solid ground (NO floating mirror over z: 33..45 gap!)
    createPlanarReflector('s1_road_mirror_a', 0, 0.015, 12, 15.6, 41.6, new Color3(0.04, 0.075, 0.12), 0.42, 0.09, 0.055, true);
    createPlanarReflector('s1_road_mirror_n', 0, 0.015, 56, 17.6, 21.6, new Color3(0.04, 0.075, 0.12), 0.42, 0.09, 0.055, true);

    // Damp concrete sidewalks framing avenue
    addPlatform('s1_side_l', -9.2, 0.25, 28, 3.2, 1.5, 92, mats.dampConcrete, 'solid');
    addPlatform('s1_side_r', 9.2, 0.25, 28, 3.2, 1.5, 92, mats.dampConcrete, 'solid');
    // Curb safety railings along road edges
    addRailingRun(-7.75, 0.25, -4, 30);
    addRailingRun(7.75, 0.25, -4, 30);
    addRailingRun(-7.75, 0.25, 46, 66);
    addRailingRun(7.75, 0.25, 46, 66);

    // Chrono Shift Phase Bridges spanning the open gap (z: 33..45)
    addPlatform('s1_phase_1', 0, 0.1, 35.8, 6.2, 0.4, 4.4, mats.phaseBridgeGhost, 'phase');
    addPlatform('s1_phase_2', 0, 0.3, 41.8, 6.2, 0.4, 4.4, mats.phaseBridgeGhost, 'phase');

    // Warning chevron markers at the gap edge!
    chevronBatch.addBox(0, 0.03, 32.6, 6.4, 0.04, 0.65);
    chevronBatch.addBox(0, 0.03, 45.4, 6.4, 0.04, 0.65);

    // Elevated balcony steps for Fragment I
    addPlatform('s1_step_1', -5.4, 1.15, 11, 4.2, 0.5, 4.0, mats.crackedConcrete, 'solid');
    addPlatform('s1_step_2', -5.4, 2.35, 16.5, 4.2, 0.5, 4.2, mats.crackedConcrete, 'solid');
    addPlatform('s1_balcony_1', -5.4, 3.4, 22.5, 4.8, 0.55, 5.2, mats.paintedMetal, 'solid');

    // Phase steps on right for Fragment II
    addPlatform('s1_step_r1', 5.2, 1.25, 22, 4.0, 0.45, 4.0, mats.phaseBridgeGhost, 'phase');
    addPlatform('s1_step_r2', 5.2, 2.55, 27.5, 4.4, 0.5, 4.8, mats.paintedMetal, 'solid');

    // Moving maintenance lift for Fragment III
    addPlatform('s1_lift', -5.0, 1.5, 52, 4.2, 0.45, 4.2, mats.brushedSteel, 'moving', {
      moveOffset: new Vector3(0, 2.8, 0),
      speed: 1.1,
    });
    addPlatform('s1_sky_deck', -5.0, 4.2, 58, 5.0, 0.5, 5.0, mats.paintedMetal, 'solid');

    // Detailed multi-storey city skyline (instanced windows/frames/glass/cornices/pipes!)
    for (let z = -4; z <= 68; z += 14) {
      addBuilding(-16.5, 0, z, 10.5, 18 + ((z * 7) % 12), 11.5, z + 1);
      addBuilding(16.5, 0, z + 3, 10.5, 20 + ((z * 5) % 14), 11.5, z + 2);
    }
    // Distant skyline monoliths
    addBuilding(0, 0, 86, 22, 38, 12, 99);
    addBuilding(-24, 0, 82, 14, 34, 14, 42);
    addBuilding(24, 0, 82, 14, 30, 14, 73);

    // Streetlamps with soft Fresnel volumetric shafts
    addStreetLamp(-7.8, 0.25, 4, true);
    addStreetLamp(7.8, 0.25, 14, false);
    addStreetLamp(-7.8, 0.25, 28, true);
    addStreetLamp(7.8, 0.25, 48, false);
    addStreetLamp(-7.8, 0.25, 58, true);

    // Environmental street props: bollards, jersey barriers, abandoned crates, overhead cables
    for (const bx of [-4.2, 4.2]) {
      concretePropBatch.addBox(bx, 0.45, 7, 2.2, 0.9, 0.52);
      chevronBatch.addBox(bx, 0.72, 6.72, 1.9, 0.22, 0.04);
    }
    for (let z = 1; z <= 29; z += 7) {
      steelDetailBatch.addBox(-7.2, 0.48, z, 0.16, 0.96, 0.16);
      steelDetailBatch.addBox(7.2, 0.48, z, 0.16, 0.96, 0.16);
      amberStripBatch.addBox(-7.2, 0.85, z, 0.18, 0.08, 0.18);
    }
    // Overhead power cables spanning avenue
    for (const cz of [6, 22, 50]) {
      oxidizedBatch.addBox(0, 9.6, cz, 22, 0.06, 0.06);
      oxidizedBatch.addBox(0, 9.2, cz + 0.55, 22, 0.045, 0.045);
    }
    // Ground debris / abandoned crates, storm drains & manhole covers
    oxidizedBatch.addBox(6.0, 0.4, 3.2, 0.9, 0.8, 0.9, 0.25);
    oxidizedBatch.addBox(5.2, 0.28, 4.0, 0.6, 0.56, 0.6, -0.4);
    concretePropBatch.addBox(-6.3, 0.14, 18.5, 0.9, 0.28, 0.55, 0.3);
    steelDetailBatch.addBox(-2.1, 0.025, 16.0, 0.95, 0.03, 0.95);
    steelDetailBatch.addBox(2.4, 0.025, 53.0, 0.95, 0.03, 0.95);
    // Sidewalk benches
    oxidizedBatch.addBox(-8.9, 0.6, 12.0, 0.55, 0.45, 2.1);
    oxidizedBatch.addBox(8.9, 0.6, 20.0, 0.55, 0.45, 2.1);

    // Overhead traffic signal gantry framing the abandoned avenue
    steelDetailBatch.addBox(-7.6, 3.6, 18.0, 0.32, 7.2, 0.32);
    steelDetailBatch.addBox(7.6, 3.6, 18.0, 0.32, 7.2, 0.32);
    steelDetailBatch.addBox(0, 7.0, 18.0, 15.6, 0.34, 0.42);
    amberStripBatch.addBox(-2.6, 6.65, 17.85, 0.34, 0.34, 0.24);
    amberStripBatch.addBox(2.6, 6.65, 17.85, 0.34, 0.34, 0.24);

    // Abandoned rain-soaked 3D sedans parked on shoulders (reflecting in puddles!)
    addAbandonedCar(-5.2, 0, 1.5, 0.14);
    addAbandonedCar(5.4, 0, 14.5, -0.09);

    addDrone('s1_d1', -2.5, 2.0, 26, new Vector3(5.2, 0, 0), 1.3);
    addLaserGate('s1_l1', 0, 0, 48.5, 7.2, 3.6, 'laser', 2.0, 1.4);

    addFragment('s1_f1', 'FRAGMENT I — ECHO', -5.4, 4.7, 22.5);
    addFragment('s1_f2', 'FRAGMENT II — PULSE', 5.2, 3.85, 27.5);
    addFragment('s1_f3', 'FRAGMENT III — DRIFT', -5.0, 5.5, 58);

    addCheckpoint('s1_cp1', 'AVENUE BRIDGE', 0, 0, 31.2);
    addCheckpoint('s1_cp2', 'NORTH PLAZA', 2.4, 0, 51.5);
    addTerminal('s1_t1', 'LOG 02:17 // WATCHTOWER', 'At 02:17:04 the city grid stopped breathing. Rain froze in the air. Follow the amber signal.', -3.8, 0, 2.5);
    addTerminal('s1_t2', 'FIELD NOTE // CHRONO SHIFT', 'Press Q or SHIFT to suspend time. Phase bridges solidify and patrol drones lock into cyan stasis.', 3.5, 0, 31);
  } else if (sectorId === 2) {
    // ============ SECTOR 02 — THE FLOODED ARCHIVE ============
    code = 'SECTOR 02';
    title = 'THE FLOODED ARCHIVE';
    subtitle = '02:17 AM — Subterranean Vaults';
    objective = 'Recover 3 Signal Fragments across the flooded archive';
    spawn = new Vector3(0, 0.2, -3);
    exitPos = new Vector3(0, 0.6, 60);
    exitLabel = 'DESCEND TO CORE';
    waterY = -0.35;
    rainIntensity = 0.55;
    fogConfig = {
      density: 0.024,
      heightFalloff: 0.16,
      baseHeight: -0.2,
      fogColor: new Color3(0.03, 0.11, 0.16),
      scatterColor: new Color3(0.14, 0.58, 0.68),
    };

    createPlanarReflector('s2_water_mirror', 0, -0.35, 28, 70, 110, new Color3(0.03, 0.15, 0.22), 0.78, 0.05, 0.16, true);

    addPlatform('s2_pier_0', 0, 0, 2, 12, 1.4, 14, mats.ceramicTiles, 'solid');
    addPlatform('s2_pier_1', 0, 0.2, 13.5, 7.5, 1.4, 6.5, mats.ceramicTiles, 'solid');
    addPlatform('s2_phase_1', 0, 0.35, 20.5, 6.2, 0.4, 4.8, mats.phaseBridgeGhost, 'phase');
    addPlatform('s2_island', 0, 0.4, 30, 14, 1.6, 12, mats.ceramicTiles, 'solid');
    addPlatform('s2_barge', -2.0, 0.5, 40.5, 5.2, 0.55, 5.2, mats.brushedSteel, 'moving', {
      moveOffset: new Vector3(4.5, 0, 0),
      speed: 1.05,
    });
    addPlatform('s2_phase_2', 0, 0.6, 48.2, 6.5, 0.4, 4.6, mats.phaseBridgeGhost, 'phase');
    addPlatform('s2_exit_deck', 0, 0.6, 58, 16, 1.8, 14, mats.ceramicTiles, 'solid');

    addPlatform('s2_wing_l1', -7.5, 1.3, 14, 4.5, 0.5, 4.5, mats.phaseBridgeGhost, 'phase');
    addPlatform('s2_wing_l2', -8.0, 2.5, 22, 4.8, 0.5, 5.0, mats.paintedMetal, 'solid');
    addPlatform('s2_wing_r1', 7.5, 1.5, 30, 4.6, 0.5, 4.6, mats.phaseBridgeGhost, 'phase');
    addPlatform('s2_wing_r2', 8.0, 2.8, 37.5, 4.8, 0.5, 5.0, mats.paintedMetal, 'solid');
    addPlatform('s2_piston', -6.2, 1.4, 54, 4.2, 0.5, 4.2, mats.brushedSteel, 'moving', {
      moveOffset: new Vector3(0, 2.8, 0),
      speed: 1.25,
    });
    addPlatform('s2_apex', -6.2, 4.0, 60.5, 5.0, 0.5, 5.0, mats.ceramicTiles, 'solid');

    // Instanced monumental columns, glowing archive strips, overhead trusses, HVAC ducts & floating crates
    for (let z = -6; z <= 68; z += 12) {
      for (const sx of [-13.5, 13.5]) {
        concretePropBatch.addBox(sx, 10, z, 2.8, 22, 2.8);
        // Waterline oxidized stain base collar
        oxidizedBatch.addBox(sx, 0.5, z, 3.05, 1.8, 3.05);
        if (z % 24 === 0) cyanStripBatch.addBox(sx > 0 ? sx - 1.5 : sx + 1.5, 8, z, 0.22, 14, 0.22);
        else amberStripBatch.addBox(sx > 0 ? sx - 1.5 : sx + 1.5, 8, z, 0.22, 14, 0.22);
        // Vertical server conduits
        pipeBatch.addBox(sx > 0 ? sx - 1.6 : sx + 1.6, 10, z + 1.8, 0.35, 22, 0.35);
      }
      oxidizedBatch.addBox(0, 18, z, 30, 1.4, 1.8);
      // Hanging cable & overhead ventilation duct
      steelDetailBatch.addBox(-5.5, 15.6, z, 2.2, 1.1, 12.0);
      oxidizedBatch.addBox(6.0, 13.5, z + 2, 0.08, 9.0, 0.08);
    }
    // Floating abandoned archive crates & scattered paper sheets in water
    oxidizedBatch.addBox(-5.5, -0.1, 10, 1.4, 0.7, 1.1, 0.35);
    oxidizedBatch.addBox(5.8, -0.15, 24, 1.6, 0.65, 1.3, -0.5);
    oxidizedBatch.addBox(6.5, -0.12, 46, 1.2, 0.6, 1.2, 0.22);
    concretePropBatch.addBox(-3.6, -0.31, 9.2, 0.45, 0.02, 0.6, 0.4);
    concretePropBatch.addBox(4.2, -0.31, 18.5, 0.45, 0.02, 0.6, -0.3);
    concretePropBatch.addBox(-4.8, -0.31, 35.0, 0.45, 0.02, 0.6, 0.9);
    // Damaged leaning archive server cabinets on side wings
    steelDetailBatch.addBox(-8.6, 3.6, 22.8, 1.1, 2.2, 0.7, 0.12, 0.08, 0.05);
    steelDetailBatch.addBox(8.6, 3.9, 38.2, 1.1, 2.2, 0.7, -0.2, 0.04, -0.09);

    // Dark submerged archive floor plane beneath mirror for true water depth perception
    const waterBed = MeshBuilder.CreateGround('s2_water_bed', { width: 70, height: 110 }, scene);
    waterBed.position.set(0, -1.85, 28);
    waterBed.material = mats.stone;
    waterBed.parent = rootNode;

    addRailingRun(-5.8, 0, -4, 8);
    addRailingRun(5.8, 0, -4, 8);

    addStreetLamp(-4.5, 0.0, 5, false);
    addStreetLamp(4.5, 0.4, 29, true);
    addStreetLamp(-5.0, 0.6, 56, false);

    addLaserGate('s2_sh1', 0, 0.4, 26, 8.0, 3.6, 'shock', 1.8, 1.4);
    addLaserGate('s2_b1', 0, 0.4, 34.5, 8.5, 3.6, 'barrier');
    addDrone('s2_d1', -2.8, 2.3, 44, new Vector3(5.6, 0, 0), 1.4);

    addFragment('s2_f1', 'FRAGMENT IV — TIDE', -8.0, 3.85, 22);
    addFragment('s2_f2', 'FRAGMENT V — MEMORY', 8.0, 4.15, 37.5);
    addFragment('s2_f3', 'FRAGMENT VI — CIPHER', -6.2, 5.35, 60.5);

    addCheckpoint('s2_cp1', 'FLOODED ATRIUM', 0, 0.4, 30);
    addCheckpoint('s2_cp2', 'CONDUIT LOCK', 3.4, 0.6, 53);
    addTerminal('s2_t1', 'ARCHIVE 04 // HYDRO-SEAL', 'Amber phase barriers de-phase whenever time is suspended. Hold your nerve above the water.', -3.8, 0, 4.5);
    addTerminal('s2_t2', 'ARCHIVE 09 // THE SIGNAL', 'The fragments are pieces of a single heartbeat trying to restart the city clock.', -3.6, 0.4, 29.5);
  } else {
    // ============ SECTOR 03 — THE LAST SIGNAL ============
    code = 'SECTOR 03';
    title = 'THE LAST SIGNAL';
    subtitle = '02:17 AM — Geothermal Core';
    objective = 'Recover the final 3 Fragments and restore the Core Relay';
    spawn = new Vector3(0, 0.2, -3);
    exitPos = new Vector3(0, 3.2, 62);
    exitLabel = 'RESTORE THE SIGNAL';
    isFinalRelay = true;
    waterY = -6;
    rainIntensity = 0.25;
    fogConfig = {
      density: 0.018,
      heightFalloff: 0.12,
      baseHeight: 0.0,
      fogColor: new Color3(0.055, 0.088, 0.16),
      scatterColor: new Color3(0.42, 0.34, 0.22),
    };

    // Industrial reactor deck aligned strictly with mirror plane
    addPlatform('s3_entry', 0, 0, 4, 14, 1.4, 18, mats.industrialFloor, 'solid');
    createPlanarReflector('s3_core_mirror', 0, 0.02, 4, 13.6, 17.6, new Color3(0.05, 0.07, 0.11), 0.38, 0.07, 0.03, true);

    addPlatform('s3_phase_1', 0, 0.4, 16.5, 6.2, 0.4, 4.8, mats.phaseBridgeGhost, 'phase');
    addPlatform('s3_lift_1', 0, 0.5, 24, 5.2, 0.55, 5.2, mats.brushedSteel, 'moving', {
      moveOffset: new Vector3(0, 1.4, 0),
      speed: 1.15,
    });
    addPlatform('s3_mid', 0, 1.8, 33, 14, 1.6, 12, mats.industrialFloor, 'solid');
    addPlatform('s3_phase_2', 0, 2.2, 42.5, 6.2, 0.4, 4.6, mats.phaseBridgeGhost, 'phase');
    addPlatform('s3_move_h', -2.2, 2.6, 49.5, 5.2, 0.55, 5.0, mats.brushedSteel, 'moving', {
      moveOffset: new Vector3(4.8, 0, 0),
      speed: 1.2,
    });
    addPlatform('s3_summit', 0, 3.2, 60.5, 18, 2.2, 16, mats.industrialFloor, 'solid');
    createPlanarReflector('s3_summit_mirror', 0, 3.22, 60.5, 17.4, 15.4, new Color3(0.05, 0.08, 0.12), 0.35, 0.06, 0.025, false);

    // Warning chevrons & floor conduit glow strips on decks
    chevronBatch.addBox(0, 0.03, 12.6, 6.6, 0.04, 0.65);
    chevronBatch.addBox(0, 1.83, 38.6, 6.6, 0.04, 0.65);
    cyanStripBatch.addBox(-4.6, 0.03, 4, 0.18, 0.04, 16);
    cyanStripBatch.addBox(4.6, 0.03, 4, 0.18, 0.04, 16);
    amberStripBatch.addBox(-6.4, 3.23, 60.5, 0.2, 0.04, 14);
    amberStripBatch.addBox(6.4, 3.23, 60.5, 0.2, 0.04, 14);

    addRailingRun(-6.8, 0, -4, 12);
    addRailingRun(6.8, 0, -4, 12);

    // Fragment spurs
    addPlatform('s3_spur_l1', -7.2, 1.4, 10, 4.6, 0.45, 4.6, mats.phaseBridgeGhost, 'phase');
    addPlatform('s3_spur_l2', -8.0, 2.7, 17, 4.8, 0.5, 4.8, mats.paintedMetal, 'solid');
    addPlatform('s3_spur_r1', 7.5, 3.0, 33, 4.5, 0.45, 4.5, mats.phaseBridgeGhost, 'phase');
    addPlatform('s3_spur_r2', 8.0, 4.2, 40, 4.8, 0.5, 4.8, mats.paintedMetal, 'solid');
    addPlatform('s3_spur_top', -6.8, 4.9, 57, 4.8, 0.5, 4.8, mats.phaseBridgeGhost, 'phase');

    // Towering Geothermal Core Reactor centerpiece
    const reactorRoot = new TransformNode('core_reactor', scene);
    reactorRoot.parent = rootNode;
    reactorRoot.position.set(0, 11.5, 72);

    const coreSphere = MeshBuilder.CreateSphere('reactor_heart', { diameter: 6.4, segments: 24 }, scene);
    coreSphere.material = mats.emissiveAmber;
    coreSphere.parent = reactorRoot;
    reflectedMeshes.push(coreSphere);

    for (let i = 0; i < 3; i++) {
      const ring = MeshBuilder.CreateTorus(`reactor_ring_${i}`, { diameter: 11 + i * 3.8, thickness: 0.42, tessellation: 42 }, scene);
      ring.material = i % 2 === 0 ? mats.emissiveCyan : mats.brushedSteel;
      ring.rotation.x = i * 0.5;
      ring.parent = reactorRoot;
      reflectedMeshes.push(ring);
      rotatingProps.push({ node: ring, axis: i === 1 ? 'z' : 'y', speed: i % 2 === 0 ? 0.45 : -0.32 });
    }

    // Massive reactor containment buttresses & vertical cooling fins framing the core
    for (const sx of [-11.5, 11.5]) {
      oxidizedBatch.addBox(sx, 11.5, 72, 1.8, 24, 2.8, 0, 0, sx > 0 ? 0.24 : -0.24);
      pipeBatch.addBox(sx * 0.78, 7.5, 68, 1.1, 16, 1.1, 0, 0.28, 0);
      cyanStripBatch.addBox(sx > 0 ? sx - 0.95 : sx + 0.95, 11.5, 70.6, 0.16, 18, 0.16);
    }
    steelDetailBatch.addBox(0, 22.8, 72, 26, 1.8, 3.2);
    chevronBatch.addBox(0, 3.24, 65.8, 8.8, 0.05, 0.85);

    // Calibrated real PointLight on the Sector 03 reactor heart!
    const reactorLight = new PointLight('s3_reactor_light', new Vector3(0, 11.5, 68), scene);
    reactorLight.diffuse = new Color3(1.0, 0.7, 0.3);
    reactorLight.intensity = 180;
    reactorLight.range = 48;
    reactorLight.parent = rootNode;
    fogLights.push({
      position: reactorLight.position.clone(),
      color: reactorLight.diffuse.clone(),
      intensity: 1.4,
    });

    // Instanced turbine support towers & coolant pipes feeding into the reactor
    for (let z = 0; z <= 68; z += 16) {
      for (const sx of [-15, 15]) {
        oxidizedBatch.addBox(sx, 12, z, 2.6, 28, 2.6);
        pipeBatch.addBox(sx > 0 ? sx - 1.8 : sx + 1.8, 10, z, 0.85, 22, 0.85);
        amberStripBatch.addBox(sx > 0 ? sx - 1.38 : sx + 1.38, 11, z, 0.14, 16, 0.14);
      }
      // Horizontal containment beam
      steelDetailBatch.addBox(0, 23, z, 31, 1.2, 1.4);
    }

    addStreetLamp(-5, 0, 5, true);
    addStreetLamp(5, 1.8, 32, false);
    addStreetLamp(-6, 3.2, 58, true);
    addStreetLamp(6, 3.2, 58, false);

    addLaserGate('s3_l1', 0, 1.8, 30, 8.2, 3.6, 'laser', 1.9, 1.2);
    addLaserGate('s3_b1', 0, 1.8, 36.5, 8.8, 3.6, 'barrier');
    addDrone('s3_d1', -2.8, 3.6, 46, new Vector3(5.6, 0, 0), 1.45);
    addLaserGate('s3_sh1', 0, 3.2, 56, 9.0, 3.8, 'shock', 1.7, 1.2);

    addFragment('s3_f1', 'FRAGMENT VII — CORE', -8.0, 4.0, 17);
    addFragment('s3_f2', 'FRAGMENT VIII — ARC', 8.0, 5.55, 40);
    addFragment('s3_f3', 'FRAGMENT IX — DAWN', -6.8, 6.25, 57);

    addCheckpoint('s3_cp1', 'TURBINE DECK', 3.4, 1.8, 33);
    addCheckpoint('s3_cp2', 'CORE SUMMIT', 4.5, 3.2, 55);
    addTerminal('s3_t1', 'CORE RELAY // FINAL LOG', 'You reached the heart beneath the city. Gather the final three fragments and wake the morning.', -3.8, 0, 4.2);
    addTerminal('s3_t2', 'PROTOCOL // 02:18 AM', 'Time is not broken—only waiting for a steady hand to carry the signal forward.', -4.0, 1.8, 33);
  }

  // Flush all thin-instanced batches once (dramatically fewer draw calls!)
  ledgeBatch.flush(scene, `s${sectorId}_inst_ledges`, 'box', mats.oxidizedMetal, rootNode, reflectedMeshes);
  trimBatch.flush(scene, `s${sectorId}_inst_trims`, 'box', mats.brushedSteel, rootNode, reflectedMeshes);
  frameBatch.flush(scene, `s${sectorId}_inst_frames`, 'box', mats.characterArmor, rootNode, reflectedMeshes);
  glassBatch.flush(scene, `s${sectorId}_inst_glass`, 'box', mats.glass, rootNode, reflectedMeshes);
  winWarmBatch.flush(scene, `s${sectorId}_inst_win_warm`, 'box', mats.emissiveWindowWarm, rootNode, reflectedMeshes);
  winCoolBatch.flush(scene, `s${sectorId}_inst_win_cool`, 'box', mats.emissiveWindowCool, rootNode, reflectedMeshes);
  steelDetailBatch.flush(scene, `s${sectorId}_inst_steel`, 'box', mats.brushedSteel, rootNode, reflectedMeshes, shadowGenerator, true);
  oxidizedBatch.flush(scene, `s${sectorId}_inst_oxidized`, 'box', mats.oxidizedMetal, rootNode, reflectedMeshes, shadowGenerator, true);
  concretePropBatch.flush(scene, `s${sectorId}_inst_concrete`, 'box', mats.crackedConcrete, rootNode, reflectedMeshes, shadowGenerator, true);
  chevronBatch.flush(scene, `s${sectorId}_inst_chevrons`, 'box', mats.warningChevron, rootNode, reflectedMeshes, undefined, true);
  cyanStripBatch.flush(scene, `s${sectorId}_inst_cyan_strips`, 'box', mats.emissiveCyan, rootNode, reflectedMeshes);
  amberStripBatch.flush(scene, `s${sectorId}_inst_amber_strips`, 'box', mats.emissiveAmber, rootNode, reflectedMeshes);
  pipeBatch.flush(scene, `s${sectorId}_inst_pipes`, 'cylinder', mats.oxidizedMetal, rootNode, reflectedMeshes);

  // Spawn interactive 3D Temporal Echo anomalies revealing the 02:17 AM mystery
  const echoes: Echo3D[] = [];
  for (const eDef of getEchoesForSector(sectorId)) {
    const eRoot = new TransformNode(`echo_${eDef.id}`, scene);
    eRoot.parent = rootNode;
    eRoot.position.set(eDef.pos.x, eDef.pos.y, eDef.pos.z);

    const orbMat = new PBRMaterial(`echo_mat_${eDef.id}`, scene);
    orbMat.albedoColor = new Color3(0.45, 0.92, 1.0);
    orbMat.emissiveColor = new Color3(0.32, 0.88, 1.0);
    orbMat.emissiveIntensity = 1.9;
    orbMat.alpha = 0.62;
    orbMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    localDisposables.push(orbMat);

    // Translucent humanoid-height memory silhouette + orbiting resonance ring
    const body = MeshBuilder.CreateCylinder('echo_sil', { diameterTop: 0.42, diameterBottom: 0.62, height: 1.75, tessellation: 14 }, scene);
    body.position.y = 0.92;
    body.material = orbMat;
    body.parent = eRoot;
    reflectedMeshes.push(body);

    const head = MeshBuilder.CreateSphere('echo_head', { diameter: 0.36, segments: 12 }, scene);
    head.position.y = 1.98;
    head.material = orbMat;
    head.parent = eRoot;

    const ring = MeshBuilder.CreateTorus('echo_ring', { diameter: 1.28, thickness: 0.04, tessellation: 24 }, scene);
    ring.position.y = 1.05;
    ring.material = mats.emissiveAmber;
    ring.parent = eRoot;
    rotatingProps.push({ node: ring, axis: 'y', speed: 0.85 });

    echoes.push({
      id: eDef.id,
      title: eDef.title,
      speaker: eDef.speaker,
      memory: eDef.memory,
      pos: new Vector3(eDef.pos.x, eDef.pos.y, eDef.pos.z),
      orbMat,
      discovered: false,
    });
  }

  const exitBeacon = buildExitBeacon(exitPos.x, exitPos.y, exitPos.z, isFinalRelay);

  return {
    sectorId,
    code,
    title,
    subtitle,
    objective,
    spawn,
    exitPos,
    exitLabel,
    isFinalRelay,
    exitBeaconOrb: exitBeacon.orb,
    exitBeaconBeam: exitBeacon.beam,
    exitBeaconMat: exitBeacon.orbMat,
    waterY,
    rainIntensity,
    colliders,
    hazards,
    fragments,
    checkpoints,
    terminals,
    echoes,
    rippleSurfaces,
    rotatingProps,
    mirrorTextures,
    shadowGenerator,
    fogLights,
    lampLightPositions,
    fogConfig,
    rootNode,
    dispose: () => {
      for (const m of mirrorTextures) m.dispose();
      for (const d of localDisposables) d.dispose();
      shadowGenerator.dispose();
      rootNode.dispose();
    },
  };
}
