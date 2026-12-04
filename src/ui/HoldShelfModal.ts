/**
 * 예약 도서 매칭 패널.
 * 예약 요청 카드(서명·저자·이용자 유형)를 보고 후보 도서 중 정답을 고른다.
 * 선택 시 즉시 판정해 피드백을 보여주고, 계속 버튼으로 선택 isbn을 확정한다.
 */
import type { HoldRound } from "../types/game";
import { PATRON_TYPES } from "../data/patrons";
import { evaluateHold } from "../tasks/holdTask";
import { el, trapFocus } from "./dom";

export interface HoldShelfModalOptions {
  root?: HTMLElement;
}

let modalSeq = 0;

function patronNameOf(round: HoldRound): string {
  const found = PATRON_TYPES.find((entry) => entry.id === round.request.patronTypeId);
  return found?.name ?? "이용자";
}

export class HoldShelfModal {
  private readonly root: HTMLElement | null;
  private overlay: HTMLDivElement | null = null;
  private resolver: ((isbn: string | null) => void) | null = null;
  private keyHandler: ((event: KeyboardEvent) => void) | null = null;
  private restoreFocus: HTMLElement | null = null;

  constructor(options: HoldShelfModalOptions = {}) {
    this.root = options.root ?? document.getElementById("modal-root");
  }

  open(round: HoldRound): Promise<string | null> {
    if (this.resolver) {
      this.finish(null);
    }

    const parent = this.root ?? document.body;
    this.restoreFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const titleId = `hold-modal-title-${(modalSeq += 1)}`;
    const feedbackHost = el("div", { className: "task-feedback-host" });
    const choiceButtons: HTMLButtonElement[] = [];
    let answered = false;
    let closeButton: HTMLButtonElement | null = null;

    const choose = (isbn: string): void => {
      if (answered || !this.resolver) {
        return;
      }
      answered = true;
      const evaluation = evaluateHold(isbn, round.targetIsbn13);
      if (closeButton) {
        closeButton.disabled = true;
        closeButton.classList.add("is-disabled");
      }
      for (const button of choiceButtons) {
        button.disabled = true;
        const chosen = button.dataset.choiceId === isbn;
        if (chosen) {
          button.classList.add(evaluation.ok ? "is-correct" : "is-wrong");
        }
        if (!evaluation.ok && button.dataset.choiceId === round.targetIsbn13) {
          button.classList.add("is-correct");
        }
      }
      feedbackHost.replaceChildren(
        el("div", { className: `task-feedback ${evaluation.ok ? "is-correct" : "is-wrong"}` }, [
          el("strong", {
            className: "task-feedback-title",
            text: evaluation.ok ? "정답" : "오답",
          }),
          el("p", { className: "task-feedback-text", text: evaluation.message }),
          el("button", {
            className: "button-primary",
            text: "계속",
            attrs: { type: "button" },
            onClick: () => this.finish(isbn),
          }),
        ]),
      );
      feedbackHost.querySelector<HTMLButtonElement>(".button-primary")?.focus();
    };

    const request = el("div", { className: "hold-request" }, [
      el("strong", { text: "예약 요청" }),
      el("span", { className: "hold-request-title", text: round.request.bookname || "제목 없음" }),
      el("span", {
        className: "hold-request-meta",
        text: `${round.request.authors || "저자 미상"} · 이용자 유형: ${patronNameOf(round)}`,
      }),
    ]);

    const grid = el("div", { className: "task-choices task-choices-books hold-candidates" });
    for (const candidate of round.candidates) {
      const button = el(
        "button",
        { className: "task-choice task-choice-book", attrs: { type: "button" } },
        [
          el("span", { className: "task-choice-title", text: candidate.bookname || "제목 없음" }),
          el("span", {
            className: "task-choice-meta",
            text: `${candidate.authors || "저자 미상"} · ${candidate.publisher || "출판사 미상"}`,
          }),
        ],
      );
      button.dataset.choiceId = candidate.isbn13;
      button.addEventListener("click", () => choose(candidate.isbn13));
      choiceButtons.push(button);
      grid.append(button);
    }

    closeButton = el("button", {
      className: "modal-close",
      text: "×",
      title: "닫기",
      attrs: { type: "button", "aria-label": "닫기" },
      onClick: () => this.finish(null),
    });
    const panel = el(
      "div",
      {
        className: "modal-panel task-panel panel-shelf",
        attrs: { role: "dialog", "aria-modal": "true", "aria-labelledby": titleId },
      },
      [
        el("header", { className: "modal-header" }, [
          el("div", {}, [
            el("h2", { className: "modal-title", text: "예약 도서 배치", attrs: { id: titleId } }),
            el("p", {
              className: "modal-subtitle",
              text: "예약 요청의 서명·저자와 일치하는 도서를 골라 예약 선반에 올려 주세요.",
            }),
          ]),
          closeButton,
        ]),
        el("div", { className: "task-body" }, [
          request,
          el("p", { className: "task-prompt", text: "예약 요청과 일치하는 도서를 선택하세요." }),
          grid,
        ]),
        feedbackHost,
      ],
    );
    const overlay = el("div", { className: "modal-overlay task-overlay overlay-shelf" }, [panel]);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay && !answered) {
        this.finish(null);
      }
    });
    parent.append(overlay);
    this.overlay = overlay;

    const onKey = (event: KeyboardEvent): void => {
      trapFocus(panel, event);
      if (event.key === "Escape") {
        event.preventDefault();
        if (!answered) {
          this.finish(null);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    this.keyHandler = onKey;

    panel.querySelector<HTMLButtonElement>(".task-choice")?.focus();

    return new Promise<string | null>((resolve) => {
      this.resolver = resolve;
    });
  }

  close(): void {
    this.finish(null);
  }

  private finish(isbn: string | null): void {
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
    resolve?.(isbn);
  }
}
