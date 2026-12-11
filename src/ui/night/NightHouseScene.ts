import Phaser from 'phaser';
import { NightSession, MS_PER_GAME_HOUR } from '../../simulation/night';
import { HeroRig, ensureWalkTextures, createHeroRig, updateHeroRig } from '../walk/walkTypes';
import { FONT_MONO } from '../theme';
import {
  Cat,
  createCat,
  fireDistanceToHouse,
  floatText,
  heartBurst,
  steamPuff,
  zzz,
} from './houseLife';
import { playAlarm } from './alarmSound';
import { sfx } from './sfx';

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

export type HouseDecisionId = 'clothes' | 'windows' | 'utilities' | 'backpack' | 'wetCloth';

export interface NightSceneBridge {
  session: NightSession;
  isModalOpen: () => boolean;
  onOpenLaptop: () => void;
  onOpenDecision: (id: HouseDecisionId) => void;
  /** Чи гравець уже відповів на це питання (щоб сховати «?»). */
  isDecisionDone: (id: HouseDecisionId) => boolean;
  onHintChange: (hint: string) => void;
  /** Множник швидкості часу: 1 — звичайно, під час сну — швидше. */
  setTimeScale: (k: number) => void;
}

type SpotKind = 'laptop' | 'door' | 'decision' | 'sleep' | 'eat' | 'cat';

interface Spot {
  kind: SpotKind;
  pos: Phaser.Math.Vector2;
  label: string;
  decision?: HouseDecisionId;
}

// Баланс хати (ігрові числа)
const SLEEP_TIME_SCALE = 5; // уві сні час іде вп'ятеро швидше
const WAKE_FIRE_CELLS = 7; // вогонь ближче — сирена будить
const SLEEP_HOLD_MS = 900;
const MEAL_HOLD_MS = 1600;
const MEAL_HEAL = 30; // яєчня, раз на ігрову годину
const PET_HOLD_MS = 600;
const PET_HEAL = 5;
const PET_COOLDOWN_MS = 15000;

/**
 * Кімната фермера. Як у Minecraft: на ліжку можна поспати (час іде швидше,
 * доки вогонь далеко), на плиті — підсмажити яєчню (лікує), погладити кота.
 * Плюс рішення з модуля Анни: одяг, вікна, газ і світло, рюкзак.
 */
export class NightHouseScene extends Phaser.Scene {
  private bridge: NightSceneBridge;
  private readonly TILE = 48;

  private hero!: HeroRig;
  private spots: Spot[] = [];
  private decisionMarkers = new Map<HouseDecisionId, Phaser.GameObjects.GameObject[]>();
  private alarmOverlay!: Phaser.GameObjects.Rectangle;
  private nightShade!: Phaser.GameObjects.Rectangle;
  private sleepShade!: Phaser.GameObjects.Rectangle;
  private windowGlows: Phaser.GameObjects.Rectangle[] = [];
  private laptopGlow!: Phaser.GameObjects.Arc;
  private clockText!: Phaser.GameObjects.Text;
  private pan!: Phaser.GameObjects.Container;
  private panBaseX = 0;
  private egg!: Phaser.GameObjects.Container;
  private cat!: Cat;
  private catSpot!: Spot;
  private bedPos!: Phaser.Math.Vector2;
  private wakePos!: Phaser.Math.Vector2;

  private moveTarget: Phaser.Math.Vector2 | null = null;
  private targetMarker!: Phaser.GameObjects.Arc;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private eKey!: Phaser.Input.Keyboard.Key;
  private switching = false;

  private holdBg!: Phaser.GameObjects.Rectangle;
  private holdFill!: Phaser.GameObjects.Rectangle;
  private holdMs = 0;
  private holdKind: SpotKind | null = null;

  private sleeping = false;
  private zzzCd = 0;
  private steamCd = 0;
  private lastMealAt = -Infinity;
  private petReadyAt = 0;
  private blinkCd = 2500;

