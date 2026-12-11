import { isMuted, resumeSfx } from './sfx';

/**
 * Пожежна сирена без аудіофайлів (Web Audio API).
 * Звучить як європейська пожежна машина: два тони по черзі «та-та, та-та»
 * (960 Гц ↔ 770 Гц, кожен по 0.45 с) плюс короткі писки датчика диму.
 * Браузер дозволяє звук лише після кліку, тому unlockAudio() викликаємо на кнопці «Далі».
 */

let ctx: AudioContext | null = null;
let stopCurrent: (() => void) | null = null;
let alarmMuted = false;

export function unlockAudio(): void {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  resumeSfx(); // заодно будимо бібліотеку звуків
}

export function isAlarmMuted(): boolean {
  return alarmMuted;
}

/** Вимкнути / увімкнути лише сирену (інші звуки лишаються). */
export function toggleAlarmMute(): boolean {
  alarmMuted = !alarmMuted;
  if (alarmMuted) stopAlarm();
  return alarmMuted;
}

export function playAlarm(durationMs = 4000): void {
  if (!ctx || isMuted() || alarmMuted) return;
  stopAlarm();

  const audio = ctx;
  const now = audio.currentTime;
  const end = now + durationMs / 1000;
  const step = 0.45;

  // Двотонна сирена: квадратна хвиля звучить різко, як справжній ревун
  const siren = audio.createOscillator();
  siren.type = 'square';
  let hi = true;
  for (let t = now; t < end; t += step) {
    siren.frequency.setValueAtTime(hi ? 960 : 770, t);
    hi = !hi;
  }

  // Писк датчика диму: короткі «біп» на 3200 Гц між тонами
  const beep = audio.createOscillator();
  beep.type = 'sine';
  beep.frequency.value = 3200;
  const beepGain = audio.createGain();
  beepGain.gain.setValueAtTime(0, now);
  for (let t = now; t < end - 0.2; t += step * 2) {
    beepGain.gain.setValueAtTime(0.05, t + 0.05);
    beepGain.gain.setValueAtTime(0, t + 0.12);
  }

  // Фільтр прибирає найгостріші частоти, щоб не різало вуха
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2600;

  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.07, now + 0.08);
  gain.gain.setValueAtTime(0.07, end - 0.3);
  gain.gain.linearRampToValueAtTime(0, end);

  siren.connect(filter).connect(gain).connect(audio.destination);
  beep.connect(beepGain).connect(audio.destination);
  siren.start(now);
  beep.start(now);
  siren.stop(end);
  beep.stop(end);

  const stopThis = () => {
    try {
      const t = audio.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0, t, 0.03);
      beepGain.gain.cancelScheduledValues(t);
      beepGain.gain.setValueAtTime(0, t);
      siren.stop(t + 0.15);
      beep.stop(t + 0.15);
    } catch {
      // уже зупинились самі
    }
  };
  stopCurrent = stopThis;
  siren.onended = () => {
    if (stopCurrent === stopThis) stopCurrent = null;
  };
}

export function stopAlarm(): void {
  stopCurrent?.();
  stopCurrent = null;
}
