/** 단골 이용자·동료/관장 브리핑 데이터(가상 이름만, PII 0). 순수 모듈. */
import type { PatronTypeId, RegularPatron } from "../types/game";

export const REGULAR_MEMORY_MAX = 3;

export interface RegularSeed {
  id: string;
  name: string;
  patronTypeId: PatronTypeId;
  /** Day별로 순환 노출되는 단골의 기억 문구 후보. */
  memories: readonly string[];
}

export const REGULARS: readonly RegularSeed[] = [
  {
    id: "kim-haneul",
    name: "김하늘",
    patronTypeId: "cheerful",
    memories: [
      "지난번 추천해 준 소설, 정말 재미있게 읽었어요.",
      "오늘은 아이랑 같이 왔어요.",
      "역시 이 도서관이 제일 편해요.",
      "신작 소설 들어오면 알려 주세요.",
    ],
  },
  {
    id: "park-seojun",
    name: "박서준",
    patronTypeId: "indecisive",
    memories: [
      "저번에 골라 주신 책, 결말이 좋았어요.",
      "오늘도 뭘 빌릴지 고민이에요.",
      "추천해 주신 작가 책 또 있나요?",
      "역사 책도 한번 도전해 볼까 해요.",
    ],
  },
  {
    id: "lee-doyeon",
    name: "이도연",
    patronTypeId: "impatient",
    memories: [
      "지난번엔 빨리 도와주셔서 고마웠어요.",
      "오늘은 시간이 없어서 금방 갈게요.",
      "예약한 책만 찾으면 돼요.",
      "대출이 빠르면 좋겠어요.",
    ],
  },
  {
    id: "choi-minsu",
    name: "최민수",
    patronTypeId: "gentle",
    memories: [
      "저번에 안내해 주신 서가에서 찾았어요.",
      "조용히 찾아보고 갈게요.",
      "괜찮으시면 추천 부탁드려요.",
      "항상 친절히 도와주셔서 감사해요.",
    ],
  },
  {
    id: "jung-yerin",
    name: "정예린",
    patronTypeId: "with_child",
    memories: [
      "아이가 지난번 그림책을 또 빌리고 싶대요.",
      "아이랑 같이 왔는데 조용히 하라고 했어요.",
      "어린이 책 추천해 주실 수 있나요?",
      "지난번 빌린 책 반납하러 왔어요.",
    ],
  },
];

const BRIEFING_TIPS: readonly string[] = [
  "동료 사서 민지: 피크 시간엔 예약 업무부터 처리하면 대기 민원이 줄어요.",
  "동료 사서 민지: 반납 카트는 개관 준비와 마감에 정리하면 한결 수월해요.",
  "동료 사서 민지: 단골 이용자의 이름을 기억해 두면 응대가 빨라져요.",
];

const BRIEFING_GOALS: readonly string[] = [
  "관장 목표: 오늘 목표 건수를 채우고 만족도 60% 이상을 지켜 주세요.",
  "관장 목표: 단골 이용자를 반갑게 맞아 주세요. 도서관 평판이 오릅니다.",
  "관장 목표: 예산을 아끼되 이용자 응대는 소홀히 하지 마세요.",
];

function safeDayOf(day: number): number {
  return Number.isFinite(day) ? Math.max(1, Math.floor(day)) : 1;
}

function cycleIndex(day: number, length: number): number {
  const size = Math.max(1, length);
  return (safeDayOf(day) - 1) % size;
}

/** 해당 Day에 배치할 단골을 (day-1)%5 순환으로 고른다(최대 5명). */
export function regularsForDay(day: number, count = 2): RegularSeed[] {
  const safeCount = Number.isFinite(count)
    ? Math.min(REGULARS.length, Math.max(0, Math.floor(count)))
    : 0;
  const start = cycleIndex(day, REGULARS.length);
  const result: RegularSeed[] = [];
  for (let index = 0; index < safeCount; index += 1) {
    result.push(REGULARS[(start + index) % REGULARS.length]!);
  }
  return result;
}

/** 단골의 Day별 기억 문구를 결정적으로 고른다. */
export function memoryForDay(seed: RegularSeed, day: number): string {
  if (seed.memories.length === 0) {
    return "";
  }
  return seed.memories[cycleIndex(day, seed.memories.length)] ?? "";
}

function uniqueMemories(memories: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (let index = memories.length - 1; index >= 0; index -= 1) {
    const memory = memories[index]!;
    if (!seen.has(memory)) {
      seen.add(memory);
      result.unshift(memory);
    }
  }
  return result;
}

/**
 * 만난 단골을 진행에 반영한다(순수 함수).
 * 없으면 생성하고, 있으면 마지막 방문일과 기억을 갱신한다(중복 제거·최대 3개).
 */
export function meetRegulars(
  regulars: Record<string, RegularPatron>,
  ids: readonly string[],
  day: number,
): Record<string, RegularPatron> {
  const safeDay = safeDayOf(day);
  let changed = false;
  const next: Record<string, RegularPatron> = { ...regulars };
  for (const id of ids) {
    const seed = REGULARS.find((regular) => regular.id === id);
    if (!seed) {
      continue;
    }
    const existing = next[id];
    const memory = memoryForDay(seed, safeDay);
    const memoryList = uniqueMemories([...(existing?.memory ?? []), memory]).slice(
      -REGULAR_MEMORY_MAX,
    );
    next[id] = {
      id: seed.id,
      name: seed.name,
      patronTypeId: seed.patronTypeId,
      lastSeenDay: safeDay,
      memory: memoryList,
    };
    changed = true;
  }
  return changed ? next : regulars;
}

/** 단골 id의 표시 이름(미존재 id는 id 그대로). */
export function regularNameOf(id: string): string {
  return REGULARS.find((regular) => regular.id === id)?.name ?? id;
}

/** Day별 동료 사서 팁·관장 목표를 결정적으로 순환한다. */
export function briefingForDay(day: number): { tip: string; goal: string } {
  return {
    tip: BRIEFING_TIPS[cycleIndex(day, BRIEFING_TIPS.length)]!,
    goal: BRIEFING_GOALS[cycleIndex(day, BRIEFING_GOALS.length)]!,
  };
}
