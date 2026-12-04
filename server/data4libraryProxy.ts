/**
 * 도서관 정보나루 Open API 로컬 프록시 (Vite dev/preview 미들웨어).
 * 인증키는 서버 프로세스에서만 주입하며 응답·로그에 노출하지 않는다.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Connect, Plugin } from "vite";
import { loadEnv } from "vite";
import type { BookRecord, DistrictInfo, ItemsResult, LibsResult } from "../src/types/library";
import {
  errorBody,
  normalizeBooks,
  normalizeDistricts,
  normalizeLibs,
} from "./normalize.ts";

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ProxyOptions {
  apiKey: string;
  upstreamBase?: string;
  siteBase?: string;
  timeoutMs?: number;
  cacheTtlMs?: number;
  now?: () => number;
  fetchImpl?: FetchLike;
}

class TimeoutError extends Error {}
class UpstreamError extends Error {}

const DEFAULT_UPSTREAM = "http://data4library.kr/api";
const DEFAULT_SITE = "https://www.data4library.kr";
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
// data4library WAF는 기본 Node UA·accept(application/json)를 406으로 거절한다.
const UPSTREAM_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

function trimSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.writableEnded) {
    return;
  }
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

function sendError(res: ServerResponse, status: number, code: string, message?: string): void {
  sendJson(res, status, errorBody(code, message));
}

function asPositiveInt(value: string | null, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function numOf(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
}

function strOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function responseRoot(payload: unknown): Record<string, unknown> {
  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    const inner = record.response;
    if (typeof inner === "object" && inner !== null) {
      return inner as Record<string, unknown>;
    }
    return record;
  }
  return {};
}

function twoDigit(value: number): string {
  return String(value).padStart(2, "0");
}

function dateRange(nowMs: number): { startDt: string; endDt: string } {
  const end = new Date(nowMs);
  const start = new Date(nowMs - 30 * 24 * 60 * 60 * 1000);
  const format = (date: Date): string =>
    `${date.getFullYear()}-${twoDigit(date.getMonth() + 1)}-${twoDigit(date.getDate())}`;
  return { startDt: format(start), endDt: format(end) };
}

interface CachedEntry {
  expiresAt: number;
  body: string;
}

export function createLibraryProxyHandler(options: ProxyOptions): Connect.NextHandleFunction {
  const apiKey = options.apiKey.trim();
  const upstreamBase = trimSlash(options.upstreamBase ?? DEFAULT_UPSTREAM);
  const siteBase = trimSlash(options.siteBase ?? DEFAULT_SITE);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const cache = new Map<string, CachedEntry>();

  function cacheKey(pathname: string, search: URLSearchParams): string {
    const entries = [...search.entries()]
      .filter(([key]) => key !== "authKey")
      .sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
    return `${pathname}?${entries.map(([key, value]) => `${key}=${value}`).join("&")}`;
  }

  async function fetchUpstream(
    base: string,
    pathname: string,
    params: Record<string, string>,
  ): Promise<unknown> {
    const url = new URL(`${base}${pathname}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== "") {
        url.searchParams.set(key, value);
      }
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url.toString(), {
        signal: controller.signal,
        headers: { "user-agent": UPSTREAM_USER_AGENT },
      });
      if (!response.ok) {
        throw new UpstreamError("upstream status");
      }
      const text = await response.text();
      const payload = JSON.parse(text) as unknown;
      const root = responseRoot(payload);
      const errCode = root.errCode;
      if (typeof errCode === "string" && errCode.trim() !== "" && errCode !== "0") {
        throw new UpstreamError("upstream error body");
      }
      return payload;
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === "AbortError")
      ) {
        throw new TimeoutError("upstream timeout");
      }
      if (error instanceof UpstreamError) {
        throw error;
      }
      throw new UpstreamError("upstream error");
    } finally {
      clearTimeout(timer);
    }
  }

  function readCache(key: string): unknown | undefined {
    const entry = cache.get(key);
    if (!entry) {
      return undefined;
    }
    if (entry.expiresAt <= now()) {
      cache.delete(key);
      return undefined;
    }
    try {
      return JSON.parse(entry.body) as unknown;
    } catch {
      cache.delete(key);
      return undefined;
    }
  }

  function writeCache(key: string, body: unknown): void {
    cache.set(key, {
      expiresAt: now() + cacheTtlMs,
      body: JSON.stringify(body),
    });
  }

  async function cached(key: string, produce: () => Promise<unknown>): Promise<unknown> {
    const hit = readCache(key);
    if (hit !== undefined) {
      return hit;
    }
    const body = await produce();
    writeCache(key, body);
    return body;
  }

  async function handle(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const pathname = url.pathname;
    const search = url.searchParams;

    if (pathname === "/api/library/health") {
      sendJson(res, 200, { ok: true, hasKey: apiKey.length > 0 });
      return;
    }

    if (pathname === "/api/library/regions") {
      const region = (search.get("region") ?? "").trim();
      if (!region) {
        sendError(res, 400, "BAD_REQUEST");
        return;
      }
      const key = cacheKey(pathname, new URLSearchParams({ region }));
      try {
        const payload = await cached(key, () =>
          fetchUpstream(siteBase, "/dtlAreaJson", { region }),
        );
        const districts: DistrictInfo[] = normalizeDistricts(payload);
        sendJson(res, 200, { districts });
      } catch {
        // 세부지역 조회 실패는 치명적이지 않으므로 빈 목록으로 폴백한다.
        sendJson(res, 200, { districts: [] });
      }
      return;
    }

    if (
      pathname === "/api/library/libs" ||
      pathname === "/api/library/items" ||
      pathname === "/api/library/popular"
    ) {
      if (!apiKey) {
        sendError(res, 503, "ENV_KEY_MISSING");
        return;
      }
    }

    if (pathname === "/api/library/libs") {
      const region = (search.get("region") ?? "").trim();
      const libCode = (search.get("libCode") ?? "").trim();
      if (!region && !libCode) {
        sendError(res, 400, "BAD_REQUEST");
        return;
      }
      const params: Record<string, string> = {
        authKey: apiKey,
        format: "json",
        region,
        dtl_region: (search.get("dtl_region") ?? "").trim(),
        libCode,
        pageNo: String(asPositiveInt(search.get("pageNo"), 1)),
        pageSize: String(asPositiveInt(search.get("pageSize"), 100)),
      };
      const key = cacheKey(pathname, new URLSearchParams(params));
      const payload = await cached(key, () => fetchUpstream(upstreamBase, "/libSrch", params));
      const libs = normalizeLibs(payload);
      const root = responseRoot(payload);
      const numFound = numOf(root.resultNum ?? root.numFound, libs.length);
      const result: LibsResult = {
        numFound,
        resultNum: numFound,
        libs,
      };
      sendJson(res, 200, result);
      return;
    }

    if (pathname === "/api/library/items") {
      const libCode = (search.get("libCode") ?? "").trim();
      if (!libCode) {
        sendError(res, 400, "BAD_REQUEST");
        return;
      }
      const params: Record<string, string> = {
        authKey: apiKey,
        format: "json",
        libCode,
        type: "ALL",
        pageNo: String(asPositiveInt(search.get("pageNo"), 1)),
        pageSize: String(asPositiveInt(search.get("pageSize"), 50)),
      };
      const key = cacheKey(pathname, new URLSearchParams(params));
      const payload = await cached(key, () => fetchUpstream(upstreamBase, "/itemSrch", params));
      const root = responseRoot(payload);
      const books: BookRecord[] = normalizeBooks(payload);
      const result: ItemsResult = {
        libCode: strOf(root.libCode) || libCode,
        libName: strOf(root.libNm),
        numFound: numOf(root.numFound ?? root.resultNum, books.length),
        books,
        source: "holdings",
      };
      sendJson(res, 200, result);
      return;
    }

    if (pathname === "/api/library/popular") {
      const region = (search.get("region") ?? "").trim();
      const dtlRegion = (search.get("dtl_region") ?? "").trim();
      const params: Record<string, string> = {
        authKey: apiKey,
        format: "json",
        pageNo: String(asPositiveInt(search.get("pageNo"), 1)),
        pageSize: String(asPositiveInt(search.get("pageSize"), 30)),
        region,
        dtl_region: dtlRegion,
      };
      // loanItemSrch는 libCode를 받지 않는다. 지역 조건도 없으면 최근 30일 조건을 주입한다.
      if (!region && !dtlRegion) {
        const range = dateRange(now());
        params.startDt = range.startDt;
        params.endDt = range.endDt;
      }
      const key = cacheKey(pathname, new URLSearchParams(params));
      const payload = await cached(key, () =>
        fetchUpstream(upstreamBase, "/loanItemSrch", params),
      );
      const books = normalizeBooks(payload);
      sendJson(res, 200, { numFound: books.length, books });
      return;
    }

    sendError(res, 404, "NOT_FOUND");
  }

  return (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/library/")) {
      next();
      return;
    }
    void handle(req, res, url).catch((error: unknown) => {
      // async 핸들러 reject는 반드시 여기서 종결한다(원문·키 미노출).
      if (error instanceof TimeoutError) {
        sendError(res, 502, "UPSTREAM_TIMEOUT");
        return;
      }
      sendError(res, 502, "UPSTREAM_ERROR");
    });
  };
}

/** Vite dev/preview 서버 공용 플러그인. `.env`의 키를 서버 측에서만 읽는다. */
export function createLibraryProxyPlugin(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), "");
  const apiKey = env.DATA4LIBRARY_API_KEY ?? process.env.DATA4LIBRARY_API_KEY ?? "";
  const options: ProxyOptions = {
    apiKey,
    upstreamBase: env.DATA4LIBRARY_UPSTREAM ?? undefined,
    siteBase: env.DATA4LIBRARY_SITE ?? undefined,
  };

  return {
    name: "data4library-proxy",
    configureServer(server) {
      server.middlewares.use(createLibraryProxyHandler(options));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createLibraryProxyHandler(options));
    },
  };
}
