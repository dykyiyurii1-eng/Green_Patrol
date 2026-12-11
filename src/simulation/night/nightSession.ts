import {
  SimulationGrid,
  CellState,
  TerrainType,
  EnvironmentState,
  simulationStep,
  createMulberry32,
  dropWater,
  DEFAULT_SIMULATION_CONFIG,
} from '../index';
import {
  NIGHT_BUDGET_TOTAL,
  BULLDOZER_COST,
  SPRINKLER_COST,
  SPRINKLER_RADIUS,
  SPRINKLER_MITIGATION,
  INITIAL_SORTIES,
  SORTIE_COOLDOWN_MS,
  NIGHT_TICK_MS,
  HERO_MAX_HP,
  HEAT_DAMAGE_R1_PER_SEC,
  HEAT_DAMAGE_R2_PER_SEC,
  HERO_REGEN_PER_SEC,
  SAFE_CLOTHES_HEAT_MULTIPLIER,
  HOSE_MAX_WATER,
  HOSE_WET_TICKS,
  HOSE_REACH,
  difficultyFor,
  NightDifficulty,
  HOSE_HALF_WIDTH,
  WOODPILE_CLEARED_DENSITY,
  MS_PER_GAME_HOUR,
} from './balance';
import { currentNightHour, formatNightClock, isNightFinished, light } from './clock';
import {
  ESTATE_MAIN_HOUSE,
  ESTATE_WELL,
  ESTATE_WOODPILE,
  ESTATE_YARD_ENTRY,
  NIGHT_INITIAL_ENV,
  NIGHT_WIND_SCHEDULE,
  initNightEstate,
} from '../../content/night';
import { createInitialSurvivalState, SurvivalState } from '../../content/survivalStory';

export type NightStatus = 'running' | 'won' | 'lost-house' | 'lost-hero';
export type HeroLocation = 'house' | 'yard';

export interface NightActionResult {
  ok: boolean;
  message?: string;
}

export interface NightStats {
  sortiesUsed: number;
  forestSavedPct: number;
  houseCellsAlive: number;
  houseCellsTotal: number;
  burnedCells: number;
  heroHp: number;
  clock: string;
}

/**
 * Єдине джерело правди для ночі пожежі: тримає сітку, годинник, ресурси й стан героя.
 * Не залежить від DOM та Phaser.
 */
export class NightSession {
  readonly grid: SimulationGrid;
  readonly env: EnvironmentState;
  readonly seed: number;
  private rng: () => number;

  elapsedMs = 0;
  private tickAccumulatorMs = 0;

  /** Рівень складності цієї ночі (1 — найлегша). */
  readonly difficulty: NightDifficulty;

  budgetTotal = NIGHT_BUDGET_TOTAL;
  budgetUsed = 0;
  sortiesLeft = INITIAL_SORTIES;
  sortiesTotal = INITIAL_SORTIES;
  hoseMax = HOSE_MAX_WATER;
  sortieCooldownMs = 0;

  heroHp = HERO_MAX_HP;
  heroLocation: HeroLocation = 'house';
  heroCell = { x: ESTATE_YARD_ENTRY.x, y: ESTATE_YARD_ENTRY.y };
  hoseWater = HOSE_MAX_WATER;
  woodpileMoved = false;
  rainStarted = false;
  private rainCheckDone = false;

  survivalState: SurvivalState = createInitialSurvivalState();

  /** Пароль ноутбука (4 цифри). Записаний на стікері біля ноутбука в хаті. */
  readonly laptopPassword: string;
  laptopUnlocked = false;

  private initialForestCount: number;
  private currentWindIdx = 0;
  private onTickListeners: Array<() => void> = [];

  constructor(seed: number = 104729, level = 1) {
    this.seed = seed;
    this.rng = createMulberry32(seed);
    this.difficulty = difficultyFor(level);
    // Пароль рахуємо із зерна окремо, щоб не зсувати випадковість карти
    this.laptopPassword = String(1000 + ((seed * 7919 + level * 104729) % 9000));
    const d = this.difficulty;
    this.budgetTotal = d.budget;
    this.sortiesLeft = d.sorties;
    this.sortiesTotal = d.sorties;
    this.hoseMax = d.hoseMax;
    this.hoseWater = d.hoseMax;
    this.grid = new SimulationGrid(30, 30);
    this.env = {
      ...NIGHT_INITIAL_ENV,
      windSpeed: NIGHT_INITIAL_ENV.windSpeed + d.windBonus,
      humidity: d.humidity,
    };
    initNightEstate(this.grid, this.rng, d.extraSeats);

    this.initialForestCount =
      this.grid.countTerrain(TerrainType.FOREST) + this.grid.countTerrain(TerrainType.BUSHES);
  }

