import {
  SURVIVAL_SCENARIO,
  SurvivalScenario,
  StoryStep,
  StoryChoice,
  SurvivalState,
  SceneLocationKind,
  createInitialSurvivalState,
  evaluateSurvivalEnding,
  collectSurvivalFeedback,
} from '../content/survivalStory';
import { WalkGame } from './WalkGame';
import { getStepPOVHtml } from './survivalPOV';

type Phase = 'intro' | 'walk' | 'step' | 'fail' | 'ending';

export class SurvivalMode {
  private container: HTMLElement;
  private scenario: SurvivalScenario;
  private currentStepIndex: number = 0;
  private phase: Phase = 'intro';
  private survivalState: SurvivalState = createInitialSurvivalState();
  private activeLocationOverride: SceneLocationKind | null = null;
  private onReturnToSim?: () => void;
  private walkGame: WalkGame | null = null;
  private shownChoices: StoryChoice[] = [];
  private stepTimerId: number | null = null;
  private stepTimeLeft: number = 0;

  constructor(container: HTMLElement, onReturnToSim?: () => void) {
    this.container = container;
    this.scenario = SURVIVAL_SCENARIO;
    this.onReturnToSim = onReturnToSim;
    this.bindKeyboard();
  }

  public start(): void {
    this.clearStepTimer();
    this.currentStepIndex = 0;
    this.survivalState = createInitialSurvivalState();
    this.activeLocationOverride = null;
    this.phase = 'intro';
    this.render();
  }

  private clearStepTimer(): void {
    if (this.stepTimerId !== null) {
      window.clearInterval(this.stepTimerId);
      this.stepTimerId = null;
    }
  }

  // ---------- Клавіатура ----------
  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (this.container.classList.contains('hidden')) return;

      if (this.phase === 'intro') {
        this.advanceFromIntro();
        return;
      }

