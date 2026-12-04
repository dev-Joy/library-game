/** 브라우저 → 로컬 프록시 클라이언트. (인증키는 클라이언트에 존재하지 않는다) */
import { REGIONS } from "../data/regions";
import type {
  ApiErrorBody,
  BookRecord,
  DistrictInfo,
  ItemsResult,
  LibsResult,
  RegionInfo,
} from "../types/library";

export class LibraryApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "LibraryApiError";
    this.code = code;
  }
}

async function requestJson<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { headers: { accept: "application/json" } });
  } catch {
    throw new LibraryApiError(
      "NETWORK_ERROR",
      "네트워크에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errorBody = (payload as ApiErrorBody | null)?.error;
    throw new LibraryApiError(
      errorBody?.code ?? "UPSTREAM_ERROR",
      errorBody?.message ?? "요청을 처리하지 못했습니다.",
    );
  }
  if (payload === null || typeof payload !== "object") {
    throw new LibraryApiError("UPSTREAM_ERROR", "응답 형식이 올바르지 않습니다.");
  }
  return payload as T;
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && String(value).trim() !== "") {
      search.set(key, String(value));
    }
  }
  return search.toString();
}

/** 시도 목록은 정적 데이터(공식 17개 시도 코드, 세종 포함)를 사용한다. */
export async function fetchRegions(): Promise<RegionInfo[]> {
  return REGIONS.map((region) => ({ ...region }));
}

export async function fetchDistricts(region: string): Promise<DistrictInfo[]> {
  const response = await requestJson<{ districts?: DistrictInfo[] }>(
    `/api/library/regions?${query({ region })}`,
  );
  return Array.isArray(response.districts) ? response.districts : [];
}

export async function fetchLibraries(input: {
  region: string;
  dtlRegion?: string;
  pageNo?: number;
  pageSize?: number;
}): Promise<LibsResult> {
  const response = await requestJson<LibsResult>(
    `/api/library/libs?${query({
      region: input.region,
      dtl_region: input.dtlRegion,
      pageNo: input.pageNo ?? 1,
      pageSize: input.pageSize ?? 100,
    })}`,
  );
  const numFound =
    typeof response.numFound === "number" ? response.numFound : (response.libs?.length ?? 0);
  return {
    numFound,
    resultNum: typeof response.resultNum === "number" ? response.resultNum : numFound,
    libs: Array.isArray(response.libs) ? response.libs : [],
  };
}

/**
 * 소장 장서를 조회한다. 0건이면 인기대출도서로 폴백하고 source를 표시한다.
 * 폴백도 실패하면 원래의 빈 소장 결과를 그대로 돌려준다.
 */
export async function fetchBooks(
  libCode: string,
  pageNo = 1,
  pageSize = 50,
  ctx?: { region?: string; dtlRegion?: string },
): Promise<ItemsResult> {
  const result = await requestJson<ItemsResult>(
    `/api/library/items?${query({ libCode, pageNo, pageSize })}`,
  );
  const holdings: ItemsResult = {
    libCode: result.libCode || libCode,
    libName: result.libName ?? "",
    numFound: typeof result.numFound === "number" ? result.numFound : (result.books?.length ?? 0),
    books: Array.isArray(result.books) ? result.books : [],
    source: "holdings",
  };
  if (holdings.books.length > 0) {
    return holdings;
  }

  try {
    const popular = await fetchPopular({ region: ctx?.region, dtlRegion: ctx?.dtlRegion });
    return {
      ...holdings,
      numFound: popular.length,
      books: popular,
      source: "popular-fallback",
    };
  } catch {
    return holdings;
  }
}

export async function fetchPopular(input: {
  region?: string;
  dtlRegion?: string;
}): Promise<BookRecord[]> {
  const response = await requestJson<{ books?: BookRecord[] }>(
    `/api/library/popular?${query({
      region: input.region,
      dtl_region: input.dtlRegion,
      pageNo: 1,
      pageSize: 30,
    })}`,
  );
  return Array.isArray(response.books) ? response.books : [];
}
