/**
 * 로컬 전용 계측(최대 500건, PII 없음).
 * localStorage를 쓸 수 없거나 quota를 초과하면 메모리 배열로 폴백한다.
 */
import type { TelemetryEvent } from "../types/game";
import { isEnabled } from "./featureFlags";

export const TELEMETRY_STORAGE_KEY = "library-game.telemetry.v1";
export const TELEMETRY_MAX_EVENTS = 500;

let memory: TelemetryEvent[] = [];
let loaded = false;

function getStorage(): Storage | null {
  try {
    const storage = globalThis.localStorage;
    if (!storage) {
      return null;
    }
    const probe = "__library_game_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

function isEvent(value: unknown): value is TelemetryEvent {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<TelemetryEvent>;
  return typeof candidate.type === "string" && typeof candidate.at === "number";
}

function load(): void {
  if (loaded) {
    return;
  }
  loaded = true;
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    const raw = storage.getItem(TELEMETRY_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(parsed)) {
      memory = parsed.filter(isEvent).slice(-TELEMETRY_MAX_EVENTS);
    }
  } catch {
    memory = [];
  }
}

function persist(): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // quota 초과 등: 메모리 유지, 게임 진행은 막지 않는다.
  }
}

export function record(event: TelemetryEvent): void {
  if (!isEnabled("telemetry")) {
    return;
  }
  load();
  memory = [...memory, { ...event, payload: event.payload ? { ...event.payload } : undefined }];
  if (memory.length > TELEMETRY_MAX_EVENTS) {
    memory = memory.slice(-TELEMETRY_MAX_EVENTS);
  }
  persist();
}

export function snapshot(): TelemetryEvent[] {
  load();
  return memory.map((event) => ({
    ...event,
    payload: event.payload ? { ...event.payload } : undefined,
  }));
}

export function clear(): void {
  memory = [];
  loaded = true;
  const storage = getStorage();
  try {
    storage?.removeItem(TELEMETRY_STORAGE_KEY);
  } catch {
    // 무시.
  }
}

/** 테스트용: 메모리 캐시를 저장소에서 다시 읽는다. */
export function reloadForTest(): void {
  loaded = false;
  memory = [];
  load();
}

/** 계약 호출 형태(`telemetry.record(...)`)를 위한 묶음. */
export const telemetry = { record, snapshot, clear };
