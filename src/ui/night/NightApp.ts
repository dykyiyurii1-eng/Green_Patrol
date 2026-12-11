import { NightSession, NightStatus, difficultyFor, MAX_LEVEL } from '../../simulation/night';
import { NIGHT_INTRO_STORY } from '../../content/night';
import { SURVIVAL_SCENARIO, collectSurvivalFeedback } from '../../content/survivalStory';
import { getStepPOVHtml } from '../survivalPOV';
import { NightGame } from './NightGame';
import { NightHud } from './NightHud';
import { LaptopView } from './LaptopView';
import { HouseDecisionId } from './NightHouseScene';
import { unlockAudio, stopAlarm, playAlarm } from './alarmSound';
import { sfx, toggleMute } from './sfx';
import { HomeFire } from '../homeFire';

/**
 * Одне питання вікторини. Після відповіді гравець бачить пояснення,
 * тож гра не просто рахує бали, а вчить правилам.
 */
interface QuizQuestion {
  title: string;
  question: string;
  /** Картинка-ракурс з модуля Анни (необов’язково). */
  povStepIndex?: number;
  right: string;
  wrong: string;
  /** Пояснення: чому правильна відповідь саме така. */
  explain: string;
  onRight?: (s: NightSession) => void;
  onWrong?: (s: NightSession) => void;
  /** Що записати в розбір помилок наприкінці ночі. */
  mistake: string;
}

/** Питання в хаті: до них підходиш сам (жовті «?»). */
const HOUSE_DECISIONS: Record<HouseDecisionId, QuizQuestion> = {
  clothes: {
    title: 'Одяг перед виходом на двір',
    question: '«Що накинути, якщо доведеться виходити під гарячий вітер та іскри?»',
    povStepIndex: 6,
    wrong: 'Лишитися в легкій синтетичній футболці',
    right: 'Вдягнути щільні джинси та бавовняну сорочку з довгим рукавом',
    explain:
      'Синтетика від жару плавиться й прилипає до шкіри. Щільна бавовна та джинс довше тримають іскри й захищають від опіків.',
    onRight: (s) => {
      s.survivalState.safeClothes = true;
    },
    onWrong: (s) => {
      s.survivalState.safeClothes = false;
    },
    mistake: 'Вийшов у синтетиці',
  },
  windows: {
    title: 'Вікна та кватирки',
    question: '«Вітер уже несе дим та іскри до маєтку. Що робимо з вікнами?»',
    povStepIndex: 5,
    wrong: 'Лишити прочиненими для провітрювання',
    right: 'Щільно зачинити всі вікна, кватирки та вентиляцію',
    explain:
      'Відчинене вікно — це протяг: він дає вогню кисень і заносить у хату дим та іскри. Під час пожежі все закривають.',
    onRight: (s) => {
      s.survivalState.windowsSealed = true;
    },
    onWrong: (s) => {
      s.survivalState.windowsSealed = false;
    },
    mistake: 'Лишив вікна відчиненими',
  },
  utilities: {
    title: 'Газ та електрика',
    question: '«Сирена гуде на повну. Чи чіпати комунікації в хаті?»',
    povStepIndex: 7,
    wrong: 'Лишити електрику, щоб працювало світло',
    right: 'Перекрити газовий вентиль і вимкнути рубильник',
    explain:
      'Газ від жару може вибухнути, а дроти — замкнути й підпалити хату зсередини. Вентиль і рубильник вимикають першими, світити можна ліхтариком.',
    onRight: (s) => {
      s.survivalState.utilitiesOff = true;
    },
    onWrong: (s) => {
      s.survivalState.utilitiesOff = false;
    },
    mistake: 'Не перекрив газ і світло',
  },
  backpack: {
    title: 'Тривожний рюкзак',
    question: '«Біля дверей лежать документи й пляшка води. Захопити з собою?»',
    povStepIndex: 4,
    wrong: 'Не витрачати час — бігти порожнем',
    right: 'Швидко скласти документи, телефон і воду в рюкзак',
    explain:
      'Документи, телефон і вода збираються за хвилину, а без них після пожежі дуже важко. Найкраще, коли рюкзак уже стоїть зібраний біля дверей.',
    onRight: (s) => {
      s.survivalState.hasBackpack = true;
    },
    onWrong: (s) => {
      s.survivalState.hasBackpack = false;
    },
    mistake: 'Пішов без тривожного рюкзака',
  },
  wetCloth: {
    title: 'Дим у хаті',
    question: '«Під стелею вже сірий дим, очі щиплять. Як дихати, поки виходиш?»',
    povStepIndex: 8,
    wrong: 'Набрати повітря, затримати подих і бігти на весь зріст',
    right: 'Намочити рушник, прикласти до носа й рота і йти пригнувшись',
    explain:
      'На пожежах частіше гинуть від диму, ніж від вогню: кілька вдихів — і можна знепритомніти. Мокра тканина затримує частину диму й жару, а внизу біля підлоги повітря чистіше.',
    onRight: (s) => {
      s.survivalState.crawledInSmoke = true;
    },
    onWrong: (s) => {
      s.survivalState.crawledInSmoke = false;
    },
    mistake: 'Дихав димом без мокрої тканини',
  },
};

