/**
 * 게임 필(juice) 오버레이: 플로팅 텍스트·화면 플래시·짧은 줌.
 * 월드 FX(`src/render/WorldFx.ts`)가 없거나 reduced motion일 때의 DOM 폴백 역할을 유지한다.
 * `prefers-reduced-motion`이면 애니메이션 없이 즉시 결과만 반영한다.
 */
import { el } from "./dom";

export type JuiceTone = "success" | "fail" | "info";

function reducedMotion(): boolean {
  try {
    return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
}

export class JuiceLayer {
  private readonly root: HTMLElement;
  private readonly layer: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement | null;

  constructor(host: HTMLElement) {
    this.root = host;
    this.layer = el("div", { className: "juice-layer", attrs: { "aria-hidden": "true" } });
    host.append(this.layer);
    this.canvas = host.querySelector("canvas");
  }

  float(text: string, tone: JuiceTone = "info", x?: number, y?: number): void {
    if (!text) {
      return;
    }
    const node = el("span", { className: `juice-float juice-${tone}`, text });
    const left = x ?? this.root.clientWidth / 2;
    const top = y ?? this.root.clientHeight * 0.4;
    node.style.left = `${Math.round(left)}px`;
    node.style.top = `${Math.round(top)}px`;
    if (reducedMotion()) {
      node.classList.add("is-static");
      this.layer.append(node);
      globalThis.setTimeout(() => node.remove(), 900);
      return;
    }
    node.classList.add("is-animated");
    this.layer.append(node);
    globalThis.setTimeout(() => node.remove(), 1_200);
  }

  flash(tone: JuiceTone): void {
    if (reducedMotion()) {
      return;
    }
    const node = el("div", { className: `juice-flash juice-${tone}` });
    this.layer.append(node);
    globalThis.setTimeout(() => node.remove(), 320);
  }

  zoom(): void {
    if (reducedMotion() || !this.canvas) {
      return;
    }
    this.canvas.classList.remove("is-juice-zoom");
    // Reflow로 애니메이션을 재시작한다.
    void this.canvas.offsetWidth;
    this.canvas.classList.add("is-juice-zoom");
    globalThis.setTimeout(() => this.canvas?.classList.remove("is-juice-zoom"), 240);
  }

  destroy(): void {
    this.layer.remove();
    this.canvas?.classList.remove("is-juice-zoom");
  }
}
