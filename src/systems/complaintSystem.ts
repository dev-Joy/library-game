/** 랜덤 민원 발생·대기열·응대 판정 순수 로직. */
import type { Complaint, DayConfig } from "../types/game";
import { pickComplaint } from "../data/patrons";

export interface QueuedComplaint {
  id: string;
  complaint: Complaint;
  spawnedAtMs: number;
}

export interface ComplaintResolution {
  complaintId: string;
  patronTypeId: Complaint["patronTypeId"];
  choiceId: string;
  isRecommended: boolean;
  satisfactionDelta: number;
  feedback: string;
}

export interface ComplaintQueue {
  pending: QueuedComplaint[];
  active: QueuedComplaint | null;
  nextSpawnAtMs: number;
  intervalSec: [number, number];
  lastComplaintId?: string;
  resolved: ComplaintResolution[];
}

/** 민원 문구의 서지 토큰({{bookname}} 등)을 실제 장서 정보로 치환할 컨텍스트. */
export interface ComplaintContext {
  bookname?: string;
  authors?: string;
  className?: string;
  classNo?: string;
  publisher?: string;
}

const CONTEXT_KEYS = ["bookname", "authors", "className", "classNo", "publisher"] as const;
const TOKEN_PATTERN = /\{\{(\w+)\}\}/gu;

/** 유효한 장서가 없을 때 민원 문구 토큰을 채우는 일반 문구(원문 토큰 노출 방지). */
export const GENERIC_COMPLAINT_CONTEXT: ComplaintContext = {
  bookname: "요청하신 도서",
  authors: "확인된 저자",
  className: "해당 주제 분야",
  classNo: "해당 분류",
  publisher: "출판사",
};

function fillTokens(text: string, ctx: ComplaintContext): string {
  return text.replace(TOKEN_PATTERN, (match, rawKey: string) => {
    const key = rawKey as (typeof CONTEXT_KEYS)[number];
    if (!CONTEXT_KEYS.includes(key)) {
      return match;
    }
    const value = ctx[key];
    return typeof value === "string" && value.trim() !== "" ? value : match;
  });
}

/**
 * 민원 상황·선택지·피드백의 서지 토큰을 실제 장서 정보로 치환한다(순수 함수).
 * 토큰이 없거나 컨텍스트 값이 비어 있으면 원문을 그대로 유지한다.
 */
export function applyComplaintContext(complaint: Complaint, ctx: ComplaintContext): Complaint {
  const situation = fillTokens(complaint.situation, ctx);
  const choices = complaint.choices.map((choice) => {
    const text = fillTokens(choice.text, ctx);
    const feedback = fillTokens(choice.feedback, ctx);
    return text === choice.text && feedback === choice.feedback
      ? choice
      : { ...choice, text, feedback };
  });
  const changed =
    situation !== complaint.situation ||
    choices.some((choice, index) => choice !== complaint.choices[index]);
  return changed ? { ...complaint, situation, choices } : complaint;
}

function intervalMs(intervalSec: [number, number], rand: () => number): number {
  const [minSec, maxSec] = intervalSec;
  const span = Math.max(0, maxSec - minSec);
  const offset = Math.min(span, Math.floor(Math.min(1, Math.max(0, rand())) * (span + 1)));
  return Math.max(1, minSec + offset) * 1000;
}

export function createComplaintQueue(cfg: DayConfig, rand: () => number): ComplaintQueue {
  return {
    pending: [],
    active: null,
    nextSpawnAtMs: intervalMs(cfg.complaintIntervalSec, rand),
    intervalSec: [cfg.complaintIntervalSec[0], cfg.complaintIntervalSec[1]],
    resolved: [],
  };
}

/**
 * 활성 민원 또는 대기 중 민원이 있으면 새로 스폰하지 않는다.
 * (중복 팝업 0건, 현재 상호작용 종료 후 순차 표시)
 */
export function maybeSpawn(
  queue: ComplaintQueue,
  elapsedMs: number,
  rand: () => number,
): ComplaintQueue {
  if (queue.active !== null || queue.pending.length > 0) {
    return queue;
  }
  if (elapsedMs < queue.nextSpawnAtMs) {
    return queue;
  }
  const complaint = pickComplaint(rand, queue.lastComplaintId);
  const queued: QueuedComplaint = {
    id: `${complaint.id}@${elapsedMs}`,
    complaint,
    spawnedAtMs: elapsedMs,
  };
  return {
    ...queue,
    pending: [...queue.pending, queued],
    nextSpawnAtMs: elapsedMs + intervalMs(queue.intervalSec, rand),
  };
}

export function activateNext(queue: ComplaintQueue): ComplaintQueue {
  if (queue.active !== null || queue.pending.length === 0) {
    return queue;
  }
  const [next, ...rest] = queue.pending;
  return {
    ...queue,
    pending: rest,
    active: next ?? null,
  };
}

/** 활성 민원을 응대 없이 닫는다(Day 종료·모달 취소 시 대기열 정리). */
export function dismissComplaint(queue: ComplaintQueue): ComplaintQueue {
  if (queue.active === null) {
    return queue;
  }
  return {
    ...queue,
    active: null,
    lastComplaintId: queue.active.complaint.id,
  };
}

export interface ResolveResult {
  queue: ComplaintQueue;
  result: ComplaintResolution | null;
}

/** 활성 민원의 선택지를 확정하고 대기열에서 제거한다. */
export function resolveComplaint(queue: ComplaintQueue, choiceId: string): ResolveResult {
  const active = queue.active;
  if (!active) {
    return { queue, result: null };
  }
  const choice = active.complaint.choices.find((candidate) => candidate.id === choiceId);
  if (!choice) {
    return { queue, result: null };
  }
  const resolution: ComplaintResolution = {
    complaintId: active.complaint.id,
    patronTypeId: active.complaint.patronTypeId,
    choiceId: choice.id,
    isRecommended: choice.isRecommended,
    satisfactionDelta: choice.satisfactionDelta,
    feedback: choice.feedback,
  };
  return {
    queue: {
      ...queue,
      active: null,
      lastComplaintId: active.complaint.id,
      resolved: [...queue.resolved, resolution],
    },
    result: resolution,
  };
}
