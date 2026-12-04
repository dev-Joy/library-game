/** 대기 이용자 NPC: 유형별 색상/문자와 응대 완료 상태를 표시한다. */
import { Renderable } from "melonjs";
import type { Renderer } from "melonjs";
import { PATRON_VISUALS, paintAsset } from "../assets/assetRegistry";
import type { PatronTypeId } from "../types/game";

export class PatronNpc extends Renderable {
  readonly typeId: PatronTypeId;
  private served = false;

  constructor(x: number, y: number, typeId: PatronTypeId) {
    super(x, y, 44, 60);
    this.anchorPoint.set(0, 0);
    this.typeId = typeId;
  }

  get label(): string {
    return PATRON_VISUALS[this.typeId].label;
  }

  get isServed(): boolean {
    return this.served;
  }

  setServed(served: boolean): void {
    this.served = served;
  }

  override draw(renderer: Renderer): void {
    paintAsset(
      renderer,
      `patron.${this.typeId}`,
      this.pos.x,
      this.pos.y,
      this.width,
      this.height,
      this.served ? { alpha: 0.45 } : undefined,
    );
  }
}
