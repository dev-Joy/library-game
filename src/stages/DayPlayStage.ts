/**
 * Day 플레이 스테이지.
 * 공간 조작(집기·이동·배치·정렬·전달) + 민원 대기열/인내심 + 응대 리스크 + 게임 필을 담당한다.
 * Day 타이머는 업무·응대 패널이 열려 있어도 계속 흐른다(튜토리얼 제외).
 */
import {
  Renderable,
  Stage,
  Text,
  input,
  state,
  type Application,
  type Gradient,
  type Renderer,
} from "melonjs";
import type {
  CarriedBook,
  Complaint,
  ComplaintRuntime,
  DayConfig,
  DayPhase,
  DayPhaseState,
  DayState,
  DaySummary,
  HoldRound,
  PatronQueueEntry,
  RealisticTaskKind,
  ReturnRound,
  SlackOffHudState,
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
import { PatrolNpc } from "../entities/PatrolNpc";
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
  SLACK_OFF_MIN_ELAPSED_MS,
  SLACK_OFF_TRIGGER_CHANCE,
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
import {
  SLACK_OFF_PLAY_AREA,
  collectSnacks,
  createSlackOffConfig,
  createSlackOffRound,
  scoreRound,
  shouldStartSlackOff,
  tickSlackOff,
  type SlackOffState,
} from "../minigames/slackOff";
import { isEnabled } from "../services/featureFlags";
import { audio } from "../services/audio";
import { record } from "../services/telemetry";
import { CameraRig } from "../render/CameraRig";
import { WorldFx } from "../render/WorldFx";
import { prefersReducedMotion } from "../render/motion";
import {
  phaseTint,
  setPhase as setAtmospherePhase,
  setReducedMotion,
  vignetteAlpha,
} from "../render/atmosphere";
import { createLabelPanel } from "../render/uiSkin";
import { depthOf } from "../render/projection";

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
  private readonly iso: boolean;
  private phase: DayPhase = "opening";

  constructor(width: number, height: number, iso = false) {
    super(0, 0, width, height);
    this.anchorPoint.set(0, 0);
    this.iso = iso;
  }

  setPhase(phase: DayPhase): void {
    this.phase = phase;
  }

  override draw(renderer: Renderer): void {
    paintAsset(renderer, "floor", this.pos.x, this.pos.y, this.width, this.height);
    if (!this.iso) {
      return;
    }
    // 2.5D 깊이 그리드: 수평선은 아래로 갈수록 간격이 벌어지고, 통로선은 소실점으로 모인다.
    const horizon = 210;
    renderer.save();
    renderer.setGlobalAlpha(this.phase === "closing" ? 0.55 : 0.4);
    renderer.setColor("rgba(56, 189, 248, 0.14)");
    renderer.lineWidth = 1;
    for (let index = 0; index <= 8; index += 1) {
      const ratio = index / 8;
      const y = horizon + ratio * ratio * (this.height - horizon);
      renderer.strokeLine(this.pos.x + 24, y, this.pos.x + this.width - 24, y);
    }
    for (let aisle = -6; aisle <= 6; aisle += 1) {
      renderer.strokeLine(
        this.pos.x + this.width / 2 + aisle * 34,
        horizon,
        this.pos.x + this.width / 2 + aisle * 96,
        this.pos.y + this.height,
      );
    }
    renderer.restore();
  }
}

class AtmosphereOverlay extends Renderable {
  private cachedGradient: Gradient | null = null;
  private gradientPhase: DayPhase | null = null;

  constructor(width: number, height: number) {
    super(0, 0, width, height);
    this.anchorPoint.set(0, 0);
    // 화면 좌표(스크린 공간)로 그려 카메라 이동/줌의 영향을 받지 않게 한다.
    this.floating = true;
  }

  setPhase(phase: DayPhase): void {
    setAtmospherePhase(phase);
    if (this.gradientPhase !== phase) {
      this.gradientPhase = phase;
      this.cachedGradient = null;
    }
  }

