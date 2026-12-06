/**
 * 절차적(캔버스 생성) CC0 스프라이트 시트와 `AssetPainter` 구현.
 * 외부 아틀라스를 받을 수 없으므로 사서/이용자 캐릭터를 저장소 내에서 그려 사용한다.
 * 어떤 단계든 실패하면 조용히 코드 도형 페인터로 폴백한다.
 */
import { TextureAtlas, loader } from "melonjs";
import {
  createPrototypePainter,
  setAssetPainter,
  PATRON_VISUALS,
  type AssetKey,
  type AssetPainter,
} from "./assetRegistry";
import { createRuntimeSpriteManifest, validateManifest } from "./manifest";
import { groundShadowRect } from "../render/projection";
import { shadowAlpha } from "../render/atmosphere";
import { preloadAssets } from "../render/assetLoader";
import {
  LIBRARIAN_PICKUP_FRAME,
  LIBRARIAN_WORK_FRAME,
  PATRON_ROW_OFFSET,
  SPRITE_COLUMNS,
  frameFor,
  patronFrameFor,
  type PatronMotion,
  type SpriteMotion,
} from "./spriteFrames";
import { PATRON_TYPES } from "../data/patrons";
import type { PatronTypeId } from "../types/game";

export { frameFor, patronFrameFor };
export type { PatronMotion, SpriteMotion };

export const SPRITE_CELL_WIDTH = 44;
export const SPRITE_CELL_HEIGHT = 60;
export const SPRITE_FRAME_COUNT = SPRITE_COLUMNS;

const BODY_COLOR = "#1d4ed8";
const BODY_ACCENT = "#0ea5e9";
const APRON_COLOR = "#e2e8f0";
const SKIN_COLOR = "#f2c9a0";
const HAIR_COLOR = "#3b2a20";
const PATRON_HAIR_COLOR = "#2b211b";
const BADGE_COLOR = "#facc15";
const LEG_COLOR = "#1e293b";
const SHADOW_COLOR = "#020617";

