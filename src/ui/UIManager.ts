import { ECHO_RECORDS, FRAGMENT_RECORDS } from '../game/data/narrative';
import { AudioManager } from '../game/systems/AudioManager';
import { evaluateEndings } from '../game/systems/EndingSystem';
import { GameBridge } from '../game/systems/GameBridge';
import { SaveManager } from '../game/systems/SaveManager';
import type {
  EndingId,
  HudSnapshot,
  ResultsSnapshot,
  ScreenId,
  SectorId,
} from '../game/types';

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export class UIManager {
  private root: HTMLElement;
  private screens = new Map<ScreenId, HTMLElement>();
  private currentScreen: ScreenId = 'menu';
  private returnScreenFromModal: ScreenId = 'menu';

  // HUD refs
  private hudSectorCode!: HTMLElement;
  private hudSectorTitle!: HTMLElement;
  private hudObjective!: HTMLElement;
  private hudFragPips: HTMLElement[] = [];
  private hudFragTotal!: HTMLElement;
  private hudTimer!: HTMLElement;
  private hudClock!: HTMLElement;
  private chronoFill!: HTMLElement;
  private chronoStatus!: HTMLElement;
  private hintChip!: HTMLElement;
  private statusBanner!: HTMLElement;
  private loreToast!: HTMLElement;
  private loreTitle!: HTMLElement;
  private loreBody!: HTMLElement;
  private damageFlashEl!: HTMLElement;
  private sectorArrival!: HTMLElement;
  private cinematicCaption!: HTMLElement;

  // Dynamic Menu refs
  private continueBtn!: HTMLButtonElement;
  private continueMeta!: HTMLElement;
  private sectorChipsWrap!: HTMLElement;

  // Results refs
  private resultsTime!: HTMLElement;
  private resultsBest!: HTMLElement;
  private resultsFragments!: HTMLElement;
  private resultsSectors!: HTMLElement;
  private resultsBadge!: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.buildDOM();
    this.bindBridge();
    this.showScreen('menu');
  }

  private buildDOM(): void {
    this.root.innerHTML = `
      <!-- DAMAGE FLASH -->
      <div class="damage-flash" id="damage-flash"></div>

      <!-- SECTOR ARRIVAL CARD -->
      <div class="sector-arrival" id="sector-arrival">
        <div class="sector-arrival-inner">
          <div class="sector-arrival-code" id="arrival-code"></div>
          <div class="sector-arrival-title" id="arrival-title"></div>
          <div class="sector-arrival-sub" id="arrival-sub"></div>
        </div>
      </div>

      <!-- MAIN MENU -->
      <section class="screen menu-screen" id="screen-menu" aria-label="Main Menu">
        <div class="menu-panel">
          <div class="menu-badge">
            <span class="menu-badge-dot"></span>
            <span>02:17 AM — SIGNAL DETECTED</span>
          </div>
          <div>
            <h1 class="logo-title">AFTERLIGHT</h1>
            <div class="logo-subtitle">THE LAST SIGNAL</div>
            <div class="logo-rule"></div>
          </div>
          <p class="menu-tagline">
            At 02:17 AM the city stopped breathing. Manipulate time, recover nine lost
            fragments across three silent sectors, and wake the morning.
          </p>
          <div class="menu-actions">
            <button class="btn btn-primary" id="btn-new-game">
              <span>New Game</span>
              <span class="btn-meta">Sector 01</span>
            </button>
            <button class="btn" id="btn-continue">
              <span>Continue</span>
              <span class="btn-meta" id="continue-meta">—</span>
            </button>
          </div>
          <div class="sector-chips" id="sector-chips" aria-label="Sector Select"></div>
          <div class="menu-secondary-row">
            <button class="btn btn-ghost" id="btn-settings">Settings</button>
            <button class="btn btn-ghost" id="btn-howto">How to Play</button>
            <button class="btn btn-ghost" id="btn-credits">Credits</button>
          </div>
        </div>
      </section>

      <!-- GAMEPLAY HUD -->
      <section class="screen hud-screen" id="screen-hud" aria-label="Gameplay HUD">
        <div class="hud-top">
          <div class="hud-block">
            <div class="hud-sector-code" id="hud-sector-code">SECTOR 01</div>
            <div class="hud-sector-title" id="hud-sector-title">THE QUIET DISTRICT</div>
            <div class="hud-objective" id="hud-objective">Recover 3 Signal Fragments</div>
          </div>

          <div class="hud-block hud-center">
            <div class="hud-fragments">
              <span class="frag-pip" data-pip="0"></span>
              <span class="frag-pip" data-pip="1"></span>
              <span class="frag-pip" data-pip="2"></span>
              <span style="margin-left:6px; color:#f5b864;" id="hud-frag-total">0/9</span>
            </div>
            <div class="hud-clock" id="hud-clock">02:17 AM</div>
          </div>

          <div class="hud-right">
            <div class="hud-block hud-timer" id="hud-timer">00:00</div>
            <button class="hud-icon-btn" id="btn-archive" aria-label="Signal Archive">ARCHIVE</button>
            <button class="hud-icon-btn" id="btn-pause" aria-label="Pause Game">II PAUSE</button>
          </div>
        </div>

        <div class="hud-banner" id="hud-banner"></div>
        <div class="hud-hint-chip" id="hud-hint"></div>
        <div class="lore-toast" id="lore-toast">
          <div class="lore-toast-title" id="lore-title"></div>
          <div class="lore-toast-body" id="lore-body"></div>
        </div>

        <div class="hud-bottom">
          <div class="hud-block chrono-widget">
            <div class="chrono-label-row">
              <span id="temporal-label">STATE: STILL</span>
              <span id="chrono-status">READY</span>
            </div>
            <div class="chrono-bar-track">
              <div class="chrono-bar-fill" id="chrono-fill"></div>
            </div>
          </div>
          <div class="hud-block" style="font-family:var(--font-mono); font-size:10.5px; letter-spacing:0.14em; color:#f5b864;">
            <span id="hud-echoes">ECHOES 0/6</span>
          </div>
        </div>

        <!-- MOBILE TOUCH CONTROLS -->
        <div class="touch-controls" id="touch-controls">
          <div class="touch-group">
            <button class="touch-btn" id="touch-left" aria-label="Move Left">◀</button>
            <button class="touch-btn" id="touch-right" aria-label="Move Right">▶</button>
          </div>
          <div class="touch-group">
            <button class="touch-btn shift" id="touch-shift" aria-label="Chrono Shift">TIME</button>
            <button class="touch-btn" id="touch-interact" aria-label="Interact">E</button>
            <button class="touch-btn" id="touch-jump" aria-label="Jump">▲</button>
          </div>
        </div>
      </section>

      <!-- CINEMATIC OVERLAY -->
      <section class="screen cinematic-screen" id="screen-cinematic">
        <div class="cinematic-caption" id="cinematic-caption"></div>
      </section>

      <!-- SIGNAL ARCHIVE (FRAGMENTS, ECHOES, ENDINGS) -->
      <section class="screen modal-backdrop" id="screen-archive" aria-label="Signal Archive">
        <div class="modal-card" style="width:min(680px, 100%);">
          <div>
            <h2 class="modal-title">Signal Archive</h2>
            <div class="modal-subtitle" id="archive-summary">Evidence, Echoes & Unlocked Endings</div>
          </div>
          <div id="archive-content" style="display:flex; flex-direction:column; gap:10px; max-height:56vh; overflow-y:auto; padding-right:4px;"></div>
          <div class="modal-footer">
            <button class="btn btn-primary" id="btn-archive-close">Close Archive</button>
          </div>
        </div>
      </section>

      <!-- FINAL CORE RELAY CHOICE (3 REAL ENDINGS) -->
      <section class="screen modal-backdrop" id="screen-choice" aria-label="Choose Your Ending">
        <div class="modal-card" style="width:min(640px, 100%);">
          <div>
            <div class="menu-badge" style="margin-bottom:8px;">
              <span class="menu-badge-dot"></span>
              <span>CORE SIGNAL RELAY — FINAL DECISION</span>
            </div>
            <h2 class="modal-title">Choose the Fate of 02:17 AM</h2>
            <div class="modal-subtitle" id="choice-prereq">All 9 Fragments Converged</div>
          </div>
          <div id="choice-list" style="display:flex; flex-direction:column; gap:10px;"></div>
        </div>
      </section>

      <!-- PAUSE MENU -->
      <section class="screen modal-backdrop" id="screen-pause" aria-label="Pause Menu">
        <div class="modal-card">
          <div>
            <h2 class="modal-title">Paused</h2>
            <div class="modal-subtitle">02:17 AM — TIME SUSPENDED</div>
          </div>
          <div class="menu-actions" style="max-width:100%;">
            <button class="btn btn-primary" id="btn-resume">Resume</button>
            <button class="btn" id="btn-restart-cp">Restart Checkpoint</button>
            <button class="btn" id="btn-restart-sector">Restart Sector</button>
            <button class="btn" id="btn-pause-settings">Settings</button>
            <button class="btn btn-ghost" id="btn-main-menu">Main Menu</button>
          </div>
        </div>
      </section>

      <!-- SETTINGS -->
      <section class="screen modal-backdrop" id="screen-settings" aria-label="Settings">
        <div class="modal-card">
          <div>
            <h2 class="modal-title">Settings</h2>
            <div class="modal-subtitle">Audio, Accessibility & Controls</div>
          </div>
          <div>
            <label class="setting-row">
              <span>Master Volume</span>
              <input type="range" id="set-master" min="0" max="1" step="0.05" />
            </label>
            <label class="setting-row">
              <span>Music & Ambience</span>
              <input type="range" id="set-music" min="0" max="1" step="0.05" />
            </label>
            <label class="setting-row">
              <span>Sound Effects</span>
              <input type="range" id="set-sfx" min="0" max="1" step="0.05" />
            </label>
            <label class="setting-row">
              <span>Control Sensitivity</span>
              <input type="range" id="set-sens" min="0.6" max="1.5" step="0.05" />
            </label>
            <label class="setting-row">
              <span>Graphics Quality</span>
              <select id="set-quality" style="background:#0c182c;color:#eef5ff;border:1px solid rgba(77,224,232,0.4);border-radius:4px;padding:6px 10px;font-family:var(--font-mono);font-size:12px;">
                <option value="ultra">Ultra (Max Fog / Dense Rain)</option>
                <option value="high">High (Full PBR / 1024px Reflections)</option>
                <option value="medium">Medium (Balanced)</option>
                <option value="low">Low (Performance)</option>
              </select>
            </label>
            <label class="setting-row">
              <span>Screen Shake</span>
              <input type="checkbox" id="set-shake" />
            </label>
            <label class="setting-row">
              <span>Reduced Motion</span>
              <input type="checkbox" id="set-reduced" />
            </label>
          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" id="btn-settings-close">Done</button>
          </div>
        </div>
      </section>

      <!-- HOW TO PLAY -->
      <section class="screen modal-backdrop" id="screen-howto" aria-label="How to Play">
        <div class="modal-card">
          <div>
            <h2 class="modal-title">How to Play</h2>
            <div class="modal-subtitle">Field Protocol — Chrono Suit MK-IV (3D)</div>
          </div>
          <div class="controls-grid">
            <div class="control-item"><span>Move (3D)</span><span class="kbd">W A S D / Arrows</span></div>
            <div class="control-item"><span>Camera Orbit</span><span class="kbd">Drag Mouse / Wheel</span></div>
            <div class="control-item"><span>Jump</span><span class="kbd">Space</span></div>
            <div class="control-item"><span>Chrono Shift</span><span class="kbd">Shift / Q / K</span></div>
            <div class="control-item"><span>Interact</span><span class="kbd">E</span></div>
            <div class="control-item"><span>Pause</span><span class="kbd">Esc / P</span></div>
          </div>
          <p class="menu-tagline" style="max-width:100%;">
            Toggle <strong style="color:#4de0e8;">Chrono Shift</strong> to solidify ghostly
            cyan phase bridges, freeze patrol drones, halt laser & shock gates, de-phase
            amber barriers, and suspend the 3D rain mid-air. Recover all <strong>3 Signal Fragments</strong>
            in each sector to unlock the exit relay beacon.
          </p>
          <div class="modal-footer">
            <button class="btn btn-primary" id="btn-howto-close">Understood</button>
          </div>
        </div>
      </section>

      <!-- CREDITS -->
      <section class="screen modal-backdrop" id="screen-credits" aria-label="Credits">
        <div class="modal-card">
          <div>
            <h2 class="modal-title">Credits</h2>
            <div class="modal-subtitle">AFTERLIGHT: THE LAST SIGNAL — 3D EDITION</div>
          </div>
          <p class="menu-tagline" style="max-width:100%;">
            Real-time 3D overhaul featuring PBR metallic-roughness materials, dynamic planar
            MirrorTexture reflections, custom GLSL depth-aware ray-marched volumetric fog,
            HDR emissive bloom, ACES filmic color grading, real 3D rain, and synthesized Web Audio.
          </p>
          <div class="controls-grid">
            <div class="control-item"><span>3D Engine</span><span class="kbd">Babylon.js WebGL2</span></div>
            <div class="control-item"><span>Audio</span><span class="kbd">Web Audio API</span></div>
            <div class="control-item"><span>Language</span><span class="kbd">TypeScript</span></div>
            <div class="control-item"><span>Build</span><span class="kbd">Vite</span></div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" id="btn-credits-close">Close</button>
          </div>
        </div>
      </section>

      <!-- COMPLETION / RESULTS -->
      <section class="screen modal-backdrop" id="screen-results" aria-label="Mission Complete">
        <div class="modal-card">
          <div>
            <div class="menu-badge" id="results-badge" style="margin-bottom:10px;">
              <span class="menu-badge-dot"></span>
              <span>SIGNAL RESTORED — 02:18 AM</span>
            </div>
            <h2 class="modal-title">Mission Complete</h2>
            <div class="modal-subtitle">The city wakes to a cyan horizon.</div>
          </div>
          <div class="results-stats">
            <div class="stat-box">
              <div class="stat-label">COMPLETION TIME</div>
              <div class="stat-value" id="res-time">00:00</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">BEST TIME</div>
              <div class="stat-value amber" id="res-best">00:00</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">FRAGMENTS RECOVERED</div>
              <div class="stat-value" id="res-frags">9 / 9</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">SECTORS CLEARED</div>
              <div class="stat-value" id="res-sectors">3 / 3</div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-ghost" id="btn-results-credits">Credits</button>
            <button class="btn" id="btn-results-menu">Main Menu</button>
            <button class="btn btn-primary" id="btn-results-replay">Replay</button>
          </div>
        </div>
      </section>
    `;

    // Cache screen elements
    const ids: ScreenId[] = [
      'menu',
      'hud',
      'pause',
      'settings',
      'howto',
      'credits',
      'archive',
      'choice',
      'results',
      'cinematic',
    ];
    for (const id of ids) {
      const el = document.getElementById(`screen-${id}`);
      if (el) this.screens.set(id, el);
    }

    // Cache HUD refs
    this.hudSectorCode = document.getElementById('hud-sector-code')!;
    this.hudSectorTitle = document.getElementById('hud-sector-title')!;
    this.hudObjective = document.getElementById('hud-objective')!;
    this.hudFragPips = Array.from(document.querySelectorAll('.frag-pip'));
    this.hudFragTotal = document.getElementById('hud-frag-total')!;
    this.hudTimer = document.getElementById('hud-timer')!;
    this.hudClock = document.getElementById('hud-clock')!;
    this.chronoFill = document.getElementById('chrono-fill')!;
    this.chronoStatus = document.getElementById('chrono-status')!;
    this.hintChip = document.getElementById('hud-hint')!;
    this.statusBanner = document.getElementById('hud-banner')!;
    this.loreToast = document.getElementById('lore-toast')!;
    this.loreTitle = document.getElementById('lore-title')!;
    this.loreBody = document.getElementById('lore-body')!;
    this.damageFlashEl = document.getElementById('damage-flash')!;
    this.sectorArrival = document.getElementById('sector-arrival')!;
    this.cinematicCaption = document.getElementById('cinematic-caption')!;

    // Menu refs
    this.continueBtn = document.getElementById('btn-continue') as HTMLButtonElement;
    this.continueMeta = document.getElementById('continue-meta')!;
    this.sectorChipsWrap = document.getElementById('sector-chips')!;

    // Results refs
    this.resultsTime = document.getElementById('res-time')!;
    this.resultsBest = document.getElementById('res-best')!;
    this.resultsFragments = document.getElementById('res-frags')!;
    this.resultsSectors = document.getElementById('res-sectors')!;
    this.resultsBadge = document.getElementById('results-badge')!;

    this.wireButtons();
    this.wireSettings();
    this.wireTouchControls();
    this.refreshMenuMeta();
  }

  private wireButtons(): void {
    const hover = () => AudioManager.playMenuHover();
    this.root.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('mouseenter', hover);
    });

    document.getElementById('btn-new-game')?.addEventListener('click', () => {
      GameBridge.startNewGame();
    });
    document.getElementById('btn-continue')?.addEventListener('click', () => {
      GameBridge.continueGame();
    });
    document.getElementById('btn-settings')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.returnScreenFromModal = 'menu';
      this.loadSettingsInputs();
      this.showScreen('settings');
    });
    document.getElementById('btn-howto')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.returnScreenFromModal = 'menu';
      this.showScreen('howto');
    });
    document.getElementById('btn-credits')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.returnScreenFromModal = 'menu';
      this.showScreen('credits');
    });

    document.getElementById('btn-archive')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.returnScreenFromModal = 'hud';
      this.renderArchive();
      this.showScreen('archive');
    });
    document.getElementById('btn-archive-close')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.showScreen(this.returnScreenFromModal);
    });
    document.getElementById('btn-pause')?.addEventListener('click', () => {
      GameBridge.pauseGame();
    });
    document.getElementById('btn-resume')?.addEventListener('click', () => {
      GameBridge.resumeGame();
    });
    document.getElementById('btn-restart-cp')?.addEventListener('click', () => {
      GameBridge.restartCheckpoint();
    });
    document.getElementById('btn-restart-sector')?.addEventListener('click', () => {
      GameBridge.restartSector();
    });
    document.getElementById('btn-pause-settings')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.returnScreenFromModal = 'pause';
      this.loadSettingsInputs();
      this.showScreen('settings');
    });
    document.getElementById('btn-main-menu')?.addEventListener('click', () => {
      GameBridge.returnToMenu();
    });

    document.getElementById('btn-settings-close')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.showScreen(this.returnScreenFromModal);
    });
    document.getElementById('btn-howto-close')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.showScreen(this.returnScreenFromModal);
    });
    document.getElementById('btn-credits-close')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.showScreen(this.returnScreenFromModal);
    });

    document.getElementById('btn-results-replay')?.addEventListener('click', () => {
      GameBridge.startNewGame();
    });
    document.getElementById('btn-results-menu')?.addEventListener('click', () => {
      GameBridge.returnToMenu();
    });
    document.getElementById('btn-results-credits')?.addEventListener('click', () => {
      AudioManager.playMenuClick();
      this.returnScreenFromModal = 'results';
      this.showScreen('credits');
    });
  }

  private loadSettingsInputs(): void {
    const s = SaveManager.getSettings();
    (document.getElementById('set-master') as HTMLInputElement).value = String(s.masterVolume);
    (document.getElementById('set-music') as HTMLInputElement).value = String(s.musicVolume);
    (document.getElementById('set-sfx') as HTMLInputElement).value = String(s.sfxVolume);
    (document.getElementById('set-sens') as HTMLInputElement).value = String(s.controlSensitivity);
    (document.getElementById('set-quality') as HTMLSelectElement).value = s.graphicsQuality;
    (document.getElementById('set-shake') as HTMLInputElement).checked = s.screenShake;
    (document.getElementById('set-reduced') as HTMLInputElement).checked = s.reducedMotion;
  }

  private wireSettings(): void {
    const bindRange = (id: string, key: 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'controlSensitivity') => {
      document.getElementById(id)?.addEventListener('input', (e) => {
        const val = parseFloat((e.target as HTMLInputElement).value);
        SaveManager.updateSettings({ [key]: val });
        AudioManager.applyVolumes();
      });
    };
    bindRange('set-master', 'masterVolume');
    bindRange('set-music', 'musicVolume');
    bindRange('set-sfx', 'sfxVolume');
    bindRange('set-sens', 'controlSensitivity');

    document.getElementById('set-quality')?.addEventListener('change', (e) => {
      const q = (e.target as HTMLSelectElement).value as 'low' | 'medium' | 'high' | 'ultra';
      SaveManager.updateSettings({ graphicsQuality: q });
      GameBridge.onGraphicsQualityChange(q);
    });

    document.getElementById('set-shake')?.addEventListener('change', (e) => {
      SaveManager.updateSettings({ screenShake: (e.target as HTMLInputElement).checked });
    });
    document.getElementById('set-reduced')?.addEventListener('change', (e) => {
      SaveManager.updateSettings({ reducedMotion: (e.target as HTMLInputElement).checked });
    });
  }

  private wireTouchControls(): void {
    const bindHold = (id: string, onDown: () => void, onUp: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = (e: Event) => {
        e.preventDefault();
        el.classList.add('active');
        onDown();
      };
      const up = (e: Event) => {
        e.preventDefault();
        el.classList.remove('active');
        onUp();
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };

    bindHold(
      'touch-left',
      () => {
        GameBridge.virtualInput.left = true;
      },
      () => {
        GameBridge.virtualInput.left = false;
      }
    );
    bindHold(
      'touch-right',
      () => {
        GameBridge.virtualInput.right = true;
      },
      () => {
        GameBridge.virtualInput.right = false;
      }
    );
    bindHold(
      'touch-jump',
      () => {
        GameBridge.virtualInput.jumpPressed = true;
        GameBridge.virtualInput.jumpHeld = true;
      },
      () => {
        GameBridge.virtualInput.jumpHeld = false;
      }
    );
    bindHold(
      'touch-shift',
      () => {
        GameBridge.triggerChrono();
      },
      () => {}
    );
    bindHold(
      'touch-interact',
      () => {
        GameBridge.triggerInteract();
      },
      () => {}
    );
  }

  private refreshMenuMeta(): void {
    const save = SaveManager.getSave();
    const canContinue = SaveManager.hasContinuableProgress();
    this.continueBtn.disabled = !canContinue;
    this.continueMeta.textContent = canContinue
      ? `S0${save.currentSector} • ${save.collectedFragments.length}/9`
      : 'No Save';

    // Sector quick-select chips
    this.sectorChipsWrap.innerHTML = '';
    const labels: Record<SectorId, string> = {
      1: '01 District',
      2: '02 Archive',
      3: '03 Core',
    };
    ([1, 2, 3] as SectorId[]).forEach((id) => {
      const btn = document.createElement('button');
      btn.className = 'sector-chip';
      const unlocked = save.unlockedSectors.includes(id);
      btn.disabled = !unlocked;
      btn.textContent = unlocked ? labels[id] : `0${id} Locked`;
      btn.addEventListener('click', () => {
        if (unlocked) GameBridge.selectSector(id);
      });
      this.sectorChipsWrap.appendChild(btn);
    });
  }

  private bindBridge(): void {
    GameBridge.bind({
      onScreenChange: (screen) => this.showScreen(screen),
      onHudUpdate: (hud) => this.updateHud(hud),
      onResultsReady: (res) => this.updateResults(res),
      onSectorTransition: (code, title, subtitle) => {
        this.showSectorArrival(code, title, subtitle);
      },
      onCinematicSubtitle: (text) => {
        this.cinematicCaption.textContent = text ?? '';
        this.cinematicCaption.style.display = text ? 'block' : 'none';
      },
    });
  }

  private renderArchive(): void {
    const save = SaveManager.getSave();
    const evalRes = evaluateEndings(save);
    const summary = document.getElementById('archive-summary');
    const content = document.getElementById('archive-content');
    if (summary) {
      summary.textContent = `Fragments ${save.collectedFragments.length}/9 • Echoes ${save.discoveredEchoes.length}/6 • Endings ${save.unlockedEndings.length}/3`;
    }
    if (!content) return;
    content.innerHTML = '';

    const addSection = (heading: string) => {
      const h = document.createElement('div');
      h.style.cssText = 'font-family:var(--font-mono);font-size:10.5px;letter-spacing:0.2em;color:#4de0e8;margin-top:6px;';
      h.textContent = heading;
      content.appendChild(h);
    };

    const addCard = (title: string, body: string, unlocked: boolean) => {
      const card = document.createElement('div');
      card.style.cssText = `padding:10px 12px;border-radius:6px;border:1px solid ${unlocked ? 'rgba(77,224,232,0.34)' : 'rgba(255,255,255,0.08)'};background:rgba(10,20,38,0.72);opacity:${unlocked ? '1' : '0.45'};`;
      card.innerHTML = `<div style="font-family:var(--font-mono);font-size:11px;color:${unlocked ? '#f5b864' : '#9ab2d0'};margin-bottom:4px;">${title}</div><div style="font-size:12.5px;line-height:1.45;color:#e6f0ff;">${body}</div>`;
      content.appendChild(card);
    };

    addSection('SIGNAL FRAGMENTS');
    for (const rec of Object.values(FRAGMENT_RECORDS)) {
      const has = save.collectedFragments.includes(rec.id);
      addCard(
        has ? `${rec.title} — ${rec.speaker}` : `${rec.title} [UNRECOVERED]`,
        has ? rec.memory : 'Recover this fragment to decrypt its memory trace.',
        has
      );
    }

    addSection('TEMPORAL ECHOES');
    for (const echo of ECHO_RECORDS) {
      const has = save.discoveredEchoes.includes(echo.id);
      addCard(
        has ? `${echo.title} — ${echo.speaker}` : `${echo.title} [UNDISCOVERED]`,
        has ? echo.memory : 'Explore the sector to record this echo.',
        has
      );
    }

    addSection('HIDDEN SYNTHESIS STATUS');
    addCard(
      evalRes.hiddenUnlocked ? 'THE AFTERLIGHT — UNLOCKED' : 'THE AFTERLIGHT — LOCKED',
      evalRes.hiddenUnlocked
        ? 'All prerequisites met. The hidden synthesis ending will appear at the Core Signal Relay.'
        : `Requires 9/9 Signal Fragments (${evalRes.fragmentsCollected}/9) and ${evalRes.echoesRequired} Temporal Echoes (${evalRes.echoesDiscovered}/${evalRes.echoesRequired}).`,
      evalRes.hiddenUnlocked
    );
  }

  private renderChoices(): void {
    const save = SaveManager.getSave();
    const evalRes = evaluateEndings(save);
    const list = document.getElementById('choice-list');
    const prereq = document.getElementById('choice-prereq');
    if (prereq) {
      prereq.textContent = evalRes.hiddenUnlocked
        ? 'All 9 Fragments & Echoes Aligned — Hidden Path Unlocked'
        : `Fragments ${evalRes.fragmentsCollected}/9 • Echoes ${evalRes.echoesDiscovered}/6`;
    }
    if (!list) return;
    list.innerHTML = '';

    for (const end of evalRes.availableEndings) {
      const btn = document.createElement('button');
      btn.className = end.hidden ? 'btn btn-primary' : 'btn';
      btn.style.cssText = 'flex-direction:column;align-items:flex-start;gap:4px;text-align:left;padding:14px 16px;';
      btn.innerHTML = `<div style="display:flex;width:100%;justify-content:space-between;align-items:center;"><span style="color:${end.hidden ? '#ffd58a' : '#eef5ff'};font-weight:700;">${end.title}</span><span class="btn-meta">${end.subtitle}</span></div><span style="font-family:var(--font-display);text-transform:none;letter-spacing:0;font-size:12px;color:rgba(205,222,244,0.8);">${end.summary}</span>`;
      btn.addEventListener('click', () => {
        AudioManager.playMenuClick();
        GameBridge.chooseEnding(end.id as EndingId);
      });
      list.appendChild(btn);
    }
  }

  private showScreen(screen: ScreenId): void {
    this.currentScreen = screen;
    for (const [id, el] of this.screens.entries()) {
      el.classList.toggle('visible', id === screen);
    }
    if (screen === 'menu') {
      this.refreshMenuMeta();
    } else if (screen === 'choice') {
      this.renderChoices();
    }
  }

  private showSectorArrival(code: string, title: string, subtitle: string): void {
    const codeEl = document.getElementById('arrival-code');
    const titleEl = document.getElementById('arrival-title');
    const subEl = document.getElementById('arrival-sub');
    if (codeEl) codeEl.textContent = code;
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = subtitle;
    this.sectorArrival.classList.remove('visible');
    void this.sectorArrival.offsetWidth;
    this.sectorArrival.classList.add('visible');
    window.setTimeout(() => this.sectorArrival.classList.remove('visible'), 3100);
  }

  private updateHud(hud: HudSnapshot): void {
    if (this.currentScreen !== 'hud' && this.currentScreen !== 'cinematic') return;
    this.hudSectorCode.textContent = hud.sectorCode;
    this.hudSectorTitle.textContent = hud.sectorTitle;
    this.hudObjective.textContent = hud.objective;

    this.hudFragPips.forEach((pip, i) => {
      pip.classList.toggle('collected', i < hud.sectorFragments);
    });
    this.hudFragTotal.textContent = `${hud.totalFragments}/${hud.totalFragmentsMax}`;
    this.hudTimer.textContent = formatTime(hud.elapsedMs);
    this.hudClock.textContent = `${hud.clockText} AM`;

    const echoEl = document.getElementById('hud-echoes');
    if (echoEl) echoEl.textContent = `ECHOES ${hud.echoesDiscovered}/${hud.echoesTotal}`;

    const tLabel = document.getElementById('temporal-label');
    if (tLabel) {
      tLabel.textContent = hud.temporalState === 'afterlight' ? 'STATE: AFTERLIGHT' : 'STATE: STILL';
      tLabel.style.color = hud.temporalState === 'afterlight' ? '#4de0e8' : '';
    }

    this.chronoFill.style.width = `${Math.max(0, Math.min(100, hud.chronoEnergy))}%`;
    this.chronoFill.classList.toggle('cooldown', hud.chronoCooldown);
    if (hud.chronoCooldown) {
      this.chronoStatus.textContent = 'RECHARGING';
      this.chronoStatus.className = '';
    } else if (hud.chronoActive) {
      this.chronoStatus.textContent = 'ACTIVE';
      this.chronoStatus.className = 'active-tag';
    } else {
      this.chronoStatus.textContent = 'READY';
      this.chronoStatus.className = '';
    }

    if (hud.interactPrompt) {
      this.hintChip.textContent = hud.interactPrompt;
      this.hintChip.classList.add('visible');
    } else {
      this.hintChip.classList.remove('visible');
    }

    if (hud.statusBanner) {
      this.statusBanner.textContent = hud.statusBanner;
      this.statusBanner.classList.add('visible');
    } else {
      this.statusBanner.classList.remove('visible');
    }

    if (hud.loreTitle && hud.loreMessage) {
      this.loreTitle.textContent = hud.loreTitle;
      this.loreBody.textContent = hud.loreMessage;
      this.loreToast.classList.add('visible');
    } else {
      this.loreToast.classList.remove('visible');
    }

    this.damageFlashEl.style.opacity = String(hud.damageFlash);
  }

  private updateResults(res: ResultsSnapshot): void {
    this.resultsTime.textContent = formatTime(res.totalTimeMs);
    this.resultsBest.textContent =
      res.bestTimeMs !== null ? formatTime(res.bestTimeMs) : formatTime(res.totalTimeMs);
    this.resultsFragments.textContent = `${res.totalFragments} / ${res.maxFragments}`;
    this.resultsSectors.textContent = `${res.completedSectors.length} / 3`;
    this.resultsBadge.innerHTML = `<span class="menu-badge-dot"></span><span>${res.endingTitle.toUpperCase()} — ${res.unlockedEndings.length}/3 ENDINGS</span>`;
  }
}
