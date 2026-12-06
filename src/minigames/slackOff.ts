/**
 * 몰래 딴짓(관장 순찰 회피) 순수 규칙.
 * DOM/melonJS에 의존하지 않으며 rand 주입만 사용한다(Math.random 직접 호출 금지).
 * 모든 함수는 입력 state를 변경하지 않고 새 객체를 반환한다.
 */
import {
  SLACK_OFF_CATCH_RADIUS,
  SLACK_OFF_CHASE_SPEED,
  SLACK_OFF_DURATION_MS,
  SLACK_OFF_FAIL_PENALTY,
  SLACK_OFF_LOSE_CHASE_MS,
  SLACK_OFF_MAX_STEP_MS,
  SLACK_OFF_MIN_ELAPSED_MS,
  SLACK_OFF_PATROL_SPEED,
  SLACK_OFF_PROXIMITY_RANGE,
  SLACK_OFF_SIGHT_HALF_ANGLE_DEG,
  SLACK_OFF_SIGHT_RANGE,
  SLACK_OFF_SNACK_COUNT,
  SLACK_OFF_SNACK_RADIUS,
  SLACK_OFF_SNACK_SCORE,
  SLACK_OFF_SUCCESS_BUDGET,
  SLACK_OFF_SUCCESS_REPUTATION,
} from "../systems/balance";

export type SlackOffPhase = "idle" | "active" | "chase" | "ended";
export type SlackOffAlert = "calm" | "suspicious" | "chasing";
export type SlackOffOutcome = "success" | "fail" | "aborted";

export interface PlayArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Snack {
  id: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface PatrolPoint extends Point {}

export interface SlackOffPatrol extends Point {
  facing: number;
  waypointIndex: number;
}

export interface SlackOffConfig {
  durationMs: number;
  snackCount: number;
  snackRadius: number;
  snackScore: number;
  patrolSpeed: number;
  chaseSpeed: number;
  sightRange: number;
  sightHalfAngleDeg: number;
  proximityRange: number;
  catchRadius: number;
  loseChaseMs: number;
  maxStepMs: number;
}

export interface SlackOffState {
  phase: SlackOffPhase;
  elapsedMs: number;
  remainingMs: number;
  snacks: Snack[];
  collected: number;
  patrol: SlackOffPatrol;
  alert: SlackOffAlert;
  caught: boolean;
  lostSightMs: number;
  /** 순찰 경로(State가 소유, NPC는 표시만 한다). */
  waypoints: PatrolPoint[];
}

export interface SlackOffInput extends Point {}

export interface SlackOffResult {
  outcome: SlackOffOutcome;
  collected: number;
  score: number;
  reputationBonus: number;
  budgetBonus: number;
  satisfactionPenalty: number;
}

/** 사서 이동 경계와 동일한 인월드 플레이 영역. */
export const SLACK_OFF_PLAY_AREA: PlayArea = { x: 20, y: 150, width: 1240, height: 540 };

/** 순찰 웨이포인트 여백 상한(px). */
const WAYPOINT_MARGIN = 80;
/** 간식 겹침 회피 재시도 상한. */
const SNACK_ATTEMPTS = 8;
/** 시야 범위 대비 "수상한" 판정 범위 배율. */
const SUSPICIOUS_RANGE_SCALE = 1.25;
const EPS = 1e-6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** 각도를 (-PI, PI]로 정규화한다. */
function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  let value = (angle + Math.PI) % twoPi;
  if (value < 0) {
    value += twoPi;
  }
  return value - Math.PI;
}

export function createSlackOffConfig(): SlackOffConfig {
  return {
    durationMs: SLACK_OFF_DURATION_MS,
    snackCount: SLACK_OFF_SNACK_COUNT,
    snackRadius: SLACK_OFF_SNACK_RADIUS,
    snackScore: SLACK_OFF_SNACK_SCORE,
    patrolSpeed: SLACK_OFF_PATROL_SPEED,
    chaseSpeed: SLACK_OFF_CHASE_SPEED,
    sightRange: SLACK_OFF_SIGHT_RANGE,
    sightHalfAngleDeg: SLACK_OFF_SIGHT_HALF_ANGLE_DEG,
    proximityRange: SLACK_OFF_PROXIMITY_RANGE,
    catchRadius: SLACK_OFF_CATCH_RADIUS,
    loseChaseMs: SLACK_OFF_LOSE_CHASE_MS,
    maxStepMs: SLACK_OFF_MAX_STEP_MS,
  };
}

