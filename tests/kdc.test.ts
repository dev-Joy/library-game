import { describe, expect, it } from "vitest";
import {
  KDC_MAIN_CLASSES,
  isValidClassNo,
  kdcMainClassOf,
  kdcClassNameOf,
} from "../src/data/kdc";

describe("KDC 대분류", () => {
  it("000 총류부터 900 역사까지 10개 대분류를 정의한다", () => {
    expect(KDC_MAIN_CLASSES).toHaveLength(10);
    expect(KDC_MAIN_CLASSES[0]).toEqual({ code: "000", name: "총류" });
    expect(KDC_MAIN_CLASSES[9]).toEqual({ code: "900", name: "역사" });
  });

  it("class_no 첫 자리로 대분류를 계산한다", () => {
    expect(kdcMainClassOf("813.7")).toBe("800");
    expect(kdcMainClassOf("025.1")).toBe("000");
    expect(kdcMainClassOf("900")).toBe("900");
  });

  it("빈 값·공백·문자로 시작하면 000으로 폴백한다", () => {
    expect(kdcMainClassOf("")).toBe("000");
    expect(kdcMainClassOf("   ")).toBe("000");
    expect(kdcMainClassOf(undefined)).toBe("000");
    expect(kdcMainClassOf("문학")).toBe("000");
  });

  it("대분류 코드의 이름을 반환하고 미지의 코드는 미분류로 처리한다", () => {
    expect(kdcClassNameOf("800")).toBe("문학");
    expect(kdcClassNameOf("500")).toBe("기술과학");
    expect(kdcClassNameOf("123")).toBe("미분류");
  });

  it("KDC 분류기호 형식을 검증한다", () => {
    expect(isValidClassNo("813.7")).toBe(true);
    expect(isValidClassNo(" 813 ")).toBe(true);
    expect(isValidClassNo("8137")).toBe(false);
    expect(isValidClassNo("81.3")).toBe(false);
    expect(isValidClassNo("")).toBe(false);
    expect(isValidClassNo("ABC")).toBe(false);
  });
});
