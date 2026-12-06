import { describe, expect, it } from "vitest";
import {
  PATRON_ROW_COUNT,
  PATRON_ROW_OFFSET,
  SPRITE_COLUMNS,
  frameFor,
  patronFrameFor,
} from "../src/assets/spriteFrames";

describe("frameFor", () => {
  it("걷기 프레임은 0~3 범위에서 순환한다", () => {
    const seen = new Set<number>();
    for (let elapsed = 0; elapsed < 2_000; elapsed += 50) {
      const frame = frameFor("walk", elapsed);
      expect(frame).toBeGreaterThanOrEqual(0);
      expect(frame).toBeLessThanOrEqual(3);
      seen.add(frame);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
  });

  it("대기 프레임은 4~5 범위에 머문다", () => {
    for (let elapsed = 0; elapsed < 2_000; elapsed += 50) {
      const frame = frameFor("idle", elapsed);
      expect(frame).toBeGreaterThanOrEqual(4);
      expect(frame).toBeLessThanOrEqual(5);
    }
  });

  it("프레임 수 경계를 넘지 않는다", () => {
    for (const motion of ["idle", "walk", "work", "anxious", "pickup"] as const) {
      for (const count of [1, 2, 4, 6]) {
        for (let elapsed = 0; elapsed < 1_000; elapsed += 100) {
          const frame = frameFor(motion, elapsed, count);
          expect(frame).toBeGreaterThanOrEqual(0);
          expect(frame).toBeLessThanOrEqual(count - 1);
        }
      }
    }
  });

  it("같은 입력에는 항상 같은 프레임을 준다(결정적)", () => {
    expect(frameFor("walk", 640)).toBe(frameFor("walk", 640));
    expect(frameFor("idle", 900)).toBe(frameFor("idle", 900));
    expect(frameFor("anxious", 330)).toBe(frameFor("anxious", 330));
  });

  it("음수/비정상 경과 시간은 0으로 취급한다", () => {
    expect(frameFor("walk", -100)).toBe(frameFor("walk", 0));
    expect(frameFor("idle", Number.NaN)).toBe(frameFor("idle", 0));
  });

  it("pickup/work 전용 프레임은 대기 프레임과 다르다", () => {
    const idleFrames = new Set<number>();
    for (let elapsed = 0; elapsed < 2_000; elapsed += 50) {
      idleFrames.add(frameFor("idle", elapsed));
    }
    for (const elapsed of [0, 250, 500, 1_000]) {
      expect(idleFrames.has(frameFor("pickup", elapsed))).toBe(false);
      expect(idleFrames.has(frameFor("work", elapsed))).toBe(false);
    }
    expect(frameFor("pickup", 0)).not.toBe(frameFor("work", 0));
  });
});

describe("patronFrameFor", () => {
  it("각 이용자 행에서 대기 프레임은 0~1열을 쓴다", () => {
    for (let typeIndex = 0; typeIndex < PATRON_ROW_COUNT; typeIndex += 1) {
      const rowBase = (PATRON_ROW_OFFSET + typeIndex) * SPRITE_COLUMNS;
      const seen = new Set<number>();
      for (let elapsed = 0; elapsed < 2_000; elapsed += 50) {
        const frame = patronFrameFor(typeIndex, "idle", elapsed);
        const column = frame - rowBase;
        expect(column).toBeGreaterThanOrEqual(0);
        expect(column).toBeLessThanOrEqual(1);
        seen.add(column);
      }
      expect([...seen].sort((a, b) => a - b)).toEqual([0, 1]);
    }
  });

  it("각 이용자 행에서 초조 프레임은 2~3열을 쓴다", () => {
    for (let typeIndex = 0; typeIndex < PATRON_ROW_COUNT; typeIndex += 1) {
      const rowBase = (PATRON_ROW_OFFSET + typeIndex) * SPRITE_COLUMNS;
      const seen = new Set<number>();
      for (let elapsed = 0; elapsed < 1_000; elapsed += 30) {
        const frame = patronFrameFor(typeIndex, "anxious", elapsed);
        const column = frame - rowBase;
        expect(column).toBeGreaterThanOrEqual(2);
        expect(column).toBeLessThanOrEqual(3);
        seen.add(column);
      }
      expect([...seen].sort((a, b) => a - b)).toEqual([2, 3]);
    }
  });

  it("typeIndex를 시트 행 범위로 제한하고 결정적이다", () => {
    const firstRow = PATRON_ROW_OFFSET * SPRITE_COLUMNS;
    expect(patronFrameFor(-5, "idle", 0)).toBeGreaterThanOrEqual(firstRow);
    expect(patronFrameFor(999, "idle", 0)).toBe(patronFrameFor(PATRON_ROW_COUNT - 1, "idle", 0));
    expect(patronFrameFor(3, "anxious", 440)).toBe(patronFrameFor(3, "anxious", 440));
  });
});
