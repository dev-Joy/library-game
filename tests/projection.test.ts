import { describe, expect, it } from "vitest";
import {
  EXTRUDE_STRENGTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  depthOf,
  extrudeOffset,
  groundShadowRect,
  sortKey,
  toScreen,
} from "../src/render/projection";

describe("projection", () => {
  it("toScreen은 월드 좌표를 그대로 유지한다(히트 판정 정합)", () => {
    expect(toScreen(123, 456)).toEqual({ x: 123, y: 456 });
    expect(toScreen(0, 0)).toEqual({ x: 0, y: 0 });
    expect(toScreen(WORLD_WIDTH, WORLD_HEIGHT)).toEqual({ x: WORLD_WIDTH, y: WORLD_HEIGHT });
  });

  it("depthOf는 아래쪽 경계(y + height)를 깊이 키로 쓴다", () => {
    expect(depthOf(100, 50)).toBe(150);
    expect(depthOf(0, 0)).toBe(0);
    expect(depthOf(300, 100)).toBeGreaterThan(depthOf(200, 100));
  });

  it("extrudeOffset은 위쪽으로 작은 3/4 압출 오프셋을 만든다", () => {
    const offset = extrudeOffset(100, 200);
    expect(offset.x).toBeGreaterThan(0);
    expect(offset.y).toBeLessThan(0);
    expect(offset.x).toBeCloseTo(100 * EXTRUDE_STRENGTH * 0.5);
    expect(offset.y).toBeCloseTo(-200 * EXTRUDE_STRENGTH);

    const stronger = extrudeOffset(100, 200, 0.16);
    expect(stronger.y).toBeLessThan(offset.y);
  });

  it("groundShadowRect은 하단에 폭이 줄어든 접지 그림자를 만든다", () => {
    const rect = groundShadowRect(10, 20, 100, 50);
    expect(rect.x).toBeGreaterThan(10);
    expect(rect.x + rect.w / 2).toBeCloseTo(60);
    expect(rect.y).toBeGreaterThanOrEqual(20);
    expect(rect.y + rect.h).toBeCloseTo(70);
    expect(rect.w).toBeLessThan(100);
    expect(rect.h).toBeGreaterThan(0);
  });

  it("sortKey는 앞쪽(y가 큰) 대상일수록 큰 정렬 값을 준다", () => {
    expect(sortKey(300, 100)).toBeGreaterThan(sortKey(100, 100));
    expect(sortKey(100, 100, 50)).toBe(250);
  });
});