  onGridTick(listener: () => void): () => void {
    this.onTickListeners.push(listener);
    return () => {
      this.onTickListeners = this.onTickListeners.filter((l) => l !== listener);
    };
  }

  get clockText(): string {
    return formatNightClock(this.elapsedMs);
  }

  get hour(): number {
    return currentNightHour(this.elapsedMs);
  }

  get lightLevel(): number {
    return light(this.hour);
  }

  get remainingBudget(): number {
    return this.budgetTotal - this.budgetUsed;
  }

  isMainHouseAlive(): boolean {
    let alive = 0;
    for (const c of ESTATE_MAIN_HOUSE) {
      const state = this.grid.state[this.grid.getIndex(c.x, c.y)];
      if (state === CellState.UNBURNED) alive++;
    }
    return alive > 0;
  }

  /** Хоч одна секція головної хати зараз у вогні. */
  isMainHouseBurning(): boolean {
    return ESTATE_MAIN_HOUSE.some(
      (c) => this.grid.state[this.grid.getIndex(c.x, c.y)] === CellState.BURNING
    );
  }

  countMainHouseAlive(): number {
    let alive = 0;
    for (const c of ESTATE_MAIN_HOUSE) {
      if (this.grid.state[this.grid.getIndex(c.x, c.y)] === CellState.UNBURNED) alive++;
    }
    return alive;
  }

  status(): NightStatus {
    if (this.heroHp <= 0) return 'lost-hero';
    if (!this.isMainHouseAlive()) return 'lost-house';
    // Перемога: дожив до ранку АБО вогонь повністю догорів / погашений
    if (isNightFinished(this.elapsedMs) || this.isFireOut()) return 'won';
    return 'running';
  }

  /** Скільки нових осередків уже спалахнуло (для підказки в HUD). */
  wavesStarted = 0;

  /**
   * На карті не лишилося жодної палаючої клітинки
   * і нових осередків за розкладом уже не буде.
   */
  isFireOut(): boolean {
    return (
      this.elapsedMs > 0 &&
      this.wavesStarted >= this.difficulty.waves.length &&
      this.grid.countBurning() === 0
    );
  }

  /**
   * Іскри: палаюча клітинка може закинути вогонь на 2–3 клітинки за вітром.
   * Мокра земля (шланг!), смуги й вода не займаються.
   * Головна хата від іскор горить лише тоді, коли вікна не зачинені.
   */
  private spotFires(): void {
    if (this.rainStarted) return;
    const g = this.grid;
    const ang = ((this.env.windDirectionDeg - 90) * Math.PI) / 180;
    const wx = Math.cos(ang);
    const wy = Math.sin(ang);
    const chance = this.difficulty.spotChance * (this.env.windSpeed / 8);
    const mainHouse = new Set(ESTATE_MAIN_HOUSE.map((c) => g.getIndex(c.x, c.y)));
    const ignite: number[] = [];

    for (let i = 0; i < g.size; i++) {
      if (g.state[i] !== CellState.BURNING || this.rng() >= chance) continue;
      const c = g.getCoords(i);
      const dist = 2 + Math.floor(this.rng() * 2);
      const x = Math.round(c.x + wx * dist + (this.rng() - 0.5) * 2);
      const y = Math.round(c.y + wy * dist + (this.rng() - 0.5) * 2);
      if (!g.inBounds(x, y)) continue;
      const j = g.getIndex(x, y);
      const t = g.terrain[j];
      if (g.state[j] !== CellState.UNBURNED || g.wetTicks[j] > 0) continue;
      if (t !== TerrainType.FOREST && t !== TerrainType.BUSHES && t !== TerrainType.GRASS && t !== TerrainType.HOUSES) {
        continue;
      }
      if (mainHouse.has(j) && this.survivalState.windowsSealed) continue;
      ignite.push(j);
    }
    for (const j of ignite) {
      g.state[j] = CellState.BURNING;
      g.burnTicks[j] = 0;
    }
  }

