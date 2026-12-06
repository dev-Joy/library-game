/** 도서관별 진행 저장(localStorage) 순수 로직. storage 미가용 시 메모리 폴백. */
import { meetRegulars } from "../data/regulars";
import type { DaySummary, LibraryProgress } from "../types/game";

export const PROGRESS_STORAGE_KEY = "library-game.progress.v1";
export const PROGRESS_VERSION = 1;
export const DEFAULT_REPUTATION = 50;
export const DEFAULT_BUDGET = 500;
export const REPUTATION_PASS_DELTA = 3;
export const REPUTATION_FAIL_DELTA = -5;
export const BUDGET_PASS_BASE = 100;
export const BUDGET_PER_COMPLETED = 10;
export const BUDGET_FAIL_BASE = 30;
export const PROGRESS_HISTORY_MAX = 60;

const PROBE_KEY = "library-game.progress.probe";

export type ProgressStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface StoredFile {
  version: unknown;
  libraries: Record<string, unknown>;
}

/** undefined = 주입 안 됨(globalThis probe), null = 강제 메모리 폴백. */
let storageOverride: ProgressStorage | null | undefined;
let warnedStorageFailure = false;
/** storage 비활성·quota·손상 시에도 진행을 유지하는 모듈 레벨 메모리 캐시. */
const memoryCache = new Map<string, LibraryProgress>();

export function setProgressStorageForTest(storage: ProgressStorage | null): void {
  storageOverride = storage;
  memoryCache.clear();
}

export function resetProgressStorageForTest(): void {
  storageOverride = undefined;
  memoryCache.clear();
}

function resolveStorage(): ProgressStorage | null {
  if (storageOverride !== undefined) {
    return storageOverride;
  }
  try {
    const candidate = (globalThis as { localStorage?: Storage }).localStorage;
    if (!candidate) {
      return null;
    }
    candidate.setItem(PROBE_KEY, "1");
    candidate.removeItem(PROBE_KEY);
    return candidate;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function warnStorageFailure(): void {
  if (warnedStorageFailure) {
    return;
  }
  warnedStorageFailure = true;
  console.warn("[progressStore] 진행 저장에 실패했습니다. 메모리 상태로 계속 진행합니다.");
}

/** 저장 파일을 읽되, 없음/손상 시 빈 파일로 폴백한다(쓰기 경로 공용). */
function readFile(storage: ProgressStorage): StoredFile {
  try {
    const raw = storage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) {
      return { version: PROGRESS_VERSION, libraries: {} };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return { version: undefined, libraries: {} };
    }
    return {
      version: parsed.version,
      libraries: isRecord(parsed.libraries) ? parsed.libraries : {},
    };
  } catch {
    return { version: undefined, libraries: {} };
  }
}

function isLibraryProgress(value: unknown, libCode: string): value is LibraryProgress {
  if (!isRecord(value)) {
    return false;
  }
  if (value.version !== PROGRESS_VERSION || value.libCode !== libCode) {
    return false;
  }
  if (!isFiniteNumber(value.day) || value.day < 1) {
    return false;
  }
  if (
    !isFiniteNumber(value.satisfaction) ||
    !isFiniteNumber(value.reputation) ||
    !isFiniteNumber(value.budget)
  ) {
    return false;
  }
  return isRecord(value.regulars) && Array.isArray(value.history);
}

export function createProgress(libCode: string): LibraryProgress {
  return {
    version: PROGRESS_VERSION,
    libCode,
    day: 1,
    satisfaction: 100,
    reputation: DEFAULT_REPUTATION,
    budget: DEFAULT_BUDGET,
    regulars: {},
    history: [],
  };
}

export function loadProgress(libCode: string): LibraryProgress | null {
  const cached = memoryCache.get(libCode) ?? null;
  const storage = resolveStorage();
  if (!storage) {
    return cached;
  }
  const file = readFile(storage);
  if (file.version !== PROGRESS_VERSION) {
    return cached;
  }
  const entry = file.libraries[libCode];
  if (!isLibraryProgress(entry, libCode)) {
    return cached;
  }
  memoryCache.set(libCode, entry);
  return entry;
}

export function saveProgress(progress: LibraryProgress): void {
  const history =
    progress.history.length > PROGRESS_HISTORY_MAX
      ? progress.history.slice(-PROGRESS_HISTORY_MAX)
      : progress.history;
  const stored: LibraryProgress = { ...progress, history };
  // 스토리지 시도 전에 항상 캐시를 갱신해, 비활성·quota 환경에서도 다음 Day가 이어진다.
  memoryCache.set(progress.libCode, stored);

  const storage = resolveStorage();
  if (!storage) {
    return;
  }
  try {
    const file = readFile(storage);
    // 캐시를 병합 기준으로 사용해 다른 도서관 진행이 유실되지 않게 한다(캐시 우선).
    const libraries: Record<string, unknown> = { ...file.libraries };
    for (const [libCode, cached] of memoryCache) {
      libraries[libCode] = cached;
    }
    libraries[progress.libCode] = stored;
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: PROGRESS_VERSION, libraries }));
  } catch {
    warnStorageFailure();
  }
}

