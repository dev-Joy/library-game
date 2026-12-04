/**
 * 게임 부트스트랩: melonJS Application 초기화 → 도서관 선택 → Day 플레이/결산 스테이지 연결.
 */
import "./ui/styles.css";
import { Application, state } from "melonjs";
import { LibrarySelectorModal } from "./ui/LibrarySelectorModal";
import { HudOverlay } from "./ui/HudOverlay";
import { el } from "./ui/dom";
import { applyProgress, sessionStore, withLibrary } from "./state/gameSession";
import { createProgress, loadProgress } from "./systems/progressStore";
import { DAY_SUMMARY_STATE, DayPlayStage, type GameUiContext } from "./stages/DayPlayStage";
import { DaySummaryStage } from "./stages/DaySummaryStage";
import { audio } from "./services/audio";
import { record } from "./services/telemetry";
import { isEnabled } from "./services/featureFlags";
import { installSpritePainter } from "./assets/spritePainter";

function bootOverlay(title: string, message: string): HTMLDivElement {
  return el("div", { className: "boot-overlay" }, [
    el("div", { className: "boot-card" }, [
      el("h1", { className: "boot-title", text: title }),
      el("p", { className: "boot-text", text: message }),
    ]),
  ]);
}

async function bootstrap(): Promise<void> {
  const screen = document.getElementById("screen");
  const hudRoot = document.getElementById("hud-root");
  const modalRoot = document.getElementById("modal-root");
  if (!screen || !hudRoot || !modalRoot) {
    throw new Error("필수 DOM 요소(#screen, #hud-root, #modal-root)를 찾지 못했습니다.");
  }

  const boot = bootOverlay("사서 업무 체험", "게임을 준비하는 중입니다…");
  modalRoot.append(boot);

  const app = new Application(1280, 720, {
    parent: "screen",
    scale: "auto",
    scaleMethod: "fit",
  });
  await app.init();
  app.world.backgroundColor.parseCSS("#0b1120");

  // 스프라이트 페인터는 실패해도 코드 도형 페인터로 조용히 폴백한다.
  if (isEnabled("sprites")) {
    try {
      await installSpritePainter();
    } catch {
      // 부트스트랩 실패는 게임 진행을 막지 않는다.
    }
  }

  const hud = new HudOverlay();
  hud.mount(hudRoot, {
    variant: isEnabled("uiV2") ? "corners" : "legacy",
    onToggleMute: (muted) => audio.setMuted(muted),
  });
  hud.setMuted(audio.isMuted());
  hud.update(sessionStore.get());

  // 첫 사용자 제스처에서 오디오 자동재생 정책을 해제한다.
  window.addEventListener(
    "pointerdown",
    () => {
      audio.unlock();
    },
    { once: true },
  );

  record({ type: "session_start", at: Date.now(), day: sessionStore.get().day });

  const ctx: GameUiContext = {
    app,
    hud,
    modalRoot,
    screen,
    selectLibrary: async () => {},
  };

  const selector = new LibrarySelectorModal({
    root: modalRoot,
    onSelected: (selection) => {
      const libCode = selection.library.libCode;
      sessionStore.update((current) =>
        applyProgress(
          withLibrary(current, selection.library, selection.books, selection.source, {
            code: selection.region.code,
            name: selection.region.name,
            dtlRegionName: selection.district?.name,
          }),
          loadProgress(libCode) ?? createProgress(libCode),
        ),
      );
      state.change(state.USER, false, ctx);
    },
  });
  ctx.selectLibrary = () => selector.open();

  state.set(state.USER, new DayPlayStage());
  state.set(DAY_SUMMARY_STATE, new DaySummaryStage());

  boot.remove();
  await selector.open();

  if (!sessionStore.get().library) {
    const startCard = el("div", { className: "boot-overlay" }, [
      el("div", { className: "boot-card" }, [
        el("h1", { className: "boot-title", text: "사서 업무 체험" }),
        el("p", {
          className: "boot-text",
          text: "도서관을 선택하면 실제 소장 장서 데이터로 게임이 시작됩니다.",
        }),
        el("button", {
          className: "button-primary",
          text: "도서관 선택",
          attrs: { type: "button" },
          onClick: () => {
            startCard.remove();
            void selector.open();
          },
        }),
      ]),
    ]);
    modalRoot.append(startCard);
  }
}

try {
  await bootstrap();
} catch (error) {
  const message = error instanceof Error ? error.message : "알 수 없는 오류";
  const root = document.getElementById("modal-root");
  if (root) {
    root.replaceChildren(
      el("div", { className: "boot-overlay" }, [
        el("div", { className: "boot-card" }, [
          el("h1", { className: "boot-title", text: "게임을 시작하지 못했습니다" }),
          el("p", { className: "boot-text", text: message }),
          el("button", {
            className: "button-primary",
            text: "다시 시도",
            attrs: { type: "button" },
            onClick: () => window.location.reload(),
          }),
        ]),
      ]),
    );
  }
  console.error("게임 초기화 실패:", message);
}
