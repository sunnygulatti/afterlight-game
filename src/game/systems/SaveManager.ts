import {
  SAVE_STORAGE_KEY,
  SAVE_VERSION,
  SETTINGS_STORAGE_KEY,
} from '../constants';
import type { EndingId, GraphicsQuality, SaveData, SectorId, SettingsData } from '../types';

function detectDefaultQuality(): GraphicsQuality {
  try {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isMobile) return 'medium';
    const cores = navigator.hardwareConcurrency || 4;
    if (cores <= 2) return 'low';
    if (cores <= 4) return 'medium';
    return 'high';
  } catch {
    return 'medium';
  }
}

export const DEFAULT_SETTINGS: SettingsData = {
  masterVolume: 0.8,
  musicVolume: 0.55,
  sfxVolume: 0.8,
  screenShake: true,
  reducedMotion: false,
  controlSensitivity: 1.0,
  graphicsQuality: detectDefaultQuality(),
};

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    unlockedSectors: [1],
    currentSector: 1,
    checkpointId: null,
    collectedFragments: [],
    discoveredEchoes: [],
    decisions: {},
    unlockedEndings: [],
    lastEnding: null,
    completedSectors: [],
    bestTotalTimeMs: null,
    sectorBestTimesMs: {},
    activeRunTimeMs: 0,
    hasCompletedGame: false,
    lastPlayedAt: new Date().toISOString(),
  };
}

