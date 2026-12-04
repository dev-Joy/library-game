import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isEnabled, resetFlagsForTest, setEnabled } from "../src/services/featureFlags";

const STORAGE_KEY = "library-game.flags.v1";

class MemoryStorage {
  private readonly store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

function installStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storage,
  });
  return storage;
}

beforeEach(() => {
  installStorage();
  resetFlagsForTest();
});

afterEach(() => {
  resetFlagsForTest();
  if (originalDescriptor) {
    Object.defineProperty(globalThis, "localStorage", originalDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

describe("featureFlags", () => {
  it("신규 camera/sprites/iso 플래그는 기본 true다", () => {
    expect(isEnabled("camera")).toBe(true);
    expect(isEnabled("sprites")).toBe(true);
    expect(isEnabled("iso")).toBe(true);
  });

  it("localStorage 오버라이드가 기본값을 덮어쓴다", () => {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify({ camera: false }));
    resetFlagsForTest();
    expect(isEnabled("camera")).toBe(false);
    expect(isEnabled("sprites")).toBe(true);
    expect(isEnabled("iso")).toBe(true);
  });

  it("setEnabled는 값을 저장하고 resetFlagsForTest로 다시 읽는다", () => {
    setEnabled("iso", false);
    expect(isEnabled("iso")).toBe(false);

    resetFlagsForTest();
    expect(isEnabled("iso")).toBe(false);

    globalThis.localStorage.removeItem(STORAGE_KEY);
    resetFlagsForTest();
    expect(isEnabled("iso")).toBe(true);
  });
});
