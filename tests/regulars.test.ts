import { describe, expect, it } from "vitest";
import {
  REGULARS,
  REGULAR_MEMORY_MAX,
  briefingForDay,
  meetRegulars,
  memoryForDay,
  regularNameOf,
  regularsForDay,
} from "../src/data/regulars";
import { PATRON_TYPES } from "../src/data/patrons";
import type { RegularPatron } from "../src/types/game";

describe("REGULARS", () => {
  it("가상 단골 5명의 id·유형이 유일하고 PATRON_TYPES와 맞는다", () => {
    expect(REGULARS).toHaveLength(5);
    expect(new Set(REGULARS.map((regular) => regular.id)).size).toBe(5);
    expect(new Set(REGULARS.map((regular) => regular.patronTypeId)).size).toBe(5);

    const validTypeIds = new Set(PATRON_TYPES.map((type) => type.id));
    for (const regular of REGULARS) {
      expect(regular.name.length).toBeGreaterThan(0);
      expect(validTypeIds.has(regular.patronTypeId)).toBe(true);
      expect(regular.memories.length).toBeGreaterThan(0);
    }
  });
});

describe("regularsForDay", () => {
  it("Day 1과 Day 6은 같은 단골 집합이고 Day 2는 한 칸 시프트한다", () => {
    expect(regularsForDay(1).map((regular) => regular.id)).toEqual(
      regularsForDay(6).map((regular) => regular.id),
    );
    expect(regularsForDay(1)).toHaveLength(2);
    expect(regularsForDay(2).map((regular) => regular.id)).toEqual([
      REGULARS[1]!.id,
      REGULARS[2]!.id,
    ]);
  });

  it("count를 단골 수 이하로 제한한다", () => {
    expect(regularsForDay(1, 99)).toHaveLength(REGULARS.length);
    expect(regularsForDay(1, 0)).toHaveLength(0);
  });
});

describe("meetRegulars", () => {
  it("신규 단골을 생성하고 재방문 시 마지막 방문일과 기억을 갱신한다", () => {
    const seed = REGULARS[0]!;
    const created = meetRegulars({}, [seed.id], 3);
    const patron = created[seed.id]!;
    expect(patron).toMatchObject({
      id: seed.id,
      name: seed.name,
      patronTypeId: seed.patronTypeId,
      lastSeenDay: 3,
    });
    expect(patron.memory).toHaveLength(1);

    const revisited = meetRegulars(created, [seed.id], 4);
    expect(revisited[seed.id]!.lastSeenDay).toBe(4);
    expect(revisited[seed.id]!.memory).toHaveLength(2);
    expect(revisited[seed.id]!.memory[0]).toBe(patron.memory[0]);
  });

  it("기억을 중복 없이 최대 3개까지 유지한다", () => {
    const seed = REGULARS[0]!;
    let regulars: Record<string, RegularPatron> = {};
    for (let day = 1; day <= 6; day += 1) {
      regulars = meetRegulars(regulars, [seed.id], day);
    }
    const memory = regulars[seed.id]!.memory;
    expect(memory).toHaveLength(REGULAR_MEMORY_MAX);
    expect(new Set(memory).size).toBe(REGULAR_MEMORY_MAX);
  });

  it("같은 Day에 다시 만나도 기억이 중복되지 않는다", () => {
    const seed = REGULARS[0]!;
    const once = meetRegulars({}, [seed.id], 5);
    const before = once[seed.id]!.memory.slice();
    const twice = meetRegulars(once, [seed.id], 5);
    expect(twice[seed.id]!.memory).toEqual(before);
  });

  it("원본 객체를 변경하지 않는다", () => {
    const seed = REGULARS[0]!;
    const original = meetRegulars({}, [seed.id], 2);
    const snapshot = JSON.stringify(original);
    const next = meetRegulars(original, [seed.id], 5);
    expect(JSON.stringify(original)).toBe(snapshot);
    expect(next).not.toBe(original);
    expect(next[seed.id]).not.toBe(original[seed.id]);
    expect(next[seed.id]!.memory).not.toBe(original[seed.id]!.memory);
  });

  it("등록되지 않은 id는 무시한다", () => {
    const regulars = meetRegulars({}, ["unknown-regular"], 1);
    expect(regulars).toEqual({});
  });

  it("전달된 id만 갱신하고 지정되지 않은 단골은 건드리지 않는다", () => {
    const [first, second] = REGULARS;
    const before = meetRegulars({}, [first!.id], 2);
    const snapshot = JSON.stringify(before);

    const next = meetRegulars(before, [second!.id], 3);
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(next[first!.id]).toBe(before[first!.id]);
    expect(next[second!.id]).toBeDefined();
    expect(Object.keys(next).sort()).toEqual([first!.id, second!.id].sort());
  });
});

describe("memoryForDay", () => {
  it("같은 날짜에 항상 같은 기억을 돌려준다", () => {
    const seed = REGULARS[0]!;
    expect(memoryForDay(seed, 4)).toBe(memoryForDay(seed, 4));
    expect(seed.memories).toContain(memoryForDay(seed, 4));
    expect(memoryForDay(seed, 5)).toBe(memoryForDay(seed, 1));
  });

  it("Day별로 seed memories를 순환한 실제 문구를 돌려준다", () => {
    for (const seed of REGULARS) {
      for (let day = 1; day <= seed.memories.length * 2; day += 1) {
        const memory = memoryForDay(seed, day);
        expect(memory).toBe(seed.memories[(day - 1) % seed.memories.length]);
        expect(memory.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("briefingForDay", () => {
  it("Day별 팁·목표를 결정적으로 순환하고 항상 비어 있지 않다", () => {
    for (let day = 1; day <= 7; day += 1) {
      const briefing = briefingForDay(day);
      expect(briefing.tip.length).toBeGreaterThan(0);
      expect(briefing.goal.length).toBeGreaterThan(0);
      expect(briefingForDay(day)).toEqual(briefing);
    }
    expect(briefingForDay(1)).toEqual(briefingForDay(4));
  });
});

describe("regularNameOf", () => {
  it("단골 id의 이름을 돌려주고 미존재 id는 그대로 돌려준다", () => {
    const seed = REGULARS[0]!;
    expect(regularNameOf(seed.id)).toBe(seed.name);
    expect(regularNameOf("missing-regular")).toBe("missing-regular");
  });
});
