import { zzfx, ZZFX } from 'zzfx';

/**
 * Усі звуки гри. Бібліотека ZzFX (MIT, ~1 КБ) генерує звук формулою,
 * тому mp3-файли не потрібні. Кожен масив чисел — «рецепт» одного звуку:
 * гучність, випадковість, частота, атака, тривалість, затухання, форма хвилі...
 * Підібрати свій звук: https://killedbyapixel.github.io/ZzFX/ → скопіювати масив сюди.
 */
const SOUNDS = {
  spray: [0.35, 0.05, 300, 0.02, 0.12, 0.1, 4, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6, 0.04],
  hiss: [0.5, 0.05, 1400, 0.01, 0.35, 0.4, 4, 2, -8],
  splash: [0.4, 0.2, 180, 0.01, 0.05, 0.15, 4, 1, -4],
  well: [0.4, 0.2, 400, 0.01, 0.04, 0.08, 0, 1, 25, 0, 0, 0, 0.03],
  dig: [0.6, 0.1, 90, 0, 0.04, 0.12, 4, 1, -2],
  chop: [0.7, 0.05, 150, 0, 0.02, 0.08, 2, 1, -8, 0, 0, 0, 0, 1],
  crackle: [0.18, 0.5, 500, 0, 0.01, 0.03, 4, 1, 0, 0, 0, 0, 0, 30],
  hurt: [0.6, 0.1, 180, 0, 0.05, 0.15, 2, 1, -12, 0, 0, 0, 0, 1.5],
  door: [0.4, 0.05, 120, 0, 0.05, 0.15, 3, 1, -1],
  sizzle: [0.2, 0.1, 2000, 0.02, 0.2, 0.1, 4],
  purr: [0.35, 0.1, 60, 0.05, 0.4, 0.3, 0, 1, 0, 0, 0, 0, 0.05],
  heal: [0.4, 0, 660, 0.01, 0.06, 0.15, 1, 1, 0, 0, 220, 0.05],
  click: [0.3, 0, 900, 0, 0.01, 0.03, 1],
  right: [0.6, 0, 523, 0.02, 0.1, 0.3, 1, 1, 0, 0, 262, 0.08],
  wrong: [0.6, 0, 220, 0.02, 0.15, 0.3, 2, 1, -3, 0, -50, 0.1],
  plane: [0.5, 0.05, 80, 0.3, 0.6, 0.5, 4, 1, 2],
  win: [0.7, 0, 392, 0.04, 0.3, 0.5, 1, 1, 0, 0, 196, 0.12, 0.12],
  lose: [0.7, 0, 200, 0.05, 0.4, 0.8, 2, 1, -2, 0, -40, 0.2],
} satisfies Record<string, number[]>;

export type SoundName = keyof typeof SOUNDS;

let muted = false;
const lastPlayed = new Map<SoundName, number>();

/** Програти звук. minGapMs — не частіше ніж раз на стільки мс (щоб не тріщало). */
export function sfx(name: SoundName, minGapMs = 0): void {
  if (muted || ZZFX.audioContext.state !== 'running') return;
  const now = performance.now();
  if (minGapMs > 0 && now - (lastPlayed.get(name) ?? -Infinity) < minGapMs) return;
  lastPlayed.set(name, now);
  zzfx(...SOUNDS[name]);
}

/** Браузер дає вмикати звук лише після кліку — викликати в обробнику кліку. */
export function resumeSfx(): void {
  if (ZZFX.audioContext.state === 'suspended') void ZZFX.audioContext.resume();
}

export function isMuted(): boolean {
  return muted;
}

/** [M] — вимкнути / увімкнути всі звуки. */
export function toggleMute(): boolean {
  muted = !muted;
  return muted;
}
