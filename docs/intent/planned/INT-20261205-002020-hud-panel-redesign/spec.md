# Spec: HUD·패널 정보구조·비주얼 리디자인 (4코너 HUD)
- Intent: [INT-20261205-002020](intent.md) | Status: planned | 작성일: 2026-12-05
- Intent updated_at: 2026-12-05T00:20:20+09:00

## 1. 개요

- **문제**: 현재 화면은 "웹 대시보드 + 모달 폼"으로 읽힌다. HUD는 `.hud` 단일 컨테이너에 동일 골격 카드 6개를 flex-wrap 한 줄로 나열하고(`src/ui/styles.css#.hud`, 카드 `#.hud-card`), 도서관 선택·업무·민원·반납·예약·결산이 모두 같은 `.modal-overlay`/`.modal-panel` 셸(`src/ui/styles.css#.modal-overlay`·`#.modal-panel`)을 공유한다.
- **정보 위계 부재**: 라벨 11px(`src/ui/styles.css#.hud-label`)·값 17px(`#.hud-value`)·타이머 20px(`#.hud-timer`)로 3단에 불과하고, 도서관명이 `flex: 1 1 240px`(`#.hud-library`)로 가장 넓은 면적을 차지해 정작 판단 근거인 남은 시간·목표·만족도보다 강하다.
- **상태 시각 언어 부재**: 만족도 바는 값과 무관하게 항상 `linear-gradient(90deg, var(--accent), var(--success))`(`src/ui/styles.css#.hud-bar-fill`)이고, 활동별 색 구분이 없으며, 10종 이용자 초상이 응대 패널에 없다(유형 데이터 `src/data/patrons.ts#PATRON_TYPES`, 절차 아바타 `src/assets/assetRegistry.ts#PATRON_VISUALS`는 이미 존재).
- **목표(제안 결과)**: 정보 3계층 — **World**(캔버스 내 라벨·말풍선, `INT-20261204-225053` 담당) / **HUD**(4코너 상시 정보) / **Panel**(활동 중 맥락 패널) — 을 DOM 계층에서 분리하고, HUD를 4코너로 분산하며, 활동별로 패널 그릇을 레이아웃 수준에서 분화한다. 플레이어가 첫 10초 안에 "무엇을 보고 판단해야 하는지"를 색·크기·위치로 인지하게 한다.
- **원 요구 출처**: "ui도 너무 단순한거같은데", "3d 같은게 좋지않나? 내생각엔 그래 / 좀 움직임이 있고 이래야 재밋지" (출처: 대화 요청 2026-12-05) — 진짜 3D는 2.5D로, HUD는 4코너 분산형으로 확정(사용자 지정).
- **인계**: 본 명세 통과 후 T-01(IA·토큰) → T-02(4코너 HUD) → T-03(패널 그릇) → T-04(초상·상태색) → T-05(모션·접근성) → T-06(검증) 순으로 구현한다. 착수 전 `INT-20261204-225053`(2.5D 월드)의 파일 충돌 여부를 확인한다.

## 2. 범위 (In-scope / Out-of-scope)

### In-scope
1. `src/ui/styles.css` 디자인 토큰 확장(타입 4단·색 역할·간격·반경·그림자)과 4코너 HUD 레이아웃 규칙.
2. `src/ui/HudOverlay.ts` DOM 구조 재편(단일 `.hud` → 4개 코너 영역 + 중앙 상단 타이머 링).
3. 6개 오버레이의 **추가 클래스 기반** 그릇 분화(카트=하단 시트, 서가=우측 패널, 민원=하단 대화 패널, 결산=보고서) — 기존 폭 규칙 보존.
4. 10유형 이용자 초상의 **CSS 재구성**(`PATRON_VISUALS` 10색·1글자 라벨 재사용), 신규 에셋 0.
5. 만족도·인내심 임계 색, 활동별 액센트 1색, tabular 숫자.
6. Day 전환·패널 슬라이드·수치 롤 모션과 `prefers-reduced-motion` 대응.
7. `uiV2` 기능 플래그 신설과 기존 레이아웃 공존·즉시 롤백 경로.

### Out-of-scope
- 모바일·터치 레이아웃(기존 `@media (max-width: 720px)`(`src/ui/styles.css#@media (max-width: 720px)`) 규칙은 유지하되 신규 대응 없음).
- 엔진(melonJS) 내부 UI 전환, 캔버스 내 라벨·말풍선(`INT-20261204-225053` 경계).
- 게임 규칙·밸런스·데이터 계약(도서관·KDC 10대분류·10 이용자 유형·13 민원·평판/예산) 변경.
- 신규 그래픽 에셋·폰트 파일·다국어, UI 프레임워크·CSS 라이브러리 도입.
- 진짜 3D 렌더링(2.5D는 `INT-20261204-225053` 담당).
- 기존 테스트 프레임워크 교체 및 신규 테스트 의존성 도입.

## 3. 영향 시스템 · 모듈 · 데이터

