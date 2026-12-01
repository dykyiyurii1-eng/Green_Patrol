// =====================================================================
// Спільні кольори для canvas (renderer.ts) і Phaser-сцен.
//
// Звідки беруться значення: з блоку `@theme static` у style.css.
// Tailwind перетворює кожен рядок `--color-ink: #18220f;` на CSS-змінну
// на <html>, а ми її тут просто читаємо. Тобто колір задається в ОДНОМУ
// місці (style.css), а CSS, canvas і Phaser беруть його звідти.
// =====================================================================

export type ColorName =
  | 'paper'
  | 'paper-2'
  | 'paper-3'
  | 'ink'
  | 'ink-soft'
  | 'ink-faint'
  | 'line'
  | 'lime'
  | 'lime-press'
  | 'lime-wash'
  | 'lime-deep'
  | 'fire'
  | 'fire-wash'
  | 'ochre';

// Кеш: getComputedStyle — повільна операція, а renderer малює 60 кадрів/с
const cache = new Map<ColorName, string>();

/** Колір як рядок '#rrggbb' — для canvas (ctx.fillStyle) і тексту в Phaser. */
export function color(name: ColorName): string {
  let v = cache.get(name);
  if (!v) {
    v = getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
    if (!v) {
      console.warn(`theme: немає змінної --color-${name} у style.css`);
      v = '#ff00ff'; // яскраво-рожевий — щоб помилку було одразу видно
    }
    cache.set(name, v);
  }
  return v;
}

/** Колір як число 0xrrggbb — Phaser хоче саме такий формат (fillStyle, setStrokeStyle). */
export function colorNum(name: ColorName): number {
  return parseInt(color(name).slice(1), 16);
}

/** Колір із прозорістю: alpha('fire', 0.16) -> 'rgba(228, 87, 46, 0.16)'. */
export function alpha(name: ColorName, a: number): string {
  const n = colorNum(name);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Шрифти — ті самі, що в style.css. */
export const FONT_BODY = '"Geologica", "Segoe UI", sans-serif';
export const FONT_MONO = '"Martian Mono", Consolas, monospace';