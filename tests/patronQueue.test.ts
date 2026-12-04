import { describe, expect, it } from "vitest";
import type { DayConfig } from "../src/types/game";
import {
  abandonActivePatron,
  activatePatron,
  activeEntry,
  countNewlyAbandoned,
  createPatronRuntime,
  pruneLeaving,
  resolvePatron,
  setIntervalScale,
  spawnPatron,
  tickPatronPatience,
  waitingCount,
} from "../src/systems/patronQueue";
import { MAX_WAITING, PATIENCE_MAX_MS, PATIENCE_MIN_MS } from "../src/systems/balance";

const cfg: DayConfig = {
  day: 1,
  durationSec: 120,
  targetTasks: 8,
  complaintIntervalSec: [10, 20],
};

function spawnAt(elapsedMs: number, rand: () => number = () => 0) {
  return spawnPatron(createPatronRuntime(cfg, rand), elapsedMs, rand);
}

describe("createPatronRuntime / spawnPatron", () => {
  it("초기에는 대기자가 없고 첫 스폰 시각을 예약한다", () => {
    const runtime = createPatronRuntime(cfg, () => 0);
    expect(runtime.entries).toEqual([]);
    expect(runtime.activeId).toBeNull();
    expect(runtime.nextSpawnAtMs).toBe(10_000);
  });

  it("예약 시각 전에는 스폰하지 않는다", () => {
    const runtime = createPatronRuntime(cfg, () => 0);
    expect(spawnPatron(runtime, 9_999, () => 0)).toBe(runtime);
  });

  it("예약 시각에 인내심 20~40초 대기자를 추가한다", () => {
    const runtime = spawnAt(10_000);
    expect(runtime.entries).toHaveLength(1);
    const entry = runtime.entries[0]!;
    expect(entry.state).toBe("waiting");
    expect(entry.patienceMaxMs).toBeGreaterThanOrEqual(PATIENCE_MIN_MS);
    expect(entry.patienceMaxMs).toBeLessThanOrEqual(PATIENCE_MAX_MS);
    expect(entry.patienceRemainingMs).toBe(entry.patienceMaxMs);
  });

  it("선택지 순서와 ID를 무작위화해 정답 위치·ID 추론을 막는다", () => {
    const runtime = spawnAt(10_000);
    const complaint = runtime.entries[0]!.complaint;
    const ids = complaint.choices.map((choice) => choice.id);
    expect(complaint.choices).toHaveLength(3);
    expect(ids.every((id) => id.startsWith(`${complaint.id}-o`))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain("a");
    expect(complaint.choices.filter((choice) => choice.isRecommended)).toHaveLength(1);
  });

  it("최대 대기 인원을 넘기면 추가하지 않는다", () => {
    let runtime = createPatronRuntime(cfg, () => 0);
    for (let index = 0; index < MAX_WAITING + 2; index += 1) {
      runtime = spawnPatron(runtime, 10_000 + index * 10_000, () => 0);
    }
    expect(runtime.entries).toHaveLength(MAX_WAITING);
  });
});

describe("tickPatronPatience", () => {
  it("응대 중인 대기자를 포함해 모든 대기자의 인내심을 줄인다", () => {
    let runtime = spawnAt(10_000);
    runtime = activatePatron(runtime);
    const active = activeEntry(runtime)!;
    const before = active.patienceRemainingMs;
    runtime = tickPatronPatience(runtime, 5_000);
    expect(activeEntry(runtime)!.patienceRemainingMs).toBe(before - 5_000);
  });

  it("인내심 0이면 leaving으로 전이하고 activeId를 비운다", () => {
    let runtime = spawnAt(10_000);
    runtime = activatePatron(runtime);
    runtime = tickPatronPatience(runtime, PATIENCE_MAX_MS + 1);
    expect(runtime.entries[0]!.state).toBe("leaving");
    expect(runtime.activeId).toBeNull();
    expect(countNewlyAbandoned(spawnAt(10_000), runtime)).toBeGreaterThanOrEqual(1);
  });

  it("이미 떠난 대기자는 중복 계상하지 않는다", () => {
    let runtime = spawnAt(10_000);
    runtime = tickPatronPatience(runtime, PATIENCE_MAX_MS + 1);
    const before = runtime;
    runtime = tickPatronPatience(runtime, 5_000);
    expect(countNewlyAbandoned(before, runtime)).toBe(0);
  });
});

describe("activatePatron / resolvePatron / abandon", () => {
  it("대기자를 활성화하고 중복 활성화를 막는다", () => {
    let runtime = spawnAt(10_000);
    runtime = activatePatron(runtime);
    const first = runtime.activeId;
    expect(first).not.toBeNull();
    expect(activatePatron(runtime)).toBe(runtime);
  });

  it("응대 선택은 남은 대기자의 인내심에도 영향을 준다(긍정)", () => {
    let runtime = spawnPatron(
      createPatronRuntime(cfg, () => 0),
      10_000,
      () => 0,
    );
    runtime = spawnPatron(runtime, 20_000, () => 0);
    runtime = activatePatron(runtime);
    const active = activeEntry(runtime)!;
    const other = runtime.entries.find((entry) => entry.id !== active.id)!;
    const recommended = active.complaint.choices.find((choice) => choice.isRecommended)!;
    const delta = recommended.patienceDeltaMs ?? Math.round(recommended.satisfactionDelta * 200);
    const resolved = resolvePatron(runtime, recommended.id, 0);
    const otherAfter = resolved.runtime.entries.find((entry) => entry.id === other.id)!;
    expect(otherAfter.patienceRemainingMs).toBe(other.patienceRemainingMs + delta);
  });

  it("응대 선택은 남은 대기자의 인내심에도 영향을 준다(부정)", () => {
    let runtime = spawnPatron(
      createPatronRuntime(cfg, () => 0),
      10_000,
      () => 0,
    );
    runtime = spawnPatron(runtime, 20_000, () => 0);
    runtime = activatePatron(runtime);
    const active = activeEntry(runtime)!;
    const other = runtime.entries.find((entry) => entry.id !== active.id)!;
    const negative = active.complaint.choices.find((choice) => !choice.isRecommended)!;
    const delta = negative.patienceDeltaMs ?? Math.round(negative.satisfactionDelta * 200);
    const resolved = resolvePatron(runtime, negative.id, 0);
    const otherAfter = resolved.runtime.entries.find((entry) => entry.id === other.id)!;
    expect(otherAfter.patienceRemainingMs).toBe(Math.max(1, other.patienceRemainingMs + delta));
    expect(delta).toBeLessThan(0);
  });

  it("선택지를 확정하면 대기열에서 제거하고 결과를 남긴다", () => {
    let runtime = spawnAt(10_000);
    runtime = activatePatron(runtime);
    const choiceId = activeEntry(runtime)!.complaint.choices[0]!.id;
    const resolved = resolvePatron(runtime, choiceId, 1_000);
    expect(resolved.result?.choiceId).toBe(choiceId);
    expect(resolved.runtime.entries).toHaveLength(0);
    expect(resolved.runtime.activeId).toBeNull();
    expect(resolved.runtime.resolved).toHaveLength(1);
  });

  it("응대 포기는 leaving으로 전이하고 결과를 만들지 않는다", () => {
    let runtime = spawnAt(10_000);
    runtime = activatePatron(runtime);
    const abandoned = abandonActivePatron(runtime);
    expect(abandoned.activeId).toBeNull();
    expect(abandoned.entries[0]!.state).toBe("leaving");
    expect(abandoned.resolved).toHaveLength(0);
  });

  it("leaving 대기자를 정리하고 대기 인원에서 제외한다", () => {
    let runtime = spawnAt(10_000);
    runtime = tickPatronPatience(runtime, PATIENCE_MAX_MS + 1);
    expect(waitingCount(runtime)).toBe(0);
    expect(pruneLeaving(runtime).entries).toHaveLength(0);
  });
});

describe("페이즈 민원 밀도(intervalScale)", () => {
  it("scale 1(기본값)은 기존 간격 10_000ms와 동일하다", () => {
    expect(createPatronRuntime(cfg, () => 0).nextSpawnAtMs).toBe(10_000);
    expect(createPatronRuntime(cfg, () => 0, 1).nextSpawnAtMs).toBe(10_000);
  });

  it("scale 0.75는 7_500ms, 1.2는 12_000ms로 비례 적용한다", () => {
    expect(createPatronRuntime(cfg, () => 0, 0.75).nextSpawnAtMs).toBe(7_500);
    expect(createPatronRuntime(cfg, () => 0, 1.2).nextSpawnAtMs).toBe(12_000);
  });

  it("setIntervalScale은 동일 값이면 동일 참조, 다르면 복사본을 반환한다", () => {
    const runtime = createPatronRuntime(cfg, () => 0);
    expect(setIntervalScale(runtime, 1)).toBe(runtime);

    const scaled = setIntervalScale(runtime, 0.75);
    expect(scaled).not.toBe(runtime);
    expect(scaled.intervalScale).toBe(0.75);
    expect(runtime.intervalScale).toBe(1);
  });

  it("이미 예약된 스폰 시각은 소급 변경하지 않고 다음 간격부터 적용한다", () => {
    const runtime = setIntervalScale(
      createPatronRuntime(cfg, () => 0),
      0.75,
    );
    expect(runtime.nextSpawnAtMs).toBe(10_000);

    const spawned = spawnPatron(runtime, 10_000, () => 0);
    expect(spawned.entries).toHaveLength(1);
    expect(spawned.nextSpawnAtMs).toBe(17_500);
  });
});
