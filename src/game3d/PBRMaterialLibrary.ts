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
  metallicRoughness: DynamicTexture;
  ao: DynamicTexture;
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
  const mr = new DynamicTexture(`${name}_mr`, size, scene, true);
  const aoTex = new DynamicTexture(`${name}_ao`, size, scene, true);
  for (const t of [albedo, mr, aoTex]) {
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.WRAP_ADDRESSMODE;
  }

  const aCtx = albedo.getContext() as CanvasRenderingContext2D;
  const mCtx = mr.getContext() as CanvasRenderingContext2D;
  const oCtx = aoTex.getContext() as CanvasRenderingContext2D;
  const aImg = aCtx.createImageData(size, size);
  const mImg = mCtx.createImageData(size, size);
  const oImg = oCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Seamless-friendly coordinates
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

      // GLTF Metallic-Roughness packed map: G = roughness, B = metallic
      mImg.data[idx] = clampByte(p.ao * 255);
      mImg.data[idx + 1] = clampByte(p.rough * 255);
      mImg.data[idx + 2] = clampByte(p.metal * 255);
      mImg.data[idx + 3] = 255;

      const aoByte = clampByte(p.ao * 255);
      oImg.data[idx] = aoByte;
      oImg.data[idx + 1] = aoByte;
      oImg.data[idx + 2] = aoByte;
      oImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  oCtx.putImageData(oImg, 0, 0);
  albedo.update(false);
  mr.update(false);
  aoTex.update(false);

  const normal = buildNormalFromHeight(scene, name, height, size, normalStrength);
  return { albedo, normal, metallicRoughness: mr, ao: aoTex };
}

function createMaterialFromMaps(
  scene: Scene,
  name: string,
  maps: GeneratedMaps,
  uScale: number,
  vScale: number,
  opts?: { emissive?: Color3; emissiveIntensity?: number; clearCoat?: number; alpha?: number }
): PBRMaterial {
  const mat = new PBRMaterial(name, scene);
  mat.albedoTexture = maps.albedo;
  mat.bumpTexture = maps.normal;
  mat.metallicTexture = maps.metallicRoughness;
  mat.ambientTexture = maps.ao;
  mat.useRoughnessFromMetallicTextureAlpha = false;
  mat.useRoughnessFromMetallicTextureGreen = true;
  mat.useMetallnessFromMetallicTextureBlue = true;
  mat.useAmbientOcclusionFromMetallicTextureRed = true;
  mat.metallic = 1.0;
  mat.roughness = 1.0;
  mat.bumpTexture.level = 0.85;
  mat.environmentIntensity = 0.9;

  for (const t of [maps.albedo, maps.normal, maps.metallicRoughness, maps.ao]) {
    t.uScale = uScale;
    t.vScale = vScale;
  }

  if (opts?.emissive) {
    mat.emissiveColor = opts.emissive;
    mat.emissiveIntensity = opts.emissiveIntensity ?? 1.5;
  }
  if (opts?.clearCoat !== undefined) {
    mat.clearCoat.isEnabled = true;
    mat.clearCoat.intensity = opts.clearCoat;
    mat.clearCoat.roughness = 0.08;
  }
  if (opts?.alpha !== undefined) {
    mat.alpha = opts.alpha;
    mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  }
  return mat;
}

/**
 * Full procedural PBR metallic-roughness material library covering all 12
 * requested material surfaces with genuine Albedo, Normal, Roughness/Metallic,
 * AO, and HDR Emissive response.
 */
export class PBRMaterialLibrary {
  public wetAsphalt: PBRMaterial;
  public crackedConcrete: PBRMaterial;
  public paintedMetal: PBRMaterial;
  public brushedSteel: PBRMaterial;
  public oxidizedMetal: PBRMaterial;
  public glass: PBRMaterial;
  public waterNormalTex: DynamicTexture;
  public industrialFloor: PBRMaterial;
  public ceramicTiles: PBRMaterial;
  public characterCloak: PBRMaterial;
  public characterArmor: PBRMaterial;
  public electronics: PBRMaterial;
  public emissiveCyan: PBRMaterial;
  public emissiveAmber: PBRMaterial;
  public emissiveCoral: PBRMaterial;
  public emissiveWindowWarm: PBRMaterial;
  public emissiveWindowCool: PBRMaterial;
  public phaseBridgeActive: PBRMaterial;
  public phaseBridgeGhost: PBRMaterial;

