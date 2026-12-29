import {
  Color3,
  DirectionalLight,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  MirrorTexture,
  PBRMaterial,
  Plane,
  PointLight,
  type Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { SectorId } from '../game/types';
import type { PBRMaterialLibrary } from './PBRMaterialLibrary';
import type { FogLightSource } from './VolumetricFogPipeline';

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
  // Moving platform data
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
  rotatingProps: { node: TransformNode; axis: 'x' | 'y' | 'z'; speed: number }[];
  mirrorTextures: MirrorTexture[];
  shadowGenerator: ShadowGenerator;
  fogLights: FogLightSource[];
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

export function buildSector3D(
  scene: Scene,
  sectorId: SectorId,
  mats: PBRMaterialLibrary,
  reflectionSize: number,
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
  const rotatingProps: { node: TransformNode; axis: 'x' | 'y' | 'z'; speed: number }[] = [];
  const mirrorTextures: MirrorTexture[] = [];
  const reflectedMeshes: Mesh[] = [...vesperMeshes];
  const fogLights: FogLightSource[] = [];
  const localDisposables: { dispose: () => void }[] = [];

  // Primary directional moonlight / core light + shadows
  const hemi = new HemisphericLight(`s${sectorId}_hemi`, new Vector3(0, 1, 0), scene);
  hemi.intensity = sectorId === 2 ? 0.42 : sectorId === 3 ? 0.46 : 0.48;
  hemi.diffuse = sectorId === 3 ? new Color3(0.45, 0.62, 0.85) : new Color3(0.32, 0.56, 0.78);
  hemi.groundColor = new Color3(0.06, 0.1, 0.16);
  hemi.parent = rootNode;

  const dirLight = new DirectionalLight(
    `s${sectorId}_dir`,
    new Vector3(-0.35, -0.78, 0.52).normalize(),
    scene
  );
  dirLight.position = new Vector3(18, 38, -22);
  dirLight.intensity = sectorId === 3 ? 1.5 : 1.35;
  dirLight.diffuse = sectorId === 3 ? new Color3(0.76, 0.88, 1.0) : new Color3(0.56, 0.78, 0.96);
  dirLight.parent = rootNode;

  const shadowGenerator = new ShadowGenerator(shadowMapSize, dirLight);
  shadowGenerator.useBlurExponentialShadowMap = true;
  shadowGenerator.blurKernel = 16;
  shadowGenerator.bias = 0.0005;

  // Helper to register solid platform with real thickness & edge trim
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
    opts?: { moveOffset?: Vector3; speed?: number; phaseOffset?: number; trimMat?: PBRMaterial }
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

    // Architectural bevelled top edge trim strips
    const trimMat = opts?.trimMat ?? (kind === 'phase' ? mats.emissiveCyan : mats.brushedSteel);
    const stripL = MeshBuilder.CreateBox(`${id}_trimL`, { width: 0.14, height: 0.12, depth: d + 0.08 }, scene);
    stripL.position.set(-w / 2 + 0.06, h / 2 - 0.04, 0);
    stripL.material = trimMat;
    stripL.parent = mesh;
    const stripR = MeshBuilder.CreateBox(`${id}_trimR`, { width: 0.14, height: 0.12, depth: d + 0.08 }, scene);
    stripR.position.set(w / 2 - 0.06, h / 2 - 0.04, 0);
    stripR.material = trimMat;
    stripR.parent = mesh;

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

  // Detailed street lamp with physical housing, glowing bulb, point light & volumetric cone
  const addStreetLamp = (x: number, y: number, z: number, warm = true) => {
    const lamp = new TransformNode(`lamp_${x}_${z}`, scene);
    lamp.parent = rootNode;
    lamp.position.set(x, y, z);

    const pole = MeshBuilder.CreateCylinder('pole', { diameterTop: 0.14, diameterBottom: 0.22, height: 5.6, tessellation: 10 }, scene);
    pole.position.y = 2.8;
    pole.material = mats.paintedMetal;
    pole.parent = lamp;
    shadowGenerator.addShadowCaster(pole);
    reflectedMeshes.push(pole);

    const arm = MeshBuilder.CreateBox('arm', { width: 0.14, height: 0.14, depth: 1.8 }, scene);
    arm.position.set(0, 5.55, z > 0 ? -0.85 : 0.85);
    arm.material = mats.brushedSteel;
    arm.parent = lamp;

    const bulb = MeshBuilder.CreateBox('bulb', { width: 0.42, height: 0.12, depth: 0.72 }, scene);
    bulb.position.set(0, 5.42, z > 0 ? -1.45 : 1.45);
    bulb.material = warm ? mats.emissiveAmber : mats.emissiveCyan;
    bulb.parent = lamp;
    reflectedMeshes.push(bulb);

    // Subtle soft-feathered volumetric light beam cone below lamp
    const cone = MeshBuilder.CreateCylinder('beam_cone', { diameterTop: 0.35, diameterBottom: 5.4, height: 5.2, tessellation: 28 }, scene);
    cone.position.set(0, 2.75, z > 0 ? -1.45 : 1.45);
    const coneMat = new PBRMaterial(`cone_mat_${x}_${z}`, scene);
    coneMat.albedoColor = warm ? new Color3(1.0, 0.78, 0.45) : new Color3(0.35, 0.9, 1.0);
    coneMat.emissiveColor = warm ? new Color3(1.0, 0.72, 0.35) : new Color3(0.32, 0.88, 1.0);
    coneMat.emissiveIntensity = 0.48;
    coneMat.alpha = 0.048;
    coneMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    coneMat.disableDepthWrite = true;
    cone.material = coneMat;
    cone.isPickable = false;
    cone.parent = lamp;
    localDisposables.push(coneMat);

    // Real 3D point light (limited count for fast GPU rendering)
    if (fogLights.length < 6) {
      const pl = new PointLight(`pl_lamp_${x}_${z}`, new Vector3(x, y + 5.1, z + (z > 0 ? -1.45 : 1.45)), scene);
      pl.diffuse = warm ? new Color3(1.0, 0.72, 0.38) : new Color3(0.36, 0.92, 1.0);
      pl.intensity = 18;
      pl.range = 24;
      pl.parent = rootNode;
      fogLights.push({
        position: pl.position.clone(),
        color: pl.diffuse.clone(),
        intensity: 0.95,
      });
    }
  };

  // Detailed multi-storey building facade with recessed glowing windows, cornices & rooftop AC
  const addBuilding = (x: number, baseY: number, z: number, w: number, h: number, d: number, seed: number) => {
    const bRoot = new TransformNode(`bldg_${x}_${z}`, scene);
    bRoot.parent = rootNode;
    bRoot.position.set(x, baseY, z);

    const main = MeshBuilder.CreateBox('b_main', { width: w, height: h, depth: d }, scene);
    main.position.y = h / 2;
    main.material = seed % 2 === 0 ? mats.crackedConcrete : mats.paintedMetal;
    main.receiveShadows = true;
    main.parent = bRoot;
    shadowGenerator.addShadowCaster(main);
    reflectedMeshes.push(main);

    // Architectural cornice bands
    for (let cy = 4.2; cy < h; cy += 4.2) {
      const ledge = MeshBuilder.CreateBox('ledge', { width: w + 0.45, height: 0.28, depth: d + 0.45 }, scene);
      ledge.position.y = cy;
      ledge.material = mats.oxidizedMetal;
      ledge.parent = bRoot;
    }

    // Recessed glowing windows facing the avenue
    const faceDir = z > 0 ? -1 : 1;
    const cols = Math.max(2, Math.floor(w / 2.6));
    const rows = Math.max(2, Math.floor((h - 2) / 3.6));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = Math.sin(r * 19.7 + c * 43.3 + seed * 7.1);
        if (hash < -0.15) continue;
        const winW = 1.25;
        const winH = 1.85;
        const wx = -w / 2 + (c + 0.5) * (w / cols);
        const wy = 2.6 + r * 3.6;
        const win = MeshBuilder.CreateBox('win', { width: winW, height: winH, depth: 0.12 }, scene);
        win.position.set(wx, wy, faceDir * (d / 2 + 0.02));
        win.material = hash > 0.35 ? mats.emissiveWindowWarm : mats.emissiveWindowCool;
        win.parent = bRoot;
        reflectedMeshes.push(win);
      }
    }

    // Rooftop AC / antenna silhouette
    const ac = MeshBuilder.CreateBox('ac', { width: Math.min(2.6, w * 0.35), height: 1.4, depth: 2.0 }, scene);
    ac.position.set(w * 0.18, h + 0.7, 0);
    ac.material = mats.brushedSteel;
    ac.parent = bRoot;

    const mast = MeshBuilder.CreateCylinder('mast', { diameter: 0.14, height: 4.2, tessellation: 8 }, scene);
    mast.position.set(-w * 0.22, h + 2.1, 0);
    mast.material = mats.oxidizedMetal;
    mast.parent = bRoot;
  };

  // Detailed collectible Signal Fragment (glowing crystal + dual orbiting rings)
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

  // Checkpoint pylon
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

  // Lore terminal console
  const addTerminal = (id: string, title: string, message: string, x: number, y: number, z: number) => {
    const tRoot = new TransformNode(`term_${id}`, scene);
    tRoot.parent = rootNode;
    tRoot.position.set(x, y, z);

    const stand = MeshBuilder.CreateBox('t_stand', { width: 0.75, height: 1.35, depth: 0.45 }, scene);
    stand.position.y = 0.68;
    stand.material = mats.electronics;
    stand.parent = tRoot;
    shadowGenerator.addShadowCaster(stand);

    const screen = MeshBuilder.CreateBox('t_screen', { width: 0.68, height: 0.44, depth: 0.08 }, scene);
    screen.position.set(0, 1.32, -0.22);
    screen.rotation.x = -0.35;
    screen.material = mats.emissiveCyan;
    screen.parent = tRoot;
    reflectedMeshes.push(screen);

    terminals.push({ id, title, message, pos: new Vector3(x, y, z) });
  };

  // 3D Patrolling Arc Drone hazard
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
    eyeMat.emissiveIntensity = 3.0;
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

  // Pulsing 3D laser/shock gate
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
    beamMat.emissiveIntensity = 3.2;
    beamMat.alpha = kind === 'barrier' ? 0.58 : 0.85;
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

  // Helper: create genuine planar MirrorTexture reflective floor/water surface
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
    bumpScale = 0.08
  ) => {
    const plane = MeshBuilder.CreateGround(name, { width: w, height: d, subdivisions: 2 }, scene);
    plane.position.set(cx, y, cz);
    plane.parent = rootNode;
    plane.receiveShadows = true;

    const mat = new PBRMaterial(`${name}_mat`, scene);
    mat.albedoColor = baseTint;
    mat.metallic = 0.88;
    mat.roughness = roughness;
    mat.alpha = alpha;
    if (alpha < 0.99) {
      mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    }

    // Dynamic Planar MirrorTexture
    const mirror = new MirrorTexture(`${name}_mirror`, reflectionSize, scene, true);
    mirror.mirrorPlane = new Plane(0, -1, 0, y);
    mirror.renderList = reflectedMeshes;
    mirror.level = 0.82;
    mirror.adaptiveBlurKernel = 8;

    mat.reflectionTexture = mirror;
    mat.bumpTexture = mats.waterNormalTex;
    mat.bumpTexture.level = bumpScale;

    plane.material = mat;
    mirrorTextures.push(mirror);
    localDisposables.push(mat);
    return plane;
  };

  // Exit Beacon / Final Core Signal Relay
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
  let spawn = new Vector3(0, 0.2, 0);
  let exitPos = new Vector3(0, 0, 56);
  let exitLabel = 'DESCEND TO ARCHIVE';
  let isFinalRelay = false;
  let waterY = -4.5;
  let rainIntensity = 1.0;
  let fogConfig = {
    density: 0.022,
    heightFalloff: 0.14,
    baseHeight: 0.4,
    fogColor: new Color3(0.05, 0.11, 0.19),
    scatterColor: new Color3(0.16, 0.5, 0.62),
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

    // Rain-soaked wet asphalt avenue with dynamic planar MirrorTexture reflection!
    addPlatform('s1_road_a', 0, 0, 12, 16, 1.2, 42, mats.wetAsphalt, 'solid');
    createPlanarReflector('s1_road_mirror', 0, 0.015, 22, 15.8, 86, new Color3(0.04, 0.08, 0.13), 0.52, 0.08, 0.06);

    // Sidewalks framing avenue
    addPlatform('s1_side_l', -9.2, 0.25, 28, 3.2, 1.5, 92, mats.crackedConcrete, 'solid');
    addPlatform('s1_side_r', 9.2, 0.25, 28, 3.2, 1.5, 92, mats.crackedConcrete, 'solid');

    // First gap crossed via Chrono Shift Phase Bridges
    addPlatform('s1_phase_1', 0, 0.1, 35.8, 6.2, 0.4, 4.4, mats.phaseBridgeGhost, 'phase');
    addPlatform('s1_phase_2', 0, 0.3, 41.8, 6.2, 0.4, 4.4, mats.phaseBridgeGhost, 'phase');

    // North relay plaza
    addPlatform('s1_plaza_n', 0, 0, 56, 18, 1.2, 22, mats.wetAsphalt, 'solid');

    // Elevated concrete balcony for Fragment I (reachable via easy steps on left!)
    addPlatform('s1_step_1', -5.4, 1.15, 11, 4.2, 0.5, 4.0, mats.crackedConcrete, 'solid');
    addPlatform('s1_step_2', -5.4, 2.35, 16.5, 4.2, 0.5, 4.2, mats.crackedConcrete, 'solid');
    addPlatform('s1_balcony_1', -5.4, 3.4, 22.5, 4.8, 0.55, 5.2, mats.paintedMetal, 'solid');

    // Phase steps on right side of plaza for Fragment II
    addPlatform('s1_step_r1', 5.2, 1.25, 22, 4.0, 0.45, 4.0, mats.phaseBridgeGhost, 'phase');
    addPlatform('s1_step_r2', 5.2, 2.55, 27.5, 4.4, 0.5, 4.8, mats.paintedMetal, 'solid');

    // Moving maintenance lift for Fragment III above north plaza
    addPlatform('s1_lift', -5.0, 1.5, 52, 4.2, 0.45, 4.2, mats.brushedSteel, 'moving', {
      moveOffset: new Vector3(0, 2.8, 0),
      speed: 1.1,
    });
    addPlatform('s1_sky_deck', -5.0, 4.2, 58, 5.0, 0.5, 5.0, mats.paintedMetal, 'solid');

    // Detailed multi-storey city skyline lining both sides of the wet street
    for (let z = -4; z <= 68; z += 14) {
      addBuilding(-16.5, 0, z, 10.5, 18 + ((z * 7) % 12), 11.5, z + 1);
      addBuilding(16.5, 0, z + 3, 10.5, 20 + ((z * 5) % 14), 11.5, z + 2);
    }
    // Distant background skyscraper monolith framing horizon
    addBuilding(0, 0, 86, 22, 38, 12, 99);
    addBuilding(-24, 0, 82, 14, 34, 14, 42);
    addBuilding(24, 0, 82, 14, 30, 14, 73);

    // Streetlamps & volumetric beams casting real light into fog & wet asphalt
    addStreetLamp(-7.8, 0.25, 4, true);
    addStreetLamp(7.8, 0.25, 14, false);
    addStreetLamp(-7.8, 0.25, 28, true);
    addStreetLamp(7.8, 0.25, 48, false);
    addStreetLamp(-7.8, 0.25, 58, true);

    // Atmospheric road barriers
    for (const bx of [-4.2, 4.2]) {
      const bar = MeshBuilder.CreateBox(`barrier_${bx}`, { width: 2.2, height: 0.9, depth: 0.5 }, scene);
      bar.position.set(bx, 0.45, 7);
      bar.material = mats.crackedConcrete;
      bar.parent = rootNode;
      reflectedMeshes.push(bar);
    }

    // Hazards
    addDrone('s1_d1', -2.5, 2.0, 26, new Vector3(5.2, 0, 0), 1.3);
    addLaserGate('s1_l1', 0, 0, 48.5, 7.2, 3.6, 'laser', 2.0, 1.4);

    // 3 Signal Fragments
    addFragment('s1_f1', 'FRAGMENT I — ECHO', -5.4, 4.7, 22.5);
    addFragment('s1_f2', 'FRAGMENT II — PULSE', 5.2, 3.85, 27.5);
    addFragment('s1_f3', 'FRAGMENT III — DRIFT', -5.0, 5.5, 58);

    // Checkpoints & Lore Terminals
    addCheckpoint('s1_cp1', 'AVENUE BRIDGE', 0, 0, 31.2);
    addCheckpoint('s1_cp2', 'NORTH PLAZA', 2.4, 0, 51.5);
    addTerminal(
      's1_t1',
      'LOG 02:17 // WATCHTOWER',
      'At 02:17:04 the city grid stopped breathing. Rain froze in the air. Follow the amber signal.',
      -3.8,
      0,
      2.5
    );
    addTerminal(
      's1_t2',
      'FIELD NOTE // CHRONO SHIFT',
      'Press Q or SHIFT to suspend time. Phase bridges solidify and patrol drones lock into cyan stasis.',
      3.5,
      0,
      31
    );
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
      density: 0.026,
      heightFalloff: 0.16,
      baseHeight: -0.2,
      fogColor: new Color3(0.03, 0.11, 0.16),
      scatterColor: new Color3(0.14, 0.58, 0.68),
    };

    // Expansive dynamic planar water mirror reflecting monumental archive vaults
    createPlanarReflector('s2_water_mirror', 0, -0.35, 28, 70, 110, new Color3(0.03, 0.15, 0.22), 0.78, 0.05, 0.18);

    // Entry ceramic pier
    addPlatform('s2_pier_0', 0, 0, 2, 12, 1.4, 14, mats.ceramicTiles, 'solid');
    addPlatform('s2_pier_1', 0, 0.2, 13.5, 7.5, 1.4, 6.5, mats.ceramicTiles, 'solid');
    addPlatform('s2_phase_1', 0, 0.35, 20.5, 6.2, 0.4, 4.8, mats.phaseBridgeGhost, 'phase');

    // Central flooded island + checkpoint
    addPlatform('s2_island', 0, 0.4, 30, 14, 1.6, 12, mats.ceramicTiles, 'solid');

    // Moving barge & elevated archive shelf
    addPlatform('s2_barge', -2.0, 0.5, 40.5, 5.2, 0.55, 5.2, mats.brushedSteel, 'moving', {
      moveOffset: new Vector3(4.5, 0, 0),
      speed: 1.05,
    });
    addPlatform('s2_phase_2', 0, 0.6, 48.2, 6.5, 0.4, 4.6, mats.phaseBridgeGhost, 'phase');
    addPlatform('s2_exit_deck', 0, 0.6, 58, 16, 1.8, 14, mats.ceramicTiles, 'solid');

    // Side fragment wings
    addPlatform('s2_wing_l1', -7.5, 1.3, 14, 4.5, 0.5, 4.5, mats.phaseBridgeGhost, 'phase');
    addPlatform('s2_wing_l2', -8.0, 2.5, 22, 4.8, 0.5, 5.0, mats.paintedMetal, 'solid');

    addPlatform('s2_wing_r1', 7.5, 1.5, 30, 4.6, 0.5, 4.6, mats.phaseBridgeGhost, 'phase');
    addPlatform('s2_wing_r2', 8.0, 2.8, 37.5, 4.8, 0.5, 5.0, mats.paintedMetal, 'solid');

    addPlatform('s2_piston', -6.2, 1.4, 54, 4.2, 0.5, 4.2, mats.brushedSteel, 'moving', {
      moveOffset: new Vector3(0, 2.8, 0),
      speed: 1.25,
    });
    addPlatform('s2_apex', -6.2, 4.0, 60.5, 5.0, 0.5, 5.0, mats.ceramicTiles, 'solid');

    // Monumental subterranean columns & glowing archive server racks
    for (let z = -6; z <= 68; z += 12) {
      for (const sx of [-13.5, 13.5]) {
        const col = MeshBuilder.CreateBox(`arch_col_${sx}_${z}`, { width: 2.8, height: 22, depth: 2.8 }, scene);
        col.position.set(sx, 10, z);
        col.material = mats.crackedConcrete;
        col.parent = rootNode;
        reflectedMeshes.push(col);

        const strip = MeshBuilder.CreateBox(`arch_strip_${sx}_${z}`, { width: 0.25, height: 14, depth: 0.25 }, scene);
        strip.position.set(sx > 0 ? sx - 1.5 : sx + 1.5, 8, z);
        strip.material = z % 24 === 0 ? mats.emissiveCyan : mats.emissiveAmber;
        strip.parent = rootNode;
        reflectedMeshes.push(strip);
      }
      // Overhead steel vault truss
      const beam = MeshBuilder.CreateBox(`vault_beam_${z}`, { width: 30, height: 1.4, depth: 1.8 }, scene);
      beam.position.set(0, 18, z);
      beam.material = mats.oxidizedMetal;
      beam.parent = rootNode;
    }

    addStreetLamp(-4.5, 0.0, 5, false);
    addStreetLamp(4.5, 0.4, 29, true);
    addStreetLamp(-5.0, 0.6, 56, false);

    // Hazards
    addLaserGate('s2_sh1', 0, 0.4, 26, 8.0, 3.6, 'shock', 1.8, 1.4);
    addLaserGate('s2_b1', 0, 0.4, 34.5, 8.5, 3.6, 'barrier');
    addDrone('s2_d1', -2.8, 2.3, 44, new Vector3(5.6, 0, 0), 1.4);

    // 3 Fragments
    addFragment('s2_f1', 'FRAGMENT IV — TIDE', -8.0, 3.85, 22);
    addFragment('s2_f2', 'FRAGMENT V — MEMORY', 8.0, 4.15, 37.5);
    addFragment('s2_f3', 'FRAGMENT VI — CIPHER', -6.2, 5.35, 60.5);

    addCheckpoint('s2_cp1', 'FLOODED ATRIUM', 0, 0.4, 30);
    addCheckpoint('s2_cp2', 'CONDUIT LOCK', 3.4, 0.6, 53);
    addTerminal(
      's2_t1',
      'ARCHIVE 04 // HYDRO-SEAL',
      'Amber phase barriers de-phase whenever time is suspended. Hold your nerve above the water.',
      -3.8,
      0,
      4.5
    );
    addTerminal(
      's2_t2',
      'ARCHIVE 09 // THE SIGNAL',
      'The fragments are pieces of a single heartbeat trying to restart the city clock.',
      -3.6,
      0.4,
      29.5
    );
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
      density: 0.02,
      heightFalloff: 0.12,
      baseHeight: 0.0,
      fogColor: new Color3(0.06, 0.09, 0.17),
      scatterColor: new Color3(0.45, 0.36, 0.22),
    };

    // Mirror-polished industrial reactor deck reflecting the towering Core Rings!
    addPlatform('s3_entry', 0, 0, 4, 14, 1.4, 18, mats.industrialFloor, 'solid');
    createPlanarReflector('s3_core_mirror', 0, 0.02, 20, 14, 52, new Color3(0.05, 0.07, 0.11), 0.44, 0.06, 0.03);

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

    // Fragment elevated spurs
    addPlatform('s3_spur_l1', -7.2, 1.4, 10, 4.6, 0.45, 4.6, mats.phaseBridgeGhost, 'phase');
    addPlatform('s3_spur_l2', -8.0, 2.7, 17, 4.8, 0.5, 4.8, mats.paintedMetal, 'solid');

    addPlatform('s3_spur_r1', 7.5, 3.0, 33, 4.5, 0.45, 4.5, mats.phaseBridgeGhost, 'phase');
    addPlatform('s3_spur_r2', 8.0, 4.2, 40, 4.8, 0.5, 4.8, mats.paintedMetal, 'solid');

    addPlatform('s3_spur_top', -6.8, 4.9, 57, 4.8, 0.5, 4.8, mats.phaseBridgeGhost, 'phase');

    // Towering Geothermal Core Reactor Rings behind the summit!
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
      rotatingProps.push({ node: ring, axis: i === 1 ? 'z' : 'y', speed: (i % 2 === 0 ? 0.45 : -0.32) });
    }

    // Massive turbine support pillars
    for (let z = 0; z <= 68; z += 16) {
      for (const sx of [-15, 15]) {
        const tower = MeshBuilder.CreateCylinder(`core_tower_${sx}_${z}`, { diameter: 2.6, height: 28, tessellation: 14 }, scene);
        tower.position.set(sx, 12, z);
        tower.material = mats.oxidizedMetal;
        tower.parent = rootNode;
        reflectedMeshes.push(tower);
      }
    }

    addStreetLamp(-5, 0, 5, true);
    addStreetLamp(5, 1.8, 32, false);
    addStreetLamp(-6, 3.2, 58, true);
    addStreetLamp(6, 3.2, 58, false);

    // Reactor warm fog scattering point light
    fogLights.push({
      position: new Vector3(0, 11.5, 68),
      color: new Color3(1.0, 0.72, 0.32),
      intensity: 1.45,
    });

    // Hazards
    addLaserGate('s3_l1', 0, 1.8, 30, 8.2, 3.6, 'laser', 1.9, 1.2);
    addLaserGate('s3_b1', 0, 1.8, 36.5, 8.8, 3.6, 'barrier');
    addDrone('s3_d1', -2.8, 3.6, 46, new Vector3(5.6, 0, 0), 1.45);
    addLaserGate('s3_sh1', 0, 3.2, 56, 9.0, 3.8, 'shock', 1.7, 1.2);

    // Final 3 Fragments
    addFragment('s3_f1', 'FRAGMENT VII — CORE', -8.0, 4.0, 17);
    addFragment('s3_f2', 'FRAGMENT VIII — ARC', 8.0, 5.55, 40);
    addFragment('s3_f3', 'FRAGMENT IX — DAWN', -6.8, 6.25, 57);

    addCheckpoint('s3_cp1', 'TURBINE DECK', 3.4, 1.8, 33);
    addCheckpoint('s3_cp2', 'CORE SUMMIT', 4.5, 3.2, 55);
    addTerminal(
      's3_t1',
      'CORE RELAY // FINAL LOG',
      'You reached the heart beneath the city. Gather the final three fragments and wake the morning.',
      -3.8,
      0,
      4.2
    );
    addTerminal(
      's3_t2',
      'PROTOCOL // 02:18 AM',
      'Time is not broken—only waiting for a steady hand to carry the signal forward.',
      -4.0,
      1.8,
      33
    );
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
    rotatingProps,
    mirrorTextures,
    shadowGenerator,
    fogLights,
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
