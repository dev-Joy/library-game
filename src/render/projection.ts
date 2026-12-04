/**
 * 2.5D 사선(3/4) 시점 순수 투영 유틸.
 * DOM/melonJS에 의존하지 않으며 히트 판정 정합을 위해 월드 좌표는 그대로 유지한다.
 */

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

/** 기본 압출 강도(가로는 너비, 세로는 높이 대비 오프셋 비율). */
export const EXTRUDE_STRENGTH = 0.08;
/** 접지 그림자의 좌우 여백 비율. */
export const SHADOW_INSET_X = 0.08;
/** 접지 그림자의 세로 두께 비율. */
export const SHADOW_HEIGHT_RATIO = 0.12;

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface ShadowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 월드 좌표를 화면 좌표로 변환한다.
 * 클릭/드롭 AABB가 시각 위치와 어긋나지 않도록 좌표를 그대로 반환한다.
 */
export function toScreen(worldX: number, worldY: number): ScreenPoint {
  return { x: worldX, y: worldY };
}

/** y + height를 깊이 정렬 키로 사용한다(앞쪽일수록 큰 값). */
export function depthOf(y: number, height: number): number {
  return y + height;
}

/** 사물의 윗면/옆면이 보이도록 하는 작은 3/4 압출 오프셋. */
export function extrudeOffset(
  width: number,
  height: number,
  strength = EXTRUDE_STRENGTH,
): ScreenPoint {
  const scale = Number.isFinite(strength) ? strength : EXTRUDE_STRENGTH;
  return { x: width * scale * 0.5, y: -height * scale };
}

/** 접지 그림자 타원의 경계 사각형. */
export function groundShadowRect(x: number, y: number, w: number, h: number): ShadowRect {
  const inset = Math.max(0, w) * SHADOW_INSET_X;
  const shadowHeight = Math.max(0, h) * SHADOW_HEIGHT_RATIO;
  return {
    x: x + inset,
    y: y + h - shadowHeight,
    w: Math.max(0, w - inset * 2),
    h: shadowHeight,
  };
}

/** y 깊이 정렬 키(클수록 앞). */
export function sortKey(y: number, height: number, offset = 0): number {
  return depthOf(y, height) + offset;
}
