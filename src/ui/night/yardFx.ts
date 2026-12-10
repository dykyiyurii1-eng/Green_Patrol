import Phaser from 'phaser';
import { CellState, TerrainType } from '../../simulation';
import type { SimulationGrid, EnvironmentState } from '../../simulation';
import { color, FONT_MONO } from '../theme';

// Палітра полум'я — як у renderer.ts (ілюстрація, тому hex)
const FLAME_OUT = 0xe8412c;
const FLAME_MID = 0xff9800;
const FLAME_CORE = 0xfff59d;
const GLOW_OUT = 0xff6a1a;
const GLOW_IN = 0xffd27a;

const MAX_EMBERS = 220;
const MAX_SMOKE = 90;
const MAX_BIRDS = 30;
const SMOULDER_MS = 25000; // скільки згарище ще тліє вуглинками

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
}

interface Bird {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  phase: number;
}

export interface YardFxOptions {
  /** Розмір клітинки у пікселях (у дворі 48) */
  tile: number;
  /** Світові координати лівого верхнього кута клітинки (0,0) */
  originX?: number;
  originY?: number;
  /** Глибина шару вогню. Має бути ВИЩЕ за нічне затемнення, щоб вогонь світив у темряві */
  depth?: number;
}

/**
 * Жива пожежа у дворі: піксельне полум'я, світіння, іскри за вітром, дим,
 * тліюче згарище, птахи, що злітають з лісу, жар біля героя і стрілка
 * до вогню, коли його не видно на екрані. Логіку пожежі не змінює — лише малює.
 */
export class YardFx {
  private tile: number;
  private ox: number;
  private oy: number;

  private burnedG: Phaser.GameObjects.Graphics;
  private glowG: Phaser.GameObjects.Graphics;
  private flameG: Phaser.GameObjects.Graphics;
  private emberG: Phaser.GameObjects.Graphics;
  private smokeG: Phaser.GameObjects.Graphics;
  private birdG: Phaser.GameObjects.Graphics;
  private screenG: Phaser.GameObjects.Graphics;
  private hint: Phaser.GameObjects.Text;

  private embers: Particle[] = [];
  private smoke: Particle[] = [];
  private birds: Bird[] = [];
  private prevState: Uint8Array | null = null;
  private burnedAt = new Map<number, number>();
  private burning: number[] = [];

  private time = 0;
  private emberAcc = 0;
  private smokeAcc = 0;
  private shakeCooldown = 0;

