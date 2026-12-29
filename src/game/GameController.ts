import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameplayScene } from './scenes/GameplayScene';
import { AudioManager } from './systems/AudioManager';
import { GameBridge } from './systems/GameBridge';
import { SaveManager } from './systems/SaveManager';
import type { SectorId } from './types';

export class GameController {
  private game: Phaser.Game;

  constructor(parent: HTMLElement) {
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: '#050a14',
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: window.innerWidth,
        height: window.innerHeight,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      render: {
        antialias: true,
        pixelArt: false,
        powerPreference: 'high-performance',
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 1200 },
          debug: false,
        },
      },
      scene: [BootScene, MenuScene, GameplayScene],
    });

    this.wireActions();
  }

  private getGameplayScene(): GameplayScene | null {
    const s = this.game.scene.getScene('GameplayScene');
    if (s && s.scene.isActive()) {
      return s as GameplayScene;
    }
    return null;
  }

  private wireActions(): void {
    GameBridge.startNewGame = () => {
      AudioManager.unlock();
      AudioManager.playMenuClick();
      SaveManager.startNewGame();
      this.game.scene.stop('MenuScene');
      this.game.scene.start('GameplayScene', { sectorId: 1 as SectorId, freshRun: true });
    };

    GameBridge.continueGame = () => {
      AudioManager.unlock();
      AudioManager.playMenuClick();
      const save = SaveManager.getSave();
      this.game.scene.stop('MenuScene');
      this.game.scene.start('GameplayScene', {
        sectorId: save.currentSector,
        resumeCheckpoint: true,
        freshRun: false,
      });
    };

    GameBridge.selectSector = (sectorId: SectorId) => {
      AudioManager.unlock();
      AudioManager.playMenuClick();
      SaveManager.setCurrentSector(sectorId, null);
      this.game.scene.stop('MenuScene');
      this.game.scene.start('GameplayScene', {
        sectorId,
        freshRun: false,
      });
    };

    GameBridge.resumeGame = () => {
      AudioManager.playMenuClick();
      this.getGameplayScene()?.setPaused(false);
    };

    GameBridge.pauseGame = () => {
      AudioManager.playMenuClick();
      this.getGameplayScene()?.setPaused(true);
    };

    GameBridge.restartCheckpoint = () => {
      AudioManager.playMenuClick();
      this.getGameplayScene()?.restartAtCheckpoint();
    };

    GameBridge.restartSector = () => {
      AudioManager.playMenuClick();
      const save = SaveManager.getSave();
      SaveManager.setCurrentSector(save.currentSector, null);
      this.game.scene.start('GameplayScene', {
        sectorId: save.currentSector,
        freshRun: false,
      });
    };

    GameBridge.returnToMenu = () => {
      AudioManager.playMenuClick();
      const gp = this.getGameplayScene();
      if (gp) {
        this.game.scene.stop('GameplayScene');
      }
      this.game.scene.start('MenuScene');
      GameBridge.emitScreen('menu');
    };

    GameBridge.triggerChrono = () => {
      AudioManager.unlock();
      this.getGameplayScene()?.toggleChronoExternal();
    };

    GameBridge.triggerInteract = () => {
      AudioManager.unlock();
      this.getGameplayScene()?.triggerInteractExternal();
    };
  }
}
