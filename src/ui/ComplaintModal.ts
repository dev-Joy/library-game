/**
 * 민원 응대 패널.
 * 관찰 단서 + 톤/행동 선택(3지) + 응대 제한 시간 + 선택 후 지침 피드백.
 * 선택 전에는 권장/정답 여부를 DOM에 노출하지 않는다.
 */
import type { Complaint, ComplaintChoice } from "../types/game";
import { PATRON_TYPES } from "../data/patrons";
import { el, trapFocus } from "./dom";
import { PATRON_VISUALS } from "../assets/assetRegistry";

export interface ComplaintResult {
  choiceId: string;
  /** 응대 제한 시간 초과 또는 닫기로 건너뜀. */
  skipped: boolean;
}

export interface ComplaintModalOptions {
  root?: HTMLElement;
  /** 응대 제한 시간(ms). 0 이하면 타이머 없음. */
  responseLimitMs?: number;
}

const EMPTY_RESULT: ComplaintResult = { choiceId: "", skipped: true };

function patronInfo(typeId: Complaint["patronTypeId"]): {
  name: string;
  trait: string;
  guidance: string;
  clues: readonly string[];
} {
  const found = PATRON_TYPES.find((entry) => entry.id === typeId);
  return {
    name: found?.name ?? "이용자",
    trait: found?.trait ?? "",
    guidance: found?.guidance ?? "정중하게 경청하고 해결 방안을 안내하세요.",
    clues: found?.clues ?? ["이용자가 안내를 기다리고 있다", "표정과 말투를 살펴보자"],
  };
}

function deltaText(delta: number): string {
  if (delta > 0) {
    return `만족도 +${delta}`;
  }
  return `만족도 ${delta}`;
}

export function patienceDeltaOf(choice: ComplaintChoice): number {
  return choice.patienceDeltaMs ?? Math.round(choice.satisfactionDelta * 200);
}

function patienceText(delta: number): string {
  const seconds = (Math.abs(delta) / 1000).toFixed(1);
  if (delta > 0) {
    return `다른 대기자 인내심 +${seconds}초`;
  }
  if (delta < 0) {
    return `다른 대기자 인내심 -${seconds}초`;
  }
  return "다른 대기자 인내심 변화 없음";
}

export class ComplaintModal {
  private readonly root: HTMLElement | null;
  private readonly responseLimitMs: number;
  private overlay: HTMLDivElement | null = null;
  private resolver: ((result: ComplaintResult) => void) | null = null;
  private keyHandler: ((event: KeyboardEvent) => void) | null = null;
  private timer: ReturnType<typeof globalThis.setInterval> | null = null;
  private deadline = 0;
  private pendingResult: ComplaintResult | null = null;

  constructor(options: ComplaintModalOptions = {}) {
    this.root = options.root ?? document.getElementById("modal-root");
    this.responseLimitMs = Math.max(0, options.responseLimitMs ?? 0);
  }

