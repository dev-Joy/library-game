/**
 * Day 플레이 스테이지: 게임 루프(타이머·민원 스폰), 사서 업무 3종 트리거,
 * HUD 갱신, 모달 열림 동안 시간 정지, Day 종료 시 결산 전환을 담당한다.
 */
import { Renderable, Stage, Text, input, state } from "melonjs";
import type { Application, Renderer } from "melonjs";
import type { Complaint, DayConfig, DayState, TaskKind, TaskOutcome } from "../types/game";
import type { AssetKey } from "../assets/assetRegistry";
import { KDC_SHELF_CLASSES, PATRON_VISUALS, paintAsset } from "../assets/assetRegistry";
import { kdcClassNameOf } from "../data/kdc";
import { PATRON_TYPES } from "../data/patrons";
import { BookshelfZone } from "../entities/BookshelfZone";
import { LibrarianAvatar } from "../entities/LibrarianAvatar";
import { PatronNpc } from "../entities/PatronNpc";
import { HudOverlay } from "../ui/HudOverlay";
import { TaskModal, type TaskResult } from "../ui/TaskModal";
import { ComplaintModal } from "../ui/ComplaintModal";
import {
  sessionStore,
  withOutcome,
  withSatisfaction,
  withSummary,
} from "../state/gameSession";
import {
  applyOutcome,
  createDayState,
  dayConfig,
  isGoalReached,
  summarize,
  tick,
} from "../systems/dayCycleSystem";
import type { ComplaintQueue, QueuedComplaint } from "../systems/complaintSystem";
import {
  GENERIC_COMPLAINT_CONTEXT,
  activateNext,
  applyComplaintContext,
  createComplaintQueue,
  dismissComplaint,
  maybeSpawn,
  resolveComplaint,
} from "../systems/complaintSystem";
import { createShelvingRound, evaluateShelving } from "../tasks/shelvingTask";
import type { ShelvingRound } from "../tasks/shelvingTask";
import { createSearchRound, evaluateSearch } from "../tasks/bookSearchTask";
import type { SearchRound } from "../tasks/bookSearchTask";
import { createLabelRound, evaluateLabel } from "../tasks/callNumberLabelTask";
import type { LabelRound } from "../tasks/callNumberLabelTask";

export const DAY_SUMMARY_STATE = state.USER + 1;

export interface GameUiContext {
  app: Application;
  hud: HudOverlay;
  modalRoot: HTMLElement;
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

export class DayPlayStage extends Stage {
  private ctx: GameUiContext | null = null;
  private cfg: DayConfig = dayConfig(1);
  private dayState: DayState = createDayState(this.cfg);
  private queue!: ComplaintQueue;
  private taskModal: TaskModal | null = null;
  private complaintModal: ComplaintModal | null = null;
  private avatar: LibrarianAvatar | null = null;
  private hintText: Text | null = null;
  private shelves: BookshelfZone[] = [];
  private stations: WorkStation[] = [];
  private patrons: PatronNpc[] = [];
  private hudTimer = 0;
  private ended = false;
  private destroyed = false;
  private interactionActive = false;

  override onResetEvent(app: Application, ...args: unknown[]): void {
    const ctx = args[0] as GameUiContext | undefined;
    if (!ctx) {
      throw new Error("DayPlayStage: GameUiContext가 전달되지 않았습니다.");
    }
    this.ctx = ctx;
    this.ended = false;
    this.destroyed = false;
    this.interactionActive = false;
    this.hudTimer = 0;

    app.world.reset();
    app.world.backgroundColor.parseCSS("#0b1120");

    const session = sessionStore.get();
    this.cfg = dayConfig(session.day);
    this.dayState = createDayState(this.cfg);
    this.queue = createComplaintQueue(this.cfg, Math.random);
    this.taskModal = new TaskModal({ root: ctx.modalRoot });
    this.complaintModal = new ComplaintModal({ root: ctx.modalRoot });

    this.buildScene(app);
    this.refreshHud();
    this.setHint(
      `Day ${this.cfg.day} 시작 · 목표 ${this.cfg.targetTasks}건 · 제한 ${this.cfg.durationSec}초`,
    );
  }

