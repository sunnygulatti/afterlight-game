import type {
  EndingId,
  GraphicsQuality,
  HudSnapshot,
  ResultsSnapshot,
  ScreenId,
  SectorId,
  VirtualInputState,
} from '../types';

export interface GameBridgeCallbacks {
  onScreenChange?: (screen: ScreenId) => void;
  onHudUpdate?: (hud: HudSnapshot) => void;
  onResultsReady?: (results: ResultsSnapshot) => void;
  onSectorTransition?: (code: string, title: string, subtitle: string) => void;
  onCinematicSubtitle?: (text: string | null) => void;
}

class GameBridgeImpl {
  private callbacks: GameBridgeCallbacks = {};
  public virtualInput: VirtualInputState = {
    left: false,
    right: false,
    jumpPressed: false,
    jumpHeld: false,
    shiftPressed: false,
    interactPressed: false,
  };

  // Actions wired by Game3DController
  public startNewGame: () => void = () => {};
  public continueGame: () => void = () => {};
  public selectSector: (sectorId: SectorId) => void = () => {};
  public resumeGame: () => void = () => {};
  public pauseGame: () => void = () => {};
  public restartCheckpoint: () => void = () => {};
  public restartSector: () => void = () => {};
  public returnToMenu: () => void = () => {};
  public triggerChrono: () => void = () => {};
  public triggerInteract: () => void = () => {};
  public chooseEnding: (endingId: EndingId) => void = () => {};
  public onGraphicsQualityChange: (quality: GraphicsQuality) => void = () => {};
  public onTouchCameraDelta: (dx: number, dy: number) => void = () => {};

  bind(callbacks: GameBridgeCallbacks): void {
    this.callbacks = callbacks;
  }

  emitScreen(screen: ScreenId): void {
    this.callbacks.onScreenChange?.(screen);
  }

  emitHud(hud: HudSnapshot): void {
    this.callbacks.onHudUpdate?.(hud);
  }

  emitResults(results: ResultsSnapshot): void {
    this.callbacks.onResultsReady?.(results);
  }

  emitSectorTransition(code: string, title: string, subtitle: string): void {
    this.callbacks.onSectorTransition?.(code, title, subtitle);
  }

  emitCinematicSubtitle(text: string | null): void {
    this.callbacks.onCinematicSubtitle?.(text);
  }

  consumeVirtualPresses(): { jump: boolean; shift: boolean; interact: boolean } {
    const res = {
      jump: this.virtualInput.jumpPressed,
      shift: this.virtualInput.shiftPressed,
      interact: this.virtualInput.interactPressed,
    };
    this.virtualInput.jumpPressed = false;
    this.virtualInput.shiftPressed = false;
    this.virtualInput.interactPressed = false;
    return res;
  }

  resetVirtualInput(): void {
    this.virtualInput = {
      left: false,
      right: false,
      jumpPressed: false,
      jumpHeld: false,
      shiftPressed: false,
      interactPressed: false,
    };
  }
}

export const GameBridge = new GameBridgeImpl();
