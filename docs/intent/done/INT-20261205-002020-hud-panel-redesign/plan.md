# Plan: HUD·패널 정보구조·비주얼 리디자인 (4코너 HUD)
- Intent: [INT-20261205-002020](intent.md) | Tier: 3 | 작성일: 2026-12-05
- Intent updated_at: 2026-12-05T00:20:20+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **등급**: **Tier 3 (Strict)** — 자동 판정.
- **근거**:
  1. **다파일 구조 변경**: `src/ui/styles.css`(1,323행) 전역 토큰·레이아웃 규칙 + `src/ui/HudOverlay.ts` DOM 구조 재편(단일 `.hud` → 4코너 + 타이머 링) + 오버레이 6종 + 스테이지 2종 + `src/main.ts` + `src/services/featureFlags.ts` = 12개 이상 파일.
  2. **공유 셸 회귀 파급**: `.modal-panel`(`src/ui/styles.css#.modal-panel`)을 5개 모달·튜토리얼이 공유하므로 단일 변경이 6개 화면에 동시 파급된다.
  3. **검증 난도**: UI 테스트 0건(`vite.config.ts#test(environment/include)` `environment: "node"`), F-E 브라우저 검증 필수 → 전수 확인(빌드·정적·테스트·브라우저) 필요.
  4. **롤백 경로 신설**: `uiV2` 플래그를 새로 만들어야 하고(`src/services/featureFlags.ts#FeatureFlag`에 문자열 0건), 신·구 레이아웃 공존을 보장해야 한다.
- **교차 검증**: 실제 변경이 `src/ui/`·`src/stages/`·`src/main.ts`·`src/services/`에 걸쳐 있고 게임 규칙(`src/systems/balance.ts`)은 참조 전용이므로, 구현 착수 후 diff가 `src/ui/` 단일 모듈로 축소되면 Tier 2 하향 재산정 여지가 있다(하향 시 완료 보고에 오버라이드 기록).
- **설계 생략 불가**: Tier 1 Fast-path 미적용.

## 2. 실행 순서 (Steps)

각 Step은 원자적이며, 실패 시 해당 Step만 `git checkout -- <파일>`로 롤백한다.

### T-01 IA·디자인 토큰 (`P1`)
- **범위**: `src/ui/styles.css` `:root`(`#:root`) 확장 + 신규 클래스 골격 정의.
- **내용**:
  1. 기존 10색 토큰은 **보존**하고(`--bg` `#0b1120`, `--panel`, `--panel-border`, `--text`, `--muted`, `--accent`, `--accent-strong`, `--danger`, `--success`, `--warning`), 타입 4단(`--type-xs: 11px`/`--type-sm: 14px`/`--type-md: 20px`/`--type-lg: 32px`)을 추가한다.
  2. 활동 액센트 토큰 `--accent-shelving: #fbbf24`/`--accent-sorting: #14b8a6`/`--accent-complaint: #fb7185`, 상태 토큰 `--satisfaction-ok/-warn/-danger`, 간격·반경·그림자 토큰을 정의한다.
  3. 기존 `.hud-label`(11px `#.hud-label`)·`.hud-value`(17px `#.hud-value`)·`.hud-timer`(20px `#.hud-timer`)는 토큰 참조로 치환하되 **계산값은 유지**한다.
- **검증**: `npm run check` exit 0, `grep -n "type-lg" src/ui/styles.css` 확인.
- **롤백**: `git checkout -- src/ui/styles.css`.

### T-02 4코너 HUD (`P1`)
- **범위**: `src/ui/HudOverlay.ts`(`mount()` `#mount()`, 카드 `#mount() 카드 6개`, `root.append` `#mount() append`) + `src/ui/styles.css` HUD 규칙(`#.hud 계열(카드 6개)`).
- **내용**:
  1. `mount()`가 `.hud-region.hud-tl` / `.hud-tr` / `.hud-bl` / `.hud-br` + `.hud-timer-ring` 5개 컨테이너를 만들고, 기존 카드 6개(`hud-library`/`hud-day`/`hud-queue`/`hud-satisfaction`/`hud-meta`/`hud-controls`)를 매핑해 배치한다: 좌상=`hud-library`+`hud-day`, 우상=`hud-satisfaction`, 좌하=`hud-queue`, 우하=`hud-meta`, 중앙 상단=타이머 링+목표, 음소거는 우상 모서리.
  2. `.hud`(`#.hud`)는 `position: absolute; top/left/right: 16px; flex-wrap: wrap` 구조 → `inset: 0` + `pointer-events: none` + 4영역 그리드로 대체하고, `.hud-card`의 `pointer-events: auto`(`#.hud-card`)는 유지한다.
  3. 타이머 링: SVG `circle` 2개, 남은 시간 비율로 `stroke-dashoffset` 갱신. `update()`(`#update()`)에서 기존 `remaining`(`#update() 응답 임계`)·`goal` 엘리먼트 갱신 경로에 링 갱신을 추가한다.