function clamp(num: number, min: number, max: number): number {
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function isValidSectorId(value: unknown): value is SectorId {
  return value === 1 || value === 2 || value === 3;
}

function isValidEndingId(value: unknown): value is EndingId {
  return value === 'awakening' || value === 'silence' || value === 'afterlight';
}

function isValidQuality(value: unknown): value is GraphicsQuality {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'ultra';
}

class SaveManagerImpl {
  private saveData: SaveData;
  private settings: SettingsData;

  constructor() {
    this.settings = this.loadSettings();
    this.saveData = this.loadSave();
  }

  private safeGetItem(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private safeSetItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota or privacy mode errors gracefully
    }
  }

  loadSettings(): SettingsData {
    const raw = this.safeGetItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    try {
      const parsed = JSON.parse(raw) as Partial<SettingsData>;
      return {
        masterVolume: clamp(
          typeof parsed.masterVolume === 'number'
            ? parsed.masterVolume
            : DEFAULT_SETTINGS.masterVolume,
          0,
          1
        ),
        musicVolume: clamp(
          typeof parsed.musicVolume === 'number'
            ? parsed.musicVolume
            : DEFAULT_SETTINGS.musicVolume,
          0,
          1
        ),
        sfxVolume: clamp(
          typeof parsed.sfxVolume === 'number'
            ? parsed.sfxVolume
            : DEFAULT_SETTINGS.sfxVolume,
          0,
          1
        ),
        screenShake:
          typeof parsed.screenShake === 'boolean'
            ? parsed.screenShake
            : DEFAULT_SETTINGS.screenShake,
        reducedMotion:
          typeof parsed.reducedMotion === 'boolean'
            ? parsed.reducedMotion
            : DEFAULT_SETTINGS.reducedMotion,
        controlSensitivity: clamp(
          typeof parsed.controlSensitivity === 'number'
            ? parsed.controlSensitivity
            : DEFAULT_SETTINGS.controlSensitivity,
          0.6,
          1.5
        ),
        graphicsQuality: isValidQuality(parsed.graphicsQuality)
          ? parsed.graphicsQuality
          : DEFAULT_SETTINGS.graphicsQuality,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  getSettings(): SettingsData {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<SettingsData>): SettingsData {
    this.settings = {
      ...this.settings,
      ...patch,
      masterVolume: clamp(patch.masterVolume ?? this.settings.masterVolume, 0, 1),
      musicVolume: clamp(patch.musicVolume ?? this.settings.musicVolume, 0, 1),
      sfxVolume: clamp(patch.sfxVolume ?? this.settings.sfxVolume, 0, 1),
      controlSensitivity: clamp(
        patch.controlSensitivity ?? this.settings.controlSensitivity,
        0.6,
        1.5
      ),
      graphicsQuality: isValidQuality(patch.graphicsQuality)
        ? patch.graphicsQuality
        : this.settings.graphicsQuality,
    };
    this.safeSetItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    return this.getSettings();
  }

  loadSave(): SaveData {
    const raw = this.safeGetItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    try {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (!parsed || typeof parsed !== 'object') return createDefaultSave();

      const unlockedRaw = Array.isArray(parsed.unlockedSectors)
        ? parsed.unlockedSectors.filter(isValidSectorId)
        : [];
      const unlockedSectors = Array.from(new Set<SectorId>([1, ...unlockedRaw])).sort() as SectorId[];

      const completedSectors = Array.isArray(parsed.completedSectors)
        ? (Array.from(new Set(parsed.completedSectors.filter(isValidSectorId))).sort() as SectorId[])
        : [];

      const collectedFragments = Array.isArray(parsed.collectedFragments)
        ? Array.from(
            new Set(
              parsed.collectedFragments.filter(
                (id): id is string => typeof id === 'string' && id.length > 0 && id.length < 32
              )
            )
          )
        : [];

      const discoveredEchoes = Array.isArray(parsed.discoveredEchoes)
        ? Array.from(
            new Set(
              parsed.discoveredEchoes.filter(
                (id): id is string => typeof id === 'string' && id.length > 0 && id.length < 32
              )
            )
          )
        : [];

      const decisions: Record<string, string> = {};
      if (parsed.decisions && typeof parsed.decisions === 'object') {
        for (const [k, v] of Object.entries(parsed.decisions)) {
          if (typeof k === 'string' && typeof v === 'string' && k.length < 48 && v.length < 48) {
            decisions[k] = v;
          }
        }
      }

      const unlockedEndings = Array.isArray(parsed.unlockedEndings)
        ? (Array.from(new Set(parsed.unlockedEndings.filter(isValidEndingId))) as EndingId[])
        : [];

      const lastEnding = isValidEndingId(parsed.lastEnding) ? parsed.lastEnding : null;

      const currentSector: SectorId = isValidSectorId(parsed.currentSector)
        ? parsed.currentSector
        : 1;

      const sectorBestTimesMs: Partial<Record<SectorId, number>> = {};
      if (parsed.sectorBestTimesMs && typeof parsed.sectorBestTimesMs === 'object') {
        for (const s of [1, 2, 3] as SectorId[]) {
          const val = (parsed.sectorBestTimesMs as Record<string, unknown>)[String(s)];
          if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
            sectorBestTimesMs[s] = val;
          }
        }
      }

      return {
        version: SAVE_VERSION,
        unlockedSectors,
        currentSector: unlockedSectors.includes(currentSector) ? currentSector : 1,
        checkpointId: typeof parsed.checkpointId === 'string' ? parsed.checkpointId : null,
        collectedFragments,
        discoveredEchoes,
        decisions,
        unlockedEndings,
        lastEnding,
        completedSectors,
        bestTotalTimeMs:
          typeof parsed.bestTotalTimeMs === 'number' &&
          Number.isFinite(parsed.bestTotalTimeMs) &&
          parsed.bestTotalTimeMs > 0
            ? parsed.bestTotalTimeMs
            : null,
        sectorBestTimesMs,
        activeRunTimeMs:
          typeof parsed.activeRunTimeMs === 'number' &&
          Number.isFinite(parsed.activeRunTimeMs) &&
          parsed.activeRunTimeMs >= 0
            ? parsed.activeRunTimeMs
            : 0,
        hasCompletedGame: Boolean(parsed.hasCompletedGame),
        lastPlayedAt:
          typeof parsed.lastPlayedAt === 'string' ? parsed.lastPlayedAt : new Date().toISOString(),
      };
    } catch {
      return createDefaultSave();
    }
  }

  getSave(): SaveData {
    return {
      ...this.saveData,
      unlockedSectors: [...this.saveData.unlockedSectors],
      collectedFragments: [...this.saveData.collectedFragments],
      discoveredEchoes: [...this.saveData.discoveredEchoes],
      decisions: { ...this.saveData.decisions },
      unlockedEndings: [...this.saveData.unlockedEndings],
      completedSectors: [...this.saveData.completedSectors],
      sectorBestTimesMs: { ...this.saveData.sectorBestTimesMs },
    };
  }

  private persistSave(): void {
    this.saveData.lastPlayedAt = new Date().toISOString();
    this.safeSetItem(SAVE_STORAGE_KEY, JSON.stringify(this.saveData));
  }

  hasContinuableProgress(): boolean {
    return (
      this.saveData.collectedFragments.length > 0 ||
      this.saveData.discoveredEchoes.length > 0 ||
      this.saveData.currentSector > 1 ||
      this.saveData.checkpointId !== null ||
      this.saveData.completedSectors.length > 0 ||
      this.saveData.activeRunTimeMs > 1000
    );
  }

  startNewGame(): SaveData {
    const previousBest = this.saveData.bestTotalTimeMs;
    const previousSectorBests = { ...this.saveData.sectorBestTimesMs };
    const previousEndings = [...this.saveData.unlockedEndings];
    this.saveData = createDefaultSave();
    this.saveData.bestTotalTimeMs = previousBest;
    this.saveData.sectorBestTimesMs = previousSectorBests;
    this.saveData.unlockedEndings = previousEndings;
    this.persistSave();
    return this.getSave();
  }

  setCurrentSector(sectorId: SectorId, checkpointId: string | null = null): void {
    if (!this.saveData.unlockedSectors.includes(sectorId)) {
      this.saveData.unlockedSectors.push(sectorId);
      this.saveData.unlockedSectors.sort();
    }
    this.saveData.currentSector = sectorId;
    this.saveData.checkpointId = checkpointId;
    this.persistSave();
  }

  setCheckpoint(checkpointId: string): void {
    this.saveData.checkpointId = checkpointId;
    this.persistSave();
  }

  collectFragment(fragmentId: string): boolean {
    if (this.saveData.collectedFragments.includes(fragmentId)) return false;
    this.saveData.collectedFragments.push(fragmentId);
    this.persistSave();
    return true;
  }

  discoverEcho(echoId: string): boolean {
    if (this.saveData.discoveredEchoes.includes(echoId)) return false;
    this.saveData.discoveredEchoes.push(echoId);
    this.persistSave();
    return true;
  }

  recordDecision(key: string, value: string): void {
    this.saveData.decisions[key] = value;
    this.persistSave();
  }

  setActiveRunTime(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    this.saveData.activeRunTimeMs = Math.floor(ms);
    this.persistSave();
  }

  completeSector(sectorId: SectorId, sectorElapsedMs: number): void {
    if (!this.saveData.completedSectors.includes(sectorId)) {
      this.saveData.completedSectors.push(sectorId);
      this.saveData.completedSectors.sort();
    }
    const prevBest = this.saveData.sectorBestTimesMs[sectorId];
    if (sectorElapsedMs > 0 && (prevBest === undefined || sectorElapsedMs < prevBest)) {
      this.saveData.sectorBestTimesMs[sectorId] = Math.floor(sectorElapsedMs);
    }
    const next = (sectorId + 1) as SectorId;
    if (next <= 3 && !this.saveData.unlockedSectors.includes(next)) {
      this.saveData.unlockedSectors.push(next);
      this.saveData.unlockedSectors.sort();
    }
    this.saveData.checkpointId = null;
    this.persistSave();
  }

  completeGame(
    totalElapsedMs: number,
    endingId: EndingId = 'awakening'
  ): { isNewBest: boolean; bestTimeMs: number } {
    this.saveData.hasCompletedGame = true;
    this.saveData.lastEnding = endingId;
    this.saveData.decisions['final_choice'] = endingId;
    if (!this.saveData.unlockedEndings.includes(endingId)) {
      this.saveData.unlockedEndings.push(endingId);
    }
    const prev = this.saveData.bestTotalTimeMs;
    const isNewBest = prev === null || totalElapsedMs < prev;
    if (isNewBest) {
      this.saveData.bestTotalTimeMs = Math.floor(totalElapsedMs);
    }
    this.persistSave();
    return {
      isNewBest,
      bestTimeMs: this.saveData.bestTotalTimeMs ?? Math.floor(totalElapsedMs),
    };
  }
}

export const SaveManager = new SaveManagerImpl();
