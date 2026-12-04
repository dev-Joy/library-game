/**
 * Day 플레이 스테이지.
 * 공간 조작(집기·이동·배치·정렬·전달) + 민원 대기열/인내심 + 응대 리스크 + 게임 필을 담당한다.
 * Day 타이머는 업무·응대 패널이 열려 있어도 계속 흐른다(튜토리얼 제외).
 */
import { Renderable, Stage, Text, input, state, type Application, type Renderer } from "melonjs";
import type {
  CarriedBook,
  Complaint,
  ComplaintRuntime,
  DayConfig,
  DayPhaseState,
  DayState,
  DaySummary,
  HoldRound,
  PatronQueueEntry,
  RealisticTaskKind,
  ReturnRound,
  TaskKind,
  TaskOutcome,
} from "../types/game";
import {
  KDC_SHELF_CLASSES,
  PATRON_VISUALS,
  paintAsset,
  type AssetKey,
} from "../assets/assetRegistry";
import { kdcClassNameOf, kdcMainClassOf } from "../data/kdc";
import { PATRON_TYPES } from "../data/patrons";
import { briefingForDay, memoryForDay, regularsForDay, type RegularSeed } from "../data/regulars";
import { BookshelfZone } from "../entities/BookshelfZone";
import { LibrarianAvatar } from "../entities/LibrarianAvatar";
import { PatronNpc } from "../entities/PatronNpc";
import { HudOverlay } from "../ui/HudOverlay";
import { TaskModal, type TaskResult } from "../ui/TaskModal";
import { ComplaintModal, type ComplaintResult } from "../ui/ComplaintModal";
import { ReturnCartModal } from "../ui/ReturnCartModal";
import { HoldShelfModal } from "../ui/HoldShelfModal";
import { JuiceLayer } from "../ui/JuiceLayer";
import { maybeShowTutorial } from "../ui/TutorialOverlay";
import {
  sessionStore,
  withMeta,
  withOutcome,
  withSatisfaction,
  withSummary,
} from "../state/gameSession";
import {
  applyAttempt,
  applyOutcome,
  createDayState,
  dayConfig,
  isGoalReached,
  summarize,
  tick,
} from "../systems/dayCycleSystem";
import { GENERIC_COMPLAINT_CONTEXT, applyComplaintContext } from "../systems/complaintSystem";
import {
  COMPLAINT_INTERVAL_MULTIPLIER,
  emptyPhaseStats,
  phaseAt,
  phaseStatsList,
  recordPhaseAttempt,
  withPhase,
  type PhaseStats,
} from "../systems/dayPhase";
import {
  abandonActivePatron,
  activatePatron,
  activeEntry,
  countNewlyAbandoned,
  createPatronRuntime,
  pruneLeaving,
  resolvePatron,
  setIntervalScale,
  spawnPatron,
  tickPatronPatience,
  waitingCount,
} from "../systems/patronQueue";
import {
  ABANDON_PENALTY,
  PATIENCE_ZERO_PENALTY,
  RESPONSE_LIMIT_MS,
  TASK_PENALTY,
  TASK_REWARD,
} from "../systems/balance";
import {
  applyMetaOutcome,
  createProgress,
  loadProgress,
  metaDeltasOf,
  saveProgress,
} from "../systems/progressStore";
import { createShelvingRound, evaluateShelving, type ShelvingRound } from "../tasks/shelvingTask";
import { createSearchRound, evaluateSearch, type SearchRound } from "../tasks/bookSearchTask";
import { createLabelRound, evaluateLabel, type LabelRound } from "../tasks/callNumberLabelTask";
import { createSortRound, evaluateSort } from "../tasks/sortTask";
import { createReturnRound, evaluateReturn } from "../tasks/returnTask";
import { createHoldRound, evaluateHold } from "../tasks/holdTask";
import { isEnabled } from "../services/featureFlags";
import { audio } from "../services/audio";
import { record } from "../services/telemetry";

export const DAY_SUMMARY_STATE = state.USER + 1;

/** Day 재도전을 구분하는 시도 일련번호(같은 밀리초 생성도 고유하게 만든다). */
let dayAttemptSeq = 0;

export interface GameUiContext {
  app: Application;
  hud: HudOverlay;
  modalRoot: HTMLElement;
  screen: HTMLElement;
  selectLibrary: () => Promise<void>;
}

class SceneBackground extends Renderable {
  constructor(width: number, height: number) {
    super(0, 0, width, height);
    this.anchorPoint.set(0, 0);
  }

  override draw(renderer: Renderer): void {
    paintAsset(renderer, "floor", this.pos.x, this.pos.y, this.width, this.height);
  }
}

class WorkStation extends Renderable {
  private readonly asset: AssetKey;

  constructor(
    x: number,
    y: number,
    width: number,
    height: number,
    asset: AssetKey,
    onClick: () => void,
  ) {
    super(x, y, width, height);
    this.anchorPoint.set(0, 0);
    this.isKinematic = false;
    this.asset = asset;
    input.registerPointerEvent("pointerdown", this, () => {
      onClick();
      return false;
    });
  }

  override draw(renderer: Renderer): void {
    paintAsset(renderer, this.asset, this.pos.x, this.pos.y, this.width, this.height);
  }

  dispose(): void {
    input.releasePointerEvent("pointerdown", this);
  }
}

interface TaskEvaluation {
  ok: boolean;
  message: string;
}

const INTERACT_ACTION = "lib-interact";
const NEAR_PADDING = 40;
/** 신규 리얼리즘 업무 만족도 보상(오답은 기존 TASK_PENALTY 공통). */
const RETURN_REWARD = 2;
const HOLD_REWARD = 3;
/** 단골 짧은 대화(기억 문구) 유지 시간. */
const REGULAR_DIALOGUE_MS = 4_000;

