import { SimulationGrid, TerrainType, CellState } from '../../simulation';
import type { ScenarioDefinition } from '../scenarios';
import type { LevelConfig } from './types';

// =====================================================================
// РІВЕНЬ 1 · Чорнобильська зона відчуження, квітень 2020
//
// Одна з наймасштабніших лісових пожеж в історії незалежної України:
// за супутниковими даними близько 47 тис. га. Гравець отримує ті самі
// засоби, якими її гасили: авіацію, наземні бригади, мінералізовані
// смуги — і дощ, який зрештою допоміг рятувальникам.
//
// Усі факти у вікні — з джерел, перелічених у SOURCES нижче.
// =====================================================================

const SOURCES: LevelConfig['sources'] = [
  {
    title: 'ДСНС / Суспільне: «Дощ і рятувальники загасили пожежу у Чорнобилі»',
    url: 'https://suspilne.media/26748-dos-i-ratuvalniki-zagasili-pozezu-u-cornobili-zvit-dsns/',
  },
  {
    title: 'LB.ua: «Пожежу в Чорнобильській зоні загасили» (14.04.2020)',
    url: 'https://lb.ua/society/2020/04/14/455309_pozhar_chernobilskoy_zone_potushen.html',
  },
  {
    title: '24 Канал: ситуація станом на 16 квітня 2020',
    url: 'https://24tv.ua/pozhezhu_v_chornobili_vdalosya_zagasiti_n1325962',
  },
  {
    title: 'НУБіП, Центр моніторингу пожеж: прес-реліз 07.04.2020',
    url: 'https://nubip.edu.ua/sites/default/files/u184/pres_reliz_chornob_pozhezha_centr_monit_pozhezh_7_04_20.pdf',
  },
  {
    title: 'Радіо Свобода: як гасили пожежі біля ЧАЕС',
    url: 'https://www.radiosvoboda.org/a/how-ukrainian-firefighters-battled-wildfires-around-chernobyl/30553233.html',
  },
  {
    title: 'Wikipedia: 2020 Chernobyl Exclusion Zone wildfires',
    url: 'https://en.wikipedia.org/wiki/2020_Chernobyl_Exclusion_Zone_wildfires',
  },
];

const PAGES: LevelConfig['pages'] = [
  {
    heading: 'Що сталося',
    points: [
      '4 квітня 2020 року в зоні відчуження ЧАЕС спалахнула пожежа. Поліція затримала двох підозрюваних у підпалі.',
      '4–5 квітня західний і північно-західний вітер посилився до 5–8 м/с — і вогонь швидко пішов сухими лісами Полісся.',
      'За супутниковими даними, вогонь пройшов близько 47 тис. га — майже 500 км². Це одна з наймасштабніших лісових пожеж в історії України.',
      'Вогонь підійшов до ЧАЕС, а на окремих ділянках гасіння ускладнював підвищений радіаційний фон.',
    ],
  },
  {
    heading: 'Як її гасили',
    points: [
      'Пожежна авіація ДСНС скидала воду з повітря: лише 13 квітня — 227 вильотів і 500 т води.',
      'На землі працювали сотні рятувальників і техніка. Навіть 16 квітня, коли догашували тління, — 530 людей і 103 одиниці техніки.',
      'Головне вдалося: вогонь не пустили до складів боєприпасів, «Укриття», «Вектора», розподільчої електростанції ЧАЕС і сховища радіоактивних відходів.',
      '14 квітня відкрите горіння зупинили — дуже допоміг дощ. Тління гасили ще кілька днів.',
    ],
  },
];

const REALITY: LevelConfig['reality'] = {
  objects: 'усі вціліли',
  area: '≈ 47 тис. га (майже 500 км²)',
  aviation: '227 вильотів і 500 т води лише за 13 квітня',
  ending: 'рятувальники, авіація і дощ (14 квітня)',
};

/** Позначити прямокутник як радіаційну зону (бригади туди не заходять). */
function markHazard(grid: SimulationGrid, x0: number, y0: number, w: number, h: number): void {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      if (grid.inBounds(x, y)) grid.hazard[grid.getIndex(x, y)] = 1;
    }
  }
}