type EmergencyId = 'onFire' | 'houseBurning';

/** Питання-тривоги: вискакують самі, коли стається біда. */
const EMERGENCY_QUESTIONS: Record<EmergencyId, QuizQuestion> = {
  onFire: {
    title: 'Ти гориш!',
    question: '«Від іскри зайнявся рукав, полум’я повзе по одязі. Що робиш?»',
    povStepIndex: 9,
    wrong: 'Бігти до криниці, щоб облитися водою',
    right: 'Зупинитися, впасти на землю, закрити обличчя руками й качатися',
    explain:
      'Коли біжиш, зустрічний вітер роздуває полум’я ще сильніше. Правило «Зупинись, впади, качайся»: земля збиває вогонь, а руки бережуть обличчя. У дослідженні львівських школярів це знали лише 8–30% дітей.',
    onRight: (s) => s.heal(15),
    onWrong: (s) => {
      s.heroHp = Math.max(5, s.heroHp - 20);
    },
    mistake: 'Побіг, коли загорівся одяг',
  },
  houseBurning: {
    title: 'Хата горить!',
    question: '«Полум’я перекинулося на хату. Усередині лишився ноутбук і речі. Що робиш?»',
    povStepIndex: 9,
    wrong: 'Швидко забігти всередину й винести найцінніше',
    right: 'Не заходити: відійти в безпечне місце й подзвонити 101',
    explain:
      'У палаючому будинку дим за кілька вдихів збиває з ніг, а стеля може впасти. Речі не варті життя: у вогонь заходять лише рятувальники в спорядженні.',
    onWrong: (s) => {
      s.heroHp = Math.max(5, s.heroHp - 30);
    },
    mistake: 'Повернувся в палаючу хату',
  },
};

const LEVEL_KEY = 'green-patrol-level';

function loadLevel(): number {
  try {
    const n = Number(localStorage.getItem(LEVEL_KEY));
    return Number.isFinite(n) && n >= 1 ? Math.min(MAX_LEVEL, Math.floor(n)) : 1;
  } catch {
    return 1;
  }
}

/** Короткий список: що є в гравця на цю ніч і що стало важче. */
function levelSummaryHtml(level: number): string {
  const d = difficultyFor(level);
  const harder =
    level === 1
      ? 'Перша ніч: розберися з ноутбуком, шлангом і питаннями в хаті.'
      : `Важче, ніж минулої ночі: сухіше повітря, сильніший вітер, більше іскор${
          d.extraSeats > 0 ? `, ще ${d.extraSeats} ${d.extraSeats === 1 ? 'осередок' : 'осередки'} на старті` : ''
        }, ${d.waves.length} нові спалахи вночі.`;
  return `
    <div class="night-level-box">
      <div class="night-level-stats">
        <span>Літаків: <strong>${d.sorties}</strong></span>
        <span>Бюджет: <strong>${d.budget} б</strong></span>
        <span>Вода в баку: <strong>${d.hoseMax}</strong></span>
        <span>Вологість: <strong>${d.humidity}%</strong></span>
      </div>
      <p>${harder}</p>
    </div>
  `;
}

/**
 * Головний контролер гри «Ніч пожежі».
 * Керує переходом: Головний екран -> Модалка-передісторія -> Phaser-гра (хата/двір + ноутбук) -> Фінал.
 */
