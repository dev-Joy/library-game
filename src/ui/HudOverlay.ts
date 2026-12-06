/** 상단 HUD 오버레이 (도서관·장서·Day·페이즈·남은 시간·목표·만족도·대기열·든 책·응대 시간). */
import type {
  DayPhaseState,
  DayState,
  GameSession,
  PatronTypeId,
  SlackOffHudState,
} from "../types/game";
import { dayConfig } from "../systems/dayCycleSystem";
import { PHASE_GOALS, PHASE_LABELS, phaseAt } from "../systems/dayPhase";
import { el } from "./dom";
import { PATRON_VISUALS } from "../assets/assetRegistry";
import { prefersReducedMotion } from "../render/motion";

function formatTime(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** SVG 노드는 `el()`로 만들 수 없어 네임스페이스 생성기를 따로 둔다. */
function svgNode<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, value);
  }
  return node;
}

/** 대기열 초상 칩. 유형 색·1글자 라벨은 `PATRON_VISUALS`에서 온다(중립 폴백 포함). */
function createPortraitChip(patron: PatronTypeId | null): HTMLElement {
  const visual = patron ? PATRON_VISUALS[patron] : undefined;
  const chip = el(
    "span",
    {
      className: "patron-portrait patron-portrait--chip",
      attrs: { role: "img", "aria-label": visual ? `${visual.label} 이용자` : "이용자" },
    },
    [el("span", { className: "patron-initial", text: visual?.label ?? "?" })],
  );
  if (patron) {
    chip.setAttribute("data-patron", patron);
  }
  chip.style.setProperty("--patron-color", visual?.color ?? "var(--muted)");
  return chip;
}

function buildQueueChips(count: number, patrons: PatronTypeId[]): HTMLElement[] {
  if (count <= 0) {
    return [el("span", { className: "hud-chips-empty", text: "대기 없음" })];
  }
  if (patrons.length === 0) {
    const chips = Array.from({ length: Math.min(count, 6) }, () => createPortraitChip(null));
    if (count > 6) {
      chips.push(el("span", { className: "hud-sub hud-chip-more", text: `+${count - 6}` }));
    }
    return chips;
  }
  const shown = patrons.slice(0, 6);
  const chips = shown.map((patron) => createPortraitChip(patron));
  if (count > shown.length) {
    chips.push(
      el("span", { className: "hud-sub hud-chip-more", text: `+${count - shown.length}` }),
    );
  }
  return chips;
}

export interface HudExtras {
  waitingCount?: number;
  maxPatienceRatio?: number;
  carriedTitle?: string | null;
  responseRemainingMs?: number | null;
  phase?: DayPhaseState;
  returnCount?: number;
  holdCount?: number;
  /** 좌하 대기열 칩에 쓸 이용자 유형 목록(최대 6개 표시). */
  queuePatrons?: PatronTypeId[];
  slackOff?: SlackOffHudState | null;
}

/** 몰래 딴짓 경계 상태 문구. */
const SLACK_OFF_ALERT_LABELS: Record<SlackOffHudState["alert"], string> = {
  calm: "순찰 중",
  suspicious: "수상한 낌새",
  chasing: "추격 중!",
};

export interface HudMountOptions {
  onToggleMute?: (muted: boolean) => void;
  /** 기본 `corners`(4코너). `legacy`는 기존 단일 상단 HUD. */
  variant?: "corners" | "legacy";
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
  private satisfactionCard: HTMLElement | null = null;
  private slackOffCard: HTMLElement | null = null;
  private slackOffRemaining: HTMLElement | null = null;
  private slackOffCollected: HTMLElement | null = null;
  private slackOffAlert: HTMLElement | null = null;
  private queueValue: HTMLElement | null = null;
  private queueChips: HTMLElement | null = null;
  private chipsKey = "";
  private ringProgress: SVGCircleElement | null = null;
  private ringHost: HTMLElement | null = null;
  private lastRingOffset = -1;
  private lastSatisfaction = -1;
  private lastDay = -1;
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
    const variant = options.variant ?? "corners";

    this.libraryName = el("strong", { className: "hud-value", text: "도서관 미선택" });
    this.regionName = el("span", { className: "hud-sub hud-area", text: "지역 미선택" });
    this.bookCount = el("span", { className: "hud-sub", text: "장서 0권" });
    this.dayLabel = el("strong", { className: "hud-value", text: "Day 1" });
    this.remaining = el("span", { className: "hud-timer", text: "--:--" });
    this.goal = el("span", { className: "hud-sub hud-goal", text: "목표 0건" });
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

