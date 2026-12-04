/**
 * 민원 동시성 런타임: 2~4명 대기, 인내심 감소, 응대/스킵/이탈 처리.
 * 모든 함수는 입력을 바꾸지 않고 새 객체를 돌려주는 순수 함수다.
 */
import type {
  Complaint,
  ComplaintResolution,
  ComplaintRuntime,
  DayConfig,
  PatronQueueEntry,
} from "../types/game";
import { pickComplaint } from "../data/patrons";
import { MAX_WAITING, PATIENCE_MAX_MS, PATIENCE_MIN_MS } from "./balance";

function intervalMs(intervalSec: [number, number], rand: () => number, scale = 1): number {
  const [minSec, maxSec] = intervalSec;
  const span = Math.max(0, maxSec - minSec);
  const offset = Math.min(span, Math.floor(Math.min(1, Math.max(0, rand())) * (span + 1)));
  const baseMs = Math.max(1, minSec + offset) * 1000;
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return Math.max(1, Math.round(baseMs * safeScale));
}

/** 표시용 선택지 순서·ID를 무작위화해 정답 위치/ID 추론을 막는다(FR-7). */
function prepareComplaint(complaint: Complaint, rand: () => number): Complaint {
  const choices = [...complaint.choices];
  for (let index = choices.length - 1; index > 0; index -= 1) {
    const swap = Math.min(index, Math.max(0, Math.floor(rand() * (index + 1))));
    [choices[index], choices[swap]] = [choices[swap]!, choices[index]!];
  }
  return {
    ...complaint,
    choices: choices.map((choice, index) => ({
      ...choice,
      id: `${complaint.id}-o${index + 1}`,
    })),
  };
}

function rollPatience(rand: () => number): number {
  const span = Math.max(0, PATIENCE_MAX_MS - PATIENCE_MIN_MS);
  const offset = Math.min(span, Math.floor(Math.min(1, Math.max(0, rand())) * (span + 1)));
  return PATIENCE_MIN_MS + offset;
}

export function createPatronRuntime(
  cfg: DayConfig,
  rand: () => number,
  intervalScale = 1,
): ComplaintRuntime {
  return {
    entries: [],
    activeId: null,
    nextSpawnAtMs: intervalMs(cfg.complaintIntervalSec, rand, intervalScale),
    intervalSec: [cfg.complaintIntervalSec[0], cfg.complaintIntervalSec[1]],
    resolved: [],
    intervalScale,
  };
}

/** 페이즈 밀도 배율을 교체한다. 이미 예약된 스폰 시각은 소급 변경하지 않는다. */
export function setIntervalScale(
  runtime: ComplaintRuntime,
  intervalScale: number,
): ComplaintRuntime {
  if (runtime.intervalScale === intervalScale) {
    return runtime;
  }
  return { ...runtime, intervalScale };
}

/** 대기 인원이 상한 미만이고 예약 시각이 지났으면 대기자 1명을 추가한다. */
export function spawnPatron(
  runtime: ComplaintRuntime,
  elapsedMs: number,
  rand: () => number,
): ComplaintRuntime {
  if (elapsedMs < runtime.nextSpawnAtMs) {
    return runtime;
  }
  const occupied = runtime.entries.filter((entry) => entry.state !== "leaving").length;
  const nextSpawnAtMs =
    elapsedMs + intervalMs(runtime.intervalSec, rand, runtime.intervalScale ?? 1);
  if (occupied >= MAX_WAITING) {
    return { ...runtime, nextSpawnAtMs };
  }
  const complaint = prepareComplaint(pickComplaint(rand, runtime.lastComplaintId), rand);
  const patience = rollPatience(rand);
  const entry: PatronQueueEntry = {
    id: `${complaint.id}@${elapsedMs}`,
    complaint,
    patronTypeId: complaint.patronTypeId,
    patienceMaxMs: patience,
    patienceRemainingMs: patience,
    state: "waiting",
  };
  return {
    ...runtime,
    entries: [...runtime.entries, entry],
    nextSpawnAtMs,
    lastComplaintId: complaint.id,
  };
}

/** 모든 대기자(응대 중 포함)의 인내심을 감소시키고 0이면 leaving으로 전이한다. */
export function tickPatronPatience(runtime: ComplaintRuntime, deltaMs: number): ComplaintRuntime {
  const delta = Math.max(0, Math.round(deltaMs));
  if (delta === 0 || runtime.entries.length === 0) {
    return runtime;
  }
  let changed = false;
  const entries = runtime.entries.map((entry) => {
    if (entry.state === "leaving") {
      return entry;
    }
    const remaining = Math.max(0, entry.patienceRemainingMs - delta);
    if (remaining === entry.patienceRemainingMs) {
      return entry;
    }
    changed = true;
    if (remaining <= 0) {
      return { ...entry, patienceRemainingMs: 0, state: "leaving" as const };
    }
    return { ...entry, patienceRemainingMs: remaining };
  });
  if (!changed) {
    return runtime;
  }
  const activeLeft =
    runtime.activeId !== null &&
    entries.some((entry) => entry.id === runtime.activeId && entry.state === "leaving");
  return { ...runtime, entries, activeId: activeLeft ? null : runtime.activeId };
}