- **검증**: 1280×720 스크린샷에서 4코너 분포 + 중앙 상단 비점유 확인, 콘솔 error 0.
- **롤백**: `git checkout -- src/ui/HudOverlay.ts src/ui/styles.css`.

### T-03 활동별 패널 그릇 (`P1`)
- **범위**: `src/ui/{ReturnCartModal,HoldShelfModal,ComplaintModal,TaskModal}.ts` + `src/stages/DaySummaryStage.ts`(`#summary-panel`) + `src/ui/styles.css` 셸 규칙(`#.modal-overlay`·`#.modal-panel`·`#.task-panel`·`#.complaint-panel`·`#.summary-panel`·`#.tutorial-panel`).
- **내용**:
  1. 클래스 추가만 수행(기존 클래스 유지): 카트 `panel-cart`(하단 시트), 서가 `panel-shelf`(우측 패널), 민원 `panel-complaint`, 결산 `panel-summary`. `TaskModal`은 클래스 추가, `LibrarySelectorModal`·`TutorialOverlay`는 무변경(톤은 공유 토큰으로 자동).
  2. 오버레이 정렬 축 추가: 카트·민원은 `align-items: flex-end`(하단), 서가는 `justify-content: flex-end`(우측).
  3. 결산은 `summary-header`(`#summary-header`)의 `summary-verdict is-pass|is-retry`(`#summary-verdict`)를 도장 형태로 강화하고 `summary-actions`(`#summary-actions`) 버튼을 액센트 토큰에 연결한다.
  4. **폭 규칙 보존**: 760(`#.modal-panel`)/720(`#.task-panel`)/680(`#.summary-panel`)/520(`#.tutorial-panel`) 재정의 금지, 추가 클래스는 폭을 선언하지 않는다.
- **검증**: AC-6·AC-7(computed width), 6개 화면 각각 열고 닫기 회귀 확인.
- **롤백**: 파일별 `git checkout`.

### T-04 초상·상태색 (`P2`)
- **범위**: `src/ui/ComplaintModal.ts`(초상 삽입) + `src/ui/styles.css`(`.patron-portrait`·상태색), `src/assets/assetRegistry.ts`(`PATRON_VISUALS` `#PATRON_VISUALS` **읽기 전용**)·`src/data/patrons.ts`(`PATRON_TYPES` `#PATRON_TYPES` **읽기 전용**).
- **내용**:
  1. `<span class="patron-portrait" data-patron="<id>" style="--patron-color: <hex>"><span class="patron-initial">전</span></span>` 구조로 10유형 초상을 CSS 재구성한다(배경 = `--patron-color` 그라디언트, 이니셜 = `PATRON_VISUALS.label`).
  2. `ComplaintModal`은 `patronInfo()`(`#patronInfo()`)가 이미 유형을 해석하므로 그 결과로 초상을 렌더하고 `show()`(`#show()`) 시그니처는 유지한다.
  3. 만족도 게이지에 60%/30% 임계 클래스, 인내심에 `ratio < 0.3`(`HudOverlay.ts#update() 인내심 임계`) 기반 `is-danger`를 유지·확장한다.
  4. 활동 액센트를 패널 헤더·주 버튼에 적용한다.
- **금지**: `paintAsset()`(`#paintAsset()`) 호출·`paintPatron()`(`#paintPatron()`) 재사용·이미지 에셋 생성 0건.
- **검증**: AC-4·AC-5·AC-8(hex 문자열 일치, `<img>` 0건).
- **롤백**: 해당 파일 `git checkout`.

