import './ui/styles/main.css';
import { Game3DController } from './game3d/Game3DController';
import { UIManager } from './ui/UIManager';

const gameRoot = document.getElementById('game-root');
const uiLayer = document.getElementById('ui-layer');

if (gameRoot && uiLayer) {
  new UIManager(uiLayer);
  new Game3DController(gameRoot);
}
