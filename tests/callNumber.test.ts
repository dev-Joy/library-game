import { describe, expect, it } from "vitest";
import {
  authorMarkOf,
  buildCallNumber,
  makeLabelChoices,
  validateCallNumber,
} from "../src/tasks/callNumberLogic";

describe("authorMarkOf", () => {
  it("한글 성 1자 + 초성코드 2자리 + 서명 초성을 만든다", () => {
    expect(authorMarkOf("김영하 지음", "살인자의 기억법")).toBe("김01ㅅ");
  });

  it("여러 저자 중 첫 저자를 사용하고 조사·역할어를 제거한다", () => {
    expect(authorMarkOf("박경리, 김동인", "토지")).toMatch(/^박\d{2}ㅌ$/u);
  });

  it("비한글 저자는 영문 첫 대문자 + 00으로 처리한다", () => {
    expect(authorMarkOf("haruki murakami", "Norwegian Wood")).toBe("H00");
    expect(authorMarkOf("오르한 파묵", "내 이름은 빨강")).toMatch(/^오\d{2}ㄴ$/u);
  });

  it("저자가 비어 있어도 안전한 값을 반환한다", () => {
    expect(authorMarkOf("", "제목")).toBe("X00");
  });
});

describe("buildCallNumber", () => {
  it("유효한 class_no와 저자기호를 조합한다", () => {
    const callNumber = buildCallNumber("813.7", "김영하", "살인자의 기억법");
    expect(callNumber).toEqual({
      kdcCode: "813.7",
      authorMark: "김01ㅅ",
      fullLabel: "813.7-김01ㅅ",
    });
  });

  it("class_no가 유효하지 않으면 000으로 폴백한다", () => {
    const callNumber = buildCallNumber("문학", "김영하", "살인자의 기억법");
    expect(callNumber.kdcCode).toBe("000");
    expect(callNumber.fullLabel.startsWith("000-")).toBe(true);
  });
});

describe("validateCallNumber", () => {
  const expected = buildCallNumber("813.7", "김영하", "살인자의 기억법");

  it("정확한 라벨은 통과한다(공백 허용)", () => {
    expect(validateCallNumber("813.7-김01ㅅ", expected)).toEqual({ ok: true });
    expect(validateCallNumber(" 813.7 - 김01ㅅ ", expected)).toEqual({ ok: true });
  });

  it("분류기호가 다르면 wrongPart=kdc", () => {
    expect(validateCallNumber("800-김01ㅅ", expected)).toEqual({ ok: false, wrongPart: "kdc" });
  });

  it("저자기호가 다르면 wrongPart=author", () => {
    expect(validateCallNumber("813.7-김02ㅅ", expected)).toEqual({
      ok: false,
      wrongPart: "author",
    });
  });

  it("구분자가 없으면 kdc 오류로 판정한다", () => {
    expect(validateCallNumber("813.7김01ㅅ", expected)).toEqual({ ok: false, wrongPart: "kdc" });
  });
});

describe("makeLabelChoices", () => {
  const expected = buildCallNumber("813.7", "김영하", "살인자의 기억법");

  it("정답 1개를 정확히 포함하고 중복이 없다", () => {
    const choices = makeLabelChoices(expected, () => 0.42, 3);
    expect(choices).toHaveLength(3);
    expect(new Set(choices).size).toBe(3);
    expect(choices.filter((choice) => choice === expected.fullLabel)).toHaveLength(1);
  });

  it("요청한 개수만큼 정답 포함 선택지를 만든다", () => {
    const choices = makeLabelChoices(expected, () => 0.8, 5);
    expect(choices).toHaveLength(5);
    expect(new Set(choices).size).toBe(5);
    expect(choices).toContain(expected.fullLabel);
  });
});
