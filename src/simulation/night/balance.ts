// Балансові константи режиму «Ніч пожежі» (не є частиною фізики step.ts)

export const NIGHT_START_HOUR = 22;
export const NIGHT_DURATION_HOURS = 8; // 22:00 -> 06:00
export const MS_PER_GAME_HOUR = 60_000; // 1 ігрова година = 1 реальна хвилина
export const NIGHT_TOTAL_MS = NIGHT_DURATION_HOURS * MS_PER_GAME_HOUR; // 8 хвилин = 480 000 мс

// Інтервал одного кроку клітинного автомата (240 кроків за 8-хвилинну ніч)
export const NIGHT_TICK_MS = 2_000;

// Економіка оборони у ноутбуці
export const NIGHT_BUDGET_TOTAL = 60;
export const BULLDOZER_COST = 2;
export const SPRINKLER_COST = 16;
export const SPRINKLER_RADIUS = 5;
export const SPRINKLER_MITIGATION = 0.35;

// Пожежна авіація маєтку
export const INITIAL_SORTIES = 5;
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
export const HOSE_WET_TICKS = 6;
export const SHOVEL_HOLD_MS = 1_800;
export const WOODPILE_BASE_DENSITY = 1.6;
export const WOODPILE_CLEARED_DENSITY = 0.5;