| 모듈 / 파일 | 현재 역할 (근거) | 변경 성격 |
| :--- | :--- | :--- |
| `src/ui/styles.css` | 총 1,323행. 토큰 `:root`(`#:root`, 10색 + `color-scheme: dark;`), `.hud`(`#.hud`), `.hud-card`(`#.hud-card`), `.hud-library`(`#.hud-library`), `.hud-label`(`#.hud-label`), `.hud-value`(`#.hud-value`), `.hud-timer`(`#.hud-timer`), `.hud-bar`(`#.hud-bar`), `.hud-bar-fill`(`#.hud-bar-fill`) | 수정(토큰 확장 + 4코너·패널 클래스 추가, 기존 의미 보존) |
| `src/ui/styles.css` (셸) | `.modal-overlay`(`#.modal-overlay`), `.modal-panel`(`#.modal-panel`, 760px), `.task-panel`(`#.task-panel`, 720px), `.complaint-panel`(`#.complaint-panel`, 760px), `.summary-panel`(`#.summary-panel`, 680px), `.tutorial-panel`(`#.tutorial-panel`, 520px) | 수정(추가 클래스 한정) |
| `src/ui/styles.css` (접근성·모션) | `focus-visible` 6셀렉터(`#:focus-visible`, `outline: 2px solid var(--accent);`), `@media (prefers-reduced-motion: reduce)`(`#@media (prefers-reduced-motion)`), `!important` 3건(`#@media (prefers-reduced-motion)`) | 확장(셀렉터 추가) |
| `src/ui/HudOverlay.ts` | `HudExtras`(`#HudExtras`), `HudMountOptions`(`#HudMountOptions`), `mount()`(`#mount()`), 카드 6개(`#mount() 카드 6개`: `hud-card hud-library`/`hud-day`/`hud-queue`/`hud-satisfaction`/`hud-meta`/`hud-controls`), `root.append(hud)`(`#mount() append`), `update()`(`#update()`), `is-danger` 임계 `ratio < 0.3`(`#update() 인내심 임계`), 응답 임계 `remaining <= 2_500`(`#update() 응답 임계`), `setMuted()`(`#setMuted()`), `destroy()`(`#destroy()`) | 수정(DOM 구조 재편) |
| `src/ui/TaskModal.ts` | 클래스(`#TaskModal`), `TaskModalOptions`(`#TaskModalOptions`), `open()` 오버로드 4종(`#open()`), 셸 `modal-panel task-panel`(`#open() 패널 셸`)·`modal-overlay task-overlay`(`#open() 오버레이`), `close()`(`#close()`) | 수정(클래스 추가) |
| `src/ui/ComplaintModal.ts` | 클래스(`#ComplaintModal`), `ComplaintModalOptions`(`#ComplaintModalOptions`), `show()`(`#show()`), 패널(`#show() 패널`), 오버레이(`#show() 오버레이`), `close()`(`#close()`) | 수정(하단 대화 패널 + 초상) |
| `src/ui/ReturnCartModal.ts` | 클래스(`#ReturnCartModal`), `open()`(`#open()`) → `Promise<string[] \| null>`, 패널(`#open() 패널`, `modal-panel task-panel` 공유), 오버레이(`#open() 오버레이`), `close()`(`#close()`) | 수정(하단 시트) |
| `src/ui/HoldShelfModal.ts` | 클래스(`#HoldShelfModal`), `open()`(`#open()`) → `Promise<string \| null>`, 패널(`#open() 패널`), 오버레이(`#open() 오버레이`), `close()`(`#close()`) | 수정(우측 패널) |
| `src/ui/LibrarySelectorModal.ts` | 클래스(`#LibrarySelectorModal`), 옵션(`#LibrarySelectorModalOptions`, `onSelected` 필수), `open()`(`#open()`), 패널(`#open() 패널`, 추가 클래스 없음), 오버레이(`#open() 오버레이`), `close()`(`#close()`) | 참조(변경 없음 — 공유 토큰·focus-visible로 톤 자동 반영) |
| `src/ui/TutorialOverlay.ts` | 클래스 아님 — `tutorialSeen()`(`#tutorialSeen()`), `maybeShowTutorial()`(`#maybeShowTutorial()`), 오버레이(`#maybeShowTutorial() 오버레이`), 패널(`#maybeShowTutorial() 패널`, `modal-panel tutorial-panel`) | 참조(변경 없음 — 공유 토큰·focus-visible로 톤 자동 반영) |
| `src/ui/dom.ts` | `el()`(`#el()`), `trapFocus()`(`#trapFocus()`) | 참조(변경 없음) |
| `src/stages/DaySummaryStage.ts` | 클래스(`#DaySummaryStage`), `summary-panel`(`#summary-panel`), `summary-header`(`#summary-header`), `summary-grid`(`#summary-grid`), `summary-phases`(`#summary-phases`), `summary-meta`(`#summary-meta`), `summary-regulars`(`#summary-regulars`), `summary-message`(`#summary-message`), `summary-actions`(`#summary-actions`), `button-primary`(`#button-primary`, onClick `#button-primary onClick`)·`button-ghost`(`#button-ghost`), 오버레이 생성(`#overlay`)·`ctx.modalRoot.append`(`#overlay append`), `onDestroyEvent()`(`#onDestroyEvent()`) | 수정(보고서형 + 도장) |
| `src/stages/DayPlayStage.ts` | `isEnabled` import(`#isEnabled import`), 클래스(`#DayPlayStage`), 모달 생성(`#onResetEvent() 모달 생성`, `ComplaintModal` responseLimitMs=`RESPONSE_LIMIT_MS`), `update()`(`#update()`), Day tick(`#update() Day tick`), `hudTimer >= 200` 갱신(`#update() HUD 갱신`), `refreshHud()`(`#refreshHud()`, `ctx.hud.update(...)` `#refreshHud() hud.update`), 최종 `hud.update`(`#endDay() hud.update`), 결산 전환(`#endDay()`), `juice` 사용(`#onResetEvent() juice`) | 수정(갱신 값 매핑 최소) |
| `src/main.ts` | `new HudOverlay()`(`#HUD 마운트`), `hud.mount(hudRoot, { onToggleMute })`(`#HUD 마운트 mount`), `hud.setMuted()`(`#HUD 마운트 setMuted`), `hud.update(sessionStore.get())`(`#HUD 마운트 update`), `state.set`(`#state.set`). `featureFlags`(`isEnabled`) import(`#isEnabled import`) 존재 — `uiV2` 분기 1곳 추가 | 수정(uiV2 분기 1곳) |
| `src/services/featureFlags.ts` | `FeatureFlag = "spatial" \| "audio" \| "telemetry" \| "juice" \| "camera" \| "sprites" \| "iso"`(`#FeatureFlag`, 7종), `STORAGE_KEY`(`#STORAGE_KEY`), `DEFAULTS`(`#DEFAULTS`, 7종 true), `readOverrides()`(`#readOverrides()`, localStorage + URL 쿼리, `"1"/"on"/"true"`·`"0"/"off"/"false"` `#readOverrides() 파싱`), `isEnabled()`(`#isEnabled()`), `setEnabled()`(`#setEnabled()`), `resetFlagsForTest()`(`#resetFlagsForTest()`) | 수정(union·기본값 1줄 추가) |
| `src/assets/assetRegistry.ts` | `PATRON_VISUALS: Record<PatronTypeId, { color: string; label: string }>`(`#PATRON_VISUALS`, 10키), `paintPatron()`(`#paintPatron()`, `fillRect`/`fillEllipse`/`setColor`만), `paintAsset()`(`#paintAsset()`, melonJS `Renderer` 전용·반환 `void`) | 참조(변경 없음 — DOM 재사용 불가 확인) |
| `src/data/patrons.ts` | `PatronType` 필드(`#PatronType`, `id`·`name`·`trait`·`guidance`·`clues`), `PATRON_TYPES`(`#PATRON_TYPES`) | 참조(읽기 전용) |
| `src/types/game.ts` | `ComplaintChoice.satisfactionDelta`(`#ComplaintChoice.satisfactionDelta`), `patienceDeltaMs?`(`#ComplaintChoice.patienceDeltaMs`), `PatronQueueEntry.patienceMaxMs`(`#PatronQueueEntry.patienceMaxMs`), `patienceRemainingMs`(`#PatronQueueEntry.patienceRemainingMs`), `state: "waiting" \| "active" \| "leaving"`(`#PatronQueueEntry.state`) | 참조(읽기 전용) |
| `src/systems/balance.ts` | `PATIENCE_MIN_MS = 20_000`(`#PATIENCE_MIN_MS`), `PATIENCE_MAX_MS = 40_000`(`#PATIENCE_MAX_MS`), `RESPONSE_LIMIT_MS = 8_000`(`#RESPONSE_LIMIT_MS`), `PATIENCE_ZERO_PENALTY = 6`(`#PATIENCE_ZERO_PENALTY`) | 참조(불변 계약) |
| `tests/**` (22개 `.test.ts`) | `vite.config.ts#test(environment/include)` `environment: "node"`, `include: ["tests/**/*.test.ts"]`. **UI·스테이지·모달 테스트 0건** | 참조(회귀 대상) |

