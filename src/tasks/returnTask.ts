/** 반납 도서 정리 업무 순수 로직: 반납 도서를 청구기호 순으로 정렬한다. */
import type { BookRecord } from "../types/library";
import type { ReturnRound } from "../types/game";
import { createSortRound, evaluateSort } from "./sortTask";

/** 한 번에 정리하는 반납 도서 수 상한. */
export const RETURN_BOOKS = 5;

export interface ReturnEvaluation {
  ok: boolean;
  firstMismatchIndex: number;
  message: string;
}

/**
 * 반납 도서 중 최대 5권(중복 ISBN 제거)과 정답 isbn13 순서를 만든다.
 * 정렬 가능한 도서가 2권 미만이면 null. 판정 로직은 sortTask에 위임한다.
 */
export function createReturnRound(books: BookRecord[], rand: () => number): ReturnRound | null {
  const round = createSortRound(books, rand);
  if (!round) {
    return null;
  }
  return { books: round.books, expectedOrder: round.expectedOrder };
}

/** 제출한 isbn13 순서를 정답과 비교하고 첫 오류 위치(0-based)를 한국어로 안내한다. */
export function evaluateReturn(order: string[], expected: string[]): ReturnEvaluation {
  const result = evaluateSort(order, expected);
  if (result.ok) {
    return {
      ok: true,
      firstMismatchIndex: -1,
      message: `정답! 반납 도서 ${expected.length}권을 청구기호 순으로 정리했습니다.`,
    };
  }
  return {
    ok: false,
    firstMismatchIndex: result.firstMismatchIndex,
    message: `첫 오류: ${result.firstMismatchIndex + 1}번째 책의 순서를 확인하세요.`,
  };
}
