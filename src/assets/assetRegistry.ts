/**
 * 프로토타입 2D 에셋 추상화 계층.
 * 기본 구현은 코드 기반 도형/픽셀 렌더러이며, `setAssetPainter`로 외부 스프라이트
 * 페인터를 주입하면 게임 로직 수정 없이 렌더링 소스를 교체할 수 있다.
 */
import type { Renderer } from "melonjs";
import type { PatronTypeId } from "../types/game";
import { shadowAlpha } from "../render/atmosphere";
import { extrudeOffset, groundShadowRect } from "../render/projection";

export type KdcShelfClass =
  | "000"
  | "100"
  | "200"
  | "300"
  | "400"
  | "500"
  | "600"
  | "700"
  | "800"
  | "900";

export type ShelfAssetKey = `shelf.${KdcShelfClass}`;
export type PatronAssetKey = `patron.${PatronTypeId}`;

export type AssetKey =
  | "floor"
  | "desk"
  | "cart"
  | "labelDesk"
  | "returnCart"
  | "holdShelf"
  | "librarian"
  | "patrol"
  | "snack"
  | ShelfAssetKey
  | PatronAssetKey;

export type AssetMotion = "idle" | "walk" | "work" | "anxious" | "pickup";

export interface AssetPaintOptions {
  tint?: string;
  alpha?: number;
  /** 아틀라스 프레임 인덱스. */
  frame?: number;
  /** 좌우 반전. */
  facing?: "left" | "right";
  /** 대기/걷기/작업/초조/집기 상태. */
  motion?: AssetMotion;
  /** 2.5D 사선 시점(접지 그림자·높이 압출). */
  iso?: boolean;
  /** 지면에서 띄운 높이(px, 시각 전용). */
  elevation?: number;
}

export interface AssetPainter {
  has(key: AssetKey): boolean;
  paint(
    renderer: Renderer,
    key: AssetKey,
    x: number,
    y: number,
    w: number,
    h: number,
    opts?: AssetPaintOptions,
  ): void;
}

export const KDC_SHELF_CLASSES: readonly KdcShelfClass[] = [
  "000",
  "100",
  "200",
  "300",
  "400",
  "500",
  "600",
  "700",
  "800",
  "900",
];

/** 이용자 유형별 프로토타입 색상과 표시 문자. */
export const PATRON_VISUALS: Record<PatronTypeId, { color: string; label: string }> = {
  expert: { color: "#8b5cf6", label: "전" },
  indecisive: { color: "#f59e0b", label: "우" },
  impatient: { color: "#ef4444", label: "빠" },
  nitpicker: { color: "#f97316", label: "트" },
  arrogant: { color: "#e11d48", label: "거" },
  cheerful: { color: "#22c55e", label: "쾌" },
  gentle: { color: "#14b8a6", label: "온" },
  skeptical: { color: "#0ea5e9", label: "의" },
  demanding: { color: "#a855f7", label: "요" },
  with_child: { color: "#eab308", label: "어" },
};

const SHELF_COLORS: Record<KdcShelfClass, string> = {
  "000": "#64748b",
  "100": "#7c6f9f",
  "200": "#6f7fa3",
  "300": "#4f7a7a",
  "400": "#4f7f5f",
  "500": "#6f7f4f",
  "600": "#8f6f5f",
  "700": "#6f6f8f",
  "800": "#7f5f6f",
  "900": "#5f6f8f",
};

function isShelfKey(key: AssetKey): key is ShelfAssetKey {
  return key.startsWith("shelf.");
}

function isPatronKey(key: AssetKey): key is PatronAssetKey {
  return key.startsWith("patron.");
}

function shelfClassOf(key: ShelfAssetKey): KdcShelfClass {
  return key.slice("shelf.".length) as KdcShelfClass;
}

function patronTypeOf(key: PatronAssetKey): PatronTypeId {
  return key.slice("patron.".length) as PatronTypeId;
}

const FURNITURE_KEYS: readonly AssetKey[] = [
  "desk",
  "cart",
  "labelDesk",
  "returnCart",
  "holdShelf",
];

function isFurnitureKey(key: AssetKey): boolean {
  return FURNITURE_KEYS.includes(key);
}

/** 걷기/초조 상태에서만 작은 상하 흔들림을 준다(대기 시 0). */
function bobOffset(motion?: AssetMotion, frame?: number): number {
  if (motion !== "walk" && motion !== "anxious") {
    return 0;
  }
  const safeFrame = Number.isFinite(frame) ? Math.abs(Math.floor(frame ?? 0)) : 0;
  if (motion === "walk") {
    return safeFrame % 2 === 0 ? 0 : -1;
  }
  return safeFrame % 2 === 0 ? -2 : 1;
}