/** 이동 영역 안 4개 순찰 지점(좌상 → 우상 → 우하 → 좌하). */
export function patrolWaypointsOf(area: PlayArea): PatrolPoint[] {
  const margin = Math.max(0, Math.min(WAYPOINT_MARGIN, area.width / 3, area.height / 3));
  const left = area.x + margin;
  const right = area.x + area.width - margin;
  const top = area.y + margin;
  const bottom = area.y + area.height - margin;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}

/**
 * 하루 1회 발생 판정.
 * 이미 판정했거나 최소 경과 전이면 rand를 소비하지 않고 false를 반환한다.
 */
export function shouldStartSlackOff(
  rand: () => number,
  elapsedMs: number,
  alreadyRolled: boolean,
  chance: number,
): boolean {
  if (alreadyRolled) {
    return false;
  }
  if (elapsedMs < SLACK_OFF_MIN_ELAPSED_MS) {
    return false;
  }
  if (chance <= 0) {
    return false;
  }
  return rand() < chance;
}

/** 라운드 초기 상태: 간식 스폰 + 관장 순찰 시작점·방향·경로. */
export function createSlackOffRound(
  rand: () => number,
  config: SlackOffConfig,
  area: PlayArea,
): SlackOffState {
  const waypoints = patrolWaypointsOf(area);
  const margin = Math.max(config.snackRadius + 24, 40);
  const minX = area.x + margin;
  const maxX = area.x + area.width - margin;
  const minY = area.y + margin;
  const maxY = area.y + area.height - margin;
  const minGap = config.snackRadius * 2;

  const snacks: Snack[] = [];
  for (let id = 0; id < config.snackCount; id += 1) {
    let x = minX;
    let y = minY;
    for (let attempt = 0; attempt < SNACK_ATTEMPTS; attempt += 1) {
      x = minX + clamp(rand(), 0, 1) * (maxX - minX);
      y = minY + clamp(rand(), 0, 1) * (maxY - minY);
      const overlaps = snacks.some((snack) => distanceBetween(snack, { x, y }) < minGap);
      if (!overlaps) {
        break;
      }
    }
    snacks.push({ id, x, y, collected: false });
  }

  const first = waypoints[0] ?? { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  const second = waypoints[1] ?? first;
  const patrol: SlackOffPatrol = {
    x: first.x,
    y: first.y,
    facing: Math.atan2(second.y - first.y, second.x - first.x),
    waypointIndex: waypoints.length > 0 ? 1 % waypoints.length : 0,
  };

  return {
    phase: "active",
    elapsedMs: 0,
    remainingMs: config.durationMs,
    snacks,
    collected: 0,
    patrol,
    alert: "calm",
    caught: false,
    lostSightMs: 0,
    waypoints,
  };
}

/** 근접(360°)·시야각 판정으로 경계 상태를 돌려준다. */
export function detectPlayer(
  patrol: SlackOffPatrol,
  player: SlackOffInput,
  config: SlackOffConfig,
): SlackOffAlert {
  const dist = distanceBetween(patrol, player);
  if (dist <= config.proximityRange) {
    return "chasing";
  }
  const halfAngle = (config.sightHalfAngleDeg * Math.PI) / 180;
  const angle = Math.atan2(player.y - patrol.y, player.x - patrol.x);
  const inCone = Math.abs(normalizeAngle(angle - patrol.facing)) <= halfAngle;
  if (!inCone) {
    return "calm";
  }
  if (dist <= config.sightRange) {
    return "chasing";
  }
  if (dist <= config.sightRange * SUSPICIOUS_RANGE_SCALE) {
    return "suspicious";
  }
  return "calm";
}

/** 반경 이내 미획득 간식을 1개만 획득한다(변경 없으면 동일 참조). */
export function collectSnacks(
  state: SlackOffState,
  player: SlackOffInput,
  config: SlackOffConfig,
): SlackOffState {
  const index = state.snacks.findIndex(
    (snack) => !snack.collected && distanceBetween(snack, player) <= config.snackRadius,
  );
  if (index < 0) {
    return state;
  }
  const snacks = state.snacks.map((snack, snackIndex) =>
    snackIndex === index ? { ...snack, collected: true } : snack,
  );
  return { ...state, snacks, collected: state.collected + 1 };
}

/** 관장을 순찰/추격 상태에 맞게 이동시킨다(State 불변). */
function movePatrol(
  state: SlackOffState,
  phase: SlackOffPhase,
  player: SlackOffInput,
  config: SlackOffConfig,
  step: number,
): SlackOffPatrol {
  const patrol = state.patrol;

  if (phase === "chase") {
    const dx = player.x - patrol.x;
    const dy = player.y - patrol.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= EPS) {
      return patrol;
    }
    const travel = (config.chaseSpeed * step) / 1000;
    return {
      x: patrol.x + (dx / dist) * travel,
      y: patrol.y + (dy / dist) * travel,
      facing: Math.atan2(dy, dx),
      waypointIndex: patrol.waypointIndex,
    };
  }

  if (state.waypoints.length === 0) {
    return patrol;
  }
  const count = state.waypoints.length;
  const index = ((patrol.waypointIndex % count) + count) % count;
  const target = state.waypoints[index]!;
  const dx = target.x - patrol.x;
  const dy = target.y - patrol.y;
  const dist = Math.hypot(dx, dy);
  const nextIndex = (index + 1) % state.waypoints.length;
  if (dist <= EPS) {
    return { ...patrol, waypointIndex: nextIndex };
  }
  const facing = Math.atan2(dy, dx);
  const travel = (config.patrolSpeed * step) / 1000;
  if (dist <= travel) {
    return { x: target.x, y: target.y, facing, waypointIndex: nextIndex };
  }
  return {
    x: patrol.x + (dx / dist) * travel,
    y: patrol.y + (dy / dist) * travel,
    facing,
    waypointIndex: index,
  };
}

