/**
 * 반납 도서 정리 패널.
 * 반납 도서를 ▲▼ 버튼(키보드 조작 가능)으로 청구기호 순으로 재정렬해 제출한다.
 * Esc·배경 클릭·닫기 시 null로 취소한다.
 */
import type { BookRecord } from "../types/library";
import type { ReturnRound } from "../types/game";
import { callNumberKeyOf } from "../tasks/sortTask";
import { el, trapFocus } from "./dom";

export interface ReturnCartModalOptions {
  root?: HTMLElement;
}

let modalSeq = 0;

export class ReturnCartModal {
  private readonly root: HTMLElement | null;
  private overlay: HTMLDivElement | null = null;
  private resolver: ((order: string[] | null) => void) | null = null;
  private keyHandler: ((event: KeyboardEvent) => void) | null = null;
  private restoreFocus: HTMLElement | null = null;

  constructor(options: ReturnCartModalOptions = {}) {
    this.root = options.root ?? document.getElementById("modal-root");
  }

  open(round: ReturnRound): Promise<string[] | null> {
    if (this.resolver) {
      this.finish(null);
    }

    const parent = this.root ?? document.body;
    this.restoreFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const titleId = `return-modal-title-${(modalSeq += 1)}`;
    const order = [...round.books];
    const list = el("div", { className: "task-sort-list" });
    const renderList = (focus?: { index: number; dir: "up" | "down" }): void => {
      list.replaceChildren(
        ...order.map((book: BookRecord, index) => {
          const up = el("button", {
            className: "task-sort-move",
            text: "▲",
            title: "위로",
            attrs: {
              type: "button",
              "aria-label": `${book.bookname} 위로 이동`,
              "data-row": String(index),
              "data-dir": "up",
            },
            onClick: () => {
              if (index === 0) {
                return;
              }
              [order[index - 1], order[index]] = [order[index]!, order[index - 1]!];
              renderList({ index: index - 1, dir: "up" });
            },
          });
          const down = el("button", {
            className: "task-sort-move",
            text: "▼",
            title: "아래로",
            attrs: {
              type: "button",
              "aria-label": `${book.bookname} 아래로 이동`,
              "data-row": String(index),
              "data-dir": "down",
            },
            onClick: () => {
              if (index >= order.length - 1) {
                return;
              }
              [order[index], order[index + 1]] = [order[index + 1]!, order[index]!];
              renderList({ index: index + 1, dir: "down" });
            },
          });
          return el("div", { className: "task-sort-row" }, [
            el("span", { className: "task-sort-index", text: String(index + 1) }),
            el("div", { className: "task-sort-label" }, [
              el("span", { className: "task-sort-key", text: callNumberKeyOf(book) }),
              el("span", { className: "task-sort-title", text: book.bookname || "제목 없음" }),
            ]),
            el("div", { className: "task-sort-actions" }, [up, down]),
          ]);
        }),
      );
      if (focus) {
        list
          .querySelector<HTMLButtonElement>(`[data-row="${focus.index}"][data-dir="${focus.dir}"]`)
          ?.focus();
      }
    };
    renderList();

    const submit = el("button", {
      className: "button-primary",
      text: "반납 제출",
      attrs: { type: "button" },
      onClick: () => this.finish(order.map((book) => book.isbn13)),
    });

    const closeButton = el("button", {
      className: "modal-close",
      text: "×",
      title: "닫기",
      attrs: { type: "button", "aria-label": "닫기" },
      onClick: () => this.finish(null),
    });
    const panel = el(
      "div",
      {
        className: "modal-panel task-panel panel-cart",
        attrs: { role: "dialog", "aria-modal": "true", "aria-labelledby": titleId },
      },
      [
        el("header", { className: "modal-header" }, [
          el("div", {}, [
            el("h2", { className: "modal-title", text: "반납 도서 정리", attrs: { id: titleId } }),
            el("p", {
              className: "modal-subtitle",
              text: "반납 도서를 청구기호가 작은 순서부터 크게 되도록 정렬해 주세요.",
            }),
          ]),
          closeButton,
        ]),
        el("div", { className: "task-body" }, [
          el("p", {
            className: "task-prompt",
            text: "반납 카트의 책을 청구기호 순으로 정렬하고 제출하세요.",
          }),
          list,
          submit,
        ]),
      ],
    );
    const overlay = el("div", { className: "modal-overlay task-overlay overlay-cart" }, [panel]);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        this.finish(null);
      }
    });
    parent.append(overlay);
    this.overlay = overlay;

    const onKey = (event: KeyboardEvent): void => {
      trapFocus(panel, event);
      if (event.key === "Escape") {
        event.preventDefault();
        this.finish(null);
      }
    };
    document.addEventListener("keydown", onKey);
    this.keyHandler = onKey;

    panel.querySelector<HTMLButtonElement>(".task-sort-move")?.focus();

    return new Promise<string[] | null>((resolve) => {
      this.resolver = resolve;
    });
  }

  close(): void {
    this.finish(null);
  }

  private finish(order: string[] | null): void {
    const resolve = this.resolver;
    this.resolver = null;
    this.overlay?.remove();
    this.overlay = null;
    if (this.keyHandler) {
      document.removeEventListener("keydown", this.keyHandler);
      this.keyHandler = null;
    }
    const restore = this.restoreFocus;
    this.restoreFocus = null;
    restore?.focus();
    resolve?.(order);
  }
}