  constructor(scene: Scene, texSize = 256) {
    const sz = Math.min(512, Math.max(128, texSize));

    // 1. Wet Asphalt with subtle puddle smoothness variation
    const asphaltMaps = generatePBRMaps(scene, 'wet_asphalt', sz, 3, 1.9, (u, v, n1, n2) => {
      const puddle = Math.max(0, Math.min(1, (n1 - 0.52) * 5.0));
      const grit = n2 * 22;
      const lane = Math.abs(u - 0.5) < 0.018 && Math.floor(v * 6) % 2 === 0 ? 1 : 0;
      const base = 18 + grit + lane * 80;
      return {
        r: base * (1 - puddle * 0.25) + lane * 50,
        g: base * 1.05 * (1 - puddle * 0.22) + lane * 30,
        b: base * 1.2 * (1 - puddle * 0.12),
        h: n2 * 0.65 * (1 - puddle * 0.85),
        metal: 0.06 + puddle * 0.28,
        rough: Math.max(0.06, 0.72 * (1 - puddle * 0.86)),
        ao: 0.78 + n1 * 0.22,
      };
    });
    this.wetAsphalt = createMaterialFromMaps(scene, 'mat_wet_asphalt', asphaltMaps, 6, 14, {
      clearCoat: 0.85,
    });

    // 2. Cracked Architectural Concrete
    const concreteMaps = generatePBRMaps(scene, 'cracked_concrete', sz, 11, 2.2, (u, v, n1, n2) => {
      const seam = Math.abs((u * 4) % 1 - 0.5) > 0.48 || Math.abs((v * 4) % 1 - 0.5) > 0.48 ? 1 : 0;
      const crack = Math.abs(n1 - 0.5) < 0.016 ? 1 : 0;
      const c = 48 + n1 * 32 + n2 * 16 - seam * 20 - crack * 26;
      return {
        r: c * 0.92,
        g: c * 1.0,
        b: c * 1.12,
        h: (n1 * 0.5 + n2 * 0.5) - seam * 0.35 - crack * 0.4,
        metal: 0.04,
        rough: 0.62 + n2 * 0.26 - seam * 0.1,
        ao: 1 - seam * 0.45 - crack * 0.5,
      };
    });
    this.crackedConcrete = createMaterialFromMaps(scene, 'mat_cracked_concrete', concreteMaps, 2, 2);

    // 3. Painted Industrial Metal
    const paintedMaps = generatePBRMaps(scene, 'painted_metal', sz, 23, 1.5, (u, v, n1, n2) => {
      const panel = (u * 4) % 1 < 0.03 || (v * 4) % 1 < 0.03 ? 1 : 0;
      const chip = n2 > 0.72 ? 1 : 0;
      return {
        r: chip ? 68 : 28 + n1 * 18 - panel * 12,
        g: chip ? 74 : 44 + n1 * 22 - panel * 14,
        b: chip ? 84 : 66 + n1 * 26 - panel * 18,
        h: 0.6 - panel * 0.45 - chip * 0.15 + n2 * 0.12,
        metal: chip ? 0.88 : 0.48,
        rough: chip ? 0.34 : 0.42 + n1 * 0.22,
        ao: 1 - panel * 0.42,
      };
    });
    this.paintedMetal = createMaterialFromMaps(scene, 'mat_painted_metal', paintedMaps, 2, 2);

    // 4. Brushed Steel
    const steelMaps = generatePBRMaps(scene, 'brushed_steel', sz, 37, 1.2, (_u, v, n1, n2) => {
      const brush = valueNoise(v * 90, n1 * 2, 91) * 0.5 + 0.5;
      const val = 104 + brush * 34 + n2 * 18;
      return {
        r: val * 0.9,
        g: val * 0.98,
        b: val * 1.08,
        h: brush * 0.4 + n2 * 0.15,
        metal: 0.92,
        rough: 0.2 + brush * 0.22,
        ao: 0.85 + n1 * 0.15,
      };
    });
    this.brushedSteel = createMaterialFromMaps(scene, 'mat_brushed_steel', steelMaps, 2, 2);

    // 5. Oxidized / Weathered Metal
    const rustMaps = generatePBRMaps(scene, 'oxidized_metal', sz, 51, 2.5, (_u, _v, n1, n2) => {
      const rust = Math.max(0, Math.min(1, (n1 - 0.42) * 3.0));
      return {
        r: 52 + rust * 68 + n2 * 14,
        g: 56 + rust * 24 + n2 * 10,
        b: 64 - rust * 24,
        h: n2 * 0.6 + rust * 0.25,
        metal: 0.85 * (1 - rust * 0.72),
        rough: 0.36 + rust * 0.52,
        ao: 0.68 + n1 * 0.32,
      };
    });
    this.oxidizedMetal = createMaterialFromMaps(scene, 'mat_oxidized_metal', rustMaps, 2, 2);

    // 6. Architectural Glass
    this.glass = new PBRMaterial('mat_glass', scene);
    this.glass.albedoColor = new Color3(0.08, 0.22, 0.3);
    this.glass.metallic = 0.2;
    this.glass.roughness = 0.08;
    this.glass.alpha = 0.46;
    this.glass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    this.glass.environmentIntensity = 1.6;
    this.glass.reflectivityColor = new Color3(0.6, 0.9, 1.0);

    // 7. Animated Water Normal Map (used by planar MirrorTexture surfaces)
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
    this.waterNormalTex = buildNormalFromHeight(scene, 'water_ripple', waterH, sz, 1.8);
    this.waterNormalTex.uScale = 5;
    this.waterNormalTex.vScale = 5;

    // 8. Industrial Grated Flooring
    const floorMaps = generatePBRMaps(scene, 'industrial_floor', sz, 67, 2.6, (u, v, n1, n2) => {
      const gx = (u * 8) % 1;
      const gy = (v * 8) % 1;
      const border = gx < 0.08 || gy < 0.08 ? 1 : 0;
      const diamond = Math.abs(gx - 0.5) + Math.abs(gy - 0.5) < 0.22 ? 1 : 0;
      const c = border ? 48 : 30 + diamond * 26 + n1 * 14;
      return {
        r: c * 0.88,
        g: c * 0.98,
        b: c * 1.12,
        h: border * 0.5 + diamond * 0.3 + n2 * 0.1,
        metal: 0.72,
        rough: border ? 0.32 : 0.44 + n1 * 0.22,
        ao: border ? 1 : 0.72 + diamond * 0.2,
      };
    });
    this.industrialFloor = createMaterialFromMaps(scene, 'mat_industrial_floor', floorMaps, 4, 4, {
      clearCoat: 0.45,
    });

    // 9. Ceramic Archive Tiles
    const tileMaps = generatePBRMaps(scene, 'ceramic_tiles', sz, 83, 2.0, (u, v, n1, n2) => {
      const tx = (u * 6) % 1;
      const ty = (v * 6) % 1;
      const grout = tx < 0.045 || ty < 0.045 ? 1 : 0;
      const c = grout ? 22 : 58 + n1 * 20 + n2 * 10;
      return {
        r: c * 0.86,
        g: c * 1.02,
        b: c * 1.14,
        h: grout ? 0.1 : 0.7 + n2 * 0.08,
        metal: 0.05,
        rough: grout ? 0.9 : 0.24 + n1 * 0.14,
        ao: grout ? 0.45 : 0.92 + n1 * 0.08,
      };
    });
    this.ceramicTiles = createMaterialFromMaps(scene, 'mat_ceramic_tiles', tileMaps, 3, 3, {
      clearCoat: 0.55,
    });

    // 10. Character Clothing (dark technical weather-cloak)
    const cloakMaps = generatePBRMaps(scene, 'character_cloak', sz, 101, 1.3, (u, v, n1, _n2) => {
      const weave = (Math.sin(u * 140) * Math.sin(v * 140)) * 0.5 + 0.5;
      return {
        r: 22 + n1 * 14 + weave * 8,
        g: 36 + n1 * 16 + weave * 10,
        b: 58 + n1 * 22 + weave * 12,
        h: weave * 0.35 + n1 * 0.2,
        metal: 0.12,
        rough: 0.68 + weave * 0.18,
        ao: 0.78 + weave * 0.2,
      };
    });
    this.characterCloak = createMaterialFromMaps(scene, 'mat_character_cloak', cloakMaps, 2, 2);

    this.characterArmor = new PBRMaterial('mat_character_armor', scene);
    this.characterArmor.albedoColor = new Color3(0.11, 0.16, 0.24);
    this.characterArmor.metallic = 0.78;
    this.characterArmor.roughness = 0.28;

    // 11. Electronic Equipment Panels
    const elecMaps = generatePBRMaps(scene, 'electronics', sz, 131, 2.0, (u, v, n1) => {
      const grid = (u * 8) % 1 < 0.07 || (v * 8) % 1 < 0.07 ? 1 : 0;
      return {
        r: grid ? 16 : 24 + n1 * 16,
        g: grid ? 24 : 36 + n1 * 18,
        b: grid ? 36 : 52 + n1 * 22,
        h: grid ? 0.2 : 0.7 + n1 * 0.1,
        metal: 0.62,
        rough: 0.32 + n1 * 0.18,
        ao: grid ? 0.5 : 0.9,
      };
    });
    this.electronics = createMaterialFromMaps(scene, 'mat_electronics', elecMaps, 2, 2);

    // 12. HDR Emissive Energy Materials (intensity > 1.0 drives real HDR bloom!)
    this.emissiveCyan = new PBRMaterial('mat_emissive_cyan', scene);
    this.emissiveCyan.albedoColor = new Color3(0.25, 0.85, 0.95);
    this.emissiveCyan.emissiveColor = new Color3(0.3, 0.9, 1.0);
    this.emissiveCyan.emissiveIntensity = 2.6;
    this.emissiveCyan.roughness = 0.15;

    this.emissiveAmber = new PBRMaterial('mat_emissive_amber', scene);
    this.emissiveAmber.albedoColor = new Color3(1.0, 0.72, 0.32);
    this.emissiveAmber.emissiveColor = new Color3(1.0, 0.68, 0.25);
    this.emissiveAmber.emissiveIntensity = 2.5;
    this.emissiveAmber.roughness = 0.15;

    this.emissiveCoral = new PBRMaterial('mat_emissive_coral', scene);
    this.emissiveCoral.albedoColor = new Color3(0.95, 0.28, 0.38);
    this.emissiveCoral.emissiveColor = new Color3(1.0, 0.26, 0.36);
    this.emissiveCoral.emissiveIntensity = 2.8;
    this.emissiveCoral.roughness = 0.2;

    this.emissiveWindowWarm = new PBRMaterial('mat_win_warm', scene);
    this.emissiveWindowWarm.albedoColor = new Color3(0.95, 0.75, 0.45);
    this.emissiveWindowWarm.emissiveColor = new Color3(1.0, 0.68, 0.3);
    this.emissiveWindowWarm.emissiveIntensity = 1.65;
    this.emissiveWindowWarm.roughness = 0.1;

    this.emissiveWindowCool = new PBRMaterial('mat_win_cool', scene);
    this.emissiveWindowCool.albedoColor = new Color3(0.45, 0.88, 0.95);
    this.emissiveWindowCool.emissiveColor = new Color3(0.32, 0.85, 1.0);
    this.emissiveWindowCool.emissiveIntensity = 1.4;
    this.emissiveWindowCool.roughness = 0.1;

    this.phaseBridgeActive = new PBRMaterial('mat_phase_active', scene);
    this.phaseBridgeActive.albedoColor = new Color3(0.18, 0.72, 0.85);
    this.phaseBridgeActive.emissiveColor = new Color3(0.28, 0.92, 1.0);
    this.phaseBridgeActive.emissiveIntensity = 1.85;
    this.phaseBridgeActive.metallic = 0.3;
    this.phaseBridgeActive.roughness = 0.15;
    this.phaseBridgeActive.alpha = 0.92;
    this.phaseBridgeActive.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;

    this.phaseBridgeGhost = new PBRMaterial('mat_phase_ghost', scene);
    this.phaseBridgeGhost.albedoColor = new Color3(0.2, 0.78, 0.9);
    this.phaseBridgeGhost.emissiveColor = new Color3(0.18, 0.68, 0.85);
    this.phaseBridgeGhost.emissiveIntensity = 0.65;
    this.phaseBridgeGhost.alpha = 0.18;
    this.phaseBridgeGhost.wireframe = false;
    this.phaseBridgeGhost.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  }
}
