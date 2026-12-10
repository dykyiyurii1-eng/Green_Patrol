import { NightSession, HOSE_MAX_WATER } from '../../simulation/night';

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

  constructor(container: HTMLElement) {
    container.innerHTML = `
      <div class="night-hud-bar">
        <div class="night-hud-group">
          <span class="night-hud-badge" id="hud-clock">22:00</span>
          <span class="night-hud-meta" id="hud-light">Вечір</span>
        </div>

        <div class="night-hud-group">
          <span class="night-hud-stat">Здоров’я: <strong id="hud-hp">100%</strong></span>
          <span class="night-hud-stat">Хата: <strong id="hud-house">4 / 4</strong></span>
          <span class="night-hud-stat">Бак: <strong id="hud-water">${HOSE_MAX_WATER} / ${HOSE_MAX_WATER}</strong></span>
        </div>

        <div class="night-hud-hint" id="hud-hint">Підійди до ноутбука [E]</div>
      </div>
    `;

    this.clockEl = container.querySelector('#hud-clock') as HTMLElement;
    this.lightEl = container.querySelector('#hud-light') as HTMLElement;
    this.hpEl = container.querySelector('#hud-hp') as HTMLElement;
    this.houseEl = container.querySelector('#hud-house') as HTMLElement;
    this.waterEl = container.querySelector('#hud-water') as HTMLElement;
    this.hintEl = container.querySelector('#hud-hint') as HTMLElement;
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
    this.waterEl.textContent = `${session.hoseWater} / ${HOSE_MAX_WATER}`;
  }
}
