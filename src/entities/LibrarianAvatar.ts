/** 사서 캐릭터: 방향키/WASD 이동과 경계 클램프. */
import { Renderable, input, type Renderer } from "melonjs";
import { paintAsset } from "../assets/assetRegistry";
import { frameFor } from "../assets/spriteFrames";
import { depthOf } from "../render/projection";
import { isEnabled } from "../services/featureFlags";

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
  private facing: "left" | "right" = "right";
  private moving = false;
  private animTime = 0;
  private lastFrame = -1;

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
    this.animTime += dt;
    const left = input.isKeyPressed("lib-left");
    const right = input.isKeyPressed("lib-right");
    const up = input.isKeyPressed("lib-up");
    const down = input.isKeyPressed("lib-down");

    let dx = (right ? 1 : 0) - (left ? 1 : 0);
    let dy = (down ? 1 : 0) - (up ? 1 : 0);
    if (dx === 0 && dy === 0) {
      this.moving = false;
      // 대기 프레임이 바뀔 때만 월드 리드로우를 요청한다.
      const idleFrame = frameFor("idle", this.animTime);
      const changed = idleFrame !== this.lastFrame;
      this.lastFrame = idleFrame;
      return changed;
    }
    if (dx !== 0) {
      this.facing = dx < 0 ? "left" : "right";
    }
    this.moving = true;
    this.lastFrame = frameFor("walk", this.animTime);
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
    if (isEnabled("iso")) {
      // y-정렬과 포인터 스태킹이 같은 깊이를 쓰도록 발밑 경계로 z를 갱신한다.
      this.depth = depthOf(this.pos.y, this.height);
    }
    return true;
  }

  override draw(renderer: Renderer): void {
    const motion = this.moving ? "walk" : "idle";
    paintAsset(renderer, "librarian", this.pos.x, this.pos.y, this.width, this.height, {
      motion,
      facing: this.facing,
      frame: frameFor(motion, this.animTime),
      iso: isEnabled("iso"),
    });
  }

  /** 키 바인딩 해제 (Stage.onDestroyEvent에서 호출). */
  dispose(): void {
    for (const [keyCode] of KEY_BINDINGS) {
      input.unbindKey(keyCode);
    }
  }
}