  override update(dt: number): boolean {
    if (this.destroyed) {
      return false;
    }

    if (!this.interactionActive && !this.ended) {
      this.dayState = tick(this.dayState, dt);
      this.queue = maybeSpawn(this.queue, this.dayState.elapsedMs, Math.random);

      if (this.dayState.status === "ended" || isGoalReached(this.dayState, this.cfg)) {
        this.endDay();
        return true;
      }

      if (this.queue.active === null && this.queue.pending.length > 0) {
        this.queue = activateNext(this.queue);
        const active = this.queue.active;
        if (active) {
          void this.runComplaint(active);
        }
      }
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
    this.ended = true;
    this.interactionActive = false;

    this.taskModal?.close();
    this.complaintModal?.close();
    this.taskModal = null;
    this.complaintModal = null;

    this.avatar?.dispose();
    this.avatar = null;
    for (const shelf of this.shelves) {
      shelf.dispose();
    }
    for (const station of this.stations) {
      station.dispose();
    }
    this.shelves = [];
    this.stations = [];
    this.patrons = [];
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
      void this.startTask("callNumber");
    });
    const deskStation = new WorkStation(820, 310, 420, 110, "desk", () => {
      void this.startTask("bookSearch");
    });
    const cartStation = new WorkStation(40, 570, 320, 110, "cart", () => {
      void this.startTask("shelving");
    });
    this.stations.push(labelStation, deskStation, cartStation);
    world.addChild(labelStation);
    world.addChild(deskStation);
    world.addChild(cartStation);

    const baseIndex = Math.max(0, (sessionStore.get().day - 1) % PATRON_TYPES.length);
    for (let index = 0; index < 3; index += 1) {
      const type = PATRON_TYPES[(baseIndex + index) % PATRON_TYPES.length];
      if (!type) {
        continue;
      }
      const x = 860 + index * 120;
      const npc = new PatronNpc(x, 450, type.id);
      this.patrons.push(npc);
      world.addChild(npc);

      const tag = new Text(x + 2, 430, {
        font: "sans-serif",
        size: 12,
        fillStyle: PATRON_VISUALS[type.id].color,
        text: PATRON_VISUALS[type.id].label,
      });
      tag.anchorPoint.set(0, 0);
      world.addChild(tag);
    }

    this.avatar = new LibrarianAvatar(620, 600);
    world.addChild(this.avatar);

    this.hintText = new Text(40, 688, {
      font: "sans-serif",
      size: 16,
      fillStyle: "#facc15",
      text: "",
    });
    this.hintText.anchorPoint.set(0, 0);
    world.addChild(this.hintText);
  }

  private onShelfClick(mainClass: string): void {
    for (const shelf of this.shelves) {
      shelf.setHighlight(shelf.mainClass === mainClass);
    }
    this.setHint(`서가 ${mainClass} · ${kdcClassNameOf(mainClass)}`);
  }

  private async startTask(kind: TaskKind): Promise<void> {
    if (this.ended || this.destroyed || this.interactionActive || !this.taskModal) {
      return;
    }
    const books = sessionStore.get().books;

    if (kind === "shelving") {
      const round = createShelvingRound(books, Math.random);
      if (!round) {
        this.setHint("장서 데이터가 부족해 서가 배치를 시작할 수 없습니다.");
        return;
      }
      await this.runTask(kind, round, round.book.isbn13, (choiceId) =>
        evaluateShelving(round.book, choiceId),
      );
    } else if (kind === "bookSearch") {
      const round = createSearchRound(books, Math.random);
      if (!round) {
        this.setHint("장서 데이터가 부족해 도서 찾아주기를 시작할 수 없습니다.");
        return;
      }
      await this.runTask(kind, round, round.target.isbn13, (choiceId) => {
        const evaluation = evaluateSearch(choiceId, round.target.isbn13);
        return { ok: evaluation.ok, message: evaluation.hint };
      });
    } else {
      const round = createLabelRound(books, Math.random);
      if (!round) {
        this.setHint("장서 데이터가 부족해 라벨 작업을 시작할 수 없습니다.");
        return;
      }
      await this.runTask(kind, round, round.book.isbn13, (choiceId) =>
        evaluateLabel(choiceId, round.expected),
      );
    }
  }

