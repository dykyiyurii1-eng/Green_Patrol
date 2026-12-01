import Phaser from 'phaser';
import {
  WalkOptions,
  HeroRig,
  ensureWalkTextures,
  createHeroRig,
  updateHeroRig,
  killOnTouch,
} from './walkTypes';
import { color, colorNum, FONT_BODY, FONT_MONO } from '../theme';

const CORRIDOR_MAP: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 3, 1, 0, 0, 0, 6, 6, 0, 0, 0, 1, 1],
  [1, 0, 0, 7, 7, 7, 7, 7, 7, 7, 0, 4, 1],
  [1, 0, 0, 7, 7, 7, 7, 7, 7, 7, 0, 4, 1],
  [1, 0, 0, 0, 0, 0, 6, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

export class CorridorScene extends Phaser.Scene {
  private opts: WalkOptions;
  private readonly TILE = 48;

  private hero!: HeroRig;
  private bubbleContainer!: Phaser.GameObjects.Container;
  private bubbleText!: Phaser.GameObjects.Text;
  private bubbleBg!: Phaser.GameObjects.Graphics;
  private exitPos!: Phaser.Math.Vector2;
  private isNearExit = false;

  private moveTarget: Phaser.Math.Vector2 | null = null;
  private targetMarker!: Phaser.GameObjects.Arc;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private eKey!: Phaser.Input.Keyboard.Key;

  constructor(opts: WalkOptions) {
    super('corridor');
    this.opts = opts;
  }

  create(): void {
    ensureWalkTextures(this, this.TILE);

    const rows = CORRIDOR_MAP.length;
    const cols = CORRIDOR_MAP[0].length;
    const worldW = cols * this.TILE;
    const worldH = rows * this.TILE;

    const viewW = this.cameras.main.width;
    const viewH = this.cameras.main.height;
    const offsetX = Math.floor((viewW - worldW) / 2);
    const offsetY = Math.floor((viewH - worldH) / 2);

    this.cameras.main.setBackgroundColor(color('paper-2'));
    const walls = this.physics.add.staticGroup();
    const fireZones = this.physics.add.staticGroup(); // клітинки, які вбивають
    const fireSprites: Phaser.GameObjects.Sprite[] = [];

    CORRIDOR_MAP.forEach((row, y) => {
      row.forEach((id, x) => {
        const cx = offsetX + x * this.TILE + this.TILE / 2;
        const cy = offsetY + y * this.TILE + this.TILE / 2;

        if (id === 7) {
          this.add.image(cx, cy, 'indoor-rug').setDepth(1);
        } else if (id === 6) {
          this.add.image(cx, cy, 'tile-ash').setDepth(1);
        } else {
          this.add.image(cx, cy, 'indoor-floor').setDepth(1);
        }

        if (id === 1) {
          this.add.image(cx, cy, 'indoor-wall').setDepth(5);
          const col = this.add.rectangle(cx, cy, this.TILE, this.TILE);
          this.physics.add.existing(col, true);
          walls.add(col);
        } else if (id === 3) {
          this.add.image(cx, cy, 'indoor-door').setDepth(5);
          this.add
            .text(cx, cy + 24, 'СПАЛЬНЯ', {
              fontFamily: FONT_MONO,
              fontSize: '9px',
              color: color('ink-soft'),
            })
            .setOrigin(0.5)
            .setDepth(900);
        } else if (id === 4) {
          this.add.image(cx, cy, 'indoor-door').setDepth(5);
          this.exitPos = new Phaser.Math.Vector2(cx - 20, cy);
        } else if (id === 6) {
          const fire = this.add.sprite(cx, cy - 6, 'fire-0').setDepth(10);
          fireSprites.push(fire);
          // Зона трохи менша за клітинку, щоб смерть не наставала від «подряпини»
          const zone = this.add.rectangle(cx, cy, this.TILE * 0.6, this.TILE * 0.6);
          this.physics.add.existing(zone, true);
          fireZones.add(zone);
        }
      });
    });

    // Анімація полум'я
    let animTick = 0;
    this.time.addEvent({
      delay: 180,
      loop: true,
      callback: () => {
        animTick++;
        fireSprites.forEach((f, idx) => {
          f.setTexture(`fire-${(animTick + idx) % 3}`);
        });
      },
    });

    // Густий дим під стелею коридору
    this.add
      .particles(offsetX + worldW * 0.5, offsetY + 60, 'smoke-particle', {
        x: { min: -worldW * 0.42, max: worldW * 0.42 },
        y: { min: -15, max: 25 },
        speedX: { min: 15, max: 45 },
        speedY: { min: -5, max: 12 },
        scale: { start: 0.5, end: 1.7 },
        alpha: { start: 0.45, end: 0 },
        lifespan: { min: 2000, max: 3600 },
        frequency: 70,
        tint: [0x1f1f1f, 0x3d352e, 0x8a4522],
      })
      .setDepth(800);

    // Маркер біля виходу
    const exitPulse = this.add
      .circle(this.exitPos.x, this.exitPos.y, 18, colorNum('lime'), 0.45)
      .setStrokeStyle(2, colorNum('ink'), 0.95)
      .setDepth(6)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (this.isNearExit) this.opts.onInteract();
        else this.moveTarget = this.exitPos.clone();
      });

    this.tweens.add({
      targets: exitPulse,
      scale: { from: 0.85, to: 1.3 },
      alpha: { from: 0.95, to: 0.2 },
      duration: 850,
      yoyo: true,
      repeat: -1,
    });

    this.add
      .rectangle(this.exitPos.x - 4, this.exitPos.y - 28, 120, 20, colorNum('paper'), 1)
      .setStrokeStyle(1.5, colorNum('ink'))
      .setDepth(950)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (this.isNearExit) this.opts.onInteract();
        else this.moveTarget = this.exitPos.clone();
      });

    this.add
      .text(this.exitPos.x - 4, this.exitPos.y - 28, 'ВИХІД З ХАТИ [E]', {
        fontFamily: FONT_MONO,
        fontSize: '10px',
        color: color('ink'),
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setDepth(951);

    this.add
      .text(viewW / 2, Math.max(14, offsetY - 14), 'ХАТА ФЕРМЕРА · ЗАДИМЛЕНИЙ КОРИДОР', {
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

    // Персонаж з'являється біля дверей спальні
    const startX = offsetX + 2 * this.TILE + this.TILE / 2;
    const startY = offsetY + 2 * this.TILE + this.TILE / 2;

    this.hero = createHeroRig(this, startX, startY);

    this.physics.add.collider(this.hero.container, walls, () => {
      this.moveTarget = null;
      this.targetMarker.setVisible(false);
    });

    killOnTouch(
      this,
      this.hero,
      fireZones,
      this.opts,
      'Ти пішов просто у вогонь. Крізь полум’я не проскочиш «швидко»: гарячий дим і жар обпікають за лічені секунди. Обходь вогнище і рухайся до виходу низом, де менше диму.'
    );

    this.bubbleBg = this.add.graphics();
    this.bubbleText = this.add
      .text(0, 0, 'У коридорі темно від диму! Швидше до виходу!', {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        color: color('ink'),
        align: 'center',
        wordWrap: { width: 215 },
      })
      .setOrigin(0.5);

    this.bubbleContainer = this.add
      .container(startX, startY - 52, [this.bubbleBg, this.bubbleText])
      .setDepth(1000);
    this.redrawBubble('У коридорі темно від диму! Швидше до виходу!', false);

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys('W,A,S,D') as CorridorScene['wasd'];
    this.eKey = kb.addKey('E');

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) return;
      this.moveTarget = new Phaser.Math.Vector2(pointer.worldX, pointer.worldY);
      this.targetMarker.setPosition(pointer.worldX, pointer.worldY).setVisible(true);
    });

    this.opts.onStatusChange?.(
      'Прямуйте крізь задимлений коридор до вихідних дверей.',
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

    const distToExit = Phaser.Math.Distance.Between(
      player.x,
      player.y,
      this.exitPos.x,
      this.exitPos.y
    );

    const nearExit = distToExit < this.TILE * 1.4;
    if (nearExit !== this.isNearExit) {
      this.isNearExit = nearExit;
      this.opts.onNearChange(nearExit);
      this.opts.onStatusChange?.(
        nearExit
          ? 'Ви біля виходу! Коридор повний диму і вогню. Натисніть [E], щоб вибрати дію.'
          : 'Прямуйте крізь задимлений коридор до вихідних дверей.',
        nearExit
      );
      this.redrawBubble(
        nearExit ? '[E] Вибратися крізь дим' : 'У коридорі темно від диму! Швидше до виходу!',
        nearExit
      );
    }

    if (nearExit && Phaser.Input.Keyboard.JustDown(this.eKey)) {
      this.opts.onInteract();
    }
  }
}