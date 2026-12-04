/**
 * 사서 업무 3종 공용 모달.
 * 정답/오답 피드백과 오류 지점(KDC/저자기호)을 표시하고, Esc·배경 클릭 시 취소한다.
 */
import type { BookRecord } from "../types/library";
import type { SortRound, TaskKind } from "../types/game";
import { kdcClassNameOf } from "../data/kdc";
import { el, trapFocus } from "./dom";
import { type ShelvingRound, evaluateShelving } from "../tasks/shelvingTask";
import { type SearchRound, evaluateSearch } from "../tasks/bookSearchTask";
import { type LabelRound, evaluateLabel } from "../tasks/callNumberLabelTask";
import { callNumberKeyOf } from "../tasks/sortTask";

export interface TaskResult {
  ok: boolean;
  choiceId: string;
  /** 정렬 업무 제출 결과(isbn13 순서). */
  order?: string[];
}

export interface TaskModalOptions {
  root?: HTMLElement;
}

const EMPTY_RESULT: TaskResult = { ok: false, choiceId: "" };

const TITLES: Record<TaskKind, { title: string; subtitle: string }> = {
  shelving: {
    title: "서가 배치",
    subtitle: "북트럭의 도서를 KDC 대분류에 맞는 서가로 옮겨 주세요.",
  },
  bookSearch: {
    title: "도서 찾아주기",
    subtitle: "이용자의 단서를 듣고 소장 도서 중 정답을 안내해 주세요.",
  },
  callNumber: {
    title: "청구기호 라벨 부착",
    subtitle: "KDC 분류기호와 저자기호를 조합한 라벨을 선택해 책등에 붙여 주세요.",
  },
  sorting: {
    title: "청구기호 정렬",
    subtitle: "반납 도서를 청구기호가 작은 순서부터 크게 되도록 정렬해 주세요.",
  },
};

function bookCard(book: BookRecord): HTMLElement {
  return el("div", { className: "task-book" }, [
    el("div", { className: "task-book-title", text: book.bookname || "제목 없음" }),
    el("div", {
      className: "task-book-meta",
      text: `${book.authors || "저자 미상"} · ${book.publisher || "출판사 미상"} · ${
        book.publicationYear || "연도 미상"
      }`,
    }),
    el("div", {
      className: "task-book-class",
      text: `KDC ${book.classNo || "000"}${book.className ? ` · ${book.className}` : ""}`,
    }),
  ]);
}

export class TaskModal {
  private readonly root: HTMLElement | null;
  private overlay: HTMLDivElement | null = null;
  private resolver: ((result: TaskResult) => void) | null = null;
  private keyHandler: ((event: KeyboardEvent) => void) | null = null;

  constructor(options: TaskModalOptions = {}) {
    this.root = options.root ?? document.getElementById("modal-root");
  }