  private async runTask(
    kind: TaskKind,
    payload: ShelvingRound | SearchRound | LabelRound,
    bookIsbn13: string,
    evaluate: (choiceId: string) => TaskEvaluation,
  ): Promise<void> {
    const modal = this.taskModal;
    if (!modal) {
      return;
    }
    this.interactionActive = true;
    this.avatar?.setFrozen(true);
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
    this.interactionActive = false;
    this.avatar?.setFrozen(false);

    if (!result.choiceId) {
      this.setHint("업무를 취소했습니다.");
      return;
    }

    const evaluation = evaluate(result.choiceId);
    const outcome: TaskOutcome = { kind, correct: evaluation.ok, bookIsbn13 };
    this.dayState = applyOutcome(this.dayState, outcome);
    this.adjustSatisfaction(evaluation.ok ? (kind === "bookSearch" ? 3 : 2) : -3);
    sessionStore.update((session) =>
      withSatisfaction(withOutcome(session, outcome), this.dayState.satisfaction),
    );
    this.setHint(evaluation.message);
    this.refreshHud();
  }

  private async runComplaint(queued: QueuedComplaint): Promise<void> {
    const modal = this.complaintModal;
    if (!modal) {
      return;
    }
    this.interactionActive = true;
    this.avatar?.setFrozen(true);
    this.setHint("민원 응대 중…");

    let choiceId = "";
    try {
      const result = await modal.show(this.withBookContext(queued.complaint));
      choiceId = result.choiceId;
    } catch {
      choiceId = "";
    }

    if (this.destroyed || this.ended) {
      return;
    }
    this.interactionActive = false;
    this.avatar?.setFrozen(false);

    if (choiceId) {
      const resolved = resolveComplaint(this.queue, choiceId);
      this.queue = resolved.queue;
      if (resolved.result) {
        this.adjustSatisfaction(resolved.result.satisfactionDelta);
        this.dayState = {
          ...this.dayState,
          complaintsHandled: this.dayState.complaintsHandled + 1,
        };
        sessionStore.update((session) =>
          withSatisfaction(session, this.dayState.satisfaction),
        );
        const delta = resolved.result.satisfactionDelta;
        this.setHint(
          `${resolved.result.isRecommended ? "좋은 응대" : "아쉬운 응대"} · 만족도 ${
            delta >= 0 ? "+" : ""
          }${delta}`,
        );
        this.markPatronServed(queued.complaint.patronTypeId);
      }
    } else {
      this.queue = dismissComplaint(this.queue);
      this.setHint("민원 응대를 건너뛰었습니다.");
    }
    this.refreshHud();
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

  private markPatronServed(typeId: QueuedComplaint["complaint"]["patronTypeId"]): void {
    const npc = this.patrons.find((patron) => patron.typeId === typeId && !patron.isServed);
    npc?.setServed(true);
  }

  private adjustSatisfaction(delta: number): void {
    const next = Math.min(100, Math.max(0, Math.round(this.dayState.satisfaction + delta)));
    this.dayState = { ...this.dayState, satisfaction: next };
  }

  private endDay(): void {
    if (this.ended || !this.ctx) {
      return;
    }
    this.ended = true;
    this.interactionActive = false;
    this.avatar?.setFrozen(true);
    this.taskModal?.close();
    this.complaintModal?.close();

    const summary = summarize(this.dayState, this.cfg);
    sessionStore.update((session) => withSummary(session, summary));
    this.ctx.hud.update(sessionStore.get(), this.dayState);
    state.change(DAY_SUMMARY_STATE, false, this.ctx, summary);
  }

  private refreshHud(): void {
    this.ctx?.hud.update(sessionStore.get(), this.dayState);
  }

  private setHint(text: string): void {
    this.hintText?.setText(text);
  }
}