/** 한 틱 진행: dt 클램프 → 시간 갱신 → 감지/추격 전환 → 관장 이동 → 접촉/종료 판정. */
export function tickSlackOff(
  state: SlackOffState,
  dt: number,
  input: SlackOffInput,
  config: SlackOffConfig,
): SlackOffState {
  if (state.phase === "ended") {
    return state;
  }

  const step = Math.min(Math.max(0, Number.isFinite(dt) ? dt : 0), config.maxStepMs);
  const elapsedMs = state.elapsedMs + step;
  const remainingMs = Math.max(0, state.remainingMs - step);
  const alert = detectPlayer(state.patrol, input, config);

  let phase: SlackOffPhase = state.phase;
  let lostSightMs = state.lostSightMs;
  if (alert === "chasing") {
    phase = "chase";
    lostSightMs = 0;
  } else if (phase === "chase") {
    lostSightMs = state.lostSightMs + step;
    if (lostSightMs >= config.loseChaseMs) {
      phase = "active";
      lostSightMs = 0;
    }
  }

  const patrol = movePatrol(state, phase, input, config, step);
  const caught =
    state.caught || (phase === "chase" && distanceBetween(patrol, input) <= config.catchRadius);
  const ended = caught || remainingMs <= 0;

  return {
    ...state,
    phase: ended ? "ended" : phase,
    elapsedMs,
    remainingMs,
    patrol,
    alert,
    caught,
    lostSightMs,
  };
}

/** 종료 상태 점수·보상 산출(추격 접촉 시 실패·만족도 페널티). */
export function scoreRound(state: SlackOffState, config: SlackOffConfig): SlackOffResult {
  const score = state.collected * config.snackScore;
  if (state.caught) {
    return {
      outcome: "fail",
      collected: state.collected,
      score,
      reputationBonus: 0,
      budgetBonus: 0,
      satisfactionPenalty: SLACK_OFF_FAIL_PENALTY,
    };
  }
  if (state.phase !== "ended") {
    return {
      outcome: "aborted",
      collected: 0,
      score: 0,
      reputationBonus: 0,
      budgetBonus: 0,
      satisfactionPenalty: 0,
    };
  }
  const rewarded = state.collected > 0;
  return {
    outcome: "success",
    collected: state.collected,
    score,
    reputationBonus: rewarded ? SLACK_OFF_SUCCESS_REPUTATION : 0,
    budgetBonus: rewarded ? SLACK_OFF_SUCCESS_BUDGET : 0,
    satisfactionPenalty: 0,
  };
}
