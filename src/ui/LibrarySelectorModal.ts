/**
 * 게임 시작 전 도서관 계층 선택 모달: 지역 → 세부지역 → 도서관 → 장서 로드.
 * 장서 0건/오류/키 미설정(503) 시 안내와 재시도를 제공한다.
 */
import type { BookRecord, DistrictInfo, LibraryInfo, RegionInfo } from "../types/library";
import type { GameBookSource } from "../types/game";
import {
  LibraryApiError,
  fetchBooks,
  fetchDistricts,
  fetchLibraries,
  fetchRegions,
} from "../services/libraryApi";
import { districtsFromLibraries } from "../data/regions";
import { el } from "./dom";

export interface LibrarySelection {
  library: LibraryInfo;
  books: BookRecord[];
  source: GameBookSource;
  region: RegionInfo;
  district?: DistrictInfo;
}

export interface LibrarySelectorModalOptions {
  onSelected: (selection: LibrarySelection) => void;
  onError?: (error: unknown) => void;
  root?: HTMLElement;
}

export class LibrarySelectorModal {
  private readonly options: LibrarySelectorModalOptions;
  private readonly root: HTMLElement | null;
  private overlay: HTMLDivElement | null = null;
  private body: HTMLDivElement | null = null;
  private breadcrumb: HTMLDivElement | null = null;
  private status: HTMLParagraphElement | null = null;
  private closeResolver: (() => void) | null = null;
  private openPromise: Promise<void> | null = null;
  private region: RegionInfo | null = null;
  private district: DistrictInfo | null = null;
  private readonly regions = new Map<string, DistrictInfo[]>();
  private readonly libraries = new Map<string, LibraryInfo[]>();

  constructor(options: LibrarySelectorModalOptions) {
    this.options = options;
    this.root = options.root ?? document.getElementById("modal-root");
  }

  open(): Promise<void> {
    if (this.openPromise) {
      return this.openPromise;
    }
    const parent = this.root ?? document.body;
    this.breadcrumb = el("div", { className: "modal-breadcrumb" });
    this.status = el("p", { className: "modal-status", attrs: { role: "status" } });
    this.body = el("div", { className: "modal-body" });

    const closeButton = el("button", {
      className: "modal-close",
      text: "×",
      title: "닫기",
      attrs: { type: "button", "aria-label": "닫기" },
      onClick: () => this.close(),
    });

    const panel = el(
      "div",
      { className: "modal-panel", attrs: { role: "dialog", "aria-modal": "true" } },
      [
        el("header", { className: "modal-header" }, [
          el("div", {}, [
            el("h2", { className: "modal-title", text: "도서관 선택" }),
            el("p", {
              className: "modal-subtitle",
              text: "지역 → 세부지역 → 도서관 순으로 선택하면 소장 장서가 게임에 연동됩니다.",
            }),
          ]),
          closeButton,
        ]),
        this.breadcrumb,
        this.body,
        this.status,
      ],
    );

    this.overlay = el("div", { className: "modal-overlay" }, [panel]);
    parent.append(this.overlay);

    const promise = new Promise<void>((resolve) => {
      this.closeResolver = resolve;
    });
    this.openPromise = promise;
    void this.renderRegions();
    return promise;
  }

  close(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.body = null;
    this.breadcrumb = null;
    this.status = null;
    const resolve = this.closeResolver;
    this.closeResolver = null;
    this.openPromise = null;
    resolve?.();
  }

  private async renderRegions(): Promise<void> {
    this.region = null;
    this.district = null;
    this.setStatus("지역을 선택해 주세요.");
    this.renderBreadcrumb([{ label: "지역" }]);
    const regions = await fetchRegions();
    const grid = el("div", { className: "choice-grid" });
    for (const region of regions) {
      grid.append(
        el("button", {
          className: "choice-button",
          text: region.name,
          attrs: { type: "button" },
          onClick: () => {
            void this.loadDistricts(region);
          },
        }),
      );
    }
    this.replaceBody(grid);
  }

  private async loadDistricts(region: RegionInfo): Promise<void> {
    this.region = region;
    this.district = null;
    this.renderBreadcrumb([
      { label: "지역", onClick: () => void this.renderRegions() },
      { label: region.name },
    ]);
    this.setStatus(`${region.name} 세부지역을 불러오는 중…`);
    this.replaceBody(el("div", { className: "modal-loading", text: "불러오는 중…" }));

    try {
      let districts = this.regions.get(region.code);
      if (!districts) {
        districts = await fetchDistricts(region.code);
      }
      if (districts.length === 0) {
        // dtlAreaJson 실패/빈 응답 → 도서관 주소 파싱 폴백
        const libs = await fetchLibraries({ region: region.code, pageSize: 100 });
        this.libraries.set(`${region.code}:`, libs.libs);
        districts = districtsFromLibraries(libs.libs);
      }
      this.regions.set(region.code, districts);
      if (districts.length === 0) {
        throw new LibraryApiError(
          "EMPTY_DISTRICT",
          "세부지역을 찾지 못했습니다. 다른 지역을 선택해 주세요.",
        );
      }
      this.setStatus(`${region.name}의 세부지역을 선택해 주세요.`);
      this.renderDistricts(districts);
    } catch (error) {
      this.handleError(error, () => void this.loadDistricts(region));
    }
  }

