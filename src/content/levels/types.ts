// =====================================================================
// Типи для «історичних рівнів»: реальна пожежа + реальні засоби гасіння.
// Рівень — це звичайний сценарій (ScenarioDefinition) з полем `level`.
// =====================================================================

export interface LevelSource {
  title: string;
  url: string;
}

/** Одна сторінка вікна «Що сталося насправді». */
export interface LevelPage {
  heading: string;
  points: string[];
}

/** Рядок фінальної таблиці «Ти проти реальності». */
export interface RealityFacts {
  objects: string; // що сталося з об'єктами, які захищали
  area: string; // скільки вигоріло
  aviation: string; // скільки працювала авіація
  ending: string; // що зрештою зупинило вогонь
}

export interface LevelConfig {
  /** Підпис у випадному списку сценаріїв */
  menuLabel: string;
  difficulty: 'normal' | 'hard';
  /** Як називаються «будиночки» на цьому рівні */
  objectsName: string;

  /** Скільки мілісекунд триває один хід при швидкості 1× */
  tickMs: number;
  /** Максимум ходів, після якого рівень завершується */
  maxTicks: number;

  /** Скільки скидів води є в літака */
  sorties: number;
  /** Скільки ходів літак заправляється після кожного скиду */
  sortieCooldown: number;
  /** Скільки разів можна відправити наземну бригаду */
  crews: number;

  /** Дощ: на якому ході почнеться і якою стане вологість (%) */
  rain: { atTick: number; humidity: number };

  /** Сторінки вікна «Що сталося насправді» */
  pages: LevelPage[];
  reality: RealityFacts;
  sources: LevelSource[];
}