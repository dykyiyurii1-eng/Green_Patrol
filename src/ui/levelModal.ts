import type { LevelConfig, LevelPage } from '../content/levels/types';
import type { ResultRow } from './levelSession';

// =====================================================================
// Вікна історичного рівня. Використовують уже готові класи зі style.css
// (.modal-backdrop, .modal-card, .btn ...), тож у index.html нічого
// додавати не треба — розмітка створюється тут, у TypeScript.
// =====================================================================

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text = ''
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

/** Остання сторінка: що вміють інструменти саме на цьому рівні. */
function taskPage(cfg: LevelConfig): LevelPage {
  return {
    heading: 'Твоє завдання',
    points: [
      `Будиночки на сході — це ${cfg.objectsName}. Збережи їх усі.`,
      `Авіація: скид води гасить «ромб» із 13 клітинок і на кілька ходів робить землю мокрою. Вильотів: ${cfg.sorties}, після кожного літак заправляється ${cfg.sortieCooldown} ход.`,
      `Бригада: гасить квадрат 3×3. Виїздів: ${cfg.crews}. У заштриховані радіаційні зони бригади не заходять — туди лише авіація.`,
      'Смуга: копай заздалегідь — ближче ніж 2 клітинки до вогню працювати не можна.',
      `Дощ прийде приблизно на ${cfg.rain.atTick}-му ході. Протримайся! Пауза — твоя подруга: зупини час і сплануй.`,
    ],
  };
}

/** Модальне вікно поверх гри; закривається також клавішею Esc. */
function openModal(
  form: string,
  build: (card: HTMLElement, close: () => void) => void,
  onClose: () => void
): void {
  const backdrop = el('div', 'modal-backdrop level-modal');
  const card = el('div', 'modal-card');
  card.dataset.form = form;
  backdrop.appendChild(card);

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close();
  };
  const close = (): void => {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    onClose();
  };
  document.addEventListener('keydown', onKey);
  build(card, close);
  document.body.appendChild(backdrop);
}

/**
 * Вікно «Що сталося насправді»: кілька сторінок і кнопка «Пропустити».
 * onClose викликається і після «До гасіння», і після «Пропустити».
 */
export function showLevelIntro(cfg: LevelConfig, onClose: () => void): void {
  const pages = [...cfg.pages, taskPage(cfg)];
  let index = 0;

  openModal(
    `ДОВІДКА · ${cfg.menuLabel.toUpperCase()}`,
    (card, close) => {
      const render = (): void => {
        const page = pages[index];
        const isLast = index === pages.length - 1;
        card.replaceChildren();

        card.appendChild(el('div', 'level-step', `Сторінка ${index + 1} з ${pages.length}`));
        card.appendChild(el('h2', 'modal-title', page.heading));

        const list = el('ul', 'level-points');
        for (const point of page.points) list.appendChild(el('li', '', point));
        card.appendChild(list);

        const actions = el('div', 'level-actions');
        const skip = el('button', 'btn-home-ghost', 'Пропустити');
        skip.type = 'button';
        skip.addEventListener('click', close);
        const next = el('button', 'btn btn-primary', isLast ? 'До гасіння' : 'Далі →');
        next.type = 'button';
        next.addEventListener('click', () => {
          if (isLast) close();
          else {
            index++;
            render();
          }
        });
        actions.append(skip, next);
        card.appendChild(actions);
        next.focus();
      };
      render();
    },
    onClose
  );
}

/** Фінальне вікно «Ти проти реальності» з джерелами. */
export function showLevelResult(
  cfg: LevelConfig,
  rows: ResultRow[],
  saved: number,
  total: number,
  onRetry: () => void
): void {
  let retry = false;
  openModal(
    `АКТ ОГЛЯДУ · ${cfg.menuLabel.toUpperCase()}`,
    (card, close) => {
      const lost = total - saved;
      const title =
        lost === 0
          ? `Усі ${cfg.objectsName} вціліли!`
          : `Втрачено ${lost} з ${total}: ${cfg.objectsName}`;
      card.appendChild(el('h2', 'modal-title', title));

      // Таблиця: показник | ти | 2020
      const table = el('div', 'level-compare');
      table.append(el('div', 'head'), el('div', 'head', 'Ти'), el('div', 'head', 'Насправді'));
      for (const row of rows) {
        table.append(el('div', '', row.label), el('div', 'you', row.you), el('div', '', row.real));
      }
      card.appendChild(table);

      const lesson =
        lost === 0
          ? 'Як і у 2020-му: авіація, наземні бригади й смуги втримали вогонь до дощу. Тепер спробуй складніший варіант.'
          : 'Підказка: копай смугу перед станцією ще до підходу вогню, авіацію бережи для радіаційних зон, а бригади — для проривів біля самих об’єктів.';
      card.appendChild(el('p', 'modal-feedback', lesson));

      const sources = el('div', 'level-sources');
      sources.appendChild(el('div', 'level-step', 'Джерела'));
      for (const s of cfg.sources) {
        const a = el('a', '', s.title);
        a.href = s.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        sources.appendChild(a);
      }
      card.appendChild(sources);

      const actions = el('div', 'level-actions');
      const closeBtn = el('button', 'btn btn-secondary', 'Закрити');
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', close);
      const again = el('button', 'btn btn-primary', 'Ще раз');
      again.type = 'button';
      again.addEventListener('click', () => {
        retry = true;
        close();
      });
      actions.append(closeBtn, again);
      card.appendChild(actions);
    },
    () => {
      if (retry) onRetry();
    }
  );
}

/** Коротке повідомлення зверху екрана (наприклад, «Пішов дощ!»). */
export function showLevelToast(text: string, ms = 4000): void {
  document.querySelector('.level-toast')?.remove();
  const toast = el('div', 'level-toast', text);
  document.body.appendChild(toast);
  window.setTimeout(() => toast.remove(), ms);
}