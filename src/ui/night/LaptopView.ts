import { CellState, TerrainType, SimulationGrid, EnvironmentState, simulationStep, createMulberry32 } from '../../simulation';
import {
  NightSession,
  BULLDOZER_COST,
  SPRINKLER_COST,
  MS_PER_GAME_HOUR,
} from '../../simulation/night';
import { ESTATE_MAIN_HOUSE, NIGHT_WIND_SCHEDULE } from '../../content/night';
import { LEVEL_1 } from '../../content/levels/level1';
import { CanvasRenderer } from '../renderer';
import { LaptopMap, LaptopTool } from './laptopMap';
import { color } from '../theme';
import { sfx } from './sfx';

type LaptopTab = 'map' | 'forecast' | 'cameras' | 'news' | 'model';
type SandboxBrush = 'ignite' | 'firebreak' | 'forest' | 'water';

const CAMERA_SPOTS = [
  { id: 'cam-n', label: 'Камера 1 · Північний підступ', cx: 23, cy: 9 },
  { id: 'cam-w', label: 'Камера 2 · Західна просіка', cx: 17, cy: 15 },
  { id: 'cam-s', label: 'Камера 3 · Південний сарай', cx: 22, cy: 20 },
  { id: 'cam-e', label: 'Камера 4 · Подвір’я хати', cx: 24, cy: 15 },
] as const;

/**
 * Піксельне вікно ноутбука поверх гри.
 * Вкладки (P1): Карта 30×30, Прогноз погоди, 4 Камери 9×9.
 */
export class LaptopView {
  private root: HTMLElement;
  private session: NightSession;
  private onClose: () => void;

  private activeTab: LaptopTab = 'map';
  private activeTool: LaptopTool = 'plane';
  private laptopMap: LaptopMap | null = null;
  private clockEl!: HTMLElement;
  private budgetEl: HTMLElement | null = null;
  private sortiesEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private isOpen = false;
  private keyHandler: (e: KeyboardEvent) => void;

  // Застосунок «Модель» (вільні експерименти на ізометричному renderer.ts)
  private sandboxGrid = new SimulationGrid(30, 30);
  private sandboxEnv: EnvironmentState = { windSpeed: 6.5, windDirectionDeg: 90, humidity: 38 };
  private sandboxRng = createMulberry32(42);
  private sandboxBrush: SandboxBrush = 'ignite';
  private sandboxRunning = false;
  private sandboxRenderer: CanvasRenderer | null = null;
  private sandboxRafId: number | null = null;

