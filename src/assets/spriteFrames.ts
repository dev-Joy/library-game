/**
 * 스프라이트 프레임 인덱스 순수 로직.
 * DOM/melonJS 의존이 없어 node 테스트에서 그대로 검증할 수 있다.
 *
 * 시트 레이아웃(고정 셀): 8열.
 * - row 0: 사서(걷기 0~3, 대기 4~5, 집기 6, 정리 7)
 * - row 1..10: `PATRON_TYPES` 순서의 이용자 1명당 1행(대기 0~1, 초조 2~3)
 */

export type SpriteMotion = "idle" | "walk" | "work" | "anxious" | "pickup";
export type PatronMotion = "idle" | "anxious";

export const SPRITE_COLUMNS = 8;
export const PATRON_ROW_OFFSET = 1;
export const PATRON_ROW_COUNT = 10;
export const PATRON_LOCAL_FRAMES = 4;

const PATRON_ANXIOUS_FRAME_MS = 140;
const PATRON_IDLE_FRAME_MS = 500;

const WALK_FRAME_MS = 150;
const ANXIOUS_FRAME_MS = 110;
const IDLE_FRAME_MS = 500;

const WALK_FRAME_COUNT = 4;
const IDLE_FIRST_FRAME = 4;
const IDLE_FRAME_COUNT = 2;
/** 사서 전용 액션 프레임: 집기(숙임/손 뻗기), 정리(서가 삽입). */
export const LIBRARIAN_PICKUP_FRAME = IDLE_FIRST_FRAME + IDLE_FRAME_COUNT;
export const LIBRARIAN_WORK_FRAME = LIBRARIAN_PICKUP_FRAME + 1;

/**
 * 사서(0행) 모션과 경과 시간으로 0~(frameCount-1) 열 인덱스를 계산한다.
 * 같은 입력에는 항상 같은 결과를 돌려주며, 프레임 수 경계를 넘지 않는다.
 */
export function frameFor(
  motion: SpriteMotion,
  elapsedMs: number,
  frameCount = SPRITE_COLUMNS,
): number {
  const count = Math.max(1, Math.floor(frameCount));
  const elapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const walkCount = Math.min(WALK_FRAME_COUNT, count);
  const idleCount = Math.max(0, Math.min(IDLE_FRAME_COUNT, count - IDLE_FIRST_FRAME));

  switch (motion) {
    case "walk":
      return Math.floor(elapsed / WALK_FRAME_MS) % walkCount;
    case "anxious":
      return Math.floor(elapsed / ANXIOUS_FRAME_MS) % walkCount;
    case "work":
      return Math.min(count - 1, LIBRARIAN_WORK_FRAME);
    case "pickup":
      return Math.min(count - 1, LIBRARIAN_PICKUP_FRAME);
    case "idle":
    default:
      if (idleCount === 0) {
        return 0;
      }
      return IDLE_FIRST_FRAME + (Math.floor(elapsed / IDLE_FRAME_MS) % idleCount);
  }
}

/**
 * 이용자(typeIndex = `PATRON_TYPES` 순서)의 절대 아틀라스 프레임 인덱스를 계산한다.
 * 대기는 0~1열, 초조는 2~3열을 번갈아 사용한다.
 */
export function patronFrameFor(
  typeIndex: number,
  motion: PatronMotion,
  elapsedMs: number,
  columns = SPRITE_COLUMNS,
): number {
  const safeColumns = Math.max(PATRON_LOCAL_FRAMES, Math.floor(columns));
  const elapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const safeIndex = Number.isFinite(typeIndex)
    ? Math.min(PATRON_ROW_COUNT - 1, Math.max(0, Math.floor(typeIndex)))
    : 0;
  const row = PATRON_ROW_OFFSET + safeIndex;
  const localFrame =
    motion === "anxious"
      ? 2 + (Math.floor(elapsed / PATRON_ANXIOUS_FRAME_MS) % 2)
      : Math.floor(elapsed / PATRON_IDLE_FRAME_MS) % 2;
  return row * safeColumns + localFrame;
}