  show(complaint: Complaint): Promise<ComplaintResult> {
    if (this.resolver) {
      this.finish(EMPTY_RESULT);
    }

    const parent = this.root ?? document.body;
    const info = patronInfo(complaint.patronTypeId);
    this.pendingResult = null;
    const body = el("div", { className: "complaint-body" });
    const feedbackHost = el("div", { className: "task-feedback-host" });
    const choiceButtons: HTMLButtonElement[] = [];
    let answered = false;
    let closeButton: HTMLButtonElement | null = null;

    const choose = (choice: ComplaintChoice): void => {
      if (answered || !this.resolver) {
        return;
      }
      answered = true;
      this.stopTimer();
      this.pendingResult = { choiceId: choice.id, skipped: false };
      if (closeButton) {
        closeButton.disabled = true;
        closeButton.classList.add("is-disabled");
      }
      for (const button of choiceButtons) {
        button.disabled = true;
        const isChosen = button.dataset.choiceId === choice.id;
        if (isChosen) {
          button.classList.add(choice.isRecommended ? "is-correct" : "is-wrong");
        }
      }
      feedbackHost.replaceChildren(
        el(
          "div",
          {
            className: `task-feedback ${choice.isRecommended ? "is-correct" : "is-wrong"}`,
          },
          [
            el("strong", {
              className: "task-feedback-title",
              text: choice.isRecommended ? "권장 응대" : "아쉬운 응대",
            }),
            el("p", { className: "complaint-delta", text: deltaText(choice.satisfactionDelta) }),
            el("p", {
              className: "complaint-wait-delta",
              text: patienceText(patienceDeltaOf(choice)),
            }),
            el("p", { className: "task-feedback-text", text: choice.feedback }),
            el("div", { className: "complaint-guidance" }, [
              el("strong", { text: `${info.name} 응대 지침` }),
              el("p", { text: info.guidance }),
            ]),
            el("button", {
              className: "button-primary",
              text: "확인",
              attrs: { type: "button" },
              onClick: () => this.finish({ choiceId: choice.id, skipped: false }),
            }),
          ],
        ),
      );
      panel.querySelector<HTMLButtonElement>(".task-feedback .button-primary")?.focus();
    };

    const clueList = el("ul", { className: "complaint-clues" });
    for (const clue of info.clues) {
      clueList.append(el("li", { className: "complaint-clue", text: clue }));
    }

    const visual = PATRON_VISUALS[complaint.patronTypeId];
    const portrait = el(
      "span",
      {
        className: "patron-portrait",
        attrs: {
          "data-patron": complaint.patronTypeId,
          role: "img",
          "aria-label": `${info.name} 이용자`,
        },
      },
      [el("span", { className: "patron-initial", text: visual?.label ?? "?" })],
    );
    portrait.style.setProperty("--patron-color", visual?.color ?? "var(--muted)");

    const timerLabel = el("span", { className: "complaint-timer", text: "" });
    const timerBar = el("span", { className: "complaint-timer-bar-fill" });

    body.append(
      el("div", { className: "complaint-patron" }, [
        portrait,
        el("span", { className: "complaint-patron-name", text: info.name }),
        el("span", { className: "complaint-patron-trait", text: info.trait }),
      ]),
      el("div", { className: "complaint-clue-box" }, [
        el("strong", { text: "관찰 단서" }),
        clueList,
      ]),
      el("p", { className: "complaint-situation", text: complaint.situation }),
      el("p", { className: "task-prompt", text: "어떻게 응대하시겠습니까?" }),
      el("div", { className: "complaint-timer-row" }, [
        el("span", { className: "hud-label", text: "응대 남은 시간" }),
        timerLabel,
      ]),
      el("span", { className: "complaint-timer-bar" }, [timerBar]),
    );

    const grid = el("div", { className: "task-choices complaint-choices" });
    for (const choice of complaint.choices) {
      const button = el("button", {
        className: "task-choice complaint-choice",
        text: choice.text,
        attrs: { type: "button" },
      });
      button.dataset.choiceId = choice.id;
      button.addEventListener("click", () => choose(choice));
      choiceButtons.push(button);
      grid.append(button);
    }
    body.append(grid);

    closeButton = el("button", {
      className: "modal-close",
      text: "×",
      title: "닫기",
      attrs: { type: "button", "aria-label": "닫기" },
      onClick: () => this.finish(EMPTY_RESULT),
    });
    const panel = el(
      "div",
      {
        className: "modal-panel complaint-panel panel-complaint",
        attrs: { role: "dialog", "aria-modal": "true", "aria-label": "민원 응대" },
      },
      [
        el("header", { className: "modal-header" }, [
          el("div", {}, [
            el("h2", { className: "modal-title", text: "민원 발생" }),
            el("p", {
              className: "modal-subtitle",
              text: "관찰 단서와 이용자 유형을 떠올리며 응대를 선택하세요. 응대 중에도 시간은 흐릅니다.",
            }),
          ]),
          closeButton,
        ]),
        body,
        feedbackHost,
      ],
    );
    const overlay = el("div", { className: "modal-overlay complaint-overlay overlay-complaint" }, [
      panel,
    ]);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay && !answered) {
        this.finish(EMPTY_RESULT);
      }
    });
    parent.append(overlay);
    this.overlay = overlay;

    const onKey = (event: KeyboardEvent): void => {
      trapFocus(panel, event);
      if (event.key === "Escape") {
        event.preventDefault();
        if (!answered) {
          this.finish(EMPTY_RESULT);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    this.keyHandler = onKey;

    if (this.responseLimitMs > 0) {
      this.deadline = Date.now() + this.responseLimitMs;
      const updateTimer = (): void => {
        const remaining = Math.max(0, this.deadline - Date.now());
        const ratio = remaining / this.responseLimitMs;
        timerLabel.textContent = `${(remaining / 1000).toFixed(1)}초`;
        timerLabel.classList.toggle("is-danger", ratio < 0.35);
        timerBar.style.width = `${Math.round(ratio * 100)}%`;
        timerBar.classList.toggle("is-danger", ratio < 0.35);
        if (remaining <= 0) {
          this.finish(EMPTY_RESULT);
        }
      };
      updateTimer();
      this.timer = globalThis.setInterval(updateTimer, 100);
    }

    panel.querySelector<HTMLButtonElement>(".task-choice")?.focus();

    return new Promise<ComplaintResult>((resolve) => {
      this.resolver = resolve;
    });
  }

  close(): void {
    this.finish(EMPTY_RESULT);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      globalThis.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private finish(result: ComplaintResult): void {
    const resolve = this.resolver;
    const settled = !result.choiceId && this.pendingResult ? this.pendingResult : result;
    this.resolver = null;
    this.pendingResult = null;
    this.stopTimer();
    this.overlay?.remove();
    this.overlay = null;
    if (this.keyHandler) {
      document.removeEventListener("keydown", this.keyHandler);
      this.keyHandler = null;
    }
    resolve?.(settled);
  }
}