- **인용 규약**: 본 명세는 코드 위치를 심볼(`경로#심볼`)로 지목하고, 줄번호는 §9 「코드 기준 스냅샷」에만 기록한다(구현 변경 시 본문 갱신 불필요).

## 4. 기능 요구사항 (FR-n)

- **FR-1 디자인 토큰**: `src/ui/styles.css` `:root`(`#:root`)에 타입 4단(`11px`/`14px`/`20px`/`32px`)·색 역할(표면·경계·텍스트·악센트 3종·상태 3종)·간격·반경·그림자 토큰을 정의하고, 신규·수정 셀렉터는 리터럴 색상 대신 토큰만 참조한다.
- **FR-2 4코너 HUD 골격**: `HudOverlay.mount()`(`#mount()`)가 단일 `.hud`(`#mount()`) 대신 `.hud-region` 4개(좌상·우상·좌하·우하)와 중앙 상단 타이머 링 컨테이너를 생성하고, 기존 카드 6개(`#mount() 카드 6개`)를 각 코너로 재배치한다.
- **FR-3 중앙 상단 타이머 링·목표**: 남은 Day 시간을 링 진행률(0~100%)과 수치로, 목표를 별도 라인으로 중앙 상단에 표시하며, `DayPlayStage.ts#update() HUD 갱신`의 200ms 갱신마다 링 `stroke-dashoffset`과 수치가 갱신된다.
- **FR-4 좌상 정보군**: 도서관명·Day·페이즈를 좌상 영역에 표시하고, 도서관명은 최대 1줄 말줄임으로 제한해 면적 우위를 제거한다.
- **FR-5 우상 만족도 게이지**: 만족도를 우상에 표시하고 임계 60%를 기준으로 `is-warn`(<60%)·`is-danger`(<30%) 클래스를 부여해 게이지 색이 단계적으로 바뀐다.
- **FR-6 좌하 대기열 칩**: 대기 민원 수·최대 인내심 비율을 칩 목록으로 표시하고, 각 칩에 이용자 초상(1글자 라벨 + 유형 색)을 포함한다.
- **FR-7 우하 자원 정보**: 든 책 제목·평판·예산을 우하 영역에 표시한다.
- **FR-8 패널 그릇 분화**: 카트=`panel-cart`(하단 시트, 하단 정렬·최대 높이 `min(70vh, 560px)`·폭은 기존 `.task-panel` 720px 규칙을 상속하며 추가 클래스는 폭을 선언하지 않는다), 서가=`panel-shelf`(우측 패널, 우측 정렬·세로 최대 높이), 민원=`panel-complaint`(하단 대화 패널 + 발화자 초상), 결산=`panel-summary`(보고서형 + 통과/재도전 도장)로 레이아웃을 분화한다.
- **FR-9 셸 폭 보존**: 분화 후에도 기존 폭 규칙 `760px`(`src/ui/styles.css#.modal-panel`)·`720px`(`#.task-panel`)·`680px`(`#.summary-panel`)·`520px`(`#.tutorial-panel`)이 각 화면에서 그대로 적용된다.
- **FR-10 이용자 초상 재구성**: 10유형 초상을 `PATRON_VISUALS`(`src/assets/assetRegistry.ts#PATRON_VISUALS`)의 10색·1글자 라벨과 동일 값으로 CSS(원형 배경 + 이니셜) 재구성하며, 신규 이미지·에셋·`paintAsset()` 호출은 0건이다.
- **FR-11 활동별 액센트**: 배치(서가 정리)=amber, 정렬=teal, 민원=rose의 액센트 1색을 각 패널 헤더·주 버튼·진행 표시에 적용하고, 액센트는 토큰으로만 정의한다.
- **FR-12 모션**: Day 전환(페이드·슬라이드), 패널 등장(하단 시트 상승·우측 패널 좌측 슬라이드), 수치 변경(롤업) 모션을 CSS transition/animation만으로 구현하고 JS 애니메이션 라이브러리를 도입하지 않는다.
- **FR-13 `uiV2` 플래그**: `FeatureFlag` 유니온(`src/services/featureFlags.ts#FeatureFlag`, 현재 7종)에 `"uiV2"`를 추가하고 `DEFAULTS`(`#DEFAULTS`)에 `uiV2: true`를 넣으며, `src/main.ts#HUD 마운트`에서 `isEnabled("uiV2")`로 `HudMountOptions.variant`(`"corners"`|`"legacy"`, 기본 `"corners"`)를 선택해 신·구 HUD 마운트를 분기한다.
- **FR-14 접근성 유지·확장**: 기존 6셀렉터 `focus-visible`(`src/ui/styles.css#:focus-visible`)에 신규 인터랙티브 셀렉터를 추가하고, 모든 오버레이의 `role="dialog"`+`aria-modal="true"`와 `trapFocus()`(`src/ui/dom.ts#trapFocus()`) 사용을 유지하며, 본문 텍스트는 WCAG AA 대비를 만족한다.

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 신규 의존성 0**: `package.json`의 `dependencies`/`devDependencies` 변경 0건(현재 devDependencies: `@types/node`·`oxfmt`·`oxlint`·`typescript`·`vite`·`vitest`).
- **NFR-2 정적 검사 통과**: `npm run check`(= `npm run typecheck && npm run lint && npm run format:check`, `tsc --noEmit`·`oxlint`·`oxfmt --check`)가 exit 0.
- **NFR-3 테스트 회귀 없음**: `npm test`(= `vitest run`)가 기존 22개 테스트 파일(217개 테스트) 전부 통과한다. `vite.config.ts#test(environment/include)`가 `environment: "node"`이고 `include: ["tests/**/*.test.ts"]`이므로 신규 테스트가 필요하면 `tests/`에만 배치한다.
- **NFR-4 빌드 성공**: `npm run build`(= `npm run typecheck && vite build`)가 exit 0.
- **NFR-5 해상도 기준**: 1280×720에서 HUD 코너 간 겹침 0건, 중앙 캔버스 가시 영역이 카드에 의해 가로 60% 이상 유지된다. 720px 이하에서는 기존 `@media (max-width: 720px)`(`src/ui/styles.css#@media (max-width: 720px)`) 동작이 회귀 없이 유지된다.
- **NFR-6 모션 접근성**: `prefers-reduced-motion: reduce`(`src/ui/styles.css#@media (prefers-reduced-motion)`)에서 신규 모션도 `animation-duration`/`transition-duration` `0.001ms !important`(`#@media (prefers-reduced-motion)` 방식)로 축소된다.
- **NFR-7 콘솔 무오류**: 브라우저 검증 시 콘솔 error 0건, uncaught exception 0건.
- **NFR-8 게임 계약 불변**: `src/systems/balance.ts` 상수(`PATIENCE_MIN_MS = 20_000` `#PATIENCE_MIN_MS`, `PATIENCE_MAX_MS = 40_000` `#PATIENCE_MAX_MS`, `RESPONSE_LIMIT_MS = 8_000` `#RESPONSE_LIMIT_MS`, `PATIENCE_ZERO_PENALTY = 6` `#PATIENCE_ZERO_PENALTY`)와 `src/data/`·`src/types/`의 데이터 계약 diff 0건.
- **NFR-9 최소 변경**: 기존 셀렉터의 레이아웃 의미 변경은 4코너·패널 클래스 범위로 한정하고, 그 외 셀렉터는 토큰 참조 교체 수준으로만 손댄다(`D-08` 위반 하드코딩 전면 정리는 범위 외 — `src/ui/styles.css#(기존 리터럴 하드코딩 다수)` 등 기존 리터럴은 이번 변경으로 확대하지 않는다).
- **NFR-10 갱신 비용**: 200ms 주기 갱신(`DayPlayStage.ts#update() HUD 갱신`)에서 DOM 노드 재생성 없이 텍스트·클래스·`stroke-dashoffset`만 갱신해 레이아웃 스래싱을 유발하지 않는다.

