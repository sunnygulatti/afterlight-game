import {
  type Camera,
  Color3,
  type DepthRenderer,
  Effect,
  Matrix,
  PostProcess,
  type Scene,
  Vector3,
} from '@babylonjs/core';

const VOLUMETRIC_FOG_SHADER_NAME = 'afterlightVolumetricFog';

const VOLUMETRIC_FOG_FRAG = /* glsl */ `
  precision highp float;

  varying vec2 vUV;
  uniform sampler2D textureSampler;
  uniform sampler2D depthSampler;

  uniform mat4 uInvViewProj;
  uniform vec3 uCameraPos;
  uniform vec2 uClipNearFar; // x = near, y = far
  uniform float uTime;
  uniform float uFogDensity;
  uniform float uHeightFalloff;
  uniform float uBaseHeight;
  uniform vec3 uFogColor;
  uniform vec3 uScatterColor;
  uniform float uChronoAmount;
  uniform int uSamples;

  // Dynamic world-space lights interacting with volumetric fog
  uniform vec3 uLightPos[6];
  uniform vec3 uLightColor[6];
  uniform float uLightIntensity[6];
  uniform int uLightCount;
  uniform vec3 uSunDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3D(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.52;
    v += a * noise3D(p); p *= 2.03; a *= 0.48;
    v += a * noise3D(p); p *= 2.01; a *= 0.45;
    v += a * noise3D(p);
    return v;
  }

  vec3 reconstructWorldPos(vec2 uv, float rawDepth) {
    // Babylon DepthRenderer stores linear depth normalized to [0..1] when using default mode,
    // so we reconstruct the view ray from far-plane NDC and scale by linear depth.
    vec4 ndcFar = vec4(uv * 2.0 - 1.0, 1.0, 1.0);
    vec4 worldFar = uInvViewProj * ndcFar;
    worldFar /= worldFar.w;
    vec3 ray = worldFar.xyz - uCameraPos;
    float linZ = clamp(rawDepth, 0.0, 1.0);
    return uCameraPos + ray * linZ;
  }

  void main(void) {
    vec4 sceneCol = texture2D(textureSampler, vUV);
    float rawDepth = texture2D(depthSampler, vUV).r;

    vec3 worldPos = reconstructWorldPos(vUV, rawDepth);
    vec3 rayVec = worldPos - uCameraPos;
    float maxDist = min(length(rayVec), 110.0);
    vec3 rayDir = rayVec / max(length(rayVec), 0.0001);

    // Interleaved gradient noise jitter eliminates banding across ray-march steps
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

    int steps = max(8, uSamples);
    float stepSize = maxDist / float(steps);
    float t = stepSize * jitter;

    float transmittance = 1.0;
    vec3 accumLight = vec3(0.0);

    // Henyey-Greenstein phase anisotropy for forward god-ray glow
    float sunDot = dot(rayDir, normalize(uSunDir));
    float hgPhase = 0.25 + 0.75 * pow(clamp(sunDot * 0.5 + 0.5, 0.0, 1.0), 4.0);

    vec3 chronoTint = mix(uFogColor, vec3(0.07, 0.24, 0.34), uChronoAmount * 0.65);

    for (int i = 0; i < 28; i++) {
      if (i >= steps) break;
      vec3 p = uCameraPos + rayDir * t;

      // Soft near-camera fade prevents bright fog halos around Vesper & thin poles
      float nearFade = smoothstep(2.5, 9.5, t);
      // Height-based atmospheric stratification
      float heightFactor = exp(-max(p.y - uBaseHeight, 0.0) * uHeightFalloff);
      // Drifting 3D volumetric noise
      vec3 drift = vec3(uTime * 0.22, -uTime * 0.04, uTime * 0.14);
      float n = fbm3(p * 0.075 + drift);
      float localDensity = uFogDensity * nearFade * heightFactor * (0.48 + 0.92 * n);

      if (localDensity > 0.0002) {
        vec3 stepLight = chronoTint * (0.42 + 0.58 * hgPhase);

        // Scatter contribution from real 3D point/street/reactor lights
        for (int j = 0; j < 6; j++) {
          if (j >= uLightCount) break;
          vec3 toLight = uLightPos[j] - p;
          float d2 = dot(toLight, toLight);
          float atten = uLightIntensity[j] / (1.0 + d2 * 0.045);
          stepLight += uLightColor[j] * atten * 0.85;
        }

        // Subtle atmospheric cyan god-ray scattering boost
        stepLight += uScatterColor * (0.06 + 0.14 * hgPhase) * (1.0 + uChronoAmount * 0.45);

        float ext = exp(-localDensity * stepSize);
        accumLight += transmittance * stepLight * (1.0 - ext);
        transmittance *= ext;

        if (transmittance < 0.05) break;
      }

      t += stepSize;
    }

    vec3 finalRgb = sceneCol.rgb * transmittance + accumLight;
    gl_FragColor = vec4(finalRgb, sceneCol.a);
  }
`;

