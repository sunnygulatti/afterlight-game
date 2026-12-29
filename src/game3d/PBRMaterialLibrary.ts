import {
  Color3,
  DynamicTexture,
  PBRMaterial,
  type Scene,
  Texture,
} from '@babylonjs/core';

function hash2(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq, seed + i * 11.3);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

interface GeneratedMaps {
  albedo: DynamicTexture;
  normal: DynamicTexture;
  metallicRoughness: DynamicTexture; // Packed GLTF workflow: R = AO, G = Roughness, B = Metallic
}

function buildNormalFromHeight(
  scene: Scene,
  name: string,
  height: Float32Array,
  size: number,
  strength: number
): DynamicTexture {
  const tex = new DynamicTexture(`${name}_norm`, size, scene, true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * size + x) * 4;
      d[idx] = clampByte(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = clampByte(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = clampByte(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update(false);
  return tex;
}

function generatePBRMaps(
  scene: Scene,
  name: string,
  size: number,
  seed: number,
  normalStrength: number,
  pixelFn: (
    u: number,
    v: number,
    n1: number,
    n2: number
  ) => { r: number; g: number; b: number; h: number; metal: number; rough: number; ao: number }
): GeneratedMaps {
  const albedo = new DynamicTexture(`${name}_albedo`, size, scene, true);
  const mr = new DynamicTexture(`${name}_orm`, size, scene, true);
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  mr.wrapU = Texture.WRAP_ADDRESSMODE;
  mr.wrapV = Texture.WRAP_ADDRESSMODE;

  const aCtx = albedo.getContext() as CanvasRenderingContext2D;
  const mCtx = mr.getContext() as CanvasRenderingContext2D;
  const aImg = aCtx.createImageData(size, size);
  const mImg = mCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sx = u * 8;
      const sy = v * 8;
      const n1 = fbm(sx, sy, seed, 4);
      const n2 = fbm(sx * 2.2, sy * 2.2, seed + 31, 3);
      const p = pixelFn(u, v, n1, n2);
      height[y * size + x] = p.h;
      const idx = (y * size + x) * 4;

      aImg.data[idx] = clampByte(p.r);
      aImg.data[idx + 1] = clampByte(p.g);
      aImg.data[idx + 2] = clampByte(p.b);
      aImg.data[idx + 3] = 255;

      // Single packed ORM texture: R = AO, G = Roughness, B = Metallic (no redundant AO texture!)
      mImg.data[idx] = clampByte(p.ao * 255);
      mImg.data[idx + 1] = clampByte(p.rough * 255);
      mImg.data[idx + 2] = clampByte(p.metal * 255);
      mImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  albedo.update(false);
  mr.update(false);

  const normal = buildNormalFromHeight(scene, name, height, size, normalStrength);
  return { albedo, normal, metallicRoughness: mr };
}

function createMaterialFromMaps(
  scene: Scene,
  name: string,
  maps: GeneratedMaps,
  uScale: number,
  vScale: number,
  opts?: {
    bumpLevel?: number;
    envIntensity?: number;
    clearCoat?: number;
    clearCoatRoughness?: number;
    alpha?: number;
  }
): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoTexture = maps.albedo;
  mat.bumpTexture = maps.normal;
  mat.metallicTexture = maps.metallicRoughness;
  mat.useRoughnessFromMetallicTextureAlpha = false;
  mat.useRoughnessFromMetallicTextureGreen = true;
  mat.useMetallnessFromMetallicTextureBlue = true;
  mat.useAmbientOcclusionFromMetallicTextureRed = true;
  mat.ambientTextureStrength = 0.85;
  mat.metallic = 1.0;
  mat.roughness = 1.0;
  mat.bumpTexture.level = opts?.bumpLevel ?? 0.72;
  mat.environmentIntensity = opts?.envIntensity ?? 1.0;

  for (const t of [maps.albedo, maps.normal, maps.metallicRoughness]) {
    t.uScale = uScale;
    t.vScale = vScale;
  }

  if (opts?.clearCoat !== undefined) {
    mat.clearCoat.isEnabled = true;
    mat.clearCoat.intensity = opts.clearCoat;
    mat.clearCoat.roughness = opts.clearCoatRoughness ?? 0.12;
  }
  if (opts?.alpha !== undefined) {
    mat.alpha = opts.alpha;
    mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  }
  return mat;
}

/**
 * Calibrated procedural PBR metallic-roughness material library using a single
 * packed ORM map (R=AO, G=Roughness, B=Metallic) + normal + albedo per surface,
 * tuned for real Image-Based Lighting (IBL) and ACES filmic tone mapping.
 */
export class PBRMaterialLibrary {
  public wetAsphalt: PBRMaterial;
  public crackedConcrete: PBRMaterial;
  public dampConcrete: PBRMaterial;
  public paintedMetal: PBRMaterial;
  public brushedSteel: PBRMaterial;
  public oxidizedMetal: PBRMaterial;
  public glass: PBRMaterial;
  public dirtyGlass: PBRMaterial;
  public brick: PBRMaterial;
  public stone: PBRMaterial;
  public vehicleBody: PBRMaterial;
  public rubberTire: PBRMaterial;
  public waterNormalTex: DynamicTexture;
  public industrialFloor: PBRMaterial;
  public ceramicTiles: PBRMaterial;
  public characterCloak: PBRMaterial;
  public characterArmor: PBRMaterial;
  public characterTrim: PBRMaterial;
  public electronics: PBRMaterial;
  public warningChevron: PBRMaterial;
  public emissiveCyan: PBRMaterial;
  public emissiveAmber: PBRMaterial;
  public emissiveCoral: PBRMaterial;
  public emissiveWindowWarm: PBRMaterial;
  public emissiveWindowCool: PBRMaterial;
  public phaseBridgeActive: PBRMaterial;
  public phaseBridgeGhost: PBRMaterial;

  private textures: Texture[] = [];
  private materials: PBRMaterial[] = [];

  constructor(scene: Scene, texSize = 256) {
    const sz = Math.min(512, Math.max(128, texSize));
    const trackMaps = (m: GeneratedMaps) => {
      this.textures.push(m.albedo, m.normal, m.metallicRoughness);
      return m;
    };
    const trackMat = (mat: PBRMaterial) => {
      this.materials.push(mat);
      return mat;
    };

    // 1. Wet Asphalt with localized smooth puddle islands & dry rough aggregate
    const asphaltMaps = trackMaps(
      generatePBRMaps(scene, 'wet_asphalt', sz, 3, 1.55, (u, v, n1, n2) => {
        const puddle = Math.max(0, Math.min(1, (n1 - 0.56) * 6.0));
        const grit = n2 * 24;
        const lane = Math.abs(u - 0.5) < 0.016 && Math.floor(v * 6) % 2 === 0 ? 1 : 0;
        const base = 24 + grit + lane * 82;
        return {
          r: base * (1 - puddle * 0.28) + lane * 46,
          g: base * 1.04 * (1 - puddle * 0.24) + lane * 28,
          b: base * 1.16 * (1 - puddle * 0.14),
          h: n2 * 0.55 * (1 - puddle * 0.92),
          metal: 0.02 + puddle * 0.16,
          rough: Math.max(0.05, (0.78 + n2 * 0.14) * (1 - puddle * 0.9)),
          ao: 0.72 + n1 * 0.28,
        };
      })
    );
    this.wetAsphalt = trackMat(
      createMaterialFromMaps(scene, 'mat_wet_asphalt', asphaltMaps, 5, 12, {
        bumpLevel: 0.65,
        envIntensity: 1.15,
        clearCoat: 0.58,
        clearCoatRoughness: 0.16,
      })
    );

    // 2. Weathered Cracked Concrete (matte, non-metallic!)
    const concreteMaps = trackMaps(
      generatePBRMaps(scene, 'cracked_concrete', sz, 11, 1.8, (u, v, n1, n2) => {
        const seam = Math.abs(((u * 4) % 1) - 0.5) > 0.482 || Math.abs(((v * 4) % 1) - 0.5) > 0.482 ? 1 : 0;
        const crack = Math.abs(n1 - 0.5) < 0.014 ? 1 : 0;
        const c = 62 + n1 * 34 + n2 * 16 - seam * 22 - crack * 28;
        return {
          r: c * 0.92,
          g: c * 0.99,
          b: c * 1.08,
          h: n1 * 0.45 + n2 * 0.4 - seam * 0.35 - crack * 0.38,
          metal: 0.0,
          rough: 0.76 + n2 * 0.18 - seam * 0.08,
          ao: 1 - seam * 0.45 - crack * 0.48,
        };
      })
    );
    this.crackedConcrete = trackMat(
      createMaterialFromMaps(scene, 'mat_cracked_concrete', concreteMaps, 2, 2, {
        bumpLevel: 0.68,
        envIntensity: 0.8,
      })
    );

    // 2b. Damp Concrete (lower roughness along sidewalks / curbs)
    this.dampConcrete = trackMat(
      createMaterialFromMaps(scene, 'mat_damp_concrete', concreteMaps, 2, 4, {
        bumpLevel: 0.62,
        envIntensity: 1.0,
        clearCoat: 0.35,
        clearCoatRoughness: 0.24,
      })
    );

    // 3. Painted Industrial Metal
    const paintedMaps = trackMaps(
      generatePBRMaps(scene, 'painted_metal', sz, 23, 1.25, (u, v, n1, n2) => {
        const panel = (u * 4) % 1 < 0.025 || (v * 4) % 1 < 0.025 ? 1 : 0;
        const chip = n2 > 0.76 ? 1 : 0;
        return {
          r: chip ? 92 : 34 + n1 * 18 - panel * 12,
          g: chip ? 98 : 50 + n1 * 22 - panel * 14,
          b: chip ? 110 : 72 + n1 * 26 - panel * 18,
          h: 0.6 - panel * 0.4 - chip * 0.14 + n2 * 0.1,
          metal: chip ? 0.92 : 0.38,
          rough: chip ? 0.28 : 0.44 + n1 * 0.22,
          ao: 1 - panel * 0.4,
        };
      })
    );
    this.paintedMetal = trackMat(
      createMaterialFromMaps(scene, 'mat_painted_metal', paintedMaps, 2, 2, {
        bumpLevel: 0.58,
        envIntensity: 1.15,
        clearCoat: 0.3,
        clearCoatRoughness: 0.2,
      })
    );

    // 4. Brushed Steel (true conductor: high metal, low-mid roughness)
    const steelMaps = trackMaps(
      generatePBRMaps(scene, 'brushed_steel', sz, 37, 0.95, (_u, v, n1, n2) => {
        const brush = valueNoise(v * 96, n1 * 2, 91) * 0.5 + 0.5;
        const val = 128 + brush * 34 + n2 * 16;
        return {
          r: val * 0.92,
          g: val * 0.98,
          b: val * 1.06,
          h: brush * 0.32 + n2 * 0.12,
          metal: 0.94,
          rough: 0.22 + brush * 0.18,
          ao: 0.88 + n1 * 0.12,
        };
      })
    );
    this.brushedSteel = trackMat(
      createMaterialFromMaps(scene, 'mat_brushed_steel', steelMaps, 2, 2, {
        bumpLevel: 0.48,
        envIntensity: 1.35,
      })
    );

    // 5. Oxidized / Rusted Metal
    const rustMaps = trackMaps(
      generatePBRMaps(scene, 'oxidized_metal', sz, 51, 2.0, (_u, _v, n1, n2) => {
        const rust = Math.max(0, Math.min(1, (n1 - 0.44) * 3.0));
        return {
          r: 62 + rust * 74 + n2 * 14,
          g: 64 + rust * 24 + n2 * 10,
          b: 72 - rust * 26,
          h: n2 * 0.55 + rust * 0.22,
          metal: 0.86 * (1 - rust * 0.8),
          rough: 0.34 + rust * 0.56,
          ao: 0.68 + n1 * 0.32,
        };
      })
    );
    this.oxidizedMetal = trackMat(
      createMaterialFromMaps(scene, 'mat_oxidized_metal', rustMaps, 2, 2, {
        bumpLevel: 0.72,
        envIntensity: 1.0,
      })
    );

    // 6. Architectural Glass (clear reflective)
    this.glass = trackMat(new PBRMaterial('mat_glass', scene));
    this.glass.albedoColor = new Color3(0.05, 0.13, 0.19);
    this.glass.metallic = 0.25;
    this.glass.roughness = 0.06;
    this.glass.alpha = 0.72;
    this.glass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    this.glass.environmentIntensity = 1.9;
    this.glass.clearCoat.isEnabled = true;
    this.glass.clearCoat.intensity = 1.0;
    this.glass.clearCoat.roughness = 0.04;

    // 6b. Dirty / Weathered Storefront & Vehicle Glass
    this.dirtyGlass = trackMat(new PBRMaterial('mat_dirty_glass', scene));
    this.dirtyGlass.albedoColor = new Color3(0.06, 0.11, 0.15);
    this.dirtyGlass.metallic = 0.18;
    this.dirtyGlass.roughness = 0.28;
    this.dirtyGlass.alpha = 0.84;
    this.dirtyGlass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    this.dirtyGlass.environmentIntensity = 1.45;
    this.dirtyGlass.clearCoat.isEnabled = true;
    this.dirtyGlass.clearCoat.intensity = 0.75;
    this.dirtyGlass.clearCoat.roughness = 0.18;

    // 6c. Weathered Urban Brick Masonry
    const brickMaps = trackMaps(
      generatePBRMaps(scene, 'brick', sz, 163, 2.0, (u, v, n1, n2) => {
        const row = Math.floor(v * 12);
        const offset = (row % 2) * 0.5;
        const bx = (u * 6 + offset) % 1;
        const by = (v * 12) % 1;
        const mortar = bx < 0.06 || by < 0.12 ? 1 : 0;
        const stain = Math.max(0, Math.min(1, (n1 - 0.5) * 2.4));
        const r = mortar ? 46 : 74 + n2 * 24 - stain * 22;
        const g = mortar ? 48 : 42 + n2 * 12 - stain * 14;
        const b = mortar ? 54 : 38 + n2 * 10 - stain * 10;
        return {
          r, g, b,
          h: mortar ? 0.12 : 0.72 + n2 * 0.15,
          metal: 0.0,
          rough: mortar ? 0.94 : 0.78 + n2 * 0.14 - stain * 0.18,
          ao: mortar ? 0.42 : 0.88 + n1 * 0.12,
        };
      })
    );
    this.brick = trackMat(
      createMaterialFromMaps(scene, 'mat_brick', brickMaps, 2, 3, {
        bumpLevel: 0.78,
        envIntensity: 0.75,
        clearCoat: 0.18,
        clearCoatRoughness: 0.35,
      })
    );

    // 6d. Cut Stone / Foundation Blocks
    const stoneMaps = trackMaps(
      generatePBRMaps(scene, 'stone', sz, 179, 1.7, (u, v, n1, n2) => {
        const seam = ((u * 3) % 1) < 0.04 || ((v * 6) % 1) < 0.05 ? 1 : 0;
        const c = 56 + n1 * 28 + n2 * 18 - seam * 22;
        return {
          r: c * 0.92,
          g: c * 0.98,
          b: c * 1.05,
          h: seam ? 0.15 : 0.65 + n2 * 0.25,
          metal: 0.0,
          rough: 0.74 + n2 * 0.2,
          ao: seam ? 0.45 : 0.86 + n1 * 0.14,
        };
      })
    );
    this.stone = trackMat(
      createMaterialFromMaps(scene, 'mat_stone', stoneMaps, 2, 2, {
        bumpLevel: 0.72,
        envIntensity: 0.85,
      })
    );

    // 6e. Rain-Soaked Metallic Vehicle Body Paint
    this.vehicleBody = trackMat(new PBRMaterial('mat_vehicle_body', scene));
    this.vehicleBody.albedoColor = new Color3(0.09, 0.13, 0.18);
    this.vehicleBody.metallic = 0.76;
    this.vehicleBody.roughness = 0.22;
    this.vehicleBody.environmentIntensity = 1.5;
    this.vehicleBody.clearCoat.isEnabled = true;
    this.vehicleBody.clearCoat.intensity = 1.0;
    this.vehicleBody.clearCoat.roughness = 0.06;

    // 6f. Matte Rubber Tires
    this.rubberTire = trackMat(new PBRMaterial('mat_rubber_tire', scene));
    this.rubberTire.albedoColor = new Color3(0.06, 0.065, 0.07);
    this.rubberTire.metallic = 0.0;
    this.rubberTire.roughness = 0.88;
    this.rubberTire.environmentIntensity = 0.5;

    // 7. Animated Water Ripple Normal Map
    const waterH = new Float32Array(sz * sz);
    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const u = (x / sz) * Math.PI * 2;
        const v = (y / sz) * Math.PI * 2;
        waterH[y * sz + x] =
          Math.sin(u * 3 + v * 2) * 0.25 +
          Math.cos(u * 5 - v * 4) * 0.15 +
          fbm((x / sz) * 6, (y / sz) * 6, 77, 3) * 0.6;
      }
    }
    this.waterNormalTex = buildNormalFromHeight(scene, 'water_ripple', waterH, sz, 1.65);
    this.waterNormalTex.uScale = 5;
    this.waterNormalTex.vScale = 5;
    this.textures.push(this.waterNormalTex);

    // 8. Industrial Grated Flooring
    const floorMaps = trackMaps(
      generatePBRMaps(scene, 'industrial_floor', sz, 67, 2.1, (u, v, n1, n2) => {
        const gx = (u * 8) % 1;
        const gy = (v * 8) % 1;
        const border = gx < 0.08 || gy < 0.08 ? 1 : 0;
        const diamond = Math.abs(gx - 0.5) + Math.abs(gy - 0.5) < 0.22 ? 1 : 0;
        const c = border ? 58 : 34 + diamond * 26 + n1 * 14;
        return {
          r: c * 0.9,
          g: c * 0.98,
          b: c * 1.1,
          h: border * 0.45 + diamond * 0.28 + n2 * 0.1,
          metal: 0.78,
          rough: border ? 0.28 : 0.42 + n1 * 0.2,
          ao: border ? 1 : 0.72 + diamond * 0.2,
        };
      })
    );
    this.industrialFloor = trackMat(
      createMaterialFromMaps(scene, 'mat_industrial_floor', floorMaps, 4, 4, {
        bumpLevel: 0.68,
        envIntensity: 1.25,
        clearCoat: 0.4,
      })
    );

    // 9. Ceramic Archive Tiles
    const tileMaps = trackMaps(
      generatePBRMaps(scene, 'ceramic_tiles', sz, 83, 1.6, (u, v, n1, n2) => {
        const tx = (u * 6) % 1;
        const ty = (v * 6) % 1;
        const grout = tx < 0.045 || ty < 0.045 ? 1 : 0;
        const c = grout ? 24 : 68 + n1 * 22 + n2 * 10;
        return {
          r: c * 0.88,
          g: c * 1.02,
          b: c * 1.12,
          h: grout ? 0.1 : 0.72 + n2 * 0.06,
          metal: 0.0,
          rough: grout ? 0.92 : 0.26 + n1 * 0.14,
          ao: grout ? 0.42 : 0.92 + n1 * 0.08,
        };
      })
    );
    this.ceramicTiles = trackMat(
      createMaterialFromMaps(scene, 'mat_ceramic_tiles', tileMaps, 3, 3, {
        bumpLevel: 0.58,
        envIntensity: 1.1,
        clearCoat: 0.5,
      })
    );

    // 10. Character Clothing & Armor
    const cloakMaps = trackMaps(
      generatePBRMaps(scene, 'character_cloak', sz, 101, 1.1, (u, v, n1, _n2) => {
        const weave = Math.sin(u * 140) * Math.sin(v * 140) * 0.5 + 0.5;
        return {
          r: 28 + n1 * 14 + weave * 8,
          g: 44 + n1 * 16 + weave * 10,
          b: 68 + n1 * 22 + weave * 12,
          h: weave * 0.3 + n1 * 0.18,
          metal: 0.04,
          rough: 0.76 + weave * 0.16,
          ao: 0.8 + weave * 0.2,
        };
      })
    );
    this.characterCloak = trackMat(
      createMaterialFromMaps(scene, 'mat_character_cloak', cloakMaps, 2, 2, {
        bumpLevel: 0.45,
        envIntensity: 0.95,
      })
    );

    this.characterArmor = trackMat(new PBRMaterial('mat_character_armor', scene));
    this.characterArmor.albedoColor = new Color3(0.14, 0.2, 0.28);
    this.characterArmor.metallic = 0.85;
    this.characterArmor.roughness = 0.26;
    this.characterArmor.environmentIntensity = 1.35;

    this.characterTrim = trackMat(new PBRMaterial('mat_character_trim', scene));
    this.characterTrim.albedoColor = new Color3(0.28, 0.36, 0.46);
    this.characterTrim.metallic = 0.92;
    this.characterTrim.roughness = 0.2;
    this.characterTrim.environmentIntensity = 1.4;

    // 11. Electronic Equipment Panels
    const elecMaps = trackMaps(
      generatePBRMaps(scene, 'electronics', sz, 131, 1.5, (u, v, n1) => {
        const grid = (u * 8) % 1 < 0.07 || (v * 8) % 1 < 0.07 ? 1 : 0;
        return {
          r: grid ? 18 : 28 + n1 * 16,
          g: grid ? 26 : 40 + n1 * 18,
          b: grid ? 38 : 56 + n1 * 22,
          h: grid ? 0.2 : 0.7 + n1 * 0.1,
          metal: 0.68,
          rough: 0.3 + n1 * 0.16,
          ao: grid ? 0.5 : 0.9,
        };
      })
    );
    this.electronics = trackMat(
      createMaterialFromMaps(scene, 'mat_electronics', elecMaps, 2, 2, {
        bumpLevel: 0.52,
        envIntensity: 1.15,
      })
    );

    // 11b. Industrial Hazard Warning Chevron Stripes
    const chevronMaps = trackMaps(
      generatePBRMaps(scene, 'warning_chevron', sz, 149, 0.9, (u, v, n1) => {
        const stripe = Math.floor((u + v) * 8) % 2 === 0 ? 1 : 0;
        return {
          r: stripe ? 185 * (0.8 + n1 * 0.2) : 28,
          g: stripe ? 128 * (0.8 + n1 * 0.2) : 32,
          b: stripe ? 32 : 38,
          h: 0.5 + n1 * 0.12,
          metal: 0.15,
          rough: 0.55 + n1 * 0.22,
          ao: 0.85 + n1 * 0.15,
        };
      })
    );
    this.warningChevron = trackMat(
      createMaterialFromMaps(scene, 'mat_warning_chevron', chevronMaps, 2, 1, {
        bumpLevel: 0.35,
        envIntensity: 0.9,
      })
    );

    // 12. HDR Emissive Energy Materials (balanced to bloom cleanly without washing out)
    this.emissiveCyan = trackMat(new PBRMaterial('mat_emissive_cyan', scene));
    this.emissiveCyan.albedoColor = new Color3(0.22, 0.82, 0.92);
    this.emissiveCyan.emissiveColor = new Color3(0.28, 0.88, 1.0);
    this.emissiveCyan.emissiveIntensity = 2.2;
    this.emissiveCyan.roughness = 0.15;

    this.emissiveAmber = trackMat(new PBRMaterial('mat_emissive_amber', scene));
    this.emissiveAmber.albedoColor = new Color3(0.95, 0.68, 0.3);
    this.emissiveAmber.emissiveColor = new Color3(1.0, 0.64, 0.22);
    this.emissiveAmber.emissiveIntensity = 2.15;
    this.emissiveAmber.roughness = 0.15;

    this.emissiveCoral = trackMat(new PBRMaterial('mat_emissive_coral', scene));
    this.emissiveCoral.albedoColor = new Color3(0.95, 0.26, 0.36);
    this.emissiveCoral.emissiveColor = new Color3(1.0, 0.24, 0.34);
    this.emissiveCoral.emissiveIntensity = 2.3;
    this.emissiveCoral.roughness = 0.2;

    this.emissiveWindowWarm = trackMat(new PBRMaterial('mat_win_warm', scene));
    this.emissiveWindowWarm.albedoColor = new Color3(0.9, 0.68, 0.38);
    this.emissiveWindowWarm.emissiveColor = new Color3(1.0, 0.64, 0.26);
    this.emissiveWindowWarm.emissiveIntensity = 1.35;
    this.emissiveWindowWarm.roughness = 0.08;

    this.emissiveWindowCool = trackMat(new PBRMaterial('mat_win_cool', scene));
    this.emissiveWindowCool.albedoColor = new Color3(0.38, 0.82, 0.92);
    this.emissiveWindowCool.emissiveColor = new Color3(0.28, 0.78, 0.95);
    this.emissiveWindowCool.emissiveIntensity = 1.2;
    this.emissiveWindowCool.roughness = 0.08;

    this.phaseBridgeActive = trackMat(new PBRMaterial('mat_phase_active', scene));
    this.phaseBridgeActive.albedoColor = new Color3(0.16, 0.7, 0.84);
    this.phaseBridgeActive.emissiveColor = new Color3(0.26, 0.9, 1.0);
    this.phaseBridgeActive.emissiveIntensity = 1.65;
    this.phaseBridgeActive.metallic = 0.35;
    this.phaseBridgeActive.roughness = 0.14;
    this.phaseBridgeActive.alpha = 0.92;
    this.phaseBridgeActive.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;

    this.phaseBridgeGhost = trackMat(new PBRMaterial('mat_phase_ghost', scene));
    this.phaseBridgeGhost.albedoColor = new Color3(0.18, 0.74, 0.88);
    this.phaseBridgeGhost.emissiveColor = new Color3(0.16, 0.62, 0.8);
    this.phaseBridgeGhost.emissiveIntensity = 0.55;
    this.phaseBridgeGhost.alpha = 0.18;
    this.phaseBridgeGhost.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  }

  dispose(): void {
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.materials = [];
    this.textures = [];
  }
}