## 6. 인터페이스 · 데이터 스키마

### 확정 (기존 계약 — 변경 금지)
- `HudExtras`(`src/ui/HudOverlay.ts#HudExtras`) 8필드: `waitingCount?: number` / `maxPatienceRatio?: number`(0~1) / `carriedTitle?: string | null` / `responseRemainingMs?: number | null` / `phase?: DayPhaseState` / `returnCount?: number` / `holdCount?: number` / `queuePatrons?: PatronTypeId[]`(대기열 칩 초상용 — `DayPlayStage.refreshHud()`가 `entries.map((e) => e.patronTypeId)` 전달).
- `HudMountOptions`(`#HudMountOptions`): `{ onToggleMute?: (muted: boolean) => void; variant?: "corners" | "legacy" }`(기본 `"corners"`).
- `mount(root: HTMLElement, options: HudMountOptions = {}): void`(`#mount()`), `update(session: GameSession, dayState?: DayState, extras: HudExtras = {}): void`(`#update()`), `setMuted(muted: boolean): void`(`#setMuted()`), `destroy(): void`(`#destroy()`). 생성자는 무인자(`src/main.ts#HUD 마운트` `new HudOverlay()`).
- 모달 공개 API 6종(시그니처 불변): `TaskModal.open(kind, payload)` 오버로드 4종(`TaskModal#open()`) → `Promise<TaskResult>` / `ComplaintModal.show(complaint)`(`ComplaintModal#show()`) / `ReturnCartModal.open(round)`(`ReturnCartModal#open()`) → `Promise<string[] | null>` / `HoldShelfModal.open(round)`(`HoldShelfModal#open()`) → `Promise<string | null>` / `LibrarySelectorModal.open()`(`LibrarySelectorModal#open()`) / `maybeShowTutorial(root, onDone?)`(`TutorialOverlay#maybeShowTutorial()`).
- `PATRON_VISUALS`(`src/assets/assetRegistry.ts#PATRON_VISUALS`) 10키 값(읽기 전용): `expert #8b5cf6 "전"`, `indecisive #f59e0b "우"`, `impatient #ef4444 "빠"`, `nitpicker #f97316 "트"`, `arrogant #e11d48 "거"`, `cheerful #22c55e "쾌"`, `gentle #14b8a6 "온"`, `skeptical #0ea5e9 "의"`, `demanding #a855f7 "요"`, `with_child #eab308 "어"`.

