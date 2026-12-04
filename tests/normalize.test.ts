import { describe, expect, it } from "vitest";
import {
  asArray,
  errorBody,
  normalizeBooks,
  normalizeDistricts,
  normalizeLibs,
} from "../server/normalize";

describe("normalize.asArray", () => {
  it("null/undefined는 빈 배열", () => {
    expect(asArray(null)).toEqual([]);
    expect(asArray(undefined)).toEqual([]);
  });

  it("단일 객체는 1건 배열로 감싼다", () => {
    expect(asArray({ a: 1 })).toEqual([{ a: 1 }]);
  });

  it("배열은 그대로 반환한다", () => {
    const input = [1, 2];
    expect(asArray(input)).toBe(input);
  });
});

describe("normalize.normalizeLibs", () => {
  it("response 봉투와 libs.lib 래퍼를 벗겨 정규화한다", () => {
    const libs = normalizeLibs({
      response: {
        resultNum: 1,
        libs: {
          lib: {
            libCode: "1001",
            libName: "성현동작은도서관",
            address: "서울특별시 관악구 신림로 1",
            tel: "02-000-0000",
            fax: "02-000-0001",
            homepage: "https://lib.example",
            closed: "월요일",
            operatingTime: "09:00~18:00",
          },
        },
      },
    });

    expect(libs).toHaveLength(1);
    expect(libs[0]).toMatchObject({
      libCode: "1001",
      libName: "성현동작은도서관",
      closed: "월요일",
      operatingTime: "09:00~18:00",
    });
  });

  it("배열 응답의 누락 필드는 빈 문자열로 채운다", () => {
    const libs = normalizeLibs({ response: { libs: [{ libCode: "2", libName: "작은도서관" }] } });
    expect(libs[0]?.address).toBe("");
    expect(libs[0]?.tel).toBe("");
    expect(libs[0]?.fax).toBe("");
  });

  it("식별 정보가 없는 항목은 버린다", () => {
    expect(normalizeLibs({ response: { libs: [{ address: "주소만" }] } })).toEqual([]);
  });
});

describe("normalize.normalizeBooks", () => {
  const docs = {
    response: {
      docs: [
        {
          doc: {
            bookname: "살인자의 기억법",
            authors: "김영하 지음",
            publisher: "문학동네",
            publication_year: "2013",
            isbn13: "9788954622035",
            class_no: "813.7",
            class_nm: "문학 > 한국문학 > 소설",
            bookImageURL: "https://image.example/1.jpg",
            callNumbers: { callNumber: "813.7-김01ㅅ" },
          },
        },
      ],
    },
  };

  it("class_no를 kdcMainClass로 매핑하고 서지 필드를 정규화한다", () => {
    const books = normalizeBooks(docs);
    expect(books).toHaveLength(1);
    expect(books[0]).toMatchObject({
      bookname: "살인자의 기억법",
      publicationYear: "2013",
      classNo: "813.7",
      className: "문학 > 한국문학 > 소설",
      kdcMainClass: "800",
      callNumber: "813.7-김01ㅅ",
      bookImageURL: "https://image.example/1.jpg",
    });
  });

  it("class_no가 비어 있으면 000(미분류)으로 안전 매핑한다", () => {
    const books = normalizeBooks({
      response: { docs: [{ doc: { bookname: "미분류 도서", class_no: "문학" } }] },
    });
    expect(books[0]?.kdcMainClass).toBe("000");
  });

  it("bookname이 없는 항목은 버린다", () => {
    expect(normalizeBooks({ response: { docs: [{ doc: { authors: "무명" } }] } })).toEqual([]);
  });

  it("단일 doc 객체 응답도 배열로 처리한다", () => {
    const books = normalizeBooks({
      response: { docs: { doc: { bookname: "단일 도서", class_no: "900" } } },
    });
    expect(books.map((book) => book.bookname)).toEqual(["단일 도서"]);
  });
});

describe("normalize.normalizeDistricts", () => {
  it("세부지역 배열 응답을 정규화한다", () => {
    const districts = normalizeDistricts([
      { code: "11210", name: "관악구" },
      { dtl_region: "11200", label: "강남구" },
    ]);
    expect(districts).toEqual([
      { code: "11210", name: "관악구" },
      { code: "11200", name: "강남구" },
    ]);
  });

  it("districts 봉투와 문자열 항목을 방어적으로 처리한다", () => {
    expect(normalizeDistricts({ districts: ["관악구"] })).toEqual([{ code: "", name: "관악구" }]);
  });
});

describe("normalize.errorBody", () => {
  it("기본 메시지는 키 값·URL을 포함하지 않는다", () => {
    const body = errorBody("UPSTREAM_ERROR");
    expect(body.error.code).toBe("UPSTREAM_ERROR");
    expect(body.error.message).not.toMatch(/https?:\/\//);
  });

  it("전달된 메시지의 URL·authKey를 제거한다", () => {
    const body = errorBody("UPSTREAM_ERROR", "failed https://up.example?authKey=SECRET raw");
    expect(body.error.message).not.toContain("SECRET");
    expect(body.error.message).not.toContain("https://");
    expect(body.error.message).toContain("failed");
  });
});
