import { describe, expect, it } from "vitest";
import { PATRON_TYPES } from "../src/data/patrons";

describe("관찰 단서(FR-7)", () => {
  it("모든 이용자 유형이 최소 2개의 관찰 단서를 가진다", () => {
    for (const type of PATRON_TYPES) {
      expect(type.clues.length).toBeGreaterThanOrEqual(2);
      for (const clue of type.clues) {
        expect(clue.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("단서는 유형별로 서로 다르다", () => {
    const fingerprints = PATRON_TYPES.map((type) => type.clues.join("|"));
    expect(new Set(fingerprints).size).toBe(fingerprints.length);
  });
});
