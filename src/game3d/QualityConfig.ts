import type { GraphicsQuality } from '../game/types';

export interface QualityPreset {
  id: GraphicsQuality;
  label: string;
  reflectionSize: number;
  shadowMapSize: number;
  fogSamples: number;
  rainCount: number;
  splashCount: number;
  bloomKernel: number;
  bloomWeight: number;
  grainIntensity: number;
  hardwareScaling: number;
  pbrTexSize: number;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  high: {
    id: 'high',
    label: 'High',
    reflectionSize: 1024,
    shadowMapSize: 2048,
    fogSamples: 24,
    rainCount: 950,
    splashCount: 160,
    bloomKernel: 64,
    bloomWeight: 0.48,
    grainIntensity: 6.5,
    hardwareScaling: 1.0,
    pbrTexSize: 512,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    reflectionSize: 512,
    shadowMapSize: 1024,
    fogSamples: 16,
    rainCount: 520,
    splashCount: 90,
    bloomKernel: 48,
    bloomWeight: 0.4,
    grainIntensity: 5.0,
    hardwareScaling: 1.0,
    pbrTexSize: 256,
  },
  low: {
    id: 'low',
    label: 'Low',
    reflectionSize: 256,
    shadowMapSize: 512,
    fogSamples: 10,
    rainCount: 240,
    splashCount: 40,
    bloomKernel: 32,
    bloomWeight: 0.3,
    grainIntensity: 0,
    hardwareScaling: 1.25,
    pbrTexSize: 256,
  },
};
