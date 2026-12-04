/** 사서 캐릭터: 방향키/WASD 이동과 경계 클램프. */
import { Renderable, input } from "melonjs";
import type { Renderer } from "melonjs";
import { paintAsset } from "../assets/assetRegistry";

export interface MoveBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const KEY_BINDINGS: ReadonlyArray<readonly [number, string]> = [
  [input.KEY.LEFT, "lib-left"],
  [input.KEY.RIGHT, "lib-right"],
  [input.KEY.UP, "lib-up"],
  [input.KEY.DOWN, "lib-down"],
  [input.KEY.A, "lib-left"],
  [input.KEY.D, "lib-right"],
  [input.KEY.W, "lib-up"],
  [input.KEY.S, "lib-down"],
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class LibrarianAvatar extends Renderable {
  private readonly speed = 260;
  private frozen = false;

  constructor(x: number, y: number) {
    super(x, y, 38, 52);
    this.anchorPoint.set(0, 0);
    for (const [keyCode, action] of KEY_BINDINGS) {
      input.bindKey(keyCode, action);
    }
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  moveBy(dx: number, dy: number, bounds: MoveBounds): void {
    const maxX = bounds.x + bounds.width - this.width;
    const maxY = bounds.y + bounds.height - this.height;
    this.pos.x = clamp(this.pos.x + dx, bounds.x, Math.max(bounds.x, maxX));
    this.pos.y = clamp(this.pos.y + dy, bounds.y, Math.max(bounds.y, maxY));
  }

  override update(dt: number): boolean {
    if (this.frozen || dt <= 0) {
      return false;
    }
    const left = input.isKeyPressed("lib-left");
    const right = input.isKeyPressed("lib-right");
    const up = input.isKeyPressed("lib-up");
    const down = input.isKeyPressed("lib-down");

    let dx = (right ? 1 : 0) - (left ? 1 : 0);
    let dy = (down ? 1 : 0) - (up ? 1 : 0);
    if (dx === 0 && dy === 0) {
      return false;
    }
    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }
    const step = (this.speed * dt) / 1000;
    this.moveBy(dx * step, dy * step, {
      x: 20,
      y: 150,
      width: 1240,
      height: 540,
    });
    return true;
  }

  override draw(renderer: Renderer): void {
    paintAsset(renderer, "librarian", this.pos.x, this.pos.y, this.width, this.height);
  }

  /** 키 바인딩 해제 (Stage.onDestroyEvent에서 호출). */
  dispose(): void {
    for (const [keyCode] of KEY_BINDINGS) {
      input.unbindKey(keyCode);
    }
  }
}
