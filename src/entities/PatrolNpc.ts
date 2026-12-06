/**
 * 관장 순찰 NPC: 위치·방향·경계 상태는 `SlackOffState`가 소유하고 NPC는 표시만 한다.
 * 포인터 이벤트를 등록하지 않으며 `setPose`/`setAlert`로만 갱신한다.
 */
import { Renderable, type Renderer } from "melonjs";
import { paintAsset } from "../assets/assetRegistry";
import type { SlackOffAlert } from "../minigames/slackOff";
import { depthOf } from "../render/projection";
import { isEnabled } from "../services/featureFlags";

const NPC_WIDTH = 44;
const NPC_HEIGHT = 60;

export class PatrolNpc extends Renderable {
  private facing = 0;
  private alert: SlackOffAlert = "calm";
  private animTime = 0;
  private lastFrame = -1;
  private poseDirty = false;

  /** (cx, cy)는 관장 중심 좌표. */
  constructor(cx: number, cy: number) {
    super(cx - NPC_WIDTH / 2, cy - NPC_HEIGHT / 2, NPC_WIDTH, NPC_HEIGHT);
    this.anchorPoint.set(0, 0);
    this.isKinematic = false;
  }

  /** 중심 좌표·라디안 방향 갱신(변경 시에만 포즈를 dirty 처리). */
  setPose(cx: number, cy: number, facing: number): void {
    const x = cx - this.width / 2;
    const y = cy - this.height / 2;
    if (this.pos.x === x && this.pos.y === y && this.facing === facing) {
      return;
    }
    this.pos.x = x;
    this.pos.y = y;
    this.facing = facing;
    this.poseDirty = true;
    if (isEnabled("iso")) {
      // y-정렬과 포인터 스태킹이 같은 깊이를 쓰도록 발밑 경계로 z를 갱신한다.
      this.depth = depthOf(this.pos.y, this.height);
    }
  }

  setAlert(alert: SlackOffAlert): void {
    if (this.alert !== alert) {
      this.alert = alert;
      this.poseDirty = true;
    }
  }

  override update(dt: number): boolean {
    if (dt <= 0) {
      return false;
    }
    this.animTime += dt;
    const frame = this.frameIndex();
    const changed = this.poseDirty || frame !== this.lastFrame;
    this.lastFrame = frame;
    this.poseDirty = false;
    return changed;
  }

  override draw(renderer: Renderer): void {
    renderer.save();
    paintAsset(renderer, "patrol", this.pos.x, this.pos.y, this.width, this.height, {
      motion: this.alert === "chasing" ? "walk" : this.alert === "suspicious" ? "anxious" : "idle",
      facing: Math.cos(this.facing) < 0 ? "left" : "right",
      frame: this.frameIndex(),
      iso: isEnabled("iso"),
    });

    // 경계 표시: 모션 없이 색·도형만으로 상태를 전달한다.
    const cx = this.pos.x + this.width / 2;
    const cy = this.pos.y - 18;
    if (this.alert === "suspicious") {
      renderer.setColor("#facc15");
      renderer.fillEllipse(cx, cy, 9, 9);
      renderer.setColor("#0f172a");
      renderer.fillRect(cx - 1, cy - 5, 3, 6);
      renderer.fillRect(cx - 1, cy + 2, 3, 3);
    } else if (this.alert === "chasing") {
      renderer.setColor("#f87171");
      renderer.fillEllipse(cx, cy, 9, 9);
      renderer.setColor("#fef2f2");
      renderer.fillRect(cx - 1, cy - 5, 3, 7);
      renderer.fillRect(cx - 1, cy + 3, 3, 3);
    }
    renderer.restore();
  }

  dispose(): void {
    this.animTime = 0;
    this.lastFrame = -1;
    this.poseDirty = false;
  }

  /** 경계 상태별 프레임 주기(추격일수록 빠르게 흔들린다). */
  private frameIndex(): number {
    const period = this.alert === "chasing" ? 160 : this.alert === "suspicious" ? 320 : 640;
    return Math.floor(this.animTime / period) % 2;
  }
}
