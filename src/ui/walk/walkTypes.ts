import Phaser from 'phaser';
import { colorNum } from '../theme';
import type { SceneLocationKind } from '../../content/survivalStory';

export interface WalkOptions {
  parent: HTMLElement;
  stepIndex: number;
  totalSteps: number;
  stepTitle: string;
  locationName: string;
  sceneType: SceneLocationKind;
  isObjectiveInThisScene: boolean;
  canSwitchLocation: boolean;
  guideHint: string;
  nearHint: string;
  onNearChange: (near: boolean) => void;
  onStatusChange?: (text: string, canInteract: boolean) => void;
  onInteract: () => void;
  onSwitchLocation?: () => void;
  /** Персонаж зайшов у вогонь: показати поразку з поясненням причини */
  onDeath?: (reason: string) => void;
}

/**
 * «Вогонь має вбивати».
 * Якщо тіло персонажа перетинає будь-яку зону з групи fireZones —
 * гра зупиняється, камера трясеться й спалахує, і через пів секунди
 * викликається opts.onDeath(reason) — SurvivalMode показує екран поразки.
 */
export function killOnTouch(
  scene: Phaser.Scene,
  hero: HeroRig,
  fireZones: Phaser.Physics.Arcade.StaticGroup,
  opts: WalkOptions,
  reason: string
): void {
  let dead = false; // щоб смерть спрацювала один раз, а не 60 разів на секунду
  scene.physics.add.overlap(hero.container, fireZones, () => {
    if (dead) return;
    dead = true;
    scene.physics.pause(); // персонаж більше не рухається
    const fire = colorNum('fire');
    scene.cameras.main.shake(300, 0.012);
    scene.cameras.main.flash(350, (fire >> 16) & 255, (fire >> 8) & 255, fire & 255);
    scene.time.delayedCall(450, () => opts.onDeath?.(reason));
  });
}

export interface LandmarkSpot {
  start: { x: number; y: number };
  station: { x: number; y: number };
  thoughtBubble: string;
}

// Маршрут по двору та околицях відповідно до 15 кроків сценарію «Суха хвиля»
export const ROUTE_SPOTS: Record<number, LandmarkSpot> = {
  0: {
    start: { x: 19, y: 5 }, // Ґанок хати
    station: { x: 17, y: 8 }, // Паркан з сухою травою
    thoughtBubble: 'Ну й пекло... Біля паркану купа сухої трави.',
  },
  1: {
    start: { x: 18, y: 7 },
    station: { x: 22, y: 8 }, // За сараєм
    thoughtBubble: 'За сараєм лежать старі шини й солярка...',
  },
  2: {
    start: { x: 20, y: 6 },
    station: { x: 18, y: 5 }, // Периметр біля хати
    thoughtBubble: 'Земля під стінами пересохла в пил...',
  },
  3: {
    start: { x: 18, y: 6 },
    station: { x: 23, y: 11 }, // Межа городу біля тину
    thoughtBubble: 'Сусід каже, що за посадкою стерню палять!',
  },
  4: {
    start: { x: 20, y: 10 },
    station: { x: 15, y: 10 }, // Край вулиці / подвір'я
    thoughtBubble: 'Сивий стовп диму за лісосмугою піднявся!',
  },
  5: {
    start: { x: 5, y: 4 },
    station: { x: 7, y: 2 }, // Стіл у хаті
    thoughtBubble: 'Дим густішає! Треба зібрати документи.',
  },
  6: {
    start: { x: 6, y: 3 },
    station: { x: 2, y: 6 }, // Піч / щиток у хаті
    thoughtBubble: 'Світло мигнуло... Треба перевірити газ і щиток.',
  },
  7: {
    start: { x: 3, y: 5 },
    station: { x: 2, y: 3 }, // Вікно в хаті
    thoughtBubble: 'На горизонті заграва! У чому вибігати?',
  },
  8: {
    start: { x: 2, y: 2 },
    station: { x: 10, y: 4 }, // Двері в задимленому коридорі
    thoughtBubble: 'У сінях повно диму! Треба до виходу!',
  },
  9: {
    start: { x: 19, y: 5 }, // Поріг хати
    station: { x: 17, y: 9 }, // Ворота подвір'я
    thoughtBubble: 'Іскри летять на двір і стріху хліва!',
  },
  10: {
    start: { x: 16, y: 9 },
    station: { x: 15, y: 9 }, // Край дороги на схід від містка (суходіл)
    thoughtBubble: 'Полум’я жене вправо, аж трава лягає! Куди бігти?',
  },
  11: {
    start: { x: 12, y: 9 }, // Західний берег за містком (суходіл)
    station: { x: 8, y: 7 }, // Підніжжя пагорба
    thoughtBubble: 'Попереду крутий пагорб, знизу вогонь підбирається!',
  },
  12: {
    start: { x: 9, y: 11 },
    station: { x: 12, y: 14 }, // Низина в диму
    thoughtBubble: 'Хвиля гарячого диму котиться по низині!',
  },
  13: {
    start: { x: 15, y: 12 }, // Східний берег після переходу
    station: { x: 17, y: 14 }, // Розвилка: оранка та кущі
    thoughtBubble: 'Дорогу відрізано! Ліворуч кущі, прямо — гола оранка.',
  },
  14: {
    start: { x: 16, y: 14 }, // Вигоріле поле (суходіл)
    station: { x: 18, y: 13 }, // Дорога до рятувальників (суходіл)
    thoughtBubble: 'Гуркіт стих... Он проблиски пожежної машини!',
  },
};

