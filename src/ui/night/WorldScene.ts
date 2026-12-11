import Phaser from 'phaser';
import { CellState, TerrainType } from '../../simulation';
import type { NightActionResult } from '../../simulation/night';
import {
  ESTATE_BARN,
  ESTATE_MAIN_HOUSE,
  ESTATE_WELL,
  ESTATE_WOODPILE,
  ESTATE_YARD_ENTRY,
} from '../../content/night';
import { HeroRig, ensureWalkTextures, createHeroRig, updateHeroRig } from '../walk/walkTypes';
import { FONT_MONO } from '../theme';
import type { NightSceneBridge } from './NightHouseScene';
import { YardFx } from './yardFx';
import { YardLife } from './yardLife';
import { floatText } from './houseLife';
import { sfx } from './sfx';

// Шари глибини: усе, що має світити вночі, — вище за темряву
const DEPTH_DARK = 5000;
const DEPTH_FX = 5010;
const DEPTH_LIFE = 5030;
const DEPTH_UI = 5040;

/** Тайли двору, яких бракувало: ліс із травою під деревом, згарище лісу, мокрий берег, смуга. */
function ensureYardTextures(scene: Phaser.Scene, T: number): void {
  if (scene.textures.exists('yard-forest')) return;
  const make = (key: string, draw: (ctx: CanvasRenderingContext2D) => void): void => {
    const c = document.createElement('canvas');
    c.width = T;
    c.height = T;
    draw(c.getContext('2d')!);
    scene.textures.addCanvas(key, c);
  };

  make('yard-forest', (ctx) => {
    ctx.fillStyle = '#4f7f3a';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#5e8f45';
    ctx.fillRect(6, 40, 4, 3);
    ctx.fillRect(36, 8, 3, 4);
    ctx.fillStyle = 'rgba(20, 34, 26, 0.55)';
    ctx.beginPath();
    ctx.ellipse(24, 42, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3523';
    ctx.fillRect(21, 30, 6, 12);
    ctx.fillStyle = '#1f422e';
    ctx.beginPath();
    ctx.moveTo(24, 6);
    ctx.lineTo(6, 34);
    ctx.lineTo(42, 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2d5e42';
    ctx.beginPath();
    ctx.moveTo(24, 2);
    ctx.lineTo(10, 24);
    ctx.lineTo(38, 24);
    ctx.closePath();
    ctx.fill();
  });

  make('yard-burnt-forest', (ctx) => {
    ctx.fillStyle = '#1e1d1c';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#2e2b29';
    ctx.fillRect(8, 12, 12, 3);
    ctx.fillRect(26, 34, 14, 3);
    ctx.fillStyle = '#0d0c0b';
    ctx.fillRect(21, 18, 6, 24);
    ctx.fillRect(15, 24, 6, 3);
    ctx.fillRect(27, 28, 7, 3);
  });

  make('yard-wet', (ctx) => {
    ctx.fillStyle = '#4a3a2c';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#5a4836';
    ctx.fillRect(4, 6, 14, 4);
    ctx.fillRect(26, 30, 16, 4);
    ctx.fillStyle = '#3d6f8f';
    ctx.fillRect(10, 20, 12, 5);
    ctx.fillRect(30, 10, 8, 4);
    ctx.fillRect(16, 38, 10, 4);
  });

  make('yard-firebreak', (ctx) => {
    ctx.fillStyle = '#8a6a48';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#6e5236';
    for (let y = 4; y < T; y += 10) ctx.fillRect(0, y, T, 4);
    ctx.fillStyle = '#a07e58';
    ctx.fillRect(6, 2, 4, 2);
    ctx.fillRect(30, 24, 5, 2);
  });
}

/**
 * Двір і ліс маєтку з тієї самої сітки session.grid (1 клітинка = 48 px).
 * Вогонь, дим, іскри — YardFx; кури, пес, світлячки, бризки — YardLife.
 */
export class WorldScene extends Phaser.Scene {
  private bridge: NightSceneBridge;
  private readonly TILE = 48;

  private tileSprites: Phaser.GameObjects.Image[] = [];
  private objectSprites: Array<Phaser.GameObjects.Image | null> = [];
  private mainHouseIdx = new Set<number>();
  private mainHouseImg!: Phaser.GameObjects.Image;
  private houseCenter!: Phaser.Math.Vector2;
  private waterIdx: number[] = [];
  private waterFrame = 0;
  private lastTerrain = new Uint8Array(0);
  private lastState = new Uint8Array(0);
  private lastWet = new Uint8Array(0);

  private hero!: HeroRig;
  private doorZonePos!: Phaser.Math.Vector2;
  private woodLabel!: Phaser.GameObjects.Text;
  private moveTarget: Phaser.Math.Vector2 | null = null;
  private targetMarker!: Phaser.GameObjects.Arc;

  private darknessCanvas!: HTMLCanvasElement;
  private darknessCtx!: CanvasRenderingContext2D;
  private darknessTex!: Phaser.Textures.CanvasTexture;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private eKey!: Phaser.Input.Keyboard.Key;
  private qKey!: Phaser.Input.Keyboard.Key;
  private activeYardTool: 'hose' | 'shovel' = 'hose';
  private hoseIcon: Phaser.GameObjects.Rectangle[] = [];
  private shovelIcon: Phaser.GameObjects.Rectangle[] = [];
  private facing = { dx: -1, dy: 0 };
  private holdProgressMs = 0;
  private holdBarBg!: Phaser.GameObjects.Rectangle;
  private holdBarFill!: Phaser.GameObjects.Rectangle;
  private unsubTick?: () => void;
  private switching = false;

  private fx!: YardFx;
  private life!: YardLife;
  private dustCd = 0;
  private actionFxCd = 0;
  private houseLookCd = 0;
  private lastHp = 100;
  private hpDamageAcc = 0;
  private hpTextCd = 0;

  constructor(bridge: NightSceneBridge) {
    super('world');
    this.bridge = bridge;
  }

  create(): void {
    const T = this.TILE;
    ensureWalkTextures(this, T);
    ensureYardTextures(this, T);
    this.switching = false;
    this.holdProgressMs = 0;
    const { session } = this.bridge;
    session.heroLocation = 'yard';

    const { width: cols, height: rows, size } = session.grid;
    const worldW = cols * T;
    const worldH = rows * T;
    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBounds(0, 0, worldW, worldH);

    this.mainHouseIdx = new Set(ESTATE_MAIN_HOUSE.map((c) => c.y * cols + c.x));
    this.tileSprites = new Array(size);
    this.objectSprites = new Array(size).fill(null);
    this.lastTerrain = new Uint8Array(size);
    this.lastState = new Uint8Array(size);
    this.lastWet = new Uint8Array(size);
    this.waterIdx = [];

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        this.tileSprites[idx] = this.add
          .image(x * T + T / 2, y * T + T / 2, 'tile-grass')
          .setDepth(1);
        this.drawCell(idx, true);
        if (session.grid.terrain[idx] === TerrainType.WATER) this.waterIdx.push(idx);
      }
    }

    // Вода хлюпає (дві текстури по черзі)
    this.time.addEvent({
      delay: 520,
      loop: true,
      callback: () => {
        this.waterFrame ^= 1;
        const g = this.bridge.session.grid;
        for (const i of this.waterIdx) {
          if (g.terrain[i] === TerrainType.WATER && g.state[i] === CellState.UNBURNED) {
            this.tileSprites[i].setTexture(`tile-water-${this.waterFrame}`);
          }
        }
      },
    });

    // Головна хата — одна велика будівля замість чотирьох маленьких
    const xs = ESTATE_MAIN_HOUSE.map((c) => c.x);
    const ys = ESTATE_MAIN_HOUSE.map((c) => c.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);
    const w = (maxX - minX + 1) * T + 16;
    this.houseCenter = new Phaser.Math.Vector2(((minX + maxX + 1) / 2) * T, (maxY + 1) * T);
    this.mainHouseImg = this.add
      .image(this.houseCenter.x, this.houseCenter.y + 6, 'building-farmhouse')
      .setOrigin(0.5, 1)
      .setDisplaySize(w, w * (112 / 144))
      .setDepth(this.houseCenter.y + 6);

    const label = (x: number, y: number, text: string, textColor: string): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: FONT_MONO,
          fontSize: '9px',
          color: textColor,
          backgroundColor: '#18220f',
          padding: { x: 3, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(DEPTH_UI);

    const entryX = ESTATE_YARD_ENTRY.x * T + T / 2;
    const entryY = ESTATE_YARD_ENTRY.y * T + T / 2;
    this.doorZonePos = new Phaser.Math.Vector2(entryX, entryY);
    label(entryX, entryY + 18, 'У ХАТУ [E]', '#b8f035');
    label(ESTATE_WELL.x * T + 24, ESTATE_WELL.y * T + 6, 'КРИНИЦЯ', '#e2e8f0');
    this.woodLabel = label(
      ESTATE_WOODPILE.x * T + 24,
      ESTATE_WOODPILE.y * T + 6,
      session.woodpileMoved ? 'ДРОВА ВІДНЕСЕНО' : 'ДРОВА',
      '#e2b86b'
    );

    this.targetMarker = this.add
      .circle(0, 0, 8, 0xb8f035, 0.25)
      .setStrokeStyle(1.5, 0xb8f035)
      .setVisible(false)
      .setDepth(10);

    const startX = session.heroCell.x * T + T / 2;
    const startY = session.heroCell.y * T + T / 2;
    this.hero = createHeroRig(this, startX, startY);

    // Інструмент у руці героя
    this.hoseIcon = [
      this.add.rectangle(13, 6, 3, 12, 0x2f6e93),
      this.add.rectangle(13, -1, 5, 3, 0x9aa3a8),
    ];
    this.shovelIcon = [
      this.add.rectangle(13, 2, 3, 16, 0x8a6646),
      this.add.rectangle(13, 11, 8, 7, 0xa8b0b8).setStrokeStyle(1, 0x121614),
    ];
    this.hero.container.add([...this.hoseIcon, ...this.shovelIcon]);
    this.updateToolIcon();

    this.cameras.main.startFollow(this.hero.container, true, 0.14, 0.14);

    // Хата, сарай і криниця тверді: крізь них не пройти
    const solids = this.physics.add.staticGroup();
    for (const c of [...ESTATE_MAIN_HOUSE, ...ESTATE_BARN, ESTATE_WELL]) {
      const r = this.add.rectangle(c.x * T + T / 2, c.y * T + T / 2, T - 6, T - 6);
      this.physics.add.existing(r, true);
      solids.add(r);
    }
    this.physics.add.collider(this.hero.container, solids, () => {
      this.moveTarget = null;
      this.targetMarker.setVisible(false);
    });

    this.unsubTick = session.onGridTick(() => {
      if (!this.scene.isActive('world')) return;
      for (let i = 0; i < size; i++) this.drawCell(i, false);
    });

    // Темрява ночі
    const viewW = this.cameras.main.width;
    const viewH = this.cameras.main.height;
    const texKey = 'night-darkness-overlay';
    if (this.textures.exists(texKey)) this.textures.remove(texKey);
    this.darknessTex = this.textures.createCanvas(texKey, viewW, viewH)!;
    this.darknessCanvas = this.darknessTex.getSourceImage() as HTMLCanvasElement;
    this.darknessCtx = this.darknessCanvas.getContext('2d')!;
    this.add.image(0, 0, texKey).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH_DARK);

    this.holdBarBg = this.add
      .rectangle(startX, startY - 34, 40, 6, 0x18220f, 0.9)
      .setStrokeStyle(1, 0xb8f035)
      .setVisible(false)
      .setDepth(DEPTH_UI);
    this.holdBarFill = this.add
      .rectangle(startX - 19, startY - 34, 0, 4, 0xb8f035, 1)
      .setOrigin(0, 0.5)
      .setVisible(false)
      .setDepth(DEPTH_UI + 1);

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys('W,A,S,D') as WorldScene['wasd'];
    this.eKey = kb.addKey('E');
    this.qKey = kb.addKey('Q');

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown() || this.switching || this.bridge.isModalOpen()) return;
      this.moveTarget = new Phaser.Math.Vector2(pointer.worldX, pointer.worldY);
      this.targetMarker.setPosition(pointer.worldX, pointer.worldY).setVisible(true);
    });

    this.fx = new YardFx(this, { tile: T, depth: DEPTH_FX });
    this.life = new YardLife(this, {
      home: { x: this.houseCenter.x, y: this.houseCenter.y + T },
      worldW,
      worldH,
      depthTop: DEPTH_LIFE,
      chickens: 5,
    });
    this.lastHp = session.heroHp;

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubTick?.();
      this.fx.destroy();
      this.life.destroy();
    });

    this.bridge.onHintChange(
      'Двір маєтку. [Q] — шланг/лопата, затисни [E] — дія. Тримайся подалі від жару!'
    );
  }

  // ---------- клітинки ----------

  private groundKey(t: number, st: number): string {
    if (st === CellState.BURNED) {
      return t === TerrainType.FOREST || t === TerrainType.BUSHES ? 'yard-burnt-forest' : 'tile-ash';
    }
    switch (t) {
      case TerrainType.FOREST:
        return 'yard-forest';
      case TerrainType.BUSHES:
        return 'tile-scrub';
      case TerrainType.WATER:
        return `tile-water-${this.waterFrame}`;
      case TerrainType.ROAD:
        return 'tile-path';
      case TerrainType.FIREBREAK:
        return 'yard-firebreak';
      case TerrainType.WET_GROUND:
        return 'yard-wet';
      default:
        return 'tile-grass'; // трава, а під хатами — двір
    }
  }

  private drawCell(idx: number, force: boolean): void {
    const T = this.TILE;
    const { grid } = this.bridge.session;
    const t = grid.terrain[idx];
    const st = grid.state[idx];
    const wet = grid.wetTicks[idx] > 0 ? 1 : 0;
    if (
      !force &&
      this.lastTerrain[idx] === t &&
      this.lastState[idx] === st &&
      this.lastWet[idx] === wet
    ) {
      return;
    }
    this.lastTerrain[idx] = t;
    this.lastState[idx] = st;
    this.lastWet[idx] = wet;

    const img = this.tileSprites[idx];
    img.setTexture(this.groundKey(t, st));
    if (st === CellState.BURNING) img.setTint(0x8a4a2a); // земля під полум'ям розжарена
    else if (wet && st === CellState.UNBURNED && t !== TerrainType.WATER) img.setTint(0x8fb4cc);
    else img.clearTint();

    // Інші будівлі (сарай) — окремим об'єктом поверх трави
    if (t === TerrainType.HOUSES && !this.mainHouseIdx.has(idx)) {
      let obj = this.objectSprites[idx];
      if (!obj) {
        const c = grid.getCoords(idx);
        obj = this.add.image(c.x * T + T / 2, c.y * T + T / 2, 'tile-house').setDepth(c.y * T + T);
        this.objectSprites[idx] = obj;
      }
      if (st === CellState.BURNED) obj.setTint(0x2a2522);
      else if (st === CellState.BURNING) obj.setTint(0xb0603a);
      else obj.clearTint();
    }
  }

  // ---------- ніч ----------

  private updateNightOverlay(): void {
    const cam = this.cameras.main;
    const w = this.darknessCanvas.width;
    const h = this.darknessCanvas.height;
    const ctx = this.darknessCtx;
    const a = Math.max(0.08, (1 - this.bridge.session.lightLevel) * 0.78);

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgba(6, 12, 24, ${a.toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';

    const cut = (wx: number, wy: number, r: number): void => {
      const sx = wx - cam.scrollX;
      const sy = wy - cam.scrollY;
      if (sx < -r || sy < -r || sx > w + r || sy > h + r) return;
      const grad = ctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    };

    cut(this.hero.container.x, this.hero.container.y, 130);
    cut(this.houseCenter.x, this.houseCenter.y - 30, 120); // вікна хати світять
    const { grid } = this.bridge.session;
    for (let i = 0; i < grid.size; i++) {
      if (grid.state[i] === CellState.BURNING) {
        const c = grid.getCoords(i);
        cut(c.x * this.TILE + 24, c.y * this.TILE + 24, 110);
      }
    }
    this.darknessTex.refresh();
  }

  private updateHouseLook(delta: number): void {
    this.houseLookCd -= delta;
    if (this.houseLookCd > 0) return;
    this.houseLookCd = 250;
    const alive = this.bridge.session.countMainHouseAlive();
    const k = alive / ESTATE_MAIN_HOUSE.length;
    if (k >= 1) {
      this.mainHouseImg.clearTint();
      return;
    }
    // Що більше секцій згоріло, то темніша хата
    const lerp = (from: number, to: number): number => Math.round(to + (from - to) * k);
    this.mainHouseImg.setTint(
      Phaser.Display.Color.GetColor(lerp(255, 58), lerp(255, 42), lerp(255, 34))
    );
  }

  private updateHpFeedback(delta: number): void {
    const hp = this.bridge.session.heroHp;
    if (hp < this.lastHp) this.hpDamageAcc += this.lastHp - hp;
    this.lastHp = hp;
    this.hpTextCd -= delta;
    if (this.hpTextCd <= 0 && this.hpDamageAcc >= 1) {
      const p = this.hero.container;
      floatText(this, p.x, p.y - 36, `-${Math.round(this.hpDamageAcc)}`, '#ff6a4a', DEPTH_UI);
      sfx('hurt', 900);
      this.hpDamageAcc = 0;
      this.hpTextCd = 450;
    }
  }

  private updateToolIcon(): void {
    const hose = this.activeYardTool === 'hose';
    this.hoseIcon.forEach((r) => r.setVisible(hose));
    this.shovelIcon.forEach((r) => r.setVisible(!hose));
  }

  /** Показує причину, якщо дія не вдалася (бак порожній, тут не можна копати...). */
  private report(res: NightActionResult): boolean {
    if (!res.ok && res.message) {
      const p = this.hero.container;
      floatText(this, p.x, p.y - 44, res.message, '#f5c451', DEPTH_UI);
    }
    return res.ok;
  }

  // ---------- кадр ----------

  update(time: number, delta: number): void {
    const T = this.TILE;
    const { session } = this.bridge;
    const player = this.hero.container;
    const body = player.body as Phaser.Physics.Arcade.Body;

    this.updateNightOverlay();
    this.fx.update(session.grid, session.env, player, delta);
    this.life.update(delta, session.grid, player, session.lightLevel);
    this.updateHouseLook(delta);
    this.updateHpFeedback(delta);
    this.updateFireCrackle();

    if (this.switching || this.bridge.isModalOpen()) {
      body.setVelocity(0, 0);
      return;
    }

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
    body.setVelocity(vx, vy);
    if (vx !== 0 || vy !== 0) {
      body.velocity.normalize().scale(200);
      this.dustCd -= delta;
      if (this.dustCd <= 0) {
        this.life.dust(player.x, player.y + 18);
        this.dustCd = 140;
      }
      this.facing = {
        dx: Math.abs(vx) >= Math.abs(vy) ? Math.sign(vx) : 0,
        dy: Math.abs(vy) > Math.abs(vx) ? Math.sign(vy) : 0,
      };
    }
    updateHeroRig(this.hero, vx, vy, delta);

    if (Phaser.Input.Keyboard.JustDown(this.qKey)) {
      this.activeYardTool = this.activeYardTool === 'hose' ? 'shovel' : 'hose';
      this.holdProgressMs = 0;
      this.updateToolIcon();
      floatText(
        this,
        player.x,
        player.y - 44,
        this.activeYardTool === 'hose' ? 'Шланг' : 'Лопата',
        '#b8f035',
        DEPTH_UI
      );
    }

    const maxX = session.grid.width - 1;
    const maxY = session.grid.height - 1;
    const cx = Phaser.Math.Clamp(Math.floor(player.x / T), 0, maxX);
    const cy = Phaser.Math.Clamp(Math.floor(player.y / T), 0, maxY);
    session.heroCell = { x: cx, y: cy };

    const distToDoor = Phaser.Math.Distance.Between(
      player.x,
      player.y,
      this.doorZonePos.x,
      this.doorZonePos.y
    );
    const distToWell = Math.hypot(cx - ESTATE_WELL.x, cy - ESTATE_WELL.y);
    const distToWood = Math.hypot(cx - ESTATE_WOODPILE.x, cy - ESTATE_WOODPILE.y);

    if (distToDoor < T * 1.1) {
      this.handleHoldAction(0, 1, null, () => undefined); // сховати смужку
      this.bridge.onHintChange('[E] Зайти назад у хату (до ноутбука)');
      if (Phaser.Input.Keyboard.JustDown(this.eKey)) {
        sfx('door');
        this.switching = true;
        this.scene.start('house');
      }
      return;
    }

    if (distToWell <= 1.5 && session.hoseWater < session.hoseMax) {
      const wx = ESTATE_WELL.x * T + T / 2;
      const wy = ESTATE_WELL.y * T + T / 2;
      this.bridge.onHintChange('Криниця: затисни [E], щоб набрати воду в бак');
      this.handleHoldAction(
        delta,
        900,
        (d) =>
          this.every(d, 120, () => {
            this.life.wellSplash(wx, wy);
            sfx('well');
          }),
        () => {
          if (session.refillHoseIfNearWell()) {
            floatText(this, player.x, player.y - 40, 'Бак повний', '#7fc4ec', DEPTH_UI);
          }
        }
      );
      return;
    }

    if (distToWood <= 1.5 && !session.woodpileMoved) {
      const wx = ESTATE_WOODPILE.x * T + T / 2;
      const wy = ESTATE_WOODPILE.y * T + T / 2;
      this.bridge.onHintChange('Дрова біля стіни: затисни [E], щоб віднести їх далі від хати');
      this.handleHoldAction(
        delta,
        1500,
        (d) => {
          this.swingArm(time);
          this.every(d, 220, () => {
            this.life.chips(wx, wy);
            sfx('chop');
          });
        },
        () => {
          if (this.report(session.moveWoodpile())) {
            this.woodLabel.setText('ДРОВА ВІДНЕСЕНО');
            this.life.chips(wx, wy);
            this.life.chips(wx, wy);
            floatText(this, player.x, player.y - 40, 'Менше палива біля хати', '#e2b86b', DEPTH_UI);
          }
        }
      );
      return;
    }

    if (this.activeYardTool === 'hose') {
      if (session.hoseWater <= 0) {
        this.handleHoldAction(0, 1, null, () => undefined);
        this.bridge.onHintChange('Бак порожній — набери воду біля криниці');
        return;
      }
      this.bridge.onHintChange(
        `[Q] Шланг · вода ${session.hoseWater}/${session.hoseMax} · затисни [E] — гасити вогонь або змочити траву перед собою`
      );
      // Струмінь летить на 2 клітинки вперед
      const far = {
        x: player.x + this.facing.dx * T * 2,
        y: player.y + this.facing.dy * T * 2,
      };
      this.handleHoldAction(
        delta,
        450,
        () => {
          sfx('spray', 110);
          this.life.sprayWater(
            { x: player.x + this.facing.dx * 12, y: player.y + this.facing.dy * 8 },
            far
          );
        },
        () => {
          const res = session.hoseSpray(cx, cy, this.facing.dx, this.facing.dy);
          if (this.report(res)) {
            for (const c of res.cells) this.life.splash(c.x * T + T / 2, c.y * T + T / 2);
            sfx(res.extinguished > 0 ? 'hiss' : 'splash');
            this.redrawAll();
            floatText(
              this,
              player.x,
              player.y - 44,
              res.extinguished > 0 ? `Погашено: ${res.extinguished}` : 'Мокро — тут не займеться',
              '#7fc4ec',
              DEPTH_UI
            );
          }
        }
      );
    } else {
      this.bridge.onHintChange('[Q] Лопата · затисни [E] — вскопати смугу там, де стоїш');
      this.handleHoldAction(
        delta,
        1800,
        (d) => {
          this.swingArm(time);
          this.every(d, 200, () => {
            this.life.digBurst(player.x, player.y + 16, 4);
            sfx('dig');
          });
        },
        () => {
          if (this.report(session.dig(cx, cy))) {
            this.life.digBurst(player.x, player.y + 16, 12);
            this.redrawAll();
          }
        }
      );
    }
  }

  // ---------- допоміжне ----------

  /** Тріск вогню: що більше полум'я поруч із героєм, то частіше. */
  private updateFireCrackle(): void {
    const { grid, heroCell } = this.bridge.session;
    let near = 0;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = heroCell.x + dx;
        const y = heroCell.y + dy;
        if (grid.inBounds(x, y) && grid.state[grid.getIndex(x, y)] === CellState.BURNING) near++;
      }
    }
    if (near > 0 && Math.random() < Math.min(0.5, near * 0.04)) sfx('crackle', 40);
  }

  private redrawAll(): void {
    for (let i = 0; i < this.bridge.session.grid.size; i++) this.drawCell(i, false);
  }

  private swingArm(time: number): void {
    this.hero.rightArm.angle = Math.sin(time * 0.025) * 50;
  }

  /** Викликати fn не частіше, ніж раз на ms (для частинок під час дії). */
  private every(delta: number, ms: number, fn: () => void): void {
    this.actionFxCd -= delta;
    if (this.actionFxCd <= 0) {
      fn();
      this.actionFxCd = ms;
    }
  }

  private handleHoldAction(
    delta: number,
    durationMs: number,
    onProgress: ((delta: number) => void) | null,
    onComplete: () => void
  ): void {
    const p = this.hero.container;
    if (delta > 0 && this.eKey.isDown) {
      this.holdProgressMs += delta;
      onProgress?.(delta);
      const pct = Math.min(1, this.holdProgressMs / durationMs);
      this.holdBarBg.setPosition(p.x, p.y - 34).setVisible(true);
      this.holdBarFill
        .setPosition(p.x - 19, p.y - 34)
        .setSize(38 * pct, 4)
        .setVisible(true);
      if (this.holdProgressMs >= durationMs) {
        this.holdProgressMs = 0;
        this.holdBarBg.setVisible(false);
        this.holdBarFill.setVisible(false);
        this.hero.rightArm.angle = 0;
        onComplete();
      }
    } else {
      this.holdProgressMs = 0;
      this.holdBarBg.setVisible(false);
      this.holdBarFill.setVisible(false);
      this.hero.rightArm.angle = 0;
    }
  }
}