/** 응대할 대기자를 활성화한다. 이미 응대 중이면 그대로 반환한다. */
export function activatePatron(runtime: ComplaintRuntime, id?: string): ComplaintRuntime {
  if (runtime.activeId !== null) {
    return runtime;
  }
  const target =
    runtime.entries.find((entry) => entry.id === id && entry.state === "waiting") ??
    runtime.entries.find((entry) => entry.state === "waiting");
  if (!target) {
    return runtime;
  }
  return {
    ...runtime,
    activeId: target.id,
    entries: runtime.entries.map((entry) =>
      entry.id === target.id ? { ...entry, state: "active" as const } : entry,
    ),
  };
}

/** 응대 중인 대기자를 포기(닫기·타임아웃) 처리한다. */
export function abandonActivePatron(runtime: ComplaintRuntime): ComplaintRuntime {
  if (runtime.activeId === null) {
    return runtime;
  }
  const active = runtime.entries.find((entry) => entry.id === runtime.activeId);
  const entries = runtime.entries.map((entry) =>
    entry.id === runtime.activeId ? { ...entry, state: "leaving" as const } : entry,
  );
  return {
    ...runtime,
    entries,
    activeId: null,
    lastComplaintId: active?.complaint.id ?? runtime.lastComplaintId,
  };
}

/** 활성 민원의 선택지를 확정하고 대기열에서 제거한다. */
export function resolvePatron(
  runtime: ComplaintRuntime,
  choiceId: string,
  _nowMs: number,
): { runtime: ComplaintRuntime; result: ComplaintResolution | null } {
  if (runtime.activeId === null) {
    return { runtime, result: null };
  }
  const active = runtime.entries.find((entry) => entry.id === runtime.activeId);
  if (!active) {
    return { runtime, result: null };
  }
  const choice = active.complaint.choices.find((candidate) => candidate.id === choiceId);
  if (!choice) {
    return { runtime, result: null };
  }
  const resolution: ComplaintResolution = {
    complaintId: active.complaint.id,
    patronTypeId: active.complaint.patronTypeId,
    choiceId: choice.id,
    isRecommended: choice.isRecommended,
    satisfactionDelta: choice.satisfactionDelta,
    feedback: choice.feedback,
  };
  // 응대 태도는 남은 대기자의 인내심에도 영향을 준다(FR-8 "대기 영향").
  const patienceDelta = choice.patienceDeltaMs ?? Math.round(choice.satisfactionDelta * 200);
  const remainingEntries = runtime.entries
    .filter((entry) => entry.id !== active.id)
    .map((entry) =>
      entry.state === "leaving"
        ? entry
        : {
            ...entry,
            patienceRemainingMs: Math.max(1, entry.patienceRemainingMs + patienceDelta),
          },
    );
  return {
    runtime: {
      ...runtime,
      entries: remainingEntries,
      activeId: null,
      lastComplaintId: active.complaint.id,
      resolved: [...runtime.resolved, resolution],
    },
    result: resolution,
  };
}

/** 이탈(leaving) 대기자를 대기열에서 제거한다. */
export function pruneLeaving(runtime: ComplaintRuntime): ComplaintRuntime {
  if (!runtime.entries.some((entry) => entry.state === "leaving")) {
    return runtime;
  }
  return { ...runtime, entries: runtime.entries.filter((entry) => entry.state !== "leaving") };
}

/**
 * 이번 tick에서 새로 인내심 0이 된 대기자 수를 센다(페널티 1회 적용용).
 * 호출 측은 tick 전후 런타임을 넘긴다.
 */
export function countNewlyAbandoned(before: ComplaintRuntime, after: ComplaintRuntime): number {
  const previously = new Set(
    before.entries.filter((entry) => entry.state === "leaving").map((entry) => entry.id),
  );
  return after.entries.filter((entry) => entry.state === "leaving" && !previously.has(entry.id))
    .length;
}

export function waitingCount(runtime: ComplaintRuntime): number {
  return runtime.entries.filter((entry) => entry.state !== "leaving").length;
}

export function activeEntry(runtime: ComplaintRuntime): PatronQueueEntry | null {
  if (runtime.activeId === null) {
    return null;
  }
  return runtime.entries.find((entry) => entry.id === runtime.activeId) ?? null;
}
