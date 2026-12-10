import type { CanvasRenderer } from '../renderer';
import { color } from '../theme';

// Скільки триває політ: до точки скиду і весь проліт (мс)
const FLY_IN_MS = 1300;
const TOTAL_MS = 2400;
const SPLASH_MS = 700;
// Напрям польоту на екрані (зліва-згори вправо-вниз)
const DIR = normalize({ x: 1, y: 0.35 });

interface Flight {
  cellX: number;
  cellY: number;
  start: number;
  dropped: boolean;
  onDrop: () => void;
}

function normalize(v: { x: number; y: number }): { x: number; y: number } {
  const len = Math.hypot(v.x, v.y);
  return { x: v.x / len, y: v.y / len };
}

/**
 * Прозорий шар поверх ізометричної карти: малює літак, його тінь,
 * завісу води і бризки. Сама вода падає на сітку в момент onDrop.
 */
export class PlaneLayer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private flights: Flight[] = [];
  private splashes: { cellX: number; cellY: number; start: number }[] = [];
  private dpr = 1;

  constructor(
    host: HTMLElement,
    private renderer: CanvasRenderer
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
  }

  get busy(): boolean {
    return this.flights.length > 0;
  }

  /** Відправити літак у клітинку. onDrop спрацює, коли він над ціллю. */
  send(cellX: number, cellY: number, onDrop: () => void): void {
    this.flights.push({ cellX, cellY, start: performance.now(), dropped: false, onDrop });
  }

  draw(now: number, hero: { x: number; y: number } | null): void {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width * this.dpr);
    const h = Math.round(rect.height * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    if (hero) this.drawHeroMarker(hero, now);

    // Бризки після скиду
    this.splashes = this.splashes.filter((s) => now - s.start < SPLASH_MS);
    for (const s of this.splashes) this.drawSplash(s, (now - s.start) / SPLASH_MS);

    // Літаки
    const span = Math.max(rect.width, rect.height) * 0.9;
    this.flights = this.flights.filter((f) => now - f.start < TOTAL_MS);
    for (const f of this.flights) {
      const target = this.renderer.cellToCanvas(f.cellX, f.cellY);
      if (!target) continue;
      const t = now - f.start;

      if (!f.dropped && t >= FLY_IN_MS) {
        f.dropped = true;
        f.onDrop();
        this.splashes.push({ cellX: f.cellX, cellY: f.cellY, start: now });
      }

      // До цілі — підлітає, після — відлітає далі тим самим курсом
      const k = t < FLY_IN_MS ? t / FLY_IN_MS - 1 : (t - FLY_IN_MS) / (TOTAL_MS - FLY_IN_MS);
      const px = target.x + DIR.x * span * k;
      const py = target.y + DIR.y * span * k - 46; // літак вище за землю

      // Завіса води: від 250 мс до скиду і 350 мс після
      if (t > FLY_IN_MS - 250 && t < FLY_IN_MS + 350) this.drawCurtain(px, py, target.y);

      // Тінь на землі
      ctx.save();
      ctx.translate(px + 10, py + 46);
      ctx.rotate(Math.atan2(DIR.y, DIR.x));
      ctx.globalAlpha = 0.25;
      this.planePath(color('ink'), null);
      ctx.restore();

      // Сам літак, ледь погойдується
      ctx.save();
      ctx.translate(px, py + Math.sin(t / 90) * 1.5);
      ctx.rotate(Math.atan2(DIR.y, DIR.x));
      this.planePath(color('ochre'), color('ink'));
      ctx.restore();
    }
  }

  private planePath(fill: string, stroke: string | null): void {
    const ctx = this.ctx;
    const shape = (): void => {
      ctx.beginPath();
      // фюзеляж
      ctx.moveTo(22, 0);
      ctx.quadraticCurveTo(20, -4, 10, -4);
      ctx.lineTo(-16, -3);
      ctx.lineTo(-22, -1);
      ctx.lineTo(-22, 1);
      ctx.lineTo(-16, 3);
      ctx.lineTo(10, 4);
      ctx.quadraticCurveTo(20, 4, 22, 0);
      // крила
      ctx.moveTo(6, -4);
      ctx.lineTo(-2, -24);
      ctx.lineTo(-8, -24);
      ctx.lineTo(-5, -4);
      ctx.moveTo(6, 4);
      ctx.lineTo(-2, 24);
      ctx.lineTo(-8, 24);
      ctx.lineTo(-5, 4);
      // хвіст
      ctx.moveTo(-15, -3);
      ctx.lineTo(-20, -10);
      ctx.lineTo(-23, -10);
      ctx.lineTo(-21, -2);
      ctx.moveTo(-15, 3);
      ctx.lineTo(-20, 10);
      ctx.lineTo(-23, 10);
      ctx.lineTo(-21, 2);
    };
    shape();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  private drawCurtain(px: number, py: number, groundY: number): void {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(30, 155, 224, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const ox = (i - 7) * 3 + Math.sin(performance.now() / 60 + i) * 2;
      const len = 10 + ((i * 37) % 18);
      const y0 = py + 8 + ((performance.now() / 4 + i * 23) % Math.max(10, groundY - py));
      ctx.moveTo(px + ox, y0);
      ctx.lineTo(px + ox - 2, y0 + len);
    }
    ctx.stroke();
  }

  private drawSplash(s: { cellX: number; cellY: number }, p: number): void {
    const c = this.renderer.cellToCanvas(s.cellX, s.cellY);
    const edge = this.renderer.cellToCanvas(s.cellX + 2, s.cellY - 2);
    if (!c) return;
    // dropWater накриває ромб радіусом 2 — бризки того ж розміру
    const r = edge ? Math.abs(edge.x - c.x) : 60;
    const ctx = this.ctx;
    for (let ring = 0; ring < 2; ring++) {
      const q = Math.min(1, p * 1.2 - ring * 0.2);
      if (q <= 0) continue;
      ctx.strokeStyle = `rgba(150, 215, 250, ${(1 - q) * 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, r * q, r * q * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawHeroMarker(hero: { x: number; y: number }, now: number): void {
    const p = this.renderer.cellToCanvas(hero.x, hero.y);
    if (!p) return;
    const ctx = this.ctx;
    const pulse = 6 + Math.sin(now / 250) * 2;
    ctx.fillStyle = color('lime');
    ctx.strokeStyle = color('ink');
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