export interface FogLightSource {
  position: Vector3;
  color: Color3;
  intensity: number;
}

/**
 * Genuine GPU depth-aware ray-marched volumetric fog post-process.
 * Reconstructs world rays from Scene DepthRenderer, evaluates 3D drifting fBm noise
 * and height-based density, and accumulates physically attenuated scattering from
 * live world lights + forward Henyey-Greenstein phase god rays.
 */
export class VolumetricFogPipeline {
  public postProcess: PostProcess;
  private depthRenderer: DepthRenderer;
  private lights: FogLightSource[] = [];
  private fogDensity = 0.022;
  private heightFalloff = 0.14;
  private baseHeight = 0.5;
  private fogColor = new Color3(0.05, 0.11, 0.19);
  private scatterColor = new Color3(0.18, 0.52, 0.64);
  private sunDir = new Vector3(-0.35, 0.55, 0.72).normalize();
  private samples = 24;
  private elapsed = 0;
  private chronoAmount = 0;
  private invViewProj = Matrix.Identity();

  constructor(scene: Scene, camera: Camera, samples: number, fogScale = 0.72) {
    this.samples = samples;
    Effect.ShadersStore[`${VOLUMETRIC_FOG_SHADER_NAME}FragmentShader`] = VOLUMETRIC_FOG_FRAG;

    this.depthRenderer = scene.enableDepthRenderer(camera, false, true);

    this.postProcess = new PostProcess(
      'AfterlightVolumetricFog',
      VOLUMETRIC_FOG_SHADER_NAME,
      [
        'uInvViewProj',
        'uCameraPos',
        'uClipNearFar',
        'uTime',
        'uFogDensity',
        'uHeightFalloff',
        'uBaseHeight',
        'uFogColor',
        'uScatterColor',
        'uChronoAmount',
        'uSamples',
        'uLightPos',
        'uLightColor',
        'uLightIntensity',
        'uLightCount',
        'uSunDir',
      ],
      ['depthSampler'],
      fogScale,
      camera
    );

    this.postProcess.onApply = (effect) => {
      const vp = scene.getTransformMatrix();
      vp.invertToRef(this.invViewProj);

      effect.setTexture('depthSampler', this.depthRenderer.getDepthMap());
      effect.setMatrix('uInvViewProj', this.invViewProj);
      effect.setVector3('uCameraPos', camera.globalPosition ?? camera.position);
      effect.setFloat2('uClipNearFar', camera.minZ, camera.maxZ);
      effect.setFloat('uTime', this.elapsed);
      effect.setFloat('uFogDensity', this.fogDensity);
      effect.setFloat('uHeightFalloff', this.heightFalloff);
      effect.setFloat('uBaseHeight', this.baseHeight);
      effect.setColor3('uFogColor', this.fogColor);
      effect.setColor3('uScatterColor', this.scatterColor);
      effect.setFloat('uChronoAmount', this.chronoAmount);
      effect.setInt('uSamples', this.samples);
      effect.setVector3('uSunDir', this.sunDir);

      const posArr: number[] = [];
      const colArr: number[] = [];
      const intArr: number[] = [];
      const count = Math.min(6, this.lights.length);
      for (let i = 0; i < 6; i++) {
        const l = this.lights[i];
        if (l) {
          posArr.push(l.position.x, l.position.y, l.position.z);
          colArr.push(l.color.r, l.color.g, l.color.b);
          intArr.push(l.intensity);
        } else {
          posArr.push(0, 0, 0);
          colArr.push(0, 0, 0);
          intArr.push(0);
        }
      }
      effect.setArray3('uLightPos', posArr);
      effect.setArray3('uLightColor', colArr);
      effect.setFloatArray('uLightIntensity', intArr);
      effect.setInt('uLightCount', count);
    };
  }

  configure(opts: {
    density: number;
    heightFalloff: number;
    baseHeight: number;
    fogColor: Color3;
    scatterColor: Color3;
    lights: FogLightSource[];
  }): void {
    this.fogDensity = opts.density;
    this.heightFalloff = opts.heightFalloff;
    this.baseHeight = opts.baseHeight;
    this.fogColor = opts.fogColor;
    this.scatterColor = opts.scatterColor;
    this.lights = opts.lights;
  }

  setSamples(samples: number): void {
    this.samples = samples;
  }

  update(dt: number, chronoActive: boolean): void {
    this.elapsed += dt * (chronoActive ? 0.14 : 1.0);
    const target = chronoActive ? 1.0 : 0.0;
    this.chronoAmount += (target - this.chronoAmount) * Math.min(1, dt * 5);
  }

  dispose(): void {
    this.postProcess.dispose();
  }
}
