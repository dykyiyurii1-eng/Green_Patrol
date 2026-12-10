import Phaser from 'phaser';
import { CellState } from '../../simulation';
import type { NightSession } from '../../simulation/night';
import { ESTATE_MAIN_HOUSE } from '../../content/night';
import { FONT_MONO } from '../theme';

/** Відстань у клітинках від найближчого вогню до головної хати (Infinity, якщо вогню немає). */
export function fireDistanceToHouse(session: NightSession): number {
  const { grid } = session;
  let best = Infinity;
  for (let i = 0; i < grid.size; i++) {
    if (grid.state[i] !== CellState.BURNING) continue;
    const x = i % grid.width;
    const y = Math.floor(i / grid.width);
    for (const h of ESTATE_MAIN_HOUSE) {
      const d = Math.hypot(x - h.x, y - h.y);
      if (d < best) best = d;
    }
  }
  return best;
}

/** Текст, що спливає вгору і зникає (+30, -5, «Бак повний»). */
export function floatText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  textColor: string,
  depth = 5020
): void {
  const t = scene.add
    .text(x, y, text, {
      fontFamily: FONT_MONO,
      fontSize: '12px',
      color: textColor,
      fontStyle: 'bold',
      stroke: '#121614',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
    .setDepth(depth);
  scene.tweens.add({
    targets: t,
    y: y - 30,
    alpha: 0,
    duration: 1000,
    ease: 'Cubic.easeOut',
    onComplete: () => t.destroy(),
  });
}

/** Клубок пари над сковорідкою. */
export function steamPuff(scene: Phaser.Scene, x: number, y: number, depth = 950): void {
  const c = scene.add.circle(x + (Math.random() - 0.5) * 8, y, 4, 0xe8e4dc, 0.55).setDepth(depth);
  scene.tweens.add({
    targets: c,
    y: y - 26,
    scale: 2.2,
    alpha: 0,
    duration: 900,
    onComplete: () => c.destroy(),
  });
}

/** «z» над героєм, що спить. */
export function zzz(scene: Phaser.Scene, x: number, y: number, depth = 950): void {
  const t = scene.add
    .text(x, y, 'z', {
      fontFamily: FONT_MONO,
      fontSize: `${10 + Math.round(Math.random() * 6)}px`,
      color: '#d6ece0',
    })
    .setDepth(depth);
  scene.tweens.add({
    targets: t,
    x: x + 14,
    y: y - 34,
    alpha: 0,
    duration: 1500,
    onComplete: () => t.destroy(),
  });
}

const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];

/** Три піксельні сердечка, як у Minecraft, коли гладиш тварину. */
export function heartBurst(scene: Phaser.Scene, x: number, y: number, depth = 950): void {
  for (let k = 0; k < 3; k++) {
    const g = scene.add.graphics().setDepth(depth);
    g.fillStyle(0xe4572e, 1);
    HEART.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === 'X') g.fillRect(rx * 2 - 7, ry * 2 - 6, 2, 2);
      }
    });
    g.setPosition(x + (k - 1) * 12, y).setAlpha(0);
    scene.tweens.add({
      targets: g,
      y: y - 30,
      alpha: { from: 1, to: 0 },
      delay: k * 140,
      duration: 900,
      onComplete: () => g.destroy(),
    });
  }
}

export interface Cat {
  readonly x: number;
  readonly y: number;
  update(delta: number, panic: boolean): void;
  destroy(): void;
}

/**
 * Кіт на килимі: спокійно спить (дихає, хвіст ледь ворушиться).
 * Коли вогонь близько до хати — прокидається й метається кімнатою.
 */
export function createCat(
  scene: Phaser.Scene,
  homeX: number,
  homeY: number,
  bounds: Phaser.Geom.Rectangle
): Cat {
  const fur = 0x3b3633;
  const line = 0x121614;
  const tail = scene.add.rectangle(-10, 0, 3, 10, fur).setOrigin(0.5, 1);
  const body = scene.add.rectangle(0, 0, 18, 9, fur).setStrokeStyle(1, line);
  const head = scene.add.rectangle(10, -4, 9, 8, fur).setStrokeStyle(1, line);
  const earL = scene.add.rectangle(7, -9, 3, 3, fur);
  const earR = scene.add.rectangle(12, -9, 3, 3, fur);
  const eyeL = scene.add.rectangle(9, -5, 2, 1, 0xb8f035);
  const eyeR = scene.add.rectangle(12, -5, 2, 1, 0xb8f035);
  const c = scene.add
    .container(homeX, homeY, [tail, body, head, earL, earR, eyeL, eyeR])
    .setDepth(homeY);

  let t = 0;
  let tx = homeX;
  let ty = homeY;
  let retarget = 0;

  const moveTo = (speed: number, dt: number): number => {
    const dx = tx - c.x;
    const dy = ty - c.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      c.x += (dx / d) * speed * dt;
      c.y += (dy / d) * speed * dt;
      c.scaleX = dx < 0 ? -1 : 1;
    }
    return d;
  };

  return {
    get x() {
      return c.x;
    },
    get y() {
      return c.y;
    },
    update(delta: number, panic: boolean): void {
      t += delta;
      const dt = delta / 1000;
      if (panic) {
        eyeL.setVisible(true);
        eyeR.setVisible(true);
        body.setScale(1, 1);
        retarget -= delta;
        if (retarget <= 0 || Math.hypot(tx - c.x, ty - c.y) < 6) {
          tx = bounds.x + Math.random() * bounds.width;
          ty = bounds.y + Math.random() * bounds.height;
          retarget = 700;
        }
        moveTo(170, dt);
      } else {
        tx = homeX;
        ty = homeY;
        const d = moveTo(60, dt);
        const asleep = d <= 3;
        eyeL.setVisible(!asleep);
        eyeR.setVisible(!asleep);
        body.setScale(1, asleep ? 1 + 0.08 * Math.sin(t * 0.004) : 1);
      }
      tail.angle = Math.sin(t * (panic ? 0.03 : 0.004)) * (panic ? 40 : 15);
      c.setDepth(c.y);
    },
    destroy(): void {
      c.destroy();
    },
  };
}