### 확정 (신규 계약 — 본 변경에서 도입)
- **CSS 토큰**(`:root` 추가분, 이름 고정):
  - 타입: `--type-xs: 11px` / `--type-sm: 14px` / `--type-md: 20px` / `--type-lg: 32px` / `--hud-value-size: 17px`(HUD 값 17px 유지용 하위 토큰). 타입 4단 중 `--type-lg: 32px`는 결산 제목(`src/ui/styles.css#.summary-title`)에 적용한다.
  - 색 역할: `--accent-shelving: #fbbf24`(amber) / `--accent-sorting: #14b8a6`(teal) / `--accent-complaint: #fb7185`(rose) / `--satisfaction-ok` / `--satisfaction-warn` / `--satisfaction-danger`
  - 모션: `--motion-day`(Day 전환 320ms) / `--motion-panel`(패널 등장 220ms·링 전이) / `--motion-fast`(수치 롤 160ms)
  - 간격·형태: `--space-1`~`--space-4`, `--radius-hud`, `--radius-panel`, `--shadow-panel`
  - 미사용(정의됨·향후 사용): `--satisfaction-ok`, `--radius-panel`, `--shadow-panel`
- **HUD DOM 계약**: `#hud-root`(`src/ui/styles.css#hud-root`, `pointer-events: none`) 안에 `.hud-region.hud-tl` / `.hud-tr` / `.hud-bl` / `.hud-br` / `.hud-timer-ring` 5개 컨테이너. 각 카드(`.hud-card`)만 `pointer-events: auto`(`#.hud-card`)를 유지한다.
- **패널 클래스 계약**(추가 클래스만, 기존 클래스 유지):
  - `ReturnCartModal` → `modal-panel task-panel panel-cart`
  - `HoldShelfModal` → `modal-panel task-panel panel-shelf`
  - `ComplaintModal` → `modal-panel complaint-panel panel-complaint`
  - `DaySummaryStage` → `summary-panel panel-summary`
  - `LibrarySelectorModal`·`TutorialOverlay` → 무변경(공유 토큰·`focus-visible`로 톤 자동 반영)
