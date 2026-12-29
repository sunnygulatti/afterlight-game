export type ScreenId =
  | 'menu'
  | 'hud'
  | 'pause'
  | 'settings'
  | 'howto'
  | 'credits'
  | 'archive'
  | 'choice'
  | 'results'
  | 'cinematic';

export type SectorId = 1 | 2 | 3;

export type TemporalState = 'still' | 'afterlight';

export type EndingId = 'awakening' | 'silence' | 'afterlight';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface SettingsData {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  screenShake: boolean;
  reducedMotion: boolean;
  controlSensitivity: number; // 0.6..1.5
  graphicsQuality: GraphicsQuality;
}

export interface SaveData {
  version: number;
  unlockedSectors: SectorId[];
  currentSector: SectorId;
  checkpointId: string | null;
  collectedFragments: string[]; // e.g. ['s1_f1', 's1_f2', ...]
  discoveredEchoes: string[]; // e.g. ['s1_e1', ...]
  decisions: Record<string, string>;
  unlockedEndings: EndingId[];
  lastEnding: EndingId | null;
  completedSectors: SectorId[];
  bestTotalTimeMs: number | null;
  sectorBestTimesMs: Partial<Record<SectorId, number>>;
  activeRunTimeMs: number;
  hasCompletedGame: boolean;
  lastPlayedAt: string;
}

export interface PlatformDef {
  id?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'solid' | 'phase' | 'oneway' | 'moving' | 'piston';
  style?: 'concrete' | 'metal' | 'bridge' | 'archive' | 'core';
  // For moving/piston platforms
  moveX?: number;
  moveY?: number;
  speed?: number; // px/sec or cycle rate
  phaseOffset?: number;
}

export interface HazardDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'drone' | 'laser' | 'water' | 'shock' | 'barrier';
  moveX?: number;
  moveY?: number;
  speed?: number;
  cycleOn?: number; // seconds active
  cycleOff?: number; // seconds inactive
  phaseOffset?: number;
  vertical?: boolean;
}

export interface FragmentDef {
  id: string;
  x: number;
  y: number;
  label: string;
  hint?: string;
}

export interface CheckpointDef {
  id: string;
  x: number;
  y: number;
  label: string;
}

export interface TerminalDef {
  id: string;
  x: number;
  y: number;
  title: string;
  message: string;
}

export interface PropDef {
  x: number;
  y: number;
  kind:
    | 'lamp'
    | 'sign'
    | 'pillar'
    | 'pipe'
    | 'shelf'
    | 'clock'
    | 'antenna'
    | 'console'
    | 'debris'
    | 'silhouette';
  scale?: number;
  flip?: boolean;
  text?: string;
}

export interface SectorDef {
  id: SectorId;
  code: string;
  title: string;
  subtitle: string;
  objective: string;
  worldWidth: number;
  worldHeight: number;
  spawn: { x: number; y: number };
  exit: { x: number; y: number; label: string; isFinalRelay?: boolean };
  palette: {
    skyTop: string;
    skyBottom: string;
    fog: string;
    accent: string;
    accentWarm: string;
    platformTop: string;
    platformBody: string;
    water?: string;
  };
  waterLevel?: number;
  platforms: PlatformDef[];
  hazards: HazardDef[];
  fragments: FragmentDef[];
  checkpoints: CheckpointDef[];
  terminals: TerminalDef[];
  props: PropDef[];
}

export interface HudSnapshot {
  sectorId: SectorId;
  sectorCode: string;
  sectorTitle: string;
  objective: string;
  sectorFragments: number;
  sectorFragmentsTotal: number;
  totalFragments: number;
  totalFragmentsMax: number;
  chronoEnergy: number; // 0..100
  chronoActive: boolean;
  chronoCooldown: boolean;
  temporalState: TemporalState;
  echoesDiscovered: number;
  echoesTotal: number;
  elapsedMs: number;
  interactPrompt: string | null;
  loreTitle: string | null;
  loreMessage: string | null;
  statusBanner: string | null;
  exitUnlocked: boolean;
  clockText: string;
  damageFlash: number; // 0..1
}

export interface ResultsSnapshot {
  totalTimeMs: number;
  bestTimeMs: number | null;
  isNewBest: boolean;
  totalFragments: number;
  maxFragments: number;
  echoesDiscovered: number;
  echoesTotal: number;
  endingId: EndingId;
  endingTitle: string;
  endingSummary: string;
  unlockedEndings: EndingId[];
  completedSectors: SectorId[];
  sectorTimesMs: Partial<Record<SectorId, number>>;
}

export interface VirtualInputState {
  left: boolean;
  right: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  shiftPressed: boolean;
  interactPressed: boolean;
}