  /** Нові осередки за розкладом рівня (з краю карти). */
  private startFireWaves(hoursElapsed: number): void {
    while (
      this.wavesStarted < this.difficulty.waves.length &&
      hoursElapsed >= this.difficulty.waves[this.wavesStarted].hourOffset
    ) {
      const wave = this.difficulty.waves[this.wavesStarted];
      const g = this.grid;
      const y = wave.side === 'north' ? 1 : g.height - 2;
      // Займається там, де ще є що палити: ліс або кущі на сході, ближче до маєтку
      const fuel = (x: number): boolean => {
        const i = g.getIndex(x, y);
        const t = g.terrain[i];
        return g.state[i] === CellState.UNBURNED && (t === TerrainType.FOREST || t === TerrainType.BUSHES);
      };
      let candidates: number[] = [];
      for (let x = 16; x < g.width - 1; x++) if (fuel(x)) candidates.push(x);
      if (candidates.length === 0) {
        candidates = [];
        for (let x = 1; x < g.width - 1; x++) if (fuel(x)) candidates.push(x);
      }
      if (candidates.length > 0) {
        const x0 = candidates[Math.floor(this.rng() * candidates.length)];
        for (const dx of [0, 1]) {
          if (g.inBounds(x0 + dx, y) && fuel(x0 + dx)) {
            const i = g.getIndex(x0 + dx, y);
            g.state[i] = CellState.BURNING;
            g.burnTicks[i] = 0;
          }
        }
      }
      this.wavesStarted++;
    }
  }

  /** Рухає годинник, виконує кроки симуляції кожні NIGHT_TICK_MS та оновлює здоров'я героя. */
  update(dtMs: number): void {
    if (dtMs <= 0 || this.status() !== 'running') return;

    this.elapsedMs += dtMs;
    if (this.sortieCooldownMs > 0) {
      this.sortieCooldownMs = Math.max(0, this.sortieCooldownMs - dtMs);
    }

    // Оновлення вітру за розкладом
    const hoursElapsed = this.elapsedMs / MS_PER_GAME_HOUR;
    for (let i = NIGHT_WIND_SCHEDULE.length - 1; i >= 0; i--) {
      if (hoursElapsed >= NIGHT_WIND_SCHEDULE[i].fromHourOffset) {
        if (i !== this.currentWindIdx) {
          this.currentWindIdx = i;
          this.env.windSpeed = NIGHT_WIND_SCHEDULE[i].windSpeed + this.difficulty.windBonus;
          this.env.windDirectionDeg = NIGHT_WIND_SCHEDULE[i].windDirectionDeg;
        }
        break;
      }
    }

    // Шанс ранкового дощу після 04:30 (6.5 годин від старту)
    if (!this.rainCheckDone && hoursElapsed >= 6.5) {
      this.rainCheckDone = true;
      if (this.rng() < 0.45) {
        this.rainStarted = true;
        this.env.humidity = 78;
      }
    }

    // Кроки пожежі
    this.tickAccumulatorMs += dtMs;
    while (this.tickAccumulatorMs >= NIGHT_TICK_MS && this.status() === 'running') {
      this.tickAccumulatorMs -= NIGHT_TICK_MS;
      simulationStep(this.grid, this.env, this.rng);
      this.spotFires();
      this.startFireWaves(hoursElapsed);
      for (const listener of this.onTickListeners) {
        listener();
      }
    }

    // Вплив жару на героя у дворі
    if (this.heroLocation === 'yard' && this.status() === 'running') {
      const dist = this.nearestBurningDistance(this.heroCell.x, this.heroCell.y);
      const sec = dtMs / 1000;
      const clothesMult = this.survivalState.safeClothes ? SAFE_CLOTHES_HEAT_MULTIPLIER : 1.0;

      if (dist <= 1.5) {
        this.heroHp -= HEAT_DAMAGE_R1_PER_SEC * clothesMult * sec;
      } else if (dist <= 2.5) {
        this.heroHp -= HEAT_DAMAGE_R2_PER_SEC * clothesMult * sec;
      } else {
        this.heroHp += HERO_REGEN_PER_SEC * sec;
      }
      this.heroHp = Math.max(0, Math.min(HERO_MAX_HP, this.heroHp));
    } else if (this.heroLocation === 'house' && this.status() === 'running') {
      this.heroHp = Math.min(HERO_MAX_HP, this.heroHp + HERO_REGEN_PER_SEC * (dtMs / 1000));
    }
  }

