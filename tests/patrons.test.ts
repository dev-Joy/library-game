import { describe, expect, it } from "vitest";
import { COMPLAINTS, PATRON_TYPES, pickComplaint } from "../src/data/patrons";
import type { PatronTypeId } from "../src/types/game";

const EXPECTED_IDS: PatronTypeId[] = [
  "expert",
  "indecisive",
  "impatient",
  "nitpicker",
  "arrogant",
  "cheerful",
  "gentle",
  "skeptical",
  "demanding",
  "with_child",
];

describe("PATRON_TYPES", () => {
  it("10개 이용자 유형을 중복 없이 정의한다", () => {
    expect(PATRON_TYPES).toHaveLength(10);
    expect(new Set(PATRON_TYPES.map((type) => type.id)).size).toBe(10);
    expect(PATRON_TYPES.map((type) => type.id).sort()).toEqual([...EXPECTED_IDS].sort());
  });

  it("지침의 특징·대응 요령을 반영한다", () => {
    const expert = PATRON_TYPES.find((type) => type.id === "expert");
    expect(expert?.trait).toBe("과시형");
    expect(expert?.guidance).toContain("반론 금지");

    const gentle = PATRON_TYPES.find((type) => type.id === "gentle");
    expect(gentle?.guidance).toContain("무응답을 해결로 착각 금지");

    const withChild = PATRON_TYPES.find((type) => type.id === "with_child");
    expect(withChild?.guidance).toContain("어린이 배려");
  });
});

describe("COMPLAINTS", () => {
  it("최소 10건이며 모든 유형이 최소 1건의 민원을 가진다", () => {
    expect(COMPLAINTS.length).toBeGreaterThanOrEqual(10);
    const covered = new Set(COMPLAINTS.map((complaint) => complaint.patronTypeId));
    for (const id of EXPECTED_IDS) {
      expect(covered.has(id)).toBe(true);
    }
  });

  it("민원마다 3~4개 선택지와 정답 정확히 1개를 가진다", () => {
    for (const complaint of COMPLAINTS) {
      expect(complaint.choices.length).toBeGreaterThanOrEqual(3);
      expect(complaint.choices.length).toBeLessThanOrEqual(4);
      const recommended = complaint.choices.filter((choice) => choice.isRecommended);
      expect(recommended).toHaveLength(1);
      expect(complaint.choices.filter((choice) => !choice.isRecommended).length).toBeGreaterThanOrEqual(1);
      expect(new Set(complaint.choices.map((choice) => choice.id)).size).toBe(complaint.choices.length);
    }
  });

  it("모든 오답은 만족도를 떨어뜨리고 정답은 떨어뜨리지 않는다", () => {
    for (const complaint of COMPLAINTS) {
      for (const choice of complaint.choices) {
        if (choice.isRecommended) {
          expect(choice.satisfactionDelta).toBeGreaterThanOrEqual(0);
        } else {
          expect(choice.satisfactionDelta).toBeLessThan(0);
        }
        expect(choice.feedback.length).toBeGreaterThan(0);
      }
    }
  });

  it("온순형 민원에는 침묵/무응답을 해결로 처리하는 오답 선택지가 있다", () => {
    const gentleComplaints = COMPLAINTS.filter(
      (complaint) => complaint.patronTypeId === "gentle",
    );
    expect(gentleComplaints.length).toBeGreaterThanOrEqual(1);
    for (const complaint of gentleComplaints) {
      const trap = complaint.choices.find(
        (choice) =>
          !choice.isRecommended &&
          /(침묵|무응답|해결된 것으로|해결로 착각|종결)/u.test(choice.text + choice.feedback),
      );
      expect(trap).toBeDefined();
    }
  });
});

describe("pickComplaint", () => {
  it("rand 값에 따라 민원을 고르고 excludeId는 제외한다", () => {
    const first = pickComplaint(() => 0);
    expect(first).toBe(COMPLAINTS[0]);

    const excluded = first.id;
    for (let i = 0; i < 20; i += 1) {
      expect(pickComplaint(() => i / 20, excluded).id).not.toBe(excluded);
    }
  });

  it("rand가 1이어도 범위를 벗어나지 않는다", () => {
    const picked = pickComplaint(() => 1);
    expect(COMPLAINTS).toContain(picked);
  });
});