    const timerRow = el("div", { className: "hud-row" }, [
      el("span", { className: "hud-label", text: "남은 시간" }),
      this.remaining,
    ]);
    const carriedRow = el("div", { className: "hud-row" }, [
      el("span", { className: "hud-label", text: "든 책" }),
      this.carriedValue,
    ]);

    const libraryCard = el("section", { className: "hud-card hud-library" }, [
      el("span", { className: "hud-label", text: "도서관" }),
      this.libraryName,
      this.regionName,
      this.bookCount,
    ]);
    const dayCard = el("section", { className: "hud-card hud-day" }, [
      el("div", { className: "hud-row" }, [
        el("span", { className: "hud-label", text: "진행" }),
        this.dayLabel,
      ]),
      this.phaseBadge,
      this.phaseGoal,
      timerRow,
      this.goal,
    ]);
    const responseRow = el("div", { className: "hud-row" }, [
      el("span", { className: "hud-label", text: "응대" }),
      this.responseValue,
    ]);
    const queueCard = el("section", { className: "hud-card hud-queue" }, [
      el("div", { className: "hud-row" }, [
        el("span", { className: "hud-label", text: "대기 민원" }),
        this.queueValue,
      ]),
      el("span", { className: "hud-bar" }, [this.patienceBar]),
      responseRow,
    ]);
    const satisfactionCard = el("section", { className: "hud-card hud-satisfaction" }, [
      el("span", { className: "hud-label", text: "이용자 만족도" }),
      this.satisfactionValue,
      el("span", { className: "hud-bar" }, [this.satisfactionBar]),
    ]);
    this.satisfactionCard = satisfactionCard;
    const metaCard = el("section", { className: "hud-card hud-meta" }, [
      el("div", { className: "hud-row" }, [
        el("span", { className: "hud-label", text: "평판" }),
        this.reputationValue,
      ]),
      el("div", { className: "hud-row" }, [
        el("span", { className: "hud-label", text: "예산" }),
        this.budgetValue,
      ]),
      this.returnHoldValue,
    ]);
    const controlsCard = el("section", { className: "hud-card hud-controls" }, [this.muteButton]);

    if (variant === "legacy") {
      // AC-9: HEAD와 동일하게 든 책 행을 patienceBar와 응대 행 사이에 둔다.
      queueCard.insertBefore(carriedRow, responseRow);
      root.append(
        el("div", { className: "hud" }, [
          libraryCard,
          dayCard,
          queueCard,
          satisfactionCard,
          metaCard,
          controlsCard,
        ]),
      );
      return;
    }

    // 중앙 상단 타이머 링: 기존 남은 시간·목표 노드를 그대로 옮겨 재사용한다.
    const ringStack = el("div", { className: "hud-timer-stack" }, [this.remaining, this.goal]);
    const ringTrack = svgNode("circle", {
      class: "hud-ring-track",
      cx: "30",
      cy: "30",
      r: "26",
      "stroke-width": "6",
      fill: "none",
    });
    const ringProgress = svgNode("circle", {
      class: "hud-ring-progress",
      cx: "30",
      cy: "30",
      r: "26",
      "stroke-width": "6",
      fill: "none",
      pathLength: "100",
      transform: "rotate(-90 30 30)",
    });
    const ring = svgNode("svg", {
      class: "hud-ring",
      viewBox: "0 0 60 60",
      width: "60",
      height: "60",
      "aria-hidden": "true",
      focusable: "false",
    });
    ring.append(ringTrack, ringProgress);
    const ringHost = el("div", { className: "hud-timer-ring" }, [ring, ringStack]);
    this.ringHost = ringHost;
    this.ringProgress = ringProgress;

    timerRow.remove();
    metaCard.append(carriedRow);
    this.queueChips = el("div", { className: "hud-chips" });
    queueCard.append(this.queueChips);

    this.slackOffRemaining = el("strong", {
      className: "hud-value hud-slackoff-time",
      text: "--:--",
    });
    this.slackOffCollected = el("span", { className: "hud-slackoff-count", text: "0/0" });
    this.slackOffAlert = el("span", { className: "hud-slackoff-alert", text: "순찰 중" });
    const slackOffCard = el("section", { className: "hud-card hud-slackoff" }, [
      el("div", { className: "hud-row" }, [
        el("span", { className: "hud-label", text: "몰래 딴짓" }),
        this.slackOffCollected,
      ]),
      el("div", { className: "hud-row" }, [
        el("span", { className: "hud-label", text: "남은 시간" }),
        this.slackOffRemaining,
      ]),
      this.slackOffAlert,
    ]);
    slackOffCard.hidden = true;
    this.slackOffCard = slackOffCard;

