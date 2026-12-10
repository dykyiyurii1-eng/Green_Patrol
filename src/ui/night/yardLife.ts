import Phaser from 'phaser';
import { CellState } from '../../simulation';
import type { SimulationGrid } from '../../simulation';
import { FONT_MONO } from '../theme';

const T = 48;

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  life: number;
  max: number;
  color: number;
  size: number;
}

interface Chicken {
  c: Phaser.GameObjects.Container;
  head: Phaser.GameObjects.Rectangle[];
  headY: number[];
  tx: number;
  ty: number;
  pause: number;
  alive: boolean;
}

interface Firefly {
  x: number;
  y: number;
  phase: number;
}

export interface YardLifeOptions {
  /** Центр двору (пікселі світу) */
  home: { x: number; y: number };
  worldW: number;
  worldH: number;
  /** Глибина частинок — над нічною темрявою */
  depthTop: number;
  chickens?: number;
}

/**
 * Життя у дворі: кури (тікають від вогню, гинуть у полум'ї), пес (ходить за героєм
 * і гавкає, коли вогонь близько), світлячки вночі, бризки води, земля, тріски.
 * Логіку пожежі не змінює — лише малює.
 */
export class YardLife {
  private bits: Bit[] = [];
  private bitG: Phaser.GameObjects.Graphics;
  private flyG: Phaser.GameObjects.Graphics;
  private flies: Firefly[] = [];
  private chickens: Chicken[] = [];
  private dog: Phaser.GameObjects.Container;
  private dogTail: Phaser.GameObjects.Rectangle;
  private bark: Phaser.GameObjects.Text;
  private barkCd = 0;
  private fires: { x: number; y: number }[] = [];
  private time = 0;

  constructor(
    private scene: Phaser.Scene,
    private opts: YardLifeOptions
  ) {
    this.bitG = scene.add.graphics().setDepth(opts.depthTop);
    this.flyG = scene.add.graphics().setDepth(opts.depthTop).setBlendMode(Phaser.BlendModes.ADD);

    const { home } = opts;
    for (let i = 0; i < (opts.chickens ?? 4); i++) {
      this.chickens.push(
        this.makeChicken(home.x + (Math.random() - 0.5) * T * 3, home.y + Math.random() * T)
      );
    }

    // Пес
    const fur = 0x8a5a32;
    const line = 0x2a1a10;
    this.dogTail = scene.add.rectangle(-11, -2, 3, 9, fur).setOrigin(0.5, 1);
    this.dog = scene.add.container(home.x + T, home.y + T, [
      this.dogTail,
      scene.add.rectangle(-6, 7, 3, 5, line),
      scene.add.rectangle(6, 7, 3, 5, line),
      scene.add.rectangle(0, 0, 20, 10, fur).setStrokeStyle(1, line),
      scene.add.rectangle(12, -5, 10, 9, fur).setStrokeStyle(1, line),
      scene.add.rectangle(10, -10, 4, 5, 0x5a3a20),
      scene.add.rectangle(17, -4, 2, 2, 0x111111),
    ]);
    this.bark = scene.add
      .text(0, 0, 'Гав!', {
        fontFamily: FONT_MONO,
        fontSize: '11px',
        color: '#f5c451',
        fontStyle: 'bold',
        stroke: '#121614',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(opts.depthTop + 1)
      .setAlpha(0);

    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = T * (3 + Math.random() * 6);
      this.flies.push({
        x: Phaser.Math.Clamp(home.x + Math.cos(a) * r, 0, opts.worldW),
        y: Phaser.Math.Clamp(home.y + Math.sin(a) * r, 0, opts.worldH),
        phase: Math.random() * 10,
      });
    }
  }

  update(delta: number, grid: SimulationGrid, hero: { x: number; y: number }, light: number): void {
    this.time += delta;
    const dt = delta / 1000;

    this.fires.length = 0;
    for (let i = 0; i < grid.size; i++) {
      if (grid.state[i] === CellState.BURNING) {
        this.fires.push({ x: (i % grid.width) * T + T / 2, y: Math.floor(i / grid.width) * T + T / 2 });
      }
    }

    this.updateChickens(dt, grid);
    this.updateDog(delta, hero);
    this.updateBits(dt);
    this.drawFlies(light);
  }

  destroy(): void {
    this.bitG.destroy();
    this.flyG.destroy();
    this.chickens.forEach((ch) => {
      if (ch.alive) ch.c.destroy();
    });
    this.dog.destroy();
    this.bark.destroy();
  }

  // ---------- ефекти дій (викликає WorldScene) ----------

  dust(x: number, y: number): void {
    for (let k = 0; k < 2; k++) {
      this.push(x, y, (Math.random() - 0.5) * 40, -10 - Math.random() * 10, 40, 0.4, 0xb59a72, 2);
    }
  }

  /** Струмінь зі шланга: викликати щокадру, поки тримаєш [E]. */
  sprayWater(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const t = 0.32;
    const g = 420;
    for (let k = 0; k < 3; k++) {
      this.push(
        from.x + (Math.random() - 0.5) * 3,
        from.y - 6,
        (to.x - from.x) / t + (Math.random() - 0.5) * 20,
        (to.y - from.y) / t - 0.5 * g * t + (Math.random() - 0.5) * 20,
        g,
        t,
        Math.random() < 0.5 ? 0x7fc4ec : 0xbfe6fb,
        2
      );
    }
  }

  splash(x: number, y: number): void {
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 60;
      this.push(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 60, 300, 0.5, 0xbfe6fb, 2);
    }
  }