  constructor(
    private scene: Phaser.Scene,
    opts: YardFxOptions
  ) {
    this.tile = opts.tile;
    this.ox = opts.originX ?? 0;
    this.oy = opts.originY ?? 0;
    const d = opts.depth ?? 5000;

    this.burnedG = scene.add.graphics().setDepth(d);
    this.glowG = scene.add.graphics().setDepth(d + 1).setBlendMode(Phaser.BlendModes.ADD);
    this.flameG = scene.add.graphics().setDepth(d + 2);
    this.emberG = scene.add.graphics().setDepth(d + 3).setBlendMode(Phaser.BlendModes.ADD);
    this.smokeG = scene.add.graphics().setDepth(d + 4);
    this.birdG = scene.add.graphics().setDepth(d + 5);
    this.screenG = scene.add.graphics().setDepth(d + 50).setScrollFactor(0);
    this.hint = scene.add
      .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: '11px', color: color('paper') })
      .setDepth(d + 51)
      .setScrollFactor(0)
      .setOrigin(0.5)
      .setVisible(false);
  }

  /** Викликати в update() сцени щокадру. hero — світові координати героя. */
  update(grid: SimulationGrid, env: EnvironmentState, hero: { x: number; y: number }, deltaMs: number): void {
    this.time += deltaMs;
    const dt = deltaMs / 1000;
    this.shakeCooldown -= deltaMs;

    this.trackChanges(grid);

    // Вітер: 0° = північ (вгору), 90° = схід (вправо) — як у step.ts
    const rad = (env.windDirectionDeg * Math.PI) / 180;
    const windPx = 10 + env.windSpeed * 6;
    const wind = { x: Math.sin(rad) * windPx, y: -Math.cos(rad) * windPx };

    this.spawn(dt, wind);
    this.stepParticles(dt);

    const view = this.scene.cameras.main.worldView;
    const m = this.tile * 2;
    const inView = (x: number, y: number): boolean =>
      x > view.x - m && x < view.right + m && y > view.y - m && y < view.bottom + m;

    this.drawBurned(grid, inView);
    this.drawFire(inView);
    this.drawParticles();
    this.drawBirds();
    this.drawHeat(grid, hero, view);
  }

  destroy(): void {
    [this.burnedG, this.glowG, this.flameG, this.emberG, this.smokeG, this.birdG, this.screenG].forEach((g) =>
      g.destroy()
    );
    this.hint.destroy();
  }

  // ---------- стан сітки ----------

  private cx(i: number, grid: SimulationGrid): number {
    return this.ox + (i % grid.width) * this.tile + this.tile / 2;
  }

  private cy(i: number, grid: SimulationGrid): number {
    return this.oy + Math.floor(i / grid.width) * this.tile + this.tile / 2;
  }

  private trackChanges(grid: SimulationGrid): void {
    this.burning.length = 0;
    const prev = this.prevState;
    for (let i = 0; i < grid.size; i++) {
      const s = grid.state[i];
      if (s === CellState.BURNING) {
        this.burning.push(i);
        // Ліс щойно спалахнув — птахи злітають
        if (
          prev &&
          prev[i] !== CellState.BURNING &&
          grid.terrain[i] === TerrainType.FOREST &&
          Math.random() < 0.3
        ) {
          this.spawnBirds(this.cx(i, grid), this.cy(i, grid));
        }
      }
      if (s === CellState.BURNED && prev && prev[i] !== CellState.BURNED) {
        this.burnedAt.set(i, this.time);
      }
    }
    if (!prev || prev.length !== grid.size) this.prevState = new Uint8Array(grid.state);
    else prev.set(grid.state);

    for (const [i, at] of this.burnedAt) {
      if (this.time - at > SMOULDER_MS) this.burnedAt.delete(i);
    }
    // для іскор потрібні координати
    this.gridRef = grid;
  }

  private gridRef: SimulationGrid | null = null;

  // ---------- частинки ----------

  private spawn(dt: number, wind: { x: number; y: number }): void {
    const grid = this.gridRef;
    if (!grid || this.burning.length === 0) return;

    this.emberAcc += dt * 1000;
    while (this.emberAcc > 35) {
      this.emberAcc -= 35;
      if (this.embers.length >= MAX_EMBERS) break;
      const i = this.burning[(Math.random() * this.burning.length) | 0];
      const k = 0.6 + Math.random() * 0.8;
      this.embers.push({
        x: this.cx(i, grid) + (Math.random() - 0.5) * this.tile * 0.6,
        y: this.cy(i, grid) - this.tile * 0.2,
        vx: wind.x * k + (Math.random() - 0.5) * 30,
        vy: wind.y * k - (30 + Math.random() * 40),
        life: 0,
        max: 1.2 + Math.random(),
        size: Math.random() < 0.3 ? 3 : 2,
      });
    }

    this.smokeAcc += dt * 1000;
    while (this.smokeAcc > 110) {
      this.smokeAcc -= 110;
      if (this.smoke.length >= MAX_SMOKE) break;
      const i = this.burning[(Math.random() * this.burning.length) | 0];
      this.smoke.push({
        x: this.cx(i, grid),
        y: this.cy(i, grid) - this.tile * 0.4,
        vx: wind.x * 0.7 + (Math.random() - 0.5) * 10,
        vy: wind.y * 0.7 - 14,
        life: 0,
        max: 3 + Math.random() * 2,
        size: 10 + Math.random() * 6,
      });
    }
  }

  private stepParticles(dt: number): void {
    const step = (list: Particle[], grow: number): Particle[] => {
      for (const p of list) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.size += grow * dt;
      }
      return list.filter((p) => p.life < p.max);
    };
    this.embers = step(this.embers, 0);
    this.smoke = step(this.smoke, 9);

    for (const b of this.birds) {
      b.life += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.phase += dt * 14;
    }
    this.birds = this.birds.filter((b) => b.life < 3.5);
  }

  private spawnBirds(x: number, y: number): void {
    const n = 3 + ((Math.random() * 3) | 0);
    const base = Math.random() * Math.PI * 2;
    for (let k = 0; k < n && this.birds.length < MAX_BIRDS; k++) {
      const a = base + (Math.random() - 0.5) * 0.8;
      const sp = 90 + Math.random() * 60;
      this.birds.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: 0, phase: Math.random() * 6 });
    }
  }

  // ---------- малювання ----------

  private drawBurned(grid: SimulationGrid, inView: (x: number, y: number) => boolean): void {
    const g = this.burnedG;
    g.clear();
    for (const [i, at] of this.burnedAt) {
      const x = this.cx(i, grid);
      const y = this.cy(i, grid);
      if (!inView(x, y)) continue;
      const fade = 1 - (this.time - at) / SMOULDER_MS;
      for (let k = 0; k < 4; k++) {
        const fl = 0.5 + 0.5 * Math.sin(this.time * 0.006 + i * 3.1 + k * 1.7);
        g.fillStyle(k % 2 ? FLAME_MID : FLAME_OUT, fade * fl * 0.9);
        const px = x + (((i * 7 + k * 13) % 9) - 4) * 4;
        const py = y + (((i * 5 + k * 11) % 7) - 3) * 4;
        g.fillRect(Math.round(px / 2) * 2, Math.round(py / 2) * 2, 4, 4);
      }
    }
  }

  private drawFire(inView: (x: number, y: number) => boolean): void {
    const grid = this.gridRef;
    const glow = this.glowG;
    const fl = this.flameG;
    glow.clear();
    fl.clear();
    if (!grid) return;
    const T = this.tile;

    for (const i of this.burning) {
      const x = this.cx(i, grid);
      const y = this.cy(i, grid);
      if (!inView(x, y)) continue;
      const flick = 0.85 + 0.15 * Math.sin(this.time * 0.02 + i);

      // Світло навколо — працює і в темряві (ADD)
      glow.fillStyle(GLOW_OUT, 0.08);
      glow.fillCircle(x, y, T * 2.2 * flick);
      glow.fillStyle(GLOW_OUT, 0.12);
      glow.fillCircle(x, y, T * 1.3 * flick);
      glow.fillStyle(GLOW_IN, 0.14);
      glow.fillCircle(x, y, T * 0.6 * flick);

      // Три язики піксельного полум'я
      const base = y + T * 0.35;
      for (let k = 0; k < 3; k++) {
        const ox = x + (k - 1) * T * 0.26;
        const h = T * (0.55 + 0.4 * Math.abs(Math.sin(this.time * 0.011 + i * 1.7 + k * 2.1)));
        this.tongue(fl, ox, base, T * 0.3, h, FLAME_OUT);
        this.tongue(fl, ox, base, T * 0.2, h * 0.7, FLAME_MID);
        this.tongue(fl, ox, base, T * 0.1, h * 0.4, FLAME_CORE);
      }
    }
  }

  /** Язик полум'я зі смужок по 4 px — звужується догори, вигляд піксель-арту. */
  private tongue(g: Phaser.GameObjects.Graphics, cx: number, baseY: number, w: number, h: number, col: number): void {
    g.fillStyle(col, 1);
    for (let yy = 0; yy < h; yy += 4) {
      const k = 1 - yy / h;
      const ww = Math.max(4, Math.round((w * k) / 4) * 4);
      g.fillRect(Math.round(cx - ww / 2), Math.round(baseY - yy - 4), ww, 4);
    }
  }

  private drawParticles(): void {
    const e = this.emberG;
    e.clear();
    for (const p of this.embers) {
      const a = 1 - p.life / p.max;
      e.fillStyle(Math.random() < 0.5 ? FLAME_MID : FLAME_CORE, a);
      e.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    const s = this.smokeG;
    s.clear();
    for (const p of this.smoke) {
      const a = 0.32 * (1 - p.life / p.max);
      s.fillStyle(0x2a2623, a);
      s.fillCircle(p.x, p.y, p.size);
    }
  }

  private drawBirds(): void {
    const g = this.birdG;
    g.clear();
    g.lineStyle(2, 0x111111, 0.9);
    for (const b of this.birds) {
      const flap = Math.sin(b.phase) * 4;
      g.beginPath();
      g.moveTo(b.x - 6, b.y - flap);
      g.lineTo(b.x, b.y);
      g.lineTo(b.x + 6, b.y - flap);
      g.strokePath();
    }
  }

  private drawHeat(grid: SimulationGrid, hero: { x: number; y: number }, view: Phaser.Geom.Rectangle): void {
    const g = this.screenG;
    g.clear();
    this.hint.setVisible(false);
    if (this.burning.length === 0) return;

    // Найближча клітинка у вогні
    let best = -1;
    let bestD = Infinity;
    for (const i of this.burning) {
      const d = Math.hypot(this.cx(i, grid) - hero.x, this.cy(i, grid) - hero.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const dist = bestD / this.tile;
    const cam = this.scene.cameras.main;

    // Червоний жар по краях екрана, коли вогонь близько
    if (dist < 3.5) {
      const a = ((3.5 - dist) / 3.5) * 0.4;
      const w = cam.width;
      const h = cam.height;
      for (let k = 0; k < 3; k++) {
        const t = 18 + k * 22;
        g.fillStyle(FLAME_OUT, a / (k + 1));
        g.fillRect(0, 0, w, t);
        g.fillRect(0, h - t, w, t);
        g.fillRect(0, 0, t, h);
        g.fillRect(w - t, 0, t, h);
      }
    }
    // Тремтіння екрана впритул до полум'я
    if (dist < 1.6 && this.shakeCooldown <= 0) {
      cam.shake(140, 0.004);
      this.shakeCooldown = 420;
    }

    // Стрілка до вогню, якщо його не видно
    const fx = this.cx(best, grid);
    const fy = this.cy(best, grid);
    const visible = fx > view.x && fx < view.right && fy > view.y && fy < view.bottom;
    if (!visible) {
      const ang = Math.atan2(fy - (view.y + view.height / 2), fx - (view.x + view.width / 2));
      const mx = cam.width / 2;
      const my = cam.height / 2;
      const r = Math.min(mx, my) - 34;
      const ax = mx + Math.cos(ang) * r;
      const ay = my + Math.sin(ang) * r;
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 0.008);
      g.fillStyle(FLAME_OUT, pulse);
      g.fillTriangle(
        ax + Math.cos(ang) * 12,
        ay + Math.sin(ang) * 12,
        ax + Math.cos(ang + 2.5) * 10,
        ay + Math.sin(ang + 2.5) * 10,
        ax + Math.cos(ang - 2.5) * 10,
        ay + Math.sin(ang - 2.5) * 10
      );
      this.hint
        .setText(`ВОГОНЬ · ${Math.round(dist)} кл.`)
        .setPosition(ax - Math.cos(ang) * 30, ay - Math.sin(ang) * 22)
        .setVisible(true);
    }
  }
}