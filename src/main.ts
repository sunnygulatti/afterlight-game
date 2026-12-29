import './ui/styles/main.css';
import { GameController } from './game/GameController';
import { UIManager } from './ui/UIManager';

const gameRoot = document.getElementById('game-root');
const uiLayer = document.getElementById('ui-layer');

if (gameRoot && uiLayer) {
  new UIManager(uiLayer);
  new GameController(gameRoot);
}
