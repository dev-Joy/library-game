/** 예약 도서 매칭 업무 순수 로직: 예약 요청과 일치하는 후보 도서를 고른다. */
import type { BookRecord } from "../types/library";
import type { HoldRequest, HoldRound } from "../types/game";
import { PATRON_TYPES } from "../data/patrons";

/** 한 라운드의 예약 후보 수 상한. */
export const HOLD_CANDIDATES = 4;

/** rand()를 [0, length) 인덱스로 변환한다(경계값·비정상 값 방어). */
function pickIndex(length: number, rand: () => number): number {
  if (length <= 0) {
    return 0;
  }
  const value = rand();
  const normalized = Number.isFinite(value) ? Math.min(0.999999, Math.max(0, value)) : 0;
  return Math.floor(normalized * length);
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = pickIndex(i + 1, rand);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function uniqueByIsbn(books: BookRecord[]): BookRecord[] {
  const seen = new Set<string>();
  const result: BookRecord[] = [];
  for (const book of books) {
    if (!book?.isbn13 || seen.has(book.isbn13)) {
      continue;
    }
    seen.add(book.isbn13);
    result.push(book);
  }
  return result;
}

/** 서명·저자가 있어 예약 요청 카드로 표시할 수 있는 도서만 남긴다. */
function requestable(books: BookRecord[]): BookRecord[] {
  return books.filter((book) => book.bookname.trim() !== "" && book.authors.trim() !== "");
}

function buildHoldRound(books: BookRecord[], rand: () => number): HoldRound | null {
  const pool = requestable(uniqueByIsbn(books));
  if (pool.length < 2) {
    return null;
  }

  const target = pool[pickIndex(pool.length, rand)]!;
  const count = Math.min(HOLD_CANDIDATES, pool.length);
  const others = shuffle(
    pool.filter((book) => book.isbn13 !== target.isbn13),
    rand,
  ).slice(0, count - 1);
  const candidates = shuffle([target, ...others], rand);
  const patronTypeId = (PATRON_TYPES[pickIndex(PATRON_TYPES.length, rand)] ?? PATRON_TYPES[0]!).id;

  const request: HoldRequest = {
    id: `hold-${target.isbn13}`,
    bookname: target.bookname,
    authors: target.authors,
    isbn13: target.isbn13,
    patronTypeId,
  };
  return { request, candidates, targetIsbn13: target.isbn13 };
}

/**
 * 예약 요청 대상 1권과 후보 3~4권(중복 ISBN 제거)을 만든다.
 * 풀이 2권 미만이면 null, 3권 미만이면 실제 권수로 축소한다.
 * 생성 결과가 계약을 어기면 1회 재생성하고, 재실패 시 null(§7-5).
 */
export function createHoldRound(books: BookRecord[], rand: () => number): HoldRound | null {
  const first = buildHoldRound(books, rand);
  if (!first) {
    return null;
  }
  if (isValidHoldRound(first)) {
    return first;
  }
  const second = buildHoldRound(books, rand);
  return second && isValidHoldRound(second) ? second : null;
}

/** 후보 중복 없음 + 정답 포함 + 후보 1권 이상인지 검사한다. */
export function isValidHoldRound(round: HoldRound): boolean {
  const candidates = round?.candidates;
  if (!Array.isArray(candidates) || candidates.length < 1 || !round?.targetIsbn13) {
    return false;
  }
  const isbns = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate?.isbn13 || isbns.has(candidate.isbn13)) {
      return false;
    }
    isbns.add(candidate.isbn13);
  }
  return isbns.has(round.targetIsbn13);
}

/** 선택한 도서가 예약 요청 대상과 일치하는지 한국어 피드백과 함께 판정한다. */
export function evaluateHold(
  answerIsbn: string,
  targetIsbn: string,
): { ok: boolean; message: string } {
  if (answerIsbn && answerIsbn === targetIsbn) {
    return { ok: true, message: "예약 선반에 올바르게 배치했습니다." };
  }
  return {
    ok: false,
    message: "예약 요청과 일치하지 않습니다. 서명·저자를 다시 확인하세요.",
  };
}
