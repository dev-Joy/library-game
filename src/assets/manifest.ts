/**
 * 에셋 매니페스트: 모든 이미지/폰트는 CC0 또는 무료 라이선스만 등록하고
 * `license`·`source`를 필수로 기록한다.
 */

export type AssetType = "image" | "json" | "binary" | "aseprite" | "fontface";

export interface AssetManifestEntry {
  name: string;
  type: AssetType;
  src: string;
  license: string;
  source: string;
}

export const FREE_LICENSES: readonly string[] = ["CC0-1.0", "CC-BY-4.0", "OFL-1.1", "MIT"];

const VALID_TYPES: readonly AssetType[] = ["image", "json", "binary", "aseprite", "fontface"];

/**
 * 런타임에 생성한 CC0 스프라이트 시트(dataURL) 매니페스트.
 * 외부 CC0 아틀라스 대신 저장소 내 캔버스 페인터로 생성한 결과를 사용한다.
 */
export function createRuntimeSpriteManifest(dataUrl: string): AssetManifestEntry {
  return {
    name: "sprites.procedural",
    type: "image",
    src: dataUrl,
    license: "CC0-1.0",
    source: "generated in-repo: src/assets/spritePainter.ts",
  };
}

/** 매니페스트 항목을 검증하고 문제 목록을 반환한다(문제 없으면 빈 배열). */
export function validateManifest(entries: readonly AssetManifestEntry[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();

  entries.forEach((entry, index) => {
    const label = entry.name?.trim() ? `"${entry.name}"` : `#${index}`;

    if (!entry.name?.trim()) {
      problems.push(`${label}: name이 비어 있습니다.`);
    } else if (seen.has(entry.name)) {
      problems.push(`${label}: name이 중복되었습니다.`);
    } else {
      seen.add(entry.name);
    }

    if (!VALID_TYPES.includes(entry.type)) {
      problems.push(`${label}: type "${entry.type}"은(는) 지원되지 않습니다.`);
    }
    if (!entry.src?.trim()) {
      problems.push(`${label}: src가 비어 있습니다.`);
    }
    if (!entry.license?.trim()) {
      problems.push(`${label}: license가 비어 있습니다.`);
    } else if (!FREE_LICENSES.includes(entry.license)) {
      problems.push(`${label}: license "${entry.license}"은(는) 무료/CC0 라이선스가 아닙니다.`);
    }
    if (!entry.source?.trim()) {
      problems.push(`${label}: source가 비어 있습니다.`);
    }
  });

  return problems;
}
