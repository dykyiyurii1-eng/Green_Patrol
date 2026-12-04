import Phaser from 'phaser';
import {
  WalkOptions,
  LandmarkSpot,
  HeroRig,
  ROUTE_SPOTS,
  ensureWalkTextures,
  createHeroRig,
  updateHeroRig,
  killOnTouch,
} from './walkTypes';
import { color, colorNum, FONT_BODY, FONT_MONO } from '../theme';

const OUTDOOR_BASE_MAP: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 7, 7, 0, 0, 7, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 7, 7, 7, 0, 0, 0, 7, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 7, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 7, 7, 0, 0, 7, 7, 0, 0, 0, 0, 0, 0, 0, 5, 5, 5, 0, 0, 1, 1, 1],
  [1, 1, 1, 1, 7, 7, 0, 0, 7, 7, 0, 0, 0, 7, 0, 0, 0, 0, 5, 5, 5, 0, 0, 0, 1, 1],
  [1, 1, 1, 1, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 1],
  [1, 1, 1, 7, 7, 0, 7, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 5, 5, 0, 1, 1],
  [1, 1, 1, 7, 0, 0, 7, 0, 0, 0, 2, 2, 2, 2, 2, 0, 0, 0, 0, 2, 0, 5, 5, 0, 1, 1],
  [1, 1, 1, 7, 0, 0, 0, 0, 2, 2, 2, 0, 0, 0, 0, 0, 0, 2, 2, 2, 0, 0, 0, 0, 1, 1],
  [1, 1, 1, 0, 0, 2, 2, 2, 2, 0, 0, 0, 2, 2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 1, 1],
  [1, 1, 1, 7, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 7, 0, 0, 1, 1],
  [1, 1, 1, 7, 7, 2, 0, 7, 7, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 7, 7, 0, 0, 0, 1, 1],
  [1, 1, 1, 1, 7, 0, 0, 7, 7, 0, 0, 0, 0, 7, 7, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1],
  [1, 1, 1, 1, 7, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 2, 2, 2, 2, 2, 2, 1],
  [1, 1, 1, 1, 1, 7, 7, 0, 0, 0, 7, 7, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 1, 1],
  [1, 1, 1, 1, 1, 1, 7, 7, 0, 0, 7, 0, 0, 7, 0, 0, 0, 2, 0, 0, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

export class OutdoorScene extends Phaser.Scene {
  private opts: WalkOptions;
  private readonly TILE = 48;
  private currentMap!: number[][];

  private hero!: HeroRig;
  private bubbleContainer!: Phaser.GameObjects.Container;
  private bubbleText!: Phaser.GameObjects.Text;
  private bubbleBg!: Phaser.GameObjects.Graphics;
  private compassArrow!: Phaser.GameObjects.Triangle;

  private minimapGraphics!: Phaser.GameObjects.Graphics;
  private minimapPlayerDot!: Phaser.GameObjects.Arc;
  private minimapStationDot!: Phaser.GameObjects.Arc;
  private readonly MM_SCALE = 6;
  private mmOriginX = 0;
  private mmOriginY = 0;

  private moveTarget: Phaser.Math.Vector2 | null = null;
  private targetMarker!: Phaser.GameObjects.Arc;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private eKey!: Phaser.Input.Keyboard.Key;

  private stationPos!: Phaser.Math.Vector2;
  private houseDoorPos!: Phaser.Math.Vector2;
  private near = false;
  private nearHouseDoor = false;

  constructor(opts: WalkOptions) {
    super('outdoor');
    this.opts = opts;
  }

  create(): void {
    ensureWalkTextures(this, this.TILE);
    const fade = colorNum('paper-2');
    this.cameras.main.fadeIn(250, (fade >> 16) & 255, (fade >> 8) & 255, fade & 255);

    const spot = ROUTE_SPOTS[this.opts.stepIndex] || ROUTE_SPOTS[2];
    this.currentMap = this.buildMapForStep(this.opts.stepIndex, spot);

    const rows = this.currentMap.length;
    const cols = this.currentMap[0].length;
    const worldW = cols * this.TILE;
    const worldH = rows * this.TILE;

    this.physics.world.setBounds(0, 0, worldW, worldH);

    const walls = this.physics.add.staticGroup();
    const fireZones = this.physics.add.staticGroup(); // клітинки, які вбивають
    const fireSprites: Phaser.GameObjects.Sprite[] = [];
    const waterSprites: Phaser.GameObjects.Image[] = [];

    this.currentMap.forEach((row, y) => {
      row.forEach((tileId, x) => {
        const cx = x * this.TILE + this.TILE / 2;
        const cy = y * this.TILE + this.TILE / 2;

        if (tileId === 2) {
          this.add.image(cx, cy, 'tile-path');
        } else if (tileId === 3) {
          const w = this.add.image(cx, cy, 'tile-water-0');
          waterSprites.push(w);
          const col = this.add.rectangle(cx, cy, this.TILE, this.TILE);
          this.physics.add.existing(col, true);
          walls.add(col);
        } else if (tileId === 4) {
          this.add.image(cx, cy, 'tile-water-0');
          this.add.image(cx, cy, 'tile-bridge');
        } else if (tileId === 8) {
          this.add.image(cx, cy, 'tile-ash');
        } else if (tileId === 7) {
          this.add.image(cx, cy, 'tile-scrub');
        } else if (tileId === 9) {
          this.add.image(cx, cy, 'tile-hill-slope');
        } else if (tileId === 10) {
          this.add.image(cx, cy, 'tile-hill-top');
        } else if (tileId === 11) {
          this.add.image(cx, cy, 'tile-plowed');
        } else if (tileId === 12) {
          this.add.image(cx, cy, 'tile-green-bush');
        } else {
          this.add.image(cx, cy, 'tile-grass');
        }

        if (tileId === 1) {
          this.add.image(cx, cy - 4, 'tile-tree').setDepth(cy);
          const col = this.add.rectangle(cx, cy + 4, this.TILE * 0.72, this.TILE * 0.65);
          this.physics.add.existing(col, true);
          walls.add(col);
        } else if (tileId === 5) {
          // Під будівлями залишаємо ґрунт/траву.
          // Сам фермерський будинок (3х2) та клуня (2х2) розміщуються нижче як ЦІЛЬНІ споруди!
        } else if (tileId === 6) {
          this.add.image(cx, cy - 4, 'fire-0').setDepth(cy + 2);
          // Зона трохи менша за клітинку, щоб смерть не наставала від «подряпини»
          const zone = this.add.rectangle(cx, cy, this.TILE * 0.6, this.TILE * 0.6);
          this.physics.add.existing(zone, true);
          fireZones.add(zone);
        }
      });
    });

    // -------------------------------------------------------------------------
    // ЦІЛЬНИЙ ФЕРМЕРСЬКИЙ БУДИНОК (3х2 клітинки: x=18..20, y=3..4)
    // Єдина монолітна садиба з ґанком, з якого персонаж виходить у двір
    // -------------------------------------------------------------------------
    const houseCenterX = (18 + 1.5) * this.TILE;
    const houseBottomY = 5 * this.TILE;
    this.add
      .image(houseCenterX, houseBottomY - 56, 'building-farmhouse')
      .setDepth(houseBottomY - 2);

    // Монолітний колайдер на всю площу великого будинку
    const houseCol = this.add.rectangle(
      houseCenterX,
      houseBottomY - 48,
      this.TILE * 2.9,
      this.TILE * 1.85
    );
    this.physics.add.existing(houseCol, true);
    walls.add(houseCol);

    this.houseDoorPos = new Phaser.Math.Vector2(houseCenterX, houseBottomY + 12);
    if (this.opts.canSwitchLocation) {
      this.add
        .rectangle(this.houseDoorPos.x, this.houseDoorPos.y + 12, 86, 18, colorNum('paper'), 0.95)
        .setStrokeStyle(1.5, colorNum('ink'))
        .setDepth(950)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (this.nearHouseDoor) this.opts.onSwitchLocation?.();
          else this.moveTarget = this.houseDoorPos.clone();
        });
      this.add
        .text(this.houseDoorPos.x, this.houseDoorPos.y + 12, 'У ХАТУ [E]', {
          fontFamily: FONT_MONO,
          fontSize: '9px',
          color: color('ink'),
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(951);
    }

    // -------------------------------------------------------------------------
    // ЦІЛЬНА ДЕРЕВ'ЯНА КЛУНЯ / САРАЙ (2х2 клітинки: x=21..22, y=6..7)
    // -------------------------------------------------------------------------
    const barnCenterX = (21 + 1) * this.TILE;
    const barnBottomY = 8 * this.TILE;
    this.add
      .image(barnCenterX, barnBottomY - 48, 'building-barn')
      .setDepth(barnBottomY - 2);

    const barnCol = this.add.rectangle(
      barnCenterX,
      barnBottomY - 44,
      this.TILE * 1.9,
      this.TILE * 1.8
    );
    this.physics.add.existing(barnCol, true);
    walls.add(barnCol);

    let animTick = 0;
    this.time.addEvent({
      delay: 240,
      loop: true,
      callback: () => {
        animTick++;
        const waterKey = animTick % 2 === 0 ? 'tile-water-0' : 'tile-water-1';
        waterSprites.forEach((w) => w.setTexture(waterKey));
        fireSprites.forEach((f, idx) => {
          f.setTexture(`fire-${(animTick + idx) % 3}`);
        });
      },
    });

    // Дим та іскри за вітром із заходу на схід (починаючи з 5-го кроку «Запах гару»)
    if (this.opts.stepIndex >= 4) {
      const fireEdgeX = Math.min(18, 2 + Math.max(0, this.opts.stepIndex - 7) * 1.5) * this.TILE;
      this.add
        .particles(fireEdgeX, worldH * 0.5, 'smoke-particle', {
          y: { min: -worldH * 0.42, max: worldH * 0.42 },
          x: { min: -40, max: 30 },
          speedX: { min: 60, max: 120 },
          speedY: { min: -20, max: 12 },
          scale: { start: 0.45, end: 1.5 },
          alpha: { start: this.opts.stepIndex === 4 ? 0.16 : 0.34, end: 0 },
          lifespan: { min: 2600, max: 4400 },
          frequency: this.opts.stepIndex === 4 ? 220 : 110,
          tint: [0x2a2623, 0x4a3f38, 0xb84a27],
        })
        .setDepth(900);
    }

    // Зона завдання (точка огляду)
    this.stationPos = new Phaser.Math.Vector2(
      spot.station.x * this.TILE + this.TILE / 2,
      spot.station.y * this.TILE + this.TILE / 2
    );

    if (this.opts.isObjectiveInThisScene) {
      const pulseRing = this.add
        .circle(this.stationPos.x, this.stationPos.y, 20, colorNum('lime'), 0.45)
        .setStrokeStyle(2, colorNum('ink'), 0.95)
        .setDepth(5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (this.near) this.opts.onInteract();
        });

      this.tweens.add({
        targets: pulseRing,
        scale: { from: 0.85, to: 1.28 },
        alpha: { from: 0.9, to: 0.25 },
        duration: 1100,
        yoyo: true,
        repeat: -1,
      });

      this.add
        .rectangle(this.stationPos.x, this.stationPos.y - 30, 92, 20, colorNum('paper'), 1)
        .setStrokeStyle(1.5, colorNum('ink'))
        .setDepth(950)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (this.near) this.opts.onInteract();
        });

      this.add
        .text(this.stationPos.x, this.stationPos.y - 30, 'ТОЧКА ОГЛЯДУ', {
          fontFamily: FONT_MONO,
          fontSize: '10px',
          color: color('ink'),
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(951);
    }

    if (this.opts.stepIndex === 11) {
      // Підпис та позначка пагорба
      const hillCenterX = 7.5 * this.TILE;
      const hillCenterY = 2.5 * this.TILE;
      this.add
        .rectangle(hillCenterX, hillCenterY - 14, 184, 22, colorNum('paper'), 1)
        .setStrokeStyle(1.5, colorNum('ink'))
        .setDepth(920);
      this.add
        .text(hillCenterX, hillCenterY - 14, '⛰️ КРУТИЙ ПАГОРБ (+45м)', {
          fontFamily: FONT_MONO,
          fontSize: '11px',
          color: color('ink'),
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(921);

      this.add
        .rectangle(hillCenterX, 5.5 * this.TILE, 210, 20, colorNum('paper'), 1)
        .setStrokeStyle(1.5, colorNum('fire'))
        .setDepth(920);
      this.add
        .text(hillCenterX, 5.5 * this.TILE, '🔥 ВОГОНЬ БІЖИТЬ ВГОРУ ПО СХИЛУ', {
          fontFamily: FONT_MONO,
          fontSize: '10px',
          color: color('fire'),
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(921);
    } else if (this.opts.stepIndex === 13) {
      // Підписи для оранки та кущів
      const plowX = 14.5 * this.TILE;
      const plowY = 11.5 * this.TILE;
      this.add
        .rectangle(plowX, plowY, 154, 20, colorNum('paper'), 1)
        .setStrokeStyle(1.5, colorNum('ink'))
        .setDepth(920);
      this.add
        .text(plowX, plowY, '🚜 ГОЛА ОРАНКА (НЕ ГОРИТЬ)', {
          fontFamily: FONT_MONO,
          fontSize: '9px',
          color: color('ink'),
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(921);

      const bushX = 21 * this.TILE;
      const bushY = 11.5 * this.TILE;
      this.add
        .rectangle(bushX, bushY, 140, 20, colorNum('paper'), 1)
        .setStrokeStyle(1.5, colorNum('ink'))
        .setDepth(920);
      this.add
        .text(bushX, bushY, '🌿 ГУСТІ ЗЕЛЕНІ КУЩІ', {
          fontFamily: FONT_MONO,
          fontSize: '9px',
          color: color('ink'),
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(921);
    }

    this.targetMarker = this.add
      .circle(0, 0, 9, colorNum('lime'), 0.5)
      .setStrokeStyle(1.5, colorNum('ink'))
      .setVisible(false)
      .setDepth(6);

    const startX = this.opts.isObjectiveInThisScene
      ? spot.start.x * this.TILE + this.TILE / 2
      : 19 * this.TILE + this.TILE / 2;
    const startY = this.opts.isObjectiveInThisScene
      ? spot.start.y * this.TILE + this.TILE / 2
      : 5 * this.TILE + this.TILE / 2;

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
      'Ти підійшов впритул до кромки пожежі. Жар від полум’я обпікає ще до того, як вогонь тебе торкнеться, а дим забирає орієнтацію. Тримайся від вогню якомога далі й обходь його збоку.'
    );

    this.compassArrow = this.add
      .triangle(startX, startY, 0, -8, 6, 6, -6, 6, colorNum('lime'), 1)
      .setStrokeStyle(1.5, colorNum('ink'))
      .setDepth(960);

    this.createSpeechBubble(spot.thoughtBubble);

    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.startFollow(this.hero.container, true, 0.12, 0.12);
    this.cameras.main.setBackgroundColor(color('paper-2'));

    this.createWindHud();
    this.createMinimapHud(spot);

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys('W,A,S,D') as OutdoorScene['wasd'];
    this.eKey = kb.addKey('E');

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) return;
      this.moveTarget = new Phaser.Math.Vector2(pointer.worldX, pointer.worldY);
      this.targetMarker.setPosition(pointer.worldX, pointer.worldY).setVisible(true);
    });

    this.opts.onStatusChange?.(
      this.opts.isObjectiveInThisScene
        ? this.opts.guideHint
        : 'Ви на подвір’ї. Поточне завдання в хаті — зайдіть у двері на ґанку.',
      false
    );
  }

  private createWindHud(): void {
    const x = 12;
    const y = 12;

    this.add
      .rectangle(x, y, 160, 42, colorNum('paper'), 1)
      .setOrigin(0, 0)
      .setStrokeStyle(1.5, colorNum('ink'))
      .setScrollFactor(0)
      .setDepth(1100);

    this.add
      .text(x + 10, y + 7, 'ВІТЕР: ЗХ → СХ', {
        fontFamily: FONT_MONO,
        fontSize: '10px',
        color: color('ink'),
        fontStyle: 'bold',
      })
      .setScrollFactor(0)
      .setDepth(1101);

    this.add
      .text(x + 10, y + 22, '7.5 м/с · Вогонь іде на схід', {
        fontFamily: FONT_BODY,
        fontSize: '10px',
        color: color('ink-soft'),
      })
      .setScrollFactor(0)
      .setDepth(1101);
  }

  private createMinimapHud(spot: LandmarkSpot): void {
    const rows = this.currentMap.length;
    const cols = this.currentMap[0].length;
    const mmW = cols * this.MM_SCALE;
    const mmH = rows * this.MM_SCALE;
    const pad = 6;

    const boxX = this.cameras.main.width - mmW - pad * 2 - 12;
    const boxY = 12;
    this.mmOriginX = boxX + pad;
    this.mmOriginY = boxY + pad + 14;

    this.add
      .rectangle(boxX, boxY, mmW + pad * 2, mmH + pad * 2 + 14, colorNum('paper'), 1)
      .setOrigin(0, 0)
      .setStrokeStyle(1.5, colorNum('ink'))
      .setScrollFactor(0)
      .setDepth(1100);

    this.add
      .text(this.mmOriginX, boxY + 4, 'КАРТА ЛОКАЦІЇ', {
        fontFamily: FONT_MONO,
        fontSize: '9px',
        color: color('ink-soft'),
        fontStyle: 'bold',
      })
      .setScrollFactor(0)
      .setDepth(1101);

    this.minimapGraphics = this.add.graphics().setScrollFactor(0).setDepth(1101);

    const palette: Record<number, number> = {
      0: 0x73a84f,
      1: 0x3c7a38,
      2: 0xc4a67c,
      3: 0x2b6280,
      4: 0x8a6646,
      5: 0xa8927c,
      6: 0xe4572e,
      7: 0xbda052,
      8: 0x2c2927,
      9: 0x9e8f70,
      10: 0x7ba854,
      11: 0x3d281c,
      12: 0x348c46,
    };

    this.currentMap.forEach((row, y) => {
      row.forEach((id, x) => {
        this.minimapGraphics.fillStyle(palette[id] ?? 0x73a84f, 1);
        this.minimapGraphics.fillRect(
          this.mmOriginX + x * this.MM_SCALE,
          this.mmOriginY + y * this.MM_SCALE,
          this.MM_SCALE,
          this.MM_SCALE
        );
      });
    });

    this.minimapStationDot = this.add
      .circle(
        this.mmOriginX + (spot.station.x + 0.5) * this.MM_SCALE,
        this.mmOriginY + (spot.station.y + 0.5) * this.MM_SCALE,
        3.5,
        colorNum('lime')
      )
      .setScrollFactor(0)
      .setDepth(1102);

    this.tweens.add({
      targets: this.minimapStationDot,
      alpha: { from: 1, to: 0.25 },
      duration: 700,
      yoyo: true,
      repeat: -1,
    });

    this.minimapPlayerDot = this.add
      .circle(this.mmOriginX, this.mmOriginY, 3.2, colorNum('paper'))
      .setStrokeStyle(1.5, colorNum('ink'))
      .setScrollFactor(0)
      .setDepth(1103);
  }

  private buildMapForStep(stepIndex: number, spot: LandmarkSpot): number[][] {
    const map = OUTDOOR_BASE_MAP.map((row) => [...row]);

    // Етапи підготовки (кроки 0..4) та виходу з хати (5..7): двір ще без вогню
    if (stepIndex <= 7) {
      return map;
    }

    if (stepIndex === 11) {
      // Крок 12: Стрімкий пагорб — формуємо видиме узвишшя
      for (let y = 1; y <= 6; y++) {
        for (let x = 3; x <= 11; x++) {
          map[y][x] = 9; // tile-hill-slope
        }
      }
      for (let y = 2; y <= 3; y++) {
        for (let x = 5; x <= 9; x++) {
          map[y][x] = 10; // tile-hill-top
        }
      }
      for (let x = 4; x <= 11; x++) {
        map[7][x] = 6; // fire
        map[8][x] = 8; // ash
      }
      return map;
    }

    if (stepIndex === 13) {
      // Крок 14: Останній рубіж у полі (оранка проти зелених кущів)
      for (let y = 12; y <= 16; y++) {
        for (let x = 12; x <= 17; x++) {
          map[y][x] = 11; // tile-plowed
        }
      }
      for (let y = 12; y <= 16; y++) {
        for (let x = 19; x <= 23; x++) {
          map[y][x] = 12; // tile-green-bush
        }
      }
      for (let y = 10; y <= 16; y++) {
        for (let x = 23; x <= 25; x++) {
          map[y][x] = 6; // fire
        }
      }
      return map;
    }

    if (stepIndex === 14) {
      // Крок 15: Після проходження фронту — вигоріла смуга без відкритого полум'я
      for (let y = 8; y < map.length; y++) {
        for (let x = 0; x <= 16; x++) {
          if (map[y][x] === 1 || map[y][x] === 7 || map[y][x] === 0) {
            map[y][x] = 8; // tile-ash
          }
        }
      }
      return map;
    }

    // Для кроків 9, 10, 12: вогонь наступає із заходу
    const fireReachX = stepIndex >= 12 ? 12 : 10;
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x <= fireReachX; x++) {
        const isStart = Math.abs(x - spot.start.x) <= 1 && Math.abs(y - spot.start.y) <= 1;
        const isStation = Math.abs(x - spot.station.x) <= 1 && Math.abs(y - spot.station.y) <= 1;
        if (isStart || isStation) continue;

        if (x < fireReachX - 1 && (map[y][x] === 1 || map[y][x] === 7)) {
          map[y][x] = 8;
        } else if (
          x >= fireReachX - 1 &&
          (map[y][x] === 1 || map[y][x] === 7 || (x <= 4 && map[y][x] === 0))
        ) {
          map[y][x] = 6;
        }
      }
    }
    return map;
  }

  private createSpeechBubble(initialText: string): void {
    const player = this.hero.container;
    this.bubbleBg = this.add.graphics();
    this.bubbleText = this.add
      .text(0, 0, initialText, {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        color: color('ink'),
        align: 'center',
        wordWrap: { width: 215 },
      })
      .setOrigin(0.5);

    this.bubbleContainer = this.add
      .container(player.x, player.y - 52, [this.bubbleBg, this.bubbleText])
      .setDepth(1000);
    this.redrawBubble(initialText, false);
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
    const speed = 185;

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
      const distToTarget = Phaser.Math.Distance.Between(
        player.x,
        player.y,
        this.moveTarget.x,
        this.moveTarget.y
      );
      if (distToTarget > 6) {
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

    // Оновлення позиції на міні-карті
    const tileX = player.x / this.TILE;
    const tileY = player.y / this.TILE;
    this.minimapPlayerDot.setPosition(
      this.mmOriginX + tileX * this.MM_SCALE,
      this.mmOriginY + tileY * this.MM_SCALE
    );

    // Стрілка-орієнтир до точки огляду (тільки якщо ціль на вулиці)
    if (this.opts.isObjectiveInThisScene) {
      const distToStation = Phaser.Math.Distance.Between(
        player.x,
        player.y,
        this.stationPos.x,
        this.stationPos.y
      );

      if (distToStation > this.TILE * 1.6) {
        const angle = Phaser.Math.Angle.Between(
          player.x,
          player.y,
          this.stationPos.x,
          this.stationPos.y
        );
        this.compassArrow
          .setVisible(true)
          .setPosition(
            player.x + Math.cos(angle) * 28,
            player.y + Math.sin(angle) * 28
          )
          .setRotation(angle + Math.PI / 2);
      } else {
        this.compassArrow.setVisible(false);
      }

      const near = distToStation < this.TILE * 1.35;
      if (near !== this.near) {
        this.near = near;
        this.opts.onNearChange(near);
        const spot = ROUTE_SPOTS[this.opts.stepIndex] || ROUTE_SPOTS[0];
        this.redrawBubble(near ? '[E] Оцінити обстановку' : spot.thoughtBubble, near);
      }

      if (near && Phaser.Input.Keyboard.JustDown(this.eKey)) {
        this.opts.onInteract();
        return;
      }
    } else {
      this.compassArrow.setVisible(false);
    }

    // Вхід у хату через двері на ґанку (коли це дозволено сюжетом)
    if (this.opts.canSwitchLocation) {
      const distDoor = Phaser.Math.Distance.Between(
        player.x,
        player.y,
        this.houseDoorPos.x,
        this.houseDoorPos.y
      );
      const nearDoor = distDoor < this.TILE * 1.15;
      if (nearDoor !== this.nearHouseDoor) {
        this.nearHouseDoor = nearDoor;
        if (nearDoor) {
          this.redrawBubble('[E] Зайти в хату', true);
        } else if (!this.near) {
          const spot = ROUTE_SPOTS[this.opts.stepIndex] || ROUTE_SPOTS[0];
          this.redrawBubble(
            this.opts.isObjectiveInThisScene
              ? spot.thoughtBubble
              : 'Завдання зараз у хаті — заходь на ґанок.',
            false
          );
        }
      }
      if (nearDoor && Phaser.Input.Keyboard.JustDown(this.eKey)) {
        this.opts.onSwitchLocation?.();
      }
    }
  }
}