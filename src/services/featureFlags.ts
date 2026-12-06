/**
 * 기능 플래그(공간 조작·오디오·텔레메트리·주스·카메라·스프라이트·사선 시점).
 * URL 쿼리(`?spatial=0`) 또는 localStorage로 끌 수 있어 회귀 시 즉시 복귀할 수 있다.
 */
export type FeatureFlag =
  | "spatial"
  | "audio"
  | "telemetry"
  | "juice"
  | "camera"
  | "sprites"
  | "iso"
  | "uiV2"
  | "minigame";

const STORAGE_KEY = "library-game.flags.v1";

const DEFAULTS: Record<FeatureFlag, boolean> = {
  spatial: true,
  audio: true,
  telemetry: true,
  juice: true,
  camera: true,
  sprites: true,
  iso: true,
  uiV2: true,
  minigame: false,
};

function readOverrides(): Partial<Record<FeatureFlag, boolean>> {
  const result: Partial<Record<FeatureFlag, boolean>> = {};
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const flag of Object.keys(DEFAULTS) as FeatureFlag[]) {
        if (typeof parsed[flag] === "boolean") {
          result[flag] = parsed[flag];
        }
      }
    }
  } catch {
    // 저장소 비활성/파손 시 기본값 사용.
  }
  try {
    const params = new URLSearchParams(globalThis.location?.search ?? "");
    for (const flag of Object.keys(DEFAULTS) as FeatureFlag[]) {
      const value = params.get(flag);
      if (value === "0" || value === "off" || value === "false") {
        result[flag] = false;
      } else if (value === "1" || value === "on" || value === "true") {
        result[flag] = true;
      }
    }
  } catch {
    // location 접근 불가(테스트 환경) 시 무시.
  }
  return result;
}

let overrides: Partial<Record<FeatureFlag, boolean>> | null = null;

function current(): Partial<Record<FeatureFlag, boolean>> {
  overrides ??= readOverrides();
  return overrides;
}

export function isEnabled(flag: FeatureFlag): boolean {
  return current()[flag] ?? DEFAULTS[flag];
}

export function setEnabled(flag: FeatureFlag, enabled: boolean): void {
  overrides = { ...current(), [flag]: enabled };
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // 저장 실패는 무시(세션 내 플래그는 유지).
  }
}

/** 테스트용: 캐시된 오버라이드를 다시 읽는다. */
export function resetFlagsForTest(): void {
  overrides = null;
}
