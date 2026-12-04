/**
 * 도서관 정보나루 응답 정규화 유틸리티.
 * 순수 모듈: Node/DOM API(fetch, document 등)를 사용하지 않는다.
 */
import type { BookRecord, DistrictInfo, LibraryInfo } from "../src/types/library";
import { kdcMainClassOf } from "../src/data/kdc.ts";

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown, fallback = ""): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return fallback;
}

/** 단일 객체/배열 편차를 항상 배열로 정규화한다. */
export function asArray<T>(value: unknown): T[] {
  if (value === null || value === undefined) {
    return [];
  }
  return Array.isArray(value) ? (value as T[]) : [value as T];
}

/** API 응답 봉투({response:{...}})를 벗겨낸다. */
function unwrap(payload: unknown): unknown {
  if (isRecord(payload) && isRecord(payload.response)) {
    return payload.response;
  }
  return payload;
}

function pickArray(root: unknown, keys: string[]): unknown[] {
  if (Array.isArray(root)) {
    return root;
  }
  if (!isRecord(root)) {
    return [];
  }
  for (const key of keys) {
    const candidate = root[key];
    if (Array.isArray(candidate)) {
      return candidate;
    }
    if (isRecord(candidate)) {
      return [candidate];
    }
  }
  return [];
}

export function normalizeLibs(payload: unknown): LibraryInfo[] {
  const root = unwrap(payload);
  return pickArray(root, ["libs", "lib", "items", "result"])
    .map((entry): LibraryInfo | null => {
      const record = isRecord(entry) && isRecord(entry.lib) ? entry.lib : entry;
      if (!isRecord(record)) {
        return null;
      }
      const libCode = str(record.libCode ?? record.lib_code ?? record.code);
      const libName = str(record.libName ?? record.lib_name ?? record.name);
      if (!libCode && !libName) {
        return null;
      }
      return {
        libCode,
        libName,
        address: str(record.address),
        tel: str(record.tel),
        fax: str(record.fax),
        homepage: str(record.homepage),
        closed: str(record.closed),
        operatingTime: str(record.operatingTime ?? record.operating_time),
      };
    })
    .filter((lib): lib is LibraryInfo => lib !== null);
}

function callNumberOf(record: UnknownRecord): string | undefined {
  const candidate = record.callNumbers ?? record.callNumber ?? record.call_number;
  const single = asArray<unknown>(candidate)[0];
  if (typeof single === "string" && single.trim()) {
    return single.trim();
  }
  if (isRecord(single)) {
    const value = str(single.callNumber ?? single.call_no ?? single.callNumberValue);
    return value || undefined;
  }
  return undefined;
}

export function normalizeBooks(payload: unknown): BookRecord[] {
  const root = unwrap(payload);
  return pickArray(root, ["docs", "doc", "items", "books", "result"])
    .map((entry): BookRecord | null => {
      const record = isRecord(entry) && isRecord(entry.doc) ? entry.doc : entry;
      if (!isRecord(record)) {
        return null;
      }
      const bookname = str(record.bookname ?? record.bookName ?? record.title);
      if (!bookname) {
        return null;
      }
      const classNo = str(record.class_no ?? record.classNo);
      const bookImageURL = str(record.bookImageURL ?? record.bookImageUrl);
      const book: BookRecord = {
        isbn13: str(record.isbn13 ?? record.isbn),
        bookname,
        authors: str(record.authors ?? record.author),
        publisher: str(record.publisher),
        publicationYear: str(record.publication_year ?? record.publicationYear),
        classNo,
        className: str(record.class_nm ?? record.className),
        kdcMainClass: kdcMainClassOf(classNo),
      };
      const callNumber = callNumberOf(record);
      if (callNumber !== undefined) {
        book.callNumber = callNumber;
      }
      if (bookImageURL) {
        book.bookImageURL = bookImageURL;
      }
      return book;
    })
    .filter((book): book is BookRecord => book !== null);
}

export function normalizeDistricts(payload: unknown): DistrictInfo[] {
  const root = unwrap(payload);
  return pickArray(root, ["districts", "dtlAreas", "area", "result", "list"])
    .map((entry): DistrictInfo | null => {
      if (typeof entry === "string") {
        const name = entry.trim();
        return name ? { code: "", name } : null;
      }
      if (!isRecord(entry)) {
        return null;
      }
      const code = str(entry.code ?? entry.dtl_region ?? entry.areaCode ?? entry.value);
      const name = str(
        entry.name ?? entry.label ?? entry.dtl_region_name ?? entry.areaName ?? entry.text,
      );
      if (!name) {
        return null;
      }
      return { code, name };
    })
    .filter((district): district is DistrictInfo => district !== null);
}

const DEFAULT_MESSAGES: Record<string, string> = {
  ENV_KEY_MISSING:
    "도서관 정보나루 API 키가 설정되지 않았습니다. 루트 .env의 DATA4LIBRARY_API_KEY를 확인해 주세요.",
  BAD_REQUEST: "요청 파라미터가 올바르지 않습니다.",
  UPSTREAM_TIMEOUT: "도서관 정보나루 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.",
  UPSTREAM_ERROR: "도서관 정보나루 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
  NOT_FOUND: "요청한 경로를 찾을 수 없습니다.",
};

/** 키·URL·원문이 메시지에 남지 않도록 방어적으로 정리한다. */
function sanitizeMessage(message: string): string {
  return message
    .replace(/[?&]authKey=[^&\s]*/gi, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 200);
}

/** 공통 오류 응답 본문. 기본 메시지는 키·URL·원문을 포함하지 않는다. */
export function errorBody(
  code: string,
  message?: string,
): { error: { code: string; message: string } } {
  const fallback = DEFAULT_MESSAGES[code] ?? "요청을 처리하지 못했습니다.";
  const resolved = message ? sanitizeMessage(message) : fallback;
  return {
    error: {
      code,
      message: resolved || fallback,
    },
  };
}
