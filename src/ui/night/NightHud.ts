import { NightSession } from '../../simulation/night';
import { isMuted, toggleMute } from './sfx';
import { isAlarmMuted, toggleAlarmMute, stopAlarm } from './alarmSound';

/**
 * Верхній HUD під час ночі: годинник, фаза освітлення, здоров'я, вода, стан хати та підказка дій.
 */
export class NightHud {
  private clockEl: HTMLElement;
  private lightEl: HTMLElement;
  private hpEl: HTMLElement;
  private houseEl: HTMLElement;
  private waterEl: HTMLElement;
  private hintEl: HTMLElement;
  private alertEl: HTMLElement;
  private levelEl!: HTMLElement;
  private alertTimer: number | null = null;

  constructor(container: HTMLElement) {
    container.innerHTML = `
      <div class="night-hud-bar">
        <div class="night-hud-group">
          <span class="night-hud-badge" id="hud-clock">22:00</span>
          <span class="night-hud-level" id="hud-level">Ніч 1</span>
          <span class="night-hud-meta" id="hud-light">Вечір</span>
        </div>

        <div class="night-hud-group">
          <span class="night-hud-stat">Здоров’я: <strong id="hud-hp">100%</strong></span>
          <span class="night-hud-stat">Хата: <strong id="hud-house">4 / 4</strong></span>
          <span class="night-hud-stat">Бак: <strong id="hud-water">—</strong></span>
        </div>

        <div class="night-hud-sound">
          <button type="button" class="night-sound-btn" id="hud-sound-btn"></button>
          <button type="button" class="night-sound-btn" id="hud-alarm-btn"></button>
        </div>

        <div class="night-hud-hint" id="hud-hint">Підійди до ноутбука [E]</div>
      </div>
      <div class="night-hud-alert hidden" id="hud-alert"></div>
    `;

    this.clockEl = container.querySelector('#hud-clock') as HTMLElement;
    this.lightEl = container.querySelector('#hud-light') as HTMLElement;
    this.hpEl = container.querySelector('#hud-hp') as HTMLElement;
    this.houseEl = container.querySelector('#hud-house') as HTMLElement;
    this.waterEl = container.querySelector('#hud-water') as HTMLElement;
    this.hintEl = container.querySelector('#hud-hint') as HTMLElement;
    this.alertEl = container.querySelector('#hud-alert') as HTMLElement;
    this.levelEl = container.querySelector('#hud-level') as HTMLElement;

    // Кнопки звуку: усі звуки / тільки сирена
    this.soundBtn = container.querySelector('#hud-sound-btn') as HTMLButtonElement;
    this.alarmBtn = container.querySelector('#hud-alarm-btn') as HTMLButtonElement;
    this.soundBtn.addEventListener('click', () => {
      if (toggleMute()) stopAlarm();
      this.syncSoundButtons();
      this.soundBtn.blur(); // щоб пробіл/E не «натискали» кнопку ще раз
    });
    this.alarmBtn.addEventListener('click', () => {
      toggleAlarmMute();
      this.syncSoundButtons();
      this.alarmBtn.blur();
    });
    this.syncSoundButtons();
  }

  private soundBtn: HTMLButtonElement;
  private alarmBtn: HTMLButtonElement;

  /** Оновлює написи на кнопках (викликати й після клавіші [M]). */
  syncSoundButtons(): void {
    const muted = isMuted();
    this.soundBtn.textContent = muted ? 'Звук: вимк. [M]' : 'Звук: увімк. [M]';
    this.soundBtn.classList.toggle('is-off', muted);
    this.alarmBtn.textContent = isAlarmMuted() ? 'Сирена: вимк.' : 'Сирена: увімк.';
    this.alarmBtn.classList.toggle('is-off', isAlarmMuted());
    this.alarmBtn.disabled = muted;
  }

  /** Червоний рядок-тривога на кілька секунд (новий осередок тощо). */
  showAlert(text: string, ms = 5000): void {
    this.alertEl.textContent = text;
    this.alertEl.classList.remove('hidden');
    if (this.alertTimer !== null) window.clearTimeout(this.alertTimer);
    this.alertTimer = window.setTimeout(() => this.alertEl.classList.add('hidden'), ms);
  }

  setHint(text: string): void {
    if (this.hintEl.textContent !== text) {
      this.hintEl.textContent = text;
    }
  }

  update(session: NightSession): void {
    this.clockEl.textContent = session.clockText;
    const light = session.lightLevel;
    this.lightEl.textContent = light >= 0.4 ? 'Світанок' : light >= 0.15 ? 'Сутінок' : 'Ніч';
    this.hpEl.textContent = `${Math.round(session.heroHp)}%`;
    this.houseEl.textContent = `${session.countMainHouseAlive()} / 4`;
    this.waterEl.textContent = `${session.hoseWater} / ${session.hoseMax}`;
    this.levelEl.textContent = `Ніч ${session.difficulty.level}`;
  }
}