  digBurst(x: number, y: number, n = 8): void {
    for (let k = 0; k < n; k++) {
      this.push(
        x,
        y,
        (Math.random() - 0.5) * 120,
        -60 - Math.random() * 60,
        400,
        0.6,
        k % 2 ? 0x6e5236 : 0x8a6a48,
        3
      );
    }
  }

  chips(x: number, y: number): void {
    for (let k = 0; k < 3; k++) {
      this.push(x, y, (Math.random() - 0.5) * 80, -50 - Math.random() * 40, 350, 0.5, 0xb07a42, 3);
    }
  }

  wellSplash(x: number, y: number): void {
    for (let k = 0; k < 3; k++) {
      this.push(x + (Math.random() - 0.5) * 10, y, (Math.random() - 0.5) * 20, -80, 300, 0.4, 0x7fc4ec, 2);
    }
  }

  // ---------- кури ----------

  private makeChicken(x: number, y: number): Chicken {
    const s = this.scene;
    const line = 0x2a2623;
    const head = [
      s.add.rectangle(7, -5, 7, 7, 0xf2efe6).setStrokeStyle(1, line),
      s.add.rectangle(7, -9, 4, 2, 0xd23b2a),
      s.add.rectangle(11, -4, 3, 2, 0xe0a030),
    ];
    const c = s.add.container(x, y, [
      s.add.rectangle(0, 6, 6, 3, 0xe0a030),
      s.add.rectangle(0, 0, 14, 10, 0xf2efe6).setStrokeStyle(1, line),
      s.add.rectangle(-2, 1, 6, 5, 0xd9d3c4),
      ...head,
    ]);
    c.setDepth(y);
    return { c, head, headY: head.map((h) => h.y), tx: x, ty: y, pause: Math.random() * 2, alive: true };
  }

  private updateChickens(dt: number, grid: SimulationGrid): void {
    const { home, worldW, worldH } = this.opts;
    for (const ch of this.chickens) {
      if (!ch.alive) continue;
      const { c } = ch;

      if (this.burningAt(grid, c.x, c.y)) {
        ch.alive = false;
        this.feathers(c.x, c.y);
        c.destroy();
        continue;
      }

      const f = this.nearestFire(c.x, c.y);
      let speed = 34;
      if (f && f.d < 4 * T) {
        // Паніка: біжить геть від вогню
        const l = f.d || 1;
        ch.tx = c.x + ((c.x - f.x) / l) * T * 2;
        ch.ty = c.y + ((c.y - f.y) / l) * T * 2;
        ch.pause = 0;
        speed = 120;
      } else if (ch.pause > 0) {
        // Клює зерно
        ch.pause -= dt;
        const bob = Math.abs(Math.sin(this.time * 0.012 + c.x)) * 3;
        ch.head.forEach((h, i) => (h.y = ch.headY[i] + bob));
        continue;
      }

      const dx = ch.tx - c.x;
      const dy = ch.ty - c.y;
      const d = Math.hypot(dx, dy);
      if (d < 4) {
        ch.pause = 0.8 + Math.random() * 2;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * T * 2.5;
        ch.tx = home.x + Math.cos(a) * r;
        ch.ty = home.y + Math.sin(a) * r * 0.6;
        continue;
      }
      c.x = Phaser.Math.Clamp(c.x + (dx / d) * speed * dt, 8, worldW - 8);
      c.y = Phaser.Math.Clamp(c.y + (dy / d) * speed * dt, 8, worldH - 8);
      c.scaleX = dx < 0 ? -1 : 1;
      c.setDepth(c.y);
      ch.head.forEach((h, i) => (h.y = ch.headY[i]));
    }
  }

