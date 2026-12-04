/** 청구기호 정렬 업무 순수 로직: 반납 도서를 청구기호 순으로 정렬한다. */
import type { BookRecord } from "../types/library";
import type { SortRound } from "../types/game";
import { buildCallNumber } from "./callNumberLogic";

export interface SortEvaluation {
  ok: boolean;
  firstMismatchIndex: number;
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(rand() * (i + 1))));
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

/**
 * 정렬 기준 키(계약): `callNumber` 실값이 있으면 그대로, 없으면 class_no·저자·서명으로 생성.
 */
export function callNumberKeyOf(book: BookRecord): string {
  const raw = (book.callNumber ?? "").trim();
  if (raw) {
    const compact = raw.replace(/\s+/g, " ");
    let separator = compact.indexOf("-");
    if (separator <= 0 || separator >= compact.length - 1) {
      separator = compact.indexOf(" ");
    }
    // 비정상 문자열(구분자 없음/한쪽 비어 있음)은 생성값으로 대체한다(§7-13).
    if (separator > 0 && separator < compact.length - 1) {
      return compact;
    }
  }
  return buildCallNumber(book.classNo, book.authors, book.bookname).fullLabel;
}

function compareBooks(a: BookRecord, b: BookRecord): number {
  const byKey = callNumberKeyOf(a).localeCompare(callNumberKeyOf(b), "ko", { numeric: true });
  if (byKey !== 0) {
    return byKey;
  }
  return a.isbn13.localeCompare(b.isbn13);
}

/**
 * 반납 도서 중 최대 5권(중복 ISBN 제거)과 정답 isbn13 순서를 만든다.
 * 정렬 가능한 도서가 2권 미만이면 null.
 */
export function createSortRound(books: BookRecord[], rand: () => number): SortRound | null {
  const pool = uniqueByIsbn(books);
  if (pool.length < 2) {
    return null;
  }
  const count = Math.min(5, pool.length);
  const picked = shuffle(pool, rand).slice(0, count);
  const expectedOrder = [...picked].sort(compareBooks).map((book) => book.isbn13);
  return { books: picked, expectedOrder };
}

/** 제출한 isbn13 순서를 정답과 비교하고 첫 오류 위치(0-based)를 돌려준다. */
export function evaluateSort(order: string[], expected: string[]): SortEvaluation {
  const length = Math.max(order.length, expected.length);
  for (let index = 0; index < length; index += 1) {
    if (order[index] !== expected[index]) {
      return { ok: false, firstMismatchIndex: index };
    }
  }
  return { ok: true, firstMismatchIndex: -1 };
}
