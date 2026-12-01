import Phaser from 'phaser';
import {
  WalkOptions,
  HeroRig,
  ensureWalkTextures,
  createHeroRig,
  updateHeroRig,
} from './walkTypes';
import { color, colorNum, FONT_BODY, FONT_MONO } from '../theme';

const HOUSE_MAP: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 4, 4, 0, 0, 0, 0, 5, 5, 0, 1],
  [1, 4, 4, 0, 0, 0, 0, 5, 5, 0, 1],
  [2, 0, 0, 0, 7, 7, 7, 0, 0, 0, 1],
  [2, 0, 0, 0, 7, 7, 7, 0, 0, 0, 1],
  [1, 0, 0, 0, 7, 7, 7, 0, 0, 0, 1],
  [1, 6, 6, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 6, 6, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 3, 1, 1, 1, 1, 1],
];

export class HouseScene extends Phaser.Scene {
  private opts: WalkOptions;
  private readonly TILE = 48;

  private hero!: HeroRig;
  private bubbleContainer!: Phaser.GameObjects.Container;
  private bubbleText!: Phaser.GameObjects.Text;
  private bubbleBg!: Phaser.GameObjects.Graphics;
  private doorPos!: Phaser.Math.Vector2;
  private windowPos!: Phaser.Math.Vector2;
  private isNearWindow = false;

  private moveTarget: Phaser.Math.Vector2 | null = null;
  private targetMarker!: Phaser.GameObjects.Arc;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private eKey!: Phaser.Input.Keyboard.Key;
  private exiting = false;

  constructor(opts: WalkOptions) {
    super('house');
    this.opts = opts;
  }