  open(kind: "shelving", payload: ShelvingRound): Promise<TaskResult>;
  open(kind: "bookSearch", payload: SearchRound): Promise<TaskResult>;
  open(kind: "callNumber", payload: LabelRound): Promise<TaskResult>;
  open(kind: "sorting", payload: SortRound): Promise<TaskResult>;
  open(
    kind: TaskKind,
    payload: ShelvingRound | SearchRound | LabelRound | SortRound,
  ): Promise<TaskResult> {
    if (this.resolver) {
      this.finish(EMPTY_RESULT);
    }

    const parent = this.root ?? document.body;
    const body = el("div", { className: "task-body" });
    const feedbackHost = el("div", { className: "task-feedback-host" });
    const choiceButtons: HTMLButtonElement[] = [];
    let correctId = "";
    let answered = false;

    const choose = (
      choiceId: string,
      ok: boolean,
      feedback: string,
      afterChoose?: () => void,
    ): void => {
      if (answered || !this.resolver) {
        return;
      }
      answered = true;
      for (const button of choiceButtons) {
        button.disabled = true;
        const id = button.dataset.choiceId ?? "";
        if (id === choiceId) {
          button.classList.add(ok ? "is-correct" : "is-wrong");
        }
        if (!ok && id === correctId) {
          button.classList.add("is-correct");
        }
      }
      afterChoose?.();
      feedbackHost.replaceChildren(
        el("div", { className: `task-feedback ${ok ? "is-correct" : "is-wrong"}` }, [
          el("strong", { className: "task-feedback-title", text: ok ? "정답" : "오답" }),
          el("p", { className: "task-feedback-text", text: feedback }),
          el("button", {
            className: "button-primary",
            text: "계속",
            attrs: { type: "button" },
            onClick: () => this.finish({ ok, choiceId }),
          }),
        ]),
      );
      feedbackHost.querySelector<HTMLButtonElement>(".button-primary")?.focus();
    };

    if (kind === "shelving") {
      const round = payload as ShelvingRound;
      correctId = round.correctMainClass;
      body.append(
        bookCard(round.book),
        el("p", { className: "task-prompt", text: "이 책을 어느 KDC 서가에 배치할까요?" }),
      );
      const grid = el("div", { className: "task-choices" });
      for (const code of round.choices) {
        const button = el("button", {
          className: "task-choice",
          text: `${code} · ${kdcClassNameOf(code)}`,
          attrs: { type: "button" },
        });
        button.dataset.choiceId = code;
        button.addEventListener("click", () => {
          const evaluation = evaluateShelving(round.book, code);
          choose(code, evaluation.ok, evaluation.message);
        });
        choiceButtons.push(button);
        grid.append(button);
      }
      body.append(grid);
    } else if (kind === "bookSearch") {
      const round = payload as SearchRound;
      correctId = round.target.isbn13;
      const clueList = el("ul", { className: "task-clues" });
      for (const clue of round.clues) {
        clueList.append(
          el("li", {}, [
            el("span", { className: "task-clue-label", text: clue.label }),
            el("span", { text: clue.value }),
          ]),
        );
      }
      body.append(
        el("div", { className: "task-clue-box" }, [
          el("strong", { text: "이용자 단서" }),
          clueList,
        ]),
        el("p", { className: "task-prompt", text: "단서에 맞는 소장 도서를 찾아 안내하세요." }),
      );
      const grid = el("div", { className: "task-choices task-choices-books" });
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
        button.addEventListener("click", () => {
          const evaluation = evaluateSearch(candidate.isbn13, round.target.isbn13);
          const feedback = evaluation.ok
            ? `정답! '${round.target.bookname}'을(를) 찾아 안내했습니다.`
            : `${evaluation.hint} 정답은 '${round.target.bookname}' (${round.target.authors})입니다.`;
          choose(candidate.isbn13, evaluation.ok, feedback);
        });
        choiceButtons.push(button);
        grid.append(button);
      }
      body.append(grid);
    } else if (kind === "sorting") {
      const round = payload as SortRound;
      const order = [...round.books];
      const list = el("div", { className: "task-sort-list" });
      const renderList = (focus?: { index: number; dir: "up" | "down" }): void => {
        list.replaceChildren(
          ...order.map((book, index) => {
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
            .querySelector<HTMLButtonElement>(
              `[data-row="${focus.index}"][data-dir="${focus.dir}"]`,
            )
            ?.focus();
        }
      };
      renderList();
      body.append(
        el("p", {
          className: "task-prompt",
          text: "반납 카트의 책을 청구기호 순으로 정렬하고 제출하세요.",
        }),
        list,
        el("button", {
          className: "button-primary",
          text: "정렬 제출",
          attrs: { type: "button" },
          onClick: () => {
            if (answered || !this.resolver) {
              return;
            }
            answered = true;
            this.finish({ ok: true, choiceId: "", order: order.map((book) => book.isbn13) });
          },
        }),
      );
    } else {
      const round = payload as LabelRound;
      correctId = round.expected.fullLabel;
      const kdcPart = el("span", { className: "task-label-part", text: "?" });
      const authorPart = el("span", { className: "task-label-part", text: "?" });
      const spine = el("div", { className: "task-spine" }, [
        el("span", { className: "task-spine-title", text: round.book.bookname || "제목 없음" }),
        el("span", { className: "task-label-preview" }, [
          kdcPart,
          el("span", { className: "task-label-sep", text: "-" }),
          authorPart,
        ]),
      ]);
      body.append(
        bookCard(round.book),
        spine,
        el("p", {
          className: "task-prompt",
          text: "책등에 붙일 올바른 청구기호 라벨을 선택하세요.",
        }),
      );
      const grid = el("div", { className: "task-choices" });
      for (const label of round.choices) {
        const button = el("button", {
          className: "task-choice task-choice-label",
          text: label,
          attrs: { type: "button" },
        });
        button.dataset.choiceId = label;
        button.addEventListener("click", () => {
          const evaluation = evaluateLabel(label, round.expected);
          const separator = label.indexOf("-");
          kdcPart.textContent = separator >= 0 ? label.slice(0, separator) : label;
          authorPart.textContent = separator >= 0 ? label.slice(separator + 1) : "?";
          kdcPart.className = `task-label-part ${
            evaluation.wrongPart === "kdc" ? "is-wrong" : "is-ok"
          }`;
          authorPart.className = `task-label-part ${
            evaluation.wrongPart === "author" ? "is-wrong" : "is-ok"
          }`;
          choose(label, evaluation.ok, evaluation.message);
        });
        choiceButtons.push(button);
        grid.append(button);
      }
      body.append(grid);
    }

    const meta = TITLES[kind];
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
        className: "modal-panel task-panel",
        attrs: { role: "dialog", "aria-modal": "true", "data-task": kind },
      },
      [
        el("header", { className: "modal-header" }, [
          el("div", {}, [
            el("h2", { className: "modal-title", text: meta.title }),
            el("p", { className: "modal-subtitle", text: meta.subtitle }),
          ]),
          closeButton,
        ]),
        body,
        feedbackHost,
      ],
    );
    const overlay = el("div", { className: "modal-overlay task-overlay" }, [panel]);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        this.finish(EMPTY_RESULT);
      }
    });
    parent.append(overlay);
    this.overlay = overlay;

    const onKey = (event: KeyboardEvent): void => {
      trapFocus(panel, event);
      if (event.key === "Escape") {
        event.preventDefault();
        this.finish(EMPTY_RESULT);
      }
    };
    document.addEventListener("keydown", onKey);
    this.keyHandler = onKey;

    if (kind === "sorting") {
      panel.querySelector<HTMLButtonElement>(".task-sort-move")?.focus();
    } else {
      panel.querySelector<HTMLButtonElement>(".task-choice, .button-primary")?.focus();
    }

    return new Promise<TaskResult>((resolve) => {
      this.resolver = resolve;
    });
  }

  close(): void {
    this.finish(EMPTY_RESULT);
  }

  private finish(result: TaskResult): void {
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
