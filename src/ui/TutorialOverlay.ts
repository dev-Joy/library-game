/** 최초 1회 3단계 온보딩 튜토리얼. 로컬 저장으로 재노출을 막는다. */
import { el, trapFocus } from "./dom";

const TUTORIAL_KEY = "library-game.tutorial.v1";

const STEPS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: "1. 이동하고 집기",
    body: "방향키/WASD로 사서를 움직이고, 카트 근처에서 클릭 또는 E로 책을 집으세요.",
  },
  {
    title: "2. 배치·정렬·찾기",
    body: "서가에 책을 놓거나, 라벨 작업대에서 청구기호를 정렬하고, 데스크 요청을 서가에서 찾아 전달하세요.",
  },
  {
    title: "3. 민원 응대",
    body: "대기자의 인내심이 줄기 전에 응대하세요. 관찰 단서를 읽고 8초 안에 톤/행동을 고르세요.",
  },
];

export function tutorialSeen(): boolean {
  try {
    return globalThis.localStorage?.getItem(TUTORIAL_KEY) === "1";
  } catch {
    return true;
  }
}

function markSeen(): void {
  try {
    globalThis.localStorage?.setItem(TUTORIAL_KEY, "1");
  } catch {
    // 무시.
  }
}

/**
 * 튜토리얼을 아직 보지 않았다면 표시하고 true를 돌려준다.
 * `onDone`은 닫힌 뒤 호출된다(타이머 재개용).
 */
export function maybeShowTutorial(root: HTMLElement, onDone?: () => void): boolean {
  if (tutorialSeen()) {
    return false;
  }
  let index = 0;
  const overlay = el("div", {
    className: "modal-overlay tutorial-overlay",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": "게임 안내" },
  });
  const panel = el("div", { className: "modal-panel tutorial-panel" });
  overlay.append(panel);
  root.append(overlay);

  const finish = (): void => {
    markSeen();
    document.removeEventListener("keydown", onKey);
    overlay.remove();
    onDone?.();
  };

  const render = (): void => {
    const step = STEPS[index] ?? STEPS[0]!;
    const isLast = index >= STEPS.length - 1;
    panel.replaceChildren(
      el("div", { className: "tutorial-step", text: `${index + 1} / ${STEPS.length}` }),
      el("h2", { className: "modal-title", text: step.title }),
      el("p", { className: "tutorial-body", text: step.body }),
      el("div", { className: "tutorial-actions" }, [
        el("button", {
          className: "button-ghost",
          text: "건너뛰기",
          attrs: { type: "button" },
          onClick: finish,
        }),
        el("button", {
          className: "button-primary",
          text: isLast ? "시작하기" : "다음",
          attrs: { type: "button" },
          onClick: () => {
            if (isLast) {
              finish();
            } else {
              index += 1;
              render();
            }
          },
        }),
      ]),
    );
  };

  const onKey = (event: KeyboardEvent): void => {
    trapFocus(panel, event);
    if (event.key === "Escape") {
      event.preventDefault();
      finish();
    } else if (event.key === "Enter") {
      // 포커스된 버튼은 Enter 기본 동작(클릭)을 그대로 사용한다.
      if (document.activeElement instanceof HTMLButtonElement) {
        return;
      }
      event.preventDefault();
      if (index >= STEPS.length - 1) {
        finish();
      } else {
        index += 1;
        render();
      }
    }
  };
  document.addEventListener("keydown", onKey);
  render();
  panel.querySelector<HTMLButtonElement>(".button-primary")?.focus();
  return true;
}
