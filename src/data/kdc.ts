/** KDC(한국십진분류법) 대분류 순수 로직. */

export interface KdcMainClass {
  code: string;
  name: string;
}

export const KDC_MAIN_CLASSES: readonly KdcMainClass[] = [
  { code: "000", name: "총류" },
  { code: "100", name: "철학" },
  { code: "200", name: "종교" },
  { code: "300", name: "사회과학" },
  { code: "400", name: "자연과학" },
  { code: "500", name: "기술과학" },
  { code: "600", name: "예술" },
  { code: "700", name: "언어" },
  { code: "800", name: "문학" },
  { code: "900", name: "역사" },
];

/** "813.7" → "800". 숫자로 시작하지 않거나 비어 있으면 "000"(미분류). */
export function kdcMainClassOf(classNo: string | null | undefined): string {
  const trimmed = (classNo ?? "").trim();
  const first = trimmed.charAt(0);
  if (first < "0" || first > "9") {
    return "000";
  }
  return `${first}00`;
}

export function kdcClassNameOf(main: string): string {
  return KDC_MAIN_CLASSES.find((entry) => entry.code === main)?.name ?? "미분류";
}

/** KDC 분류기호 형식(3자리 정수 + 선택적 소수) 검사. */
export function isValidClassNo(value: string | null | undefined): boolean {
  return /^[0-9]{3}(\.[0-9]+)?$/.test((value ?? "").trim());
}
