/** 게임 도메인 타입 (사서 업무 · Day 루프 · 민원 시스템). */
import type { BookRecord, LibraryInfo } from "./library";

export type PatronTypeId =
  | "expert"
  | "indecisive"
  | "impatient"
  | "nitpicker"
  | "arrogant"
  | "cheerful"
  | "gentle"
  | "skeptical"
  | "demanding"
  | "with_child";

export interface CallNumber {
  kdcCode: string;
  authorMark: string;
  fullLabel: string;
}

export interface ComplaintChoice {
  id: string;
  text: string;
  isRecommended: boolean;
  satisfactionDelta: number;
  feedback: string;
  /** 응대 후 다른 대기자 인내심 변화(ms). 미지정 시 satisfactionDelta에서 파생한다. */
  patienceDeltaMs?: number;
}

export interface Complaint {
  id: string;
  patronTypeId: PatronTypeId;
  situation: string;
  choices: ComplaintChoice[];
}

export interface DayConfig {
  day: number;
  durationSec: number;
  targetTasks: number;
  complaintIntervalSec: [number, number];
}

export type TaskKind = "shelving" | "bookSearch" | "callNumber" | "sorting";

/** 공간 조작 업무 종류(청구기호 라벨은 정렬 업무로 대체). */
export type SpatialTaskKind = "shelving" | "sorting" | "bookSearch";

/** 사서가 현재 들고 있는 책. origin은 놓쳤을 때 되돌릴 위치다. */
export interface CarriedBook {
  book: BookRecord;
  origin: "cart" | "shelf" | "desk";
}

export interface TaskOutcome {
  kind: TaskKind;
  correct: boolean;
  bookIsbn13: string;
}

export interface DayState {
  day: number;
  elapsedMs: number;
  remainingMs: number;
  completed: number;
  wrong: number;
  satisfaction: number;
  complaintsHandled: number;
  status: "running" | "ended";
}

/** 민원 응대 확정 결과(대기열·모달 공용). */
export interface ComplaintResolution {
  complaintId: string;
  patronTypeId: PatronTypeId;
  choiceId: string;
  isRecommended: boolean;
  satisfactionDelta: number;
  feedback: string;
}

/** 인내심을 가진 카운터 대기자. */
export interface PatronQueueEntry {
  id: string;
  complaint: Complaint;
  patronTypeId: PatronTypeId;
  patienceMaxMs: number;
  patienceRemainingMs: number;
  state: "waiting" | "active" | "leaving";
}

/** 민원 동시성 런타임(대기열 + 인내심 + 응대). */
export interface ComplaintRuntime {
  entries: PatronQueueEntry[];
  activeId: string | null;
  nextSpawnAtMs: number;
  intervalSec: [number, number];
  lastComplaintId?: string;
  resolved: ComplaintResolution[];
}

/** 청구기호 정렬 라운드. expectedOrder는 isbn13 정렬 결과다. */
export interface SortRound {
  books: BookRecord[];
  expectedOrder: string[];
}

export type TelemetryEventType =
  | "session_start"
  | "task_start"
  | "task_complete"
  | "task_cancel"
  | "complaint_start"
  | "complaint_resolve"
  | "complaint_skip"
  | "day_end"
  | "retry";

/** 로컬 전용 계측 이벤트(PII 없음). */
export interface TelemetryEvent {
  type: TelemetryEventType;
  at: number;
  day: number;
  payload?: Record<string, string | number | boolean>;
}

export interface DaySummary {
  day: number;
  completed: number;
  accuracy: number;
  complaintScore: number;
  satisfaction: number;
  passed: boolean;
}

export type GameBookSource = "holdings" | "popular-fallback";

export interface SessionRegion {
  code: string;
  name: string;
  dtlRegionName?: string;
}

export interface GameSession {
  library: LibraryInfo | null;
  books: BookRecord[];
  bookSource: GameBookSource;
  regionCode?: string;
  regionName?: string;
  dtlRegionName?: string;
  day: number;
  satisfaction: number;
  outcomes: TaskOutcome[];
  history: DaySummary[];
}