- **오버레이 정렬 훅·과업 속성**: `.overlay-cart` / `.overlay-shelf` / `.overlay-complaint`(정렬축), `.task-panel[data-task="shelving"|"sorting"]`(액센트) — CSS가 의존하는 계약이다.
- **초상 DOM 계약**(초안 → 확정): `<span class="patron-portrait" data-patron="<PatronTypeId>" style="--patron-color: <hex>"><span class="patron-initial">전</span></span>`. `data-patron`은 `PATRON_TYPES`(`src/data/patrons.ts#PATRON_TYPES`)의 `id`, 색·글자는 `PATRON_VISUALS`에서 온다. 구현(`HudOverlay`·`ComplaintModal`)은 `PATRON_VISUALS`를 import해 `style.setProperty("--patron-color", …)`로 색을 주입한다.
- **`FeatureFlag` 계약**: `export type FeatureFlag = "spatial" | "audio" | "telemetry" | "juice" | "camera" | "sprites" | "iso" | "uiV2";`(`src/services/featureFlags.ts#FeatureFlag` 확장), `DEFAULTS`(`#DEFAULTS`)에 `uiV2: true` 추가. 롤백 키는 `?uiV2=0`·`"off"`·`"false"`(`#readOverrides() 파싱` 재사용) 및 localStorage `library-game.flags.v1`(`#STORAGE_KEY`).

### 초안 (구현 시 확정 가능 — 계약 아님)
- 타이머 링은 SVG `circle` 2개(배경·진행)로 구현하고 `stroke-dasharray`/`stroke-dashoffset`으로 진행률을 표현한다.
- 모션 시간: Day 전환 320ms, 패널 등장 220ms, 수치 롤 160ms(위 모션 토큰으로 확정).
- 결산 도장은 CSS 회전 텍스트(통과=success, 재도전=warning)로 구현한다.

## 7. 예외 · 엣지 케이스

1. **타이머는 패널 열림 중에도 계속 흐른다**: `DayPlayStage.ts#update() Day tick`의 Day tick은 모달 대기 중에도 진행되고 `#update() HUD 갱신`의 HUD 갱신이 동시에 발생한다 → 모션·전환 중 수치 갱신이 겹쳐도 링·게이지가 튀지 않아야 하며, 갱신은 값 비교 후 변경 시에만 DOM을 쓴다.
2. **빈 대기열**: `maxPatienceRatio`는 대기 0건일 때 `1`로 계산된다(`DayPlayStage.ts#refreshHud() maxPatienceRatio`) → 좌하 칩 영역은 "대기 없음" 상태를 표시하고 0 나눗셈·NaN을 만들지 않는다.
3. **인내심 임계 경계**: `ratio < 0.3`(`HudOverlay.ts#update() 인내심 임계`)과 만족도 60%/30% 경계에서 클래스 전환이 1회만 일어나고 깜빡임이 없어야 한다(경계값 자체는 기존 규칙 유지).
4. **응답 제한 임계**: `remaining <= 2_500`(`HudOverlay.ts#update() 응답 임계`)과 `RESPONSE_LIMIT_MS = 8_000`(`src/systems/balance.ts#RESPONSE_LIMIT_MS`) 조합에서 카운트다운 표시가 음수로 내려가지 않는다(`Math.max(0, …)` `DayPlayStage.ts#refreshHud() 응답 잔여` 유지).
5. **responseRemainingMs null**: 응대 중이 아닐 때(null) 응답 표시만 "--"로 두고, 타이머 링은 Day 잔여 시간을 상시 표시한다(FR-3). 상태 전환 시 레이아웃 시프트가 없어야 한다.
6. **`uiV2` off/미지원 저장소**: `localStorage` 접근 불가·파손 시 `readOverrides()`(`#readOverrides()`)가 기본값으로 폴백하므로 `uiV2` 기본값 `true`가 적용된다. `?uiV2=0`이면 기존 단일 `.hud` 레이아웃으로 완전 복귀해야 한다.
7. **모달 중첩·전환 경합**: 결산 전환(`DayPlayStage.ts#endDay()`)과 모달 close(`#update() 모달 close`·`#onDestroyEvent() 모달 close`)가 겹칠 때 HUD 갱신이 파괴된 root를 건드리지 않아야 한다(`destroy()` `#destroy()` `root?.replaceChildren()` 후 갱신 가드 유지).
8. **720px 이하**: 기존 `@media (max-width: 720px)`(`src/ui/styles.css#@media (max-width: 720px)`) 규칙과 4코너 규칙이 충돌하지 않아야 한다(해당 구간에서는 코너를 2열 스택으로 폴백).
9. **긴 텍스트**: 도서관명·책 제목이 길 때(`.hud-value` 말줄임 `#.hud-value 말줄임` 유지) 코너 폭이 늘어나 중앙을 침범하지 않는다.
10. **초상 데이터 누락**: `PATRON_VISUALS`에 없는 `PatronTypeId`가 들어오면 중립 색(`--muted`)과 `?` 라벨로 폴백하고 예외를 던지지 않는다.
11. **reduced motion**: 모션 토큰이 켜져 있어도 축소 규칙(`#@media (prefers-reduced-motion)`)이 최종 우선한다.
12. **포커스 복원**: 오버레이 close 후 포커스가 사라진 노드로 돌아가지 않도록 기존 `trapFocus()`(`src/ui/dom.ts#trapFocus()`) 흐름을 유지한다.

## 8. 수용 기준 (AC-n)

