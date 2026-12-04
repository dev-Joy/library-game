/** KDC 대분류 서가 구역: 클릭 콜백·하이라이트·배치된 책 표시를 제공한다. */
import { Renderable, input, type Renderer } from "melonjs";
import { paintAsset, type KdcShelfClass } from "../assets/assetRegistry";
import { isEnabled } from "../services/featureFlags";
import type { BookRecord } from "../types/library";

const BOOK_COLORS = ["#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#c084fc", "#fb7185"];

export class BookshelfZone extends Renderable {
  readonly mainClass: KdcShelfClass;
  private readonly onClick: (mainClass: KdcShelfClass) => void;
  private highlighted = false;
  private placedBooks: BookRecord[] = [];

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

  /** 방금 배치한 책을 서가 위에 표시한다(최근 6권). */
  addPlacedBook(book: BookRecord): void {
    this.placedBooks = [...this.placedBooks.slice(-5), book];
  }

  clearPlacedBooks(): void {
    this.placedBooks = [];
  }

  override draw(renderer: Renderer): void {
    paintAsset(
      renderer,
      `shelf.${this.mainClass}`,
      this.pos.x,
      this.pos.y,
      this.width,
      this.height,
      isEnabled("iso")
        ? { iso: true, ...(this.highlighted ? { tint: "#38bdf8" } : {}) }
        : this.highlighted
          ? { tint: "#38bdf8" }
          : undefined,
    );
    const barY = this.pos.y + this.height - 22;
    this.placedBooks.forEach((book, index) => {
      const seed = book.isbn13.charCodeAt(book.isbn13.length - 1) || 0;
      renderer.setColor(BOOK_COLORS[(seed + index) % BOOK_COLORS.length] ?? "#94a3b8");
      renderer.fillRect(this.pos.x + 8 + index * 7, barY, 5, 14);
    });
    if (this.highlighted) {
      renderer.setColor("#38bdf8");
      renderer.strokeRect(this.pos.x, this.pos.y, this.width, this.height);
    }
  }

  dispose(): void {
    input.releasePointerEvent("pointerdown", this);
  }
}
