/** 시도 코드(17개, 세종 포함) 및 주소 파싱 기반 세부지역 폴백 (순수 모듈). */
import type { DistrictInfo, LibraryInfo, RegionInfo } from "../types/library";

export const REGIONS: readonly RegionInfo[] = [
  { code: "11", name: "서울" },
  { code: "21", name: "부산" },
  { code: "22", name: "대구" },
  { code: "23", name: "인천" },
  { code: "24", name: "광주" },
  { code: "25", name: "대전" },
  { code: "26", name: "울산" },
  { code: "29", name: "세종" },
  { code: "31", name: "경기" },
  { code: "32", name: "강원" },
  { code: "33", name: "충북" },
  { code: "34", name: "충남" },
  { code: "35", name: "전북" },
  { code: "36", name: "전남" },
  { code: "37", name: "경북" },
  { code: "38", name: "경남" },
  { code: "39", name: "제주" },
];

const SIDO_SUFFIXES = ["특별시", "광역시", "특별자치시", "특별자치도", "도"];

function districtNameOf(address: string): string | null {
  const tokens = address.trim().split(/\s+/);
  for (const token of tokens) {
    if (!/(시|군|구)$/.test(token)) {
      continue;
    }
    if (SIDO_SUFFIXES.some((suffix) => token.endsWith(suffix))) {
      continue;
    }
    return token;
  }
  return null;
}

/**
 * `/dtlAreaJson` 실호출 실패 시 사용할 주소 파싱 폴백.
 * 주소에서 구/시/군 이름만 추출하며 세부지역 5자리 코드는 알 수 없으므로 code는 빈 문자열이다.
 */
export function districtsFromLibraries(libs: LibraryInfo[]): DistrictInfo[] {
  const seen = new Set<string>();
  const districts: DistrictInfo[] = [];
  for (const lib of libs) {
    const name = districtNameOf(lib.address);
    if (!name || seen.has(name)) {
      continue;
    }
    seen.add(name);
    districts.push({ code: "", name });
  }
  return districts;
}
