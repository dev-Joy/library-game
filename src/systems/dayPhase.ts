/** 하루 일과 3페이즈(개관 준비 → 피크 → 마감) 순수 계산 로직. */
import type { DayPhase, DayPhaseState, DayState, DaySummary, PhaseConfig } from "../types/game";
import { dayConfig } from "./dayCycleSystem";

export const PHASE_RATIOS = [0.25, 0.5, 0.25] as const;
export const MIN_PHASE_MS = 20_000;

export const PHASE_LABELS: Record<DayPhase, string> = {
  opening: "개관 준비",
  peak: "피크",
  closing: "마감",
};

export const PHASE_GOALS: Record<DayPhase, string> = {
  opening: "반납 정리",
  peak: "예약·민원 응대",
  closing: "반납·마무리",
};

/** 민원 발생 간격에 곱하는 페이즈별 밀도 배율. */
export const COMPLAINT_INTERVAL_MULTIPLIER: Record<DayPhase, number> = {
  opening: 1.2,
  peak: 0.75,
  closing: 1.0,
};

export interface PhaseWindow {
  phase: DayPhase;
  startMs: number;
  endMs: number;
}

export type PhaseStats = Record<DayPhase, { completed: number; attempts: number }>;

const PHASE_ORDER: readonly DayPhase[] = ["opening", "peak", "closing"];
const MIN_PHASE_SEC = MIN_PHASE_MS / 1000;

/**
 * 총 시간(초)을 25/50/25로 나누되 각 페이즈 20초를 보장한다.
 * 부족분은 피크에서 차감하고, 그래도 부족하면(총 60초 미만) 균등 재분배한다.
 */
function splitPhaseSeconds(durationSec: number): [number, number, number] {
  const total = Math.max(0, Math.round(durationSec));
  let opening = Math.round(total * PHASE_RATIOS[0]);
  let closing = Math.round(total * PHASE_RATIOS[2]);
  let peak = total - opening - closing;

  while ((opening < MIN_PHASE_SEC || closing < MIN_PHASE_SEC) && peak > MIN_PHASE_SEC) {
    if (closing < MIN_PHASE_SEC && (opening >= MIN_PHASE_SEC || closing < opening)) {
      closing += 1;
    } else {
      opening += 1;
    }
    peak -= 1;
  }

  if (opening < MIN_PHASE_SEC || peak < MIN_PHASE_SEC || closing < MIN_PHASE_SEC) {
    const base = Math.floor(total / 3);
    const remainder = total - base * 3;
    opening = base + (remainder > 0 ? 1 : 0);
    peak = base + (remainder > 1 ? 1 : 0);
    closing = base;
  }

  return [opening, peak, closing];
}

/** phaseConfig와 phaseAt이 공유하는 경계 계산(초 단위 정수 분할). */
function windowsMs(totalMs: number): PhaseWindow[] {
  const totalSec = Math.max(0, Math.round(totalMs / 1000));
  const [openingSec, peakSec] = splitPhaseSeconds(totalSec);
  const openingEnd = openingSec * 1000;
  const peakEnd = openingEnd + peakSec * 1000;
  return [
    { phase: "opening", startMs: 0, endMs: openingEnd },
    { phase: "peak", startMs: openingEnd, endMs: peakEnd },
    { phase: "closing", startMs: peakEnd, endMs: totalSec * 1000 },
  ];
}

/** Day 설정의 durationSec을 3페이즈 설정으로 분할한다. */
export function phaseConfig(day: number): PhaseConfig[] {
  const cfg = dayConfig(day);
  return windowsMs(cfg.durationSec * 1000).map((window) => ({
    ...window,
    label: PHASE_LABELS[window.phase],
    goal: PHASE_GOALS[window.phase],
    complaintIntervalMultiplier: COMPLAINT_INTERVAL_MULTIPLIER[window.phase],
  }));
}

/**
 * 경과 시간 기준 현재 페이즈를 계산한다.
 * 음수는 개관 준비, Day 종료 이상은 마감(남은 시간 0)으로 수렴한다.
 */
export function phaseAt(elapsedMs: number, durationSec: number): DayPhaseState {
  const safeDurationSec = Number.isFinite(durationSec) ? Math.max(0, durationSec) : 0;
  const totalMs = Math.round(safeDurationSec) * 1000;
  if (totalMs <= 0) {
    return { phase: "closing", phaseElapsedMs: 0, phaseRemainingMs: 0 };
  }

  const windows = windowsMs(totalMs);
  const rawElapsed = Number.isFinite(elapsedMs) ? Math.round(elapsedMs) : 0;
  const elapsed = Math.min(totalMs, Math.max(0, rawElapsed));

  for (const window of windows) {
    if (elapsed < window.endMs) {
      return {
        phase: window.phase,
        phaseElapsedMs: Math.max(0, elapsed - window.startMs),
        phaseRemainingMs: Math.max(0, window.endMs - elapsed),
      };
    }
  }

  const closing = windows[windows.length - 1];
  return {
    phase: "closing",
    phaseElapsedMs: Math.max(0, elapsed - closing.startMs),
    phaseRemainingMs: 0,
  };
}

/** Day 상태의 현재 페이즈를 갱신한다(같은 페이즈면 동일 참조 반환). */
export function withPhase(state: DayState, phase: DayPhase): DayState {
  if (state.phase === phase) {
    return state;
  }
  return { ...state, phase };
}

export function emptyPhaseStats(): PhaseStats {
  return {
    opening: { completed: 0, attempts: 0 },
    peak: { completed: 0, attempts: 0 },
    closing: { completed: 0, attempts: 0 },
  };
}

/** 페이즈별 시도 결과를 불변 복사로 누적한다. */
export function recordPhaseAttempt(
  stats: PhaseStats,
  phase: DayPhase,
  correct: boolean,
): PhaseStats {
  const current = stats[phase];
  return {
    ...stats,
    [phase]: {
      completed: current.completed + (correct ? 1 : 0),
      attempts: current.attempts + 1,
    },
  };
}

/** 결산 표시용 페이즈별 통계 목록(개관 준비 → 마감 순). */
export function phaseStatsList(stats: PhaseStats): NonNullable<DaySummary["phases"]> {
  return PHASE_ORDER.map((phase) => ({
    phase,
    completed: stats[phase].completed,
    attempts: stats[phase].attempts,
  }));
}