export class NightApp {
  private homeScreen: HTMLElement;
  private stageEl: HTMLElement;
  private hudHost: HTMLElement;
  private gameHost: HTMLElement;
  private laptopHost: HTMLElement;
  private modalHost: HTMLElement;

  private session: NightSession | null = null;
  private game: NightGame | null = null;
  private hud: NightHud | null = null;
  private laptop: LaptopView | null = null;
  private rafId: number | null = null;
  private lastFrameTs = 0;
  private modalOpen = false;
  private timeScale = 1;
  private completedDecisions = new Set<HouseDecisionId>();
  private askedEmergencies = new Set<EmergencyId>();
  private quizMistakes: { mistake: string; tip: string }[] = [];
  private lastHp = 100;
  private lastWaves = 0;
  /** Червоний екран, як у Minecraft: хата горить або героя пече вогонь. */
  private dangerEl: HTMLElement;
  private hurtHp = 100;
  private lastHurtFlash = 0;
  /** Поточна ніч (рівень). Зберігається в браузері між запусками. */
  private level = loadLevel();

  constructor() {
    this.homeScreen = document.getElementById('home-screen') as HTMLElement;
    this.stageEl = document.getElementById('night-stage') as HTMLElement;
    this.hudHost = document.getElementById('night-hud-host') as HTMLElement;
    this.gameHost = document.getElementById('night-game-host') as HTMLElement;
    this.laptopHost = document.getElementById('night-laptop-host') as HTMLElement;
    this.modalHost = document.getElementById('night-modal-host') as HTMLElement;
    this.dangerEl = document.createElement('div');
    this.dangerEl.className = 'night-danger';
    this.dangerEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.dangerEl);

    this.bindHomeScreen();