### T-05 모션·접근성 (`P2`)
- **범위**: `src/ui/styles.css`(`#:focus-visible` focus-visible, `#@media (prefers-reduced-motion)` reduced motion) + 신규 모션 규칙.
- **내용**:
  1. Day 전환(320ms)·패널 등장(220ms, 카트 상승/서가 좌측 슬라이드)·수치 롤(160ms)을 CSS transition/keyframes로 추가한다.
  2. `prefers-reduced-motion: reduce`(`#@media (prefers-reduced-motion)`) 블록에 신규 클래스의 `animation-duration`/`transition-duration` `0.001ms !important`를 포함한다(`#@media (prefers-reduced-motion)` 방식).
  3. `focus-visible`(`#:focus-visible`)에 `.patron-portrait`를 제외한 신규 인터랙티브 셀렉터(패널 버튼·칩·링 토글)를 추가한다.
  4. `role="dialog"`+`aria-modal="true"` 5곳과 `trapFocus()`(`src/ui/dom.ts#trapFocus()`) 사용을 유지한다.
- **검증**: AC-10·AC-11, `npm run check` exit 0.
- **롤백**: `git checkout -- src/ui/styles.css`.

### T-06 `uiV2` 플래그·검증 (`P2`)
- **범위**: `src/services/featureFlags.ts`(`#FeatureFlag`·`#DEFAULTS`) + `src/main.ts`(`#HUD 마운트`) + 검증 실행.
- **내용**:
  1. `FeatureFlag`에 `"uiV2"` 추가(`#FeatureFlag`, 7종), `DEFAULTS`에 `uiV2: true` 추가(`#DEFAULTS`). `STORAGE_KEY`(`#STORAGE_KEY`)·`readOverrides()`(`#readOverrides()`)·`setEnabled()`(`#setEnabled()`)는 재사용(변경 없음).
  2. `src/main.ts#HUD 마운트`에서 `isEnabled("uiV2")`로 신 HUD(4코너)/구 HUD(단일 상단) 마운트를 분기한다. 구 레이아웃 경로는 기존 카드 6개 구조를 그대로 사용한다.
  3. 검증 실행: `npm run check` → `npm test`(22파일·217 테스트) → `npm run build` → 브라우저 시나리오.
  4. **브라우저 before/after**: `playwright.config.*`·`@playwright/test` 부재이므로 Playwright 도입 없이 브라우저 도구(ego-browser → Aside MCP → 프로젝트 E2E) 스크린샷 + 수동 시각 대조로 대체한다.
- **검증**: AC-1·AC-9·AC-12·AC-13.
- **롤백**: `git checkout -- src/services/featureFlags.ts src/main.ts` 또는 운영 중 `?uiV2=0`.

## 3. Intent 태스크 매핑

| Intent 태스크 | Step | 주요 FR / AC | 주요 파일 |
| :--- | :--- | :--- | :--- |
| T-01 [P1] IA·디자인 토큰 | **T-01** | FR-1 / AC-1 | `src/ui/styles.css`(`#:root`) |
| T-02 [P1] 4코너 HUD | **T-02** | FR-2·FR-3·FR-4·FR-5·FR-6·FR-7 / AC-2·AC-3·AC-5 | `src/ui/HudOverlay.ts`(`#mount()`·`#update()`), `src/ui/styles.css`(`#.hud 계열(카드 6개)`) |
| T-03 [P1] 활동별 패널 그릇 | **T-03** | FR-8·FR-9·FR-11 / AC-6·AC-7 | 6개 모달, `DaySummaryStage.ts`(`#summary-panel`), `styles.css`(`#.modal-overlay`·`#.modal-panel`·`#.task-panel`·`#.complaint-panel`·`#.summary-panel`·`#.tutorial-panel`) |
| T-04 [P2] 초상·상태색 | **T-04** | FR-10 / AC-4·AC-8 | `ComplaintModal.ts`(`#patronInfo()`·`#show()`), `styles.css`, `assetRegistry.ts`(읽기 전용 `#PATRON_VISUALS`), `patrons.ts`(읽기 전용 `#PATRON_TYPES`) |
| T-05 [P2] 모션·접근성 | **T-05** | FR-12·FR-14 / AC-10·AC-11 | `styles.css`(`#:focus-visible`·`#@media (prefers-reduced-motion)`) |
| T-06 [P2] 검증 | **T-06** | FR-13 / AC-9·AC-12·AC-13 | `featureFlags.ts`(`#FeatureFlag`·`#DEFAULTS`), `main.ts`(`#HUD 마운트`), 검증 명령 |

- 매핑 결과: `T-01`~`T-06` 6/6 대응, 미대응 태스크 0건.