      if (this.phase === 'step') {
        const key = e.key.toLowerCase();
        if (key === 'a' || key === 'ф' || key === 'а' || key === '1') {
          this.makeChoice('A');
        } else if (key === 'b' || key === 'и' || key === 'б' || key === '2') {
          this.makeChoice('B');
        }
      }
    });
  }

  // ---------- Логіка ----------
  private advanceFromIntro(): void {
    if (this.phase !== 'intro') return;
    this.phase = 'walk';
    this.currentStepIndex = 0;
    this.activeLocationOverride = null;
    this.render();
  }

  private makeChoice(choiceKey: 'A' | 'B'): void {
    if (this.phase !== 'step') return;

    const choice = this.shownChoices[choiceKey === 'A' ? 0 : 1];
    if (!choice) return;

    this.clearStepTimer();
    choice.apply(this.survivalState);

    if (choice.fatalReason) {
      this.phase = 'fail';
      this.renderFail(choice.fatalReason, 'step');
      return;
    }

    if (this.currentStepIndex + 1 < this.scenario.steps.length) {
      this.currentStepIndex++;
      this.activeLocationOverride = null;
      this.phase = 'walk';
      this.render();
    } else {
      this.phase = 'ending';
      this.render();
    }
  }

  private toggleLocation(): void {
    const step = this.scenario.steps[this.currentStepIndex];
    if (!step || !step.canSwitchLocation) return;

    const currentScene = this.activeLocationOverride ?? step.sceneType;
    this.activeLocationOverride = currentScene === 'house' ? 'outdoor' : 'house';
    this.render();
  }

  // ---------- Рендер ----------
  private render(): void {
    this.clearStepTimer();
    this.walkGame?.destroy();
    this.walkGame = null;
    this.container.innerHTML = '';

    if (this.phase === 'intro') {
      this.renderIntro();
    } else if (this.phase === 'walk') {
      this.renderWalk();
    } else if (this.phase === 'step') {
      this.renderStep();
    } else if (this.phase === 'ending') {
      this.renderEnding();
    }
  }

  private renderIntro(): void {
    const introWrapper = document.createElement('div');
    introWrapper.className = 'survival-intro-card';

    introWrapper.innerHTML = `
      <div class="survival-intro-icon">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#e2b86b" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c.5 3-1.5 4.8-1.5 7.2 0 1.4 1 2.3 2.2 2.3 1.5 0 2.3-1.3 2.3-3 1.8 1.5 2.5 3.6 2.5 5.5a5.5 5.5 0 1 1-11 0c0-3.6 2.5-6.7 5.5-12Z"/></svg>
      </div>
      <h1 class="survival-intro-title">${this.scenario.introTitle}</h1>
      <p class="survival-intro-subtitle">${this.scenario.introSubtitle}</p>
      <div class="survival-intro-prompt">
        <span>${this.scenario.introPrompt}</span>
        <span class="pulsing-arrow">→</span>
      </div>
    `;

    introWrapper.addEventListener('click', () => {
      this.advanceFromIntro();
    });

    this.container.appendChild(introWrapper);
  }

  // ---------- Прогулянка картою ----------
  private renderWalk(): void {
    const step = this.scenario.steps[this.currentStepIndex];
    const total = this.scenario.steps.length;
    const currentScene = this.activeLocationOverride ?? step.sceneType;
    const isObjectiveInThisScene = currentScene === step.sceneType;

    const switchBtnLabel = !step.canSwitchLocation
      ? 'Хата в диму — вхід закрито'
      : currentScene === 'house'
        ? 'Вийти на подвір’я'
        : 'Зайти в хату';

    this.container.innerHTML = `
      <div class="walk-shell">
        <div class="walk-hud-top">
          <div class="walk-hud-left">
            <span class="walk-badge">КРОК ${this.currentStepIndex + 1} / ${total}</span>
            <span class="walk-location">${step.location}</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <button
              type="button"
              id="walk-switch-loc-btn"
              class="btn btn-secondary"
              style="padding:4px 10px;font-size:12px;"
              ${step.canSwitchLocation ? '' : 'disabled title="Хата вже в диму / вогні — повертатися не можна"'}
            >${switchBtnLabel}</button>
            <div class="progress-dots">
              ${this.scenario.steps
                .map(
                  (_, idx) =>
                    `<span class="dot ${idx === this.currentStepIndex ? 'active' : idx < this.currentStepIndex ? 'completed' : ''}"></span>`
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="walk-viewport">
          <div id="walk-host"></div>

          <div id="walk-guide-bar" class="walk-guide-bar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>
            <span id="walk-guide-text"></span>
            <button type="button" id="walk-interact-btn" class="walk-interact-btn hidden">
              Оглянути <kbd>E</kbd>
            </button>
          </div>
        </div>

        <div class="walk-controls-bar">
          <span>Рух: <kbd>WASD</kbd> / <kbd>Стрілки</kbd> або клік по землі</span>
          <span>Взаємодія / двері: <kbd>E</kbd></span>
        </div>
      </div>
    `;

    this.updateGuideText(false, isObjectiveInThisScene, currentScene);

    const switchBtn = this.container.querySelector('#walk-switch-loc-btn');
    switchBtn?.addEventListener('click', () => {
      this.toggleLocation();
    });

    const interactBtn = this.container.querySelector('#walk-interact-btn');
    interactBtn?.addEventListener('click', () => {
      if (!isObjectiveInThisScene) return;
      this.phase = 'step';
      this.render();
    });

    const host = this.container.querySelector<HTMLElement>('#walk-host');
    if (host) {
      this.walkGame = new WalkGame({
        parent: host,
        stepIndex: this.currentStepIndex,
        totalSteps: total,
        stepTitle: step.title,
        locationName: step.location,
        sceneType: currentScene,
        isObjectiveInThisScene,
        canSwitchLocation: step.canSwitchLocation,
        guideHint: step.guideHint,
        nearHint: step.nearHint,
        onNearChange: (near) => this.updateGuideText(near, isObjectiveInThisScene, currentScene),
        onStatusChange: (text, canInteract) => {
          const el = document.getElementById('walk-guide-text');
          if (el && text) el.textContent = text;
          const btn = document.getElementById('walk-interact-btn');
          if (btn) btn.classList.toggle('hidden', !canInteract);
        },
        onInteract: () => {
          this.phase = 'step';
          this.render();
        },
        onSwitchLocation: () => {
          this.toggleLocation();
        },
        onDeath: (reason) => {
          this.phase = 'fail';
          this.renderFail(reason, 'walk');
        },
      });
    }
  }

  private updateGuideText(
    near: boolean,
    isObjectiveInThisScene: boolean,
    currentScene: SceneLocationKind
  ): void {
    const el = document.getElementById('walk-guide-text');
    const bar = document.getElementById('walk-guide-bar');
    const btn = document.getElementById('walk-interact-btn');
    if (!el) return;

    const s = this.scenario.steps[this.currentStepIndex];
    if (!isObjectiveInThisScene) {
      el.textContent =
        currentScene === 'house'
          ? 'Ви в хаті, а поточне завдання на подвір’ї. Вийдіть через двері або натисніть «Вийти на подвір’я».'
          : 'Ви на подвір’ї, а поточне завдання в хаті. Зайдіть через ґанок або натисніть «Зайти в хату».';
      bar?.classList.remove('is-near');
      btn?.classList.add('hidden');
      return;
    }

    if (near) {
      el.textContent = s.nearHint;
      bar?.classList.add('is-near');
      btn?.classList.remove('hidden');
    } else {
      el.textContent = s.guideHint;
      bar?.classList.remove('is-near');
      btn?.classList.add('hidden');
    }
  }

  // ---------- Екран вибору (з видом від першої особи та діалогом) ----------
  private renderStep(): void {
    const step: StoryStep = this.scenario.steps[this.currentStepIndex];
    const totalSteps = this.scenario.steps.length;

    const stepWrapper = document.createElement('div');
    stepWrapper.className = 'survival-step-view';

    const headerEl = document.createElement('div');
    headerEl.className = 'survival-header-strip';
    headerEl.innerHTML = `
      <div class="survival-badge scenario-badge">${step.part}</div>
      <div class="survival-progress">
        <span class="step-num">${step.title} (${this.currentStepIndex + 1} з ${totalSteps})</span>
        <div class="progress-dots">
          ${this.scenario.steps
            .map(
              (_, idx) =>
                `<span class="dot ${idx === this.currentStepIndex ? 'active' : idx < this.currentStepIndex ? 'completed' : ''}"></span>`
            )
            .join('')}
        </div>
      </div>
      <div class="survival-badge location-badge">${step.location}</div>
    `;

    this.shownChoices = [step.choices[0], step.choices[1]];
    const [choiceA, choiceB] = this.shownChoices;

    const povContainer = document.createElement('div');
    povContainer.className = 'survival-pov-container';

    const povBg = document.createElement('div');
    povBg.className = 'survival-pov-bg';
    povBg.innerHTML = getStepPOVHtml(this.currentStepIndex);
    povContainer.appendChild(povBg);

    const dialogCard = document.createElement('div');
    dialogCard.className = 'survival-dialog-card';
    const hasTimer = typeof step.timeLimitSec === 'number' && step.timeLimitSec > 0;
    this.stepTimeLeft = step.timeLimitSec ?? 0;

    dialogCard.innerHTML = `
      <div class="survival-dialog-header" style="justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="dialog-badge location">${step.location}</span>
          <span class="dialog-dot">·</span>
          <span class="dialog-badge phase">${step.title}</span>
        </div>
        ${
          hasTimer
            ? `<span id="step-timer-badge" style="font-family:monospace;font-weight:700;padding:2px 8px;border:1.5px solid var(--color-ink);border-radius:4px;background:var(--color-lime);color:var(--color-ink);">⏱️ ${this.stepTimeLeft} с</span>`
            : ''
        }
      </div>

      <div class="survival-dialog-question">
        ${step.thoughts}
      </div>

      <div class="survival-dialog-choices">
        <button type="button" class="survival-dialog-choice btn-choice-a" id="choice-btn-a">
          <span class="choice-badge">А</span>
          <span class="choice-text">${choiceA.text}</span>
        </button>

        <button type="button" class="survival-dialog-choice btn-choice-b" id="choice-btn-b">
          <span class="choice-badge">Б</span>
          <span class="choice-text">${choiceB.text}</span>
        </button>
      </div>

      <div class="survival-dialog-hint">
        Натисніть на варіант або скористайтеся клавішами <kbd>A</kbd> / <kbd>B</kbd> (чи <kbd>1</kbd> / <kbd>2</kbd>)
      </div>
    `;

    dialogCard.querySelector('#choice-btn-a')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.makeChoice('A');
    });

    dialogCard.querySelector('#choice-btn-b')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.makeChoice('B');
    });

    povContainer.appendChild(dialogCard);

    stepWrapper.appendChild(headerEl);
    stepWrapper.appendChild(povContainer);

    this.container.appendChild(stepWrapper);

    if (hasTimer) {
      const badgeEl = dialogCard.querySelector<HTMLElement>('#step-timer-badge');
      this.stepTimerId = window.setInterval(() => {
        if (this.phase !== 'step') {
          this.clearStepTimer();
          return;
        }
        this.stepTimeLeft--;
        if (badgeEl) {
          badgeEl.textContent = `⏱️ ${Math.max(0, this.stepTimeLeft)} с`;
          if (this.stepTimeLeft <= 8) {
            badgeEl.style.background = '#fca5a5';
            badgeEl.style.color = '#7f1d1d';
          }
        }
        if (this.stepTimeLeft <= 0) {
          this.clearStepTimer();
          this.phase = 'fail';
          this.renderFail(
            'Час вичерпано! Вогонь і дим накрили ділянку швидше, ніж ви встигли ухвалити рішення.',
            'step'
          );
        }
      }, 1000);
    }
  }

  private renderFail(reason: string, retryPhase: Phase = 'walk'): void {
    this.walkGame?.destroy();
    this.walkGame = null;
    this.container.innerHTML = '';

    const failCard = document.createElement('div');
    failCard.className = 'survival-fail-card';
    failCard.innerHTML = `
      <div class="fail-icon">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#e8958e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4 3 19h18L12 4Zm0 6v4m0 3h.01"/></svg>
      </div>
      <h2 class="fail-title">Критична помилка</h2>
      <div class="fail-reason-box">
        <p class="fail-reason-text">${reason}</p>
      </div>
      <div class="fail-actions">
        <button type="button" id="retry-step-btn" class="btn btn-primary btn-large">Спробувати цей крок знову</button>
        <button type="button" id="restart-story-btn" class="btn btn-secondary">Почати передісторію спочатку</button>
      </div>
    `;

    failCard.querySelector('#retry-step-btn')?.addEventListener('click', () => {
      this.phase = retryPhase;
      this.render();
    });

    failCard.querySelector('#restart-story-btn')?.addEventListener('click', () => {
      this.start();
    });

    this.container.appendChild(failCard);
  }

  private renderEnding(): void {
    this.container.innerHTML = '';

    const ending = evaluateSurvivalEnding(this.survivalState);
    const feedback = collectSurvivalFeedback(this.survivalState);
    const victoryCard = document.createElement('div');
    victoryCard.className = 'survival-victory-card';

    const accentColor =
      ending.tone === 'victory'
        ? '#82b898'
        : ending.tone === 'partial'
          ? '#e2b86b'
          : ending.tone === 'warning'
            ? '#f59e0b'
            : '#e8958e';

    const feedbackHtml =
      feedback.length === 0
        ? `<p style="font-size:13px;color:#15803d;font-weight:600;margin:0;">Бездоганне проходження! Ви виконали всі підготовчі та рятівні дії без помилок.</p>`
        : `<ul style="margin:6px 0 0 18px;padding:0;font-size:13px;line-height:1.55;">
             ${feedback
               .map(
                 (f) =>
                   `<li style="margin-bottom:6px;"><strong>${f.mistake}:</strong> ${f.tip}</li>`
               )
               .join('')}
           </ul>`;

    victoryCard.innerHTML = `
      <div class="victory-header">
        <div class="victory-badge-icon" style="border-color:${accentColor}">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="${accentColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7v6c0 5 3.5 7.5 8 8 4.5-.5 8-3 8-8V7l-8-4Z"/><path d="m9 12 2 2 4-4"/></svg>
        </div>
        <div style="font-family:monospace;font-size:12px;color:${accentColor};margin-bottom:6px;">${ending.badge}</div>
        <h1 class="victory-title">${ending.title}</h1>
      </div>

      <div class="victory-narrative-box">
        <div class="narrative-label">Підсумок сценарію «Суха хвиля»</div>
        <p class="narrative-text">«${ending.text}»</p>
      </div>

      <div class="victory-narrative-box" style="margin-top:12px;">
        <div class="narrative-label">Аналіз ваших дій: помилки та що можна покращити (${feedback.length})</div>
        ${feedbackHtml}
      </div>

      <div class="rules-section">
        <h2 class="rules-section-title">Правила, яких варто дотримуватися</h2>
        <p style="font-size:13px;opacity:0.9;margin-bottom:14px;line-height:1.5;">
          <strong>Як зміна клімату підсилює пожежі:</strong> ${this.scenario.rulesIntro}
        </p>
        <div class="rules-grid">
          ${this.scenario.rulesSections
            .map(
              (sec, idx) => `
            <div class="rule-card">
              <div class="rule-icon">0${idx + 1}</div>
              <div class="rule-content">
                <h3 class="rule-title">${sec.heading}</h3>
                <ul style="margin:6px 0 0 16px;padding:0;font-size:13px;line-height:1.5;">
                  ${sec.items.map((item) => `<li style="margin-bottom:4px;">${item}</li>`).join('')}
                </ul>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="victory-actions">
        <button type="button" id="replay-survival-btn" class="btn btn-primary btn-large">
          Пройти передісторію ще раз
        </button>
        <button type="button" id="back-to-sim-btn" class="btn btn-secondary btn-large">
          Повернутися до тактичної карти
        </button>
      </div>
    `;

    victoryCard.querySelector('#replay-survival-btn')?.addEventListener('click', () => {
      this.start();
    });

    victoryCard.querySelector('#back-to-sim-btn')?.addEventListener('click', () => {
      if (this.onReturnToSim) {
        this.onReturnToSim();
      }
    });

    this.container.appendChild(victoryCard);
  }
}