function paintFloor(renderer: Renderer, x: number, y: number, w: number, h: number): void {
  renderer.setColor("#0f1a2e");
  renderer.fillRect(x, y, w, h);

  renderer.setColor("#14233d");
  for (let offset = 0; offset < w; offset += 80) {
    renderer.fillRect(x + offset, y, 1, h);
  }
  for (let offset = 0; offset < h; offset += 80) {
    renderer.fillRect(x, y + offset, w, 1);
  }

  renderer.setColor("#182c4f");
  renderer.fillRect(x + 330, y + 250, 620, 220);
  renderer.setColor("#1e365e");
  renderer.fillRect(x + 348, y + 268, 584, 184);

  // 중앙 안내 데스크 바닥 그림자
  renderer.setColor("rgba(2, 6, 23, 0.35)");
  renderer.fillRect(x + 820, y + 420, 420, 20);
}

function paintDesk(renderer: Renderer, x: number, y: number, w: number, h: number): void {
  renderer.setColor("#2a3f5f");
  renderer.fillRect(x, y, w, h);
  renderer.setColor("#3b5a82");
  renderer.fillRect(x + 6, y + 6, w - 12, h - 26);
  renderer.setColor("#8fb4d9");
  renderer.fillRect(x + 6, y + 6, w - 12, 6);

  // 모니터
  renderer.setColor("#0b1220");
  renderer.fillRect(x + w * 0.38, y + 20, w * 0.24, h * 0.42);
  renderer.setColor("#38bdf8");
  renderer.fillRect(x + w * 0.4, y + 24, w * 0.2, h * 0.34);

  // 서류/스탬프
  renderer.setColor("#e2e8f0");
  renderer.fillRect(x + 18, y + h - 20, 52, 8);
  renderer.setColor("#fbbf24");
  renderer.fillRect(x + w - 58, y + h - 24, 28, 12);
}

function paintCart(renderer: Renderer, x: number, y: number, w: number, h: number): void {
  renderer.setColor("#4338ca");
  renderer.fillRect(x, y, w, h - 18);
  renderer.setColor("#6366f1");
  renderer.fillRect(x + 6, y + 6, w - 12, h - 30);

  // 적재된 책 더미
  const colors = ["#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#c084fc"];
  for (let index = 0; index < 5; index += 1) {
    renderer.setColor(colors[index] ?? "#94a3b8");
    renderer.fillRect(x + 18 + index * 22, y + 14, 16, h - 46);
  }

  renderer.setColor("#1e1b4b");
  renderer.fillRect(x + 10, y + h - 22, w - 20, 8);
  renderer.fillEllipse(x + 34, y + h - 6, 16, 16);
  renderer.fillEllipse(x + w - 50, y + h - 6, 16, 16);
}

function paintLabelDesk(renderer: Renderer, x: number, y: number, w: number, h: number): void {
  renderer.setColor("#3f3a56");
  renderer.fillRect(x, y, w, h);
  renderer.setColor("#57506f");
  renderer.fillRect(x + 6, y + 6, w - 12, h - 24);
  renderer.setColor("#a78bfa");
  renderer.fillRect(x + 6, y + 6, w - 12, 6);

  // 라벨 프린터
  renderer.setColor("#111827");
  renderer.fillRect(x + w - 96, y + 24, 70, 42);
  renderer.setColor("#e2e8f0");
  renderer.fillRect(x + w - 88, y + 54, 54, 8);

  // 라벨 스트립
  for (let index = 0; index < 3; index += 1) {
    renderer.setColor(index === 0 ? "#f8fafc" : "#cbd5e1");
    renderer.fillRect(x + 20 + index * 78, y + 28, 64, 22);
    renderer.setColor("#475569");
    renderer.fillRect(x + 26 + index * 78, y + 36, 52, 2);
    renderer.fillRect(x + 26 + index * 78, y + 42, 34, 2);
  }
}

