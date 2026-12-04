/** 청구기호 라벨 부착 업무 순수 로직: KDC 분류기호 + 저자기호. */
import type { BookRecord } from "../types/library";
import type { CallNumber } from "../types/game";
import { isValidClassNo } from "../data/kdc";
import {
  buildCallNumber,
  makeLabelChoices,
  validateCallNumber,
} from "./callNumberLogic";

export interface LabelRound {
  book: BookRecord;
  expected: CallNumber;
  choices: string[];
}

export interface LabelEvaluation {
  ok: boolean;
  wrongPart?: "kdc" | "author";
  message: string;
}

/** `BookRecord.callNumber` 실값(예: "813.7-김85ㄱ", "813.7 김85ㄱ")을 청구기호로 해석한다. */
function parseCallNumber(raw: string | undefined): CallNumber | null {
  const compact = (raw ?? "").trim().replace(/\s+/g, " ");
  if (!compact) {
    return null;
  }
  let separator = compact.indexOf("-");
  if (separator <= 0 || separator >= compact.length - 1) {
    separator = compact.indexOf(" ");
  }
  if (separator <= 0 || separator >= compact.length - 1) {
    return null;
  }
  const kdcCode = compact.slice(0, separator).trim();
  const authorMark = compact.slice(separator + 1).trim();
  if (!kdcCode || !authorMark) {
    return null;
  }
  return {
    kdcCode,
    authorMark,
    fullLabel: `${kdcCode}-${authorMark}`,
  };
}

/**
 * 실제 장서 1권과 청구기호 라벨 선택지 4개(정답 포함)를 만든다.
 * `callNumber` 실값이 있으면 우선 사용하고, 없으면 class_no/저자/서명으로 생성한다.
 */
export function createLabelRound(
  books: BookRecord[],
  rand: () => number,
): LabelRound | null {
  const pool = books.filter((book) => Boolean(book?.isbn13));
  if (pool.length === 0) {
    return null;
  }
  const preferred = pool.filter(
    (book) => parseCallNumber(book.callNumber) !== null || isValidClassNo(book.classNo),
  );
  const source = preferred.length > 0 ? preferred : pool;
  const index = Math.min(source.length - 1, Math.max(0, Math.floor(rand() * source.length)));
  const book = source[index] ?? source[0]!;

  const expected =
    parseCallNumber(book.callNumber) ??
    buildCallNumber(book.classNo, book.authors, book.bookname);
  const choices = makeLabelChoices(expected, rand, 4);
  return { book, expected, choices };
}

/** 선택한 라벨이 정답 청구기호와 일치하는지, 틀렸다면 어느 부분인지 판정한다. */
export function evaluateLabel(choice: string, expected: CallNumber): LabelEvaluation {
  const validation = validateCallNumber(choice, expected);
  if (validation.ok) {
    return {
      ok: true,
      message: `정답! ${expected.fullLabel} 라벨을 정확히 부착했습니다.`,
    };
  }
  if (validation.wrongPart === "kdc") {
    return {
      ok: false,
      wrongPart: "kdc",
      message: `분류기호가 틀렸습니다. 이 책의 KDC 분류기호는 ${expected.kdcCode}입니다.`,
    };
  }
  return {
    ok: false,
    wrongPart: "author",
    message: `저자기호가 틀렸습니다. 올바른 저자기호는 ${expected.authorMark}입니다.`,
  };
}
