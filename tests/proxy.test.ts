import { describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createLibraryProxyHandler } from "../server/data4libraryProxy";

interface MockResult {
  status: number;
  text: string;
  headers: Record<string, string | number | readonly string[]>;
}

function invoke(
  handler: ReturnType<typeof createLibraryProxyHandler>,
  url: string,
): Promise<MockResult> {
  return new Promise<MockResult>((resolve, reject) => {
    const headers: Record<string, string | number | readonly string[]> = {};
    const res = {
      statusCode: 200,
      writableEnded: false,
      setHeader(name: string, value: string | number | readonly string[]) {
        headers[name] = value;
      },
      end(chunk?: unknown) {
        this.writableEnded = true;
        resolve({
          status: this.statusCode,
          text: chunk === undefined ? "" : String(chunk),
          headers,
        });
      },
    };
    const req = { url };
    handler(
      req as unknown as IncomingMessage,
      res as unknown as ServerResponse,
      (error?: unknown) => reject(error ?? new Error("next() called")),
    );
  });
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("data4libraryProxy", () => {
  it("health는 키 보유 여부만 노출한다", async () => {
    const handler = createLibraryProxyHandler({
      apiKey: "",
      fetchImpl: vi.fn<() => Promise<Response>>(),
    });
    const result = await invoke(handler, "/api/library/health");
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toEqual({ ok: true, hasKey: false });
  });

  it("libSrch를 호출해 단일 lib 객체를 정규화하고 인증키를 응답에 노출하지 않는다", async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn<(input: string) => Promise<Response>>(async (input) => {
      urls.push(input);
      return jsonResponse({
        response: {
          resultNum: 1,
          libs: { lib: { libCode: "1001", libName: "테스트도서관", address: "서울특별시 관악구" } },
        },
      });
    });
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/libs?region=11&dtl_region=11210");
    const body = JSON.parse(result.text);

    expect(result.status).toBe(200);
    expect(body.numFound).toBe(1);
    expect(body.libs[0].libName).toBe("테스트도서관");
    expect(urls[0]).toContain("/libSrch");
    expect(urls[0]).toContain("authKey=test-key");
    expect(urls[0]).toContain("format=json");
    expect(result.text).not.toContain("test-key");
    expect(JSON.stringify(result.headers)).not.toContain("test-key");
  });

  it("libs 응답에 resultNum을 numFound와 동일하게 포함한다", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>(async () =>
      jsonResponse({
        response: {
          resultNum: 2,
          libs: [
            { libCode: "1001", libName: "도서관A" },
            { libCode: "1002", libName: "도서관B" },
          ],
        },
      }),
    );
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/libs?region=11");
    const body = JSON.parse(result.text);

    expect(result.status).toBe(200);
    expect(body.resultNum).toBe(body.numFound);
    expect(body.resultNum).toBe(2);
  });

  it("itemSrch에 libCode와 type=ALL을 주입하고 holdings 결과를 반환한다", async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn<(input: string) => Promise<Response>>(async (input) => {
      urls.push(input);
      return jsonResponse({
        response: {
          libCode: "1001",
          libNm: "테스트도서관",
          numFound: 1,
          docs: [{ doc: { bookname: "책", class_no: "813.7", isbn13: "1" } }],
        },
      });
    });
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/items?libCode=1001");
    const body = JSON.parse(result.text);

    expect(result.status).toBe(200);
    expect(body.source).toBe("holdings");
    expect(body.books[0].kdcMainClass).toBe("800");
    expect(urls[0]).toContain("/itemSrch");
    expect(urls[0]).toContain("type=ALL");
    expect(urls[0]).toContain("libCode=1001");
  });

  it("loanItemSrch에는 libCode를 넘기지 않고, 지역이 없으면 최근 30일 조건을 주입한다", async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn<(input: string) => Promise<Response>>(async (input) => {
      urls.push(input);
      return jsonResponse({ response: { docs: [{ doc: { bookname: "인기 도서" } }] } });
    });
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      now: () => new Date("2026-12-03T00:00:00Z").getTime(),
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/popular");
    const body = JSON.parse(result.text);

    expect(result.status).toBe(200);
    expect(body.books[0].bookname).toBe("인기 도서");
    const upstream = new URL(urls[0]!);
    expect(upstream.pathname).toContain("/loanItemSrch");
    expect(upstream.searchParams.has("libCode")).toBe(false);
    expect(upstream.searchParams.get("startDt")).toBe("2026-11-03");
    expect(upstream.searchParams.get("endDt")).toBe("2026-12-03");
  });

  it("동일 쿼리는 캐시하고 TTL이 지나면 다시 호출한다", async () => {
    let clock = 1_000_000;
    let calls = 0;
    const fetchImpl = vi.fn<() => Promise<Response>>(async () => {
      calls += 1;
      return jsonResponse({ response: { resultNum: 0, libs: [] } });
    });
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      cacheTtlMs: 1_000,
      now: () => clock,
      fetchImpl,
    });

    await invoke(handler, "/api/library/libs?region=11");
    await invoke(handler, "/api/library/libs?region=11");
    expect(calls).toBe(1);

    clock += 1_001;
    await invoke(handler, "/api/library/libs?region=11");
    expect(calls).toBe(2);
  });

  it("키가 없으면 503 ENV_KEY_MISSING을 반환하고 upstream을 호출하지 않는다", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>();
    const handler = createLibraryProxyHandler({ apiKey: "   ", fetchImpl });

    const result = await invoke(handler, "/api/library/libs?region=11");
    expect(result.status).toBe(503);
    expect(JSON.parse(result.text).error.code).toBe("ENV_KEY_MISSING");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("타임아웃은 502 UPSTREAM_TIMEOUT으로 종결한다", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>(async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    });
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/items?libCode=1001");
    expect(result.status).toBe(502);
    expect(JSON.parse(result.text).error.code).toBe("UPSTREAM_TIMEOUT");
  });

  it("upstream 오류는 502 UPSTREAM_ERROR로 종결하고 원문·키를 노출하지 않는다", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>(
      async () => new Response("secret test-key detail", { status: 500 }),
    );
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/libs?region=11");
    expect(result.status).toBe(502);
    expect(JSON.parse(result.text).error.code).toBe("UPSTREAM_ERROR");
    expect(result.text).not.toContain("test-key");
  });

  it("HTTP 200이라도 errCode 응답은 업스트림 오류로 처리한다", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>(async () =>
      jsonResponse({ response: { errCode: "authErr", error: "인증정보가 일치하지 않습니다." } }),
    );
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/libs?region=11");
    expect(result.status).toBe(502);
    expect(JSON.parse(result.text).error.code).toBe("UPSTREAM_ERROR");
    expect(result.text).not.toContain("인증정보가 일치하지 않습니다");
  });

  it("libCode만으로도 libSrch를 호출할 수 있다", async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn<(input: string) => Promise<Response>>(async (input) => {
      urls.push(input);
      return jsonResponse({
        response: { resultNum: 1, libs: [{ libCode: "1001", libName: "도서관" }] },
      });
    });
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      upstreamBase: "http://upstream.test/api",
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/libs?libCode=1001");
    expect(result.status).toBe(200);
    expect(urls[0]).toContain("libCode=1001");
  });

  it("dtlAreaJson 실패 시 regions는 200과 빈 목록으로 폴백한다", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>(
      async () => new Response("not json", { status: 500 }),
    );
    const handler = createLibraryProxyHandler({
      apiKey: "test-key",
      siteBase: "https://site.test",
      fetchImpl,
    });

    const result = await invoke(handler, "/api/library/regions?region=11");
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toEqual({ districts: [] });
  });
});
