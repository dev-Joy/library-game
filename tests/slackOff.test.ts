import { describe, expect, it } from "vitest";
import {
  SLACK_OFF_PLAY_AREA,
  collectSnacks,
  createSlackOffConfig,
  createSlackOffRound,
  detectPlayer,
  scoreRound,
  shouldStartSlackOff,
  tickSlackOff,
  type SlackOffConfig,
  type SlackOffState,
} from "../src/minigames/slackOff";
import {
  SLACK_OFF_DURATION_MS,
  SLACK_OFF_LOSE_CHASE_MS,
  SLACK_OFF_MIN_ELAPSED_MS,
  SLACK_OFF_SNACK_COUNT,
} from "../src/systems/balance";

function seeded(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

/** 동일 시드·동일 입력 시퀀스로 30틱을 진행한 상태와 점수(결정성 비교용). */
function simulate(seed: number) {
  const config = createSlackOffConfig();
  let state = createSlackOffRound(seeded(seed), config, SLACK_OFF_PLAY_AREA);
  for (let tick = 0; tick < 30; tick += 1) {
    state = tickSlackOff(state, 100, { x: 700, y: 700 }, config);
  }
  return { state, result: scoreRound(state, config) };
}

describe("shouldStartSlackOff", () => {
  it("확률 1이면 시작하고, 이미 판정했거나 최소 경과 전·확률 0이면 시작하지 않는다", () => {
    expect(shouldStartSlackOff(() => 0.99, SLACK_OFF_MIN_ELAPSED_MS, false, 1)).toBe(true);

    let calls = 0;
    const rand = () => {
      calls += 1;
      return 0;
    };
    expect(shouldStartSlackOff(rand, SLACK_OFF_MIN_ELAPSED_MS, true, 1)).toBe(false);
    expect(calls).toBe(0);
    expect(shouldStartSlackOff(rand, 29_999, false, 1)).toBe(false);
    expect(shouldStartSlackOff(rand, SLACK_OFF_MIN_ELAPSED_MS, false, 0)).toBe(false);
  });
});

describe("createSlackOffRound", () => {
  it("간식 5개를 영역 안에 배치하고 순찰 시작 상태를 만든다", () => {
    const config = createSlackOffConfig();
    const state = createSlackOffRound(seeded(3), config, SLACK_OFF_PLAY_AREA);

    expect(state.snacks).toHaveLength(SLACK_OFF_SNACK_COUNT);
    for (const snack of state.snacks) {
      expect(snack.x).toBeGreaterThan(SLACK_OFF_PLAY_AREA.x);
      expect(snack.x).toBeLessThan(SLACK_OFF_PLAY_AREA.x + SLACK_OFF_PLAY_AREA.width);
      expect(snack.y).toBeGreaterThan(SLACK_OFF_PLAY_AREA.y);
      expect(snack.y).toBeLessThan(SLACK_OFF_PLAY_AREA.y + SLACK_OFF_PLAY_AREA.height);
      expect(snack.collected).toBe(false);
    }
    expect(state.remainingMs).toBe(SLACK_OFF_DURATION_MS);
    expect(state.elapsedMs).toBe(0);
    expect(state.waypoints).toHaveLength(4);
    expect(state.phase).toBe("active");
    expect(state.alert).toBe("calm");
    expect(state.collected).toBe(0);
    expect(state.patrol).toMatchObject({ ...state.waypoints[0]!, waypointIndex: 1 });
  });

  it("간식 사이 최소 간격을 반경 2배 이상으로 유지하고 좁은 영역에서도 종료한다", () => {
    const config = createSlackOffConfig();
    const state = createSlackOffRound(seeded(5), config, SLACK_OFF_PLAY_AREA);
    for (let i = 0; i < state.snacks.length; i += 1) {
      for (let j = i + 1; j < state.snacks.length; j += 1) {
        const a = state.snacks[i]!;
        const b = state.snacks[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(config.snackRadius * 2);
      }
    }

    const narrow = createSlackOffRound(seeded(9), config, { x: 0, y: 0, width: 100, height: 100 });
    expect(narrow.snacks).toHaveLength(SLACK_OFF_SNACK_COUNT);
    for (const snack of narrow.snacks) {
      expect(Number.isFinite(snack.x)).toBe(true);
      expect(Number.isFinite(snack.y)).toBe(true);
    }
  });
});

describe("collectSnacks", () => {
  it("반경 이내 간식 1개만 획득하고 원본을 변경하지 않는다", () => {
    const config = createSlackOffConfig();
    const base = createSlackOffRound(seeded(7), config, SLACK_OFF_PLAY_AREA);
    const target = base.snacks[0]!;

    const next = collectSnacks(base, { x: target.x, y: target.y }, config);
    expect(next).not.toBe(base);
    expect(next.collected).toBe(1);
    expect(next.snacks.filter((snack) => snack.collected)).toHaveLength(1);
    expect(base.snacks.every((snack) => !snack.collected)).toBe(true);

    expect(collectSnacks(next, { x: target.x, y: target.y }, config)).toBe(next);
  });
});

describe("detectPlayer", () => {
  it("근접·시야·수상·시야 밖 분기를 판정한다", () => {
    const config = createSlackOffConfig();
    const patrol = { x: 400, y: 300, facing: 0, waypointIndex: 0 };

    expect(detectPlayer(patrol, { x: 500, y: 300 }, config)).toBe("chasing");
    expect(detectPlayer(patrol, { x: 360, y: 300 }, config)).toBe("chasing");
    expect(detectPlayer(patrol, { x: 700, y: 300 }, config)).toBe("calm");
    expect(detectPlayer(patrol, { x: 640, y: 300 }, config)).toBe("suspicious");

    const offCone = (41 * Math.PI) / 180;
    expect(
      detectPlayer(
        patrol,
        { x: 400 + 100 * Math.cos(offCone), y: 300 + 100 * Math.sin(offCone) },
        config,
      ),
    ).toBe("calm");
  });
});

describe("tickSlackOff", () => {
  const farAway = { x: 700, y: 700 };

  it("dt를 maxStepMs로 클램프한다", () => {
    const config = createSlackOffConfig();
    const state = createSlackOffRound(seeded(3), config, SLACK_OFF_PLAY_AREA);

    const next = tickSlackOff(state, 5_000, farAway, config);
    expect(next.elapsedMs).toBe(config.maxStepMs);
    expect(next.remainingMs).toBe(SLACK_OFF_DURATION_MS - config.maxStepMs);
    expect(state.elapsedMs).toBe(0);
  });

  it("지속 시간이 끝나면 ended로 종료하고 성공으로 점수화한다", () => {
    // 감지 없이 지속 시간만 검증한다(추격 접촉으로 조기 종료되지 않도록).
    const config: SlackOffConfig = {
      ...createSlackOffConfig(),
      maxStepMs: 1_000,
      sightRange: 0,
      proximityRange: 0,
    };
    let state = createSlackOffRound(seeded(3), config, SLACK_OFF_PLAY_AREA);
    for (let tick = 0; tick < 45; tick += 1) {
      state = tickSlackOff(state, 1_000, farAway, config);
    }

    expect(state.phase).toBe("ended");
    expect(state.remainingMs).toBe(0);
    expect(scoreRound(state, config).outcome).toBe("success");
  });

  it("추격 중 접촉하면 caught·ended·실패 페널티 2를 반환한다", () => {
    const config = createSlackOffConfig();
    let state: SlackOffState = createSlackOffRound(seeded(3), config, SLACK_OFF_PLAY_AREA);
    const player = { x: state.patrol.x, y: state.patrol.y };

    state = tickSlackOff(state, 100, player, config);
    expect(state.caught).toBe(true);
    expect(state.phase).toBe("ended");

    const result = scoreRound(state, config);
    expect(result.outcome).toBe("fail");
    expect(result.satisfactionPenalty).toBe(2);
  });

  it("시야에서 loseChaseMs 연속 벗어나면 순찰로 복귀한다", () => {
    const config = createSlackOffConfig();
    let state = createSlackOffRound(seeded(3), config, SLACK_OFF_PLAY_AREA);
    const near = { x: state.patrol.x + 100, y: state.patrol.y };

    state = tickSlackOff(state, 100, near, config);
    expect(state.phase).toBe("chase");

    for (let elapsed = 0; elapsed < SLACK_OFF_LOSE_CHASE_MS; elapsed += 100) {
      state = tickSlackOff(
        state,
        100,
        { x: state.patrol.x + 900, y: state.patrol.y + 900 },
        config,
      );
    }
    expect(state.phase).toBe("active");
    expect(state.lostSightMs).toBe(0);
  });

  it("순찰은 웨이포인트를 향해 전진하고 순환한다", () => {
    // 시야 판정을 끄고 순찰 이동만 검증한다.
    const config: SlackOffConfig = {
      ...createSlackOffConfig(),
      patrolSpeed: 2_000,
      sightRange: 0,
      proximityRange: 0,
    };
    let state = createSlackOffRound(seeded(3), config, SLACK_OFF_PLAY_AREA);
    const startX = state.patrol.x;
    const indices = new Set<number>([state.patrol.waypointIndex]);

    for (let tick = 0; tick < 40; tick += 1) {
      state = tickSlackOff(state, 100, farAway, config);
      expect(Number.isFinite(state.patrol.x)).toBe(true);
      expect(Number.isFinite(state.patrol.y)).toBe(true);
      indices.add(state.patrol.waypointIndex);
    }

    expect(state.patrol.x).not.toBe(startX);
    expect(indices.size).toBeGreaterThan(1);
    expect(indices.has(0)).toBe(true);
  });

  it("동일 시드·동일 입력이면 같은 상태·점수를 만든다", () => {
    expect(simulate(21)).toEqual(simulate(21));
  });
});

describe("scoreRound", () => {
  it("획득 3개 성공은 보너스 1/2, 획득 0은 보너스 없음, 미종료는 aborted다", () => {
    const config = createSlackOffConfig();
    const base = createSlackOffRound(seeded(3), config, SLACK_OFF_PLAY_AREA);

    expect(scoreRound({ ...base, phase: "ended", collected: 3 }, config)).toEqual({
      outcome: "success",
      collected: 3,
      score: 3,
      reputationBonus: 1,
      budgetBonus: 2,
      satisfactionPenalty: 0,
    });
    expect(scoreRound({ ...base, phase: "ended", collected: 0 }, config)).toMatchObject({
      outcome: "success",
      score: 0,
      reputationBonus: 0,
      budgetBonus: 0,
    });
    expect(scoreRound(base, config)).toEqual({
      outcome: "aborted",
      collected: 0,
      score: 0,
      reputationBonus: 0,
      budgetBonus: 0,
      satisfactionPenalty: 0,
    });
  });
});
