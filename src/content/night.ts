import { SimulationGrid, TerrainType, CellState, EnvironmentState } from '../simulation';

export interface WindSlot {
  fromHourOffset: number; // Годин від 22:00 (0..8)
  windSpeed: number;
  windDirectionDeg: number;
  label: string;
}

export interface CellCoord {
  x: number;
  y: number;
}

export const ESTATE_MAIN_HOUSE: readonly CellCoord[] = [
  { x: 23, y: 14 },
  { x: 24, y: 14 },
  { x: 23, y: 15 },
  { x: 24, y: 15 },
];

export const ESTATE_BARN: readonly CellCoord[] = [
  { x: 22, y: 18 },
  { x: 23, y: 18 },
];

export const ESTATE_WOODPILE: CellCoord = { x: 22, y: 15 };
export const ESTATE_WELL: CellCoord = { x: 25, y: 13 };
export const ESTATE_YARD_ENTRY: CellCoord = { x: 23, y: 16 };

// Початкова погода на 22:00: вітер дує зі заходу прямо на маєток
export const NIGHT_INITIAL_ENV: Readonly<EnvironmentState> = {
  windSpeed: 7.5,
  windDirectionDeg: 90, // на Схід
  humidity: 32,
};

// Прогноз вітру на ніч (один різкий поворот близько 02:00)
export const NIGHT_WIND_SCHEDULE: readonly WindSlot[] = [
  { fromHourOffset: 0, windSpeed: 7.5, windDirectionDeg: 90, label: '22:00 · 7.5 м/с, Схід' },
  { fromHourOffset: 2, windSpeed: 8.5, windDirectionDeg: 95, label: '00:00 · 8.5 м/с, Схід' },
  { fromHourOffset: 4, windSpeed: 9.0, windDirectionDeg: 65, label: '02:00 · 9.0 м/с, Пн-Сх (порив!)' },
  { fromHourOffset: 6, windSpeed: 5.5, windDirectionDeg: 80, label: '04:00 · 5.5 м/с, Схід' },
];

export const NIGHT_INTRO_STORY = {
  title: 'Ніч пожежі',
  paragraphs: [
    'Ви живете у віддаленому лісовому маєтку. Зв’язку немає, але у вашому розпорядженні — власна пожежна авіація з водою, бульдозер, розпилювач та камери по периметру.',
    'О 22:00 спрацьовує сирена: на західній околиці лісу спалахнула пожежа, а вітер жене полум’я просто на маєток. Протримайтеся до 06:00 ранку та врятуйте будинок і себе.',
  ],
};

/**
 * Ініціалізує карту маєтку 30×30.
 * Початковий осередок вогню обирається через rng на дальньому (західному) боці.
 */
export function initNightEstate(grid: SimulationGrid, rng: () => number): void {
  const { width, height } = grid;
  const set = (x: number, y: number, t: TerrainType): void => {
    if (grid.inBounds(x, y)) grid.terrain[grid.getIndex(x, y)] = t;
  };

  grid.terrain.fill(TerrainType.FOREST);
  grid.density.fill(1.0);
  grid.state.fill(CellState.UNBURNED);
  grid.burnTicks.fill(0);
  grid.wetTicks.fill(0);
  grid.watchTowers = [];

  // Сухі кущі на заході та в центрі (прискорюють фронт)
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < 16; x++) {
      if ((x * 3 + y * 2) % 5 === 0) {
        set(x, y, TerrainType.BUSHES);
      }
    }
  }

  // Неглибока річка посередині карти, але з перериванням / мостом по центру, щоб вогонь міг обійти без дій гравця
  for (let y = 0; y < height; y++) {
    if (y >= 11 && y <= 18) continue; // Сухий перешийок навпроти маєтку
    const rx = Math.round(14 + Math.sin(y / 3));
    set(rx, y, TerrainType.WATER);
  }

  // Дорога зі заходу до маєтку
  for (let x = 0; x < width; x++) {
    set(x, 16, TerrainType.ROAD);
  }

  // Двір маєтку (трава)
  for (let y = 12; y <= 19; y++) {
    for (let x = 21; x <= 26; x++) {
      if (grid.terrain[grid.getIndex(x, y)] !== TerrainType.ROAD) {
        set(x, y, TerrainType.GRASS);
      }
    }
  }

  // Головна хата 2×2
  for (const c of ESTATE_MAIN_HOUSE) {
    set(c.x, c.y, TerrainType.HOUSES);
  }

  // Сарай
  for (const c of ESTATE_BARN) {
    set(c.x, c.y, TerrainType.HOUSES);
  }

  // Дровітня біля хати (підвищена щільність палива до перенесення)
  grid.density[grid.getIndex(ESTATE_WOODPILE.x, ESTATE_WOODPILE.y)] = 1.6;

  // Криниця у дворі
  set(ESTATE_WELL.x, ESTATE_WELL.y, TerrainType.WATER);

  grid.generateWetShorelines();

  // Вогонь стартує на західному краї у точці, обраній через rng
  const startY = 11 + Math.floor(rng() * 7); // y = 11..17
  const ignitionCells = [
    { x: 1, y: startY },
    { x: 1, y: startY + 1 },
    { x: 2, y: startY },
  ];
  for (const pt of ignitionCells) {
    if (grid.inBounds(pt.x, pt.y) && grid.terrain[grid.getIndex(pt.x, pt.y)] !== TerrainType.WATER) {
      grid.state[grid.getIndex(pt.x, pt.y)] = CellState.BURNING;
    }
  }
}
