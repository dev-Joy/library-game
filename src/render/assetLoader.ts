/**
 * melonJS `loader.preload` 래퍼.
 * 항목별로 로드해 실패를 수집하고, 전체 호출은 절대 throw 하지 않는다.
 */
import { loader } from "melonjs";
import type { AssetManifestEntry } from "../assets/manifest";

export interface PreloadResult {
  ok: string[];
  failed: string[];
}

export async function preloadAssets(
  entries: readonly AssetManifestEntry[],
): Promise<PreloadResult> {
  const ok: string[] = [];
  const failed: string[] = [];

  for (const entry of entries) {
    try {
      // 런타임 로드이므로 로딩 화면(STATE.LOADING)으로 전환하지 않는다.
      await loader.preload(
        [{ name: entry.name, type: entry.type, src: entry.src }],
        undefined,
        false,
      );
      ok.push(entry.name);
    } catch {
      failed.push(entry.name);
    }
  }

  return { ok, failed };
}