## 4. 검증 계획 (DoD)

- **게이트**: `게이트: 필수(하드) / 근거: ① Tier 3(UI 다파일 구조 변경) / 방식: 2-pass / 미검증: 해당 없음`
  - 판정 근거 조건 번호: **① Tier 3**(§A 매트릭스 3호). `[배포·계약 자산 경로]`(`src/prompts/`·`src/roles/`·`scripts/` 등) 변경은 없으나 Tier 3 조건만으로 `필수(하드)`가 성립한다.
  - 방식: `zAgent-code-tester` 이후 `zAgent-conformance-reviewer` **상시 2-pass**(1차 순방향 → 2차 반증 전용). `PASS`/`PASS_WITH_NOTES`(비차단 근거 1줄) 없으면 완료 보고·`done` 전이 보류.
- **정적·빌드 DoD**:
  | 항목 | 명령 | 통과 기준 |
  | :--- | :--- | :--- |
  | 타입 | `npm run typecheck`(`tsc --noEmit`, `tsconfig.json#compilerOptions(strict)` `"strict": true`) | exit 0 |
  | 린트 | `npm run lint`(`oxlint`) | exit 0 |
  | 포맷 | `npm run format:check`(`oxfmt --check`) | exit 0 |
  | 통합 체크 | `npm run check` | exit 0 |
  | 테스트 | `npm test`(`vitest run`) | 22개 파일(217 테스트) 전부 pass |
  | 빌드 | `npm run build` | exit 0 |
- **F-E 브라우저 DoD**(Tier 3 필수):
  1. `npm run dev`(포트 5173) 기동, 1280×720에서 before/after 스크린샷 촬영.
  2. 콘솔 error 0건, uncaught exception 0건.
  3. 시나리오: 도서관 선택 → Day 시작 → 업무 1회 → 민원 1회 → 반납/예약 1회 → 결산 진입 → 재도전. 각 단계에서 HUD 4코너·패널 그릇·초상·임계색 확인.
  4. 키보드 전용 플로우(AC-10), `?uiV2=0` 롤백 플로우(AC-9), reduced motion(AC-11).
  5. 브라우저 도구 우선순위: ego-browser → Aside MCP → 프로젝트 E2E(Playwright). **Playwright 미설치 상태이므로 3순위는 "미도입·수동 대체"로 처리**하고 미수행 사유를 보고한다.
- **불변 확인**: `git diff --stat`에서 `src/systems/`·`src/data/`·`src/types/` 0건, `package.json` 의존성 0건(AC-13).
- **인코딩**: 신규·수정 파일 UTF-8 No BOM, 순수 LF(CR 0건).

## 5. 리스크 · 파급

| # | 리스크 | 영향 | 완화 / 대응 |
| :--- | :--- | :--- | :--- |
| R-1 | `modal-panel` 공유 셸(`#.modal-panel`) 변경이 5개 모달·튜토리얼에 동시 파급 | 6개 화면 회귀 | 추가 클래스 오버라이드만 사용, 폭 760/720/680/520 재정의 금지, AC-7로 computed width 확인 |
| R-2 | 4코너 HUD가 캔버스 클릭·드래그를 가로챔 | 월드 조작 불가 | `#hud-root`(`styles.css#hud-root`) `pointer-events: none` 유지, 카드만 `auto`(`#.hud-card`), 영역 컨테이너는 `none` |
| R-3 | Day 타이머가 패널 열림 중에도 진행(`DayPlayStage.ts#update() Day tick`) + `hudTimer >= 200`(`#update() HUD 갱신`) 갱신 경합 | 링·게이지 튐 | 값 비교 후 갱신, 모션은 CSS transform/opacity만 사용(레이아웃 유발 금지) |
| R-4 | `uiV2` 신설로 `readOverrides()`(`#readOverrides()`)의 `Object.keys(DEFAULTS)` 순회 확장 | 기존 플래그 동작 영향 가능 | 기본값 `true`로 동작 불변 확인, `resetFlagsForTest()`(`#resetFlagsForTest()`) 기반 회귀 확인 |
| R-5 | UI 테스트 0건 + `environment: "node"`(`vite.config.ts#test(environment/include)`) | 자동 회귀 안전망 부재 | 브라우저 수동 시나리오 + `npm run check`/`build`/22파일 회귀로 대체, 신규 테스트는 `tests/`에만 |
| R-6 | Playwright 미도입(`playwright.config.*`·`@playwright/test` 부재) | before/after 스크린샷 자동화 불가 | 브라우저 도구 스크린샷 + 수동 대조로 대체. **Playwright 도입은 신규 의존성 0 제약과 충돌하므로 사용자 승인 필요 항목**으로 남긴다 |
| R-7 | `D-08` 하드코딩 잔존(`styles.css#(기존 리터럴 하드코딩 다수)`) | 토큰 일관성 부분 미달 | 범위를 신규·수정 셀렉터로 한정, 기존 리터럴 확대 금지(최소 변경) |
| R-8 | 720px 이하 기존 미디어 쿼리(`#@media (max-width: 720px)`)와 4코너 규칙 충돌 | 좁은 화면 깨짐 | 해당 구간은 2열 스택 폴백, 기존 규칙 유지 |
| R-9 | `PATRON_VISUALS`(`#PATRON_VISUALS`)는 `Renderer` 도형 전용 | 초상 재사용 오해로 잘못된 API 호출 위험 | 색·라벨 값만 읽어 CSS로 재구성, `paintAsset`/`paintPatron` 호출 0건 명시 |
| R-10 | `INT-20261204-225053`(2.5D 월드)와 `src/ui/styles.css` 동시 수정 | 머지 충돌 | 착수 전 해당 intent의 변경 파일 확인, 충돌 시 토큰 블록 선반영 후 리베이스 |

