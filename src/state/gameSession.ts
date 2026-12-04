/** 게임 세션 상태 스토어 (순수 모듈, melonJS/DOM 미사용). */
import type { BookRecord, LibraryInfo } from "../types/library";
import type {
  DaySummary,
  GameBookSource,
  GameSession,
  LibraryProgress,
  SessionRegion,
  TaskOutcome,
} from "../types/game";
import { DEFAULT_BUDGET, DEFAULT_REPUTATION } from "../systems/progressStore";

export function createGameSession(): GameSession {
  return {
    library: null,
    books: [],
    bookSource: "holdings",
    day: 1,
    satisfaction: 100,
    reputation: DEFAULT_REPUTATION,
    budget: DEFAULT_BUDGET,
    outcomes: [],
    history: [],
  };
}

export function withLibrary(
  session: GameSession,
  library: LibraryInfo,
  books: BookRecord[],
  source: GameBookSource = "holdings",
  region?: SessionRegion,
): GameSession {
  const next: GameSession = {
    ...session,
    library,
    books: [...books],
    bookSource: source,
    outcomes: [],
  };
  if (region) {
    next.regionCode = region.code;
    next.regionName = region.name;
    next.dtlRegionName = region.dtlRegionName;
  }
  return next;
}

export function withDay(session: GameSession, day: number): GameSession {
  return { ...session, day: Math.max(1, Math.floor(day)) };
}

export function withOutcome(session: GameSession, outcome: TaskOutcome): GameSession {
  return { ...session, outcomes: [...session.outcomes, outcome] };
}

export function withSatisfaction(session: GameSession, value: number): GameSession {
  return { ...session, satisfaction: Math.min(100, Math.max(0, Math.round(value))) };
}

export function withSummary(session: GameSession, summary: DaySummary): GameSession {
  return {
    ...session,
    history: [...session.history, summary],
    satisfaction: summary.satisfaction,
  };
}

/** 평판(0~100)·예산(>=0)을 클램프해 세션에 반영한다. */
export function withMeta(session: GameSession, reputation: number, budget: number): GameSession {
  return {
    ...session,
    reputation: Math.min(100, Math.max(0, Math.round(reputation))),
    budget: Math.max(0, Math.round(budget)),
  };
}

/** 저장된 도서관 진행을 세션에 복원한다(도서관·장서·업무 결과는 유지). */
export function applyProgress(session: GameSession, progress: LibraryProgress): GameSession {
  return {
    ...session,
    day: Math.max(1, Math.floor(progress.day)),
    satisfaction: Math.min(100, Math.max(0, Math.round(progress.satisfaction))),
    reputation: progress.reputation,
    budget: progress.budget,
    history: [...progress.history],
  };
}

type Listener = (session: GameSession) => void;

let current = createGameSession();
const listeners = new Set<Listener>();

export const sessionStore = {
  get(): GameSession {
    return current;
  },
  set(next: GameSession): void {
    current = next;
    for (const listener of listeners) {
      listener(current);
    }
  },
  update(updater: (session: GameSession) => GameSession): void {
    sessionStore.set(updater(current));
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  reset(): void {
    sessionStore.set(createGameSession());
  },
};
