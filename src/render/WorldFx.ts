/**
 * 게임 월드 좌표 기반 엔진 주스: 플로팅 텍스트·파티클 버스트·오브젝트 모션.
 * 모든 인스턴스는 고정 크기 풀에서 재사용하며 프레임마다 새로 할당하지 않는다.
 * `prefers-reduced-motion`이면 이동 없이 결과만 잠깐 표시한다.
 */
import { ParticleEmitter, Renderable, Text, Tween, type Container, type Renderer } from "melonjs";
import type { JuiceTone } from "../ui/JuiceLayer";
import { prefersReducedMotion } from "./motion";

export type FxBurstKind = "success" | "fail" | "pickup";
export type FxMotionKind = "pickup" | "insert" | "approach";

const TEXT_POOL_SIZE = 12;
const EMITTER_POOL_SIZE = 4;
const MOTION_POOL_SIZE = 2;
/** 월드 y-정렬에서 장면/라벨/오버레이보다 항상 위에 그려지도록 고정한다. */
const FX_DEPTH = 10000;
const FLOAT_DURATION_MS = 900;
const STATIC_HOLD_MS = 900;

const TONE_COLORS: Record<JuiceTone, string> = {
  success: "#4ade80",
  fail: "#f87171",
  info: "#facc15",
};

const MOTION_COLORS: Record<FxMotionKind, string> = {
  pickup: "#f8fafc",
  insert: "#34d399",
  approach: "#c084fc",
};

class MotionProp extends Renderable {
  color = MOTION_COLORS.pickup;
  progress = 0;

  constructor() {
    super(0, 0, 16, 10);
    this.anchorPoint.set(0, 0);
    this.alpha = 0;
  }

  override draw(renderer: Renderer): void {
    if (this.alpha <= 0) {
      return;
    }
    // 닫힌 책 ↔ 펼친 책을 번갈아 그려 픽업/삽입 모션이 정지 이미지로 보이지 않게 한다.
    const open = this.progress >= 0.5;
    const left = this.pos.x - (open ? 10 : 7);
    const top = this.pos.y - 5;
    renderer.setColor(this.color);
    if (open) {
      renderer.fillRect(left, top, 9, 10);
      renderer.fillRect(left + 11, top, 9, 10);
    } else {
      renderer.fillRect(left, top, 14, 10);
    }
    renderer.setColor("#0b1220");
    renderer.fillRect(left, top, open ? 20 : 14, 2);
    renderer.setColor("#e2e8f0");
    renderer.fillRect(left + 2, top + 4, open ? 16 : 10, 1);
  }
}

interface TextSlot {
  text: Text;
  tween: Tween | null;
  timer: ReturnType<typeof globalThis.setTimeout> | null;
}

interface EmitterSlot {
  emitter: ParticleEmitter;
}

interface MotionSlot {
  prop: MotionProp;
  tween: Tween | null;
}

export class WorldFx {
  private readonly world: Container;
  private readonly textSlots: TextSlot[] = [];
  private readonly emitterSlots: EmitterSlot[] = [];
  private readonly motionSlots: MotionSlot[] = [];
  private textCursor = 0;
  private emitterCursor = 0;
  private motionCursor = 0;
  private destroyed = false;

  constructor(world: Container) {
    this.world = world;

    for (let index = 0; index < TEXT_POOL_SIZE; index += 1) {
      const text = new Text(0, 0, {
        font: "sans-serif",
        size: 18,
        fillStyle: TONE_COLORS.info,
        strokeStyle: "#0b1120",
        lineWidth: 3,
        anchorPoint: { x: 0.5, y: 0.5 },
        text: "",
      });
      text.setOpacity(0);
      world.addChild(text);
      text.depth = FX_DEPTH;
      this.textSlots.push({ text, tween: null, timer: null });
    }

    for (let index = 0; index < EMITTER_POOL_SIZE; index += 1) {
      const emitter = new ParticleEmitter(0, 0, {
        referenceSpace: "world",
        totalParticles: 16,
        angle: -Math.PI / 2,
        angleVariation: Math.PI,
        minLife: 320,
        maxLife: 640,
        speed: 90,
        speedVariation: 60,
        minStartScale: 0.5,
        maxStartScale: 1,
        minEndScale: 0,
        maxEndScale: 0.2,
        gravity: 260,
        textureSize: 6,
        tint: TONE_COLORS.success,
      });
      world.addChild(emitter);
      emitter.depth = FX_DEPTH;
      this.emitterSlots.push({ emitter });
    }

    for (let index = 0; index < MOTION_POOL_SIZE; index += 1) {
      const prop = new MotionProp();
      world.addChild(prop);
      prop.depth = FX_DEPTH;
      this.motionSlots.push({ prop, tween: null });
    }
  }

