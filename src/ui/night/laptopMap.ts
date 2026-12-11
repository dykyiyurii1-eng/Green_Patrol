import { CanvasRenderer } from '../renderer';
import type { SimulationGrid } from '../../simulation';
import { PlaneLayer } from './planeLayer';

export type LaptopTool = 'plane' | 'bulldozer' | 'sprinkler';

export interface LaptopMapOptions {
  /** Елемент у вікні ноутбука, куди вставити карту (йому потрібна висота, напр. 420px). */
  host: HTMLElement;
  getGrid: () => SimulationGrid;
  getTool: () => LaptopTool;
  /** Чи можна зараз відправити літак (є вильоти, немає перезарядки). */
  canSendPlane: () => boolean;
  /** Виконати дію на сітці. Для літака викликається вже після прильоту. */
  onAction: (tool: LaptopTool, x: number, y: number) => void;
  /** Де зараз герой (клітинка), щоб показати «ти тут». */
  getHero?: () => { x: number; y: number } | null;
  isRaining?: () => boolean;
  /** Повідомлення для гравця (наприклад, «Літак ще заправляється»). */
  onMessage?: (text: string) => void;
  /** Клітинка, на яку одразу наблизити карту (маєток). */
  focusCell?: { x: number; y: number };
  /** Вітер для стрілки в кутку карти. */
  getWind?: () => { speed: number; directionDeg: number };
}

/** Наша ізометрична карта, зменшена у вікно ноутбука, + анімації літаків. */
export class LaptopMap {
  private canvas: HTMLCanvasElement;
  private renderer: CanvasRenderer;
  private planes: PlaneLayer;
  private rafId = 0;
  private focused = false;
  private windEl: HTMLElement;

  constructor(private opts: LaptopMapOptions) {
    const { host } = opts;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

    this.canvas = document.createElement('canvas');
    host.appendChild(this.canvas);
    this.renderer = new CanvasRenderer(this.canvas); // сам вписує карту в розмір вікна
    this.planes = new PlaneLayer(host, this.renderer);

    // Компас вітру поверх карти: стрілка показує, куди жене вогонь
    this.windEl = document.createElement('div');
    this.windEl.className = 'night-map-wind';
    host.appendChild(this.windEl);

    this.canvas.addEventListener('click', this.onClick);
    this.loop(performance.now());
  }

  private onClick = (e: MouseEvent): void => {
    if (this.renderer.wasDragged) return; // це було перетягування карти, не клік
    const cell = this.renderer.screenToCell(e.clientX, e.clientY);
    if (!cell) return;
    const tool = this.opts.getTool();

    if (tool === 'plane') {
      if (this.planes.busy) {
        this.opts.onMessage?.('Літак ще в повітрі');
        return;
      }
      if (!this.opts.canSendPlane()) {
        this.opts.onMessage?.('Літак заправляється або вильоти закінчились');
        return;
      }
      this.planes.send(cell.x, cell.y, () => this.opts.onAction('plane', cell.x, cell.y));
      return;
    }
    this.opts.onAction(tool, cell.x, cell.y);
  };

  private loop = (now: number): void => {
    this.renderer.raining = this.opts.isRaining?.() ?? false;
    this.renderer.render(this.opts.getGrid(), false);
    this.focusOnce();
    this.planes.draw(now, this.opts.getHero?.() ?? null);
    this.drawWind();
    this.rafId = requestAnimationFrame(this.loop);
  };

  /** Перший кадр: карта вписана у вікно — наближаємо до маєтку, щоб було видно деталі. */
  private focusOnce(): void {
    if (this.focused || !this.opts.focusCell) return;
    const p = this.renderer.cellToCanvas(this.opts.focusCell.x, this.opts.focusCell.y);
    if (!p) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2) return;
    this.focused = true;
    // Зумимо в точку між центром вікна і маєтком: маєток ближче до центру
    const cx = rect.left + (p.x + rect.width / 2) / 2;
    const cy = rect.top + (p.y + rect.height / 2) / 2;
    this.renderer.zoomBy(1.8, cx, cy);
  }

  private drawWind(): void {
    const w = this.opts.getWind?.();
    if (!w) return;
    // Вітер у клітинках сітки (90° = на схід = +x), як у step.ts
    const rad = ((w.directionDeg - 90) * Math.PI) / 180;
    const gx = Math.cos(rad);
    const gy = Math.sin(rad);
    // Ізометрія: +x іде вправо-вниз, +y — вліво-вниз (тайл удвічі ширший, ніж високий)
    const sx = gx - gy;
    const sy = (gx + gy) * 0.5;
    const isoDeg = Math.round((Math.atan2(sx, -sy) * 180) / Math.PI);
    const text = `ВІТЕР ${w.speed.toFixed(1)} м/с`;
    if (this.windEl.dataset.v !== `${isoDeg}|${text}`) {
      this.windEl.dataset.v = `${isoDeg}|${text}`;
      this.windEl.innerHTML = `<span class="night-map-wind-arrow" style="transform: rotate(${isoDeg}deg)">↑</span><span>${text}</span>`;
    }
  }

  /** Викликати, коли ноутбук закривають. */
  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('click', this.onClick);
    this.renderer.dispose();
    this.opts.host.innerHTML = '';
  }
}
