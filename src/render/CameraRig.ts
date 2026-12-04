/**
 * Camera2d 연출 리그: 데드존 팔로우, 포커스 줌, 셰이크, Day 전환 페이드.
 *
 * melonJS 페이드 네이밍 주의:
 * - `camera.fadeIn(color)`  = 화면을 color 로 페이드(덮음)
 * - `camera.fadeOut(color)` = color 에서 투명으로 페이드(걷힘)
 * 따라서 이 클래스의 `fadeOut`(덮음)은 `camera.fadeIn`을, `fadeIn`(걷힘)은
 * `camera.fadeOut`을 호출한다.
 */
import { Camera2d, Tween, type Renderable, type Stage } from "melonjs";
import { prefersReducedMotion } from "./motion";

export const BASE_ZOOM = 1.18;
const WORLD_WIDTH = 1280;
const WORLD_HEIGHT = 720;
const FOLLOW_DAMPING = 0.15;
const DEADZONE_WIDTH = 220;
const DEADZONE_HEIGHT = 150;
const RE_FOLLOW_DELAY_MS = 500;

export class CameraRig {
  private readonly camera: Camera2d;
  private target: Renderable | null = null;
  private tweens: Tween[] = [];
  private reFollowTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private destroyed = false;

  constructor(stage: Stage) {
    let camera = stage.cameras.get("default");
    if (!camera) {
      camera = new Camera2d(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      stage.cameras.set("default", camera);
    }
    this.camera = camera;
  }

  /** 사서를 추적한다. 월드=뷰포트이므로 추적/줌에는 1보다 큰 배율이 필요하다. */
  attach(target: Renderable): void {
    this.target = target;
    this.camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.camera.zoom = BASE_ZOOM;
    this.camera.setDeadzone(DEADZONE_WIDTH, DEADZONE_HEIGHT);
    this.camera.follow(target, this.camera.AXIS.BOTH, FOLLOW_DAMPING);
  }

  /** 대상 지점을 중심으로 줌인하고, 잠시 뒤 다시 팔로우로 복귀한다. */
  focus(x: number, y: number, zoom = 1.3, durationMs = 350): void {
    if (this.destroyed || prefersReducedMotion()) {
      return;
    }
    this.clearReFollow();
    this.stopTweens();
    this.camera.unfollow();

    const nextZoom = Math.max(1, zoom);
    const targetX = this.clampX(x - this.camera.width / (2 * nextZoom), nextZoom);
    const targetY = this.clampY(y - this.camera.height / (2 * nextZoom), nextZoom);
    const proxy = {
      x: this.camera.pos.x,
      y: this.camera.pos.y,
      zoom: this.camera.zoom,
    };

    const tween = new Tween(proxy)
      .to(
        { x: targetX, y: targetY, zoom: nextZoom },
        { duration: durationMs, easing: Tween.Easing.Quadratic.Out },
      )
      .onUpdate(() => {
        this.camera.zoom = proxy.zoom;
        this.camera.moveTo(proxy.x, proxy.y);
      })
      .onComplete(() => {
        this.camera.zoom = nextZoom;
        this.camera.moveTo(targetX, targetY);
        this.reFollowTimer = globalThis.setTimeout(() => this.reFollow(), RE_FOLLOW_DELAY_MS);
      })
      .start();
    this.tweens.push(tween);
  }

  /** 오답 피드백 셰이크. reduced motion에서는 무시한다. */
  shake(intensity: number, durationMs: number): void {
    if (this.destroyed || prefersReducedMotion()) {
      return;
    }
    this.camera.shake(intensity, durationMs, this.camera.AXIS.BOTH);
  }

  /** 화면을 color로 덮는다(= camera.fadeIn). */
  fadeOut(color = "#000", durationMs = 300): Promise<void> {
    return this.runFade(true, color, durationMs);
  }

  /** color에서 밝아진다(= camera.fadeOut). */
  fadeIn(color = "#000", durationMs = 300): Promise<void> {
    return this.runFade(false, color, durationMs);
  }

  /** 카메라를 기본 상태(팔로우 없음, 줌 1, 원점)로 되돌린다. */
  reset(): void {
    this.clearReFollow();
    this.stopTweens();
    this.camera.unfollow();
    this.camera.zoom = 1;
    this.camera.reset(0, 0);
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.target = null;
    this.reset();
  }

  private reFollow(): void {
    this.reFollowTimer = null;
    if (this.destroyed || !this.target) {
      return;
    }
    this.camera.zoom = BASE_ZOOM;
    this.camera.follow(this.target, this.camera.AXIS.BOTH, FOLLOW_DAMPING);
  }

  private runFade(toColor: boolean, color: string, durationMs: number): Promise<void> {
    if (this.destroyed || prefersReducedMotion() || durationMs <= 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let settled = false;
      let guard: ReturnType<typeof globalThis.setTimeout> | null = null;
      const done = (): void => {
        if (settled) {
          return;
        }
        settled = true;
        if (guard !== null) {
          globalThis.clearTimeout(guard);
        }
        resolve();
      };
      guard = globalThis.setTimeout(done, durationMs + 600);
      try {
        if (toColor) {
          this.camera.fadeIn(color, durationMs, done);
        } else {
          this.camera.fadeOut(color, durationMs, done);
        }
      } catch {
        done();
      }
    });
  }

  private clampX(x: number, zoom: number): number {
    const maxX = WORLD_WIDTH - this.camera.width / zoom;
    if (!Number.isFinite(maxX) || maxX <= 0) {
      return 0;
    }
    return Math.min(Math.max(0, x), maxX);
  }

  private clampY(y: number, zoom: number): number {
    const maxY = WORLD_HEIGHT - this.camera.height / zoom;
    if (!Number.isFinite(maxY) || maxY <= 0) {
      return 0;
    }
    return Math.min(Math.max(0, y), maxY);
  }

  private clearReFollow(): void {
    if (this.reFollowTimer !== null) {
      globalThis.clearTimeout(this.reFollowTimer);
      this.reFollowTimer = null;
    }
  }

  private stopTweens(): void {
    for (const tween of this.tweens) {
      try {
        tween.stop();
      } catch {
        // 이미 종료된 트윈은 무시한다.
      }
    }
    this.tweens = [];
  }
}
