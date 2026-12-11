/**
 * Жива пожежа на фоні головного екрана.
 * Маленький клітинний автомат (як у грі, тільки простіший): ліс горить,
 * вітер жене вогонь на схід, згарище з часом заростає знову.
 * Мишка «поливає» ліс: мокрі клітинки не займаються, і вогонь їх обходить.
 */

const CELL = 14; // розмір клітинки в CSS-пікселях
const STEP_MS = 110; // як часто рахуємо наступний крок

const FOREST = 0;
const BURNING = 1;
const BURNED = 2;
const WET = 3;

export class HomeFire {
  private ctx: CanvasRenderingContext2D;
  private cols = 0;
  private rows = 0;
  private state = new Uint8Array(0);
  private timer = new Uint16Array(0); // скільки ще горить / сохне / заростає
  private shade = new Uint8Array(0); // відтінок дерева, щоб ліс не був однотонним
  private next = new Uint8Array(0);
  private dpr = 1;
  private rafId = 0;
  private lastStep = 0;
  private pointer: { x: number; y: number } | null = null;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private canvas: HTMLCanvasElement,
    private isVisible: () => boolean
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', this.resize);
    canvas.parentElement?.addEventListener('pointermove', this.onPointer);
    canvas.parentElement?.addEventListener('pointerleave', () => (this.pointer = null));
    this.rafId = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
  }

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * this.dpr));
    this.cols = Math.ceil(rect.width / CELL);
    this.rows = Math.ceil(rect.height / CELL);
    const n = this.cols * this.rows;
    this.state = new Uint8Array(n);
    this.timer = new Uint16Array(n);
    this.next = new Uint8Array(n);
    this.shade = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.shade[i] = Math.floor(Math.random() * 4);
    // Старт: фронт уже пройшов третину екрана — видно і вогонь, і згарище, і ліс
    const front = Math.floor(this.cols * 0.32);
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const i = y * this.cols + x;
        const edge = front + Math.round(Math.sin(y / 3) * 3 + Math.random() * 2);
        if (x < edge - 2) {
          this.state[i] = BURNED;
          this.timer[i] = 200 + Math.floor(Math.random() * 400);
        } else if (x <= edge) {
          this.state[i] = BURNING;
          this.timer[i] = 2 + Math.floor(Math.random() * 4);
        }
      }
    }
    this.draw(performance.now());
  };

  private onPointer = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer = { x: (e.clientX - rect.left) / CELL, y: (e.clientY - rect.top) / CELL };
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    if (!this.isVisible()) return; // гра запущена — фон не рахуємо
    if (!this.reducedMotion && now - this.lastStep >= STEP_MS) {
      this.lastStep = now;
      this.water();
      this.step();
    }
    this.draw(now);
  };

  /** Мишка поливає коло радіусом ~3 клітинки. */
  private water(): void {
    if (!this.pointer) return;
    const { x: px, y: py } = this.pointer;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy > 9) continue;
        const x = Math.floor(px + dx);
        const y = Math.floor(py + dy);
        if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) continue;
        const i = y * this.cols + x;
        if (this.state[i] === BURNED) continue; // згарище не поливаємо
        this.state[i] = WET;
        this.timer[i] = 60;
      }
    }
  }

  private step(): void {
    const { cols, rows, state, timer, next } = this;
    next.set(state);
    let burning = 0;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const s = state[i];
        if (s === BURNING) {
          burning++;
          if (--timer[i] === 0) {
            next[i] = BURNED;
            timer[i] = 260 + Math.floor(Math.random() * 500); // скільки кроків до відновлення
          }
        } else if (s === BURNED) {
          if (--timer[i] === 0) next[i] = FOREST; // ліс виріс знову
        } else if (s === WET) {
          if (--timer[i] === 0) next[i] = FOREST; // висохло
        } else {
          // Вітер дме на схід: сусід зліва підпалює найчастіше
          let p = 0;
          if (x > 0 && state[i - 1] === BURNING) p += 0.55;
          if (x < cols - 1 && state[i + 1] === BURNING) p += 0.04;
          if (y > 0 && state[i - cols] === BURNING) p += 0.16;
          if (y < rows - 1 && state[i + cols] === BURNING) p += 0.16;
          if (p > 0 && Math.random() < p) {
            next[i] = BURNING;
            timer[i] = 3 + Math.floor(Math.random() * 4);
          }
        }
      }
    }
    state.set(next);

    // Якщо пожежа майже згасла — нова блискавка на заході, щоб фон не завмирав
    if (burning < rows * 0.3) {
      const y = Math.floor(Math.random() * rows);
      const x = Math.floor(Math.random() * Math.max(1, cols * 0.25));
      const i = y * cols + x;
      if (state[i] === FOREST) {
        state[i] = BURNING;
        timer[i] = 5;
      }
    }
  }

  private draw(now: number): void {
    const { ctx, cols, rows, state, shade, dpr } = this;
    const c = CELL * dpr;
    const pad = Math.max(1, Math.round(dpr));
    ctx.fillStyle = '#0b110d';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const trees = ['#16301f', '#1b3a25', '#1f422b', '#245032'];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const s = state[i];
        const px = x * c;
        const py = y * c;
        if (s === FOREST) {
          ctx.fillStyle = trees[shade[i]];
          ctx.fillRect(px + pad, py + pad, c - pad * 2, c - pad * 2);
        } else if (s === BURNING) {
          // Мерехтіння: кожна клітинка у своєму ритмі
          const f = Math.sin(now * 0.02 + i * 1.7);
          ctx.fillStyle = f > 0.35 ? '#ffd166' : f > -0.3 ? '#ff7a1f' : '#e4572e';
          ctx.fillRect(px, py, c, c);
        } else if (s === BURNED) {
          ctx.fillStyle = '#17130f';
          ctx.fillRect(px + pad, py + pad, c - pad * 2, c - pad * 2);
          if (this.timer[i] > 600 && (i * 7) % 11 === 0) {
            ctx.fillStyle = '#7a2e12'; // жаринка, що ще тліє
            ctx.fillRect(px + c * 0.4, py + c * 0.4, c * 0.2, c * 0.2);
          }
        } else {
          ctx.fillStyle = '#1e6f9f';
          ctx.fillRect(px + pad, py + pad, c - pad * 2, c - pad * 2);
        }
      }
    }
  }
}