export function clearProgress(libCode: string): void {
  memoryCache.delete(libCode);
  const storage = resolveStorage();
  if (!storage) {
    return;
  }
  try {
    const file = readFile(storage);
    if (!(libCode in file.libraries)) {
      return;
    }
    const libraries = { ...file.libraries };
    delete libraries[libCode];
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: PROGRESS_VERSION, libraries }));
  } catch {
    warnStorageFailure();
  }
}

function clampReputation(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function clampBudget(value: number): number {
  return Math.max(0, Math.round(value));
}

function clampSatisfaction(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** 클램프가 반영된 실제 평판·예산 증감을 계산한다. */
export function metaDeltasOf(
  progress: LibraryProgress,
  summary: DaySummary,
): { reputationDelta: number; budgetDelta: number } {
  const bonusReputation = summary.bonusReputation ?? 0;
  const bonusBudget = summary.bonusBudget ?? 0;
  const reputationBase = clampReputation(progress.reputation);
  const reputationDelta =
    clampReputation(
      progress.reputation +
        (summary.passed ? REPUTATION_PASS_DELTA : REPUTATION_FAIL_DELTA) +
        bonusReputation,
    ) - reputationBase;
  const budgetGain =
    (summary.passed
      ? BUDGET_PASS_BASE + Math.max(0, summary.completed) * BUDGET_PER_COMPLETED
      : BUDGET_FAIL_BASE) + bonusBudget;
  const budgetDelta = clampBudget(progress.budget + budgetGain) - clampBudget(progress.budget);
  return { reputationDelta, budgetDelta };
}

function isSameSummary(a: DaySummary, b: DaySummary): boolean {
  if (a.attemptId !== undefined || b.attemptId !== undefined) {
    // attemptId가 있으면 우선 비교한다 — 동일 시도 재적용만 멱등 처리하고, 재도전은 새 시도다.
    return a.attemptId !== undefined && a.attemptId === b.attemptId;
  }
  return (
    a.day === b.day &&
    a.completed === b.completed &&
    a.passed === b.passed &&
    a.satisfaction === b.satisfaction
  );
}

/** Day 결산을 진행에 반영한다(동일 결산 재적용은 멱등). */
export function applyMetaOutcome(progress: LibraryProgress, summary: DaySummary): LibraryProgress {
  const last = progress.history[progress.history.length - 1];
  if (last && isSameSummary(last, summary)) {
    return progress;
  }
  const { reputationDelta, budgetDelta } = metaDeltasOf(progress, summary);
  const history = [...progress.history, summary].slice(-PROGRESS_HISTORY_MAX);
  return {
    ...progress,
    day: summary.passed ? summary.day + 1 : summary.day,
    satisfaction: clampSatisfaction(summary.satisfaction),
    reputation: clampReputation(progress.reputation + reputationDelta),
    budget: clampBudget(progress.budget + budgetDelta),
    regulars: meetRegulars(progress.regulars, summary.regularsMet ?? [], summary.day),
    history,
  };
}
