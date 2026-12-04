import { describe, expect, it } from "vitest";
import { createDayState, dayConfig } from "../src/systems/dayCycleSystem";
import {
  COMPLAINT_INTERVAL_MULTIPLIER,
  MIN_PHASE_MS,
  PHASE_LABELS,
  emptyPhaseStats,
  phaseAt,
  phaseConfig,
  phaseStatsList,
  recordPhaseAttempt,
  withPhase,
} from "../src/systems/dayPhase";

describe("phaseConfig", () => {
  it("Day1(120초)은 30/60/30초와 라벨·배율을 제공한다", () => {
    const phases = phaseConfig(1);
    expect(phases.map((phase) => [phase.startMs, phase.endMs])).toEqual([
      [0, 30_000],
      [30_000, 90_000],
      [90_000, 120_000],
    ]);
    expect(phases.map((phase) => phase.label)).toEqual(["개관 준비", "피크", "마감"]);
    expect(phases.map((phase) => phase.phase)).toEqual(["opening", "peak", "closing"]);
    expect(phases[0]?.goal).toBe("반납 정리");
    expect(phases[1]?.goal).toBe("예약·민원 응대");
    expect(phases[2]?.goal).toBe("반납·마무리");
    expect(PHASE_LABELS.opening).toBe("개관 준비");
    expect(COMPLAINT_INTERVAL_MULTIPLIER).toEqual({ opening: 1.2, peak: 0.75, closing: 1.0 });
  });

  it("Day5(180초)는 45/90/45초로 분할한다", () => {
    expect(dayConfig(5).durationSec).toBe(180);
    const phases = phaseConfig(5);
    expect(phases.map((phase) => phase.endMs - phase.startMs)).toEqual([45_000, 90_000, 45_000]);
  });

  it("짧은 Day(60초)에서도 각 페이즈 최소 20,000ms를 보장한다", () => {
    const phases = phaseConfig(1).map((phase) => phase.endMs - phase.startMs);
    const total = phases.reduce((sum, ms) => sum + ms, 0);
    expect(total).toBe(120_000);
    for (const ms of phases) {
      expect(ms).toBeGreaterThanOrEqual(MIN_PHASE_MS);
    }

    // dayConfig의 최소 duration은 120초라 60초 분할 규칙은 phaseAt 경계로 확인한다.
    const short = [0, 20_000, 40_000, 60_000].map((ms) => phaseAt(ms, 60).phase);
    expect(short).toEqual(["opening", "peak", "closing", "closing"]);
  });
});

describe("phaseAt", () => {
  it("경계값에서 개관 준비 → 피크 → 마감으로 전환한다", () => {
    expect(phaseAt(0, 120)).toEqual({
      phase: "opening",
      phaseElapsedMs: 0,
      phaseRemainingMs: 30_000,
    });
    expect(phaseAt(29_999, 120)).toEqual({
      phase: "opening",
      phaseElapsedMs: 29_999,
      phaseRemainingMs: 1,
    });
    expect(phaseAt(30_000, 120)).toEqual({
      phase: "peak",
      phaseElapsedMs: 0,
      phaseRemainingMs: 60_000,
    });
    expect(phaseAt(89_999, 120).phase).toBe("peak");
    expect(phaseAt(90_000, 120)).toEqual({
      phase: "closing",
      phaseElapsedMs: 0,
      phaseRemainingMs: 30_000,
    });
    expect(phaseAt(119_999, 120)).toEqual({
      phase: "closing",
      phaseElapsedMs: 29_999,
      phaseRemainingMs: 1,
    });
    expect(phaseAt(120_000, 120)).toEqual({
      phase: "closing",
      phaseElapsedMs: 30_000,
      phaseRemainingMs: 0,
    });
    expect(phaseAt(999_999, 120)).toEqual({
      phase: "closing",
      phaseElapsedMs: 30_000,
      phaseRemainingMs: 0,
    });
  });

  it("음수 경과는 개관 준비, 0 이하 duration은 마감으로 방어한다", () => {
    expect(phaseAt(-5_000, 120).phase).toBe("opening");
    expect(phaseAt(-5_000, 120).phaseElapsedMs).toBe(0);
    expect(phaseAt(0, 0)).toEqual({
      phase: "closing",
      phaseElapsedMs: 0,
      phaseRemainingMs: 0,
    });
    expect(phaseAt(0, -10).phase).toBe("closing");
  });
});

describe("withPhase", () => {
  it("같은 페이즈면 동일 참조, 다르면 불변 복사를 반환한다", () => {
    const base = createDayState(dayConfig(1));
    const peak = withPhase(base, "peak");
    expect(peak).not.toBe(base);
    expect(peak.phase).toBe("peak");
    expect(base.phase).toBeUndefined();
    expect(withPhase(peak, "peak")).toBe(peak);
  });
});

describe("phase 통계", () => {
  it("정답/오답을 페이즈별로 누적하고 목록 합계가 일치한다", () => {
    let stats = emptyPhaseStats();
    stats = recordPhaseAttempt(stats, "opening", true);
    stats = recordPhaseAttempt(stats, "peak", false);
    stats = recordPhaseAttempt(stats, "peak", true);

    const list = phaseStatsList(stats);
    expect(list).toEqual([
      { phase: "opening", completed: 1, attempts: 1 },
      { phase: "peak", completed: 1, attempts: 2 },
      { phase: "closing", completed: 0, attempts: 0 },
    ]);
    expect(list.reduce((sum, phase) => sum + phase.completed, 0)).toBe(2);
    expect(list.reduce((sum, phase) => sum + phase.attempts, 0)).toBe(3);
  });

  it("recordPhaseAttempt는 원본을 변경하지 않는다", () => {
    const base = emptyPhaseStats();
    const next = recordPhaseAttempt(base, "closing", true);
    expect(base.closing).toEqual({ completed: 0, attempts: 0 });
    expect(next.closing).toEqual({ completed: 1, attempts: 1 });
  });
});