  override draw(renderer: Renderer): void {
    renderer.setColor(phaseTint());
    renderer.fillRect(this.pos.x, this.pos.y, this.width, this.height);

    if (!this.cachedGradient) {
      const cx = this.pos.x + this.width / 2;
      const cy = this.pos.y + this.height / 2;
      const vignette = renderer.createRadialGradient(
        cx,
        cy,
        this.height * 0.32,
        cx,
        cy,
        this.height * 0.78,
      );
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(1, `rgba(0, 0, 0, ${vignetteAlpha()})`);
      this.cachedGradient = vignette;
    }
    renderer.setColor(this.cachedGradient);
    renderer.fillRect(this.pos.x, this.pos.y, this.width, this.height);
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
    paintAsset(renderer, this.asset, this.pos.x, this.pos.y, this.width, this.height, {
      iso: isEnabled("iso"),
    });
  }

  dispose(): void {
    input.releasePointerEvent("pointerdown", this);
  }
}

/** 몰래 딴짓 간식(도넛) 토큰: 16×16, 중심 좌표로 배치한다. */
class SnackToken extends Renderable {
  private collected = false;

  constructor(cx: number, cy: number) {
    super(cx - 8, cy - 8, 16, 16);
    this.anchorPoint.set(0, 0);
    this.isKinematic = false;
  }

  setCollected(collected: boolean): void {
    if (this.collected === collected) {
      return;
    }
    this.collected = collected;
    this.isDirty = true;
  }

  override draw(renderer: Renderer): void {
    if (this.collected) {
      return;
    }
    paintAsset(renderer, "snack", this.pos.x, this.pos.y, this.width, this.height, {
      iso: isEnabled("iso"),
    });
  }

  dispose(): void {
    this.collected = true;
  }
}

interface TaskEvaluation {
  ok: boolean;
  message: string;
}

