import { beforeEach, describe, expect, it, vi } from "vitest";
import { REGULARS } from "../src/data/regulars";
import type { DaySummary } from "../src/types/game";
import {
  BUDGET_PASS_BASE,
  BUDGET_PER_COMPLETED,
  DEFAULT_BUDGET,
  DEFAULT_REPUTATION,
  PROGRESS_STORAGE_KEY,
  REPUTATION_PASS_DELTA,
  applyMetaOutcome,
  clearProgress,
  createProgress,
  loadProgress,
  metaDeltasOf,
  resetProgressStorageForTest,
  saveProgress,
  setProgressStorageForTest,
  type ProgressStorage,
} from "../src/systems/progressStore";

function createMemoryStorage(): ProgressStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function summaryOf(overrides: Partial<DaySummary> = {}): DaySummary {
  return {
    day: 1,
    completed: 8,
    accuracy: 100,
    complaintScore: 90,
    satisfaction: 90,
    passed: true,
    ...overrides,
  };
}

let storage: ProgressStorage;

beforeEach(() => {
  resetProgressStorageForTest();
  storage = createMemoryStorage();
  setProgressStorageForTest(storage);
});

describe("createProgress", () => {
  it("기본 진행값(평판 50·예산 500·Day 1)으로 시작한다", () => {
    const progress = createProgress("1001");
    expect(progress).toEqual({
      version: 1,
      libCode: "1001",
      day: 1,
      satisfaction: 100,
      reputation: DEFAULT_REPUTATION,
      budget: DEFAULT_BUDGET,
      regulars: {},
      history: [],
    });
  });
});

describe("saveProgress / loadProgress", () => {
  it("저장 후 동일 도서관에서 그대로 복원한다", () => {
    const progress = { ...createProgress("1001"), day: 3, reputation: 62, budget: 740 };
    saveProgress(progress);
    expect(loadProgress("1001")).toEqual(progress);
  });

  it("도서관 A/B 진행을 분리 저장하고 상호 보존한다", () => {
    saveProgress({ ...createProgress("1001"), day: 2 });
    saveProgress({ ...createProgress("1002"), day: 5, budget: 900 });
    expect(loadProgress("1001")?.day).toBe(2);
    expect(loadProgress("1002")?.day).toBe(5);
    expect(loadProgress("1002")?.budget).toBe(900);
    expect(loadProgress("9999")).toBeNull();
  });

  it("버전 불일치·손상 JSON·libraries 비객체·libCode 불일치는 null", () => {
    storage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({ version: 2, libraries: { "1001": createProgress("1001") } }),
    );
    expect(loadProgress("1001")).toBeNull();

    storage.setItem(PROGRESS_STORAGE_KEY, "{not-json");
    expect(loadProgress("1001")).toBeNull();

    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: 1, libraries: [] }));
    expect(loadProgress("1001")).toBeNull();

    storage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({ version: 1, libraries: { "1001": createProgress("1002") } }),
    );
    expect(loadProgress("1001")).toBeNull();
  });

  it("storage가 없으면 save는 예외 없이 캐시에 유지하고 load는 그 캐시를 돌려준다", () => {
    setProgressStorageForTest(null);
    expect(loadProgress("1001")).toBeNull();
    const progress = { ...createProgress("1001"), day: 2 };
    expect(() => saveProgress(progress)).not.toThrow();
    expect(loadProgress("1001")).toEqual(progress);
  });

  it("setItem이 던져도 예외를 전파하지 않고 경고는 1회만 남긴다", () => {
    const throwing: ProgressStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota exceeded");
      },
      removeItem: () => undefined,
    };
    setProgressStorageForTest(throwing);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(() => saveProgress(createProgress("1001"))).not.toThrow();
    expect(() => saveProgress(createProgress("1002"))).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("setItem이 항상 던져도 메모리 캐시로 Day1→Day2 평판·예산이 누적된다", () => {
    const throwing: ProgressStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota exceeded");
      },
      removeItem: () => undefined,
    };
    setProgressStorageForTest(throwing);

    const day1 = applyMetaOutcome(
      loadProgress("1001") ?? createProgress("1001"),
      summaryOf({ attemptId: "1001:1:1000:0" }),
    );
    saveProgress(day1);
    const day2 = applyMetaOutcome(
      loadProgress("1001") ?? createProgress("1001"),
      summaryOf({ day: 2, attemptId: "1001:2:2000:0" }),
    );
    saveProgress(day2);

    expect(loadProgress("1001")).toMatchObject({ reputation: 56, budget: 860, day: 3 });
  });

  it("storage 비활성(null)·예외에서도 load는 캐시를 돌려준다", () => {
    setProgressStorageForTest(null);
    const cached = { ...createProgress("1001"), day: 2, reputation: 53, budget: 680 };
    saveProgress(cached);
    expect(loadProgress("1001")).toEqual(cached);

    const throwing: ProgressStorage = {
      getItem: () => {
        throw new Error("storage disabled");
      },
      setItem: () => {
        throw new Error("storage disabled");
      },
      removeItem: () => undefined,
    };
    setProgressStorageForTest(throwing);
    saveProgress({ ...createProgress("1002"), day: 3 });
    expect(loadProgress("1002")?.day).toBe(3);
  });

  it("스토리지 쓰기가 실패해도 캐시에서 다른 도서관 진행을 보존한다", () => {
    const throwing: ProgressStorage = {
      getItem: () => {
        throw new Error("disabled");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => undefined,
    };
    setProgressStorageForTest(throwing);
    saveProgress({ ...createProgress("1001"), day: 2, budget: 700 });
    saveProgress({ ...createProgress("1002"), day: 5, budget: 900 });
    expect(loadProgress("1001")?.budget).toBe(700);
    expect(loadProgress("1002")?.budget).toBe(900);
  });
});

