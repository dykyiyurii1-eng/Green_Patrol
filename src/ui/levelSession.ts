import { SimulationGrid, EnvironmentState, dropWater, crewExtinguish } from '../simulation';
import type { LevelConfig } from '../content/levels/types';

// =====================================================================
// Стан історичного рівня під час гри: скільки лишилося вильотів і бригад,
// чи заправляється літак, чи вже пішов дощ. App лише викликає методи.
// =====================================================================

export type LevelTool = 'waterdrop' | 'crew';

export interface ToolResult {
  ok: boolean;
  message?: string;
}

export interface ResultRow {
  label: string;
  you: string;
  real: string;
}

export class LevelSession {
  readonly cfg: LevelConfig;
  sortiesLeft = 0;
  crewsLeft = 0;
  /** Скільки ходів ще заправляється літак (0 = готовий) */
  cooldown = 0;
  rainStarted = false;

  constructor(cfg: LevelConfig) {
    this.cfg = cfg;
    this.reset();
  }

  reset(): void {
    this.sortiesLeft = this.cfg.sorties;
    this.crewsLeft = this.cfg.crews;
    this.cooldown = 0;
    this.rainStarted = false;
  }

  /** Застосувати «Авіацію» або «Бригаду» до клітинки (x, y). */
  use(tool: LevelTool, grid: SimulationGrid, x: number, y: number): ToolResult {
    if (tool === 'waterdrop') {
      if (this.sortiesLeft <= 0) return { ok: false, message: 'Вильоти закінчилися' };
      if (this.cooldown > 0) {
        return { ok: false, message: `Літак заправляється водою: ще ${this.cooldown} ход.` };
      }
      dropWater(grid, x, y);
      this.sortiesLeft--;
      this.cooldown = this.cfg.sortieCooldown;
      return { ok: true };
    }

    if (this.crewsLeft <= 0) return { ok: false, message: 'Усі наземні бригади вже задіяні' };
    if (grid.hazard[grid.getIndex(x, y)]) {
      return {
        ok: false,
        message: 'Радіаційна зона: бригади сюди не заходять — тільки авіація',
      };
    }
    crewExtinguish(grid, x, y);
    this.crewsLeft--;
    return { ok: true };
  }

  /**
   * Викликати перед кожним ходом симуляції.
   * Повертає текст події для гравця (наприклад, «Пішов дощ!») або null.
   */
  beforeTick(tick: number, env: EnvironmentState): string | null {
    if (this.cooldown > 0) this.cooldown--;
    if (!this.rainStarted && tick >= this.cfg.rain.atTick) {
      this.rainStarted = true;
      env.humidity = this.cfg.rain.humidity;
      return 'Пішов дощ! Вологість різко зросла — вогонь слабшає. Добивайте осередки.';
    }
    return null;
  }

  /** Рядки фінальної таблиці «Ти проти реальності». */
  resultRows(grid: SimulationGrid, saved: number, total: number): ResultRow[] {
    const burnedPct = Math.round((grid.countBurned() / grid.size) * 100);
    const r = this.cfg.reality;
    return [
      { label: `Вціліло: ${this.cfg.objectsName}`, you: `${saved} з ${total}`, real: r.objects },
      { label: 'Вигоріло', you: `${burnedPct}% карти`, real: r.area },
      {
        label: 'Скиди води',
        you: `${this.cfg.sorties - this.sortiesLeft} з ${this.cfg.sorties}`,
        real: r.aviation,
      },
      {
        label: 'Що зупинило вогонь',
        you: this.rainStarted ? 'ти + дощ' : 'ти — ще до дощу',
        real: r.ending,
      },
    ];
  }
}