  private nearestBurningDistance(hx: number, hy: number): number {
    let minD = Infinity;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const nx = hx + dx;
        const ny = hy + dy;
        if (!this.grid.inBounds(nx, ny)) continue;
        if (this.grid.state[this.grid.getIndex(nx, ny)] === CellState.BURNING) {
          const d = Math.hypot(dx, dy);
          if (d < minD) minD = d;
        }
      }
    }
    return minD;
  }

  /** Скид води з літака (ромб радіусом 2) через ноутбук. */
  dropWater(x: number, y: number): NightActionResult {
    if (!this.grid.inBounds(x, y)) return { ok: false, message: 'Поза межами карти' };
    if (this.sortiesLeft <= 0) return { ok: false, message: 'Усі вильоти вичерпано' };
    if (this.sortieCooldownMs > 0) {
      const minsLeft = Math.ceil((this.sortieCooldownMs / MS_PER_GAME_HOUR) * 60);
      return { ok: false, message: `Літак заправляється: ще ${minsLeft} хв` };
    }

    dropWater(this.grid, x, y);
    this.sortiesLeft--;
    this.sortieCooldownMs = SORTIE_COOLDOWN_MS;
    return { ok: true };
  }

  /** Бульдозер у ноутбуці: прокладає мінералізовану смугу за бали. */
  bulldoze(x: number, y: number): NightActionResult {
    if (!this.grid.inBounds(x, y)) return { ok: false, message: 'Поза межами карти' };
    const idx = this.grid.getIndex(x, y);
    const t = this.grid.terrain[idx];

    if (
      t === TerrainType.WATER ||
      t === TerrainType.WET_GROUND ||
      t === TerrainType.FIREBREAK ||
      t === TerrainType.HOUSES
    ) {
      return { ok: false, message: 'Тут не можна копати смугу' };
    }

    if (this.grid.isNearActiveFire(x, y, DEFAULT_SIMULATION_CONFIG.heatDangerRadius)) {
      return { ok: false, message: 'Занадто близько до полум’я!' };
    }

    if (this.budgetUsed + BULLDOZER_COST > this.budgetTotal) {
      return { ok: false, message: 'Недостатньо ресурсів' };
    }

    this.budgetUsed += BULLDOZER_COST;
    this.grid.terrain[idx] = TerrainType.FIREBREAK;
    return { ok: true };
  }

  /** Розпилювач біля хати (буферна зона). */
  placeSprinkler(x: number, y: number): NightActionResult {
    if (!this.grid.inBounds(x, y)) return { ok: false, message: 'Поза межами карти' };
    const idx = this.grid.getIndex(x, y);
    if (this.grid.terrain[idx] === TerrainType.WATER) {
      return { ok: false, message: 'Не можна ставити на воді' };
    }
    if (this.grid.isNearActiveFire(x, y, DEFAULT_SIMULATION_CONFIG.heatDangerRadius)) {
      return { ok: false, message: 'Занадто близько до вогню!' };
    }
    if (this.budgetUsed + SPRINKLER_COST > this.budgetTotal) {
      return { ok: false, message: 'Недостатньо ресурсів для розпилювача' };
    }
    if (this.grid.watchTowers.some((tw) => tw.x === x && tw.y === y)) {
      return { ok: false, message: 'Розпилювач тут уже встановлено' };
    }

    this.budgetUsed += SPRINKLER_COST;
    this.grid.watchTowers.push({
      x,
      y,
      radius: SPRINKLER_RADIUS,
      mitigationFactor: SPRINKLER_MITIGATION,
    });
    return { ok: true };
  }

  /** Шланг у дворі: гасить або зволожує клітинку (x, y). */
  hose(x: number, y: number): NightActionResult {
    if (!this.grid.inBounds(x, y)) return { ok: false, message: 'Поза межами карти' };
    if (this.hoseWater <= 0) {
      return { ok: false, message: 'Бак порожній — поповніть біля криниці!' };
    }
    const idx = this.grid.getIndex(x, y);
    if (this.grid.state[idx] === CellState.BURNING) {
      this.grid.state[idx] = CellState.BURNED;
    } else if (
      this.grid.state[idx] === CellState.UNBURNED &&
      this.grid.terrain[idx] !== TerrainType.WATER
    ) {
      this.grid.wetTicks[idx] = Math.max(this.grid.wetTicks[idx], HOSE_WET_TICKS);
    }
    this.hoseWater--;
    return { ok: true };
  }

  /**
   * Струмінь шланга з клітинки (cx, cy) у напрямку (dx, dy):
   * 2 клітинки вперед × 3 в ширину (до 6 клітинок за 1 одиницю води).
   * Палаючі клітинки гаснуть, решта стає мокрою й не займається ~24 с.
   * Так можна збити фронт або зробити мокрий бар'єр, який вогонь обходить.
   */
  hoseSpray(
    cx: number,
    cy: number,
    dx: number,
    dy: number
  ): NightActionResult & { cells: { x: number; y: number }[]; extinguished: number } {
    const empty = { cells: [], extinguished: 0 };
    if (this.hoseWater <= 0) {
      return { ok: false, message: 'Бак порожній — поповніть біля криниці!', ...empty };
    }
    if (dx === 0 && dy === 0) dx = -1;
    // Перпендикуляр до напрямку: для (1,0) це (0,1), для (0,1) — (1,0)
    const px = Math.abs(dy);
    const py = Math.abs(dx);

    const cells: { x: number; y: number }[] = [];
    let extinguished = 0;
    for (let d = 1; d <= HOSE_REACH; d++) {
      for (let side = -HOSE_HALF_WIDTH; side <= HOSE_HALF_WIDTH; side++) {
        const x = cx + dx * d + px * side;
        const y = cy + dy * d + py * side;
        if (!this.grid.inBounds(x, y)) continue;
        const idx = this.grid.getIndex(x, y);
        if (this.grid.state[idx] === CellState.BURNING) {
          this.grid.state[idx] = CellState.BURNED;
          extinguished++;
        } else if (
          this.grid.state[idx] === CellState.UNBURNED &&
          this.grid.terrain[idx] !== TerrainType.WATER
        ) {
          this.grid.wetTicks[idx] = Math.max(this.grid.wetTicks[idx], HOSE_WET_TICKS);
        }
        cells.push({ x, y });
      }
    }
    if (cells.length === 0) return { ok: false, message: 'Поза межами карти', ...empty };
    this.hoseWater--;
    return { ok: true, cells, extinguished };
  }

  /** Поповнює воду в шлангу біля криниці. */
  refillHoseIfNearWell(): boolean {
    const dist = Math.hypot(this.heroCell.x - ESTATE_WELL.x, this.heroCell.y - ESTATE_WELL.y);
    if (dist <= 1.8 && this.hoseWater < this.hoseMax) {
      this.hoseWater = this.hoseMax;
      return true;
    }
    return false;
  }

  /** Лопата у дворі: копає смугу без витрати бюджету ноутбука. */
  dig(x: number, y: number): NightActionResult {
    if (!this.grid.inBounds(x, y)) return { ok: false, message: 'Поза межами карти' };
    const idx = this.grid.getIndex(x, y);
    const t = this.grid.terrain[idx];
    if (t !== TerrainType.GRASS && t !== TerrainType.BUSHES && t !== TerrainType.FOREST) {
      return { ok: false, message: 'Копати можна лише траву, кущі чи узлісся' };
    }
    if (this.grid.state[idx] !== CellState.UNBURNED) {
      return { ok: false, message: 'Клітинка вже горить або згоріла' };
    }
    this.grid.terrain[idx] = TerrainType.FIREBREAK;
    return { ok: true };
  }

  /** Перенесення дровітні подалі від хати: зменшує паливне навантаження біля стін. */
  moveWoodpile(): NightActionResult {
    if (this.woodpileMoved) return { ok: false, message: 'Дровітня вже прибрана' };
    this.woodpileMoved = true;
    this.grid.density[this.grid.getIndex(ESTATE_WOODPILE.x, ESTATE_WOODPILE.y)] =
      WOODPILE_CLEARED_DENSITY;
    this.survivalState.fuelRemoved = true;
    return { ok: true };
  }

  /** Відновлює здоров'я героя (їжа, кіт у хаті). Не більше HERO_MAX_HP. */
  heal(amount: number): void {
    if (amount <= 0 || this.status() !== 'running') return;
    this.heroHp = Math.min(HERO_MAX_HP, this.heroHp + amount);
  }

  stats(): NightStats {
    const unburnedForest = this.grid.countUnburnedForest();
    const forestSavedPct =
      this.initialForestCount > 0 ? (unburnedForest / this.initialForestCount) * 100 : 100;
    return {
      sortiesUsed: this.sortiesTotal - this.sortiesLeft,
      forestSavedPct,
      houseCellsAlive: this.countMainHouseAlive(),
      houseCellsTotal: ESTATE_MAIN_HOUSE.length,
      burnedCells: this.grid.countBurned(),
      heroHp: Math.round(this.heroHp),
      clock: this.clockText,
    };
  }
}
