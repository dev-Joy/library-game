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

/** 하루 일과의 3페이즈(개관 준비 → 피크 → 마감). */
export type DayPhase = "opening" | "peak" | "closing";

export interface PhaseConfig {
  phase: DayPhase;
  startMs: number;
  endMs: number;
  label: string;
  goal: string;
  complaintIntervalMultiplier: number;
}

export interface DayPhaseState {
  phase: DayPhase;
  phaseElapsedMs: number;
  phaseRemainingMs: number;
}

export type TaskKind = "shelving" | "bookSearch" | "callNumber" | "sorting";

/** 리얼리즘 업무 종류(1차는 return·hold만 사용, 이후 overdue·shelfReading으로 확장). */
export type RealisticTaskKind = "return" | "hold" | "overdue" | "shelfReading";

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
  /** 현재 페이즈(미지정 시 페이즈 계산 전 상태). */
  phase?: DayPhase;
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
  /** 페이즈별 민원 발생 간격 배율(미지정 시 1). */
  intervalScale?: number;
}

/** 청구기호 정렬 라운드. expectedOrder는 isbn13 정렬 결과다. */
export interface SortRound {
  books: BookRecord[];
  expectedOrder: string[];
}

/** 반납 도서 정리 라운드. expectedOrder는 isbn13 오름차순(청구기호 기준)이다. */
export interface ReturnRound {
  books: BookRecord[];
  expectedOrder: string[];
}

/** 합성 예약 요청(대출/예약 API 부재로 장서 데이터에서 생성). */
export interface HoldRequest {
  id: string;
  bookname: string;
  authors: string;
  isbn13?: string;
  patronTypeId: PatronTypeId;
}

/** 예약 도서 매칭 라운드. 후보 중 targetIsbn13이 정답이다. */
export interface HoldRound {
  request: HoldRequest;
  candidates: BookRecord[];
  targetIsbn13: string;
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
  | "retry"
  | "slack_off_start"
  | "slack_off_end";

/** 로컬 전용 계측 이벤트(PII 없음). */
export interface TelemetryEvent {
  type: TelemetryEventType;
  at: number;
  day: number;
  payload?: Record<string, string | number | boolean>;
}

export interface DaySummary {
  day: number;
  /** 이번 Day 시도의 고유 id(재도전 구분·멱등 판정용, 구 데이터에는 없음). */
  attemptId?: string;
  completed: number;
  accuracy: number;
  complaintScore: number;
  satisfaction: number;
  passed: boolean;
  /** 페이즈별 완료/시도(미지정 시 결산에 페이즈 표시 없음). */
  phases?: { phase: DayPhase; completed: number; attempts: number }[];
  /** 결산 시 반영된 평판 증감. */
  reputationDelta?: number;
  /** 결산 시 반영된 예산 증감. */
  budgetDelta?: number;
  /** 이번 Day에 만난 단골 id 목록. */
  regularsMet?: string[];
  /** 몰래 딴짓 성공 보너스(결산 1회 가산). */
  bonusReputation?: number;
  /** 몰래 딴짓 성공 보너스(결산 1회 가산). */
  bonusBudget?: number;
}

/** 몰래 딴짓 HUD 전달용(직렬화·저장 없음). */
export interface SlackOffHudState {
  remainingMs: number;
  collected: number;
  total: number;
  alert: "calm" | "suspicious" | "chasing";
}

/** 단골 이용자(도서관별 진행에 유지). */
export interface RegularPatron {
  id: string;
  name: string;
  patronTypeId: PatronTypeId;
  lastSeenDay: number;
  memory: string[];
}

/** 도서관별 메타 진행(평판·예산·단골·Day 이력). */
export interface LibraryProgress {
  version: 1;
  libCode: string;
  day: number;
  satisfaction: number;
  reputation: number;
  budget: number;
  regulars: Record<string, RegularPatron>;
  history: DaySummary[];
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
  /** 도서관 평판(0~100). 진행 저장 연동 시 채워진다. */
  reputation?: number;
  /** 도서관 예산(>=0). 진행 저장 연동 시 채워진다. */
  budget?: number;
}