function drawLibrarianFrame(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  frame: number,
): void {
  const walking = frame < 4;
  const pickup = frame === LIBRARIAN_PICKUP_FRAME;
  const working = frame === LIBRARIAN_WORK_FRAME;
  const bob = walking ? (frame % 2 === 0 ? 0 : -1) : frame === 5 ? -1 : 0;
  // 집기 프레임은 무게중심을 낮춰 숙인 자세를 취한다.
  const y = originY + bob + (pickup ? 4 : 0);
  const cx = originX + SPRITE_CELL_WIDTH / 2;

  // 접지 그림자
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(originX + 22, originY + 56, 15, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 다리(걷기 프레임은 좌우 교대, 집기 프레임은 굽힌 자세)
  const stride = walking ? ([0, 3, 0, -3][frame % 4] ?? 0) : 0;
  const legTop = pickup ? y + 50 : y + 48;
  const legHeight = pickup ? 8 : 10;
  ctx.fillStyle = LEG_COLOR;
  ctx.fillRect(originX + 15 + stride, legTop, 6, legHeight);
  ctx.fillRect(originX + 23 - stride, legTop, 6, legHeight);

  // 몸통(니트) + 앞치마
  ctx.fillStyle = BODY_COLOR;
  ctx.fillRect(originX + 6, y + 22, 32, 27);
  ctx.fillStyle = BODY_ACCENT;
  ctx.fillRect(originX + 10, y + 24, 24, 5);
  ctx.fillStyle = APRON_COLOR;
  ctx.fillRect(originX + 12, y + 31, 20, 17);

  // 머리/머리카락
  ctx.fillStyle = SKIN_COLOR;
  ctx.beginPath();
  ctx.ellipse(cx, y + 14, 13, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = HAIR_COLOR;
  ctx.fillRect(originX + 8, y + 3, 28, 7);

  // 사서 배지
  ctx.fillStyle = BADGE_COLOR;
  ctx.fillRect(cx - 3, y + 36, 6, 6);

  if (pickup) {
    // 손 뻗기 + 집어 올리는 책
    ctx.fillStyle = SKIN_COLOR;
    ctx.fillRect(originX + 30, y + 36, 8, 5);
    ctx.fillStyle = "#f472b6";
    ctx.fillRect(originX + 34, y + 39, 8, 5);
  } else if (working) {
    // 정리 중인 책 더미를 두 손으로 받치는 자세
    ctx.fillStyle = SKIN_COLOR;
    ctx.fillRect(originX + 10, y + 38, 6, 4);
    ctx.fillRect(originX + 28, y + 38, 6, 4);
    ctx.fillStyle = "#34d399";
    ctx.fillRect(originX + 13, y + 34, 18, 4);
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(originX + 15, y + 30, 14, 4);
  }
}

function drawPatronFrame(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  typeId: PatronTypeId,
  frame: number,
): void {
  const visual = PATRON_VISUALS[typeId];
  const local = ((frame % 4) + 4) % 4;
  const anxious = local >= 2;
  const lean = anxious ? (local === 2 ? -1 : 1) : 0;
  const bob = anxious ? (local === 2 ? -1 : 0) : local === 1 ? -1 : 0;
  const x = originX + lean;
  const y = originY + bob;

  // 접지 그림자(몸통 흔들림과 무관하게 고정)
  ctx.save();
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(originX + 22, originY + 56, 15, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 다리
  ctx.fillStyle = LEG_COLOR;
  ctx.fillRect(x + 16, y + 48, 5, 10);
  ctx.fillRect(x + 23, y + 48, 5, 10);

  // 몸통 + 스카프
  ctx.fillStyle = visual.color;
  ctx.fillRect(x + 7, y + 22, 30, 26);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(x + 12, y + 24, 20, 4);

  // 머리/머리카락
  ctx.fillStyle = SKIN_COLOR;
  ctx.beginPath();
  ctx.ellipse(x + 22, y + 14, 12, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PATRON_HAIR_COLOR;
  ctx.fillRect(x + 10, y + 4, 24, 6);

  // 눈/입(초조 프레임은 치켜뜬 눈썹 + 굳은 입)
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(x + 18, y + 16, 3, 3);
  ctx.fillRect(x + 25, y + 16, 3, 3);
  if (anxious) {
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 15, y + 11);
    ctx.lineTo(x + 20, y + 13);
    ctx.moveTo(x + 24, y + 13);
    ctx.lineTo(x + 29, y + 11);
    ctx.stroke();
    ctx.fillRect(x + 20, y + 23, 8, 1);
  } else {
    ctx.fillRect(x + 20, y + 22, 6, 2);
  }
}

/** 브라우저에서만 호출한다. 사서 1행 + 이용자 10행을 그린다. */
export function createProceduralSpriteSheet(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SPRITE_CELL_WIDTH * SPRITE_COLUMNS;
  canvas.height = SPRITE_CELL_HEIGHT * (PATRON_ROW_OFFSET + PATRON_TYPES.length);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return canvas;
  }

  for (let frame = 0; frame < SPRITE_COLUMNS; frame += 1) {
    drawLibrarianFrame(ctx, frame * SPRITE_CELL_WIDTH, 0, frame);
  }

  PATRON_TYPES.forEach((patron, index) => {
    const rowY = (PATRON_ROW_OFFSET + index) * SPRITE_CELL_HEIGHT;
    for (let frame = 0; frame < SPRITE_COLUMNS; frame += 1) {
      drawPatronFrame(ctx, frame * SPRITE_CELL_WIDTH, rowY, patron.id, frame % 4);
    }
  });

  return canvas;
}

function clampLibrarianFrame(frame: number): number {
  if (!Number.isFinite(frame)) {
    return 0;
  }
  return Math.min(SPRITE_COLUMNS - 1, Math.max(0, Math.floor(frame)));
}

function patronIndexFromKey(key: AssetKey): number {
  if (!key.startsWith("patron.")) {
    return -1;
  }
  const typeId = key.slice("patron.".length) as PatronTypeId;
  return PATRON_TYPES.findIndex((patron) => patron.id === typeId);
}

/**
 * 아틀라스 페인터. `librarian`·`patron.*`만 아틀라스로 그리고 나머지 키는 폴백에 위임한다.
 */
export function createSpritePainter(atlas: TextureAtlas, fallback: AssetPainter): AssetPainter {
  return {
    has(key: AssetKey): boolean {
      return fallback.has(key);
    },
    paint(renderer, key, x, y, w, h, opts): void {
      const librarian = key === "librarian";
      const patronIndex = librarian ? -1 : patronIndexFromKey(key);
      if (!librarian && patronIndex < 0) {
        fallback.paint(renderer, key, x, y, w, h, opts);
        return;
      }

      try {
        if (opts?.iso) {
          // groundShadowRect는 좌상단/w/h이므로 fillEllipse(중심, 반지름)로 변환한다.
          const shadow = groundShadowRect(x, y, w, h);
          renderer.save();
          renderer.setGlobalAlpha(shadowAlpha());
          renderer.setColor(SHADOW_COLOR);
          renderer.fillEllipse(
            shadow.x + shadow.w / 2,
            shadow.y + shadow.h / 2,
            shadow.w / 2,
            shadow.h / 2,
          );
          renderer.restore();
        }

        let frame: number;
        if (librarian) {
          const motion: SpriteMotion = opts?.motion ?? "idle";
          frame = clampLibrarianFrame(opts?.frame ?? frameFor(motion, 0));
        } else {
          const motion: PatronMotion = opts?.motion === "anxious" ? "anxious" : "idle";
          frame = opts?.frame ?? patronFrameFor(patronIndex, motion, 0);
        }
        const safeFrame = Number.isFinite(frame) ? Math.floor(frame) : 0;
        const column = ((safeFrame % SPRITE_COLUMNS) + SPRITE_COLUMNS) % SPRITE_COLUMNS;
        const row = librarian ? 0 : PATRON_ROW_OFFSET + patronIndex;
        const sx = column * SPRITE_CELL_WIDTH;
        const sy = row * SPRITE_CELL_HEIGHT;
        const image = atlas.getTexture();

        renderer.save();
        try {
          renderer.setGlobalAlpha(Math.min(1, opts?.alpha ?? 1));
          if (opts?.facing === "left") {
            renderer.translate(x + w, y);
            renderer.scale(-1, 1);
            renderer.drawImage(image, sx, sy, SPRITE_CELL_WIDTH, SPRITE_CELL_HEIGHT, 0, 0, w, h);
          } else {
            renderer.drawImage(image, sx, sy, SPRITE_CELL_WIDTH, SPRITE_CELL_HEIGHT, x, y, w, h);
          }
          if (opts?.tint) {
            renderer.setGlobalAlpha(0.28);
            renderer.setColor(opts.tint);
            renderer.fillRect(x, y, w, h);
          }
        } finally {
          renderer.restore();
        }
      } catch {
        fallback.paint(renderer, key, x, y, w, h, opts);
      }
    },
  };
}

let manifestWarned = false;

/** 매니페스트 문제를 개발 모드에서 1회만 경고한다(throw 금지). */
function warnManifestProblems(problems: readonly string[]): void {
  if (manifestWarned || !import.meta.env.DEV) {
    return;
  }
  manifestWarned = true;
  console.warn(
    `[manifest] 에셋 매니페스트 검증 실패(${problems.length}건) — 코드 도형으로 폴백합니다.`,
    problems,
  );
}

/**
 * 브라우저 부트스트랩: 절차적 시트를 만들고 로드한 뒤 스프라이트 페인터를 설치한다.
 * 실패하면 코드 도형 페인터를 유지하고 false를 반환한다. 모듈 import 시 실행되지 않는다.
 */
export async function installSpritePainter(): Promise<boolean> {
  if (typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = createProceduralSpriteSheet();
    const manifest = createRuntimeSpriteManifest(canvas.toDataURL("image/png"));
    const problems = validateManifest([manifest]);
    if (problems.length > 0) {
      warnManifestProblems(problems);
      return false;
    }
    const result = await preloadAssets([manifest]);
    if (result.failed.length > 0) {
      return false;
    }
    const image = loader.getImage(manifest.name);
    if (!image) {
      return false;
    }
    const atlas = new TextureAtlas(
      { framewidth: SPRITE_CELL_WIDTH, frameheight: SPRITE_CELL_HEIGHT },
      image,
    );
    setAssetPainter(createSpritePainter(atlas, createPrototypePainter()));
    return true;
  } catch {
    return false;
  }
}