const INTERACT_ACTION = "lib-interact";
const NEAR_PADDING = 40;
/** iso z-레이어: 바닥 < 장면(깊이) < 라벨/힌트 < 분위기 오버레이. */
const FLOOR_DEPTH = -100000;
const LABEL_DEPTH = 5000;
const STATION_LABEL_DEPTH = 5100;
const PATRON_TAG_DEPTH = 5200;
const HINT_DEPTH = 6000;
const OVERLAY_DEPTH = 9000;
/** 신규 리얼리즘 업무 만족도 보상(오답은 기존 TASK_PENALTY 공통). */
const RETURN_REWARD = 2;
const HOLD_REWARD = 3;
/** 단골 짧은 대화(기억 문구) 유지 시간. */
const REGULAR_DIALOGUE_MS = 4_000;
/** 사서 1회성 액션 프레임(pickup/work) 재생 시간. */
const AVATAR_ACTION_MS = 420;
/** 몰래 딴짓 규칙 설정(balance 상수 고정). */
const SLACK_OFF_CONFIG = createSlackOffConfig();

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
  private cameraRig: CameraRig | null = null;
  private worldFx: WorldFx | null = null;
  private atmosphereOverlay: AtmosphereOverlay | null = null;
  private background: SceneBackground | null = null;
  private atmospherePhase: DayPhase | null = null;
  private ending = false;
  private lastFocus: { x: number; y: number } | null = null;
  private slackOff: SlackOffState | null = null;
  private slackOffNpc: PatrolNpc | null = null;
  private slackOffSnacks: SnackToken[] = [];
  private slackOffRolled = false;
  private slackOffHintShown = false;
  private slackOffBonus: { reputation: number; budget: number } | null = null;

  override onResetEvent(app: Application, ...args: unknown[]): void {
    const ctx = args[0] as GameUiContext | undefined;
    if (!ctx) {
      throw new Error("DayPlayStage: GameUiContext가 전달되지 않았습니다.");
    }
    this.ctx = ctx;
    this.destroyed = false;
    this.clearDialogueTimer();
    this.ended = false;
    this.ending = false;
    this.cameraRig = null;
    this.worldFx = null;
    this.atmosphereOverlay = null;
    this.background = null;
    this.atmospherePhase = null;
    this.lastFocus = null;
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
    this.slackOff = null;
    this.slackOffNpc = null;
    this.slackOffSnacks = [];
    this.slackOffRolled = false;
    this.slackOffHintShown = false;
    this.slackOffBonus = null;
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
    // DOM 주스 레이어는 `?juice=0`에서도 유지한다(DOM 폴백). 월드 FX만 플래그로 게이트한다.
    this.juice = new JuiceLayer(ctx.screen);

    this.buildScene(app);
    const reduced = prefersReducedMotion();
    setReducedMotion(reduced);
    this.syncAtmosphere();
    if (isEnabled("camera") && !reduced && this.avatar) {
      this.cameraRig = new CameraRig(this);
      this.cameraRig.attach(this.avatar);
    }
    if (isEnabled("juice") && !reduced) {
      this.worldFx = new WorldFx(app.world);
    }
    if (import.meta.env.DEV) {
      const layers = [
        `camera=${isEnabled("camera") && !reduced ? "on" : "off"}`,
        `sprites=${isEnabled("sprites") ? "on" : "off"}`,
        `iso=${isEnabled("iso") ? "on" : "off"}`,
        `juice=${isEnabled("juice") && !reduced ? "on" : "off"}`,
      ];
      console.info(`[presentation] ${layers.join(" ")}${reduced ? " (reduced-motion)" : ""}`);
    }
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
    this.worldFx?.update(dt);
    // Camera2d 팔로우/포커스/셰이크는 Stage.update에서 갱신된다.
    super.update(dt);

    if (this.tutorialOpen) {
      this.refreshHud();
      return true;
    }

    if (!this.ended) {
      this.dayState = tick(this.dayState, dt);
      this.dayPhase = phaseAt(this.dayState.elapsedMs, this.cfg.durationSec);
      this.syncAtmosphere();
      this.dayState = withPhase(this.dayState, this.dayPhase.phase);
      this.runtime = setIntervalScale(
        this.runtime,
        COMPLAINT_INTERVAL_MULTIPLIER[this.dayPhase.phase],
      );
      const slackOffRunning = this.slackOffActive();
      if (!slackOffRunning) {
        this.runtime = spawnPatron(this.runtime, this.dayState.elapsedMs, Math.random);
      }

      const before = this.runtime;
      if (!slackOffRunning) {
        this.runtime = tickPatronPatience(this.runtime, dt);
      }
      const abandoned = countNewlyAbandoned(before, this.runtime);
      if (abandoned > 0) {
        this.adjustSatisfaction(-PATIENCE_ZERO_PENALTY * abandoned);
        this.recordEvent("complaint_skip", { reason: "patience", count: abandoned });
        this.sfx("fail");
        const point = this.patronFeedbackPoint();
        this.floatAt(point.x, point.y, `-${PATIENCE_ZERO_PENALTY} 인내심 소진`, "fail");
        this.setHint("기다리다 지친 이용자가 돌아갔습니다. 만족도가 하락했습니다.");
      }
      this.runtime = pruneLeaving(this.runtime);

      if (this.serving && this.runtime.activeId === null) {
        // 응대 중 인내심 0 → 패널을 닫고, 이미 적용한 이탈 페널티와 중복 차감하지 않는다.
        this.suppressSkipPenalty = true;
        this.complaintModal?.close();
      }

      this.updatePatronVisuals();

      if (
        isEnabled("minigame") &&
        !this.slackOffRolled &&
        !this.slackOff &&
        this.dayState.elapsedMs >= SLACK_OFF_MIN_ELAPSED_MS &&
        this.canStartSlackOff()
      ) {
        const start = shouldStartSlackOff(
          Math.random,
          this.dayState.elapsedMs,
          this.slackOffRolled,
          SLACK_OFF_TRIGGER_CHANCE,
        );
        // 확률 실패도 재시도하지 않는다(하루 1회 판정).
        this.slackOffRolled = true;
        if (start) {
          this.startSlackOff();
        }
      }
      this.updateSlackOff(dt);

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
    this.abortSlackOff();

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
    this.worldFx?.destroy();
    this.worldFx = null;
    this.cameraRig?.destroy();
    this.cameraRig = null;
    this.atmosphereOverlay = null;
    this.background = null;
    this.atmospherePhase = null;
    this.lastFocus = null;
    this.ending = true;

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
    const iso = isEnabled("iso");
    if (iso) {
      world.sortOn = "y";
    } else if (world.sortOn === "y") {
      world.sortOn = "z";
    }

    const addSceneChild = (child: Renderable, z?: number): void => {
      if (iso && typeof z === "number") {
        world.addChild(child, z);
      } else {
        world.addChild(child);
      }
    };
    const addPanel = (x: number, y: number, w: number, h: number, z: number): void => {
      addSceneChild(createLabelPanel(x, y, w, h), z);
    };
    const addStationLabel = (station: WorkStation, text: string, width: number): void => {
      addPanel(station.pos.x + 8, station.pos.y + 8, width, 24, STATION_LABEL_DEPTH);
      const label = new Text(station.pos.x + 18, station.pos.y + 13, {
        font: "sans-serif",
        size: 12,
        fillStyle: "#e2e8f0",
        text,
      });
      label.anchorPoint.set(0, 0);
      addSceneChild(label, STATION_LABEL_DEPTH + 1);
    };

    const background = new SceneBackground(1280, 720, iso);
    this.background = background;
    addSceneChild(background, FLOOR_DEPTH);

    KDC_SHELF_CLASSES.forEach((code, index) => {
      const column = index % 5;
      const row = Math.floor(index / 5);
      const x = 40 + column * 142;
      const y = 180 + row * 150;
      const zone = new BookshelfZone(x, y, 124, 135, code, (mainClass) => {
        this.onShelfClick(mainClass);
      });
      this.shelves.push(zone);
      addSceneChild(zone, depthOf(zone.pos.y, zone.height));

      addPanel(x + 4, y + 110, 116, 24, LABEL_DEPTH);
      const label = new Text(x + 8, y + 116, {
        font: "sans-serif",
        size: 12,
        fillStyle: "#e2e8f0",
        text: `${code} ${kdcClassNameOf(code)}`,
      });
      label.anchorPoint.set(0, 0);
      addSceneChild(label, LABEL_DEPTH + 1);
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
    for (const station of this.stations) {
      addSceneChild(station, depthOf(station.pos.y, station.height));
    }
    addStationLabel(labelStation, "청구기호 라벨", 138);
    addStationLabel(deskStation, "안내 데스크", 120);
    addStationLabel(cartStation, "서가 배치 카트", 138);
    addStationLabel(returnStation, "반납 카트", 104);
    addStationLabel(holdStation, "예약 선반", 104);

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
      addSceneChild(npc, depthOf(npc.pos.y, npc.height));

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
      addSceneChild(tag, PATRON_TAG_DEPTH);
    }

    const avatar = new LibrarianAvatar(620, 600);
    this.avatar = avatar;
    addSceneChild(avatar, depthOf(avatar.pos.y, avatar.height));
    input.bindKey(input.KEY.E, INTERACT_ACTION);

    addPanel(30, 680, 1010, 32, HINT_DEPTH);
    this.hintText = new Text(40, 688, {
      font: "sans-serif",
      size: 16,
      fillStyle: "#facc15",
      text: "",
    });
    this.hintText.anchorPoint.set(0, 0);
    addSceneChild(this.hintText, HINT_DEPTH + 1);

    // 분위기(색온도/비네트)는 iso 여부와 무관하게 화면 전체에 적용한다.
    const overlay = new AtmosphereOverlay(1280, 720);
    world.addChild(overlay, OVERLAY_DEPTH);
    this.atmosphereOverlay = overlay;
  }

  /** Day 페이즈가 바뀔 때만 대기 분위기(틴트·비네트)를 갱신한다. */
  private syncAtmosphere(): void {
    const phase = this.dayPhase.phase;
    if (this.atmospherePhase === phase) {
      return;
    }
    this.atmospherePhase = phase;
    this.atmosphereOverlay?.setPhase(phase);
    this.background?.setPhase(phase);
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
    if (this.blockSlackOffInteraction()) {
      return;
    }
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
          const patron = this.patrons[patronIndex];
          if (patron) {
            this.setFocus(patron);
          }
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
    if (this.blockSlackOffInteraction()) {
      return;
    }
    if (!this.spatialEnabled) {
      void this.startLegacyTask("shelving");
      return;
    }
    if (!this.cartStation || !this.requireNear(this.cartStation, "카트")) {
      return;
    }
    this.setFocus(this.cartStation);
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
    const from = this.centerOf(this.cartStation);
    const to = this.avatarCenter();
    this.worldFx?.motion("pickup", from.x, from.y, to.x, to.y);
    this.avatar?.playAction("pickup", AVATAR_ACTION_MS);
    this.burstAt(from.x, from.y, "pickup");
    this.setHint(
      `'${round.book.bookname}'을(를) 들었습니다. 분류기호 ${round.book.classNo || "000"}에 맞는 서가로 옮기세요.`,
    );
    this.refreshHud();
  }

  private onReturnClick(): void {
    if (this.ended) {
      return;
    }
    if (this.blockSlackOffInteraction()) {
      return;
    }
    if (!this.spatialEnabled) {
      this.setHint("공간 조작 모드에서만 반납 정리를 할 수 있습니다.");
      return;
    }
    if (!this.returnStation || !this.requireNear(this.returnStation, "반납 카트")) {
      return;
    }
    this.setFocus(this.returnStation);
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
    if (this.blockSlackOffInteraction()) {
      return;
    }
    if (!this.spatialEnabled) {
      this.setHint("공간 조작 모드에서만 예약 업무를 할 수 있습니다.");
      return;
    }
    if (!this.holdStation || !this.requireNear(this.holdStation, "예약 선반")) {
      return;
    }
    this.setFocus(this.holdStation);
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
    if (this.blockSlackOffInteraction()) {
      return;
    }
    if (!this.spatialEnabled) {
      void this.startLegacyTask("callNumber");
      return;
    }
    if (!this.labelStation || !this.requireNear(this.labelStation, "라벨 작업대")) {
      return;
    }
    this.setFocus(this.labelStation);
    void this.openSortTask();
  }

  private onSearchDeskClick(): void {
    if (this.ended) {
      return;
    }
    if (this.blockSlackOffInteraction()) {
      return;
    }
    if (!this.spatialEnabled) {
      void this.startLegacyTask("bookSearch");
      return;
    }
    if (!this.deskStation || !this.requireNear(this.deskStation, "안내 데스크")) {
      return;
    }
    this.setFocus(this.deskStation);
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
    if (this.blockSlackOffInteraction()) {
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
    this.setFocus(shelf);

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
        const from = this.avatarCenter();
        const to = this.centerOf(shelf);
        this.worldFx?.motion("insert", from.x, from.y, to.x, to.y);
        this.avatar?.playAction("work", AVATAR_ACTION_MS);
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
        const from = this.centerOf(shelf);
        const to = this.avatarCenter();
        this.worldFx?.motion("pickup", from.x, from.y, to.x, to.y);
        this.avatar?.playAction("pickup", AVATAR_ACTION_MS);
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
    if (this.blockSlackOffInteraction()) {
      return;
    }
    // 도서 전달/응대 모두 이용자 위치에서 피드백·포커스가 일어나야 한다.
    const npc = this.patrons[index];
    if (npc) {
      this.setFocus(npc);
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
    npc?.playApproach();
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
    const from = this.avatarCenter();
    const to = this.lastFocus ?? from;
    this.worldFx?.motion("approach", from.x, from.y, to.x, to.y);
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
    const point = this.lastFocus ?? this.avatarCenter();
    this.floatAt(
      point.x,
      point.y,
      `${delta >= 0 ? "+" : ""}${delta} ${ok ? "성공" : "실패"}`,
      ok ? "success" : "fail",
    );
    this.burstAt(point.x, point.y, ok ? "success" : "fail");
    this.juice?.flash(ok ? "success" : "fail");
    if (!ok) {
      this.cameraRig?.shake(6, 260);
    }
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
    const point = this.lastFocus ?? this.avatarCenter();
    this.floatAt(
      point.x,
      point.y,
      `${delta >= 0 ? "+" : ""}${delta} ${ok ? "성공" : "실패"}`,
      ok ? "success" : "fail",
    );
    this.burstAt(point.x, point.y, ok ? "success" : "fail");
    this.juice?.flash(ok ? "success" : "fail");
    if (!ok) {
      this.cameraRig?.shake(6, 260);
    }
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
        const point = this.lastFocus ?? this.avatarCenter();
        this.floatAt(
          point.x,
          point.y,
          `${delta >= 0 ? "+" : ""}${delta} ${resolved.result.isRecommended ? "좋은 응대" : "아쉬운 응대"}`,
          resolved.result.isRecommended ? "success" : "fail",
        );
        this.burstAt(point.x, point.y, resolved.result.isRecommended ? "success" : "fail");
        if (!resolved.result.isRecommended) {
          this.cameraRig?.shake(6, 260);
        }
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
        const point = this.patronFeedbackPoint();
        this.floatAt(point.x, point.y, `-${ABANDON_PENALTY} 응대 건너뜀`, "fail");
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

  // ---------- 연출 헬퍼 ----------

  private centerOf(target: { pos: { x: number; y: number }; width: number; height: number }): {
    x: number;
    y: number;
  } {
    return { x: target.pos.x + target.width / 2, y: target.pos.y + target.height / 2 };
  }

  private avatarCenter(): { x: number; y: number } {
    const avatar = this.avatar;
    if (!avatar) {
      return { x: 640, y: 400 };
    }
    return this.centerOf(avatar);
  }

  /** 인내심 소진/이탈 피드백은 가능하면 실제로 떠난 이용자 슬롯에서 띄운다. */
  private patronFeedbackPoint(): { x: number; y: number } {
    const entries = this.runtime.entries;
    for (let index = 0; index < this.patrons.length; index += 1) {
      const entry = entries[index];
      const patron = this.patrons[index];
      if (!entry || !patron) {
        continue;
      }
      if (entry.state === "leaving" || entry.patienceRemainingMs <= 0) {
        return this.centerOf(patron);
      }
    }
    return this.lastFocus ?? this.avatarCenter();
  }

  /** 마지막 상호작용 지점을 기억하고 카메라 포커스 줌을 건다. */
  private setFocus(target: { pos: { x: number; y: number }; width: number; height: number }): void {
    const center = this.centerOf(target);
    this.lastFocus = center;
    this.cameraRig?.focus(center.x, center.y);
  }

  /** 월드 FX가 있으면 월드 좌표에, 없으면 DOM JuiceLayer 폴백으로 띄운다. */
  private floatAt(x: number, y: number, text: string, tone: "success" | "fail" | "info"): void {
    if (this.worldFx) {
      this.worldFx.float(text, tone, x, y - 30);
      return;
    }
    this.juice?.float(text, tone);
  }

  private burstAt(x: number, y: number, kind: "success" | "fail" | "pickup"): void {
    this.worldFx?.burst(kind, x, y);
  }

  // ---------- 몰래 딴짓 ----------

  private slackOffActive(): boolean {
    return this.slackOff?.phase === "active" || this.slackOff?.phase === "chase";
  }

  /** 이벤트 중 업무·민원 진입을 막고, 첫 차단에만 힌트를 띄운다. */
  private blockSlackOffInteraction(): boolean {
    if (!this.slackOffActive()) {
      return false;
    }
    if (!this.slackOffHintShown) {
      this.slackOffHintShown = true;
      this.setHint("몰래 딴짓 중에는 업무를 볼 수 없습니다. 관장을 피해 도넛을 모으세요!");
    }
    return true;
  }

  private canStartSlackOff(): boolean {
    return (
      !this.serving &&
      !this.sortingActive &&
      !this.returnActive &&
      !this.holdActive &&
      !this.legacyInteractionActive &&
      !this.tutorialOpen &&
      this.carried === null &&
      this.searchRequest === null
    );
  }

  private startSlackOff(): void {
    const world = this.ctx?.app.world;
    if (!world) {
      return;
    }
    const round = createSlackOffRound(Math.random, SLACK_OFF_CONFIG, SLACK_OFF_PLAY_AREA);
    this.slackOff = round;
    const iso = isEnabled("iso");
    this.slackOffSnacks = round.snacks.map((snack) => {
      const token = new SnackToken(snack.x, snack.y);
      if (iso) {
        world.addChild(token, depthOf(token.pos.y, token.height));
      } else {
        world.addChild(token);
      }
      return token;
    });
    const npc = new PatrolNpc(round.patrol.x, round.patrol.y);
    npc.setAlert(round.alert);
    this.slackOffNpc = npc;
    if (iso) {
      world.addChild(npc, depthOf(npc.pos.y, npc.height));
    } else {
      world.addChild(npc);
    }
    this.recordEvent("slack_off_start");
    this.sfx("pickup");
    this.setHint(
      "몰래 딴짓! 바닥의 도넛을 모으세요. 관장 시야에 들어가면 쫓아옵니다. (민원 접수 잠시 보류)",
    );
    this.refreshHud();
  }

  private updateSlackOff(dt: number): void {
    const previous = this.slackOff;
    if (!previous) {
      return;
    }
    const player = this.avatarCenter();
    const collected = collectSnacks(previous, player, SLACK_OFF_CONFIG);
    const next = tickSlackOff(collected, dt, player, SLACK_OFF_CONFIG);
    this.slackOff = next;

    next.snacks.forEach((snack, index) => {
      this.slackOffSnacks[index]?.setCollected(snack.collected);
    });
    if (next.collected > previous.collected) {
      this.sfx("pickup");
      this.floatAt(player.x, player.y, `+${next.collected - previous.collected} 도넛`, "success");
    }
    if (previous.alert !== "chasing" && next.alert === "chasing") {
      this.juice?.flash("fail");
      this.setHint("관장이 눈치챘습니다! 시야에서 벗어나세요. (민원 접수 잠시 보류)");
    }
    this.slackOffNpc?.setPose(next.patrol.x, next.patrol.y, next.patrol.facing);
    this.slackOffNpc?.setAlert(next.alert);
    if (next.phase === "ended") {
      this.finishSlackOff(next);
    }
  }

  private finishSlackOff(round: SlackOffState): void {
    const result = scoreRound(round, SLACK_OFF_CONFIG);
    const point = { x: round.patrol.x, y: round.patrol.y };
    if (result.outcome === "fail") {
      this.adjustSatisfaction(-result.satisfactionPenalty);
      sessionStore.update((session) => withSatisfaction(session, this.dayState.satisfaction));
      this.sfx("fail");
      this.juice?.flash("fail");
      this.burstAt(point.x, point.y, "fail");
      this.floatAt(point.x, point.y, `-${result.satisfactionPenalty} 만족도`, "fail");
      this.setHint("관장에게 들켰습니다. 만족도가 하락했지만 하루는 계속됩니다.");
    } else {
      const hasBonus = result.reputationBonus > 0 || result.budgetBonus > 0;
      if (hasBonus) {
        this.slackOffBonus = { reputation: result.reputationBonus, budget: result.budgetBonus };
      }
      this.sfx("success");
      this.burstAt(point.x, point.y, "success");
      this.floatAt(
        point.x,
        point.y,
        hasBonus ? `평판 +${result.reputationBonus} · 예산 +${result.budgetBonus}` : "도넛 0개",
        "success",
      );
      this.setHint(
        hasBonus
          ? `몰래 딴짓 성공! 도넛 ${result.collected}개 · 결산에서 평판·예산 보너스가 반영됩니다.`
          : "몰래 딴짓은 끝났지만 도넛을 하나도 줍지 못했습니다. (보너스 없음)",
      );
    }
    this.recordEvent("slack_off_end", {
      outcome: result.outcome,
      collected: result.collected,
      score: result.score,
      durationMs: Math.round(round.elapsedMs),
    });
    this.clearSlackOffVisuals();
    this.slackOff = null;
    this.refreshHud();
  }

  /** 진행 중 이벤트를 보너스·페널티 없이 정리한다(이중 기록 방지). */
  private abortSlackOff(): void {
    const current = this.slackOff;
    if (!current) {
      return;
    }
    this.recordEvent("slack_off_end", {
      outcome: "aborted",
      collected: current.collected,
      score: current.collected * SLACK_OFF_CONFIG.snackScore,
      durationMs: Math.round(current.elapsedMs),
    });
    this.clearSlackOffVisuals();
    this.slackOff = null;
  }

  private clearSlackOffVisuals(): void {
    const world = this.ctx?.app.world;
    const npc = this.slackOffNpc;
    if (npc) {
      npc.dispose();
      if (world) {
        try {
          // removeChildNow는 기본적으로 자식까지 destroy 한다.
          world.removeChildNow(npc);
        } catch {
          // 이미 제거된 자식은 무시한다.
        }
      }
    }
    this.slackOffNpc = null;
    for (const token of this.slackOffSnacks) {
      token.dispose();
      if (world) {
        try {
          world.removeChildNow(token);
        } catch {
          // 이미 제거된 자식은 무시한다.
        }
      }
    }
    this.slackOffSnacks = [];
  }

  private slackOffHudState(): SlackOffHudState | null {
    const current = this.slackOff;
    if (!current) {
      return null;
    }
    return {
      remainingMs: current.remainingMs,
      collected: current.collected,
      total: current.snacks.length,
      alert: current.alert,
    };
  }

  // ---------- 공통 ----------

  private adjustSatisfaction(delta: number): void {
    const next = Math.min(100, Math.max(0, Math.round(this.dayState.satisfaction + delta)));
    this.dayState = { ...this.dayState, satisfaction: next };
  }

  private endDay(): void {
    if (this.ended || this.ending || !this.ctx) {
      return;
    }
    this.ending = true;
    this.ended = true;
    const ctx = this.ctx;
    this.abortSlackOff();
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
      ...(this.slackOffBonus
        ? {
            bonusReputation: this.slackOffBonus.reputation,
            bonusBudget: this.slackOffBonus.budget,
          }
        : {}),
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
    ctx.hud.update(sessionStore.get(), this.dayState, {
      waitingCount: 0,
      maxPatienceRatio: 1,
      carriedTitle: null,
      responseRemainingMs: null,
      slackOff: null,
    });
    // 결산 데이터를 먼저 확정한 뒤, 카메라가 있으면 페이드 아웃 후 1회 전환한다.
    const finish = (): void => {
      if (this.destroyed) {
        return;
      }
      state.change(DAY_SUMMARY_STATE, false, ctx, summary);
    };
    if (this.cameraRig) {
      void this.cameraRig.fadeOut("#000", 300).then(finish, finish);
    } else {
      finish();
    }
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
      queuePatrons: entries.map((entry) => entry.patronTypeId),
      carriedTitle: this.carried?.book.bookname ?? null,
      responseRemainingMs:
        this.serving && this.responseDeadline > 0
          ? Math.max(0, this.responseDeadline - Date.now())
          : null,
      phase: this.dayPhase,
      returnCount: this.returnDone,
      holdCount: this.holdDone,
      slackOff: this.slackOffHudState(),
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
