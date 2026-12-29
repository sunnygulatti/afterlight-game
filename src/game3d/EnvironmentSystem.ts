import {
  Constants,
  Effect,
  Mesh,
  MeshBuilder,
  RawCubeTexture,
  type Scene,
  ShaderMaterial,
  Texture,
  Vector3,
} from '@babylonjs/core';
import type { SectorId } from '../game/types';

const SKY_SHADER_NAME = 'afterlightAtmosphericSky';

const SKY_VERT = /* glsl */ `
  precision highp float;
  attribute vec3 position;
  uniform mat4 worldViewProjection;
  varying vec3 vWorldDir;
  void main(void) {
    vWorldDir = position;
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vWorldDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uGlowColor;
  uniform vec3 uGlowDir;
  uniform float uTime;
  uniform float uDawnMix;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    v += a * noise2(p); p *= 2.04; a *= 0.5;
    v += a * noise2(p); p *= 2.02; a *= 0.5;
    v += a * noise2(p);
    return v;
  }

  void main(void) {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;

    // Smooth vertical sky gradient with deep navy zenith and cool teal horizon
    vec3 zenith = mix(uZenithColor, vec3(0.08, 0.22, 0.38), uDawnMix);
    vec3 horizon = mix(uHorizonColor, vec3(0.28, 0.58, 0.68), uDawnMix);

    float upT = clamp(pow(max(h, 0.0), 0.58), 0.0, 1.0);
    vec3 col = mix(horizon, zenith, upT);

    // Subtle below-horizon bounce so distant gaps never show a hard seam
    float downT = clamp(-h * 3.5, 0.0, 1.0);
    col = mix(col, uGroundColor, downT);

    // Soft distant city light pollution & core energy scatter along the horizon
    float horizonBand = exp(-abs(h - 0.04) * 7.5);
    float dirLobe = pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uGlowDir.x, 0.0, uGlowDir.z))), 0.0), 3.0);
    col += uGlowColor * horizonBand * (0.28 + 0.72 * dirLobe);

    // Subtle drifting high-altitude overcast clouds
    if (h > 0.01) {
      vec2 cloudUv = dir.xz / (h + 0.28) * 1.4 + vec2(uTime * 0.008, uTime * 0.004);
      float cloud = fbm2(cloudUv);
      float cloudMask = smoothstep(0.42, 0.78, cloud) * smoothstep(0.01, 0.28, h) * (1.0 - smoothstep(0.75, 1.0, h) * 0.45);
      col += mix(uHorizonColor, uGlowColor, 0.35) * cloudMask * 0.36;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface SectorEnvPalette {
  zenith: [number, number, number];
  horizon: [number, number, number];
  ground: [number, number, number];
  glow: [number, number, number];
  glowDir: [number, number, number];
  envIntensity: number;
}

const SECTOR_ENV_PALETTES: Record<SectorId, SectorEnvPalette> = {
  1: {
    zenith: [0.014, 0.028, 0.068],
    horizon: [0.055, 0.145, 0.225],
    ground: [0.016, 0.028, 0.052],
    glow: [0.95, 0.56, 0.24],
    glowDir: [0.18, 0.08, 1.0],
    envIntensity: 1.15,
  },
  2: {
    zenith: [0.01, 0.03, 0.058],
    horizon: [0.04, 0.165, 0.22],
    ground: [0.012, 0.038, 0.058],
    glow: [0.22, 0.78, 0.88],
    glowDir: [-0.25, 0.12, 1.0],
    envIntensity: 1.05,
  },
  3: {
    zenith: [0.018, 0.026, 0.062],
    horizon: [0.075, 0.125, 0.195],
    ground: [0.024, 0.028, 0.048],
    glow: [1.0, 0.62, 0.26],
    glowDir: [0.0, 0.18, 1.0],
    envIntensity: 1.25,
  },
};

function faceDirection(face: number, u: number, v: number): Vector3 {
  // Standard WebGL cubemap face orientations (+X, -X, +Y, -Y, +Z, -Z)
  switch (face) {
    case 0: return new Vector3(1, -v, -u).normalize();
    case 1: return new Vector3(-1, -v, u).normalize();
    case 2: return new Vector3(u, 1, v).normalize();
    case 3: return new Vector3(u, -1, -v).normalize();
    case 4: return new Vector3(u, -v, 1).normalize();
    default: return new Vector3(-u, -v, -1).normalize();
  }
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n * 255)));
}

/**
 * Generates a sector-coherent procedural cubemap for real Image-Based Lighting (IBL)
 * via Babylon's RawCubeTexture + hardware mipmaps, paired with a matching custom GLSL
 * atmospheric sky dome. Ensures metallic PBR materials reflect cool sky/cyan/amber
 * lighting instead of pure black.
 */
export class EnvironmentSystem {
  private scene: Scene;
  private skyMesh: Mesh;
  private skyMat: ShaderMaterial;
  private envTextures = new Map<SectorId, RawCubeTexture>();
  private currentSector: SectorId | null = null;
  private elapsed = 0;
  private dawnMix = 0;

  constructor(scene: Scene) {
    this.scene = scene;

    Effect.ShadersStore[`${SKY_SHADER_NAME}VertexShader`] = SKY_VERT;
    Effect.ShadersStore[`${SKY_SHADER_NAME}FragmentShader`] = SKY_FRAG;

    this.skyMat = new ShaderMaterial(
      'afterlight_sky_mat',
      scene,
      SKY_SHADER_NAME,
      {
        attributes: ['position'],
        uniforms: [
          'worldViewProjection',
          'uZenithColor',
          'uHorizonColor',
          'uGroundColor',
          'uGlowColor',
          'uGlowDir',
          'uTime',
          'uDawnMix',
        ],
      }
    );
    this.skyMat.backFaceCulling = false;
    this.skyMat.disableDepthWrite = true;

    this.skyMesh = MeshBuilder.CreateSphere(
      'afterlight_sky_dome',
      { diameter: 340, segments: 24 },
      scene
    );
    this.skyMesh.material = this.skyMat;
    this.skyMesh.infiniteDistance = true;
    this.skyMesh.isPickable = false;
    this.skyMesh.applyFog = false;
  }

  private buildEnvironmentCubemap(sectorId: SectorId): RawCubeTexture {
    const pal = SECTOR_ENV_PALETTES[sectorId];
    const size = 64; // Crisp, instant generation; hardware mipmaps provide smooth roughness blur
    const faces: Uint8Array[] = [];
    const gDir = new Vector3(pal.glowDir[0], pal.glowDir[1], pal.glowDir[2]).normalize();
    const cyanDir = new Vector3(-0.7, 0.25, 0.35).normalize();

    for (let face = 0; face < 6; face++) {
      const data = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) {
        const v = (2 * (y + 0.5)) / size - 1;
        for (let x = 0; x < size; x++) {
          const u = (2 * (x + 0.5)) / size - 1;
          const dir = faceDirection(face, u, v);
          const upT = Math.max(0, Math.min(1, Math.pow(Math.max(dir.y, 0), 0.55)));
          const downT = Math.max(0, Math.min(1, -dir.y * 2.5));

          let r = pal.horizon[0] + (pal.zenith[0] - pal.horizon[0]) * upT;
          let g = pal.horizon[1] + (pal.zenith[1] - pal.horizon[1]) * upT;
          let b = pal.horizon[2] + (pal.zenith[2] - pal.horizon[2]) * upT;

          r = r * (1 - downT) + pal.ground[0] * downT;
          g = g * (1 - downT) + pal.ground[1] * downT;
          b = b * (1 - downT) + pal.ground[2] * downT;

          // Broad sky light strip so wet asphalt & brushed steel catch believable grazing highlights
          const horizonBand = Math.exp(-Math.abs(dir.y - 0.08) * 5.2);
          const warmLobe = Math.pow(Math.max(0, Vector3.Dot(dir, gDir)), 6.0);
          const coolLobe = Math.pow(Math.max(0, Vector3.Dot(dir, cyanDir)), 4.0);

          r += pal.glow[0] * (horizonBand * 0.22 + warmLobe * 0.85) + 0.14 * coolLobe;
          g += pal.glow[1] * (horizonBand * 0.22 + warmLobe * 0.72) + 0.55 * coolLobe;
          b += pal.glow[2] * (horizonBand * 0.22 + warmLobe * 0.55) + 0.75 * coolLobe;

          // Boost soft overall energy for crisp metallic response under ACES filmic tone mapping
          const gain = 1.65;
          const idx = (y * size + x) * 4;
          data[idx] = clampByte(r * gain);
          data[idx + 1] = clampByte(g * gain);
          data[idx + 2] = clampByte(b * gain);
          data[idx + 3] = 255;
        }
      }
      faces.push(data);
    }

    const cubeTex = new RawCubeTexture(
      this.scene,
      faces,
      size,
      Constants.TEXTUREFORMAT_RGBA,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
      null
    );
    cubeTex.gammaSpace = false;
    cubeTex.name = `afterlight_ibl_s${sectorId}`;
    return cubeTex;
  }

  applySector(sectorId: SectorId): void {
    const pal = SECTOR_ENV_PALETTES[sectorId];
    if (this.currentSector !== sectorId) {
      this.currentSector = sectorId;
      let cube = this.envTextures.get(sectorId);
      if (!cube) {
        cube = this.buildEnvironmentCubemap(sectorId);
        this.envTextures.set(sectorId, cube);
      }
      this.scene.environmentTexture = cube;
    }

    this.scene.environmentIntensity = pal.envIntensity;
    this.dawnMix = 0;

    this.skyMat.setVector3('uZenithColor', new Vector3(...pal.zenith));
    this.skyMat.setVector3('uHorizonColor', new Vector3(...pal.horizon));
    this.skyMat.setVector3('uGroundColor', new Vector3(...pal.ground));
    this.skyMat.setVector3('uGlowColor', new Vector3(...pal.glow));
    this.skyMat.setVector3('uGlowDir', new Vector3(...pal.glowDir));
    this.skyMat.setFloat('uDawnMix', 0);
  }

  setDawnMix(mix: number): void {
    this.dawnMix = Math.max(0, Math.min(1, mix));
    this.skyMat.setFloat('uDawnMix', this.dawnMix);
  }

  update(dt: number, chronoActive: boolean): void {
    this.elapsed += dt * (chronoActive ? 0.12 : 1.0);
    this.skyMat.setFloat('uTime', this.elapsed);
  }

  dispose(): void {
    this.scene.environmentTexture = null;
    for (const tex of this.envTextures.values()) {
      tex.dispose();
    }
    this.envTextures.clear();
    this.skyMesh.dispose();
    this.skyMat.dispose();
  }
}