    root.append(
      el("div", { className: "hud-region hud-tl" }, [libraryCard, dayCard]),
      ringHost,
      el("div", { className: "hud-region hud-tr" }, [satisfactionCard, slackOffCard, controlsCard]),
      el("div", { className: "hud-region hud-bl" }, [queueCard]),
      el("div", { className: "hud-region hud-br" }, [metaCard]),
    );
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
    if (this.lastDay !== -1 && this.lastDay !== day) {
      this.playDayEnter();
    }
    this.lastDay = day;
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

    const totalMs = cfg.durationSec * 1000;
    const ringRatio = dayState ? Math.min(1, Math.max(0, dayState.remainingMs / totalMs)) : 0;
    const offset = Math.round((1 - ringRatio) * 1000) / 10;
    if (this.ringProgress && offset !== this.lastRingOffset) {
      this.ringProgress.style.strokeDashoffset = String(offset);
      this.lastRingOffset = offset;
      this.ringHost?.classList.toggle("is-low", ringRatio <= 0.2);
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
      const changed = this.lastSatisfaction !== -1 && this.lastSatisfaction !== satisfaction;
      this.satisfactionValue.textContent = `${satisfaction}%`;
      if (changed) {
        this.bump(this.satisfactionValue);
      }
      this.lastSatisfaction = satisfaction;
    }
    if (this.satisfactionBar) {
      this.satisfactionBar.style.width = `${satisfaction}%`;
    }
    const warn = satisfaction < 60;
    const danger = satisfaction < 30;
    this.satisfactionCard?.classList.toggle("is-warn", warn && !danger);
    this.satisfactionCard?.classList.toggle("is-danger", danger);

    if (this.queueValue) {
      this.queueValue.textContent = `${extras.waitingCount ?? 0}명`;
    }
    const count = extras.waitingCount ?? 0;
    const patrons = extras.queuePatrons ?? [];
    const key = `${count}|${patrons.join(",")}`;
    if (this.queueChips && key !== this.chipsKey) {
      this.chipsKey = key;
      this.queueChips.replaceChildren(...buildQueueChips(count, patrons));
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

    const slackOff = extras.slackOff ?? null;
    if (this.slackOffCard) {
      this.slackOffCard.hidden = !slackOff;
    }
    if (slackOff) {
      if (this.slackOffRemaining) {
        this.slackOffRemaining.textContent = formatTime(slackOff.remainingMs);
      }
      if (this.slackOffCollected) {
        this.slackOffCollected.textContent = `${slackOff.collected}/${slackOff.total}`;
      }
      if (this.slackOffAlert) {
        this.slackOffAlert.textContent = SLACK_OFF_ALERT_LABELS[slackOff.alert];
      }
      this.slackOffCard?.classList.toggle("is-suspicious", slackOff.alert === "suspicious");
      this.slackOffCard?.classList.toggle("is-chasing", slackOff.alert === "chasing");
    }
  }

  /** Day 번호가 바뀌면 HUD 전체에 페이드·슬라이드를 1회 재생한다. */
  private playDayEnter(): void {
    const root = this.root;
    if (!root) {
      return;
    }
    root.classList.remove("is-day-enter");
    root.getBoundingClientRect();
    root.classList.add("is-day-enter");
    const onEnd = (event: AnimationEvent): void => {
      if (event.target !== root) {
        return;
      }
      root.classList.remove("is-day-enter");
      root.removeEventListener("animationend", onEnd);
    };
    root.addEventListener("animationend", onEnd);
  }

  /** 값 변경 시 CSS 롤업을 1회 재생한다(reduced motion이면 생략). */
  private bump(node: HTMLElement | null): void {
    if (!node || prefersReducedMotion()) {
      return;
    }
    node.classList.remove("is-rolling");
    node.getBoundingClientRect();
    node.classList.add("is-rolling");
    const onEnd = (event: AnimationEvent): void => {
      if (event.target !== node) {
        return;
      }
      node.classList.remove("is-rolling");
      node.removeEventListener("animationend", onEnd);
    };
    node.addEventListener("animationend", onEnd);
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
    this.satisfactionCard = null;
    this.slackOffCard = null;
    this.slackOffRemaining = null;
    this.slackOffCollected = null;
    this.slackOffAlert = null;
    this.queueValue = null;
    this.queueChips = null;
    this.chipsKey = "";
    this.ringProgress = null;
    this.ringHost = null;
    this.lastRingOffset = -1;
    this.lastSatisfaction = -1;
    this.lastDay = -1;
    this.patienceBar = null;
    this.carriedValue = null;
    this.responseValue = null;
    this.reputationValue = null;
    this.budgetValue = null;
    this.returnHoldValue = null;
    this.muteButton = null;
  }
}
