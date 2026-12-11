// Балансові константи режиму «Ніч пожежі» (не є частиною фізики step.ts)

export const NIGHT_START_HOUR = 22;
export const NIGHT_DURATION_HOURS = 8; // 22:00 -> 06:00
export const MS_PER_GAME_HOUR = 60_000; // 1 ігрова година = 1 реальна хвилина
export const NIGHT_TOTAL_MS = NIGHT_DURATION_HOURS * MS_PER_GAME_HOUR; // 8 хвилин = 480 000 мс

// Інтервал одного кроку клітинного автомата (240 кроків за 8-хвилинну ніч)
export const NIGHT_TICK_MS = 2_000;

// Економіка оборони у ноутбуці
export const NIGHT_BUDGET_TOTAL = 50;
export const BULLDOZER_COST = 2;
export const SPRINKLER_COST = 16;
export const SPRINKLER_RADIUS = 5;
export const SPRINKLER_MITIGATION = 0.35;

// Пожежна авіація маєтку
export const INITIAL_SORTIES = 4;
export const SORTIE_COOLDOWN_GAME_MINUTES = 25;
export const SORTIE_COOLDOWN_MS = (SORTIE_COOLDOWN_GAME_MINUTES / 60) * MS_PER_GAME_HOUR;

// Здоров'я героя та вплив жару у дворі
export const HERO_MAX_HP = 100;
export const HEAT_DAMAGE_R1_PER_SEC = 28;
export const HEAT_DAMAGE_R2_PER_SEC = 8;
export const HERO_REGEN_PER_SEC = 4;
export const SAFE_CLOTHES_HEAT_MULTIPLIER = 0.6;

// Інструменти героя в дворі (P1)
export const HOSE_MAX_WATER = 12;
// Складність (v2): іскри летять за вітром і підпалюють траву далі від фронту
/** Шанс, що палаюча клітинка за один крок викине іскру (при вітрі 8 м/с). */
export const SPOT_CHANCE = 0.03;
/** Нові осередки вночі: о котрій ігровій годині від 22:00 і де (край карти). */
export const FIRE_WAVES: readonly { hourOffset: number; side: 'north' | 'south' }[] = [
  { hourOffset: 1.0, side: 'north' }, // 23:00
  { hourOffset: 1.75, side: 'south' }, // 23:45
];

/**
 * Рівні: кожна наступна ніч важча. Рівень 1 = базові числа вище.
 * Повертає налаштування для рівня (1, 2, 3...). Після 6-го складність далі не росте.
 */
export interface NightDifficulty {
  level: number;
  budget: number; // бали ноутбука
  sorties: number; // вильоти літака
  hoseMax: number; // вода в баку шланга
  windBonus: number; // +м/с до вітру
  humidity: number; // %, менше = сухіше
  spotChance: number; // шанс іскри
  extraSeats: number; // додаткові осередки на старті
  waves: readonly { hourOffset: number; side: 'north' | 'south' }[];
}

export const MAX_LEVEL = 6;

export function difficultyFor(levelRaw: number): NightDifficulty {
  const level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(levelRaw)));
  const k = level - 1; // 0 на першому рівні
  const waves = [...FIRE_WAVES];
  if (level >= 2) waves.push({ hourOffset: 0.5, side: 'south' }); // 22:30
  if (level >= 4) waves.push({ hourOffset: 1.4, side: 'north' }); // 23:24
  waves.sort((a, b) => a.hourOffset - b.hourOffset);
  return {
    level,
    budget: Math.max(26, NIGHT_BUDGET_TOTAL - 6 * k),
    sorties: Math.max(2, INITIAL_SORTIES - Math.floor(k / 2)),
    hoseMax: Math.max(6, HOSE_MAX_WATER - 2 * k),
    windBonus: 0.7 * k,
    humidity: Math.max(12, 26 - 3 * k),
    spotChance: SPOT_CHANCE * (1 + 0.35 * k),
    extraSeats: Math.min(3, Math.floor(level / 2)),
    waves,
  };
}

export const HOSE_WET_TICKS = 12; // 12 кроків = 24 с мокрої землі
/** Струмінь шланга: скільки клітинок вперед і в ширину (по 1 з кожного боку). */
export const HOSE_REACH = 2;
export const HOSE_HALF_WIDTH = 1;
export const SHOVEL_HOLD_MS = 1_800;
export const WOODPILE_BASE_DENSITY = 1.6;
export const WOODPILE_CLEARED_DENSITY = 0.5;