export class DayPlayStage extends Stage {
  private ctx: GameUiContext | null = null;
  private cfg: DayConfig = dayConfig(1);
  private dayState: DayState = createDayState(this.cfg);
  private dayPhase: DayPhaseState = phaseAt(0, this.cfg.durationSec);
  private phaseStats: PhaseStats = emptyPhaseStats();
  private runtime: ComplaintRuntime = createPatronRuntime(this.cfg, Math.random);
  private returnDone = 0;
  private holdDone = 0;
  private regularsMetIds: string[] = [];
  private taskModal: TaskModal | null = null;
  private complaintModal: ComplaintModal | null = null;
  private returnModal: ReturnCartModal | null = null;
  private holdModal: HoldShelfModal | null = null;
  private juice: JuiceLayer | null = null;
  private avatar: LibrarianAvatar | null = null;
  private hintText: Text | null = null;
  private shelves: BookshelfZone[] = [];
  private stations: WorkStation[] = [];
  private cartStation: WorkStation | null = null;
  private deskStation: WorkStation | null = null;
  private labelStation: WorkStation | null = null;
  private returnStation: WorkStation | null = null;
  private holdStation: WorkStation | null = null;
  private patrons: PatronNpc[] = [];
  private patronTags: Text[] = [];
  private patronTagLabels: string[] = [];
  private regularSlotNames: (string | null)[] = [];
  private regularSlots: (RegularSeed | null)[] = [];
  private currentHint = "";
  private dialogueTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private hudTimer = 0;
  private ended = false;
  private destroyed = false;
  private serving = false;
  private sortingActive = false;
  private returnActive = false;
  private holdActive = false;
  private legacyInteractionActive = false;
  private tutorialOpen = false;
  private carried: CarriedBook | null = null;
  private searchRequest: SearchRound | null = null;
  private responseDeadline = 0;
  private suppressSkipPenalty = false;
  private interactPrev = false;
  private spatialEnabled = true;
  private dayAttemptId = "";

  override onResetEvent(app: Application, ...args: unknown[]): void {
    const ctx = args[0] as GameUiContext | undefined;
    if (!ctx) {
      throw new Error("DayPlayStage: GameUiContext가 전달되지 않았습니다.");
    }
    this.ctx = ctx;
    this.destroyed = false;
    this.clearDialogueTimer();
    this.ended = false;
    this.serving = false;
    this.sortingActive = false;
    this.returnActive = false;
    this.holdActive = false;
    this.legacyInteractionActive = false;
    this.tutorialOpen = false;
    this.hudTimer = 0;
    this.carried = null;
    this.searchRequest = null;
    this.responseDeadline = 0;
    this.suppressSkipPenalty = false;
    this.interactPrev = false;
    this.spatialEnabled = isEnabled("spatial");

    app.world.reset();
    app.world.backgroundColor.parseCSS("#0b1120");

    const session = sessionStore.get();
    this.cfg = dayConfig(session.day);
    this.dayState = createDayState(this.cfg);
    const libCode = session.library?.libCode ?? "local";
    this.dayAttemptId = `${libCode}:${session.day}:${Date.now()}:${dayAttemptSeq++}`;
    this.dayPhase = phaseAt(0, this.cfg.durationSec);
    this.phaseStats = emptyPhaseStats();
    this.returnDone = 0;
    this.holdDone = 0;
    this.regularsMetIds = [];
    this.regularSlotNames = [];
    this.regularSlots = [];
    this.currentHint = "";
    this.runtime = createPatronRuntime(
      this.cfg,
      Math.random,
      COMPLAINT_INTERVAL_MULTIPLIER.opening,
    );
    this.taskModal = new TaskModal({ root: ctx.modalRoot });
    this.complaintModal = new ComplaintModal({
      root: ctx.modalRoot,
      responseLimitMs: RESPONSE_LIMIT_MS,
    });
    this.returnModal = new ReturnCartModal({ root: ctx.modalRoot });
    this.holdModal = new HoldShelfModal({ root: ctx.modalRoot });
    this.juice = isEnabled("juice") ? new JuiceLayer(ctx.screen) : null;

    this.buildScene(app);
    this.refreshHud();
    const briefing = briefingForDay(session.day);
    this.setHint(
      `Day ${this.cfg.day} 시작 · 목표 ${this.cfg.targetTasks}건 · ${briefing.goal} ${briefing.tip}`,
    );

    this.tutorialOpen = maybeShowTutorial(ctx.modalRoot, () => {
      this.tutorialOpen = false;
      this.setHint("카트·서가·데스크로 이동해 업무를 시작하세요. (클릭 또는 E)");
    });
  }

  override update(dt: number): boolean {
    if (this.destroyed) {
      return false;
    }

    if (this.tutorialOpen) {
      this.refreshHud();
      return true;
    }

    if (!this.ended) {
      this.dayState = tick(this.dayState, dt);
      this.dayPhase = phaseAt(this.dayState.elapsedMs, this.cfg.durationSec);
      this.dayState = withPhase(this.dayState, this.dayPhase.phase);
      this.runtime = setIntervalScale(
        this.runtime,
        COMPLAINT_INTERVAL_MULTIPLIER[this.dayPhase.phase],
      );
      this.runtime = spawnPatron(this.runtime, this.dayState.elapsedMs, Math.random);

      const before = this.runtime;
      this.runtime = tickPatronPatience(this.runtime, dt);
      const abandoned = countNewlyAbandoned(before, this.runtime);
      if (abandoned > 0) {
        this.adjustSatisfaction(-PATIENCE_ZERO_PENALTY * abandoned);
        this.recordEvent("complaint_skip", { reason: "patience", count: abandoned });
        this.sfx("fail");
        this.juice?.float(`-${PATIENCE_ZERO_PENALTY} 인내심 소진`, "fail");
        this.setHint("기다리다 지친 이용자가 돌아갔습니다. 만족도가 하락했습니다.");
      }
      this.runtime = pruneLeaving(this.runtime);

      if (this.serving && this.runtime.activeId === null) {
        // 응대 중 인내심 0 → 패널을 닫고, 이미 적용한 이탈 페널티와 중복 차감하지 않는다.
        this.suppressSkipPenalty = true;
        this.complaintModal?.close();
      }

      this.updatePatronVisuals();

      if (this.dayState.status === "ended" || isGoalReached(this.dayState, this.cfg)) {
        this.endDay();
        return true;
      }

      this.pollKeyboard();
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 200) {
      this.hudTimer = 0;
      this.refreshHud();
    }
    return true;
  }

