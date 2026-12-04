import { describe, expect, it } from "vitest";
import type { BookRecord } from "../src/types/library";
import { RETURN_BOOKS, createReturnRound, evaluateReturn } from "../src/tasks/returnTask";
import { callNumberKeyOf } from "../src/tasks/sortTask";

function book(isbn13: string, callNumber: string, bookname = `도서 ${isbn13}`): BookRecord {
  return {
    isbn13,
    bookname,
    authors: "김철수",
    publisher: "테스트출판사",
    publicationYear: "2024",
    classNo: callNumber.split("-")[0] ?? "000",
    className: "문학",
    kdcMainClass: "800",
    callNumber,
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
  book("9780000000001", "813.7-김85ㄱ"),
  book("9780000000002", "320.1-이01ㄴ"),
  book("9780000000003", "420-박02ㄷ"),
  book("9780000000004", "609-정03ㄹ"),
  book("9780000000005", "100-최04ㅁ"),
  book("9780000000006", "710-강05ㅂ"),
  book("9780000000007", "900-윤06ㅅ"),
];

describe("createReturnRound", () => {
  it("최대 5권을 고르고 5권 상한을 지킨다", () => {
    const round = createReturnRound(books, seeded(11));
    expect(RETURN_BOOKS).toBe(5);
    expect(round).not.toBeNull();
    expect(round!.books).toHaveLength(5);
    expect(round!.expectedOrder).toHaveLength(5);
  });

  it("중복 ISBN을 제거한다", () => {
    const duplicated = [...books, books[0]!, books[1]!];
    const round = createReturnRound(duplicated, seeded(5));
    expect(round).not.toBeNull();
    const isbns = round!.books.map((entry) => entry.isbn13);
    expect(new Set(isbns).size).toBe(isbns.length);
  });

  it("2권 미만이면 null을 돌려준다", () => {
    expect(createReturnRound([], () => 0)).toBeNull();
    expect(createReturnRound([books[0]!], () => 0)).toBeNull();
    expect(createReturnRound([books[0]!, books[0]!], () => 0)).toBeNull();
  });

  it("정답 순서는 청구기호 오름차순(isbn13 동률 보정)이다", () => {
    const round = createReturnRound(books, seeded(3));
    const keys = round!.expectedOrder.map((isbn) => {
      const found = books.find((entry) => entry.isbn13 === isbn)!;
      return callNumberKeyOf(found);
    });
    const sorted = [...keys].sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
    expect(keys).toEqual(sorted);
  });

  it("동일한 rand 시퀀스면 같은 라운드를 만든다", () => {
    const first = createReturnRound(books, seeded(42));
    const second = createReturnRound(books, seeded(42));
    expect(first!.books.map((entry) => entry.isbn13)).toEqual(
      second!.books.map((entry) => entry.isbn13),
    );
    expect(first!.expectedOrder).toEqual(second!.expectedOrder);
  });
});

describe("evaluateReturn", () => {
  it("정확한 순서면 ok와 정답 메시지를 돌려준다", () => {
    const result = evaluateReturn(["a", "b", "c"], ["a", "b", "c"]);
    expect(result.ok).toBe(true);
    expect(result.firstMismatchIndex).toBe(-1);
    expect(result.message).toContain("정답");
  });

  it("첫 오류 위치를 0-based로 계산해 1-based 한국어 메시지로 알려준다", () => {
    const first = evaluateReturn(["b", "a", "c"], ["a", "b", "c"]);
    expect(first).toEqual({
      ok: false,
      firstMismatchIndex: 0,
      message: "첫 오류: 1번째 책의 순서를 확인하세요.",
    });

    const third = evaluateReturn(["a", "b", "d"], ["a", "b", "c"]);
    expect(third.ok).toBe(false);
    expect(third.firstMismatchIndex).toBe(2);
    expect(third.message).toBe("첫 오류: 3번째 책의 순서를 확인하세요.");
  });

  it("빈 배열은 정답, 길이 부족은 누락 지점을 첫 오류로 본다", () => {
    expect(evaluateReturn([], []).ok).toBe(true);
    const short = evaluateReturn([], ["a"]);
    expect(short.ok).toBe(false);
    expect(short.firstMismatchIndex).toBe(0);
    expect(short.message).toBe("첫 오류: 1번째 책의 순서를 확인하세요.");
  });
});