- **AC-1**: `src/ui/styles.css` `:root`에 `--type-xs`/`--type-sm`/`--type-md`/`--type-lg`와 `--accent-shelving`/`--accent-sorting`/`--accent-complaint`가 존재하고, 신규 셀렉터에서 해당 토큰을 참조한다(`grep`으로 확인).
- **AC-2**: 브라우저 1280×720에서 HUD가 4개 코너에 분포하고 중앙 상단에 타이머 링이 표시된다(스크린샷 대조, 카드가 중앙 상단을 점유하지 않음).
- **AC-3**: Day 진행 중 타이머 링의 진행률과 수치가 1초 이내 주기로 갱신되고, 링 값이 감소 방향으로만 변한다.
- **AC-4**: 만족도 60% 미만에서 게이지 색이 ok→warn, 30% 미만에서 warn→danger로 바뀐다(값 조작 또는 상태 주입으로 확인).
- **AC-5**: 대기 0건이면 좌하 칩 0개, n건이면 n개 칩이 표시되고 각 칩에 1글자 초상이 보인다.
- **AC-6**: 카트 열기 → 하단 시트(하단 정렬·기존 `.task-panel` 720px 폭 유지), 서가 → 우측 패널, 민원 → 하단 대화 패널 + 발화자 초상, 결산 → 보고서형 + 통과/재도전 도장이 표시된다.
- **AC-7**: 4개 화면의 계산된 패널 폭이 각각 `760px`(기본·민원)·`720px`(업무·카트·서가)·`680px`(결산)·`520px`(튜토리얼) 규칙과 일치한다(개발자 도구 computed style 확인).
- **AC-8**: 초상 렌더 결과에 `<img>`·외부 URL·base64 이미지가 0건이고, 사용된 10색 hex가 `PATRON_VISUALS`(`src/assets/assetRegistry.ts#PATRON_VISUALS`)와 문자열 일치한다.
- **AC-9**: `?uiV2=0`으로 접속하면 기존 단일 상단 `.hud` 레이아웃으로 복귀하고, 파라미터 없음(기본 `true`)에서 4코너 레이아웃이 표시된다.
- **AC-10**: 키보드만으로 음소거 토글 → 모달 열기 → 선택 → 닫기를 수행할 수 있고, 각 단계에서 `focus-visible` 아웃라인(`outline: 2px solid var(--accent);`)이 보인다.
- **AC-11**: `prefers-reduced-motion: reduce` 환경에서 신규 모션의 계산된 `transition-duration`/`animation-duration`이 `1e-06s`(=`0.001ms !important`, 기존 규칙)로 축소된다.
- **AC-12**: `npm run check`·`npm test`·`npm run build`가 모두 exit 0이고, 브라우저 콘솔 error 0건이다.
- **AC-13**: `git diff --stat`에서 `src/systems/`, `src/data/`, `src/types/` 변경이 0건이고 `package.json` 의존성 변경이 0건이다.

## 9. 가정과 리스크

### 가정
- A-1: `PATRON_VISUALS`는 melonJS `Renderer` 도형 전용이며 `paintAsset()`(`#paintAsset()`)은 반환 `void`·DOM/이미지/`toDataURL`/cache 사용 0건이므로 **DOM 초상은 동일 10색·1글자 라벨을 CSS로 재구성**한다(신규 에셋 0). `paintPatron()`(`#paintPatron()`)은 `fillRect`/`fillEllipse`/`setColor`만 사용한다.
- A-2: UI 단위 테스트는 `environment: "node"`(`vite.config.ts#test(environment/include)`) + UI 테스트 0건 + 신규 의존성 0 제약 때문에 신규 도입하지 않는다. 검증은 `npm run check`·`npm run build`·기존 22파일(217 테스트) `npm test` 회귀 + 브라우저(ego-browser → Aside MCP → 프로젝트 E2E) 수동 시나리오로 한다.
- A-3: `playwright.config.*`·`@playwright/test` 부재이므로 T-06의 "Playwright before/after 스크린샷"은 **브라우저 도구 스크린샷 + 수동 시각 대조**로 대체한다(도입은 사용자 승인 필요 항목).
- A-4: 4코너 배치는 CSS만으로 불가하다 — `HudOverlay.mount()`가 단일 `.hud`에 카드 6개를 append(`#mount()`)하므로 `HudOverlay.ts` DOM 구조 수정이 필수이며, `pointer-events`(`#hud-root`(`src/ui/styles.css#hud-root`) none, `.hud-card`(`#.hud-card`) auto)와 z-index를 재검증한다.
- A-5: `modal-panel` 공유 셸 변경은 6개 화면 동시 회귀이므로 셸 분화는 추가 클래스(`panel-cart`/`panel-shelf`/`panel-complaint`/`panel-summary`) 오버라이드로 한정하고 기존 폭(760/720/680/520)은 보존한다.
- A-6: `D-08`(토큰 하드코딩 금지)은 현재 코드가 다수 위반(`src/ui/styles.css#(기존 리터럴 하드코딩 다수)`)이므로 토큰 정리 범위를 신규·수정 셀렉터로 한정하고 전면 리팩터링하지 않는다.
- A-7: Day 타이머는 패널 열림 중에도 계속 흐르므로(`DayPlayStage.ts#update() Day tick`) 모션·전환 중 상태 갱신이 `hudTimer >= 200`(`#update() HUD 갱신`) 갱신과 충돌하지 않는지 검증 항목에 포함한다.
- A-8: `uiV2` 문자열은 현재 `src/`·`tests/`에 0건이므로 `FeatureFlag` 유니온(`#FeatureFlag`)·`DEFAULTS`(`#DEFAULTS`)에 추가하고 소비 지점(`src/main.ts#HUD 마운트`)을 신설해야 한다. 롤백 경로는 `setEnabled()`(`#setEnabled()`)와 URL 쿼리(`"0"`/`"off"`/`"false"`, `#readOverrides() 파싱`)로 자동 확보된다.
- A-9: 테스트 수집 범위가 `tests/**/*.test.ts`뿐이므로(`vite.config.ts#test(environment/include)`) 신규 테스트가 생기면 `tests/`에만 배치한다.