  create(): void {
    ensureWalkTextures(this, this.TILE);
    this.exiting = false;

    const rows = HOUSE_MAP.length;
    const cols = HOUSE_MAP[0].length;
    const worldW = cols * this.TILE;
    const worldH = rows * this.TILE;

    const viewW = this.cameras.main.width;
    const viewH = this.cameras.main.height;
    const offsetX = Math.floor((viewW - worldW) / 2);
    const offsetY = Math.floor((viewH - worldH) / 2);

    this.cameras.main.setBackgroundColor(color('paper-2'));
    const walls = this.physics.add.staticGroup();

    HOUSE_MAP.forEach((row, y) => {
      row.forEach((id, x) => {
        const cx = offsetX + x * this.TILE + this.TILE / 2;
        const cy = offsetY + y * this.TILE + this.TILE / 2;

        if (id === 7) {
          this.add.image(cx, cy, 'indoor-rug').setDepth(1);
        } else {
          this.add.image(cx, cy, 'indoor-floor').setDepth(1);
        }

        if (id === 1) {
          this.add.image(cx, cy, 'indoor-wall').setDepth(5);
          const col = this.add.rectangle(cx, cy, this.TILE, this.TILE);
          this.physics.add.existing(col, true);
          walls.add(col);
        } else if (id === 2) {
          this.add.image(cx, cy, 'indoor-window').setDepth(5);
          const col = this.add.rectangle(cx, cy, this.TILE, this.TILE);
          this.physics.add.existing(col, true);
          walls.add(col);
        } else if (id === 3) {
          this.add.image(cx, cy, 'indoor-door').setDepth(5);
          this.doorPos = new Phaser.Math.Vector2(cx, cy - 8);

          this.add
            .rectangle(cx, cy + 28, 124, 20, colorNum('paper'), 1)
            .setStrokeStyle(1.5, colorNum('ink'))
            .setDepth(900);

          this.add
            .text(cx, cy + 28, 'ДВЕРІ В КОРИДОР', {
              fontFamily: FONT_MONO,
              fontSize: '10px',
              color: color('ink-soft'),
            })
            .setOrigin(0.5)
            .setDepth(901);
        } else if (id === 4) {
          this.add.image(cx, cy, 'indoor-bed').setDepth(5);
          const col = this.add.rectangle(cx, cy, this.TILE * 0.9, this.TILE * 0.9);
          this.physics.add.existing(col, true);
          walls.add(col);
        } else if (id === 5) {
          this.add.image(cx, cy, 'indoor-table').setDepth(5);
          const col = this.add.rectangle(cx, cy, this.TILE * 0.9, this.TILE * 0.85);
          this.physics.add.existing(col, true);
          walls.add(col);
        } else if (id === 6) {
          this.add.image(cx, cy, 'indoor-stove').setDepth(5);
          const col = this.add.rectangle(cx, cy, this.TILE * 0.9, this.TILE * 0.9);
          this.physics.add.existing(col, true);
          walls.add(col);
        }
      });
    });

    // Точка цілі — вікно на лівій стіні (де тягне димом)
    const winTileX = 0;
    const winTileY = 3.5;
    const winWorldX = offsetX + winTileX * this.TILE + this.TILE * 1.5;
    const winWorldY = offsetY + winTileY * this.TILE;
    this.windowPos = new Phaser.Math.Vector2(winWorldX, winWorldY);

    // Візуальне світіння диму і заграви за вікном
    const windowGlow = this.add
      .circle(winWorldX - 16, winWorldY, 26, 0xd96b27, 0.35)
      .setDepth(4);
    this.tweens.add({
      targets: windowGlow,
      alpha: { from: 0.2, to: 0.55 },
      scale: { from: 0.9, to: 1.3 },
      duration: 800,
      yoyo: true,
      repeat: -1,
    });

    // Пульсуючий маркер цілі біля вікна
    const winPulse = this.add
      .circle(winWorldX, winWorldY, 18, colorNum('lime'), 0.45)
      .setStrokeStyle(2, colorNum('ink'), 0.95)
      .setDepth(6)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (this.isNearWindow) this.opts.onInteract();
        else this.moveTarget = this.windowPos.clone();
      });

    this.tweens.add({
      targets: winPulse,
      scale: { from: 0.85, to: 1.3 },
      alpha: { from: 0.95, to: 0.2 },
      duration: 900,
      yoyo: true,
      repeat: -1,
    });

    this.add
      .rectangle(winWorldX + 46, winWorldY, 80, 20, colorNum('paper'), 1)
      .setStrokeStyle(1.5, colorNum('ink'))
      .setDepth(950)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (this.isNearWindow) this.opts.onInteract();
        else this.moveTarget = this.windowPos.clone();
      });

    this.add
      .text(winWorldX + 46, winWorldY, 'ВІКНО [E]', {
        fontFamily: FONT_MONO,
        fontSize: '10px',
        color: color('ink'),
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setDepth(951);

    this.add
      .text(viewW / 2, Math.max(14, offsetY - 14), 'ХАТА ФЕРМЕРА · СПАЛЬНЯ', {
        fontFamily: FONT_MONO,
        fontSize: '11px',
        color: color('ink-soft'),
      })
      .setOrigin(0.5)
      .setDepth(900);

    this.targetMarker = this.add
      .circle(0, 0, 8, colorNum('lime'), 0.5)
      .setStrokeStyle(1.5, colorNum('ink'))
      .setVisible(false)
      .setDepth(10);

    // Персонаж стартує біля ліжка
    const startX = offsetX + 3 * this.TILE + this.TILE / 2;
    const startY = offsetY + 2 * this.TILE + this.TILE / 2;

    this.hero = createHeroRig(this, startX, startY);

    this.physics.add.collider(this.hero.container, walls, () => {
      this.moveTarget = null;
      this.targetMarker.setVisible(false);
    });

    this.bubbleBg = this.add.graphics();
    this.bubbleText = this.add
      .text(0, 0, 'Чим це смердить?! Підійду до вікна подивитися.', {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        color: color('ink'),
        align: 'center',
        wordWrap: { width: 205 },
      })
      .setOrigin(0.5);

    this.bubbleContainer = this.add
      .container(startX, startY - 52, [this.bubbleBg, this.bubbleText])
      .setDepth(1000);
    this.redrawBubble('Чим це смердить?! Підійду до вікна подивитися.', false);

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys('W,A,S,D') as HouseScene['wasd'];
    this.eKey = kb.addKey('E');

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown() || this.exiting) return;
      this.moveTarget = new Phaser.Math.Vector2(pointer.worldX, pointer.worldY);
      this.targetMarker.setPosition(pointer.worldX, pointer.worldY).setVisible(true);
    });

    this.opts.onStatusChange?.(
      'Підійдіть до вікна, щоб роздивитися, звідки тягне димом.',
      false
    );
  }

  private redrawBubble(text: string, highlight: boolean): void {
    this.bubbleText.setText(text);
    const padX = 10;
    const padY = 6;
    const w = Math.max(96, this.bubbleText.width + padX * 2);
    const h = this.bubbleText.height + padY * 2;

    this.bubbleBg.clear();
    this.bubbleBg.fillStyle(highlight ? colorNum('lime') : colorNum('paper'), 1);
    this.bubbleBg.lineStyle(1.5, colorNum('ink'), 1);
    this.bubbleBg.fillRoundedRect(-w / 2, -h / 2, w, h, 4);
    this.bubbleBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 4);
    this.bubbleBg.fillTriangle(-5, h / 2, 5, h / 2, 0, h / 2 + 5);
  }

  update(_time: number, delta: number): void {
    if (this.exiting) return;

    const player = this.hero.container;
    const body = player.body as Phaser.Physics.Arcade.Body;
    const speed = 175;

    const left = this.cursors.left.isDown || this.wasd.A.isDown;
    const right = this.cursors.right.isDown || this.wasd.D.isDown;
    const up = this.cursors.up.isDown || this.wasd.W.isDown;
    const down = this.cursors.down.isDown || this.wasd.S.isDown;

    let vx = 0;
    let vy = 0;

    if (left || right || up || down) {
      this.moveTarget = null;
      this.targetMarker.setVisible(false);
      if (left) vx -= 1;
      if (right) vx += 1;
      if (up) vy -= 1;
      if (down) vy += 1;
    } else if (this.moveTarget) {
      const dist = Phaser.Math.Distance.Between(
        player.x,
        player.y,
        this.moveTarget.x,
        this.moveTarget.y
      );
      if (dist > 6) {
        const angle = Phaser.Math.Angle.Between(
          player.x,
          player.y,
          this.moveTarget.x,
          this.moveTarget.y
        );
        vx = Math.cos(angle);
        vy = Math.sin(angle);
      } else {
        this.moveTarget = null;
        this.targetMarker.setVisible(false);
      }
    }

    body.setVelocity(vx, vy);
    if (vx !== 0 || vy !== 0) {
      body.velocity.normalize().scale(speed);
    }

    updateHeroRig(this.hero, vx, vy, delta);
    this.bubbleContainer.setPosition(player.x, player.y - 52);

    // Перевірка близькості до вікна (ціль 1-го кроку)
    const distToWindow = Phaser.Math.Distance.Between(
      player.x,
      player.y,
      this.windowPos.x,
      this.windowPos.y
    );

    const nearWindow = distToWindow < this.TILE * 1.45;
    if (nearWindow !== this.isNearWindow) {
      this.isNearWindow = nearWindow;
      this.opts.onNearChange(nearWindow);
      this.opts.onStatusChange?.(
        nearWindow
          ? 'Ви біля вікна! На вулиці дим. Натисніть [E], щоб розібратися з одягом.'
          : 'Підійдіть до вікна, щоб роздивитися, звідки тягне димом.',
        nearWindow
      );
      this.redrawBubble(
        nearWindow ? '[E] Оглянути вікно' : 'Чим це смердить?! Підійду до вікна подивитися.',
        nearWindow
      );
    }

    if (nearWindow && Phaser.Input.Keyboard.JustDown(this.eKey)) {
      this.opts.onInteract();
      return;
    }

    // Якщо підійшов до дверей не вдягненим
    const distToDoor = Phaser.Math.Distance.Between(
      player.x,
      player.y,
      this.doorPos.x,
      this.doorPos.y
    );
    if (distToDoor < this.TILE * 1.1 && !this.isNearWindow) {
      this.redrawBubble('Спочатку треба вдягнутися! Підійду до вікна подивлюся, що там.', false);
    }
  }
}