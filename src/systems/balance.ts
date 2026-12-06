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

// 몰래 딴짓(관장 순찰 회피) 초안 — 플레이테스트 보정 대상
export const SLACK_OFF_DURATION_MS = 45_000;
export const SLACK_OFF_MIN_ELAPSED_MS = 30_000;
export const SLACK_OFF_TRIGGER_CHANCE = 0.6;
export const SLACK_OFF_SNACK_COUNT = 5;
export const SLACK_OFF_SNACK_RADIUS = 14;
export const SLACK_OFF_SNACK_SCORE = 1;
export const SLACK_OFF_PATROL_SPEED = 80;
export const SLACK_OFF_CHASE_SPEED = 200;
export const SLACK_OFF_SIGHT_RANGE = 220;
export const SLACK_OFF_SIGHT_HALF_ANGLE_DEG = 40;
export const SLACK_OFF_PROXIMITY_RANGE = 70;
export const SLACK_OFF_CATCH_RADIUS = 28;
export const SLACK_OFF_LOSE_CHASE_MS = 2_500;
export const SLACK_OFF_MAX_STEP_MS = 100;
export const SLACK_OFF_SUCCESS_REPUTATION = 1;
export const SLACK_OFF_SUCCESS_BUDGET = 2;
export const SLACK_OFF_FAIL_PENALTY = 2;
