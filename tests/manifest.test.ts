import { describe, expect, it } from "vitest";
import {
  createRuntimeSpriteManifest,
  validateManifest,
  type AssetManifestEntry,
} from "../src/assets/manifest";

const validEntry: AssetManifestEntry = {
  name: "sprites.procedural",
  type: "image",
  src: "data:image/png;base64,AAAA",
  license: "CC0-1.0",
  source: "generated in-repo: src/assets/spritePainter.ts",
};

describe("validateManifest", () => {
  it("license/source가 채워진 CC0 항목은 통과한다", () => {
    expect(validateManifest([validEntry])).toEqual([]);
    expect(validateManifest([{ ...validEntry, license: "CC-BY-4.0" }])).toEqual([]);
    expect(validateManifest([{ ...validEntry, license: "OFL-1.1" }])).toEqual([]);
    expect(validateManifest([{ ...validEntry, license: "MIT" }])).toEqual([]);
  });

  it("중복 name을 감지한다", () => {
    const problems = validateManifest([validEntry, { ...validEntry }]);
    expect(problems.some((problem) => problem.includes("중복"))).toBe(true);
  });

  it("license/source 누락을 감지한다", () => {
    const missingLicense = validateManifest([{ ...validEntry, license: "" }]);
    expect(missingLicense.some((problem) => problem.includes("license"))).toBe(true);

    const missingSource = validateManifest([{ ...validEntry, source: "" }]);
    expect(missingSource.some((problem) => problem.includes("source"))).toBe(true);
  });

  it("무료/CC0가 아닌 license를 거부한다", () => {
    const problems = validateManifest([{ ...validEntry, license: "UNKNOWN" }]);
    expect(problems.some((problem) => problem.includes("CC0"))).toBe(true);
  });
});

describe("createRuntimeSpriteManifest", () => {
  it("절차적 시트 항목에 CC0 license와 source를 기록한다", () => {
    const entry = createRuntimeSpriteManifest("data:image/png;base64,AAAA");
    expect(entry.name).toBe("sprites.procedural");
    expect(entry.type).toBe("image");
    expect(entry.license).toBe("CC0-1.0");
    expect(entry.source).toContain("generated in-repo");
    expect(validateManifest([entry])).toEqual([]);
  });
});