  constructor(bridge: NightSceneBridge) {
    super('house');
    this.bridge = bridge;
  }

  create(): void {
    ensureWalkTextures(this, this.TILE);
    const T = this.TILE;
    const session = this.bridge.session;
    const fromYard = session.heroLocation === 'yard';
    this.switching = false;
    this.sleeping = false;
    this.spots = [];
    this.windowGlows = [];
    this.decisionMarkers.clear();
    this.holdKind = null;
    this.holdMs = 0;
    session.heroLocation = 'house';

    const rows = HOUSE_MAP.length;
    const cols = HOUSE_MAP[0].length;
    const viewW = this.cameras.main.width;
    const viewH = this.cameras.main.height;
    const offsetX = Math.floor((viewW - cols * T) / 2);
    const offsetY = Math.floor((viewH - rows * T) / 2);
    const at = (x: number, y: number): Phaser.Math.Vector2 =>
      new Phaser.Math.Vector2(offsetX + x * T + T / 2, offsetY + y * T + T / 2);

    this.cameras.main.setBackgroundColor('#121614');
    const walls = this.physics.add.staticGroup();
    const solid = (cx: number, cy: number, w: number, h: number): void => {
      const col = this.add.rectangle(cx, cy, w, h);
      this.physics.add.existing(col, true);
      walls.add(col);
    };

    let laptopSet = false;
    let windowSet = false;

    HOUSE_MAP.forEach((row, y) => {
      row.forEach((id, x) => {
        const { x: cx, y: cy } = at(x, y);
        this.add.image(cx, cy, id === 7 ? 'indoor-rug' : 'indoor-floor').setDepth(1);

        if (id === 1) {
          this.add.image(cx, cy, 'indoor-wall').setDepth(5);
          solid(cx, cy, T, T);
        } else if (id === 2) {
          this.add.image(cx, cy, 'indoor-window').setDepth(5);
          solid(cx, cy, T, T);
          // Заграва у вікні: що ближче вогонь, то яскравіше
          this.windowGlows.push(
            this.add
              .rectangle(cx, cy, T - 20, T - 16, 0xff7a2a, 0)
              .setDepth(946)
              .setBlendMode(Phaser.BlendModes.ADD)
          );
          if (!windowSet) {
            windowSet = true;
            this.spots.push({
              kind: 'decision',
              decision: 'windows',
              pos: at(1, 3),
              label: '[E] Вікна та кватирки',
            });
          }
        } else if (id === 3) {
          this.add.image(cx, cy, 'indoor-door').setDepth(5);
          this.spots.push({
            kind: 'door',
            pos: new Phaser.Math.Vector2(cx, cy - 8),
            label: '[E] Вийти на подвір’я',
          });
          this.spots.push({
            kind: 'decision',
            decision: 'backpack',
            pos: at(x - 1, y - 1),
            label: '[E] Тривожний рюкзак',
          });
          this.add
            .text(cx, cy + 24, 'ДВІР [E]', {
              fontFamily: FONT_MONO,
              fontSize: '10px',
              color: '#d6ece0',
              backgroundColor: '#18220f',
              padding: { x: 4, y: 2 },
            })
            .setOrigin(0.5)
            .setDepth(900);
        } else if (id === 4) {
          this.add.image(cx, cy, 'indoor-bed').setDepth(5);
          solid(cx, cy, T * 0.9, T * 0.9);
        } else if (id === 5) {
          this.add.image(cx, cy, 'indoor-table').setDepth(5);
          solid(cx, cy, T * 0.9, T * 0.85);
          if (!laptopSet) {
            laptopSet = true;
            this.spots.push({
              kind: 'laptop',
              pos: new Phaser.Math.Vector2(cx, cy + T * 0.9),
              label: '[E] Відкрити ноутбук керування',
            });
            this.add.rectangle(cx, cy - 2, 18, 12, 0x243038).setStrokeStyle(1, 0x9ed4b5).setDepth(7);
            this.add.rectangle(cx, cy - 3, 14, 8, 0xb8f035).setDepth(8);
            this.laptopGlow = this.add
              .circle(cx, cy - 3, 30, 0xb8f035, 0.12)
              .setDepth(945)
              .setBlendMode(Phaser.BlendModes.ADD);
            // Жовтий стікер з паролем на стіні над столом
            const note = this.add
              .container(cx + T, cy - T + 4, [
                this.add.rectangle(0, 0, 44, 30, 0xf2d04b).setStrokeStyle(1, 0x8a7420),
                this.add.rectangle(0, -13, 16, 4, 0xd6ece0, 0.7),
                this.add
                  .text(0, 2, `ПАРОЛЬ\n${session.laptopPassword}`, {
                    fontFamily: FONT_MONO,
                    fontSize: '9px',
                    fontStyle: 'bold',
                    color: '#3a2f10',
                    align: 'center',
                  })
                  .setOrigin(0.5),
              ])
              .setAngle(-4)
              .setDepth(956);
            this.tweens.add({
              targets: note,
              angle: { from: -4, to: -1 },
              duration: 1400,
              yoyo: true,
              repeat: -1,
              ease: 'Sine.easeInOut',
            });
            this.add
              .text(cx, cy - 22, 'НОУТБУК [E]', {
                fontFamily: FONT_MONO,
                fontSize: '10px',
                color: '#b8f035',
                backgroundColor: '#18220f',
                padding: { x: 4, y: 2 },
              })
              .setOrigin(0.5)
              .setDepth(900);
          }
        } else if (id === 6) {
          this.add.image(cx, cy, 'indoor-stove').setDepth(5);
          solid(cx, cy, T * 0.9, T * 0.9);
        }
      });
    });

    // Ліжко 2×2 (клітинки 1..2 × 1..2): поспати; поруч — одяг
    this.bedPos = new Phaser.Math.Vector2(offsetX + 2 * T, offsetY + 2 * T);
    this.wakePos = at(3, 2);
    this.spots.push({ kind: 'sleep', pos: at(3, 1), label: '' });
    this.spots.push({
      kind: 'decision',
      decision: 'clothes',
      pos: at(3, 2),
      label: '[E] Одяг для виходу',
    });

    // Плита 2×2 (клітинки 1..2 × 6..7): газ і світло; поруч — готування
    this.spots.push({
      kind: 'decision',
      decision: 'utilities',
      pos: at(3, 6),
      label: '[E] Перекрити газ і світло',
    });
    this.spots.push({ kind: 'eat', pos: at(3, 7), label: '' });
    const stove = at(2, 7);
    this.panBaseX = stove.x;
    this.pan = this.add
      .container(stove.x, stove.y - 6, [
        this.add.rectangle(0, 0, 16, 5, 0x2a2a2a).setStrokeStyle(1, 0x121614),
        this.add.rectangle(11, 0, 8, 2, 0x4a3a2c),
      ])
      .setDepth(9);
    this.egg = this.add
      .container(stove.x, stove.y - 8, [
        this.add.circle(0, 0, 4, 0xf4efe4),
        this.add.circle(0, 0, 2, 0xf2b630),
      ])
      .setDepth(10)
      .setVisible(false);

    // Відро з водою і рушник біля правої стіни: питання про дим
    const bucket = at(9, 5);
    this.add.rectangle(bucket.x + 6, bucket.y, 18, 16, 0x5a6b78).setStrokeStyle(1.5, 0x121614).setDepth(6);
    this.add.rectangle(bucket.x + 6, bucket.y - 7, 18, 3, 0x7fc4e8).setDepth(7);
    this.add.rectangle(bucket.x - 10, bucket.y - 2, 8, 18, 0xd6ece0).setStrokeStyle(1, 0x121614).setDepth(6);
    this.spots.push({
      kind: 'decision',
      decision: 'wetCloth',
      pos: at(8, 5),
      label: '[E] Відро з водою й рушник',
    });

    // Годинник на стіні
    this.clockText = this.add
      .text(offsetX + (cols * T) / 2, offsetY + T / 2, session.clockText, {
        fontFamily: FONT_MONO,
        fontSize: '11px',
        color: '#e2b86b',
        backgroundColor: '#18220f',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(900);

    // Кіт на килимі
    const rug = at(5, 4);
    const roomBounds = new Phaser.Geom.Rectangle(
      offsetX + T * 1.5,
      offsetY + T * 1.5,
      (cols - 3) * T,
      (rows - 3) * T
    );
    this.cat = createCat(this, rug.x, rug.y + 6, roomBounds);
    this.catSpot = { kind: 'cat', pos: new Phaser.Math.Vector2(rug.x, rug.y), label: '' };
    this.spots.push(this.catSpot);

    this.createDecisionMarkers();

    this.targetMarker = this.add
      .circle(0, 0, 8, 0xb8f035, 0.25)
      .setStrokeStyle(1.5, 0xb8f035)
      .setVisible(false)
      .setDepth(10);

    // Перший раз — біля ліжка, після двору — біля дверей
    const start = fromYard ? at(5, 6) : this.wakePos;
    this.hero = createHeroRig(this, start.x, start.y);
    this.physics.add.collider(this.hero.container, walls, () => {
      this.moveTarget = null;
      this.targetMarker.setVisible(false);
    });

    this.alarmOverlay = this.add
      .rectangle(viewW / 2, viewH / 2, viewW, viewH, 0xe4572e, 0.08)
      .setDepth(950)
      .setVisible(false);
    if (!fromYard) this.pulseAlarm();

    this.nightShade = this.add
      .rectangle(viewW / 2, viewH / 2, viewW, viewH, 0x060c18, 0.35)
      .setDepth(940);
    this.sleepShade = this.add
      .rectangle(viewW / 2, viewH / 2, viewW, viewH, 0x02050c, 0)
      .setDepth(941);

    this.holdBg = this.add
      .rectangle(0, 0, 40, 6, 0x18220f, 0.9)
      .setStrokeStyle(1, 0xb8f035)
      .setVisible(false)
      .setDepth(960);
    this.holdFill = this.add
      .rectangle(0, 0, 0, 4, 0xb8f035, 1)
      .setOrigin(0, 0.5)
      .setVisible(false)
      .setDepth(961);

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys('W,A,S,D') as NightHouseScene['wasd'];
    this.eKey = kb.addKey('E');

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown() || this.switching || this.sleeping || this.bridge.isModalOpen()) {
        return;
      }
      this.moveTarget = new Phaser.Math.Vector2(pointer.worldX, pointer.worldY);
      this.targetMarker.setPosition(pointer.worldX, pointer.worldY).setVisible(true);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bridge.setTimeScale(1);
      this.cat.destroy();
    });