// Генерація текстур тайлів через нативний HTML5 Canvas
export function ensureWalkTextures(scene: Phaser.Scene, T: number): void {
  if (scene.textures.exists('tile-grass')) return;

  const makeTex = (
    key: string,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D) => void
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    draw(ctx);
    scene.textures.addCanvas(key, canvas);
  };

  // --- Вуличні тайли (сонячний літній день під час посухи) ---
  makeTex('tile-grass', T, T, (ctx) => {
    ctx.fillStyle = '#73a84f';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#89be62';
    ctx.fillRect(8, 10, 3, 5);
    ctx.fillRect(32, 28, 3, 5);
    ctx.fillRect(18, 38, 3, 4);
  });

  makeTex('tile-scrub', T, T, (ctx) => {
    ctx.fillStyle = '#bda052';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#d6b966';
    ctx.beginPath();
    ctx.arc(14, 16, 6, 0, Math.PI * 2);
    ctx.arc(34, 30, 7, 0, Math.PI * 2);
    ctx.arc(22, 36, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  makeTex('tile-path', T, T, (ctx) => {
    ctx.fillStyle = '#c4a67c';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#ad8e64';
    ctx.fillRect(6, 12, 8, 3);
    ctx.fillRect(28, 32, 10, 3);
  });

  for (let f = 0; f < 2; f++) {
    makeTex(`tile-water-${f}`, T, T, (ctx) => {
      ctx.fillStyle = '#285670';
      ctx.fillRect(0, 0, T, T);
      ctx.fillStyle = '#3d7da1';
      ctx.fillRect(f === 0 ? 8 : 16, 14, 18, 2);
      ctx.fillRect(f === 0 ? 18 : 10, 32, 20, 2);
    });
  }

  makeTex('tile-bridge', T, T, (ctx) => {
    ctx.fillStyle = '#6e5036';
    ctx.fillRect(0, 4, T, T - 8);
    ctx.fillStyle = '#4a3523';
    for (let x = 4; x < T; x += 8) ctx.fillRect(x, 4, 2, T - 8);
    ctx.fillStyle = '#8a6646';
    ctx.fillRect(0, 4, T, 3);
    ctx.fillRect(0, T - 7, T, 3);
  });

  makeTex('tile-ash', T, T, (ctx) => {
    ctx.fillStyle = '#1e1d1c';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#2e2b29';
    ctx.fillRect(10, 14, 14, 3);
    ctx.fillRect(24, 30, 12, 3);
  });

  // --- Тайли пагорба (підвищення рельєфу, денне освітлення) ---
  makeTex('tile-hill-slope', T, T, (ctx) => {
    // Схил пагорба з терасовими горизонталями
    ctx.fillStyle = '#9e8f70';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#87785c';
    ctx.fillRect(0, 0, T, 12);
    ctx.fillStyle = '#b5a686';
    ctx.fillRect(0, 24, T, 8);
    // Камінці на схилі
    ctx.fillStyle = '#c9ba9b';
    ctx.beginPath();
    ctx.arc(12, 18, 4, 0, Math.PI * 2);
    ctx.arc(36, 32, 5, 0, Math.PI * 2);
    ctx.fill();
    // Контурна лінія горизонталі
    ctx.strokeStyle = '#6e6048';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(T, 12);
    ctx.stroke();
  });

  makeTex('tile-hill-top', T, T, (ctx) => {
    // Вершина пагорба (плато з світлішою травою та камінням)
    ctx.fillStyle = '#7ba854';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#92c268';
    ctx.fillRect(6, 6, T - 12, T - 12);
    ctx.fillStyle = '#a8a298';
    ctx.fillRect(20, 18, 8, 6);
    ctx.fillStyle = '#c4bdb2';
    ctx.fillRect(22, 16, 4, 3);
  });

  // --- Тайли оранки та кущів (крок 5) ---
  makeTex('tile-plowed', T, T, (ctx) => {
    // Гола рілля / оране поле (чорнозем без травинки з борознами)
    ctx.fillStyle = '#2b1c13';
    ctx.fillRect(0, 0, T, T);
    // Паралельні борозни
    ctx.fillStyle = '#3d281c';
    ctx.fillRect(0, 4, T, 5);
    ctx.fillRect(0, 15, T, 5);
    ctx.fillRect(0, 26, T, 5);
    ctx.fillRect(0, 37, T, 5);
    ctx.fillStyle = '#1f130b';
    ctx.fillRect(0, 9, T, 2);
    ctx.fillRect(0, 20, T, 2);
    ctx.fillRect(0, 31, T, 2);
    ctx.fillRect(0, 42, T, 2);
  });

  makeTex('tile-green-bush', T, T, (ctx) => {
    // Трава під кущем
    ctx.fillStyle = '#73a84f';
    ctx.fillRect(0, 0, T, T);
    // Густий зелений кущ
    ctx.fillStyle = '#1c4a24';
    ctx.beginPath();
    ctx.arc(24, 26, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e753b';
    ctx.beginPath();
    ctx.arc(18, 20, 12, 0, Math.PI * 2);
    ctx.arc(30, 22, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4caf50';
    ctx.beginPath();
    ctx.arc(22, 16, 7, 0, Math.PI * 2);
    ctx.fill();
  });

  makeTex('tile-tree', T, T, (ctx) => {
    ctx.fillStyle = 'rgba(20, 34, 26, 0.55)';
    ctx.beginPath();
    ctx.ellipse(24, 42, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4a3523';
    ctx.fillRect(21, 30, 6, 12);

    ctx.fillStyle = '#1f422e';
    ctx.beginPath();
    ctx.moveTo(24, 6);
    ctx.lineTo(6, 34);
    ctx.lineTo(42, 34);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2d5e42';
    ctx.beginPath();
    ctx.moveTo(24, 2);
    ctx.lineTo(10, 24);
    ctx.lineTo(38, 24);
    ctx.closePath();
    ctx.fill();
  });

  makeTex('tile-house', T, T, (ctx) => {
    ctx.fillStyle = '#736353';
    ctx.fillRect(4, 14, T - 8, T - 18);
    ctx.fillStyle = '#8c3f27';
    ctx.beginPath();
    ctx.moveTo(24, 2);
    ctx.lineTo(2, 18);
    ctx.lineTo(46, 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2b20';
    ctx.fillRect(20, 28, 8, 16);
  });

  // --- Цільний великий фермерський будинок (3х2 клітинки = 144х112 px) ---
  makeTex('building-farmhouse', T * 3, T * 2 + 16, (ctx) => {
    const W = T * 3; // 144
    const H = T * 2 + 16; // 112

    // Тінь від будинку на траві
    ctx.fillStyle = 'rgba(14, 24, 18, 0.45)';
    ctx.beginPath();
    ctx.ellipse(W / 2, H - 4, W * 0.48, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Кам'яний цоколь фундаменту
    ctx.fillStyle = '#4a3b2e';
    ctx.fillRect(8, H - 18, W - 16, 14);
    ctx.fillStyle = '#332417';
    ctx.fillRect(8, H - 6, W - 16, 3);

    // Стіни хати (світла українська мазанка з дерев'яними вінцями)
    ctx.fillStyle = '#eddcc9';
    ctx.fillRect(10, 48, W - 20, H - 66);

    // Кутові дерев'яні вінці / балки
    ctx.fillStyle = '#6e4c30';
    ctx.fillRect(10, 48, 8, H - 66);
    ctx.fillRect(W - 18, 48, 8, H - 66);
    ctx.fillStyle = '#543820';
    for (let by = 54; by < H - 20; by += 12) {
      ctx.fillRect(10, by, 8, 2);
      ctx.fillRect(W - 18, by, 8, 2);
    }

    // Вікна з лиштвами та віконницями (ліве і праве)
    const drawWindow = (wx: number, wy: number) => {
      ctx.fillStyle = '#5c3d26';
      ctx.fillRect(wx - 2, wy - 2, 28, 30);
      ctx.fillStyle = '#825838';
      ctx.fillRect(wx - 8, wy - 1, 6, 28);
      ctx.fillRect(wx + 26, wy - 1, 6, 28);
      ctx.fillStyle = '#4b7d99';
      ctx.fillRect(wx, wy, 24, 26);
      ctx.fillStyle = '#8bc3e0';
      ctx.beginPath();
      ctx.moveTo(wx + 2, wy + 2);
      ctx.lineTo(wx + 14, wy + 2);
      ctx.lineTo(wx + 2, wy + 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3b2618';
      ctx.fillRect(wx + 11, wy, 2, 26);
      ctx.fillRect(wx, wy + 12, 24, 2);
    };

    drawWindow(26, 58);
    drawWindow(94, 58);

    // Вхідні двері по центру (де персонаж виходить на подвір'я)
    ctx.fillStyle = '#4a2f1b';
    ctx.fillRect(60, 56, 24, 52);
    ctx.fillStyle = '#7a4e2d';
    ctx.fillRect(62, 58, 20, 48);
    ctx.fillStyle = '#633e22';
    ctx.fillRect(65, 62, 14, 18);
    ctx.fillRect(65, 86, 14, 18);
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.arc(78, 84, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Ґанок зі східцями
    ctx.fillStyle = '#5c4b3b';
    ctx.fillRect(54, 104, 36, 8);
    ctx.fillStyle = '#7a6552';
    ctx.fillRect(56, 102, 32, 4);

    // Дашок над ґанком
    ctx.fillStyle = '#8c3f27';
    ctx.beginPath();
    ctx.moveTo(72, 44);
    ctx.lineTo(52, 56);
    ctx.lineTo(92, 56);
    ctx.closePath();
    ctx.fill();

    // Головний дах хати (великий покатий дах на всю ширину будинку)
    ctx.fillStyle = '#783520';
    ctx.beginPath();
    ctx.moveTo(72, 2);
    ctx.lineTo(2, 52);
    ctx.lineTo(W - 2, 52);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#9c4328';
    ctx.beginPath();
    ctx.moveTo(72, 4);
    ctx.lineTo(6, 50);
    ctx.lineTo(W - 6, 50);
    ctx.closePath();
    ctx.fill();

    // Фактура черепиці / драниці
    ctx.fillStyle = '#82371f';
    for (let ry = 14; ry < 48; ry += 8) {
      const shrink = (ry / 50) * 60;
      ctx.fillRect(72 - shrink, ry, shrink * 2, 2);
    }

    // Гребінь даху
    ctx.fillStyle = '#5a2616';
    ctx.fillRect(68, 2, 8, 6);

    // Комин (димар)
    ctx.fillStyle = '#692c1a';
    ctx.fillRect(110, 8, 12, 22);
    ctx.fillStyle = '#4d1e11';
    ctx.fillRect(108, 6, 16, 4);
    ctx.fillStyle = 'rgba(235, 230, 220, 0.45)';
    ctx.beginPath();
    ctx.arc(116, 2, 4, 0, Math.PI * 2);
    ctx.arc(120, -5, 6, 0, Math.PI * 2);
    ctx.fill();

    // Трикутне горище з круглим віконцем
    ctx.fillStyle = '#543820';
    ctx.beginPath();
    ctx.moveTo(72, 22);
    ctx.lineTo(58, 46);
    ctx.lineTo(86, 46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4b7d99';
    ctx.beginPath();
    ctx.arc(72, 36, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ecdcc8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // --- Цільна дерев'яна клуня / сарай (2х2 клітинки = 96х96 px) ---
  makeTex('building-barn', T * 2, T * 2, (ctx) => {
    const W = T * 2; // 96
    const H = T * 2; // 96

    ctx.fillStyle = 'rgba(14, 24, 18, 0.4)';
    ctx.beginPath();
    ctx.ellipse(W / 2, H - 4, W * 0.45, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Стіни з темного вивітреного дерева
    ctx.fillStyle = '#5c412c';
    ctx.fillRect(6, 36, W - 12, H - 44);
    ctx.fillStyle = '#4a3322';
    for (let py = 42; py < H - 10; py += 8) {
      ctx.fillRect(6, py, W - 12, 2);
    }

    // Двостулкові ворота з Х-подібними брусами
    ctx.fillStyle = '#3a2517';
    ctx.fillRect(22, 46, 52, H - 54);
    ctx.fillStyle = '#6e4c32';
    ctx.fillRect(24, 48, 23, H - 58);
    ctx.fillRect(49, 48, 23, H - 58);
    ctx.strokeStyle = '#2b1b11';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(24, 48);
    ctx.lineTo(47, H - 10);
    ctx.moveTo(47, 48);
    ctx.lineTo(24, H - 10);
    ctx.moveTo(49, 48);
    ctx.lineTo(72, H - 10);
    ctx.moveTo(72, 48);
    ctx.lineTo(49, H - 10);
    ctx.stroke();

    // Двосхилий дах
    ctx.fillStyle = '#694a34';
    ctx.beginPath();
    ctx.moveTo(W / 2, 4);
    ctx.lineTo(2, 38);
    ctx.lineTo(W - 2, 38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4d3423';
    ctx.fillRect(W / 2 - 4, 2, 8, 4);
  });

  for (let f = 0; f < 3; f++) {
    const shift = f === 1 ? -3 : f === 2 ? 3 : 0;
    makeTex(`fire-${f}`, T, T, (ctx) => {
      ctx.fillStyle = '#b84a27';
      ctx.beginPath();
      ctx.moveTo(24 + shift, 4);
      ctx.lineTo(8, 40);
      ctx.lineTo(40, 40);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#d97236';
      ctx.beginPath();
      ctx.moveTo(24 - shift, 12);
      ctx.lineTo(13, 40);
      ctx.lineTo(35, 40);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f0b856';
      ctx.beginPath();
      ctx.moveTo(24, 22);
      ctx.lineTo(18, 40);
      ctx.lineTo(30, 40);
      ctx.closePath();
      ctx.fill();
    });
  }

  makeTex('smoke-particle', 24, 24, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(12, 12, 11, 0, Math.PI * 2);
    ctx.fill();
  });

  // --- Тайли інтер'єру хати ---
  makeTex('indoor-floor', T, T, (ctx) => {
    ctx.fillStyle = '#523c2a';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#3d2c1e';
    ctx.fillRect(0, 15, T, 2);
    ctx.fillRect(0, 31, T, 2);
    ctx.fillRect(0, 46, T, 2);
  });

  makeTex('indoor-rug', T, T, (ctx) => {
    ctx.fillStyle = '#325240';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#48785d';
    ctx.fillRect(4, 4, T - 8, T - 8);
  });

  makeTex('indoor-wall', T, T, (ctx) => {
    ctx.fillStyle = '#2b2017';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#3f2f22';
    ctx.fillRect(2, 4, T - 4, 11);
    ctx.fillRect(2, 18, T - 4, 11);
    ctx.fillRect(2, 32, T - 4, 12);
  });

  makeTex('indoor-window', T, T, (ctx) => {
    ctx.fillStyle = '#2b2017';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#b84a27';
    ctx.fillRect(10, 8, T - 20, T - 16);
    ctx.fillStyle = '#e89d4f';
    ctx.fillRect(14, 12, T - 28, T - 24);
    ctx.fillStyle = '#3b2c20';
    ctx.fillRect(23, 8, 3, T - 16);
    ctx.fillRect(10, 23, T - 20, 3);
  });

  makeTex('indoor-door', T, T, (ctx) => {
    ctx.fillStyle = '#523c2a';
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = '#755336';
    ctx.fillRect(6, 4, T - 12, T - 6);
    ctx.fillStyle = '#3b7a57';
    ctx.fillRect(10, T - 10, T - 20, 6);
    ctx.fillStyle = '#e2b86b';
    ctx.beginPath();
    ctx.arc(T - 13, 24, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  makeTex('indoor-bed', T, T, (ctx) => {
    ctx.fillStyle = '#3a5a70';
    ctx.fillRect(4, 4, T - 8, T - 8);
    ctx.fillStyle = '#ded7ca';
    ctx.fillRect(8, 8, T - 16, 12);
  });

  makeTex('indoor-table', T, T, (ctx) => {
    ctx.fillStyle = '#6b4c32';
    ctx.fillRect(4, 6, T - 8, T - 12);
    ctx.fillStyle = '#876242';
    ctx.fillRect(7, 9, T - 14, T - 18);
  });

  makeTex('indoor-stove', T, T, (ctx) => {
    ctx.fillStyle = '#7a756e';
    ctx.fillRect(4, 4, T - 8, T - 8);
    ctx.fillStyle = '#242220';
    ctx.fillRect(14, 24, 20, 14);
    ctx.fillStyle = '#d96b38';
    ctx.fillRect(18, 28, 12, 8);
  });
}

// =========================================================================
// ВЕКТОРНА МОДЕЛЬ ПЕРСОНАЖА («ДЯПЧИК»-ЛІСНИК)
// =========================================================================
export interface HeroRig {
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  leftLeg: Phaser.GameObjects.Rectangle;
  rightLeg: Phaser.GameObjects.Rectangle;
  leftArm: Phaser.GameObjects.Rectangle;
  rightArm: Phaser.GameObjects.Rectangle;
  eyeL: Phaser.GameObjects.Rectangle;
  eyeR: Phaser.GameObjects.Rectangle;
  walkTimer: number;
}

export function createHeroRig(scene: Phaser.Scene, x: number, y: number): HeroRig {
  const shadow = scene.add
    .ellipse(x, y + 20, 28, 10, 0x000000, 0.45)
    .setDepth(y - 1);

  const leftLeg = scene.add
    .rectangle(-5, 13, 6, 11, 0x253238)
    .setStrokeStyle(1.5, 0x121614);
  const rightLeg = scene.add
    .rectangle(5, 13, 6, 11, 0x253238)
    .setStrokeStyle(1.5, 0x121614);

  const leftArm = scene.add
    .rectangle(-11, 2, 4, 12, 0xd96b27)
    .setStrokeStyle(1.5, 0x121614);
  const rightArm = scene.add
    .rectangle(11, 2, 4, 12, 0xd96b27)
    .setStrokeStyle(1.5, 0x121614);

  const torso = scene.add
    .rectangle(0, 2, 18, 16, 0xe07a2e)
    .setStrokeStyle(1.5, 0x121614);
  const stripe = scene.add.rectangle(0, 5, 16, 3, 0xf5c451);

  const head = scene.add
    .circle(0, -11, 7.5, 0xf2c6a0)
    .setStrokeStyle(1.5, 0x121614);
  const eyeL = scene.add.rectangle(2, -11, 2, 3, 0x121614);
  const eyeR = scene.add.rectangle(6, -11, 2, 3, 0x121614);

  const hatBrim = scene.add
    .ellipse(0, -17, 24, 6, 0xc99e5b)
    .setStrokeStyle(1.5, 0x121614);
  const hatTop = scene.add
    .rectangle(0, -21, 14, 7, 0xb58947)
    .setStrokeStyle(1.5, 0x121614);

  // Плоский Container без вкладених контейнерів для 100% сумісності з Canvas/WebGL
  const container = scene.add.container(x, y, [
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    stripe,
    head,
    eyeL,
    eyeR,
    hatBrim,
    hatTop,
  ]);
  container.setDepth(y);

  scene.physics.add.existing(container);
  const body = container.body as Phaser.Physics.Arcade.Body;
  body.setSize(22, 16);
  body.setOffset(-11, 4);
  body.setCollideWorldBounds(true);

  return {
    container,
    shadow,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    eyeL,
    eyeR,
    walkTimer: 0,
  };
}

export function updateHeroRig(rig: HeroRig, vx: number, vy: number, delta: number): void {
  if (vx !== 0 || vy !== 0) {
    if (vx < -0.05) {
      rig.eyeL.x = -6;
      rig.eyeR.x = -2;
    } else if (vx > 0.05) {
      rig.eyeL.x = 2;
      rig.eyeR.x = 6;
    }

    rig.walkTimer += delta;
    const swing = Math.sin(rig.walkTimer * 0.015) * 3;
    rig.leftLeg.y = 13 + swing;
    rig.rightLeg.y = 13 - swing;
    rig.leftArm.y = 2 - swing * 0.7;
    rig.rightArm.y = 2 + swing * 0.7;
  } else {
    rig.walkTimer = 0;
    rig.leftLeg.y = 13;
    rig.rightLeg.y = 13;
    rig.leftArm.y = 2;
    rig.rightArm.y = 2;
  }

  rig.container.setDepth(rig.container.y);
  rig.shadow
    .setPosition(rig.container.x, rig.container.y + 20)
    .setDepth(rig.container.y - 1);
}