  constructor(root: HTMLElement, session: NightSession, onClose: () => void) {
    this.root = root;
    this.session = session;
    this.onClose = onClose;

    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
        return;
      }
      // На екрані входу можна набирати пароль з клавіатури
      if (!this.session.laptopUnlocked) {
        if (/^[0-9]$/.test(e.key)) this.typeDigit(e.key);
        else if (e.key === 'Backspace') this.eraseDigit();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  get opened(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.pin = '';
    if (this.session.laptopUnlocked) this.renderShell();
    else this.renderLock();
    this.root.classList.remove('hidden');
    this.refresh();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.stopSandboxModel();
    this.root.classList.add('hidden');
    this.onClose();
  }

  destroy(): void {
    this.stopSandboxModel();
    window.removeEventListener('keydown', this.keyHandler);
    this.root.innerHTML = '';
    this.root.classList.add('hidden');
  }

  private stopSandboxModel(): void {
    this.laptopMap?.destroy();
    this.laptopMap = null;
    this.sandboxRunning = false;
    if (this.sandboxRafId !== null) {
      cancelAnimationFrame(this.sandboxRafId);
      this.sandboxRafId = null;
    }
    this.sandboxRenderer?.dispose();
    this.sandboxRenderer = null;
  }

  // ---------- екран входу з паролем ----------

  private pin = '';

  private renderLock(): void {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    this.root.innerHTML = `
      <div class="night-laptop-window night-lock" role="dialog" aria-label="Вхід у ноутбук">
        <div class="night-laptop-bar">
          <span class="night-laptop-title">ТЕРМІНАЛ МАЄТКУ · ВХІД</span>
          <button type="button" id="laptop-close-btn" class="btn btn-secondary">Закрити [Esc]</button>
        </div>
        <div class="night-lock-body">
          <div class="night-lock-screen">
            <p class="night-lock-label">Введіть пароль</p>
            <div class="night-lock-dots" id="lock-dots">
              ${[0, 1, 2, 3].map(() => '<span></span>').join('')}
            </div>
            <p class="night-lock-msg" id="lock-msg">Пароль записаний на жовтому стікері над ноутбуком</p>
          </div>
          <div class="night-lock-pad">
            ${keys
              .map(
                (k) =>
                  `<button type="button" class="night-lock-key ${k === 'ok' ? 'is-ok' : ''}" data-key="${k}">${
                    k === 'del' ? 'Стерти' : k === 'ok' ? 'OK' : k
                  }</button>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#laptop-close-btn')?.addEventListener('click', () => this.close());
    this.root.querySelectorAll<HTMLButtonElement>('.night-lock-key').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.key!;
        if (k === 'del') this.eraseDigit();
        else if (k === 'ok') this.checkPin();
        else this.typeDigit(k);
        btn.blur();
      });
    });
  }

  private typeDigit(d: string): void {
    if (this.pin.length >= 4) return;
    this.pin += d;
    sfx('click');
    this.syncDots();
    if (this.pin.length === 4) window.setTimeout(() => this.checkPin(), 150);
  }

  private eraseDigit(): void {
    this.pin = this.pin.slice(0, -1);
    this.syncDots();
  }

  private syncDots(): void {
    this.root.querySelectorAll('#lock-dots span').forEach((dot, i) => {
      dot.classList.toggle('is-filled', i < this.pin.length);
    });
  }

  private checkPin(): void {
    if (!this.isOpen || this.session.laptopUnlocked) return;
    if (this.pin === this.session.laptopPassword) {
      this.session.laptopUnlocked = true;
      sfx('right');
      this.renderShell();
      this.refresh();
      return;
    }
    sfx('wrong');
    this.pin = '';
    this.syncDots();
    const msg = this.root.querySelector('#lock-msg');
    if (msg) msg.textContent = 'Невірний пароль. Подивись на стікер над ноутбуком і спробуй ще';
    const screen = this.root.querySelector('.night-lock-screen');
    screen?.classList.remove('is-error');
    void (screen as HTMLElement | null)?.offsetWidth; // перезапуск анімації трясіння
    screen?.classList.add('is-error');
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="night-laptop-window" role="dialog" aria-label="Ноутбук керування маєтком">
        <div class="night-laptop-bar">
          <span class="night-laptop-title">ТЕРМІНАЛ МАЄТКУ · ЛОКАЛЬНА МЕРЕЖА</span>
          <div class="night-laptop-meta">
            <span id="laptop-clock" class="night-mono">${this.session.clockText}</span>
            <button type="button" id="laptop-close-btn" class="btn btn-secondary">Закрити [Esc]</button>
          </div>
        </div>

        <div class="night-laptop-tabs">
          <button type="button" class="night-tab ${this.activeTab === 'map' ? 'is-active' : ''}" data-tab="map">Карта 30×30</button>
          <button type="button" class="night-tab ${this.activeTab === 'forecast' ? 'is-active' : ''}" data-tab="forecast">Прогноз</button>
          <button type="button" class="night-tab ${this.activeTab === 'cameras' ? 'is-active' : ''}" data-tab="cameras">Камери</button>
          <button type="button" class="night-tab ${this.activeTab === 'news' ? 'is-active' : ''}" data-tab="news">Новини</button>
          <button type="button" class="night-tab ${this.activeTab === 'model' ? 'is-active' : ''}" data-tab="model">Модель</button>
        </div>

        <div id="laptop-tab-content"></div>
      </div>
    `;

    this.clockEl = this.root.querySelector('#laptop-clock') as HTMLElement;
    this.root.querySelector('#laptop-close-btn')?.addEventListener('click', () => this.close());

    this.root.querySelectorAll<HTMLButtonElement>('.night-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.tab as LaptopTab;
        if (!nextTab || nextTab === this.activeTab) return;
        this.activeTab = nextTab;
        this.root.querySelectorAll('.night-tab').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        this.renderTabBody();
        this.refresh();
      });
    });

    this.renderTabBody();
  }

  private renderTabBody(): void {
    this.stopSandboxModel();
    const content = this.root.querySelector('#laptop-tab-content') as HTMLElement;
    this.budgetEl = null;
    this.sortiesEl = null;
    this.statusEl = null;

    if (this.activeTab === 'map') {
      content.innerHTML = `
        <div class="night-laptop-body">
          <div class="night-laptop-map-wrap">
            <div id="laptop-iso-host" style="width: 420px; height: 420px; max-width: 100%; border: 2px solid var(--color-ink); background: var(--color-ink);"></div>
            <div class="night-map-legend">
              <span>ЛКМ — застосувати</span>
              <span>ПКМ — рухати карту</span>
              <span>Коліщатко — масштаб</span>
            </div>
            <div class="night-map-key">
              <span><i class="k-fire"></i>Вогонь</span>
              <span><i class="k-ash"></i>Згарище</span>
              <span><i class="k-water"></i>Вода / мокре</span>
              <span><i class="k-break"></i>Смуга</span>
              <span><i class="k-hero"></i>Ти</span>
            </div>
          </div>

          <div class="night-laptop-controls">
            <div class="night-stat-line">
              <span>Бюджет оборони:</span>
              <strong id="laptop-budget" class="night-mono">60 / 60 б</strong>
            </div>
            <div class="night-stat-line">
              <span>Пожежна авіація:</span>
              <strong id="laptop-sorties" class="night-mono">5 вильотів</strong>
            </div>

            <div class="night-tool-list">
              <button type="button" id="laptop-tool-plane" class="night-tool-btn ${this.activeTool === 'plane' ? 'is-active' : ''}">
                <strong>Літак із водою</strong>
                <span>Скид ромбом (13 кл.), 1 виліт</span>
              </button>
              <button type="button" id="laptop-tool-bulldozer" class="night-tool-btn ${this.activeTool === 'bulldozer' ? 'is-active' : ''}">
                <strong>Бульдозер (${BULLDOZER_COST} б)</strong>
                <span>Прокласти смугу поза зоною жару</span>
              </button>
              <button type="button" id="laptop-tool-sprinkler" class="night-tool-btn ${this.activeTool === 'sprinkler' ? 'is-active' : ''}">
                <strong>Розпилювач (${SPRINKLER_COST} б)</strong>
                <span>Зменшує шанс займання навколо</span>
              </button>
            </div>

            <div id="laptop-status-msg" class="night-status-msg">
              Клікніть по карті, щоб застосувати обраний інструмент.
            </div>
          </div>
        </div>
      `;

      const mapHost = content.querySelector('#laptop-iso-host') as HTMLElement;
      this.budgetEl = content.querySelector('#laptop-budget');
      this.sortiesEl = content.querySelector('#laptop-sorties');
      this.statusEl = content.querySelector('#laptop-status-msg');

      const bindTool = (id: string, tool: LaptopTool) => {
        content.querySelector(id)?.addEventListener('click', () => {
          this.activeTool = tool;
          content.querySelectorAll('.night-tool-btn').forEach((b) => b.classList.remove('is-active'));
          content.querySelector(id)?.classList.add('is-active');
        });
      };

      bindTool('#laptop-tool-plane', 'plane');
      bindTool('#laptop-tool-bulldozer', 'bulldozer');
      bindTool('#laptop-tool-sprinkler', 'sprinkler');

      this.laptopMap = new LaptopMap({
        host: mapHost,
        getGrid: () => this.session.grid,
        getTool: () => this.activeTool,
        getHero: () => this.session.heroCell,
        focusCell: { x: 23, y: 14 },
        getWind: () => ({
          speed: this.session.env.windSpeed,
          directionDeg: this.session.env.windDirectionDeg,
        }),
        isRaining: () => this.session.rainStarted,
        canSendPlane: () => this.session.sortiesLeft > 0 && this.session.sortieCooldownMs === 0,
        onAction: (t, x, y) => {
          if (!this.statusEl) return;
          const res =
            t === 'plane'
              ? this.session.dropWater(x, y)
              : t === 'bulldozer'
                ? this.session.bulldoze(x, y)
                : this.session.placeSprinkler(x, y);

          if (res.ok) {
            sfx(t === 'plane' ? 'plane' : t === 'bulldozer' ? 'dig' : 'click');
            this.statusEl.textContent = `Застосовано на [${x}, ${y}].`;
            this.statusEl.classList.remove('is-error');
          } else {
            this.statusEl.textContent = res.message || 'Дія недоступна.';
            this.statusEl.classList.add('is-error');
          }
          this.refresh();
        },
        onMessage: (text) => {
          if (!this.statusEl) return;
          this.statusEl.textContent = text;
          this.statusEl.classList.add('is-error');
        },
      });
      return;
    }

    if (this.activeTab === 'forecast') {
      const hoursPassed = this.session.elapsedMs / MS_PER_GAME_HOUR;
      const rainNote = this.session.rainStarted
        ? 'Над маєтком уже пішов ранковий дощ — вологість 78%, вогонь слабшає.'
        : 'Після 04:30 є 45% ймовірність ранкового дощу, що допоможе збити полум’я.';

      content.innerHTML = `
        <div class="night-forecast-panel">
          <div class="night-stat-line">
            <span>Поточний вітер:</span>
            <strong class="night-mono">${this.session.env.windSpeed.toFixed(1)} м/с · ${this.session.env.windDirectionDeg}°</strong>
          </div>
          <div class="night-stat-line">
            <span>Вологість повітря:</span>
            <strong class="night-mono">${this.session.env.humidity}%</strong>
          </div>
          <div class="night-forecast-list">
            ${NIGHT_WIND_SCHEDULE.map((slot) => {
              const active = hoursPassed >= slot.fromHourOffset;
              return `<div class="night-forecast-row ${active ? 'is-active' : ''}">
                <span class="night-mono">${slot.label}</span>
              </div>`;
            }).join('')}
          </div>
          <div class="night-status-msg">${rainNote}</div>
        </div>
      `;
      return;
    }

    // Вкладка «Новини»: факти й джерела Чорнобиля 2020 з level1.ts
    if (this.activeTab === 'news') {
      const cfg = LEVEL_1.level!;
      content.innerHTML = `
        <div class="night-news-panel">
          <h3 class="night-news-title">${LEVEL_1.name}</h3>
          <div class="night-news-pages">
            ${cfg.pages
              .map(
                (p) => `
              <div class="night-news-block">
                <div class="narrative-label">${p.heading}</div>
                <ul class="night-feedback-list">
                  ${p.points.map((pt) => `<li>${pt}</li>`).join('')}
                </ul>
              </div>
            `
              )
              .join('')}
          </div>
          <div class="night-news-sources">
            <div class="narrative-label">Джерела</div>
            <ul class="night-feedback-list">
              ${cfg.sources
                .map(
                  (src) =>
                    `<li><a href="${src.url}" target="_blank" rel="noopener noreferrer">${src.title}</a></li>`
                )
                .join('')}
            </ul>
          </div>
        </div>
      `;
      return;
    }

    // Вкладка «Модель»: вільні експерименти з ізометричним CanvasRenderer
    if (this.activeTab === 'model') {
      content.innerHTML = `
        <div class="night-model-panel">
          <div class="night-model-canvas-wrap">
            <canvas id="laptop-sandbox-canvas" width="460" height="320"></canvas>
          </div>
          <div class="night-laptop-controls">
            <div class="night-model-brushes">
              <button type="button" class="btn btn-secondary night-brush-btn ${this.sandboxBrush === 'ignite' ? 'is-active' : ''}" data-brush="ignite">Вогонь</button>
              <button type="button" class="btn btn-secondary night-brush-btn ${this.sandboxBrush === 'firebreak' ? 'is-active' : ''}" data-brush="firebreak">Смуга</button>
              <button type="button" class="btn btn-secondary night-brush-btn ${this.sandboxBrush === 'forest' ? 'is-active' : ''}" data-brush="forest">Ліс</button>
              <button type="button" class="btn btn-secondary night-brush-btn ${this.sandboxBrush === 'water' ? 'is-active' : ''}" data-brush="water">Вода</button>
            </div>
            <label class="night-slider-row">
              <span>Вітер: <strong id="sb-wind-val">${this.sandboxEnv.windSpeed.toFixed(1)} м/с</strong></span>
              <input id="sb-wind-speed" type="range" min="0" max="20" step="0.5" value="${this.sandboxEnv.windSpeed}" />
            </label>
            <label class="night-slider-row">
              <span>Напрямок: <strong id="sb-dir-val">${this.sandboxEnv.windDirectionDeg}°</strong></span>
              <input id="sb-wind-dir" type="range" min="0" max="355" step="5" value="${this.sandboxEnv.windDirectionDeg}" />
            </label>
            <label class="night-slider-row">
              <span>Вологість: <strong id="sb-hum-val">${this.sandboxEnv.humidity}%</strong></span>
              <input id="sb-humidity" type="range" min="0" max="100" step="1" value="${this.sandboxEnv.humidity}" />
            </label>
            <div class="victory-actions">
              <button type="button" id="sb-play-btn" class="btn btn-primary">Старт</button>
              <button type="button" id="sb-reset-btn" class="btn btn-secondary">Скинути</button>
            </div>
          </div>
        </div>
      `;

      const sbCanvas = content.querySelector('#laptop-sandbox-canvas') as HTMLCanvasElement;
      this.sandboxRenderer = new CanvasRenderer(sbCanvas);

      content.querySelectorAll<HTMLButtonElement>('.night-brush-btn').forEach((b) => {
        b.addEventListener('click', () => {
          this.sandboxBrush = (b.dataset.brush as SandboxBrush) || 'ignite';
          content.querySelectorAll('.night-brush-btn').forEach((x) => x.classList.remove('is-active'));
          b.classList.add('is-active');
        });
      });

      sbCanvas.addEventListener('mousedown', (e: MouseEvent) => {
        if (e.button !== 0 || this.sandboxRenderer?.isPanGesture) return;
        const cell = this.sandboxRenderer?.screenToCell(e.clientX, e.clientY);
        if (!cell || !this.sandboxGrid.inBounds(cell.x, cell.y)) return;
        const idx = this.sandboxGrid.getIndex(cell.x, cell.y);
        if (this.sandboxBrush === 'ignite') {
          if (this.sandboxGrid.terrain[idx] !== TerrainType.WATER) {
            this.sandboxGrid.state[idx] = CellState.BURNING;
            this.sandboxGrid.burnTicks[idx] = 0;
          }
        } else if (this.sandboxBrush === 'firebreak') {
          this.sandboxGrid.terrain[idx] = TerrainType.FIREBREAK;
          this.sandboxGrid.state[idx] = CellState.UNBURNED;
        } else if (this.sandboxBrush === 'forest') {
          this.sandboxGrid.terrain[idx] = TerrainType.FOREST;
          this.sandboxGrid.state[idx] = CellState.UNBURNED;
        } else if (this.sandboxBrush === 'water') {
          this.sandboxGrid.terrain[idx] = TerrainType.WATER;
          this.sandboxGrid.state[idx] = CellState.UNBURNED;
          this.sandboxGrid.generateWetShorelines();
        }
      });

      content.querySelector('#sb-wind-speed')?.addEventListener('input', (e) => {
        const v = parseFloat((e.target as HTMLInputElement).value);
        this.sandboxEnv.windSpeed = v;
        const lbl = content.querySelector('#sb-wind-val');
        if (lbl) lbl.textContent = `${v.toFixed(1)} м/с`;
      });

      content.querySelector('#sb-wind-dir')?.addEventListener('input', (e) => {
        const v = parseFloat((e.target as HTMLInputElement).value);
        this.sandboxEnv.windDirectionDeg = v;
        const lbl = content.querySelector('#sb-dir-val');
        if (lbl) lbl.textContent = `${v}°`;
      });

      content.querySelector('#sb-humidity')?.addEventListener('input', (e) => {
        const v = parseFloat((e.target as HTMLInputElement).value);
        this.sandboxEnv.humidity = v;
        const lbl = content.querySelector('#sb-hum-val');
        if (lbl) lbl.textContent = `${v}%`;
      });

      const playBtn = content.querySelector('#sb-play-btn') as HTMLButtonElement;
      playBtn?.addEventListener('click', () => {
        this.sandboxRunning = !this.sandboxRunning;
        playBtn.textContent = this.sandboxRunning ? 'Пауза' : 'Старт';
      });

      content.querySelector('#sb-reset-btn')?.addEventListener('click', () => {
        this.sandboxRunning = false;
        playBtn.textContent = 'Старт';
        this.sandboxGrid = new SimulationGrid(30, 30);
        this.sandboxRng = createMulberry32(42);
      });

      let lastTick = performance.now();
      const loop = (now: number) => {
        if (!this.sandboxRenderer) return;
        if (this.sandboxRunning && now - lastTick >= 160) {
          simulationStep(this.sandboxGrid, this.sandboxEnv, this.sandboxRng);
          lastTick = now;
        }
        this.sandboxRenderer.render(this.sandboxGrid, false);
        this.sandboxRafId = requestAnimationFrame(loop);
      };
      this.sandboxRafId = requestAnimationFrame(loop);
      return;
    }

    // Вкладка «Камери» (4 сектори 9×9 навколо маєтку)
    content.innerHTML = `
      <div class="night-cameras-grid">
        ${CAMERA_SPOTS.map(
          (cam) => `
          <div class="night-cam-card">
            <div class="night-cam-label">${cam.label}</div>
            <canvas id="${cam.id}" width="162" height="162"></canvas>
          </div>
        `
        ).join('')}
      </div>
    `;
  }

  refresh(): void {
    if (!this.isOpen || !this.session.laptopUnlocked) return; // на екрані входу оновлювати нічого

    this.clockEl.textContent = this.session.clockText;

    if (this.activeTab === 'map' && this.budgetEl && this.sortiesEl) {
      this.budgetEl.textContent = `${this.session.remainingBudget} / ${this.session.budgetTotal} б`;
      if (this.session.sortieCooldownMs > 0) {
        const mins = Math.ceil((this.session.sortieCooldownMs / MS_PER_GAME_HOUR) * 60);
        this.sortiesEl.textContent = `${this.session.sortiesLeft} (заправка ${mins} хв)`;
      } else {
        this.sortiesEl.textContent = `${this.session.sortiesLeft} готово`;
      }
    } else if (this.activeTab === 'cameras') {
      for (const cam of CAMERA_SPOTS) {
        const c = this.root.querySelector<HTMLCanvasElement>(`#${cam.id}`);
        const ctx = c?.getContext('2d');
        if (ctx) {
          this.drawGridRegion(ctx, cam.cx - 4, cam.cy - 4, 9, 18);
        }
      }
    }
  }

  private drawGridRegion(
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    span: number,
    cellPx: number
  ): void {
    const { grid } = this.session;

    const cPaper = color('paper');
    const cPaper3 = color('paper-3');
    const cInk = color('ink');
    const cInkSoft = color('ink-soft');
    const cLime = color('lime');
    const cLimeDeep = color('lime-deep');
    const cFire = color('fire');
    const cOchre = color('ochre');

    ctx.clearRect(0, 0, span * cellPx, span * cellPx);

    for (let dy = 0; dy < span; dy++) {
      for (let dx = 0; dx < span; dx++) {
        const gx = startX + dx;
        const gy = startY + dy;

        if (!grid.inBounds(gx, gy)) {
          ctx.fillStyle = cInk;
          ctx.fillRect(dx * cellPx, dy * cellPx, cellPx, cellPx);
          continue;
        }

        const idx = grid.getIndex(gx, gy);
        const st = grid.state[idx];
        const t = grid.terrain[idx];

        let fill = cLimeDeep;
        if (st === CellState.BURNING) {
          fill = cFire;
        } else if (st === CellState.BURNED) {
          fill = cInk;
        } else if (grid.wetTicks[idx] > 0) {
          fill = cLime;
        } else {
          switch (t) {
            case TerrainType.FOREST:
              fill = cLimeDeep;
              break;
            case TerrainType.BUSHES:
              fill = cOchre;
              break;
            case TerrainType.GRASS:
              fill = cLime;
              break;
            case TerrainType.WATER:
            case TerrainType.WET_GROUND:
              fill = cPaper3;
              break;
            case TerrainType.ROAD:
            case TerrainType.FIREBREAK:
              fill = cPaper;
              break;
            case TerrainType.HOUSES:
              fill = cInkSoft;
              break;
          }
        }

        ctx.fillStyle = fill;
        ctx.fillRect(dx * cellPx, dy * cellPx, cellPx, cellPx);
        ctx.strokeStyle = cInk;
        ctx.lineWidth = 0.35;
        ctx.strokeRect(dx * cellPx, dy * cellPx, cellPx, cellPx);

        if (gx === this.session.heroCell.x && gy === this.session.heroCell.y) {
          ctx.fillStyle = cLime;
          ctx.fillRect(dx * cellPx + 2, dy * cellPx + 2, cellPx - 4, cellPx - 4);
          ctx.strokeStyle = cInk;
          ctx.lineWidth = 1;
          ctx.strokeRect(dx * cellPx + 2, dy * cellPx + 2, cellPx - 4, cellPx - 4);
        }
      }
    }

    ctx.strokeStyle = cPaper;
    ctx.lineWidth = 1.5;
    for (const c of ESTATE_MAIN_HOUSE) {
      const dx = c.x - startX;
      const dy = c.y - startY;
      if (dx >= 0 && dx < span && dy >= 0 && dy < span) {
        ctx.strokeRect(dx * cellPx + 1, dy * cellPx + 1, cellPx - 2, cellPx - 2);
      }
    }

    ctx.fillStyle = cPaper;
    for (const tw of grid.watchTowers) {
      const dx = tw.x - startX;
      const dy = tw.y - startY;
      if (dx >= 0 && dx < span && dy >= 0 && dy < span) {
        ctx.fillRect(dx * cellPx + 3, dy * cellPx + 3, cellPx - 6, cellPx - 6);
      }
    }
  }
}
