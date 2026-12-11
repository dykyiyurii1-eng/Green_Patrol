import { describe, it, expect } from 'vitest';
import {
  NightSession,
  NIGHT_TOTAL_MS,
  MS_PER_GAME_HOUR,
  formatNightClock,
  light,
  difficultyFor,
} from '../src/simulation/night';

function runScriptedDefense(seed: number): NightSession {
  const s = new NightSession(seed);

  // На старті будуємо мінералізовану смугу перед маєтком (x = 19, y = 9..20)
  for (let y = 9; y <= 20; y++) {
    s.bulldoze(19, y);
  }
  // Встановлюємо розпилювач біля головної хати
  s.placeSprinkler(22, 15);

  // Симулюємо 8 хвилин і за можливості скидаємо воду з літака на активний фронт
  for (let t = 0; t < NIGHT_TOTAL_MS; t += 1000) {
    if (s.status() !== 'running') break;

    if (s.sortiesLeft > 0 && s.sortieCooldownMs === 0 && t >= 60_000) {
      // Шукаємо найсхіднішу палаючу клітинку, щоб збити фронт
      let targetX = -1;
      let targetY = -1;
      for (let y = 0; y < s.grid.height; y++) {
        for (let x = 0; x < s.grid.width; x++) {
          if (s.grid.state[s.grid.getIndex(x, y)] === 1 && x > targetX) {
            targetX = x;
            targetY = y;
          }
        }
      }
      if (targetX >= 0) {
        s.dropWater(targetX, targetY);
      }
    }
    s.update(1000);
  }

  return s;
}

describe('NightSession core rules & clock', () => {
  it('advances clock from 22:00 to 06:00 over 8 real minutes', () => {
    const s = new NightSession(104729);
    expect(s.clockText).toBe('22:00');
    expect(formatNightClock(0)).toBe('22:00');
    expect(formatNightClock(2 * MS_PER_GAME_HOUR)).toBe('00:00');
    expect(formatNightClock(NIGHT_TOTAL_MS)).toBe('06:00');

    expect(light(23)).toBeLessThan(light(22));
    expect(light(6)).toBeGreaterThan(light(2));

    // Тепер перемога настає раніше: коли вогонь повністю згасає
    const defended = runScriptedDefense(104729);
    expect(defended.status()).toBe('won');
    expect(defended.isFireOut()).toBe(true);
  });

  it('is not won while fire is still burning or new fire waves are pending', () => {
    const s = new NightSession(104729);
    s.update(1000);
    expect(s.status()).toBe('running');
    expect(s.isFireOut()).toBe(false);
  });

  it('produces identical outcome for identical seed and actions', () => {
    const a = runScriptedDefense(104729);
    const b = runScriptedDefense(104729);

    expect(a.status()).toBe(b.status());
    expect(a.stats()).toEqual(b.stats());
    expect(Array.from(a.grid.state)).toEqual(Array.from(b.grid.state));
  });

  it('loses the main house before 06:00 when player takes no action', () => {
    const s = new NightSession(104729);
    for (let t = 0; t < NIGHT_TOTAL_MS; t += 1000) {
      s.update(1000);
      if (s.status() !== 'running') break;
    }
    expect(s.status()).toBe('lost-house');
  });

  it('saves the main house until 06:00 with scripted bulldoze, sprinkler and water drops', () => {
    const s = runScriptedDefense(104729);
    expect(s.status()).toBe('won');
    expect(s.isMainHouseAlive()).toBe(true);
  });

  it('damages hero HP when standing next to active fire in yard, and does not when far away', () => {
    const s = new NightSession(104729);
    s.heroLocation = 'yard';

    // Знаходимо активну палаючу клітинку
    let fireX = 1;
    let fireY = 14;
    for (let i = 0; i < s.grid.size; i++) {
      if (s.grid.state[i] === 1) {
        const c = s.grid.getCoords(i);
        fireX = c.x;
        fireY = c.y;
        break;
      }
    }

    // Далеко від вогню — здоров'я повне
    s.heroCell = { x: 25, y: 15 };
    s.update(1000);
    expect(s.heroHp).toBe(100);

    // У сусідній клітинці з вогнем — здоров'я падає
    s.heroCell = { x: fireX + 1, y: fireY };
    s.update(1000);
    expect(s.heroHp).toBeLessThan(100);
  });

  it('hose spray puts out fire 2 cells ahead and wets the rest so it cannot ignite', () => {
    const s = new NightSession(7);
    const g = s.grid;
    const burning = g.getIndex(10, 10);
    g.state[burning] = 1; // BURNING
    const grass = g.getIndex(11, 11);
    g.terrain[grass] = 1; // GRASS
    g.state[grass] = 0; // UNBURNED
    const res = s.hoseSpray(9, 10, 1, 0); // стоїмо зліва, б'ємо вправо

    expect(res.ok).toBe(true);
    expect(res.extinguished).toBe(1);
    expect(g.state[burning]).toBe(2); // BURNED — палива більше немає
    expect(res.cells.length).toBe(6);
    expect(g.wetTicks[grass]).toBeGreaterThan(0); // мокра трава не займеться
  });

  it('hose spray does nothing with an empty tank', () => {
    const s = new NightSession(7);
    s.hoseWater = 0;
    expect(s.hoseSpray(9, 10, 1, 0).ok).toBe(false);
  });

  it('each next night is harder: less water, planes and budget, more fire', () => {
    const d1 = difficultyFor(1);
    const d3 = difficultyFor(3);
    expect(d3.budget).toBeLessThan(d1.budget);
    expect(d3.hoseMax).toBeLessThan(d1.hoseMax);
    expect(d3.sorties).toBeLessThanOrEqual(d1.sorties);
    expect(d3.humidity).toBeLessThan(d1.humidity);
    expect(d3.waves.length).toBeGreaterThan(d1.waves.length);
    expect(d3.extraSeats).toBeGreaterThan(d1.extraSeats);

    const s = new NightSession(1, 3);
    expect(s.hoseWater).toBe(d3.hoseMax);
    expect(s.budgetTotal).toBe(d3.budget);
  });

  it('survives with scripted defense across 10 different seeds', () => {
    let wins = 0;
    for (let i = 0; i < 10; i++) {
      const res = runScriptedDefense(104729 + i * 17);
      if (res.status() === 'won') wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(8);
  });
});