  private feathers(x: number, y: number): void {
    for (let k = 0; k < 10; k++) {
      this.push(x, y, (Math.random() - 0.5) * 80, -40 - Math.random() * 30, 30, 1.2, 0xf2efe6, 3);
    }
  }

  // ---------- пес ----------

  private updateDog(delta: number, hero: { x: number; y: number }): void {
    const dt = delta / 1000;
    const d = this.dog;
    const tx = hero.x - 34;
    const ty = hero.y + 16;
    const dist = Phaser.Math.Distance.Between(d.x, d.y, tx, ty);
    if (dist > 10) {
      const sp = Math.min(260, dist * 3.2);
      d.x += ((tx - d.x) / dist) * sp * dt;
      d.y += ((ty - d.y) / dist) * sp * dt;
      d.scaleX = tx < d.x ? -1 : 1;
    }
    this.dogTail.angle = Math.sin(this.time * 0.03) * 35;
    d.setDepth(d.y);

    // Гавкає, коли відчуває вогонь
    this.barkCd -= delta;
    const f = this.nearestFire(d.x, d.y);
    if (f && f.d < 6 * T && this.barkCd <= 0) {
      this.barkCd = 2600;
      this.bark.setPosition(d.x, d.y - 22).setAlpha(1);
      this.scene.tweens.add({ targets: this.bark, y: d.y - 36, alpha: 0, duration: 900 });
    }
  }

  // ---------- частинки ----------

  private push(
    x: number,
    y: number,
    vx: number,
    vy: number,
    g: number,
    max: number,
    color: number,
    size: number
  ): void {
    if (this.bits.length > 400) return;
    this.bits.push({ x, y, vx, vy, g, life: 0, max, color, size });
  }

  private updateBits(dt: number): void {
    const g = this.bitG;
    g.clear();
    for (const b of this.bits) {
      b.life += dt;
      b.vy += b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      g.fillStyle(b.color, Math.max(0, 1 - b.life / b.max));
      g.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size);
    }
    this.bits = this.bits.filter((b) => b.life < b.max);
  }

  private drawFlies(light: number): void {
    const g = this.flyG;
    g.clear();
    if (light >= 0.3) return;
    for (const f of this.flies) {
      const near = this.nearestFire(f.x, f.y);
      if (near && near.d < 5 * T) continue; // від диму світлячки ховаються
      const x = f.x + Math.sin(this.time * 0.0007 + f.phase) * 18;
      const y = f.y + Math.cos(this.time * 0.0009 + f.phase * 1.3) * 12;
      const a = 0.5 + 0.5 * Math.sin(this.time * 0.005 + f.phase * 2);
      g.fillStyle(0xe8f58a, a * 0.25);
      g.fillCircle(x, y, 5);
      g.fillStyle(0xf6ffb0, a);
      g.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  // ---------- допоміжне ----------

  private nearestFire(x: number, y: number): { x: number; y: number; d: number } | null {
    let best: { x: number; y: number; d: number } | null = null;
    for (const f of this.fires) {
      const d = Math.hypot(f.x - x, f.y - y);
      if (!best || d < best.d) best = { x: f.x, y: f.y, d };
    }
    return best;
  }

  private burningAt(grid: SimulationGrid, x: number, y: number): boolean {
    const cx = Math.floor(x / T);
    const cy = Math.floor(y / T);
    return grid.inBounds(cx, cy) && grid.state[grid.getIndex(cx, cy)] === CellState.BURNING;
  }
}