  /** 월드 좌표에 플로팅 텍스트를 띄운다. 풀이 가득 차면 가장 오래된 슬롯을 재사용한다. */
  float(text: string, tone: JuiceTone, worldX: number, worldY: number): void {
    if (this.destroyed || !text) {
      return;
    }
    const slot = this.textSlots[this.textCursor % this.textSlots.length];
    if (!slot) {
      return;
    }
    this.textCursor += 1;
    this.stopText(slot);

    slot.text.pos.set(worldX, worldY);
    slot.text.depth = FX_DEPTH;
    slot.text.fillStyle.parseCSS(TONE_COLORS[tone]);
    slot.text.setText(text);
    slot.text.setOpacity(1);

    // Stage는 reduced motion에서 WorldFx를 만들지 않지만, 직접 생성되는 경우를 위해
    // 이동 트윈 없이 결과만 잠깐 보여 주는 안전 경로를 유지한다.
    if (prefersReducedMotion()) {
      slot.text.setOpacity(1);
      slot.timer = globalThis.setTimeout(() => this.hideText(slot), STATIC_HOLD_MS);
      return;
    }

    const proxy = { y: worldY, alpha: 1 };
    slot.tween = new Tween(proxy)
      .to(
        { y: worldY - 36, alpha: 0 },
        { duration: FLOAT_DURATION_MS, easing: Tween.Easing.Cubic.Out },
      )
      .onUpdate(() => {
        slot.text.pos.y = proxy.y;
        slot.text.setOpacity(proxy.alpha);
      })
      .onComplete(() => this.hideText(slot))
      .start();
  }

  /** 대상 위치에 파티클을 터뜨린다. 풀을 재사용하며 셰이더 효과는 쓰지 않는다. */
  burst(kind: FxBurstKind, worldX: number, worldY: number): void {
    if (this.destroyed || prefersReducedMotion()) {
      return;
    }
    const slot = this.emitterSlots[this.emitterCursor % this.emitterSlots.length];
    if (!slot) {
      return;
    }
    this.emitterCursor += 1;
    slot.emitter.pos.set(worldX, worldY);
    slot.emitter.depth = FX_DEPTH;
    slot.emitter.settings.tint = TONE_COLORS[kind === "pickup" ? "info" : kind];
    slot.emitter.burstParticles(12);
  }

  /** 책 집기·서가 삽입·NPC 접근 등 오브젝트 모션을 아크로 재생한다. */
  motion(kind: FxMotionKind, fromX: number, fromY: number, toX: number, toY: number): void {
    if (this.destroyed || prefersReducedMotion()) {
      return;
    }
    const slot = this.motionSlots[this.motionCursor % this.motionSlots.length];
    if (!slot) {
      return;
    }
    this.motionCursor += 1;
    this.stopMotion(slot);

    const { prop } = slot;
    prop.color = MOTION_COLORS[kind];
    prop.alpha = 1;
    prop.progress = 0;
    prop.pos.set(fromX, fromY);
    prop.depth = FX_DEPTH;
    const proxy = { t: 0 };
    slot.tween = new Tween(proxy)
      .to({ t: 1 }, { duration: 420, easing: Tween.Easing.Quadratic.Out })
      .onUpdate((value) => {
        prop.progress = value;
        prop.pos.x = fromX + (toX - fromX) * value;
        prop.pos.y = fromY + (toY - fromY) * value - Math.sin(Math.PI * value) * 46;
      })
      .onComplete(() => {
        prop.alpha = 0;
        slot.tween = null;
      })
      .start();
  }

  update(dt: number): void {
    if (this.destroyed || dt <= 0) {
      return;
    }
    // Tween 엔진과 파티클 이미터는 게임 루프로 갱신된다. Stage 통합 지점만 유지한다.
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;

    for (const slot of this.textSlots) {
      this.stopText(slot);
      this.remove(slot.text);
    }
    for (const slot of this.motionSlots) {
      this.stopMotion(slot);
      this.remove(slot.prop);
    }
    for (const slot of this.emitterSlots) {
      this.remove(slot.emitter);
    }
    this.textSlots.length = 0;
    this.emitterSlots.length = 0;
    this.motionSlots.length = 0;
  }

  private hideText(slot: TextSlot): void {
    if (slot.timer !== null) {
      globalThis.clearTimeout(slot.timer);
      slot.timer = null;
    }
    slot.text.setOpacity(0);
  }

  private stopText(slot: TextSlot): void {
    if (slot.timer !== null) {
      globalThis.clearTimeout(slot.timer);
      slot.timer = null;
    }
    if (slot.tween) {
      try {
        slot.tween.stop();
      } catch {
        // 종료된 트윈은 무시한다.
      }
      slot.tween = null;
    }
    this.hideText(slot);
  }

  private stopMotion(slot: MotionSlot): void {
    if (slot.tween) {
      try {
        slot.tween.stop();
      } catch {
        // 종료된 트윈은 무시한다.
      }
      slot.tween = null;
    }
    slot.prop.alpha = 0;
  }

  private remove(child: Renderable): void {
    try {
      // removeChildNow는 기본적으로 자식까지 destroy 한다.
      this.world.removeChildNow(child);
    } catch {
      // 이미 제거된 자식은 무시한다.
    }
  }
}