    // [M] — вимкнути/увімкнути звук (e.code працює і на українській розкладці)
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyM') return;
      const nowMuted = toggleMute();
      if (nowMuted) stopAlarm();
      this.hud?.syncSoundButtons();
      this.hud?.showAlert(nowMuted ? 'Звук вимкнено · [M] — увімкнути' : 'Звук увімкнено', 1500);
    });
  }

  private bindHomeScreen(): void {
    const startBtn = document.getElementById('start-night-btn');
    const modelToggle = document.getElementById('home-model-toggle');
    const modelInfo = document.getElementById('home-model-info');

    // Жива пожежа на фоні (рахується лише тоді, коли головний екран видно)
    const fireCanvas = document.getElementById('home-fire') as HTMLCanvasElement | null;
    if (fireCanvas) new HomeFire(fireCanvas, () => !this.homeScreen.classList.contains('hidden'));
    this.syncHomeLevel();

    // Enter на головному екрані = «Почати ніч»
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !this.homeScreen.classList.contains('hidden') && !this.session) {
        e.preventDefault();
        startBtn?.click();
      }
    });

    startBtn?.addEventListener('click', () => {
      if (this.homeScreen.classList.contains('is-leaving')) return;
      this.homeScreen.classList.add('is-leaving');
      window.setTimeout(() => {
        this.homeScreen.classList.add('hidden');
        this.showIntroModal();
      }, 200);
    });

    modelToggle?.addEventListener('click', () => {
      if (!modelInfo) return;
      const isHidden = modelInfo.classList.toggle('hidden');
      modelToggle.setAttribute('aria-expanded', String(!isHidden));
    });
  }

  private showIntroModal(): void {
    this.modalOpen = true;
    this.modalHost.classList.remove('hidden');
    this.modalHost.innerHTML = `
      <div class="modal-card night-intro-card">
        <h2 class="modal-title">${NIGHT_INTRO_STORY.title} · рівень ${this.level}</h2>
        <div class="night-story-paragraphs">
          ${NIGHT_INTRO_STORY.paragraphs.map((p) => `<p>${p}</p>`).join('')}
        </div>
        ${levelSummaryHtml(this.level)}
        <button type="button" id="night-intro-next-btn" class="btn btn-primary btn-large">
          Далі
        </button>
      </div>
    `;

    this.modalHost.querySelector('#night-intro-next-btn')?.addEventListener('click', () => {
      unlockAudio(); // клік — єдиний момент, коли браузер дозволяє ввімкнути звук
      this.modalOpen = false;
      this.modalHost.classList.add('hidden');
      this.modalHost.innerHTML = '';
      this.startNight();
    });
  }

  private openHouseDecision(id: HouseDecisionId): void {
    if (!this.session || this.modalOpen || this.completedDecisions.has(id)) return;
    this.openQuiz(HOUSE_DECISIONS[id], () => this.completedDecisions.add(id));
  }

  private openEmergency(id: EmergencyId): void {
    if (!this.session || this.modalOpen || this.askedEmergencies.has(id)) return;
    this.askedEmergencies.add(id);
    this.laptop?.close();
    this.openQuiz(EMERGENCY_QUESTIONS[id], () => undefined, true);
  }

  /**
   * Показує питання, а після відповіді — пояснення.
   * Порядок варіантів випадковий, щоб правильна не була завжди «Б».
   */
  private openQuiz(q: QuizQuestion, onDone: () => void, urgent = false): void {
    if (!this.session) return;
    const session = this.session;
    const rightFirst = Math.random() < 0.5;
    const options = rightFirst ? [q.right, q.wrong] : [q.wrong, q.right];

    this.modalOpen = true;
    this.modalHost.classList.remove('hidden');
    this.modalHost.innerHTML = `
      <div class="survival-dialog-card night-decision-card ${urgent ? 'is-urgent' : ''}">
        ${q.povStepIndex !== undefined ? `<div class="night-decision-pov">${getStepPOVHtml(q.povStepIndex)}</div>` : ''}
        <div class="survival-dialog-header">
          <span class="dialog-badge phase">${q.title}</span>
          <span class="dialog-dot">·</span>
          <span>час на паузі</span>
        </div>
        <div class="survival-dialog-question">${q.question}</div>
        <div class="survival-dialog-choices">
          ${options
            .map(
              (text, i) => `
            <button type="button" class="survival-dialog-choice" data-i="${i}">
              <span class="choice-badge">${i === 0 ? 'А' : 'Б'}</span>
              <span class="choice-text">${text}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
    `;

    this.modalHost.querySelectorAll<HTMLButtonElement>('.survival-dialog-choice').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = Number(btn.dataset.i);
        const isRight = (picked === 0) === rightFirst;
        sfx(isRight ? 'right' : 'wrong');
        if (isRight) q.onRight?.(session);
        else {
          q.onWrong?.(session);
          this.quizMistakes.push({ mistake: q.mistake, tip: q.explain });
        }
        onDone();
        this.showQuizAnswer(q, isRight);
      });
    });
  }

  private showQuizAnswer(q: QuizQuestion, isRight: boolean): void {
    this.modalHost.innerHTML = `
      <div class="survival-dialog-card night-decision-card night-answer-card ${isRight ? 'is-right' : 'is-wrong'}">
        <div class="night-answer-verdict">${isRight ? 'Правильно!' : 'Небезпечно!'}</div>
        <div class="night-answer-right">
          <span class="form-label">Правильна дія</span>
          <p>${q.right}</p>
        </div>
        <p class="night-answer-explain">${q.explain}</p>
        <button type="button" id="quiz-ok-btn" class="btn btn-primary">Зрозуміло</button>
      </div>
    `;
    this.modalHost.querySelector('#quiz-ok-btn')?.addEventListener('click', () => {
      sfx('click');
      this.modalOpen = false;
      this.modalHost.classList.add('hidden');
      this.modalHost.innerHTML = '';
    });
  }

  /** Стежить за бідами: загорівся одяг або хата — вискакує питання. */
  private checkEmergencies(s: NightSession): void {
    const takingHeat = s.heroHp < this.lastHp - 0.001;
    this.lastHp = s.heroHp;
    if (this.modalOpen) return;

    if (s.heroLocation === 'yard' && takingHeat && s.heroHp < 75) {
      this.openEmergency('onFire');
    } else if (s.heroLocation === 'yard' && s.countMainHouseAlive() < 4) {
      this.openEmergency('houseBurning');
    }
  }

  private startNight(): void {
    this.cleanupNight();

    // Кожен рівень — своя карта (інше зерно випадковості) і свої ресурси
    const session = new NightSession(104729 + (this.level - 1) * 7919, this.level);
    this.session = session;
    this.completedDecisions.clear();
    this.askedEmergencies.clear();
    this.quizMistakes = [];
    this.lastHp = session.heroHp;
    this.lastWaves = 0;
    this.hurtHp = session.heroHp;

    this.stageEl.classList.remove('hidden');
    this.hud = new NightHud(this.hudHost);
    this.laptop = new LaptopView(this.laptopHost, session, () => {
      this.hud?.update(session);
    });

    this.timeScale = 1;
    this.game = new NightGame(this.gameHost, {
      session,
      isModalOpen: () => this.modalOpen || Boolean(this.laptop?.opened),
      onOpenLaptop: () => this.laptop?.open(),
      onOpenDecision: (id) => this.openHouseDecision(id),
      isDecisionDone: (id) => this.completedDecisions.has(id),
      onHintChange: (hint) => this.hud?.setHint(hint),
      setTimeScale: (k) => {
        this.timeScale = k;
      },
    });

    this.lastFrameTs = performance.now();
    const tick = (now: number) => {
      if (!this.session) return;
      const dt = Math.min(100, now - this.lastFrameTs);
      this.lastFrameTs = now;

      // Поки відкрите питання, час стоїть: є змога спокійно прочитати
      if (!this.modalOpen) {
        this.session.update(dt * this.timeScale);
      }
      this.hud?.update(this.session);
      if (this.laptop?.opened) {
        this.laptop.refresh();
      }

      const st = this.session.status();
      if (st !== 'running') {
        this.finishNight(st);
        return;
      }
      this.checkEmergencies(this.session);
      this.updateDanger(this.session);
      if (this.session.wavesStarted > this.lastWaves) {
        this.lastWaves = this.session.wavesStarted;
        playAlarm(2500);
        this.hud?.showAlert('Новий осередок пожежі! Іскри підпалили ліс з іншого боку — дивись карту в ноутбуці');
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private finishNight(status: Exclude<NightStatus, 'running'>): void {
    if (!this.session) return;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.laptop?.close();
    stopAlarm();
    this.dangerEl.classList.remove('is-house-burning', 'is-hurt');
    sfx(status === 'won' ? 'win' : 'lose');
    this.modalOpen = true;
    const stats = this.session.stats();
    // Спершу — помилки з вікторини (з поясненням), далі — загальні
    const quizNames = new Set(this.quizMistakes.map((m) => m.tip));
    const feedback = [
      ...this.quizMistakes,
      ...collectSurvivalFeedback(this.session.survivalState).filter((f) => !quizNames.has(f.tip)),
    ].slice(0, 6);

    let title = 'Сам цілий і маєток стоїть';
    let subtitle =
      'Ранок 06:00. Ніч минула, головний будинок вцілів, а ваші дії зупинили вогонь.';
    if (status === 'won' && this.session.isFireOut()) {
      title = 'Вогонь згас — ти переміг!';
      subtitle = `О ${stats.clock} догорів останній осередок. Хата вціліла, і ти теж.`;
    }
    if (status === 'lost-house') {
      title = 'Живий, але маєток згорів';
      subtitle = `О ${stats.clock} полум’я знищило головний будинок, хоч вам вдалося вціліти.`;
    } else if (status === 'lost-hero') {
      title = 'Загинув у вогні';
      subtitle = `О ${stats.clock} жар і дим на подвір’ї виявилися сильнішими.`;
    }

    const feedbackHtml =
      feedback.length === 0
        ? '<p class="night-status-msg">Усі основні дії в хаті виконано правильно.</p>'
        : `<ul class="night-feedback-list">
            ${feedback.map((f) => `<li><strong>${f.mistake}:</strong> ${f.tip}</li>`).join('')}
          </ul>`;

    const rulesHtml = SURVIVAL_SCENARIO.rulesSections
      .slice(0, 2)
      .map(
        (sec) => `
        <div class="rule-card">
          <div class="rule-content">
            <h3 class="rule-title">${sec.heading}</h3>
            <ul class="night-feedback-list">
              ${sec.items.map((item) => `<li>${item}</li>`).join('')}
            </ul>
          </div>
        </div>
      `
      )
      .join('');

    this.modalHost.classList.remove('hidden');
    this.modalHost.innerHTML = `
      <div class="survival-victory-card night-final-card">
        <div class="victory-header">
          <h2 class="victory-title">${title}</h2>
        </div>

        <div class="victory-narrative-box">
          <div class="narrative-label">Підсумок ночі (${stats.clock})</div>
          <p class="narrative-text">«${subtitle}»</p>
        </div>

        <div class="modal-metrics">
          <div class="modal-metric-row highlight-row">
            <span>Головна хата</span>
            <span class="metric-val ${status === 'won' ? 'positive' : 'negative'}">
              ${stats.houseCellsAlive} / ${stats.houseCellsTotal} секцій
            </span>
          </div>
          <div class="modal-metric-row">
            <span>Витрачено вильотів авіації</span>
            <span class="metric-val">${stats.sortiesUsed}</span>
          </div>
          <div class="modal-metric-row">
            <span>Збережено лісу</span>
            <span class="metric-val positive">${stats.forestSavedPct.toFixed(1)}%</span>
          </div>
        </div>

        <div class="victory-narrative-box">
          <div class="narrative-label">Розбір дій у хаті та дворі</div>
          ${feedbackHtml}
        </div>

        <div class="rules-grid">${rulesHtml}</div>

        <div class="victory-actions">
          <button type="button" id="night-replay-btn" class="btn btn-primary">
            ${
              status === 'won'
                ? this.level < MAX_LEVEL
                  ? `Наступна ніч ${this.level + 1} (важче)`
                  : 'Ще раз на максимальній складності'
                : `Спробувати ніч ${this.level} ще раз`
            }
          </button>
          ${
            this.level > 1
              ? '<button type="button" id="night-reset-btn" class="btn btn-secondary">Почати з 1-ї ночі</button>'
              : ''
          }
          <button type="button" id="night-home-btn" class="btn btn-secondary">
            На головну
          </button>
        </div>
      </div>
    `;

    const restart = () => {
      this.modalOpen = false;
      this.modalHost.classList.add('hidden');
      this.modalHost.innerHTML = '';
      this.showIntroModal(); // показуємо, що змінилось на новому рівні
    };
    this.modalHost.querySelector('#night-replay-btn')?.addEventListener('click', () => {
      if (status === 'won') this.setLevel(Math.min(MAX_LEVEL, this.level + 1));
      restart();
    });
    this.modalHost.querySelector('#night-reset-btn')?.addEventListener('click', () => {
      this.setLevel(1);
      restart();
    });

    this.modalHost.querySelector('#night-home-btn')?.addEventListener('click', () => {
      this.modalOpen = false;
      this.cleanupNight();
      this.modalHost.classList.add('hidden');
      this.modalHost.innerHTML = '';
      this.stageEl.classList.add('hidden');
      this.syncHomeLevel();
      this.homeScreen.classList.remove('hidden', 'is-leaving');
    });
  }

  /**
   * Хата горить: екран пульсує червоним по краях.
   * Героя пече: короткий червоний спалах на весь екран (як удар у Minecraft).
   */
  private updateDanger(s: NightSession): void {
    this.dangerEl.classList.toggle('is-house-burning', s.isMainHouseBurning());
    const now = performance.now();
    if (s.heroHp < this.hurtHp - 3 && now - this.lastHurtFlash > 500) {
      this.hurtHp = s.heroHp;
      this.lastHurtFlash = now;
      this.dangerEl.classList.remove('is-hurt');
      void this.dangerEl.offsetWidth; // перезапуск анімації
      this.dangerEl.classList.add('is-hurt');
    } else if (s.heroHp > this.hurtHp) {
      this.hurtHp = s.heroHp;
    }
  }

  /** Підпис рівня на головному екрані. */
  private syncHomeLevel(): void {
    const levelEl = document.getElementById('home-level');
    const labelEl = document.getElementById('home-start-label');
    if (levelEl) levelEl.textContent = `Ніч ${this.level}${this.level > 1 ? ' · продовження' : ''}`;
    if (labelEl) labelEl.textContent = this.level > 1 ? `Продовжити ніч ${this.level}` : 'Почати ніч';
  }

  private setLevel(level: number): void {
    this.level = level;
    try {
      localStorage.setItem(LEVEL_KEY, String(level));
    } catch {
      // браузер не дав зберегти — просто рахуємо в пам'яті
    }
  }

  private cleanupNight(): void {
    stopAlarm();
    this.dangerEl.classList.remove('is-house-burning', 'is-hurt');
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.laptop?.destroy();
    this.laptop = null;
    this.game?.destroy();
    this.game = null;
    this.hud = null;
    this.hudHost.innerHTML = '';
    this.gameHost.innerHTML = '';
    this.session = null;
  }
}
