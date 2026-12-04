/** 대기 이용자 NPC: 유형별 색상/문자, 인내심·표정·말풍선·응대 완료를 표시한다. */
import { Renderable, input, type Renderer } from "melonjs";
import { PATRON_VISUALS, paintAsset } from "../assets/assetRegistry";
import type { PatronTypeId } from "../types/game";

export type PatronMood = "neutral" | "happy" | "angry";

export class PatronNpc extends Renderable {
  private patronType: PatronTypeId;
  private served = false;
  private mood: PatronMood = "neutral";
  private patienceRatio = 1;
  private bubble: string | null = null;
  private regular = false;

  constructor(x: number, y: number, typeId: PatronTypeId, onClick?: () => void) {
    super(x, y, 44, 60);
    this.anchorPoint.set(0, 0);
    this.isKinematic = false;
    this.patronType = typeId;
    if (onClick) {
      input.registerPointerEvent("pointerdown", this, () => {
        onClick();
        return false;
      });
    }
  }

  get typeId(): PatronTypeId {
    return this.patronType;
  }

  setType(typeId: PatronTypeId): void {
    if (this.patronType !== typeId) {
      this.patronType = typeId;
    }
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

  setMood(mood: PatronMood): void {
    this.mood = mood;
  }

  /** 0~1 인내심 비율. 0.3 미만이면 빨간 게이지로 표시한다. */
  setPatience(ratio: number): void {
    this.patienceRatio = Math.min(1, Math.max(0, ratio));
  }

  setBubble(text: string | null): void {
    this.bubble = text;
  }

  /** 단골 배지 표시 여부(슬롯 고정, 유형이 바뀌어도 유지). */
  setRegular(regular: boolean): void {
    this.regular = regular;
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

    if (this.regular) {
      // 단골 ★ 배지: 이름은 DayPlayStage의 슬롯 라벨이 담당하고, 여기서는 황금 배지 도형만 그린다.
      const badgeX = this.pos.x - 6;
      const badgeY = this.pos.y - 16;
      renderer.setColor("#facc15");
      renderer.fillRect(badgeX, badgeY, 16, 16);
      renderer.setColor("#78350f");
      renderer.fillRect(badgeX + 7, badgeY + 3, 2, 10);
      renderer.fillRect(badgeX + 3, badgeY + 7, 10, 2);
    }

    if (!this.served) {
      const barWidth = this.width;
      const barX = this.pos.x;
      const barY = this.pos.y + this.height + 2;
      renderer.setColor("rgba(15, 23, 42, 0.9)");
      renderer.fillRect(barX, barY, barWidth, 5);
      renderer.setColor(
        this.patienceRatio < 0.3 ? "#f87171" : this.patienceRatio < 0.6 ? "#fbbf24" : "#4ade80",
      );
      renderer.fillRect(barX, barY, barWidth * this.patienceRatio, 5);

      // 표정: 눈/입
      const eyeY = this.pos.y + 12;
      renderer.setColor("#0f172a");
      renderer.fillRect(this.pos.x + 14, eyeY, 3, 3);
      renderer.fillRect(this.pos.x + 27, eyeY, 3, 3);
      if (this.mood === "happy") {
        renderer.fillRect(this.pos.x + 17, eyeY + 8, 10, 2);
      } else if (this.mood === "angry") {
        renderer.fillRect(this.pos.x + 17, eyeY + 9, 10, 2);
        renderer.fillRect(this.pos.x + 15, eyeY - 3, 6, 2);
        renderer.fillRect(this.pos.x + 24, eyeY - 3, 6, 2);
      } else {
        renderer.fillRect(this.pos.x + 19, eyeY + 9, 6, 2);
      }
    }

    if (this.bubble) {
      renderer.setColor("rgba(248, 250, 252, 0.95)");
      renderer.fillRect(this.pos.x - 30, this.pos.y - 28, 104, 22);
      renderer.setColor("#0f172a");
      renderer.fillRect(this.pos.x - 26, this.pos.y - 24, 96, 2);
      renderer.fillRect(this.pos.x - 24, this.pos.y - 18, Math.min(88, this.bubble.length * 7), 2);
    }
  }

  dispose(): void {
    input.releasePointerEvent("pointerdown", this);
  }
}