describe("applyMetaOutcome", () => {
  it("통과 시 평판 +3·예산 100+완료×10·Day+1·이력 1건", () => {
    const progress = createProgress("1001");
    const next = applyMetaOutcome(progress, summaryOf());
    expect(next.reputation).toBe(53);
    expect(next.budget).toBe(680);
    expect(next.day).toBe(2);
    expect(next.history).toHaveLength(1);
    expect(next.history[0]).toEqual(summaryOf());
    expect(progress.reputation).toBe(DEFAULT_REPUTATION);
  });

  it("실패 시 평판 -5·예산 +30·Day 유지", () => {
    const next = applyMetaOutcome(
      createProgress("1001"),
      summaryOf({ completed: 3, passed: false, satisfaction: 40 }),
    );
    expect(next.reputation).toBe(45);
    expect(next.budget).toBe(530);
    expect(next.day).toBe(1);
  });

  it("평판 0~100·예산 >=0으로 클램프하고 실제 증감을 반환한다", () => {
    const high = applyMetaOutcome({ ...createProgress("1001"), reputation: 99 }, summaryOf());
    expect(high.reputation).toBe(100);
    expect(metaDeltasOf({ ...createProgress("1001"), reputation: 99 }, summaryOf())).toEqual({
      reputationDelta: 1,
      budgetDelta: 180,
    });

    const low = applyMetaOutcome(
      { ...createProgress("1001"), reputation: 1 },
      summaryOf({ passed: false }),
    );
    expect(low.reputation).toBe(0);
    expect(
      metaDeltasOf({ ...createProgress("1001"), reputation: 1 }, summaryOf({ passed: false })),
    ).toEqual({ reputationDelta: -1, budgetDelta: 30 });

    const broke = applyMetaOutcome(
      { ...createProgress("1001"), budget: 0 },
      summaryOf({ passed: false }),
    );
    expect(broke.budget).toBe(30);
  });

  it("regularsMet를 단골 기억에 반영하고 동일 결산 재적용 시 중복되지 않는다", () => {
    const seed = REGULARS[0]!;
    const summary = summaryOf({ regularsMet: [seed.id] });
    const first = applyMetaOutcome(createProgress("1001"), summary);
    expect(first.regulars[seed.id]).toMatchObject({
      id: seed.id,
      name: seed.name,
      patronTypeId: seed.patronTypeId,
      lastSeenDay: 1,
    });
    expect(first.regulars[seed.id]?.memory).toHaveLength(1);

    const second = applyMetaOutcome(first, summary);
    expect(second).toBe(first);
    expect(second.regulars[seed.id]?.memory).toHaveLength(1);
  });

  it("동일 Day 결산을 두 번 적용해도 변하지 않는다(멱등)", () => {
    const first = applyMetaOutcome(createProgress("1001"), summaryOf());
    const second = applyMetaOutcome(first, summaryOf());
    expect(second).toBe(first);
    expect(second.history).toHaveLength(1);
    expect(second.reputation).toBe(53);
    expect(second.budget).toBe(680);
  });

  it("수치가 같아도 attemptId가 다르면 재도전으로 보고 평판·예산을 다시 반영한다(AC-7)", () => {
    const firstSummary = summaryOf({
      completed: 1,
      passed: false,
      satisfaction: 97,
      attemptId: "1001:1:1000:0",
    });
    const first = applyMetaOutcome(createProgress("1001"), firstSummary);
    expect(first.reputation).toBe(45);
    expect(first.budget).toBe(530);

    const second = applyMetaOutcome(
      first,
      summaryOf({
        completed: 1,
        passed: false,
        satisfaction: 97,
        attemptId: "1001:1:2000:1",
      }),
    );
    expect(second.reputation).toBe(40);
    expect(second.budget).toBe(560);
    expect(second.history).toHaveLength(2);
  });

  it("동일 attemptId 재적용은 1회만 반영한다(멱등)", () => {
    const summary = summaryOf({ attemptId: "1001:1:1000:0" });
    const first = applyMetaOutcome(createProgress("1001"), summary);
    const second = applyMetaOutcome(first, summary);
    expect(second).toBe(first);
    expect(second.history).toHaveLength(1);
    expect(second.reputation).toBe(53);
    expect(second.budget).toBe(680);
  });

  it("attemptId 없는 구 데이터는 기존 휴리스틱으로 멱등을 유지한다", () => {
    const legacy = {
      day: 1,
      completed: 8,
      accuracy: 100,
      complaintScore: 90,
      satisfaction: 90,
      passed: true,
    };
    const first = applyMetaOutcome(createProgress("1001"), legacy);
    const second = applyMetaOutcome(first, legacy);
    expect(second).toBe(first);
    expect(second.history).toHaveLength(1);
  });

  it("결산 만족도를 저장 진행에 반영하고 0~100으로 클램프한다", () => {
    expect(
      applyMetaOutcome(createProgress("1001"), summaryOf({ satisfaction: 89 })).satisfaction,
    ).toBe(89);
    expect(
      applyMetaOutcome(createProgress("1001"), summaryOf({ satisfaction: 130 })).satisfaction,
    ).toBe(100);
    expect(
      applyMetaOutcome(createProgress("1001"), summaryOf({ satisfaction: -20 })).satisfaction,
    ).toBe(0);
  });

  it("결산 만족도는 저장→로드 왕복에도 유지된다", () => {
    const next = applyMetaOutcome(
      createProgress("1001"),
      summaryOf({ satisfaction: 89, attemptId: "1001:1:1000:0" }),
    );
    saveProgress(next);
    expect(loadProgress("1001")?.satisfaction).toBe(89);
  });

  it("몰래 딴짓 보너스를 delta에 가산하고 재적용해도 1회만 반영한다(멱등)", () => {
    const progress = createProgress("1001");
    const summary = summaryOf({ completed: 3, bonusReputation: 1, bonusBudget: 2 });
    const expectedReputationDelta = REPUTATION_PASS_DELTA + 1;
    const expectedBudgetDelta = BUDGET_PASS_BASE + 3 * BUDGET_PER_COMPLETED + 2;

    expect(metaDeltasOf(progress, summary)).toEqual({
      reputationDelta: expectedReputationDelta,
      budgetDelta: expectedBudgetDelta,
    });

    const next = applyMetaOutcome(progress, summary);
    expect(next.reputation).toBe(DEFAULT_REPUTATION + expectedReputationDelta);
    expect(next.budget).toBe(DEFAULT_BUDGET + expectedBudgetDelta);
    expect(applyMetaOutcome(next, summary)).toBe(next);
  });

  it("평판 99에서 보너스 1을 더해도 상한 100으로 클램프한다", () => {
    const progress = { ...createProgress("1001"), reputation: 99 };
    const summary = summaryOf({ bonusReputation: 1 });

    expect(metaDeltasOf(progress, summary).reputationDelta).toBe(1);
    expect(applyMetaOutcome(progress, summary).reputation).toBe(100);
  });
});

describe("clearProgress", () => {
  it("해당 libCode 진행만 제거하고 다른 도서관은 보존한다", () => {
    saveProgress({ ...createProgress("1001"), day: 4 });
    saveProgress({ ...createProgress("1002"), day: 7 });
    clearProgress("1001");
    expect(loadProgress("1001")).toBeNull();
    expect(loadProgress("1002")?.day).toBe(7);
  });

  it("캐시에서도 제거한다(스토리지 비활성 환경 포함)", () => {
    saveProgress({ ...createProgress("1001"), day: 4 });
    clearProgress("1001");
    expect(loadProgress("1001")).toBeNull();

    setProgressStorageForTest(null);
    saveProgress({ ...createProgress("1002"), day: 2 });
    clearProgress("1002");
    expect(loadProgress("1002")).toBeNull();
  });
});