function paintShelf(
  renderer: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  mainClass: KdcShelfClass,
): void {
  renderer.setColor("#1e293b");
  renderer.fillRect(x, y, w, h);

  renderer.setColor(SHELF_COLORS[mainClass]);
  renderer.fillRect(x + 4, y + 4, w - 8, h - 8);

  // 하단 분류기호 라벨 바
  const labelBarHeight = 18;
  renderer.setColor("#0f172a");
  renderer.fillRect(x + 4, y + h - labelBarHeight - 4, w - 8, labelBarHeight);

  const rows = 3;
  const rowHeight = (h - 16 - labelBarHeight) / rows;
  for (let row = 0; row < rows; row += 1) {
    const rowY = y + 8 + row * rowHeight;
    renderer.setColor("#0f172a");
    renderer.fillRect(x + 8, rowY, w - 16, rowHeight - 6);
    renderer.setColor("#cbd5e1");
    renderer.fillRect(x + 8, rowY + rowHeight - 8, w - 16, 3);

    const seed = Number(mainClass.charAt(0)) + row;
    for (let book = 0; book < 6; book += 1) {
      const bookHeight = rowHeight - 18 - ((seed + book) % 3) * 4;
      const bookWidth = 8 + ((seed + book) % 2) * 3;
      const bookX = x + 12 + book * ((w - 24) / 6);
      const bookY = rowY + rowHeight - 11 - bookHeight;
      const palette = ["#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#c084fc", "#fb7185"];
      renderer.setColor(palette[(seed + book) % palette.length] ?? "#94a3b8");
      renderer.fillRect(bookX, bookY, bookWidth, bookHeight);
    }
  }

  renderer.setColor("rgba(2, 6, 23, 0.4)");
  renderer.fillRect(x, y + h - 4, w, 4);
}

function paintLibrarian(renderer: Renderer, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  // 그림자(페이즈별 강도)
  renderer.setColor(`rgba(2, 6, 23, ${shadowAlpha()})`);
  renderer.fillEllipse(x + w / 2, y + h - 4, (w - 4) / 2, 5);

  // 몸통(니트) + 앞치마
  renderer.setColor("#1d4ed8");
  renderer.fillRect(x + 5, y + 18, w - 10, h - 24);
  renderer.setColor("#0ea5e9");
  renderer.fillRect(x + 9, y + 20, w - 18, 6);
  renderer.setColor("#e2e8f0");
  renderer.fillRect(x + 10, y + 28, w - 20, h - 34);

  // 머리
  renderer.setColor("#f2c9a0");
  renderer.fillEllipse(x + 7, y + 2, w - 14, 18);
  renderer.setColor("#3b2a20");
  renderer.fillRect(x + 7, y, w - 14, 6);

  // 사서 배지
  renderer.setColor("#facc15");
  renderer.fillRect(cx - 3, y + 32, 6, 6);
}

function paintPatron(
  renderer: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  typeId: PatronTypeId,
): void {
  const visual = PATRON_VISUALS[typeId];
  renderer.setColor(`rgba(2, 6, 23, ${shadowAlpha()})`);
  renderer.fillEllipse(x + w / 2, y + h - 4, (w - 4) / 2, 5);

  renderer.setColor(visual.color);
  renderer.fillRect(x + 6, y + 18, w - 12, h - 24);
  renderer.setColor("#f2c9a0");
  renderer.fillEllipse(x + 9, y + 2, w - 18, 18);
  renderer.setColor("#2b211b");
  renderer.fillRect(x + 9, y, w - 18, 5);

  // 유형 색 스카프
  renderer.setColor("#f8fafc");
  renderer.fillRect(x + 10, y + 20, w - 20, 4);
}

/** 관장 순찰 NPC: 정장·셔츠·넥타이 코드 도형(경계 표시는 `PatrolNpc.draw`가 담당). */
function paintPatrol(renderer: Renderer, x: number, y: number, w: number, h: number): void {
  renderer.setColor(`rgba(2, 6, 23, ${shadowAlpha()})`);
  renderer.fillEllipse(x + w / 2, y + h - 4, (w - 4) / 2, 5);

  // 정장 몸통 + 셔츠 하이라이트
  renderer.setColor("#1e293b");
  renderer.fillRect(x + 6, y + 18, w - 12, h - 24);
  renderer.setColor("#e2e8f0");
  renderer.fillRect(x + w / 2 - 5, y + 20, 10, h - 30);

  // 얼굴 + 머리
  renderer.setColor("#f2c9a0");
  renderer.fillEllipse(x + 9, y + 2, w - 18, 18);
  renderer.setColor("#0f172a");
  renderer.fillRect(x + 9, y, w - 18, 5);

  // 넥타이
  renderer.setColor("#b91c1c");
  renderer.fillRect(x + w / 2 - 2, y + 22, 4, 14);
}

/** 도넛 간식: 그림자 + 도넛 링 + 하이라이트 + 구멍. */
function paintSnack(renderer: Renderer, x: number, y: number, w: number, h: number): void {
  renderer.setColor(`rgba(2, 6, 23, ${shadowAlpha()})`);
  renderer.fillEllipse(x + w / 2, y + h - 2, w / 2, 3);

  renderer.setColor("#f472b6");
  renderer.fillEllipse(x + w / 2, y + h / 2, w / 2, h / 2);
  renderer.setColor("#fbcfe8");
  renderer.fillEllipse(x + w / 2 - w / 8, y + h / 2 - h / 8, w / 5, h / 5);
  renderer.setColor("#7c2d12");
  renderer.fillEllipse(x + w / 2, y + h / 2, w / 6, h / 6);
}

