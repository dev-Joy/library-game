/**
 * 랜덤 민원 응대 모달.
 * 응답 후 정답/오답 모두 이용자 유형별 응대 지침 해설을 표시한다.
 */
import type { Complaint, ComplaintChoice } from "../types/game";
import { PATRON_TYPES } from "../data/patrons";
import { el } from "./dom";

export interface ComplaintResult {
  choiceId: string;
}

export interface ComplaintModalOptions {
  root?: HTMLElement;
}

const EMPTY_RESULT: ComplaintResult = { choiceId: "" };

function patronInfo(typeId: Complaint["patronTypeId"]): {
  name: string;
  trait: string;
  guidance: string;
} {
  const found = PATRON_TYPES.find((entry) => entry.id === typeId);
  return {
    name: found?.name ?? "이용자",
    trait: found?.trait ?? "",
    guidance: found?.guidance ?? "정중하게 경청하고 해결 방안을 안내하세요.",
  };
}

function deltaText(delta: number): string {
  if (delta > 0) {
    return `만족도 +${delta}`;
  }
  return `만족도 ${delta}`;
}

export class ComplaintModal {
  private readonly root: HTMLElement | null;
  private overlay: HTMLDivElement | null = null;
  private resolver: ((result: ComplaintResult) => void) | null = null;
  private keyHandler: ((event: KeyboardEvent) => void) | null = null;

  constructor(options: ComplaintModalOptions = {}) {
    this.root = options.root ?? document.getElementById("modal-root");
  }

  show(complaint: Complaint): Promise<ComplaintResult> {
    if (this.resolver) {
      this.finish(EMPTY_RESULT);
    }

    const parent = this.root ?? document.body;
    const info = patronInfo(complaint.patronTypeId);
    const body = el("div", { className: "complaint-body" });
    const feedbackHost = el("div", { className: "task-feedback-host" });
    const choiceButtons: HTMLButtonElement[] = [];
    let answered = false;

    const choose = (choice: ComplaintChoice): void => {
      if (answered || !this.resolver) {
        return;
      }
      answered = true;
      for (const button of choiceButtons) {
        button.disabled = true;
        if (button.dataset.choiceId === choice.id) {
          button.classList.add(choice.isRecommended ? "is-correct" : "is-wrong");
        }
        if (!choice.isRecommended && button.dataset.correct === "true") {
          button.classList.add("is-correct");
        }
      }
      feedbackHost.replaceChildren(
        el(
          "div",
          {
            className: `task-feedback ${
              choice.isRecommended ? "is-correct" : "is-wrong"
            }`,
          },
          [
            el("strong", {
              className: "task-feedback-title",
              text: choice.isRecommended ? "권장 응대" : "아쉬운 응대",
            }),
            el("p", { className: "complaint-delta", text: deltaText(choice.satisfactionDelta) }),
            el("p", { className: "task-feedback-text", text: choice.feedback }),
            el("div", { className: "complaint-guidance" }, [
              el("strong", { text: `${info.name} 응대 지침` }),
              el("p", { text: info.guidance }),
            ]),
            el("button", {
              className: "button-primary",
              text: "확인",
              attrs: { type: "button" },
              onClick: () => this.finish({ choiceId: choice.id }),
            }),
          ],
        ),
      );
    };

    body.append(
      el("div", { className: "complaint-patron" }, [
        el("span", { className: "complaint-patron-name", text: info.name }),
        el("span", { className: "complaint-patron-trait", text: info.trait }),
      ]),
      el("p", { className: "complaint-situation", text: complaint.situation }),
      el("p", { className: "task-prompt", text: "어떻게 응대하시겠습니까?" }),
    );

    const grid = el("div", { className: "task-choices complaint-choices" });
    for (const choice of complaint.choices) {
      const button = el("button", {
        className: "task-choice complaint-choice",
        text: choice.text,
        attrs: { type: "button" },
      });
      button.dataset.choiceId = choice.id;
      button.dataset.correct = choice.isRecommended ? "true" : "false";
      button.addEventListener("click", () => choose(choice));
      choiceButtons.push(button);
      grid.append(button);
    }
    body.append(grid);

    const closeButton = el("button", {
      className: "modal-close",
      text: "×",
      title: "닫기",
      attrs: { type: "button", "aria-label": "닫기" },
      onClick: () => this.finish(EMPTY_RESULT),
    });
    const panel = el(
      "div",
      {
        className: "modal-panel complaint-panel",
        attrs: { role: "dialog", "aria-modal": "true" },
      },
      [
        el("header", { className: "modal-header" }, [
          el("div", {}, [
            el("h2", { className: "modal-title", text: "민원 발생" }),
            el("p", {
              className: "modal-subtitle",
              text: "이용자 유형을 떠올리며 응대 지침에 맞는 선택을 하세요.",
            }),
          ]),
          closeButton,
        ]),
        body,
        feedbackHost,
      ],
    );
    const overlay = el("div", { className: "modal-overlay complaint-overlay" }, [panel]);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        this.finish(EMPTY_RESULT);
      }
    });
    parent.append(overlay);
    this.overlay = overlay;

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.finish(EMPTY_RESULT);
      }
    };
    document.addEventListener("keydown", onKey);
    this.keyHandler = onKey;

    return new Promise<ComplaintResult>((resolve) => {
      this.resolver = resolve;
    });
  }

  close(): void {
    this.finish(EMPTY_RESULT);
  }

  private finish(result: ComplaintResult): void {
    const resolve = this.resolver;
    this.resolver = null;
    this.overlay?.remove();
    this.overlay = null;
    if (this.keyHandler) {
      document.removeEventListener("keydown", this.keyHandler);
      this.keyHandler = null;
    }
    resolve?.(result);
  }
}
