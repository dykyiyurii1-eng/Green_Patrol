import { NightSession, NightStatus } from '../../simulation/night';
import { NIGHT_INTRO_STORY } from '../../content/night';
import { SURVIVAL_SCENARIO, collectSurvivalFeedback } from '../../content/survivalStory';
import { getStepPOVHtml } from '../survivalPOV';
import { NightGame } from './NightGame';
import { NightHud } from './NightHud';
import { LaptopView } from './LaptopView';
import { HouseDecisionId } from './NightHouseScene';

interface DecisionPrompt {
  title: string;
  question: string;
  povStepIndex: number;
  choiceA: { text: string; apply: (s: NightSession) => void };
  choiceB: { text: string; apply: (s: NightSession) => void };
}

const HOUSE_DECISIONS: Record<HouseDecisionId, DecisionPrompt> = {
  clothes: {
    title: 'Одяг перед виходом на двір',
    question: '«Що накинути, якщо доведеться виходити під гарячий вітер та іскри?»',
    povStepIndex: 6,
    choiceA: {
      text: 'Лишитися в легкій синтетичній футболці',
      apply: (s) => {
        s.survivalState.safeClothes = false;
      },
    },
    choiceB: {
      text: 'Вдягнути щільні джинси та бавовняну сорочку з довгим рукавом',
      apply: (s) => {
        s.survivalState.safeClothes = true;
      },
    },
  },
  windows: {
    title: 'Вікна та кватирки',
    question: '«Вітер уже несе дим та іскри до маєтку. Що робимо з вікнами?»',
    povStepIndex: 5,
    choiceA: {
      text: 'Лишити прочиненими для провітрювання',
      apply: (s) => {
        s.survivalState.windowsSealed = false;
      },
    },
    choiceB: {
      text: 'Щільно зачинити всі вікна, кватирки та вентиляцію',
      apply: (s) => {
        s.survivalState.windowsSealed = true;
      },
    },
  },
  utilities: {
    title: 'Газ та електрика',
    question: '«Сирена гуде на повну. Чи чіпати комунікації в хаті?»',
    povStepIndex: 7,
    choiceA: {
      text: 'Лишити електрику, щоб працювало світло',
      apply: (s) => {
        s.survivalState.utilitiesOff = false;
      },
    },
    choiceB: {
      text: 'Перекрити газовий вентиль і вимкнути рубильник',
      apply: (s) => {
        s.survivalState.utilitiesOff = true;
      },
    },
  },
  backpack: {
    title: 'Тривожний рюкзак',
    question: '«Біля дверей лежать документи й пляшка води. Захопити з собою?»',
    povStepIndex: 4,
    choiceA: {
      text: 'Не витрачати час — бігти порожнем',
      apply: (s) => {
        s.survivalState.hasBackpack = false;
      },
    },
    choiceB: {
      text: 'Швидко скласти документи, телефон і воду в рюкзак',
      apply: (s) => {
        s.survivalState.hasBackpack = true;
      },
    },
  },
};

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

  constructor() {
    this.homeScreen = document.getElementById('home-screen') as HTMLElement;
    this.stageEl = document.getElementById('night-stage') as HTMLElement;
    this.hudHost = document.getElementById('night-hud-host') as HTMLElement;
    this.gameHost = document.getElementById('night-game-host') as HTMLElement;
    this.laptopHost = document.getElementById('night-laptop-host') as HTMLElement;
    this.modalHost = document.getElementById('night-modal-host') as HTMLElement;

    this.bindHomeScreen();
  }

  private bindHomeScreen(): void {
    const startBtn = document.getElementById('start-night-btn');
    const modelToggle = document.getElementById('home-model-toggle');
    const modelInfo = document.getElementById('home-model-info');

    startBtn?.addEventListener('click', () => {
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
        <h2 class="modal-title">${NIGHT_INTRO_STORY.title}</h2>
        <div class="night-story-paragraphs">
          ${NIGHT_INTRO_STORY.paragraphs.map((p) => `<p>${p}</p>`).join('')}
        </div>
        <button type="button" id="night-intro-next-btn" class="btn btn-primary btn-large">
          Далі
        </button>
      </div>
    `;

    this.modalHost.querySelector('#night-intro-next-btn')?.addEventListener('click', () => {
      this.modalOpen = false;
      this.modalHost.classList.add('hidden');
      this.modalHost.innerHTML = '';
      this.startNight();
    });
  }

  private openHouseDecision(id: HouseDecisionId): void {
    if (!this.session || this.modalOpen || this.completedDecisions.has(id)) return;
    const def = HOUSE_DECISIONS[id];
    const session = this.session;

    this.modalOpen = true;
    this.modalHost.classList.remove('hidden');
    this.modalHost.innerHTML = `
      <div class="survival-dialog-card night-decision-card">
        <div class="night-decision-pov">${getStepPOVHtml(def.povStepIndex)}</div>
        <div class="survival-dialog-header">
          <span class="dialog-badge phase">${def.title}</span>
        </div>
        <div class="survival-dialog-question">${def.question}</div>
        <div class="survival-dialog-choices">
          <button type="button" class="survival-dialog-choice btn-choice-a" id="dec-a">
            <span class="choice-badge">А</span>
            <span class="choice-text">${def.choiceA.text}</span>
          </button>
          <button type="button" class="survival-dialog-choice btn-choice-b" id="dec-b">
            <span class="choice-badge">Б</span>
            <span class="choice-text">${def.choiceB.text}</span>
          </button>
        </div>
      </div>
    `;

    const finishDecision = (applyFn: (s: NightSession) => void) => {
      applyFn(session);
      this.completedDecisions.add(id);
      this.modalOpen = false;
      this.modalHost.classList.add('hidden');
      this.modalHost.innerHTML = '';
    };

    this.modalHost.querySelector('#dec-a')?.addEventListener('click', () => finishDecision(def.choiceA.apply));
    this.modalHost.querySelector('#dec-b')?.addEventListener('click', () => finishDecision(def.choiceB.apply));
  }

  private startNight(): void {
    this.cleanupNight();

    const session = new NightSession(104729);
    this.session = session;
    this.completedDecisions.clear();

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

      this.session.update(dt * this.timeScale);
      this.hud?.update(this.session);
      if (this.laptop?.opened) {
        this.laptop.refresh();
      }

      const st = this.session.status();
      if (st !== 'running') {
        this.finishNight(st);
        return;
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
    this.modalOpen = true;
    const stats = this.session.stats();
    const feedback = collectSurvivalFeedback(this.session.survivalState).slice(0, 5);

    let title = 'Сам цілий і маєток стоїть';
    let subtitle =
      'Ранок 06:00. Ніч минула, головний будинок вцілів, а ваші дії зупинили вогонь.';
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
            Спробувати ще раз
          </button>
          <button type="button" id="night-home-btn" class="btn btn-secondary">
            На головну
          </button>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#night-replay-btn')?.addEventListener('click', () => {
      this.modalOpen = false;
      this.modalHost.classList.add('hidden');
      this.modalHost.innerHTML = '';
      this.startNight();
    });

    this.modalHost.querySelector('#night-home-btn')?.addEventListener('click', () => {
      this.modalOpen = false;
      this.cleanupNight();
      this.modalHost.classList.add('hidden');
      this.modalHost.innerHTML = '';
      this.stageEl.classList.add('hidden');
      this.homeScreen.classList.remove('hidden', 'is-leaving');
    });
  }

  private cleanupNight(): void {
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
