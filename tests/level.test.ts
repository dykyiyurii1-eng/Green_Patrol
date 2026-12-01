import { describe, it, expect } from 'vitest';
import {
  SimulationGrid,
  CellState,
  TerrainType,
  simulationStep,
  createMulberry32,
  dropWater,
  crewExtinguish,
} from '../src/simulation';
import { LEVEL_1, LEVEL_1_HARD } from '../src/content/levels/level1';

const calm = { windSpeed: 0, windDirectionDeg: 90, humidity: 10 };

describe('Гасіння: скид води і бригади', () => {
  it('скид гасить вогонь у «ромбі» і робить землю мокрою', () => {
    const g = new SimulationGrid(10, 10);
    g.state[g.getIndex(5, 5)] = CellState.BURNING;
    g.state[g.getIndex(5, 3)] = CellState.BURNING; // теж у ромбі (|dy| = 2)

    expect(dropWater(g, 5, 5)).toBe(2);
    expect(g.state[g.getIndex(5, 5)]).toBe(CellState.BURNED);
    expect(g.wetTicks[g.getIndex(6, 5)]).toBeGreaterThan(0);
    expect(g.wetTicks[g.getIndex(7, 7)]).toBe(0); // кут поза ромбом
  });

  it('мокра клітинка не займається, поки не висохне', () => {
    const g = new SimulationGrid(3, 1);
    g.state[g.getIndex(0, 0)] = CellState.BURNING;
    g.wetTicks[g.getIndex(1, 0)] = 50;
    const rng = createMulberry32(1);
    for (let i = 0; i < 20; i++) {
      g.state[g.getIndex(0, 0)] = CellState.BURNING; // сусід горить увесь час
      g.burnTicks[g.getIndex(0, 0)] = 0;
      simulationStep(g, calm, rng);
    }
    expect(g.state[g.getIndex(1, 0)]).toBe(CellState.UNBURNED);
  });

  it('бригада не гасить у радіаційній зоні', () => {
    const g = new SimulationGrid(5, 5);
    g.state[g.getIndex(2, 2)] = CellState.BURNING;
    g.state[g.getIndex(3, 2)] = CellState.BURNING;
    g.hazard[g.getIndex(3, 2)] = 1;

    expect(crewExtinguish(g, 2, 2)).toBe(1);
    expect(g.state[g.getIndex(3, 2)]).toBe(CellState.BURNING);
  });
});

describe('Рівень 1 · Чорнобиль 2020', () => {
  it('карта: 6 об’єктів, радіаційні зони, осередки пожежі', () => {
    const g = new SimulationGrid(30, 30);
    LEVEL_1.init(g);
    expect(g.countHouses()).toBe(6);
    expect(g.hazard.some((v) => v === 1)).toBe(true);
    expect(g.countBurning()).toBeGreaterThan(0);
  });

  it('факти мають джерела', () => {
    for (const s of LEVEL_1.level!.sources) expect(s.url.startsWith('https://')).toBe(true);
  });

  it('складний варіант справді складніший', () => {
    const n = LEVEL_1.level!;
    const h = LEVEL_1_HARD.level!;
    expect(h.sorties).toBeLessThan(n.sorties);
    expect(h.crews).toBeLessThan(n.crews);
    expect(h.rain.atTick).toBeGreaterThan(n.rain.atTick);
  });

  it('баланс: без дій гравця об’єкти ЧАЕС згорають', () => {
    const g = new SimulationGrid(30, 30);
    LEVEL_1.init(g);
    const env = { ...LEVEL_1.env };
    const rng = createMulberry32(LEVEL_1.seed);
    for (let t = 0; t < LEVEL_1.level!.maxTicks && g.countBurning() > 0; t++) {
      if (t === LEVEL_1.level!.rain.atTick) env.humidity = LEVEL_1.level!.rain.humidity;
      simulationStep(g, env, rng);
    }
    expect(g.countUnburnedHouses()).toBeLessThan(g.countTerrain(TerrainType.HOUSES));
  });
});