/** Карта: захід — заплава й ліси, де почалася пожежа; схід — ЧАЕС і Прип'ять. */
function initChornobylZone(grid: SimulationGrid): void {
  const { height } = grid;
  const set = (x: number, y: number, t: TerrainType): void => {
    if (grid.inBounds(x, y)) grid.terrain[grid.getIndex(x, y)] = t;
  };

  // Соснові ліси Полісся
  grid.terrain.fill(TerrainType.FOREST);

  // Заплава на заході: суха торішня трава й кущі (займаються найлегше)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < 6; x++) {
      set(x, y, (x + y) % 3 === 0 ? TerrainType.BUSHES : TerrainType.GRASS);
    }
  }

  // Перелоги — колишні поля, що заросли сухою травою й чагарником
  for (let y = 1; y <= 5; y++) for (let x = 8; x <= 12; x++) set(x, y, TerrainType.GRASS);
  for (let y = 24; y <= 28; y++) for (let x = 13; x <= 17; x++) set(x, y, TerrainType.BUSHES);

  // Річка Прип'ять на сході
  for (let y = 0; y < height; y++) {
    const rx = Math.round(27 + Math.sin(y / 4));
    set(rx, y, TerrainType.WATER);
    set(rx + 1, y, TerrainType.WATER);
  }

  // Розчищений майданчик ЧАЕС (трава горить повільніше за ліс)
  for (let y = 9; y <= 19; y++) {
    for (let x = 19; x <= 25; x++) {
      if (grid.terrain[grid.getIndex(x, y)] !== TerrainType.WATER) set(x, y, TerrainType.GRASS);
    }
  }

  // Дорога до станції з південного заходу
  for (let x = 10; x <= 24; x++) set(x, 21, TerrainType.ROAD);
  for (let y = 19; y <= 21; y++) set(19, y, TerrainType.ROAD);

  // Об'єкти ЧАЕС, які треба вберегти (на карті — «будиночки»)
  const objects = [
    { x: 20, y: 11 },
    { x: 23, y: 11 },
    { x: 21, y: 14 },
    { x: 24, y: 14 },
    { x: 20, y: 17 },
    { x: 23, y: 17 },
  ];
  for (const o of objects) set(o.x, o.y, TerrainType.HOUSES);

  // Мокрі береги річки не горять
  grid.generateWetShorelines();

  // Ділянки з підвищеним радіаційним фоном: сюди — лише авіація
  markHazard(grid, 13, 7, 5, 7);
  markHazard(grid, 7, 22, 4, 4);

  // Осередки пожежі на заході зони
  const fires = [
    { x: 2, y: 7 },
    { x: 3, y: 7 },
    { x: 2, y: 8 },
    { x: 3, y: 9 },
    { x: 3, y: 23 },
  ];
  for (const f of fires) grid.state[grid.getIndex(f.x, f.y)] = CellState.BURNING;
}

function makeLevel1(hard: boolean): ScenarioDefinition {
  const level: LevelConfig = {
    menuLabel: hard ? 'Рівень 1+ · Чорнобиль 2020 (складно)' : 'Рівень 1 · Чорнобиль 2020',
    difficulty: hard ? 'hard' : 'normal',
    objectsName: "об'єкти ЧАЕС",
    tickMs: hard ? 800 : 1000,
    maxTicks: 120,
    sorties: hard ? 5 : 8,
    sortieCooldown: hard ? 8 : 6,
    crews: hard ? 6 : 10,
    // Баланс підібрано симуляцією: без дій згорають усі об'єкти,
    // уважна гра рятує всі (на складному — майже всі)
    rain: { atTick: hard ? 30 : 24, humidity: 95 },
    pages: PAGES,
    reality: REALITY,
    sources: SOURCES,
  };

  return {
    id: hard ? 'level1-chornobyl-hard' : 'level1-chornobyl',
    name: level.menuLabel,
    description: hard
      ? 'Складний варіант: менше вильотів і бригад, сильніший вітер, дощ прийде пізніше. Збережіть усі об’єкти ЧАЕС!'
      : 'Квітень 2020. Вітер жене пожежу із заходу зони відчуження просто на ЧАЕС. Гасіть наживо: авіація, бригади, смуги — і протримайтеся до дощу!',
    env: {
      windSpeed: hard ? 8 : 6.5, // у реальності 5–8 м/с
      windDirectionDeg: 110, // західний–північно-західний вітер дме на схід-південний схід
      humidity: hard ? 22 : 30,
    },
    seed: 20200404, // дата початку пожежі
    budget: {
      totalBudget: hard ? 28 : 40,
      firebreakCostPerCell: 2,
      watchTowerCost: 18,
    },
    init: initChornobylZone,
    level,
  };
}

export const LEVEL_1 = makeLevel1(false);
export const LEVEL_1_HARD = makeLevel1(true);