  override onDestroyEvent(app: Application): void {
    this.destroyed = true;
    this.clearDialogueTimer();
    this.ended = true;
    this.serving = false;
    this.returnActive = false;
    this.holdActive = false;
    this.legacyInteractionActive = false;

    this.taskModal?.close();
    this.complaintModal?.close();
    this.returnModal?.close();
    this.holdModal?.close();
    this.taskModal = null;
    this.complaintModal = null;
    this.returnModal = null;
    this.holdModal = null;
    this.juice?.destroy();
    this.juice = null;

    this.avatar?.dispose();
    this.avatar = null;
    input.unbindKey(input.KEY.E);
    for (const shelf of this.shelves) {
      shelf.dispose();
    }
    for (const station of this.stations) {
      station.dispose();
    }
    for (const patron of this.patrons) {
      patron.dispose();
    }
    this.shelves = [];
    this.stations = [];
    this.patrons = [];
    this.patronTags = [];
    this.patronTagLabels = [];
    this.regularSlotNames = [];
    this.regularSlots = [];
    this.currentHint = "";
    this.cartStation = null;
    this.deskStation = null;
    this.labelStation = null;
    this.returnStation = null;
    this.holdStation = null;
    this.hintText = null;
    this.ctx = null;

    app.world.reset();
  }

  private buildScene(app: Application): void {
    const world = app.world;
    world.addChild(new SceneBackground(1280, 720));

    KDC_SHELF_CLASSES.forEach((code, index) => {
      const column = index % 5;
      const row = Math.floor(index / 5);
      const x = 40 + column * 142;
      const y = 180 + row * 150;
      const zone = new BookshelfZone(x, y, 124, 135, code, (mainClass) => {
        this.onShelfClick(mainClass);
      });
      this.shelves.push(zone);
      world.addChild(zone);

      const label = new Text(x + 8, y + 116, {
        font: "sans-serif",
        size: 12,
        fillStyle: "#e2e8f0",
        text: `${code} ${kdcClassNameOf(code)}`,
      });
      label.anchorPoint.set(0, 0);
      world.addChild(label);
    });

    const labelStation = new WorkStation(820, 180, 420, 105, "labelDesk", () => {
      this.onSortDeskClick();
    });
    const deskStation = new WorkStation(820, 310, 420, 110, "desk", () => {
      this.onSearchDeskClick();
    });
    const cartStation = new WorkStation(40, 570, 320, 110, "cart", () => {
      this.onCartClick();
    });
    const returnStation = new WorkStation(420, 570, 170, 110, "returnCart", () => {
      this.onReturnClick();
    });
    const holdStation = new WorkStation(860, 570, 200, 110, "holdShelf", () => {
      this.onHoldClick();
    });
    this.labelStation = labelStation;
    this.deskStation = deskStation;
    this.cartStation = cartStation;
    this.returnStation = returnStation;
    this.holdStation = holdStation;
    this.stations.push(labelStation, deskStation, cartStation, returnStation, holdStation);
    world.addChild(labelStation);
    world.addChild(deskStation);
    world.addChild(cartStation);
    world.addChild(returnStation);
    world.addChild(holdStation);

    const session = sessionStore.get();
    const dailyRegulars = regularsForDay(session.day, 2);
    const baseIndex = Math.max(0, (session.day - 1) % PATRON_TYPES.length);
    for (let index = 0; index < 4; index += 1) {
      const regular = dailyRegulars[index];
      const type = regular
        ? PATRON_TYPES.find((patronType) => patronType.id === regular.patronTypeId)
        : PATRON_TYPES[(baseIndex + index) % PATRON_TYPES.length];
      if (!type) {
        continue;
      }
      const regularName = regular?.name ?? null;
      const label = regularName ? `★ ${regularName}` : PATRON_VISUALS[type.id].label;
      const x = 840 + index * 100;
      const npc = new PatronNpc(x, 450, type.id, () => this.onPatronClick(index));
      if (regularName) {
        npc.setRegular(true);
      }
      this.patrons.push(npc);
      world.addChild(npc);

      const tag = new Text(x + 2, 430, {
        font: "sans-serif",
        size: 12,
        fillStyle: regularName ? "#facc15" : PATRON_VISUALS[type.id].color,
        text: label,
      });
      tag.anchorPoint.set(0, 0);
      this.patronTags.push(tag);
      this.patronTagLabels.push(label);
      this.regularSlotNames.push(regularName);
      this.regularSlots.push(regular ?? null);
      world.addChild(tag);
    }

    this.avatar = new LibrarianAvatar(620, 600);
    world.addChild(this.avatar);
    input.bindKey(input.KEY.E, INTERACT_ACTION);

    this.hintText = new Text(40, 688, {
      font: "sans-serif",
      size: 16,
      fillStyle: "#facc15",
      text: "",
    });
    this.hintText.anchorPoint.set(0, 0);
    world.addChild(this.hintText);
  }

  // ---------- 입력 ----------

  private pollKeyboard(): void {
    const pressed = input.isKeyPressed(INTERACT_ACTION);
    if (pressed && !this.interactPrev) {
      this.handleInteract();
    }
    this.interactPrev = pressed;
  }

  private handleInteract(): void {
    if (
      this.ended ||
      this.legacyInteractionActive ||
      this.sortingActive ||
      this.returnActive ||
      this.holdActive ||
      this.serving
    ) {
      return;
    }
    if (this.carried) {
      // 찾은 책은 서가에 다시 꽂는 것이 아니라 이용자에게 전달하는 것이 목적이다.
      if (this.searchRequest && this.carried.origin === "shelf") {
        const patronIndex = this.patrons.findIndex((patron) => this.nearRect(patron));
        if (patronIndex >= 0) {
          this.deliverSearchResult();
          return;
        }
        const shelf = this.nearestShelf();
        if (shelf) {
          this.setHint(
            "찾은 책은 서가가 아니라 이용자에게 전달하세요. (이용자 클릭 또는 근처에서 E)",
          );
          return;
        }
        this.dropCarried();
        return;
      }
      const shelf = this.nearestShelf();
      if (shelf) {
        this.onShelfClick(shelf.mainClass);
      } else {
        this.dropCarried();
      }
      return;
    }
    if (this.returnStation && this.nearRect(this.returnStation)) {
      this.onReturnClick();
      return;
    }
    if (this.holdStation && this.nearRect(this.holdStation)) {
      this.onHoldClick();
      return;
    }
    if (this.cartStation && this.nearRect(this.cartStation)) {
      this.onCartClick();
      return;
    }
    if (this.labelStation && this.nearRect(this.labelStation)) {
      this.onSortDeskClick();
      return;
    }
    if (this.deskStation && this.nearRect(this.deskStation)) {
      this.onSearchDeskClick();
      return;
    }
    const patronIndex = this.patrons.findIndex((patron) => this.nearRect(patron));
    if (patronIndex >= 0) {
      this.onPatronClick(patronIndex);
      return;
    }
    const shelf = this.nearestShelf();
    if (shelf) {
      this.onShelfClick(shelf.mainClass);
      return;
    }
    this.setHint("가까이 이동한 뒤 상호작용하세요. (카트·서가·데스크·이용자)");
  }

