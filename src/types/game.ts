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

export type TaskKind = "shelving" | "bookSearch" | "callNumber";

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
