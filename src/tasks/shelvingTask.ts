/** 서가 배치 업무 순수 로직: 실제 class_no 기반 KDC 대분류 서가 선택. */
import type { BookRecord } from "../types/library";
import { KDC_MAIN_CLASSES, kdcClassNameOf, kdcMainClassOf } from "../data/kdc";

export interface ShelvingRound {
  book: BookRecord;
  correctMainClass: string;
  choices: string[];
}

export interface ShelvingEvaluation {
  ok: boolean;
  correctMainClass: string;
  message: string;
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(rand() * (i + 1))));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function pickBook(books: BookRecord[], rand: () => number): BookRecord | null {
  const pool = books.filter((book) => Boolean(book?.isbn13));
  if (pool.length === 0) {
    return null;
  }
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rand() * pool.length)));
  return pool[index] ?? pool[0] ?? null;
}

/**
 * 무작위 도서 1권과 KDC 대분류 선택지 4개(정답 포함)를 만든다.
 * 장서가 비어 있으면 null.
 */
export function createShelvingRound(
  books: BookRecord[],
  rand: () => number,
): ShelvingRound | null {
  const book = pickBook(books, rand);
  if (!book) {
    return null;
  }
  const correctMainClass = kdcMainClassOf(book.classNo);
  const distractors = shuffle(
    KDC_MAIN_CLASSES.map((entry) => entry.code).filter((code) => code !== correctMainClass),
    rand,
  ).slice(0, 3);
  const choices = shuffle([correctMainClass, ...distractors], rand);
  return { book, correctMainClass, choices };
}

/** 선택한 서가가 도서의 KDC 대분류와 일치하는지 판정한다. */
export function evaluateShelving(book: BookRecord, chosenMainClass: string): ShelvingEvaluation {
  const correctMainClass = kdcMainClassOf(book.classNo);
  const ok = chosenMainClass === correctMainClass;
  const correctName = kdcClassNameOf(correctMainClass);
  const message = ok
    ? `정답! ${correctMainClass} ${correctName} 서가에 올바르게 배치했습니다.`
    : `오배치! 이 책의 분류기호 ${book.classNo || "000"}은 ${correctMainClass} ${correctName} 서가에 꽂아야 합니다.`;
  return { ok, correctMainClass, message };
}