  private nearRect(target: {
    pos: { x: number; y: number };
    width: number;
    height: number;
  }): boolean {
    const avatar = this.avatar;
    if (!avatar) {
      return false;
    }
    const ax = avatar.pos.x + avatar.width / 2;
    const ay = avatar.pos.y + avatar.height / 2;
    const left = target.pos.x - NEAR_PADDING;
    const right = target.pos.x + target.width + NEAR_PADDING;
    const top = target.pos.y - NEAR_PADDING;
    const bottom = target.pos.y + target.height + NEAR_PADDING;
    return ax >= left && ax <= right && ay >= top && ay <= bottom;
  }

  private nearestShelf(): BookshelfZone | null {
    const avatar = this.avatar;
    if (!avatar) {
      return null;
    }
    const ax = avatar.pos.x + avatar.width / 2;
    const ay = avatar.pos.y + avatar.height / 2;
    let best: BookshelfZone | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const shelf of this.shelves) {
      if (!this.nearRect(shelf)) {
        continue;
      }
      const cx = shelf.pos.x + shelf.width / 2;
      const cy = shelf.pos.y + shelf.height / 2;
      const distance = Math.hypot(ax - cx, ay - cy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = shelf;
      }
    }
    return best;
  }

  private requireNear(
    target: { pos: { x: number; y: number }; width: number; height: number },
    label: string,
  ): boolean {
    if (this.nearRect(target)) {
      return true;
    }
    this.setHint(`${label} 가까이 이동한 뒤 다시 시도하세요.`);
    return false;
  }

  // ---------- 업무 진입점 ----------

  private onCartClick(): void {
    if (this.ended) {
      return;
    }
    if (!this.spatialEnabled) {
      void this.startLegacyTask("shelving");
      return;
    }
    if (!this.cartStation || !this.requireNear(this.cartStation, "카트")) {
      return;
    }
    if (this.carried) {
      this.setHint("이미 책을 들고 있습니다. 먼저 배치하거나 내려놓으세요.");
      return;
    }
    const round = createShelvingRound(sessionStore.get().books, Math.random);
    if (!round) {
      this.setHint("장서 데이터가 부족해 서가 배치를 시작할 수 없습니다.");
      return;
    }
    this.carried = { book: round.book, origin: "cart" };
    this.recordEvent("task_start", { kind: "shelving", isbn: round.book.isbn13 });
    this.sfx("pickup");
    this.juice?.zoom();
    this.setHint(
      `'${round.book.bookname}'을(를) 들었습니다. 분류기호 ${round.book.classNo || "000"}에 맞는 서가로 옮기세요.`,
    );
    this.refreshHud();
  }

  private onReturnClick(): void {
    if (this.ended) {
      return;
    }
    if (!this.spatialEnabled) {
      this.setHint("공간 조작 모드에서만 반납 정리를 할 수 있습니다.");
      return;
    }
    if (!this.returnStation || !this.requireNear(this.returnStation, "반납 카트")) {
      return;
    }
    if (this.dayPhase.phase === "peak") {
      this.setHint("피크 시간에는 반납 정리를 할 수 없습니다. 개관 준비·마감에 다시 시도하세요.");
      return;
    }
    if (
      this.returnActive ||
      this.holdActive ||
      this.sortingActive ||
      this.legacyInteractionActive ||
      this.serving
    ) {
      return;
    }
    if (this.carried) {
      this.setHint("든 책을 먼저 정리한 뒤 반납 업무를 시작하세요.");
      return;
    }
    const round = createReturnRound(sessionStore.get().books, Math.random);
    if (!round) {
      this.setHint("반납할 장서가 부족합니다. 정렬하려면 2권 이상의 도서가 필요합니다.");
      return;
    }
    void this.openReturnTask(round);
  }

  private onHoldClick(): void {
    if (this.ended) {
      return;
    }
    if (!this.spatialEnabled) {
      this.setHint("공간 조작 모드에서만 예약 업무를 할 수 있습니다.");
      return;
    }
    if (!this.holdStation || !this.requireNear(this.holdStation, "예약 선반")) {
      return;
    }
    if (this.dayPhase.phase !== "peak") {
      this.setHint("예약 업무는 피크 시간에만 가능합니다. 피크 페이즈에 다시 시도하세요.");
      return;
    }
    if (
      this.returnActive ||
      this.holdActive ||
      this.sortingActive ||
      this.legacyInteractionActive ||
      this.serving
    ) {
      return;
    }
    if (this.carried) {
      this.setHint("든 책을 먼저 정리한 뒤 예약 업무를 시작하세요.");
      return;
    }
    const round = createHoldRound(sessionStore.get().books, Math.random);
    if (!round) {
      this.setHint("예약 후보 장서가 부족합니다. 서명·저자가 있는 도서가 2권 이상 필요합니다.");
      return;
    }
    void this.openHoldTask(round);
  }

  private async openReturnTask(round: ReturnRound): Promise<void> {
    const modal = this.returnModal;
    if (this.ended || this.destroyed || this.returnActive || !modal) {
      return;
    }
    this.returnActive = true;
    this.recordEvent("task_start", { kind: "return", count: round.books.length });
    this.setHint("반납 도서 정리 중… (패널이 열려 있어도 Day 시간은 흐릅니다)");

    let order: string[] | null = null;
    try {
      order = await modal.open(round);
    } catch {
      order = null;
    }
    this.returnActive = false;
    if (this.destroyed || this.ended) {
      return;
    }
    if (!order) {
      this.recordEvent("task_cancel", { kind: "return" });
      this.setHint("반납 정리를 취소했습니다.");
      return;
    }
    const evaluation = evaluateReturn(order, round.expectedOrder);
    this.applyRealisticOutcome("return", evaluation.ok, evaluation.message, RETURN_REWARD);
    if (evaluation.ok) {
      this.returnDone += 1;
    }
    this.refreshHud();
  }

  private async openHoldTask(round: HoldRound): Promise<void> {
    const modal = this.holdModal;
    if (this.ended || this.destroyed || this.holdActive || !modal) {
      return;
    }
    this.holdActive = true;
    this.recordEvent("task_start", { kind: "hold", count: round.candidates.length });
    this.setHint("예약 도서 배치 중… (패널이 열려 있어도 Day 시간은 흐릅니다)");

    let answer: string | null = null;
    try {
      answer = await modal.open(round);
    } catch {
      answer = null;
    }
    this.holdActive = false;
    if (this.destroyed || this.ended) {
      return;
    }
    if (!answer) {
      this.recordEvent("task_cancel", { kind: "hold" });
      this.setHint("예약 업무를 취소했습니다.");
      return;
    }
    const evaluation = evaluateHold(answer, round.targetIsbn13);
    this.applyRealisticOutcome("hold", evaluation.ok, evaluation.message, HOLD_REWARD);
    if (evaluation.ok) {
      this.holdDone += 1;
    }
    this.refreshHud();
  }

  private onSortDeskClick(): void {
    if (this.ended) {
      return;
    }
    if (!this.spatialEnabled) {
      void this.startLegacyTask("callNumber");
      return;
    }
    if (!this.labelStation || !this.requireNear(this.labelStation, "라벨 작업대")) {
      return;
    }
    void this.openSortTask();
  }

  private onSearchDeskClick(): void {
    if (this.ended) {
      return;
    }
    if (!this.spatialEnabled) {
      void this.startLegacyTask("bookSearch");
      return;
    }
    if (!this.deskStation || !this.requireNear(this.deskStation, "안내 데스크")) {
      return;
    }
    if (this.carried) {
      this.setHint("든 책을 먼저 정리한 뒤 요청을 받으세요.");
      return;
    }
    if (this.searchRequest) {
      this.setHint("이미 처리 중인 찾기 요청이 있습니다. 서가에서 책을 찾아 전달하세요.");
      return;
    }
    void this.openSearchTask();
  }

  private async openSearchTask(): Promise<void> {
    if (this.ended || this.destroyed || this.legacyInteractionActive || !this.taskModal) {
      return;
    }
    const round = createSearchRound(sessionStore.get().books, Math.random);
    if (!round) {
      this.setHint("장서 데이터가 부족해 도서 찾아주기를 시작할 수 없습니다.");
      return;
    }
    this.legacyInteractionActive = true;
    this.recordEvent("task_start", { kind: "bookSearch", isbn: round.target.isbn13 });
    this.setHint("이용자 단서를 확인하고 후보 도서 중 정답을 고르세요…");

    let result: TaskResult = { ok: false, choiceId: "" };
    try {
      result = await this.taskModal.open("bookSearch", round);
    } catch {
      result = { ok: false, choiceId: "" };
    }
    if (this.destroyed || this.ended) {
      this.legacyInteractionActive = false;
      return;
    }
    this.legacyInteractionActive = false;

    if (!result.choiceId) {
      this.recordEvent("task_cancel", { kind: "bookSearch" });
      this.setHint("도서 찾아주기를 취소했습니다.");
      return;
    }
    const evaluation = evaluateSearch(result.choiceId, round.target.isbn13);
    if (!evaluation.ok) {
      this.applyTaskOutcome(
        "bookSearch",
        false,
        round.target.isbn13,
        `${evaluation.hint} 정답은 '${round.target.bookname}' (${round.target.authors})입니다.`,
      );
      return;
    }
    this.searchRequest = round;
    const clues = round.clues.map((clue) => `${clue.label}: ${clue.value}`).join(" · ");
    this.sfx("pickup");
    this.juice?.zoom();
    this.setHint(
      `'${round.target.bookname}' 요청을 접수했습니다 — ${clues}. 해당 분류 서가에서 책을 찾아 이용자에게 전달하세요.`,
    );
    this.refreshHud();
  }

  private onShelfClick(mainClass: string): void {
    if (this.ended) {
      return;
    }
    for (const shelf of this.shelves) {
      shelf.setHighlight(shelf.mainClass === mainClass);
    }
    if (!this.spatialEnabled) {
      this.setHint(`서가 ${mainClass} · ${kdcClassNameOf(mainClass)}`);
      return;
    }
    const shelf = this.shelves.find((zone) => zone.mainClass === mainClass);
    if (!shelf) {
      return;
    }
    if (!this.requireNear(shelf, "서가")) {
      return;
    }

    if (this.carried) {
      if (this.carried.origin === "shelf") {
        this.setHint("찾은 책은 이용자에게 전달하세요. (이용자 클릭 또는 근처에서 E)");
        return;
      }
      const evaluation = evaluateShelving(this.carried.book, mainClass);
      const book = this.carried.book;
      this.carried = null;
      if (evaluation.ok) {
        shelf.addPlacedBook(book);
        this.applyTaskOutcome("shelving", true, book.isbn13, evaluation.message);
        this.sfx("place");
      } else {
        this.applyTaskOutcome("shelving", false, book.isbn13, evaluation.message);
      }
      this.refreshHud();
      return;
    }

    if (this.searchRequest) {
      const target = this.searchRequest.target;
      const targetMain = kdcMainClassOf(target.classNo);
      if (targetMain === mainClass) {
        this.carried = { book: target, origin: "shelf" };
        this.sfx("pickup");
        this.juice?.zoom();
        this.setHint(
          `'${target.bookname}'을(를) 찾았습니다. 이용자를 클릭하거나 근처에서 E로 전달하세요.`,
        );
        this.refreshHud();
      } else {
        this.setHint(
          `이 서가에는 요청 도서가 없습니다. 요청 분류는 ${targetMain} ${kdcClassNameOf(targetMain)}입니다.`,
        );
      }
      return;
    }

    this.setHint(`서가 ${mainClass} · ${kdcClassNameOf(mainClass)}`);
  }

  private onPatronClick(index: number): void {
    if (this.ended) {
      return;
    }
    if (this.carried?.origin === "shelf" && this.searchRequest) {
      this.deliverSearchResult();
      return;
    }
    if (this.carried) {
      this.setHint("든 책을 먼저 서가에 배치하거나 내려놓으세요.");
      return;
    }
    if (this.serving) {
      return;
    }
    // 실제 응대(클릭/E→대화·민원) 시점에만 "만난 단골"로 기록한다.
    const seed = this.regularSlots[index];
    if (seed) {
      this.markRegularMet(seed.id);
    }
    const dialogue = this.regularDialogueFor(index);
    const entry = this.runtime.entries[index];
    if (!entry || entry.state !== "waiting") {
      if (dialogue) {
        this.showRegularDialogue(dialogue);
      } else {
        this.setHint("지금 응대할 대기자가 없습니다.");
      }
      return;
    }
    this.runtime = activatePatron(this.runtime, entry.id);
    const active = activeEntry(this.runtime);
    if (active) {
      void this.runComplaint(active, dialogue);
    } else if (dialogue) {
      this.showRegularDialogue(dialogue);
    }
  }

  private dropCarried(): void {
    if (!this.carried) {
      return;
    }
    const wasSearch = this.carried.origin === "shelf";
    if (this.carried.origin === "cart") {
      this.recordEvent("task_cancel", { kind: "shelving", reason: "drop" });
    }
    this.carried = null;
    this.sfx("place");
    this.setHint(
      wasSearch
        ? "찾은 책을 내려놓았습니다. 서가에서 다시 집어 전달할 수 있습니다."
        : "책을 원래 위치에 내려놓았습니다.",
    );
    this.refreshHud();
  }

  // ---------- 정렬 업무 ----------

  private async openSortTask(): Promise<void> {
    if (this.ended || this.sortingActive || !this.taskModal) {
      return;
    }
    const round = createSortRound(sessionStore.get().books, Math.random);
    if (!round) {
      this.setHint("장서 데이터가 부족해 청구기호 정렬을 시작할 수 없습니다.");
      return;
    }
    this.sortingActive = true;
    this.recordEvent("task_start", { kind: "sorting", count: round.books.length });
    this.setHint("청구기호 정렬 중… (패널이 열려 있어도 Day 시간은 흐릅니다)");

    let result: TaskResult = { ok: false, choiceId: "" };
    try {
      result = await this.taskModal.open("sorting", round);
    } catch {
      result = { ok: false, choiceId: "" };
    }
    if (this.destroyed || this.ended) {
      this.sortingActive = false;
      return;
    }
    this.sortingActive = false;
    if (!result.order) {
      this.recordEvent("task_cancel", { kind: "sorting" });
      this.setHint("정렬을 취소했습니다.");
      return;
    }
    const evaluation = evaluateSort(result.order, round.expectedOrder);
    const message = evaluation.ok
      ? `정답! ${round.books.length}권을 청구기호 순으로 정렬했습니다.`
      : `오답! 첫 오류는 ${evaluation.firstMismatchIndex + 1}번째 책입니다. 청구기호를 다시 비교하세요.`;
    this.applyTaskOutcome("sorting", evaluation.ok, round.books[0]?.isbn13 ?? "", message);
  }

  // ---------- 공간 조작 확정 ----------

  private deliverSearchResult(): void {
    const request = this.searchRequest;
    const carried = this.carried;
    if (!request || !carried || carried.book.isbn13 !== request.target.isbn13) {
      this.setHint("요청 도서가 아닙니다. 서가에서 다시 확인하세요.");
      return;
    }
    this.applyTaskOutcome(
      "bookSearch",
      true,
      request.target.isbn13,
      `정답! '${request.target.bookname}'을(를) 이용자에게 전달했습니다.`,
    );
    this.searchRequest = null;
    this.carried = null;
    this.refreshHud();
  }

  private applyTaskOutcome(kind: TaskKind, ok: boolean, bookIsbn13: string, message: string): void {
    const outcome: TaskOutcome = { kind, correct: ok, bookIsbn13 };
    this.dayState = applyOutcome(this.dayState, outcome);
    this.phaseStats = recordPhaseAttempt(
      this.phaseStats,
      phaseAt(this.dayState.elapsedMs, this.cfg.durationSec).phase,
      ok,
    );
    const reward =
      kind === "bookSearch"
        ? TASK_REWARD.bookSearch
        : kind === "sorting"
          ? TASK_REWARD.sorting
          : TASK_REWARD.shelving;
    const delta = ok ? reward : -TASK_PENALTY;
    this.adjustSatisfaction(delta);
    sessionStore.update((session) =>
      withSatisfaction(withOutcome(session, outcome), this.dayState.satisfaction),
    );
    this.recordEvent("task_complete", { kind, ok, isbn: bookIsbn13 });
    this.sfx(ok ? "success" : "fail");
    this.juice?.float(
      `${delta >= 0 ? "+" : ""}${delta} ${ok ? "성공" : "실패"}`,
      ok ? "success" : "fail",
    );
    this.juice?.flash(ok ? "success" : "fail");
    this.setHint(message);
    this.refreshHud();
  }

  private applyRealisticOutcome(
    kind: RealisticTaskKind,
    ok: boolean,
    message: string,
    reward: number,
  ): void {
    this.dayState = applyAttempt(this.dayState, ok);
    this.phaseStats = recordPhaseAttempt(this.phaseStats, this.dayPhase.phase, ok);
    const delta = ok ? reward : -TASK_PENALTY;
    this.adjustSatisfaction(delta);
    sessionStore.update((session) => withSatisfaction(session, this.dayState.satisfaction));
    this.recordEvent("task_complete", { kind, ok });
    this.sfx(ok ? "success" : "fail");
    this.juice?.float(
      `${delta >= 0 ? "+" : ""}${delta} ${ok ? "성공" : "실패"}`,
      ok ? "success" : "fail",
    );
    this.juice?.flash(ok ? "success" : "fail");
    this.setHint(message);
  }

  // ---------- 민원 응대 ----------

  private async runComplaint(
    entry: PatronQueueEntry,
    dialogue: string | null = null,
  ): Promise<void> {
    const modal = this.complaintModal;
    if (!modal || this.serving || this.ended) {
      return;
    }
    this.serving = true;
    this.suppressSkipPenalty = false;
    this.responseDeadline = Date.now() + RESPONSE_LIMIT_MS;
    this.recordEvent("complaint_start", { patron: entry.patronTypeId });
    this.setHint("민원 응대 중… 관찰 단서를 읽고 8초 안에 선택하세요.");

    let result: ComplaintResult = { choiceId: "", skipped: true };
    try {
      result = await modal.show(this.withBookContext(entry.complaint));
    } catch {
      result = { choiceId: "", skipped: true };
    }

    if (this.destroyed || this.ended) {
      this.serving = false;
      return;
    }
    this.serving = false;
    this.responseDeadline = 0;

    const active = activeEntry(this.runtime);
    if (result.choiceId && active) {
      const resolved = resolvePatron(this.runtime, result.choiceId, this.dayState.elapsedMs);
      this.runtime = resolved.runtime;
      if (resolved.result) {
        const delta = resolved.result.satisfactionDelta;
        this.adjustSatisfaction(delta);
        this.dayState = {
          ...this.dayState,
          complaintsHandled: this.dayState.complaintsHandled + 1,
        };
        sessionStore.update((session) => withSatisfaction(session, this.dayState.satisfaction));
        this.recordEvent("complaint_resolve", {
          patron: resolved.result.patronTypeId,
          recommended: resolved.result.isRecommended,
          delta,
        });
        this.sfx(resolved.result.isRecommended ? "success" : "fail");
        this.juice?.float(
          `${delta >= 0 ? "+" : ""}${delta} ${resolved.result.isRecommended ? "좋은 응대" : "아쉬운 응대"}`,
          resolved.result.isRecommended ? "success" : "fail",
        );
        this.setHint(
          `${resolved.result.isRecommended ? "좋은 응대" : "아쉬운 응대"} · 만족도 ${
            delta >= 0 ? "+" : ""
          }${delta}`,
        );
      }
    } else {
      const alreadyLeaving = this.suppressSkipPenalty || active?.state === "leaving";
      this.suppressSkipPenalty = false;
      this.runtime = abandonActivePatron(this.runtime);
      if (!alreadyLeaving) {
        this.adjustSatisfaction(-ABANDON_PENALTY);
        this.recordEvent("complaint_skip", {
          reason: result.skipped ? "timeout-or-close" : "cancel",
        });
        this.sfx("fail");
        this.juice?.float(`-${ABANDON_PENALTY} 응대 건너뜀`, "fail");
        this.setHint("응대를 건너뛰었습니다. 만족도가 하락했습니다.");
      } else {
        this.setHint("응대 중 이용자가 떠났습니다.");
      }
    }
    this.runtime = pruneLeaving(this.runtime);
    this.updatePatronVisuals();
    this.refreshHud();
    if (dialogue) {
      this.showRegularDialogue(dialogue);
    }
  }

  /** 민원 문구의 서지 토큰을 현재 세션 장서 1권으로 채운다. 유효한 책이 없으면 일반 문구로 채운다. */
  private withBookContext(complaint: Complaint): Complaint {
    const books = sessionStore
      .get()
      .books.filter((book) => book.isbn13 && book.bookname && book.classNo);
    if (books.length === 0) {
      return applyComplaintContext(complaint, GENERIC_COMPLAINT_CONTEXT);
    }
    const book = books[Math.floor(Math.random() * books.length)]!;
    return applyComplaintContext(complaint, {
      bookname: book.bookname,
      authors: book.authors,
      className: book.className || kdcClassNameOf(book.kdcMainClass),
      classNo: book.classNo,
      publisher: book.publisher,
    });
  }

  private updatePatronVisuals(): void {
    this.patrons.forEach((npc, index) => {
      const entry = this.runtime.entries[index];
      const tag = this.patronTags[index];
      const regularName = this.regularSlotNames[index] ?? null;
      const label = regularName
        ? `★ ${regularName}`
        : entry
          ? PATRON_VISUALS[entry.patronTypeId].label
          : "";
      if (tag && this.patronTagLabels[index] !== label) {
        tag.setText(label);
        this.patronTagLabels[index] = label;
      }
      if (!entry) {
        npc.setServed(true);
        npc.setPatience(0);
        npc.setBubble(null);
        return;
      }
      npc.setServed(false);
      npc.setType(entry.patronTypeId);
      const ratio = entry.patienceRemainingMs / Math.max(1, entry.patienceMaxMs);
      npc.setPatience(ratio);
      npc.setMood(entry.state === "active" ? "happy" : ratio < 0.3 ? "angry" : "neutral");
      if (entry.state === "active") {
        npc.setBubble("응대 중…");
      } else if (ratio < 0.35) {
        npc.setBubble("빨리요!");
      } else {
        npc.setBubble(null);
      }
    });
  }

  // ---------- 레거시(플래그 off) 업무 ----------

  private async startLegacyTask(kind: TaskKind): Promise<void> {
    if (this.ended || this.destroyed || this.legacyInteractionActive || !this.taskModal) {
      return;
    }
    const books = sessionStore.get().books;

    if (kind === "shelving") {
      const round = createShelvingRound(books, Math.random);
      if (!round) {
        this.setHint("장서 데이터가 부족해 서가 배치를 시작할 수 없습니다.");
        return;
      }
      await this.runLegacyTask(kind, round, (choiceId) => evaluateShelving(round.book, choiceId));
    } else if (kind === "bookSearch") {
      const round = createSearchRound(books, Math.random);
      if (!round) {
        this.setHint("장서 데이터가 부족해 도서 찾아주기를 시작할 수 없습니다.");
        return;
      }
      await this.runLegacyTask(kind, round, (choiceId) => {
        const evaluation = evaluateSearch(choiceId, round.target.isbn13);
        return { ok: evaluation.ok, message: evaluation.hint };
      });
    } else {
      const round = createLabelRound(books, Math.random);
      if (!round) {
        this.setHint("장서 데이터가 부족해 라벨 작업을 시작할 수 없습니다.");
        return;
      }
      await this.runLegacyTask(kind, round, (choiceId) => evaluateLabel(choiceId, round.expected));
    }
  }

  private async runLegacyTask(
    kind: TaskKind,
    payload: ShelvingRound | SearchRound | LabelRound,
    evaluate: (choiceId: string) => TaskEvaluation,
  ): Promise<void> {
    const modal = this.taskModal;
    if (!modal) {
      return;
    }
    this.legacyInteractionActive = true;
    this.setHint("업무 처리 중…");

    let result: TaskResult = { ok: false, choiceId: "" };
    try {
      if (kind === "shelving") {
        result = await modal.open("shelving", payload as ShelvingRound);
      } else if (kind === "bookSearch") {
        result = await modal.open("bookSearch", payload as SearchRound);
      } else {
        result = await modal.open("callNumber", payload as LabelRound);
      }
    } catch {
      result = { ok: false, choiceId: "" };
    }

    if (this.destroyed || this.ended) {
      return;
    }
    this.legacyInteractionActive = false;

    if (!result.choiceId) {
      this.recordEvent("task_cancel", { kind });
      this.setHint("업무를 취소했습니다.");
      return;
    }
    const evaluation = evaluate(result.choiceId);
    const bookIsbn13 =
      kind === "shelving"
        ? (payload as ShelvingRound).book.isbn13
        : kind === "bookSearch"
          ? (payload as SearchRound).target.isbn13
          : (payload as LabelRound).book.isbn13;
    this.applyTaskOutcome(kind, evaluation.ok, bookIsbn13, evaluation.message);
  }

  // ---------- 공통 ----------

  private adjustSatisfaction(delta: number): void {
    const next = Math.min(100, Math.max(0, Math.round(this.dayState.satisfaction + delta)));
    this.dayState = { ...this.dayState, satisfaction: next };
  }

  private endDay(): void {
    if (this.ended || !this.ctx) {
      return;
    }
    this.ended = true;
    this.serving = false;
    this.legacyInteractionActive = false;
    this.sortingActive = false;
    if (this.carried?.origin === "cart") {
      this.recordEvent("task_cancel", { kind: "shelving", reason: "day-end" });
    }
    if (this.searchRequest) {
      this.recordEvent("task_cancel", { kind: "bookSearch", reason: "day-end" });
    }
    if (this.returnActive) {
      this.recordEvent("task_cancel", { kind: "return", reason: "day-end" });
    }
    if (this.holdActive) {
      this.recordEvent("task_cancel", { kind: "hold", reason: "day-end" });
    }
    this.returnActive = false;
    this.holdActive = false;
    this.runtime = abandonActivePatron(this.runtime);
    this.runtime = { ...this.runtime, entries: [] };
    this.carried = null;
    this.searchRequest = null;
    this.taskModal?.close();
    this.complaintModal?.close();
    this.returnModal?.close();
    this.holdModal?.close();

    let summary: DaySummary = {
      ...summarize(this.dayState, this.cfg),
      attemptId: this.dayAttemptId,
      phases: phaseStatsList(this.phaseStats),
      regularsMet: [...this.regularsMetIds],
    };

    const libCode = sessionStore.get().library?.libCode;
    if (libCode) {
      const progress = loadProgress(libCode) ?? createProgress(libCode);
      summary = { ...summary, ...metaDeltasOf(progress, summary) };
      const next = applyMetaOutcome(progress, summary);
      saveProgress(next);
      sessionStore.update((session) =>
        withMeta(withSummary(session, summary), next.reputation, next.budget),
      );
    } else {
      sessionStore.update((session) => withSummary(session, summary));
    }
    this.recordEvent("day_end", {
      completed: summary.completed,
      accuracy: summary.accuracy,
      satisfaction: summary.satisfaction,
      passed: summary.passed,
    });
    this.sfx("dayEnd");
    this.ctx.hud.update(sessionStore.get(), this.dayState, {
      waitingCount: 0,
      maxPatienceRatio: 1,
      carriedTitle: null,
      responseRemainingMs: null,
    });
    state.change(DAY_SUMMARY_STATE, false, this.ctx, summary);
  }

  private refreshHud(): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const entries = this.runtime.entries.filter((entry) => entry.state !== "leaving");
    const maxPatienceRatio =
      entries.length === 0
        ? 1
        : Math.max(
            ...entries.map((entry) => entry.patienceRemainingMs / Math.max(1, entry.patienceMaxMs)),
          );
    ctx.hud.update(sessionStore.get(), this.dayState, {
      waitingCount: waitingCount(this.runtime),
      maxPatienceRatio,
      carriedTitle: this.carried?.book.bookname ?? null,
      responseRemainingMs:
        this.serving && this.responseDeadline > 0
          ? Math.max(0, this.responseDeadline - Date.now())
          : null,
      phase: this.dayPhase,
      returnCount: this.returnDone,
      holdCount: this.holdDone,
    });
  }

  private recordEvent(
    type: Parameters<typeof record>[0]["type"],
    payload?: Record<string, string | number | boolean>,
  ): void {
    record({ type, at: Date.now(), day: this.cfg.day, payload });
  }

  private sfx(key: Parameters<typeof audio.play>[0]): void {
    if (isEnabled("audio")) {
      audio.play(key);
    }
  }

  private setHint(text: string): void {
    this.currentHint = text;
    this.hintText?.setText(text);
  }

  /** 단골 id를 중복 없이 "만난 단골" 목록에 추가한다. */
  private markRegularMet(id: string): void {
    if (!this.regularsMetIds.includes(id)) {
      this.regularsMetIds.push(id);
    }
  }

  /** 저장된 진행에서 단골의 마지막 기억 문구를 읽는다(없으면 null). */
  private savedMemoryFor(seed: RegularSeed): string | null {
    const libCode = sessionStore.get().library?.libCode;
    if (!libCode) {
      return null;
    }
    const memories = loadProgress(libCode)?.regulars[seed.id]?.memory;
    const last = memories && memories.length > 0 ? memories[memories.length - 1] : undefined;
    return last && last.length > 0 ? last : null;
  }

  /** 단골 슬롯이면 저장된 기억 우선, 없으면 이번 Day 기억을 짧은 대화로 만든다. */
  private regularDialogueFor(index: number): string | null {
    const seed = this.regularSlots[index];
    if (!seed) {
      return null;
    }
    const memory = this.savedMemoryFor(seed) ?? memoryForDay(seed, this.cfg.day);
    return memory ? `★${seed.name}: "${memory}"` : null;
  }

  /** 기존 힌트 채널로 4초간 대화를 노출한 뒤 이전 힌트로 복원한다. */
  private showRegularDialogue(text: string): void {
    if (!text) {
      return;
    }
    const previous = this.currentHint;
    this.setHint(text);
    this.clearDialogueTimer();
    this.dialogueTimer = globalThis.setTimeout(() => {
      this.dialogueTimer = null;
      if (this.destroyed || this.currentHint !== text) {
        return;
      }
      this.setHint(previous);
    }, REGULAR_DIALOGUE_MS);
  }

  private clearDialogueTimer(): void {
    if (this.dialogueTimer !== null) {
      globalThis.clearTimeout(this.dialogueTimer);
      this.dialogueTimer = null;
    }
  }
}
