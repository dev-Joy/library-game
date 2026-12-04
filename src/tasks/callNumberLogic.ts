/** 청구기호(KDC 분류기호 + 저자기호) 생성·검증 순수 로직. */
import type { CallNumber } from "../types/game";
import { isValidClassNo } from "../data/kdc";

const CHO = [
  "ㄱ",
  "ㄲ",
  "ㄴ",
  "ㄷ",
  "ㄸ",
  "ㄹ",
  "ㅁ",
  "ㅂ",
  "ㅃ",
  "ㅅ",
  "ㅆ",
  "ㅇ",
  "ㅈ",
  "ㅉ",
  "ㅊ",
  "ㅋ",
  "ㅌ",
  "ㅍ",
  "ㅎ",
] as const;

const HANGUL_BASE = 0xac00;
const HANGUL_LAST = 0xd7a3;

function firstHangulSyllable(value: string): string | null {
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code >= HANGUL_BASE && code <= HANGUL_LAST) {
      return char;
    }
  }
  return null;
}

function initialOf(char: string): string {
  const code = char.charCodeAt(0);
  if (code >= HANGUL_BASE && code <= HANGUL_LAST) {
    return CHO[Math.floor((code - HANGUL_BASE) / 588)] ?? "ㅇ";
  }
  const upper = char.toUpperCase();
  return /[A-Z]/.test(upper) ? upper : "ㅇ";
}

function firstLatinLetter(value: string): string | null {
  const match = value.match(/[A-Za-z]/);
  return match ? match[0].toUpperCase() : null;
}

function authorNameOf(authors: string): string {
  const first = authors.split(/[,;/]/)[0] ?? authors;
  return first
    .replace(/\(.*?\)/g, " ")
    .replace(/\s*(지음|지은|글|저|엮음|옮김|감수|기획|외)\s*$/u, "")
    .trim();
}

/**
 * 저자기호: 한글 성 1자 + 초성코드 2자리 + 서명 초성 (예: 김01ㅅ).
 * 비한글 저자는 영문 첫 대문자 + "00" (예: A00).
 */
export function authorMarkOf(authors: string, title: string): string {
  const name = authorNameOf(authors);
  const surname = firstHangulSyllable(name);
  if (surname) {
    const code = String(CHO.indexOf(initialOf(surname) as (typeof CHO)[number]) + 1).padStart(
      2,
      "0",
    );
    const titleInitial = firstHangulSyllable(title);
    const mark = titleInitial ? initialOf(titleInitial) : "ㅇ";
    return `${surname}${code}${mark}`;
  }
  const latin = firstLatinLetter(name) ?? "X";
  return `${latin}00`;
}

export function buildCallNumber(
  classNo: string | null | undefined,
  authors: string,
  title: string,
): CallNumber {
  const trimmed = (classNo ?? "").trim();
  const kdcCode = isValidClassNo(trimmed) ? trimmed : "000";
  const authorMark = authorMarkOf(authors, title);
  return {
    kdcCode,
    authorMark,
    fullLabel: `${kdcCode}-${authorMark}`,
  };
}

export interface CallNumberValidation {
  ok: boolean;
  wrongPart?: "kdc" | "author";
}

function compact(value: string): string {
  return value.replace(/\s+/g, "").replace(/_/g, "-");
}

/** 사용자가 조합·선택한 라벨을 정답 청구기호와 비교한다. */
export function validateCallNumber(input: string, expected: CallNumber): CallNumberValidation {
  const cleaned = compact(input);
  if (cleaned === compact(expected.fullLabel)) {
    return { ok: true };
  }
  const separator = cleaned.indexOf("-");
  if (separator < 0) {
    return { ok: false, wrongPart: "kdc" };
  }
  const kdcPart = cleaned.slice(0, separator);
  const authorPart = cleaned.slice(separator + 1);
  if (kdcPart !== expected.kdcCode) {
    return { ok: false, wrongPart: "kdc" };
  }
  if (authorPart !== expected.authorMark) {
    return { ok: false, wrongPart: "author" };
  }
  return { ok: true };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(rand() * (i + 1))));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function distractorPool(expected: CallNumber): string[] {
  const kdcVariants: string[] = [];
  const head = expected.kdcCode.charAt(0);
  for (const digit of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]) {
    if (digit !== head) {
      kdcVariants.push(`${digit}${expected.kdcCode.slice(1)}`);
    }
  }

  const authorVariants: string[] = [];
  const codeMatch = expected.authorMark.match(/^(.{1})(\d{2})(.*)$/u);
  if (codeMatch) {
    const [, surname, code, tail] = codeMatch;
    for (const offset of [1, 2, 7]) {
      const nextCode = String((Number(code) + offset) % 100).padStart(2, "0");
      authorVariants.push(`${surname}${nextCode}${tail}`);
    }
    const otherInitial = CHO.find((cho) => cho !== tail) ?? "ㅁ";
    authorVariants.push(`${surname}${code}${otherInitial}`);
  } else {
    authorVariants.push(`${expected.authorMark}9`, `Z${expected.authorMark.slice(1)}`);
  }

  return [
    ...kdcVariants.map((kdc) => `${kdc}-${expected.authorMark}`),
    ...authorVariants.map((author) => `${expected.kdcCode}-${author}`),
  ];
}

/**
 * 정답 1개를 정확히 포함하고 중복 없는 라벨 선택지 n개를 만든다.
 * (오답은 KDC 분류기호 또는 저자기호 한 부분만 바꾼다.)
 */
export function makeLabelChoices(expected: CallNumber, rand: () => number, n = 3): string[] {
  const count = Math.max(1, Math.floor(n));
  const choices = new Set<string>([expected.fullLabel]);
  const pool = shuffle(distractorPool(expected), rand);
  for (const candidate of pool) {
    if (choices.size >= count) {
      break;
    }
    if (candidate !== expected.fullLabel) {
      choices.add(candidate);
    }
  }
  let suffix = 0;
  while (choices.size < count) {
    suffix += 1;
    choices.add(`${expected.fullLabel}-${suffix}`);
  }
  return shuffle([...choices], rand);
}