    this.bridge.onHintChange(
      fromYard
        ? 'Ти в хаті. Ноутбук, плита, ліжко, кіт — або знову у двір'
        : 'Тривога! Ноутбук [E] — гасити пожежу. Жовті «?» у хаті — питання, як вижити'
    );
  }

  update(time: number, delta: number): void {
    const s = this.bridge.session;
    this.nightShade.setAlpha(Math.max(0.05, (1 - s.lightLevel) * 0.42));
    this.clockText.setText(s.clockText);

    const fireD = fireDistanceToHouse(s);
    const heat = fireD < 12 ? (12 - fireD) / 12 : 0;
    this.windowGlows.forEach((g, i) =>
      g.setAlpha(heat * (0.35 + 0.2 * Math.sin(time * 0.012 + i * 2)))
    );
    this.laptopGlow.setAlpha(0.1 + 0.05 * Math.sin(time * 0.02));
    this.cat.update(delta, fireD < 6);
    this.catSpot.pos.set(this.cat.x, this.cat.y);
    this.blink(delta);

    if (this.sleeping) {
      this.updateSleep(delta, fireD);
      return;
    }

    const player = this.hero.container;
    const body = player.body as Phaser.Physics.Arcade.Body;
    if (this.switching || this.bridge.isModalOpen()) {
      body.setVelocity(0, 0);
      this.resetHold();
      return;
    }

    const { vx, vy } = this.readMove(player);
    body.setVelocity(vx, vy);
    if (vx !== 0 || vy !== 0) body.velocity.normalize().scale(185);
    updateHeroRig(this.hero, vx, vy, delta);

    // Найближча точка дії
    let best: Spot | null = null;
    let bestD = Infinity;
    for (const spot of this.spots) {
      const d = Phaser.Math.Distance.Between(player.x, player.y, spot.pos.x, spot.pos.y);
      if (d < this.TILE * 1.15 && d < bestD) {
        best = spot;
        bestD = d;
      }
    }

    this.syncDecisionMarkers();

    if (!best) {
      this.resetHold();
      const left = this.decisionsLeft();
      this.bridge.onHintChange(
        left > 0
          ? `Жовті «?» — питання, як вижити (лишилось ${left}). Підійди до «?» і натисни [E]`
          : 'Оглянь хату: ліжко, плита, кіт, ноутбук — або вийди у двір'
      );
      return;
    }

    const pressed = Phaser.Input.Keyboard.JustDown(this.eKey);
    switch (best.kind) {
      case 'laptop':
        this.resetHold();
        this.bridge.onHintChange(best.label);
        if (pressed) {
          sfx('click');
          this.bridge.onOpenLaptop();
        }
        break;
      case 'decision':
        this.resetHold();
        if (best.decision && this.bridge.isDecisionDone(best.decision)) {
          this.bridge.onHintChange('Тут ти вже відповів');
          break;
        }
        this.bridge.onHintChange(`${best.label} — питання з вибором А / Б`);
        if (pressed && best.decision) {
          sfx('click');
          this.bridge.onOpenDecision(best.decision);
        }
        break;
      case 'door':
        this.resetHold();
        this.bridge.onHintChange(best.label);
        if (pressed || bestD < this.TILE * 0.6) {
          sfx('door');
          this.switching = true;
          this.scene.start('world');
        }
        break;
      case 'sleep':
        if (fireD <= WAKE_FIRE_CELLS) {
          this.resetHold();
          this.bridge.onHintChange('Не до сну: вогонь уже близько до маєтку!');
        } else {
          this.bridge.onHintChange(
            `Затисни [E] — лягти спати (час іде ×${SLEEP_TIME_SCALE}, сирена розбудить)`
          );
          this.hold('sleep', delta, SLEEP_HOLD_MS, null, () => this.startSleep());
        }
        break;
      case 'eat': {
        const wait = MS_PER_GAME_HOUR - (s.elapsedMs - this.lastMealAt);
        if (wait > 0) {
          this.resetHold();
          this.bridge.onHintChange(
            `Ще не голодний · через ${Math.ceil((wait / MS_PER_GAME_HOUR) * 60)} хв`
          );
        } else {
          this.bridge.onHintChange(`Затисни [E] — підсмажити яєчню (+${MEAL_HEAL} здоров’я)`);
          this.hold(
            'eat',
            delta,
            MEAL_HOLD_MS,
            (d) => this.cook(d),
            () => {
              s.heal(MEAL_HEAL);
              sfx('heal');
              this.lastMealAt = s.elapsedMs;
              this.egg.setVisible(false);
              floatText(this, player.x, player.y - 40, `+${MEAL_HEAL}`, '#b8f035');
            }
          );
        }
        break;
      }
      case 'cat':
        if (this.time.now < this.petReadyAt) {
          this.resetHold();
          this.bridge.onHintChange('Кіт задоволений і муркоче');
        } else {
          this.bridge.onHintChange('Затисни [E] — погладити кота');
          this.hold('cat', delta, PET_HOLD_MS, null, () => {
            s.heal(PET_HEAL);
            sfx('purr');
            heartBurst(this, this.cat.x, this.cat.y - 14);
            this.petReadyAt = this.time.now + PET_COOLDOWN_MS;
          });
        }
        break;
    }
  }

  // ---------- рух ----------

  private readMove(player: Phaser.GameObjects.Container): { vx: number; vy: number } {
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
        const a = Phaser.Math.Angle.Between(player.x, player.y, this.moveTarget.x, this.moveTarget.y);
        vx = Math.cos(a);
        vy = Math.sin(a);
      } else {
        this.moveTarget = null;
        this.targetMarker.setVisible(false);
      }
    }
    return { vx, vy };
  }

  private anyMoveKey(): boolean {
    return (
      this.cursors.left.isDown ||
      this.cursors.right.isDown ||
      this.cursors.up.isDown ||
      this.cursors.down.isDown ||
      this.wasd.A.isDown ||
      this.wasd.D.isDown ||
      this.wasd.W.isDown ||
      this.wasd.S.isDown
    );
  }

  // ---------- затискання [E] ----------

  private hold(
    kind: SpotKind,
    delta: number,
    ms: number,
    onProgress: ((d: number) => void) | null,
    onDone: () => void
  ): void {
    if (this.holdKind !== kind) {
      this.resetHold();
      this.holdKind = kind;
    }
    if (!this.eKey.isDown) {
      this.resetHold(false);
      return;
    }
    this.holdMs += delta;
    onProgress?.(delta);
    const p = this.hero.container;
    const pct = Math.min(1, this.holdMs / ms);
    this.holdBg.setPosition(p.x, p.y - 34).setVisible(true);
    this.holdFill
      .setPosition(p.x - 19, p.y - 34)
      .setSize(38 * pct, 4)
      .setVisible(true);
    if (this.holdMs >= ms) {
      this.resetHold();
      onDone();
    }
  }

  private resetHold(clearKind = true): void {
    this.holdMs = 0;
    if (clearKind) this.holdKind = null;
    this.holdBg.setVisible(false);
    this.holdFill.setVisible(false);
    this.egg.setVisible(false);
    this.pan.x = this.panBaseX;
  }

  // ---------- плита ----------

  private cook(delta: number): void {
    sfx('sizzle', 180);
    this.egg.setVisible(true);
    this.pan.x = this.panBaseX + Math.sin(this.time.now * 0.05) * 2; // сковорідка підстрибує
    this.egg.x = this.pan.x;
    this.steamCd -= delta;
    if (this.steamCd <= 0) {
      steamPuff(this, this.pan.x, this.pan.y - 6);
      this.steamCd = 220;
    }
  }

  // ---------- сон ----------

  private startSleep(): void {
    this.sleeping = true;
    this.moveTarget = null;
    this.targetMarker.setVisible(false);
    const body = this.hero.container.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    body.enable = false;
    this.hero.container.setPosition(this.bedPos.x, this.bedPos.y).setAngle(-90);
    this.hero.shadow.setVisible(false);
    this.hero.eyeL.setVisible(false);
    this.hero.eyeR.setVisible(false);
    this.bridge.setTimeScale(SLEEP_TIME_SCALE);
    this.tweens.add({ targets: this.sleepShade, alpha: 0.45, duration: 600 });
    this.bridge.onHintChange(
      `Сон… час летить ×${SLEEP_TIME_SCALE}. Будь-яка стрілка або WASD — прокинутись`
    );
  }

  private updateSleep(delta: number, fireD: number): void {
    this.zzzCd -= delta;
    if (this.zzzCd <= 0) {
      zzz(this, this.bedPos.x + 6, this.bedPos.y - 14);
      this.zzzCd = 650;
    }
    if (fireD <= WAKE_FIRE_CELLS) this.wake(true);
    else if (this.anyMoveKey()) this.wake(false);
  }

  private wake(alarm: boolean): void {
    this.sleeping = false;
    this.bridge.setTimeScale(1);
    this.hero.container.setAngle(0).setPosition(this.wakePos.x, this.wakePos.y);
    (this.hero.container.body as Phaser.Physics.Arcade.Body).enable = true;
    this.hero.shadow.setVisible(true);
    this.hero.eyeL.setVisible(true);
    this.hero.eyeR.setVisible(true);
    this.tweens.add({ targets: this.sleepShade, alpha: 0, duration: 300 });
    if (alarm) {
      this.cameras.main.shake(250, 0.006);
      this.pulseAlarm();
      floatText(this, this.wakePos.x, this.wakePos.y - 40, 'Прокинься! Вогонь біля маєтку!', '#ff6a4a');
      this.bridge.onHintChange('Сирена! Вогонь підійшов до маєтку — до ноутбука або на двір!');
    }
  }

  private pulseAlarm(): void {
    playAlarm(4000);
    this.alarmOverlay.setVisible(true);
    this.tweens.add({
      targets: this.alarmOverlay,
      alpha: { from: 0.14, to: 0.02 },
      duration: 650,
      yoyo: true,
      repeat: 5,
      onComplete: () => this.alarmOverlay.setVisible(false),
    });
  }

  // ---------- позначки «?» над питаннями ----------

  private createDecisionMarkers(): void {
    for (const spot of this.spots) {
      if (spot.kind !== 'decision' || !spot.decision) continue;
      const { x, y } = spot.pos;

      // Коло на підлозі: сюди треба стати
      const ring = this.add
        .circle(x, y + 10, 14, 0xe2b86b, 0.12)
        .setStrokeStyle(1.5, 0xe2b86b, 0.8)
        .setDepth(955);
      this.tweens.add({
        targets: ring,
        scale: { from: 0.85, to: 1.15 },
        alpha: { from: 1, to: 0.45 },
        duration: 700,
        yoyo: true,
        repeat: -1,
      });

      // Знак «?», що підстрибує над місцем
      const badge = this.add
        .container(x, y - 26, [
          this.add.circle(0, 0, 9, 0xe2b86b).setStrokeStyle(1.5, 0x18220f),
          this.add
            .text(0, 0, '?', {
              fontFamily: FONT_MONO,
              fontSize: '13px',
              fontStyle: 'bold',
              color: '#18220f',
            })
            .setOrigin(0.5),
        ])
        .setDepth(956);
      this.tweens.add({
        targets: badge,
        y: y - 32,
        duration: 600,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      });

      this.decisionMarkers.set(spot.decision, [ring, badge]);
    }
    this.syncDecisionMarkers();
  }

  /** Ховає «?» там, де гравець уже відповів. */
  private syncDecisionMarkers(): void {
    this.decisionMarkers.forEach((objs, id) => {
      if (!this.bridge.isDecisionDone(id)) return;
      objs.forEach((o) => o.destroy());
      this.decisionMarkers.delete(id);
    });
  }

  private decisionsLeft(): number {
    return this.spots.filter(
      (s) => s.kind === 'decision' && s.decision && !this.bridge.isDecisionDone(s.decision)
    ).length;
  }

  // ---------- дрібниці ----------

  private blink(delta: number): void {
    if (this.sleeping) return;
    this.blinkCd -= delta;
    if (this.blinkCd > 0) return;
    this.blinkCd = 2500 + Math.random() * 2000;
    this.hero.eyeL.setScale(1, 0.2);
    this.hero.eyeR.setScale(1, 0.2);
    this.time.delayedCall(120, () => {
      this.hero.eyeL.setScale(1, 1);
      this.hero.eyeR.setScale(1, 1);
    });
  }
}
