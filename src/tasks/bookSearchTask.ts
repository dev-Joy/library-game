/** 도서 찾아주기 업무 순수 로직: 실제 장서 단서 1~2개와 후보 3~4권. */
import type { BookRecord } from "../types/library";

export interface SearchClue {
  label: string;
  value: string;
}

export interface SearchRound {
  target: BookRecord;
  clues: SearchClue[];
  candidates: BookRecord[];
}

export interface SearchEvaluation {
  ok: boolean;
  hint: string;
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

function partialTitle(title: string): string {
  const clean = title.trim();
  if (clean.length <= 6) {
    return clean;
  }
  return `${clean.slice(0, 6)}…`;
}

function buildClues(book: BookRecord): SearchClue[] {
  const clues: SearchClue[] = [];
  if (book.bookname.trim()) {
    clues.push({ label: "서명", value: partialTitle(book.bookname) });
  }
  if (book.authors.trim()) {
    clues.push({ label: "저자", value: book.authors });
  }
  if (book.publisher.trim()) {
    clues.push({ label: "출판사", value: book.publisher });
  }
  if (book.classNo.trim()) {
    clues.push({
      label: "주제 분류",
      value: `${book.classNo}${book.className ? ` · ${book.className}` : ""}`,
    });
  }
  return clues;
}

/**
 * 실제 장서에서 정답 1권과 단서 1~2개, 후보 3~4권을 만든다.
 * 유효한 isbn13을 가진 장서가 없으면 null.
 */
export function createSearchRound(
  books: BookRecord[],
  rand: () => number,
): SearchRound | null {
  const pool = uniqueByIsbn(books);
  if (pool.length === 0) {
    return null;
  }
  const targetIndex = Math.min(pool.length - 1, Math.max(0, Math.floor(rand() * pool.length)));
  const target = pool[targetIndex] ?? pool[0]!;

  const allClues = buildClues(target);
  const clueCount = allClues.length >= 2 ? 2 : allClues.length;
  const clues = shuffle(allClues, rand).slice(0, clueCount);

  const candidateCount = Math.min(4, Math.max(1, pool.length));
  const distractors = shuffle(
    pool.filter((book) => book.isbn13 !== target.isbn13),
    rand,
  ).slice(0, Math.max(0, candidateCount - 1));
  const candidates = shuffle([target, ...distractors], rand);

  return { target, clues, candidates };
}

/** 안내한 도서가 이용자 단서의 정답 도서인지 판정한다. */
export function evaluateSearch(answerIsbn: string, targetIsbn: string): SearchEvaluation {
  const ok = answerIsbn === targetIsbn;
  return {
    ok,
    hint: ok
      ? "정답입니다. 이용자에게 청구기호와 서가 위치를 함께 안내하세요."
      : "서명·저자·출판사 단서를 다시 대조해 보세요. 정답 도서의 서지 정보를 확인하세요.",
  };
}
