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
}

/** Наша ізометрична карта, зменшена у вікно ноутбука, + анімації літаків. */
export class LaptopMap {
  private canvas: HTMLCanvasElement;
  private renderer: CanvasRenderer;
  private planes: PlaneLayer;
  private rafId = 0;

  constructor(private opts: LaptopMapOptions) {
    const { host } = opts;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

    this.canvas = document.createElement('canvas');
    host.appendChild(this.canvas);
    this.renderer = new CanvasRenderer(this.canvas); // сам вписує карту в розмір вікна
    this.planes = new PlaneLayer(host, this.renderer);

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
    this.planes.draw(now, this.opts.getHero?.() ?? null);
    this.rafId = requestAnimationFrame(this.loop);
  };

  /** Викликати, коли ноутбук закривають. */
  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('click', this.onClick);
    this.renderer.dispose();
    this.opts.host.innerHTML = '';
  }
}
