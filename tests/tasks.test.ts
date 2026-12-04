import { describe, expect, it } from "vitest";
import type { BookRecord } from "../src/types/library";
import {
  createShelvingRound,
  evaluateShelving,
} from "../src/tasks/shelvingTask";
import { createSearchRound, evaluateSearch } from "../src/tasks/bookSearchTask";
import {
  createLabelRound,
  evaluateLabel,
} from "../src/tasks/callNumberLabelTask";

function book(overrides: Partial<BookRecord> & { isbn13: string }): BookRecord {
  return {
    isbn13: overrides.isbn13,
    bookname: overrides.bookname ?? "테스트 도서",
    authors: overrides.authors ?? "김철수",
    publisher: overrides.publisher ?? "테스트출판사",
    publicationYear: overrides.publicationYear ?? "2024",
    classNo: overrides.classNo ?? "813.7",
    className: overrides.className ?? "문학 > 한국문학 > 소설",
    kdcMainClass: overrides.kdcMainClass ?? "800",
    callNumber: overrides.callNumber,
    bookImageURL: overrides.bookImageURL,
  };
}

const books: BookRecord[] = [
  book({ isbn13: "9780000000001", bookname: "한국 소설의 이해", classNo: "813.7" }),
  book({
    isbn13: "9780000000002",
    bookname: "경제학 입문",
    authors: "이영희",
    classNo: "320.1",
    className: "사회과학 > 경제학",
    kdcMainClass: "300",
  }),
  book({
    isbn13: "9780000000003",
    bookname: "우주와 물리",
    authors: "박민수",
    classNo: "420",
    className: "자연과학 > 물리학",
    kdcMainClass: "400",
  }),
  book({
    isbn13: "9780000000004",
    bookname: "서양 미술사",
    authors: "John Smith",
    classNo: "609",
    className: "예술 > 미술",
    kdcMainClass: "600",
  }),
];

describe("shelvingTask", () => {
  it("class_no 기반 KDC 대분류와 4개 선택지를 만든다", () => {
    const round = createShelvingRound(books, () => 0);
    expect(round).not.toBeNull();
    expect(round?.book.classNo).toBe("813.7");
    expect(round?.correctMainClass).toBe("800");
    expect(round?.choices).toHaveLength(4);
    expect(round?.choices).toContain("800");
  });

  it("올바른 서가는 정답, 다른 서가는 오답으로 판정한다", () => {
    const target = books[0]!;
    const correct = evaluateShelving(target, "800");
    expect(correct.ok).toBe(true);
    expect(correct.correctMainClass).toBe("800");

    const wrong = evaluateShelving(target, "300");
    expect(wrong.ok).toBe(false);
    expect(wrong.message).toContain("800");
    expect(wrong.message).toContain("문학");
  });

  it("class_no가 비어 있으면 000(총류)으로 폴백한다", () => {
    const noClass = book({ isbn13: "9780000000005", classNo: "" });
    expect(evaluateShelving(noClass, "000").ok).toBe(true);
    expect(evaluateShelving(noClass, "800").ok).toBe(false);
  });

  it("장서가 비어 있으면 null", () => {
    expect(createShelvingRound([], () => 0)).toBeNull();
  });
});

describe("bookSearchTask", () => {
  it("단서 1~2개와 후보 3~4권(정답 포함)을 만든다", () => {
    const round = createSearchRound(books, () => 0);
    expect(round).not.toBeNull();
    expect(round?.clues.length).toBeGreaterThanOrEqual(1);
    expect(round?.clues.length).toBeLessThanOrEqual(2);
    expect(round?.candidates.length).toBeGreaterThanOrEqual(3);
    expect(round?.candidates.length).toBeLessThanOrEqual(4);
    expect(round?.candidates.some((candidate) => candidate.isbn13 === round?.target.isbn13)).toBe(
      true,
    );
  });

  it("후보의 isbn13은 중복되지 않는다", () => {
    const duplicated = [...books, books[0]!];
    const round = createSearchRound(duplicated, () => 0.5);
    const ids = new Set(round?.candidates.map((candidate) => candidate.isbn13));
    expect(ids.size).toBe(round?.candidates.length);
  });

  it("정답 isbn13만 정답으로 판정하고 오답에는 힌트를 준다", () => {
    expect(evaluateSearch("9780000000002", "9780000000002").ok).toBe(true);
    const wrong = evaluateSearch("9780000000003", "9780000000002");
    expect(wrong.ok).toBe(false);
    expect(wrong.hint.length).toBeGreaterThan(0);
  });

  it("장서가 비어 있으면 null", () => {
    expect(createSearchRound([], () => 0)).toBeNull();
  });
});

describe("callNumberLabelTask", () => {
  it("BookRecord.callNumber 실값을 우선 사용한다", () => {
    const withRealCallNumber = book({
      isbn13: "9780000000006",
      classNo: "999",
      callNumber: "813.7-김85ㄱ",
    });
    const round = createLabelRound([withRealCallNumber], () => 0);
    expect(round).not.toBeNull();
    expect(round?.expected.kdcCode).toBe("813.7");
    expect(round?.expected.authorMark).toBe("김85ㄱ");
    expect(round?.expected.fullLabel).toBe("813.7-김85ㄱ");
  });

  it("callNumber가 없으면 class_no·저자·서명으로 생성한다", () => {
    const round = createLabelRound(
      [book({ isbn13: "9780000000007", classNo: "813.7", authors: "김철수", bookname: "소설" })],
      () => 0,
    );
    expect(round?.expected.kdcCode).toBe("813.7");
    expect(round?.expected.fullLabel).toContain("-");
  });

  it("정답 포함 라벨 선택지 4개를 만든다", () => {
    const round = createLabelRound(books, () => 0);
    expect(round?.choices).toHaveLength(4);
    expect(round?.choices).toContain(round?.expected.fullLabel);
    expect(new Set(round?.choices).size).toBe(4);
  });

  it("오답 라벨의 오류 지점(kdc/author)을 구분한다", () => {
    const expected = { kdcCode: "813.7", authorMark: "김85ㄱ", fullLabel: "813.7-김85ㄱ" };
    expect(evaluateLabel("813.7-김85ㄱ", expected).ok).toBe(true);

    const wrongKdc = evaluateLabel("800-김85ㄱ", expected);
    expect(wrongKdc.ok).toBe(false);
    expect(wrongKdc.wrongPart).toBe("kdc");

    const wrongAuthor = evaluateLabel("813.7-김99ㄱ", expected);
    expect(wrongAuthor.ok).toBe(false);
    expect(wrongAuthor.wrongPart).toBe("author");
  });

  it("장서가 비어 있으면 null", () => {
    expect(createLabelRound([], () => 0)).toBeNull();
  });
});
