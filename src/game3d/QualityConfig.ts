import type { GraphicsQuality } from '../game/types';

export interface QualityPreset {
  id: GraphicsQuality;
  label: string;
  reflectionSize: number;
  reflectionRefreshRate: number; // 1 = every frame, 2 = every 2nd frame
  shadowMapSize: number;
  fogSamples: number;
  fogScale: number;
  rainCount: number;
  splashCount: number;
  bloomEnabled: boolean;
  bloomKernel: number;
  bloomWeight: number;
  fxaaEnabled: boolean;
  sharpenEnabled: boolean;
  grainIntensity: number;
  hardwareScaling: number;
  pbrTexSize: number;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    reflectionSize: 1024,
    reflectionRefreshRate: 1,
    shadowMapSize: 2048,
    fogSamples: 28,
    fogScale: 0.85,
    rainCount: 1300,
    splashCount: 220,
    bloomEnabled: true,
    bloomKernel: 64,
    bloomWeight: 0.44,
    fxaaEnabled: true,
    sharpenEnabled: true,
    grainIntensity: 4.5,
    hardwareScaling: 1.0,
    pbrTexSize: 512,
  },
  high: {
    id: 'high',
    label: 'High',
    reflectionSize: 1024,
    reflectionRefreshRate: 1,
    shadowMapSize: 2048,
    fogSamples: 24,
    fogScale: 0.78,
    rainCount: 950,
    splashCount: 160,
    bloomEnabled: true,
    bloomKernel: 64,
    bloomWeight: 0.4,
    fxaaEnabled: true,
    sharpenEnabled: true,
    grainIntensity: 4.0,
    hardwareScaling: 1.0,
    pbrTexSize: 512,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    reflectionSize: 512,
    reflectionRefreshRate: 1,
    shadowMapSize: 1024,
    fogSamples: 16,
    fogScale: 0.68,
    rainCount: 520,
    splashCount: 90,
    bloomEnabled: true,
    bloomKernel: 48,
    bloomWeight: 0.34,
    fxaaEnabled: true,
    sharpenEnabled: true,
    grainIntensity: 3.5,
    hardwareScaling: 1.0,
    pbrTexSize: 256,
  },
  low: {
    id: 'low',
    label: 'Low',
    reflectionSize: 256,
    reflectionRefreshRate: 2,
    shadowMapSize: 512,
    fogSamples: 10,
    fogScale: 0.52,
    rainCount: 240,
    splashCount: 40,
    bloomEnabled: false,
    bloomKernel: 32,
    bloomWeight: 0.0,
    fxaaEnabled: false,
    sharpenEnabled: false,
    grainIntensity: 0,
    hardwareScaling: 1.25,
    pbrTexSize: 256,
  },
};