- **기각 대안 준수**: 전면 팔레트 교체(D-05 폐기), CC0 초상 스프라이트(D-06 폐기), 단일 모달 유지+색만 변경(D-04 폐기), 상단 1줄/하단 바 레이아웃(D-03 폐기), 전면 교체(D-07 폐기)는 채택하지 않는다.
- **롤백 전략**: (1) 런타임 — `?uiV2=0` 또는 localStorage `library-game.flags.v1`에서 `uiV2: false`. (2) 코드 — Step 단위 `git checkout -- <파일>`. (3) 배포 — `npm run build` 후 이전 빌드 재배포.

## 6. 실행 흐름

```mermaid
flowchart TD
    S([착수]) --> C1{"INT-20261204-225053<br/>파일 충돌 확인"}
    C1 -->|충돌| M1["토큰 블록 선반영 후 리베이스"]
    C1 -->|없음| T01
    M1 --> T01

    T01["T-01 IA·디자인 토큰<br/>styles.css#:root"] --> V01{"npm run check"}
    V01 -->|fail| T01
    V01 -->|pass| T02

    T02["T-02 4코너 HUD<br/>HudOverlay#mount() + 카드 6개"] --> V02{"4코너 스크린샷<br/>콘솔 error 0"}
    V02 -->|fail| T02
    V02 -->|pass| T03

    T03["T-03 패널 그릇<br/>panel-cart / shelf / complaint / summary"] --> V03{"폭 760/720/680/520<br/>6화면 회귀"}
    V03 -->|fail| T03
    V03 -->|pass| T04

    T04["T-04 초상·상태색<br/>PATRON_VISUALS 10색 CSS 재구성"] --> V04{"AC-4·AC-5·AC-8"}
    V04 -->|fail| T04
    V04 -->|pass| T05

    T05["T-05 모션·접근성<br/>reduced motion #@media (prefers-reduced-motion) · focus #:focus-visible"] --> V05{"AC-10·AC-11"}
    V05 -->|fail| T05
    V05 -->|pass| T06

    T06["T-06 uiV2 플래그 + 검증<br/>featureFlags#FeatureFlag · main#HUD 마운트"] --> V06{"npm run check/test/build<br/>+ 브라우저 시나리오"}
    V06 -->|fail| FIX["결함 수정<br/>(최대 3회 루프)"]
    FIX --> T06
    V06 -->|pass| G{"정합성 게이트<br/>필수(하드) 2-pass"}
    G -->|PASS / PASS_WITH_NOTES| D([완료 보고])
    G -->|FAIL| FIX
```

- **의존 관계**: T-01 → T-02 → T-03 → T-04 → T-05 → T-06(순차). T-03과 T-04는 병렬 착수 가능하나 `src/ui/styles.css` 동시 수정 충돌을 피하기 위해 순차 실행한다.
- **중단 조건**: 설계 판단 변경·다중 모듈 확산·게임 규칙 변경 감지 시 즉시 중단하고 `zAgent-code-planner`로 회귀한다.
