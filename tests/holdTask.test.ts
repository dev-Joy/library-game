import { describe, expect, it } from "vitest";
import type { BookRecord } from "../src/types/library";
import type { HoldRound } from "../src/types/game";
import { PATRON_TYPES } from "../src/data/patrons";
import {
  HOLD_CANDIDATES,
  createHoldRound,
  evaluateHold,
  isValidHoldRound,
} from "../src/tasks/holdTask";

function book(isbn13: string, bookname = `도서 ${isbn13}`): BookRecord {
  return {
    isbn13,
    bookname,
    authors: "김철수",
    publisher: "테스트출판사",
    publicationYear: "2024",
    classNo: "813.7",
    className: "문학",
    kdcMainClass: "800",
  };
}

function seeded(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const books: BookRecord[] = [
  book("9780000000001", "한국 소설"),
  book("9780000000002", "경제학 입문"),
  book("9780000000003", "우주와 물리"),
  book("9780000000004", "생명과학"),
  book("9780000000005", "서양 철학"),
  book("9780000000006", "조선 왕조"),
];

describe("createHoldRound", () => {
  it("후보 4권에 정답을 포함하고 중복 ISBN이 없다", () => {
    const round = createHoldRound(books, seeded(7));
    expect(round).not.toBeNull();
    expect(HOLD_CANDIDATES).toBe(4);
    expect(round!.candidates).toHaveLength(4);
    const isbns = round!.candidates.map((entry) => entry.isbn13);
    expect(new Set(isbns).size).toBe(isbns.length);
    expect(isbns).toContain(round!.targetIsbn13);
    expect(isValidHoldRound(round!)).toBe(true);
  });

  it("풀이 3권·2권이면 실제 권수로 축소한다", () => {
    expect(createHoldRound(books.slice(0, 3), seeded(1))!.candidates).toHaveLength(3);
    expect(createHoldRound(books.slice(0, 2), seeded(1))!.candidates).toHaveLength(2);
  });

  it("풀이 1권(또는 유효 0권)이면 null", () => {
    expect(createHoldRound([books[0]!], () => 0)).toBeNull();
    expect(createHoldRound([], () => 0)).toBeNull();
  });

  it("요청 필드가 대상 도서 계약과 일치한다", () => {
    const round = createHoldRound(books, seeded(19))!;
    const target = round.candidates.find((entry) => entry.isbn13 === round.targetIsbn13)!;
    expect(round.request.id).toBe(`hold-${target.isbn13}`);
    expect(round.request.bookname).toBe(target.bookname);
    expect(round.request.authors).toBe(target.authors);
    expect(round.request.isbn13).toBe(target.isbn13);
    expect(PATRON_TYPES.map((type) => type.id)).toContain(round.request.patronTypeId);
  });

  it("동일한 rand 시퀀스면 같은 라운드를 만든다", () => {
    const first = createHoldRound(books, seeded(99))!;
    const second = createHoldRound(books, seeded(99))!;
    expect(first.targetIsbn13).toBe(second.targetIsbn13);
    expect(first.candidates.map((entry) => entry.isbn13)).toEqual(
      second.candidates.map((entry) => entry.isbn13),
    );
    expect(first.request.patronTypeId).toBe(second.request.patronTypeId);
  });
});

describe("isValidHoldRound", () => {
  const base = createHoldRound(books, seeded(5))!;

  it("정상 라운드는 true", () => {
    expect(isValidHoldRound(base)).toBe(true);
  });

  it("후보 중복·정답 누락·빈 후보는 false", () => {
    const duplicated: HoldRound = {
      ...base,
      candidates: [base.candidates[0]!, base.candidates[0]!],
      targetIsbn13: base.candidates[0]!.isbn13,
    };
    expect(isValidHoldRound(duplicated)).toBe(false);

    const missingTarget: HoldRound = {
      ...base,
      targetIsbn13: "9780000009999",
    };
    expect(isValidHoldRound(missingTarget)).toBe(false);

    const empty: HoldRound = { ...base, candidates: [] };
    expect(isValidHoldRound(empty)).toBe(false);
  });
});

describe("evaluateHold", () => {
  it("정답이면 성공 메시지를 돌려준다", () => {
    expect(evaluateHold("9780000000001", "9780000000001")).toEqual({
      ok: true,
      message: "예약 선반에 올바르게 배치했습니다.",
    });
  });

  it("오답이면 서명·저자 재확인 메시지를 돌려준다", () => {
    expect(evaluateHold("9780000000001", "9780000000002")).toEqual({
      ok: false,
      message: "예약 요청과 일치하지 않습니다. 서명·저자를 다시 확인하세요.",
    });
    expect(evaluateHold("", "9780000000002").ok).toBe(false);
  });
});
