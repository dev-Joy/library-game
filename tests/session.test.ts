import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyProgress,
  createGameSession,
  sessionStore,
  withDay,
  withLibrary,
  withMeta,
  withOutcome,
  withSatisfaction,
  withSummary,
} from "../src/state/gameSession";
import { createProgress } from "../src/systems/progressStore";
import type { LibraryInfo } from "../src/types/library";

const library: LibraryInfo = {
  libCode: "1001",
  libName: "성현동작은도서관",
  address: "서울특별시 관악구 신림로 1",
  tel: "02-000-0000",
  fax: "",
  homepage: "",
  closed: "월요일",
  operatingTime: "09:00~18:00",
};

describe("createGameSession", () => {
  it("도서관 미선택·Day 1·만족도 100으로 시작한다", () => {
    const session = createGameSession();
    expect(session.library).toBeNull();
    expect(session.books).toEqual([]);
    expect(session.bookSource).toBe("holdings");
    expect(session.day).toBe(1);
    expect(session.satisfaction).toBe(100);
    expect(session.reputation).toBe(50);
    expect(session.budget).toBe(500);
  });
});

describe("withMeta / applyProgress", () => {
  it("평판 0~100·예산 >=0으로 클램프하고 반올림한다", () => {
    expect(withMeta(createGameSession(), 120, 900).reputation).toBe(100);
    expect(withMeta(createGameSession(), -5, 900).reputation).toBe(0);
    expect(withMeta(createGameSession(), 61.4, 820.6).reputation).toBe(61);
    expect(withMeta(createGameSession(), 61.4, 820.6).budget).toBe(821);
    expect(withMeta(createGameSession(), 50, -3).budget).toBe(0);
  });

  it("저장된 진행을 복원하고 도서관·장서·업무 결과는 유지한다", () => {
    const base = withOutcome(
      withLibrary(
        createGameSession(),
        library,
        [
          {
            isbn13: "1",
            bookname: "책",
            authors: "",
            publisher: "",
            publicationYear: "",
            classNo: "813.7",
            className: "",
            kdcMainClass: "800",
          },
        ],
        "popular-fallback",
      ),
      { kind: "shelving", correct: true, bookIsbn13: "1" },
    );
    const summary = {
      day: 2,
      completed: 10,
      accuracy: 90,
      complaintScore: 80,
      satisfaction: 72,
      passed: true,
    };
    const progress = {
      ...createProgress("1001"),
      day: 3,
      satisfaction: 72,
      reputation: 61,
      budget: 820,
      history: [summary],
    };

    const next = applyProgress(base, progress);
    expect(next.day).toBe(3);
    expect(next.satisfaction).toBe(72);
    expect(next.reputation).toBe(61);
    expect(next.budget).toBe(820);
    expect(next.history).toEqual([summary]);
    expect(next.library?.libName).toBe("성현동작은도서관");
    expect(next.books).toHaveLength(1);
    expect(next.bookSource).toBe("popular-fallback");
    expect(next.outcomes).toHaveLength(1);
  });
});

describe("withLibrary", () => {
  it("도서관·장서·출처를 반영하고 기존 진행 상태는 유지한다", () => {
    const next = withLibrary(
      withDay(createGameSession(), 3),
      library,
      [
        {
          isbn13: "1",
          bookname: "책",
          authors: "",
          publisher: "",
          publicationYear: "",
          classNo: "813.7",
          className: "",
          kdcMainClass: "800",
        },
      ],
      "popular-fallback",
    );
    expect(next.library?.libName).toBe("성현동작은도서관");
    expect(next.books).toHaveLength(1);
    expect(next.bookSource).toBe("popular-fallback");
    expect(next.day).toBe(3);
    expect(next.outcomes).toEqual([]);
  });
});

describe("withDay / withSatisfaction", () => {
  it("Day는 1 미만으로 내려가지 않는다", () => {
    expect(withDay(createGameSession(), 0).day).toBe(1);
    expect(withDay(createGameSession(), 4.9).day).toBe(4);
  });

  it("만족도는 0~100으로 클램프하고 반올림한다", () => {
    expect(withSatisfaction(createGameSession(), -10).satisfaction).toBe(0);
    expect(withSatisfaction(createGameSession(), 120).satisfaction).toBe(100);
    expect(withSatisfaction(createGameSession(), 74.6).satisfaction).toBe(75);
  });
});

describe("withOutcome / withSummary", () => {
  it("업무 결과를 누적한다", () => {
    const once = withOutcome(createGameSession(), {
      kind: "shelving",
      correct: true,
      bookIsbn13: "1",
    });
    const twice = withOutcome(once, { kind: "bookSearch", correct: false, bookIsbn13: "2" });
    expect(twice.outcomes).toHaveLength(2);
    expect(once.outcomes).toHaveLength(1);
  });

  it("Day 결산을 이력에 추가하고 만족도를 반영한다", () => {
    const next = withSummary(createGameSession(), {
      day: 1,
      completed: 8,
      accuracy: 100,
      complaintScore: 90,
      satisfaction: 90,
      passed: true,
    });
    expect(next.history).toHaveLength(1);
    expect(next.satisfaction).toBe(90);
  });
});

describe("sessionStore", () => {
  beforeEach(() => {
    sessionStore.reset();
  });

  it("set/update/subscribe가 동작하고 해지 후에는 알림이 없다", () => {
    const listener = vi.fn<() => void>();
    const unsubscribe = sessionStore.subscribe(listener);

    sessionStore.set(withDay(createGameSession(), 2));
    expect(sessionStore.get().day).toBe(2);
    expect(listener).toHaveBeenCalledTimes(1);

    sessionStore.update((session) => withSatisfaction(session, 55));
    expect(sessionStore.get().satisfaction).toBe(55);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    sessionStore.set(withDay(createGameSession(), 5));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("reset은 초기 세션으로 되돌린다", () => {
    sessionStore.set(withDay(createGameSession(), 7));
    sessionStore.reset();
    expect(sessionStore.get().day).toBe(1);
  });
});