function createPrototypePainterImpl(): AssetPainter {
  return {
    has(key: AssetKey): boolean {
      return (
        key === "floor" ||
        key === "desk" ||
        key === "cart" ||
        key === "labelDesk" ||
        key === "returnCart" ||
        key === "holdShelf" ||
        key === "librarian" ||
        key === "patrol" ||
        key === "snack" ||
        isShelfKey(key) ||
        isPatronKey(key)
      );
    },
    paint(renderer, key, x, y, w, h, opts) {
      const alpha = opts?.alpha ?? 1;
      if (alpha <= 0) {
        return;
      }
      renderer.save();
      renderer.setGlobalAlpha(Math.min(1, alpha));

      const iso = opts?.iso === true;
      if (iso && key !== "floor") {
        // 접지 그림자(바닥에 고정) — 몸체보다 먼저 그린다.
        const shadow = groundShadowRect(x, y, w, h);
        renderer.save();
        renderer.setGlobalAlpha(Math.min(1, alpha * shadowAlpha()));
        renderer.setColor("#020617");
        renderer.fillEllipse(
          shadow.x + shadow.w / 2,
          shadow.y + shadow.h / 2,
          shadow.w / 2,
          shadow.h / 2,
        );
        renderer.restore();
      }
      if (iso && isFurnitureKey(key)) {
        // 3/4 윗면/옆면 압출: 본체 뒤에 살짝 어긋난 어두운 면을 깐다.
        const offset = extrudeOffset(w, h);
        renderer.save();
        renderer.setGlobalAlpha(Math.min(1, alpha * 0.55));
        renderer.setColor("#0b1220");
        renderer.fillRect(x + offset.x, y + offset.y, w, h);
        renderer.restore();
      }

      const elevation = iso ? Math.max(0, opts?.elevation ?? 0) : 0;
      const bob = bobOffset(opts?.motion, opts?.frame);
      if (elevation > 0) {
        renderer.translate(0, -elevation);
      }

      if (key === "floor") {
        paintFloor(renderer, x, y, w, h);
      } else if (key === "desk") {
        paintDesk(renderer, x, y, w, h);
      } else if (key === "cart") {
        paintCart(renderer, x, y, w, h);
      } else if (key === "labelDesk") {
        paintLabelDesk(renderer, x, y, w, h);
      } else if (key === "returnCart") {
        paintCart(renderer, x, y, w, h);
      } else if (key === "holdShelf") {
        paintDesk(renderer, x, y, w, h);
      } else if (key === "librarian") {
        if (bob !== 0) {
          renderer.translate(0, bob);
        }
        paintLibrarian(renderer, x, y, w, h);
        if (bob !== 0) {
          renderer.translate(0, -bob);
        }
      } else if (key === "patrol") {
        if (bob !== 0) {
          renderer.translate(0, bob);
        }
        paintPatrol(renderer, x, y, w, h);
        if (bob !== 0) {
          renderer.translate(0, -bob);
        }
      } else if (key === "snack") {
        paintSnack(renderer, x, y, w, h);
      } else if (isShelfKey(key)) {
        paintShelf(renderer, x, y, w, h, shelfClassOf(key));
      } else if (isPatronKey(key)) {
        if (bob !== 0) {
          renderer.translate(0, bob);
        }
        paintPatron(renderer, x, y, w, h, patronTypeOf(key));
        if (bob !== 0) {
          renderer.translate(0, -bob);
        }
      } else {
        renderer.setColor("#334155");
        renderer.fillRect(x, y, w, h);
      }

      if (elevation > 0) {
        renderer.translate(0, elevation);
      }

      if (opts?.tint) {
        renderer.setGlobalAlpha(0.28);
        renderer.setColor(opts.tint);
        renderer.fillRect(x, y, w, h);
      }

      renderer.restore();
    },
  };
}

/** 코드 기반 프로토타입 페인터를 생성한다. */
export function createPrototypePainter(): AssetPainter {
  return createPrototypePainterImpl();
}

let activePainter: AssetPainter = createPrototypePainter();

/** 외부 스프라이트/타일맵 페인터로 교체한다. */
export function setAssetPainter(painter: AssetPainter): void {
  activePainter = painter;
}

export function getAssetPainter(): AssetPainter {
  return activePainter;
}

export function paintAsset(
  renderer: Renderer,
  key: AssetKey,
  x: number,
  y: number,
  w: number,
  h: number,
  opts?: AssetPaintOptions,
): void {
  if (!activePainter.has(key)) {
    renderer.setColor("#334155");
    renderer.fillRect(x, y, w, h);
    return;
  }
  activePainter.paint(renderer, key, x, y, w, h, opts);
}