### 리스크
- R-1: 6개 오버레이 동시 회귀 — 폭·정렬 오버라이드가 셸 공통 규칙과 충돌할 수 있다. 완화: 추가 클래스 한정 + AC-7 computed width 확인.
- R-2: 200ms 갱신과 모션의 경합으로 게이지·링이 튈 수 있다. 완화: 값 비교 후 갱신, `prefers-reduced-motion` 즉시 축소.
- R-3: `uiV2` 신설로 `readOverrides()`(`#readOverrides()`)의 `Object.keys(DEFAULTS)` 순회 대상이 늘어나 텔레메트리·공간 플래그 동작에 영향이 없어야 한다(기본값 `true`라 동작 불변).
- R-4: 4코너 HUD가 캔버스 클릭을 가로챌 수 있다(`pointer-events`). 완화: 영역 컨테이너는 `none`, 카드만 `auto` 유지.
- R-5: 브라우저 자동화 도구 미가용 시 시각 검증이 수동에 의존한다(대체 검증 명시).

### 11범주 인계 대조표

| # 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1(원 요구 출처) | §2 Step T-01 | 반영 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 R-1·R-4 | 반영 |
| ③ 제안 결과 | `## 제안 결과` | §4(FR-2~FR-8)·§8(AC-2~AC-6) | §3 매핑표·§6 | 반영 |
| ④ 영향 시스템·`경로#심볼` | `## 영향` + `- 참조:` | §3 표 | §2 각 Step 파일 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5(NFR-1·NFR-8)·§7 | §5 R-3·R-4 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-08:` | §9 가정 A-1~A-9 | §1 Tier 근거·§5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 R-5 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-0n: … 폐기 대안` + `- 용어:` | §6 확정/초안 구분·§7 | §5(기각 대안 준수) | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5(NFR-2·NFR-3)·§9 A-2 | §2 각 Step 검증·§4 DoD | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`·`## 제약` | §9 가정·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 인계·§9 모의 독해 | §3 매핑표·§6 흐름 | 반영 |

- **대조 결과**: 11/11 반영(누락 0건).
- **인용 규약**: 코드 위치는 심볼(`경로#심볼`)로 지목하고, 줄번호는 §9 「코드 기준 스냅샷」에만 기록한다(구현 변경 시 본문 갱신 불필요).
- **모의 독해**: 새 세션이 `spec.md`·`plan.md`만으로 영향 파일·토큰 이름·패널 클래스·검증 명령·롤백 경로를 재구성할 수 있다(1줄 판정: 통과).

### 코드 기준 스냅샷
> 기준: `HEAD f2bb3b4` + 본 intent 구현 diff(미커밋). 줄번호는 참고용 스냅샷이며 계약은 심볼명이다. 구현 변경 시 갱신하지 않는다.

| 파일 | 심볼 · 셀렉터 | 줄 |
| :--- | :--- | :--- |
| `src/ui/styles.css` | `:root` 토큰 | 1 |
| `src/ui/styles.css` | `#hud-root` | 89 |
| `src/ui/styles.css` | `.hud` | 102 |
| `src/ui/styles.css` | `.hud-card` | 113 |
| `src/ui/styles.css` | `.modal-overlay` | 185 |
| `src/ui/styles.css` | `.modal-panel` | 196 |
| `src/ui/styles.css` | `.task-panel` | 468 |
| `src/ui/styles.css` | `.complaint-panel` | 699 |
| `src/ui/styles.css` | `.summary-panel` | 786 |
| `src/ui/styles.css` | `.summary-title` | 805 |
| `src/ui/styles.css` | `.tutorial-panel` | 1198 |
| `src/ui/styles.css` | `.hud-region` | 1367 |
| `src/ui/styles.css` | `.hud-timer-ring` | 1414 |
| `src/ui/styles.css` | `.patron-portrait` | 1648 |
| `src/ui/styles.css` | `:focus-visible` | 923 |
| `src/ui/styles.css` | `@media (prefers-reduced-motion)` | 1224 |
| `src/ui/styles.css` | `@keyframes day-enter` | 1761 |
| `src/ui/styles.css` | `@keyframes value-roll` | 1772 |
| `src/ui/HudOverlay.ts` | `HudExtras` | 67 |
| `src/ui/HudOverlay.ts` | `HudMountOptions` | 79 |
| `src/ui/HudOverlay.ts` | `mount()` | 118 |
| `src/ui/HudOverlay.ts` | `update()` | 277 |
| `src/ui/HudOverlay.ts` | `destroy()` | 446 |
| `src/stages/DayPlayStage.ts` | `update()` | 420 |
| `src/stages/DayPlayStage.ts` | `refreshHud()` | 1720 |
| `src/stages/DaySummaryStage.ts` | `summary-panel` | 138 |
| `src/services/featureFlags.ts` | `FeatureFlag` | 5 |
| `src/services/featureFlags.ts` | `DEFAULTS` | 17 |
| `src/main.ts` | `HUD 마운트` | 55 |
| `src/assets/assetRegistry.ts` | `PATRON_VISUALS` | 81 |

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
