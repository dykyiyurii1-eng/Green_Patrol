import { SimulationGrid } from './grid';
import { CellState, TerrainType } from './types';

// =====================================================================
// Гасіння пожежі «наживо»: скид води з літака і робота наземної бригади.
// Чиста логіка без DOM, тому її легко тестувати у Vitest.
//
// Що робить вода з клітинкою:
//   • BURNING  -> BURNED  (вогонь погашено, але ділянка вже обвуглена);
//   • UNBURNED -> мокра на N ходів (grid.wetTicks), мокра не займається.
// =====================================================================

/** Скільки ходів земля лишається мокрою після скиду з літака. */
export const DROP_WET_TICKS = 12;
/** Скільки ходів земля мокра після рукавів наземної бригади. */
export const CREW_WET_TICKS = 5;

/** Полити одну клітинку. Повертає true, якщо тут погашено вогонь. */
function soak(grid: SimulationGrid, x: number, y: number, wetTicks: number): boolean {
  if (!grid.inBounds(x, y)) return false;
  const i = grid.getIndex(x, y);
  if (grid.state[i] === CellState.BURNING) {
    grid.state[i] = CellState.BURNED;
    return true;
  }
  if (grid.state[i] === CellState.UNBURNED && grid.terrain[i] !== TerrainType.WATER) {
    grid.wetTicks[i] = Math.max(grid.wetTicks[i], wetTicks);
  }
  return false;
}

/**
 * Скид води з літака: «ромб» радіусом 2 навколо точки (13 клітинок).
 * Повертає кількість погашених клітинок.
 */
export function dropWater(
  grid: SimulationGrid,
  cx: number,
  cy: number,
  wetTicks: number = DROP_WET_TICKS
): number {
  let extinguished = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > 2) continue;
      if (soak(grid, cx + dx, cy + dy, wetTicks)) extinguished++;
    }
  }
  return extinguished;
}

/**
 * Наземна бригада: квадрат 3×3 навколо точки (крім радіаційних клітинок).
 * Повертає кількість погашених клітинок.
 */
export function crewExtinguish(
  grid: SimulationGrid,
  cx: number,
  cy: number,
  wetTicks: number = CREW_WET_TICKS
): number {
  let extinguished = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      // У радіаційні зони бригада не заходить — навіть краєм квадрата
      if (grid.inBounds(x, y) && grid.hazard[grid.getIndex(x, y)]) continue;
      if (soak(grid, x, y, wetTicks)) extinguished++;
    }
  }
  return extinguished;
}