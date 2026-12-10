import Phaser from 'phaser';
import { NightHouseScene, NightSceneBridge } from './NightHouseScene';
import { WorldScene } from './WorldScene';

/**
 * Єдина Phaser-гра на весь час ночі (перемикає сцени house <-> world без створення другого canvas).
 */
export class NightGame {
  private game: Phaser.Game;

  constructor(parent: HTMLElement, bridge: NightSceneBridge) {
    const width = Math.min(960, Math.max(680, window.innerWidth - 48));
    const height = Math.min(540, Math.max(420, window.innerHeight - 170));

    this.game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent,
      width,
      height,
      pixelArt: true,
      backgroundColor: '#121614',
      physics: {
        default: 'arcade',
        arcade: { debug: false },
      },
      scene: [new NightHouseScene(bridge), new WorldScene(bridge)],
    });
  }

  destroy(): void {
    this.game.destroy(true);
  }
}
