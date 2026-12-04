/** Day 결산 스테이지: 처리 수·정확도·민원 점수·최종 만족도와 Pass/Retry를 표시한다. */
import { Stage, state, type Application } from "melonjs";
import type { DaySummary } from "../types/game";
import { regularNameOf } from "../data/regulars";
import { dayConfig } from "../systems/dayCycleSystem";
import { PHASE_LABELS } from "../systems/dayPhase";
import { sessionStore, withDay } from "../state/gameSession";
import { el } from "../ui/dom";
import { record } from "../services/telemetry";
import { isEnabled } from "../services/featureFlags";
import { prefersReducedMotion } from "../render/motion";
import type { GameUiContext } from "./DayPlayStage";

function statCard(label: string, value: string): HTMLElement {
  return el("div", { className: "summary-stat" }, [
    el("span", { className: "summary-stat-label", text: label }),
    el("strong", { className: "summary-stat-value", text: value }),
  ]);
}

function signed(value: number): string {
  return `${value >= 0 ? "+" : ""}${value}`;
}

export class DaySummaryStage extends Stage {
  private ctx: GameUiContext | null = null;
  private overlay: HTMLDivElement | null = null;

  override onResetEvent(app: Application, ...args: unknown[]): void {
    const ctx = args[0] as GameUiContext | undefined;
    const summary = args[1] as DaySummary | undefined;
    if (!ctx || !summary) {
      throw new Error("DaySummaryStage: 컨텍스트 또는 결산 데이터가 없습니다.");
    }
    this.ctx = ctx;
    app.world.reset();
    app.world.backgroundColor.parseCSS("#0b1120");
    this.overlay?.remove();

    // Day 전환을 블랙에서 걷어 올린다(= camera.fadeOut). reduced motion이면 생략.
    if (isEnabled("camera") && !prefersReducedMotion()) {
      this.cameras.get("default")?.fadeOut("#000", 320);
    }

    const cfg = dayConfig(summary.day);
    const currentSession = sessionStore.get();
    const verdictClass = summary.passed ? "is-pass" : "is-retry";
    const verdictText = summary.passed ? "통과 · Pass" : "재도전 · Retry";

    const phaseRow =
      summary.phases && summary.phases.length > 0
        ? el("div", { className: "summary-phases" }, [
            el("span", { className: "summary-stat-label", text: "페이즈별 진행" }),
            ...summary.phases.map((phase) =>
              el("div", { className: "summary-phase" }, [
                el("span", { className: "summary-phase-label", text: PHASE_LABELS[phase.phase] }),
                el("span", {
                  className: "summary-phase-value",
                  text: `${phase.completed} 완료 / ${phase.attempts} 시도`,
                }),
              ]),
            ),
          ])
        : null;

    const metaItems: HTMLElement[] = [];
    if (typeof currentSession.reputation === "number") {
      metaItems.push(
        el("span", {
          className: "summary-meta-item",
          text: `현재 평판 ${currentSession.reputation}`,
        }),
      );
    }
    if (summary.reputationDelta !== undefined) {
      metaItems.push(
        el("span", {
          className: "summary-meta-item",
          text: `평판 ${signed(summary.reputationDelta)}`,
        }),
      );
    }
    if (typeof currentSession.budget === "number") {
      metaItems.push(
        el("span", {
          className: "summary-meta-item",
          text: `현재 예산 ${currentSession.budget}`,
        }),
      );
    }
    if (summary.budgetDelta !== undefined) {
      metaItems.push(
        el("span", {
          className: "summary-meta-item",
          text: `예산 ${signed(summary.budgetDelta)}`,
        }),
      );
    }
    const metaRow =
      metaItems.length > 0 ? el("div", { className: "summary-meta" }, metaItems) : null;

    const regularsMet = summary.regularsMet ?? [];
    const regularsRow = el("div", { className: "summary-regulars" }, [
      el("span", { className: "summary-stat-label", text: "만난 단골" }),
      el("span", {
        className: "summary-regulars-list",
        text: regularsMet.length > 0 ? regularsMet.map(regularNameOf).join(" · ") : "없음",
      }),
    ]);

    const primaryButton = el("button", {
      className: "button-primary",
      text: summary.passed ? `Day ${summary.day + 1} 시작` : `Day ${summary.day} 재도전`,
      attrs: { type: "button" },
      onClick: () => {
        const nextDay = summary.passed ? summary.day + 1 : summary.day;
        if (!summary.passed) {
          record({
            type: "retry",
            at: Date.now(),
            day: summary.day,
            payload: { completed: summary.completed, satisfaction: summary.satisfaction },
          });
        }
        sessionStore.update((session) => withDay(session, nextDay));
        state.change(state.USER, false, ctx);
      },
    });
    const libraryButton = el("button", {
      className: "button-ghost",
      text: "도서관 변경",
      attrs: { type: "button" },
      onClick: () => {
        void ctx.selectLibrary();
      },
    });

    const panel = el("div", { className: "summary-panel panel-summary" }, [
      el("header", { className: "summary-header" }, [
        el("div", {}, [
          el("h2", { className: "summary-title", text: `Day ${summary.day} 결산` }),
          el("p", {
            className: "summary-subtitle",
            text: `${sessionStore.get().library?.libName ?? "도서관"} · 목표 ${cfg.targetTasks}건`,
          }),
        ]),
        el(
          "span",
          {
            className: `summary-verdict summary-verdict--stamp ${verdictClass}`,
            attrs: { role: "img", "aria-label": verdictText },
          },
          [el("span", { className: "summary-stamp", text: summary.passed ? "통과" : "재도전" })],
        ),
      ]),
      el("div", { className: "summary-grid" }, [
        statCard("업무 완료", `${summary.completed}/${cfg.targetTasks}`),
        statCard("정확도", `${summary.accuracy}%`),
        statCard("민원 점수", `${summary.complaintScore}%`),
        statCard("최종 만족도", `${summary.satisfaction}%`),
      ]),
      ...(phaseRow ? [phaseRow] : []),
      ...(metaRow ? [metaRow] : []),
      ...(regularsRow ? [regularsRow] : []),
      el("p", {
        className: "summary-message",
        text: summary.passed
          ? "오늘의 사서 업무를 무사히 마쳤습니다. 다음 Day는 목표와 민원 빈도가 높아집니다."
          : "목표 건수 또는 만족도 기준(60%)에 도달하지 못했습니다. 같은 Day를 다시 도전해 보세요.",
      }),
      el("div", { className: "summary-actions" }, [primaryButton, libraryButton]),
    ]);

    this.overlay = el("div", { className: "summary-overlay is-day-enter" }, [panel]);
    ctx.modalRoot.append(this.overlay);
  }

  override onDestroyEvent(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.ctx = null;
  }
}
