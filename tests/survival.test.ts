import { describe, it, expect } from 'vitest';
import {
  SURVIVAL_SCENARIO,
  createInitialSurvivalState,
  evaluateSurvivalEnding,
} from '../src/content/survivalStory';

describe('Backstory Mode — Dry Wave (15-step Wildfire Scenario)', () => {
  it('scenario contains 15 steps, intro mentions farmer, 2 choices each, and 2 rule sections', () => {
    expect(SURVIVAL_SCENARIO.title).toBe('Суха хвиля');
    expect(SURVIVAL_SCENARIO.introTitle).toContain('Ти — фермер');
    expect(SURVIVAL_SCENARIO.steps.length).toBe(15);
    expect(SURVIVAL_SCENARIO.rulesSections.length).toBe(2);
    for (const step of SURVIVAL_SCENARIO.steps) {
      expect(step.choices.length).toBe(2);
    }
  });

  it('sets decision timers on urgent steps and immediate fatalReason on deadly choices', () => {
    expect(SURVIVAL_SCENARIO.steps[0].timeLimitSec).toBeUndefined();
    expect(SURVIVAL_SCENARIO.steps[4].timeLimitSec).toBe(35);
    expect(SURVIVAL_SCENARIO.steps[10].timeLimitSec).toBe(25);
    expect(SURVIVAL_SCENARIO.steps[14].timeLimitSec).toBeUndefined();

    expect(SURVIVAL_SCENARIO.steps[10].choices[0].fatalReason).toBeTruthy();
    expect(SURVIVAL_SCENARIO.steps[11].choices[0].fatalReason).toBeTruthy();
    expect(SURVIVAL_SCENARIO.steps[13].choices[0].fatalReason).toBeTruthy();
    expect(SURVIVAL_SCENARIO.steps[14].choices[1].fatalReason).toBeTruthy();
  });

  it('allows location switching only before the house fills with smoke/fire (steps 1-8)', () => {
    for (let i = 0; i < 8; i++) {
      expect(SURVIVAL_SCENARIO.steps[i].canSwitchLocation).toBe(true);
    }
    for (let i = 8; i < 15; i++) {
      expect(SURVIVAL_SCENARIO.steps[i].canSwitchLocation).toBe(false);
    }
  });

  it('produces Ending 1 (ideal) when yard is prepared, utilities off, backpack taken, and escape is safe', () => {
    const s = createInitialSurvivalState();
    const idealChoiceIdx = [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0];
    SURVIVAL_SCENARIO.steps.forEach((step, idx) => {
      step.choices[idealChoiceIdx[idx]].apply(s);
    });
    const ending = evaluateSurvivalEnding(s);
    expect(ending.id).toBe('ideal');
  });

  it('produces Ending 2 (with_bag) when survived with backpack but house was not prepared', () => {
    const s = createInitialSurvivalState();
    const choiceIdx = [1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 1, 0];
    SURVIVAL_SCENARIO.steps.forEach((step, idx) => {
      step.choices[choiceIdx[idx]].apply(s);
    });
    const ending = evaluateSurvivalEnding(s);
    expect(ending.id).toBe('with_bag');
  });

  it('produces Ending 3 (alive_empty) when survived safely without backpack or house prep', () => {
    const s = createInitialSurvivalState();
    const choiceIdx = [1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0];
    SURVIVAL_SCENARIO.steps.forEach((step, idx) => {
      step.choices[choiceIdx[idx]].apply(s);
    });
    const ending = evaluateSurvivalEnding(s);
    expect(ending.id).toBe('alive_empty');
  });

  it('produces Ending 4 (injured) when smoke/heat mistakes accumulate but last stand is safe', () => {
    const s = createInitialSurvivalState();
    // Synthetic clothes (7->0), stand in corridor (8->1), blind smoke run (12->1), safe plowed land & burned ground
    const choiceIdx = [1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0];
    SURVIVAL_SCENARIO.steps.forEach((step, idx) => {
      step.choices[choiceIdx[idx]].apply(s);
    });
    const ending = evaluateSurvivalEnding(s);
    expect(ending.id).toBe('injured');
  });

  it('produces Ending 5 (lost) on critical mistakes (downwind, uphill, or green bushes)', () => {
    const s = createInitialSurvivalState();
    const badChoiceIdx = [1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 1];
    SURVIVAL_SCENARIO.steps.forEach((step, idx) => {
      step.choices[badChoiceIdx[idx]].apply(s);
    });
    const ending = evaluateSurvivalEnding(s);
    expect(ending.id).toBe('lost');
  });
});
