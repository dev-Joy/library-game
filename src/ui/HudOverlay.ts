/** 상단 HUD 오버레이 (도서관·장서·Day·페이즈·남은 시간·목표·만족도·대기열·든 책·응대 시간). */
import type { DayPhaseState, DayState, GameSession } from "../types/game";
import { dayConfig } from "../systems/dayCycleSystem";
import { PHASE_GOALS, PHASE_LABELS, phaseAt } from "../systems/dayPhase";
import { el } from "./dom";

function formatTime(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export interface HudExtras {
  waitingCount?: number;
  maxPatienceRatio?: number;
  carriedTitle?: string | null;
  responseRemainingMs?: number | null;
  phase?: DayPhaseState;
  returnCount?: number;
  holdCount?: number;
}

export interface HudMountOptions {
  onToggleMute?: (muted: boolean) => void;
}

export class HudOverlay {
  private root: HTMLElement | null = null;
  private libraryName: HTMLElement | null = null;
  private regionName: HTMLElement | null = null;
  private bookCount: HTMLElement | null = null;
  private dayLabel: HTMLElement | null = null;
  private phaseBadge: HTMLElement | null = null;
  private phaseLabel: HTMLElement | null = null;
  private phaseRemaining: HTMLElement | null = null;
  private phaseGoal: HTMLElement | null = null;
  private remaining: HTMLElement | null = null;
  private goal: HTMLElement | null = null;
  private satisfactionValue: HTMLElement | null = null;
  private satisfactionBar: HTMLElement | null = null;
  private queueValue: HTMLElement | null = null;
  private patienceBar: HTMLElement | null = null;
  private carriedValue: HTMLElement | null = null;
  private responseValue: HTMLElement | null = null;
  private reputationValue: HTMLElement | null = null;
  private budgetValue: HTMLElement | null = null;
  private returnHoldValue: HTMLElement | null = null;
  private muteButton: HTMLButtonElement | null = null;
  private onToggleMute: ((muted: boolean) => void) | null = null;
  private muted = false;

  mount(root: HTMLElement, options: HudMountOptions = {}): void {
    this.destroy();
    this.root = root;
    this.onToggleMute = options.onToggleMute ?? null;

    this.libraryName = el("strong", { className: "hud-value", text: "도서관 미선택" });
    this.regionName = el("span", { className: "hud-sub hud-region", text: "지역 미선택" });
    this.bookCount = el("span", { className: "hud-sub", text: "장서 0권" });
    this.dayLabel = el("strong", { className: "hud-value", text: "Day 1" });
    this.remaining = el("span", { className: "hud-timer", text: "--:--" });
    this.goal = el("span", { className: "hud-sub", text: "목표 0건" });
    this.satisfactionValue = el("strong", { className: "hud-value", text: "100%" });
    this.satisfactionBar = el("span", { className: "hud-bar-fill", style: { width: "100%" } });
    this.queueValue = el("span", { className: "hud-value hud-queue-value", text: "0명" });
    this.patienceBar = el("span", { className: "hud-bar-fill", style: { width: "100%" } });
    this.carriedValue = el("span", { className: "hud-value hud-carried-value", text: "없음" });
    this.responseValue = el("span", { className: "hud-timer hud-response-value", text: "--" });
    this.phaseLabel = el("strong", { className: "phase-badge-label", text: "개관 준비" });
    this.phaseRemaining = el("span", { className: "phase-badge-time", text: "--:--" });
    this.phaseBadge = el("div", { className: "phase-badge" }, [
      this.phaseLabel,
      this.phaseRemaining,
    ]);
    this.phaseGoal = el("span", { className: "phase-goal", text: "단계 목표 · 반납 정리" });
    this.reputationValue = el("strong", { className: "hud-meta-value", text: "50" });
    this.budgetValue = el("strong", { className: "hud-meta-value", text: "500" });
    this.returnHoldValue = el("span", { className: "hud-return-hold", text: "반납 0 · 예약 0" });
    this.muteButton = el("button", {
      className: "hud-mute",
      text: "🔊",
      title: "효과음 음소거",
      attrs: { type: "button", "aria-label": "효과음 음소거", "aria-pressed": "false" },
      onClick: () => {
        this.muted = !this.muted;
        this.setMuted(this.muted);
        this.onToggleMute?.(this.muted);
      },
    });

    const hud = el("div", { className: "hud" }, [
      el("section", { className: "hud-card hud-library" }, [
        el("span", { className: "hud-label", text: "도서관" }),
        this.libraryName,
        this.regionName,
        this.bookCount,
      ]),
      el("section", { className: "hud-card hud-day" }, [
        el("div", { className: "hud-row" }, [
          el("span", { className: "hud-label", text: "진행" }),
          this.dayLabel,
        ]),
        this.phaseBadge,
        this.phaseGoal,
        el("div", { className: "hud-row" }, [
          el("span", { className: "hud-label", text: "남은 시간" }),
          this.remaining,
        ]),
        this.goal,
      ]),
      el("section", { className: "hud-card hud-queue" }, [
        el("div", { className: "hud-row" }, [
          el("span", { className: "hud-label", text: "대기 민원" }),
          this.queueValue,
        ]),
        el("span", { className: "hud-bar" }, [this.patienceBar]),
        el("div", { className: "hud-row" }, [
          el("span", { className: "hud-label", text: "든 책" }),
          this.carriedValue,
        ]),
        el("div", { className: "hud-row" }, [
          el("span", { className: "hud-label", text: "응대" }),
          this.responseValue,
        ]),
      ]),
      el("section", { className: "hud-card hud-satisfaction" }, [
        el("span", { className: "hud-label", text: "이용자 만족도" }),
        this.satisfactionValue,
        el("span", { className: "hud-bar" }, [this.satisfactionBar]),
      ]),
      el("section", { className: "hud-card hud-meta" }, [
        el("div", { className: "hud-row" }, [
          el("span", { className: "hud-label", text: "평판" }),
          this.reputationValue,
        ]),
        el("div", { className: "hud-row" }, [
          el("span", { className: "hud-label", text: "예산" }),
          this.budgetValue,
        ]),
        this.returnHoldValue,
      ]),
      el("section", { className: "hud-card hud-controls" }, [this.muteButton]),
    ]);

    root.append(hud);
  }

  update(session: GameSession, dayState?: DayState, extras: HudExtras = {}): void {
    if (!this.root) {
      return;
    }
    const library = session.library;
    if (this.libraryName) {
      this.libraryName.textContent = library?.libName ?? "도서관 미선택";
    }
    if (this.bookCount) {
      const suffix = session.bookSource === "popular-fallback" ? " · 인기대출 폴백" : "";
      this.bookCount.textContent = `${session.books.length}권 로드${suffix}`;
    }
    if (this.regionName) {
      const parts = [session.regionName, session.dtlRegionName].filter(
        (part): part is string => typeof part === "string" && part.length > 0,
      );
      this.regionName.textContent = parts.length > 0 ? parts.join(" · ") : "지역 미선택";
    }

    const day = dayState?.day ?? session.day;
    const cfg = dayConfig(day);
    if (this.dayLabel) {
      this.dayLabel.textContent = `Day ${day}`;
    }
    if (this.remaining) {
      this.remaining.textContent = dayState ? formatTime(dayState.remainingMs) : "--:--";
    }
    if (this.goal) {
      const completed = dayState?.completed ?? 0;
      this.goal.textContent = `목표 ${cfg.targetTasks}건 · 완료 ${completed}건`;
    }

    const phase = extras.phase ?? phaseAt(dayState?.elapsedMs ?? 0, cfg.durationSec);
    if (this.phaseLabel) {
      this.phaseLabel.textContent = PHASE_LABELS[phase.phase];
    }
    if (this.phaseRemaining) {
      this.phaseRemaining.textContent = formatTime(phase.phaseRemainingMs);
    }
    if (this.phaseGoal) {
      this.phaseGoal.textContent = `단계 목표 · ${PHASE_GOALS[phase.phase]}`;
    }
    if (this.phaseBadge) {
      this.phaseBadge.classList.toggle("is-opening", phase.phase === "opening");
      this.phaseBadge.classList.toggle("is-peak", phase.phase === "peak");
      this.phaseBadge.classList.toggle("is-closing", phase.phase === "closing");
    }

    if (this.reputationValue) {
      this.reputationValue.textContent = `${session.reputation ?? 50}`;
    }
    if (this.budgetValue) {
      this.budgetValue.textContent = `${session.budget ?? 500}`;
    }
    if (this.returnHoldValue) {
      this.returnHoldValue.textContent = `반납 ${extras.returnCount ?? 0} · 예약 ${extras.holdCount ?? 0}`;
    }

    const satisfaction = Math.min(
      100,
      Math.max(0, Math.round(dayState?.satisfaction ?? session.satisfaction)),
    );
    if (this.satisfactionValue) {
      this.satisfactionValue.textContent = `${satisfaction}%`;
    }
    if (this.satisfactionBar) {
      this.satisfactionBar.style.width = `${satisfaction}%`;
    }

    if (this.queueValue) {
      this.queueValue.textContent = `${extras.waitingCount ?? 0}명`;
    }
    if (this.patienceBar) {
      const ratio = Math.min(1, Math.max(0, extras.maxPatienceRatio ?? 1));
      this.patienceBar.style.width = `${Math.round(ratio * 100)}%`;
      this.patienceBar.classList.toggle("is-danger", ratio < 0.3);
    }
    if (this.carriedValue) {
      this.carriedValue.textContent = extras.carriedTitle ?? "없음";
      this.carriedValue.classList.toggle("is-carrying", Boolean(extras.carriedTitle));
    }
    if (this.responseValue) {
      const remaining = extras.responseRemainingMs;
      this.responseValue.textContent =
        typeof remaining === "number" ? `${(Math.max(0, remaining) / 1000).toFixed(1)}초` : "--";
      this.responseValue.classList.toggle(
        "is-danger",
        typeof remaining === "number" && remaining <= 2_500,
      );
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.muteButton) {
      return;
    }
    this.muteButton.textContent = muted ? "🔇" : "🔊";
    this.muteButton.title = muted ? "효과음 켜기" : "효과음 음소거";
    this.muteButton.setAttribute("aria-label", this.muteButton.title);
    this.muteButton.setAttribute("aria-pressed", muted ? "true" : "false");
  }

  destroy(): void {
    this.root?.replaceChildren();
    this.root = null;
    this.libraryName = null;
    this.regionName = null;
    this.bookCount = null;
    this.dayLabel = null;
    this.phaseBadge = null;
    this.phaseLabel = null;
    this.phaseRemaining = null;
    this.phaseGoal = null;
    this.remaining = null;
    this.goal = null;
    this.satisfactionValue = null;
    this.satisfactionBar = null;
    this.queueValue = null;
    this.patienceBar = null;
    this.carriedValue = null;
    this.responseValue = null;
    this.reputationValue = null;
    this.budgetValue = null;
    this.returnHoldValue = null;
    this.muteButton = null;
  }
}
