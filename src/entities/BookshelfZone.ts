/** KDC 대분류 서가 구역: 클릭 콜백과 하이라이트를 제공한다. */
import { Renderable, input } from "melonjs";
import type { Renderer } from "melonjs";
import { paintAsset, type KdcShelfClass } from "../assets/assetRegistry";

export class BookshelfZone extends Renderable {
  readonly mainClass: KdcShelfClass;
  private readonly onClick: (mainClass: KdcShelfClass) => void;
  private highlighted = false;

  constructor(
    x: number,
    y: number,
    width: number,
    height: number,
    mainClass: KdcShelfClass,
    onClick: (mainClass: KdcShelfClass) => void,
  ) {
    super(x, y, width, height);
    this.anchorPoint.set(0, 0);
    this.isKinematic = false;
    this.mainClass = mainClass;
    this.onClick = onClick;
    input.registerPointerEvent("pointerdown", this, () => {
      this.onClick(this.mainClass);
      return false;
    });
  }

  setHighlight(on: boolean): void {
    this.highlighted = on;
  }

  override draw(renderer: Renderer): void {
    paintAsset(
      renderer,
      `shelf.${this.mainClass}`,
      this.pos.x,
      this.pos.y,
      this.width,
      this.height,
      this.highlighted ? { tint: "#38bdf8" } : undefined,
    );
    if (this.highlighted) {
      renderer.setColor("#38bdf8");
      renderer.strokeRect(this.pos.x, this.pos.y, this.width, this.height);
    }
  }

  dispose(): void {
    input.releasePointerEvent("pointerdown", this);
  }
}
