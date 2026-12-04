/**
 * 1차 밸런싱 초안 상수.
 * T-06(5명 think-aloud) 결과에 따라 조정한다. 값은 여기서만 관리한다.
 */
export const PATIENCE_MIN_MS = 20_000;
export const PATIENCE_MAX_MS = 40_000;
export const RESPONSE_LIMIT_MS = 8_000;
export const ABANDON_PENALTY = 4;
export const PATIENCE_ZERO_PENALTY = 6;
export const MAX_WAITING = 4;

/** 업무 보상·페널티(기존 규칙 유지: 찾기 +3, 나머지 +2, 오답 -3). */
export const TASK_REWARD: Record<"shelving" | "sorting" | "bookSearch", number> = {
  shelving: 2,
  sorting: 2,
  bookSearch: 3,
};
export const TASK_PENALTY = 3;
