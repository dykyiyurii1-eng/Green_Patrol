import { MS_PER_GAME_HOUR, NIGHT_DURATION_HOURS, NIGHT_START_HOUR, NIGHT_TOTAL_MS } from './balance';

/** Повертає поточну годину доби (0..24) для заданого часу від початку ночі. */
export function currentNightHour(elapsedMs: number): number {
  const clamped = Math.max(0, Math.min(NIGHT_TOTAL_MS, elapsedMs));
  const hoursPassed = clamped / MS_PER_GAME_HOUR;
  return (NIGHT_START_HOUR + hoursPassed) % 24;
}

/** Форматує ігровий час як 'HH:MM' (від '22:00' до '06:00'). */
export function formatNightClock(elapsedMs: number): string {
  const clamped = Math.max(0, Math.min(NIGHT_TOTAL_MS, elapsedMs));
  const totalGameMinutes = Math.round((clamped / MS_PER_GAME_HOUR) * 60);
  const absMinutes = NIGHT_START_HOUR * 60 + totalGameMinutes;
  const hh = Math.floor(absMinutes / 60) % 24;
  const mm = absMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Рівень природного освітлення від 0 (глибока ніч) до 1 (ранок 06:00).
 * 22:00 -> 0.28 (пізній вечір), 23:00..04:00 -> 0.05 (ніч), 04:00..06:00 -> плавний світанок до 0.85.
 */
export function light(hour: number): number {
  // Нормалізуємо годину відносно старту 22:00 у діапазон [0..8]
  const sinceStart = hour >= NIGHT_START_HOUR ? hour - NIGHT_START_HOUR : hour + (24 - NIGHT_START_HOUR);
  const t = Math.max(0, Math.min(NIGHT_DURATION_HOURS, sinceStart));

  if (t < 1.0) {
    // Вечірній сутінок з 22:00 до 23:00
    return 0.28 - t * 0.23;
  }
  if (t < 6.0) {
    // Глибока ніч з 23:00 до 04:00
    return 0.05;
  }
  // Світанок з 04:00 до 06:00
  const dawnProgress = (t - 6.0) / 2.0;
  return 0.05 + dawnProgress * 0.8;
}

export function isNightFinished(elapsedMs: number): boolean {
  return elapsedMs >= NIGHT_TOTAL_MS;
}
