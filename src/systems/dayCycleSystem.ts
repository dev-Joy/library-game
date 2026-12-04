/** Day(하루 일과) 순수 상태 전이 로직. */
import type { DayConfig, DayState, DaySummary, TaskOutcome } from "../types/game";

/** Day 1: 120초/8건, 이후 목표·빈도가 점진적으로 상승한다(제한 시간 최대 180초). */
export function dayConfig(day: number): DayConfig {
  const safeDay = Math.max(1, Math.floor(day));
  const durationSec = Math.min(180, 120 + (safeDay - 1) * 15);
  const targetTasks = 8 + (safeDay - 1) * 2;
  const minInterval = Math.max(18, 40 - (safeDay - 1) * 4);
  const maxInterval = Math.max(minInterval + 12, 60 - (safeDay - 1) * 5);
  return {
    day: safeDay,
    durationSec,
    targetTasks,
    complaintIntervalSec: [minInterval, maxInterval],
  };
}

export function createDayState(cfg: DayConfig): DayState {
  return {
    day: cfg.day,
    elapsedMs: 0,
    remainingMs: Math.max(0, Math.round(cfg.durationSec * 1000)),
    completed: 0,
    wrong: 0,
    satisfaction: 100,
    complaintsHandled: 0,
    status: "running",
  };
}

export function tick(state: DayState, deltaMs: number): DayState {
  if (state.status === "ended") {
    return state;
  }
  const delta = Math.max(0, Math.round(deltaMs));
  const elapsedMs = state.elapsedMs + delta;
  const remainingMs = Math.max(0, state.remainingMs - delta);
  return {
    ...state,
    elapsedMs,
    remainingMs,
    status: remainingMs <= 0 ? "ended" : "running",
  };
}

export function applyAttempt(state: DayState, correct: boolean): DayState {
  if (state.status === "ended") {
    return state;
  }
  return {
    ...state,
    completed: state.completed + (correct ? 1 : 0),
    wrong: state.wrong + (correct ? 0 : 1),
  };
}

export function applyOutcome(state: DayState, outcome: TaskOutcome): DayState {
  return applyAttempt(state, outcome.correct);
}

export function isGoalReached(state: DayState, cfg: DayConfig): boolean {
  return state.completed >= cfg.targetTasks;
}

function clampSatisfaction(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function summarize(state: DayState, cfg: DayConfig): DaySummary {
  const attempts = state.completed + state.wrong;
  const accuracy = attempts === 0 ? 0 : Math.round((state.completed / attempts) * 1000) / 10;
  const satisfaction = clampSatisfaction(state.satisfaction);
  const complaintScore = satisfaction;
  return {
    day: state.day,
    completed: state.completed,
    accuracy,
    complaintScore,
    satisfaction,
    passed: state.completed >= cfg.targetTasks && satisfaction >= 60,
  };
}