  private renderDistricts(districts: DistrictInfo[]): void {
    const grid = el("div", { className: "choice-grid" });
    for (const district of districts) {
      grid.append(
        el("button", {
          className: "choice-button",
          text: district.name,
          attrs: { type: "button" },
          onClick: () => {
            void this.loadLibraries(district);
          },
        }),
      );
    }
    this.replaceBody(grid);
  }

  private async loadLibraries(district: DistrictInfo): Promise<void> {
    const region = this.region;
    if (!region) {
      return;
    }
    this.district = district;
    this.renderBreadcrumb([
      { label: "지역", onClick: () => void this.renderRegions() },
      { label: region.name, onClick: () => void this.loadDistricts(region) },
      { label: district.name },
    ]);
    this.setStatus(`${district.name}의 도서관을 불러오는 중…`);
    this.replaceBody(el("div", { className: "modal-loading", text: "불러오는 중…" }));

    try {
      const key = district.code ? `${region.code}:${district.code}` : `${region.code}:`;
      let libs = this.libraries.get(key);
      if (!libs) {
        const result = await fetchLibraries({
          region: region.code,
          dtlRegion: district.code || undefined,
          pageSize: 100,
        });
        libs = result.libs;
        this.libraries.set(key, libs);
      }
      if (libs.length === 0) {
        throw new LibraryApiError(
          "EMPTY_LIBRARY",
          "이 세부지역에서 도서관을 찾지 못했습니다. 다른 세부지역을 선택해 주세요.",
        );
      }
      this.setStatus(`${district.name}의 도서관을 선택해 주세요.`);
      this.renderLibraries(libs);
    } catch (error) {
      this.handleError(error, () => void this.loadLibraries(district));
    }
  }

  private renderLibraries(libs: LibraryInfo[]): void {
    const list = el("div", { className: "library-list" });
    for (const lib of libs) {
      list.append(
        el(
          "button",
          {
            className: "library-item",
            attrs: { type: "button" },
            onClick: () => {
              void this.selectLibrary(lib);
            },
          },
          [
            el("span", { className: "library-name", text: lib.libName }),
            el("span", { className: "library-address", text: lib.address || "주소 정보 없음" }),
            lib.closed
              ? el("span", { className: "library-closed", text: `휴관: ${lib.closed}` })
              : el("span", { className: "library-open", text: "선택" }),
          ],
        ),
      );
    }
    this.replaceBody(list);
  }

  private async selectLibrary(library: LibraryInfo): Promise<void> {
    const region = this.region;
    if (!region) {
      return;
    }
    this.setStatus(`${library.libName}의 소장 장서를 불러오는 중…`);
    this.replaceBody(el("div", { className: "modal-loading", text: "장서를 불러오는 중…" }));

    try {
      const result = await fetchBooks(library.libCode, 1, 50, {
        region: region.code,
        dtlRegion: this.district?.code,
      });
      if (result.books.length === 0) {
        throw new LibraryApiError(
          "EMPTY_BOOKS",
          "소장 도서 데이터가 없는 도서관입니다. 다른 도서관을 선택해 주세요.",
        );
      }
      const selection: LibrarySelection = {
        library,
        books: result.books,
        source: result.source,
        region,
      };
      if (this.district) {
        selection.district = this.district;
      }
      this.options.onSelected(selection);
      this.close();
    } catch (error) {
      this.handleError(error, () => void this.selectLibrary(library));
    }
  }

  private handleError(error: unknown, retry: () => void): void {
    this.options.onError?.(error);
    const isApiError = error instanceof LibraryApiError;
    const message = isApiError ? error.message : "알 수 없는 오류가 발생했습니다.";
    const detail =
      isApiError && error.code === "ENV_KEY_MISSING"
        ? "루트 .env 파일에 DATA4LIBRARY_API_KEY를 설정한 뒤 개발 서버를 다시 시작해 주세요."
        : message;
    this.setStatus(detail, "error");
    const actions = el("div", { className: "modal-actions" }, [
      el("button", {
        className: "button-primary",
        text: "다시 시도",
        attrs: { type: "button" },
        onClick: retry,
      }),
      el("button", {
        className: "button-ghost",
        text: "처음부터",
        attrs: { type: "button" },
        onClick: () => void this.renderRegions(),
      }),
    ]);
    this.replaceBody(actions);
  }

  private renderBreadcrumb(items: Array<{ label: string; onClick?: () => void }>): void {
    if (!this.breadcrumb) {
      return;
    }
    const nodes: HTMLElement[] = [];
    items.forEach((item, index) => {
      if (index > 0) {
        nodes.push(el("span", { className: "breadcrumb-sep", text: "›" }));
      }
      if (item.onClick) {
        nodes.push(
          el("button", {
            className: "breadcrumb-button",
            text: item.label,
            attrs: { type: "button" },
            onClick: item.onClick,
          }),
        );
      } else {
        nodes.push(el("span", { className: "breadcrumb-current", text: item.label }));
      }
    });
    this.breadcrumb.replaceChildren(...nodes);
  }

  private replaceBody(...children: HTMLElement[]): void {
    this.body?.replaceChildren(...children);
  }

  private setStatus(text: string, kind: "info" | "error" = "info"): void {
    if (!this.status) {
      return;
    }
    this.status.textContent = text;
    this.status.dataset.kind = kind;
  }
}
