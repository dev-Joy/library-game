import { describe, expect, it } from "vitest";
import type { BookRecord } from "../src/types/library";
import { callNumberKeyOf, createSortRound, evaluateSort } from "../src/tasks/sortTask";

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

const books: BookRecord[] = [
  book("9780000000001", "813.7-김85ㄱ"),
  book("9780000000002", "320.1-이01ㄴ"),
  book("9780000000003", "420-박02ㄷ"),
  book("9780000000004", "609-정03ㄹ"),
  book("9780000000005", "100-최04ㅁ"),
];

describe("callNumberKeyOf", () => {
  it("callNumber 실값이 있으면 공백만 정리해 사용한다", () => {
    expect(callNumberKeyOf(book("1", "813.7-김85ㄱ"))).toBe("813.7-김85ㄱ");
    expect(callNumberKeyOf(book("2", "813.7   김85ㄱ"))).toBe("813.7 김85ㄱ");
  });

  it("callNumber가 없으면 class_no·저자·서명으로 생성한다", () => {
    const generated = callNumberKeyOf({
      ...book("3", "813.7-김85ㄱ"),
      callNumber: undefined,
      classNo: "813.7",
      authors: "김철수",
      bookname: "소설",
    });
    expect(generated.startsWith("813.7-")).toBe(true);
  });

  it("비정상 callNumber는 생성값으로 대체한다", () => {
    const base = {
      ...book("4", "813.7-김85ㄱ"),
      classNo: "813.7",
      authors: "김철수",
      bookname: "소설",
    };
    const generated = callNumberKeyOf({ ...base, callNumber: undefined });
    expect(callNumberKeyOf({ ...base, callNumber: "구분자없음" })).toBe(generated);
    expect(callNumberKeyOf({ ...base, callNumber: "813.7-" })).toBe(generated);
  });
});

describe("createSortRound", () => {
  it("최대 5권과 청구기호 순 정답을 만든다", () => {
    const round = createSortRound(books, () => 0);
    expect(round).not.toBeNull();
    expect(round!.books).toHaveLength(5);
    expect(round!.expectedOrder).toHaveLength(5);

    const keys = round!.expectedOrder.map((isbn) => {
      const found = books.find((entry) => entry.isbn13 === isbn)!;
      return callNumberKeyOf(found);
    });
    const sorted = [...keys].sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
    expect(keys).toEqual(sorted);
  });

  it("중복 ISBN을 제거하고 2권 미만이면 null", () => {
    const duplicated = [...books, books[0]!];
    const round = createSortRound(duplicated, () => 0.5);
    expect(new Set(round!.books.map((entry) => entry.isbn13)).size).toBe(round!.books.length);
    expect(createSortRound([books[0]!], () => 0)).toBeNull();
    expect(createSortRound([], () => 0)).toBeNull();
  });

  it("동률 청구기호는 isbn13 오름차순으로 결정한다", () => {
    const tieA = book("9780000000100", "813.7-김85ㄱ");
    const tieB = book("9780000000001", "813.7-김85ㄱ");
    const round = createSortRound([tieA, tieB], () => 0);
    expect(round!.expectedOrder).toEqual(["9780000000001", "9780000000100"]);
  });
});

describe("evaluateSort", () => {
  it("정확한 순서면 ok와 -1을 돌려준다", () => {
    expect(evaluateSort(["a", "b", "c"], ["a", "b", "c"])).toEqual({
      ok: true,
      firstMismatchIndex: -1,
    });
  });

  it("첫 오류 위치를 0-based로 알려준다", () => {
    expect(evaluateSort(["b", "a", "c"], ["a", "b", "c"])).toEqual({
      ok: false,
      firstMismatchIndex: 0,
    });
    expect(evaluateSort(["a", "c", "b"], ["a", "b", "c"])).toEqual({
      ok: false,
      firstMismatchIndex: 1,
    });
  });

  it("길이가 다르면 누락 지점을 첫 오류로 본다", () => {
    expect(evaluateSort(["a"], ["a", "b"]).firstMismatchIndex).toBe(1);
  });
});
