import Phaser from 'phaser';
import { buildProceduralTextures } from '../systems/TextureFactory';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    buildProceduralTextures(this);
    this.scene.start('MenuScene');
  }
}
