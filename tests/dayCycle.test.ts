import { describe, expect, it } from "vitest";
import {
  applyAttempt,
  applyOutcome,
  createDayState,
  dayConfig,
  isGoalReached,
  summarize,
  tick,
} from "../src/systems/dayCycleSystem";

describe("dayConfig", () => {
  it("Day 1은 120초·목표 8건", () => {
    const cfg = dayConfig(1);
    expect(cfg.day).toBe(1);
    expect(cfg.durationSec).toBe(120);
    expect(cfg.targetTasks).toBe(8);
    expect(cfg.complaintIntervalSec).toEqual([40, 60]);
  });

  it("Day가 올라갈수록 목표가 늘고 제한 시간은 최대 180초로 제한된다", () => {
    expect(dayConfig(2).targetTasks).toBe(10);
    expect(dayConfig(5).durationSec).toBe(180);
    expect(dayConfig(99).durationSec).toBe(180);
    expect(dayConfig(99).targetTasks).toBeGreaterThan(dayConfig(5).targetTasks);
  });

  it("민원 발생 간격은 점점 짧아진다", () => {
    expect(dayConfig(3).complaintIntervalSec[0]).toBeLessThan(dayConfig(1).complaintIntervalSec[0]);
    expect(dayConfig(3).complaintIntervalSec[1]).toBeGreaterThan(
      dayConfig(3).complaintIntervalSec[0],
    );
  });
});

describe("createDayState / tick", () => {
  it("제한 시간과 만족도 100으로 시작한다", () => {
    const state = createDayState(dayConfig(1));
    expect(state.remainingMs).toBe(120_000);
    expect(state.satisfaction).toBe(100);
    expect(state.status).toBe("running");
  });

  it("tick은 경과/남은 시간을 갱신하고 0이 되면 종료한다", () => {
    const state = createDayState(dayConfig(1));
    const after = tick(state, 30_000);
    expect(after.elapsedMs).toBe(30_000);
    expect(after.remainingMs).toBe(90_000);
    expect(after.status).toBe("running");

    const ended = tick(after, 90_000);
    expect(ended.remainingMs).toBe(0);
    expect(ended.status).toBe("ended");
  });

  it("종료된 Day는 더 이상 tick되지 않는다", () => {
    const ended = tick(createDayState(dayConfig(1)), 999_999);
    expect(tick(ended, 1_000)).toBe(ended);
  });
});

describe("applyOutcome / isGoalReached", () => {
  it("정답은 completed, 오답은 wrong으로 집계한다", () => {
    const base = createDayState(dayConfig(1));
    const correct = applyOutcome(base, {
      kind: "shelving",
      correct: true,
      bookIsbn13: "1",
    });
    const wrong = applyOutcome(correct, {
      kind: "bookSearch",
      correct: false,
      bookIsbn13: "2",
    });
    expect(wrong.completed).toBe(1);
    expect(wrong.wrong).toBe(1);
  });

  it("목표 건수에 도달하면 isGoalReached가 true", () => {
    const cfg = dayConfig(1);
    let state = createDayState(cfg);
    for (let i = 0; i < cfg.targetTasks; i += 1) {
      state = applyOutcome(state, { kind: "callNumber", correct: true, bookIsbn13: String(i) });
    }
    expect(isGoalReached(state, cfg)).toBe(true);
  });
});

describe("applyAttempt", () => {
  it("정답은 completed, 오답은 wrong으로 집계한다", () => {
    const base = createDayState(dayConfig(1));
    const correct = applyAttempt(base, true);
    const wrong = applyAttempt(correct, false);
    expect(wrong.completed).toBe(1);
    expect(wrong.wrong).toBe(1);
    expect(base.completed).toBe(0);
    expect(base.wrong).toBe(0);
  });

  it("종료된 Day는 동일 참조를 반환한다", () => {
    const ended = tick(createDayState(dayConfig(1)), 999_999);
    expect(applyAttempt(ended, true)).toBe(ended);
  });
});

describe("summarize", () => {
  it("정확도·만족도·통과 여부를 계산한다", () => {
    const cfg = dayConfig(1);
    const state = {
      ...createDayState(cfg),
      completed: 6,
      wrong: 2,
      satisfaction: 80,
    };
    expect(summarize(state, cfg)).toEqual({
      day: 1,
      completed: 6,
      accuracy: 75,
      complaintScore: 80,
      satisfaction: 80,
      passed: false,
    });
  });

  it("만족도를 0~100으로 클램프한다", () => {
    const cfg = dayConfig(1);
    expect(summarize({ ...createDayState(cfg), satisfaction: 140 }, cfg).satisfaction).toBe(100);
    expect(summarize({ ...createDayState(cfg), satisfaction: -20 }, cfg).satisfaction).toBe(0);
  });

  it("목표 달성과 만족도 60 이상이면 통과한다", () => {
    const cfg = dayConfig(1);
    const state = {
      ...createDayState(cfg),
      completed: cfg.targetTasks,
      wrong: 0,
      satisfaction: 60,
    };
    expect(summarize(state, cfg).passed).toBe(true);
  });

  it("시도가 없으면 정확도 0", () => {
    const cfg = dayConfig(1);
    expect(summarize(createDayState(cfg), cfg).accuracy).toBe(0);
  });
});
