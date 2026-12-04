import { beforeEach, describe, expect, it } from "vitest";
import {
  TELEMETRY_MAX_EVENTS,
  TELEMETRY_STORAGE_KEY,
  clear,
  record,
  snapshot,
} from "../src/services/telemetry";
import type { TelemetryEvent } from "../src/types/game";

function event(index: number): TelemetryEvent {
  return {
    type: "task_complete",
    at: 1_000 + index,
    day: 1,
    payload: { kind: "shelving", ok: true, index },
  };
}

describe("telemetry", () => {
  beforeEach(() => {
    clear();
  });

  it("이벤트를 기록하고 스냅샷으로 돌려준다", () => {
    record({ type: "session_start", at: 1, day: 1 });
    expect(snapshot()).toHaveLength(1);
    expect(snapshot()[0]?.type).toBe("session_start");
  });

  it("최대 500건만 유지한다", () => {
    for (let index = 0; index < TELEMETRY_MAX_EVENTS + 25; index += 1) {
      record(event(index));
    }
    const events = snapshot();
    expect(events).toHaveLength(TELEMETRY_MAX_EVENTS);
    expect(events[0]?.payload?.index).toBe(25);
    expect(events.at(-1)?.payload?.index).toBe(TELEMETRY_MAX_EVENTS + 24);
  });

  it("clear는 기록과 저장 키를 비운다", () => {
    record(event(0));
    clear();
    expect(snapshot()).toHaveLength(0);
    expect(globalThis.localStorage?.getItem(TELEMETRY_STORAGE_KEY) ?? null).toBeNull();
  });

  it("스냅샷은 복사본이라 원본을 바꾸지 않는다", () => {
    record(event(0));
    const copy = snapshot();
    copy[0]!.payload!.index = 999;
    expect(snapshot()[0]?.payload?.index).toBe(0);
  });

  it("payload에 식별자·자유 텍스트 없이 원시 값만 담는다", () => {
    record({ type: "complaint_resolve", at: 1, day: 1, payload: { patron: "gentle", delta: 4 } });
    const payload = snapshot()[0]?.payload ?? {};
    for (const value of Object.values(payload)) {
      expect(["string", "number", "boolean"]).toContain(typeof value);
    }
  });
});
