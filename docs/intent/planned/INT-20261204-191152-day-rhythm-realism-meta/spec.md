# Spec: 사서 게임 하루 리듬·리얼리즘 업무·메타 진행 확장
- Intent: [INT-20261204-191152](intent.md) | Status: planned | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T19:16:30+09:00

## 1. 개요

- **목표**: 균일 타이머·3종 퀴즈 반복 구조를 `개관 준비 → 피크 → 마감` 3페이즈 Day + 실제 사서 업무(반납·예약) + 단골 이용자/평판/예산 + 진행 저장으로 확장한다.
- **1차 릴리스(T-01/T-02/T-04/T-06)**: 3페이즈 Day, 반납함·예약도서 업무, 단골 NPC·평판/예산, `localStorage` 진행 저장.
- **2차 확장(T-03/T-05)**: 연체/분실 안내·서가 읽기, 장서 확충(KDC 분야 투자)·Day 7 이벤트.
- **전제(차단 조건)**: 이 intent의 구현은 `INT-20261204-191151`(코어 루프: 공간 조작·대기열·시간 압박) 완료 후에만 착수한다. 코어 루프 미완료 상태에서는 페이즈·업무 확장의 체감과 검증이 성립하지 않으므로, 본 spec/plan은 문서 게이트만 개방하고 구현은 차단한다(plan §1·§5).
- **원 요구**: "게임인데 너무 재미가없고 실감나지도 않는데 좋은 아이디어가 없니? 너가 게임전문가라고 가정하고 어떤 도구를 사용해서 단계를 밟아서 재밌게할건지 얘기해봐" → "그 내용을 @z_skill_intent_create 해서 만들어줄래?" (출처: 대화 요청 2026-12-04, 공통 — INT-20261204-191151)

## 2. 범위 (In-scope / Out-of-scope)

### In-scope (1차 릴리스)

- 3페이즈 Day(개관 준비/피크/마감)와 페이즈별 목표·민원 밀도·HUD 표시(T-01).
- 반납함 정리(청구기호 순 정렬), 예약도서 선반(예약 요청 ↔ 후보 장서 매칭) 업무 2종(T-02).
- 단골 이용자 5명, 동료 사서·관장 NPC, 도서관 평판(0~100)/예산(>=0)(T-04).
- `localStorage` 기반 진행 저장(도서관별 분리, 버전/손상 폴백)(T-06).
- HUD·Day 결산 확장, 신규 업무 키보드 접근성, `INT-20261204-191151` 호환/회귀(T-07).

### Later (2차 확장)

- 연체/분실 안내, 서가 읽기(청구기호 순서 오류 찾기)(T-03).
- 예산 기반 KDC 분야 장서 확충, Day 7 이벤트(T-05).

### Out-of-scope

- 모바일·터치 UI, 멀티플레이, 서버 저장/계정, 실제 도서관 행정 시스템 연동.
- 최종 그래픽 에셋 교체(프로토타입 페인터 유지).
- `INT-20261204-191151`의 코어 루프(공간 조작·대기열·시간 압박) 구현 자체.
- 정보나루 Open API 계약 변경, KDC 10대분류·이용자 10유형 데이터 계약 변경.

## 3. 영향 시스템 · 모듈 · 데이터

### 3.1 모듈별 실측 위치와 변경 방향

> 인용 `경로:라인`은 2026-12-04 19:16:34 소스 재포맷 이후 실측값이다(intent.md 참조 7건 드리프트 보정 — §9 ④).

| 모듈 | 실측 위치(현재) | 현재 동작 | 변경 방향 |
| :--- | :--- | :--- | :--- |
| Day 설정/상태 `src/systems/dayCycleSystem.ts` | `:5` `dayConfig`, `:7` `durationSec = min(180, 120 + (day-1)*15)`, `:8` `targetTasks = 8 + (day-1)*2`, `:9` `minInterval = max(18, 40 - (day-1)*4)`, `:10` `maxInterval = max(minInterval+12, 60 - (day-1)*5)`, `:19` `createDayState`, `:32` `tick`, `:47` `applyOutcome`, `:58` `isGoalReached`(완료 건수만), `:66` `summarize`, `:68` 정확도, `:70` `complaintScore=satisfaction`, `:77` `passed = completed>=target && satisfaction>=60` | 균일 타이머, 페이즈 개념 없음(`phase`/`페이즈` grep 0건) | 페이즈 계산·페이즈별 민원 밀도·페이즈 통계를 순수 함수로 추가(기존 시그니처 하위 호환) |
| 플레이 스테이지 `src/stages/DayPlayStage.ts` | `:145` `update`, `:150` `!interactionActive && !ended` 게이트, `:151` `tick`, `:152` `maybeSpawn`, `:154` 종료/목표 체크, `:159`~`:165` `activateNext`→`runComplaint`, `:168`~`:171` HUD 200ms 갱신, `:203` `buildScene`, `:207`~`:226` 서가 10개, `:228`~`:240` 작업대 3개, `:242`~`:261` NPC 3명(860/980/1100, y=450), `:263` 사서(620,600), `:266` 힌트(40,688), `:276` `onShelfClick`, `:283` `startTask`, `:320` `runTask`, `:361` 만족도 +2/+3/-3, `:369` `runComplaint`, `:396` 민원 delta, `:435`~`:438` `markPatronServed`, `:440` `adjustSatisfaction`, `:445` `endDay`, `:455` `summarize`, `:456` `withSummary`, `:457` HUD, `:458` `state.change(DAY_SUMMARY_STATE, ...)` | 3종 퀴즈 트리거 + 민원 | 반납 카트·예약 선반 트리거 추가, 페이즈 HUD/결산 연동, 단골 NPC 배치·대화 |
| Day 결산 `src/stages/DaySummaryStage.ts` | `:9`~`:14` `statCard`, `:31` `dayConfig(summary.day)`, `:32`~`:33` Pass/Retry, `:35`~`:44` 다음 Day/재도전 버튼, `:45`~`:52` 도서관 변경, `:54` `.summary-panel`, `:63` verdict, `:65`~`:70` 4개 지표(업무 완료/정확도/민원 점수/최종 만족도), `:72` 메시지, `:77` actions, `:80` overlay | 4지표 + Pass/Retry | 페이즈별 완료/시도, 평판/예산 증감, 만난 단골 표시 및 저장 트리거 |
| HUD `src/ui/HudOverlay.ts` | `:15`~`:22` 표시 노드(libraryName/regionName/bookCount/dayLabel/remaining/goal/satisfactionValue/bar), `:28`~`:35` 노드 생성, `:37`~`:60` `.hud`/`.hud-card`/`.hud-row`, `:65` `update(session, dayState?)`, `:84`~`:95` Day/시간/목표, `:97`~`:106` 만족도·바 | 페이즈·평판·예산 필드 없음 | 페이즈 라벨·페이즈 남은 시간·평판·예산·반납/예약 카운트 노드 추가 |
| 세션 `src/state/gameSession.ts` | `:11` `createGameSession`(day 1, satisfaction 100, outcomes/history []), `:23` `withLibrary`(outcomes 리셋, day/satisfaction/history 유지), `:45` `withDay`, `:49` `withOutcome`, `:53` `withSatisfaction`, `:57` `withSummary`, `:67` 모듈 변수 `current`, `:70`~`:92` `sessionStore` | 메모리 전용(localStorage/sessionStorage/indexedDB 0건) | 진행 저장 스토어와의 경계 정의, 도서관 변경 시 진행 로드/생성 |
| 타입 `src/types/game.ts` | `:37` `DayConfig`, `:44` `TaskKind`(shelving·bookSearch·callNumber), `:52` `DayState`, `:63` `DaySummary`, `:80` `GameSession` | 3업무·4지표 | optional 필드만 추가(페이즈 상태·페이즈 통계·메타 증감), `TaskKind` 확장은 별도 유니온 |
| 타입 `src/types/library.ts` | `:5`~`:15` `LibraryInfo`, `:17`~`:28` `BookRecord`(ISBN·서명·저자·출판사·분류·청구기호) | 대출/예약/연체 상태 필드 없음 | 타입 변경 없음. 합성 업무 데이터는 세션 장서에서 파생 |
| 이용자/민원 `src/data/patrons.ts` | `:7` `PatronType`, `:14`~`:60` `PATRON_TYPES` 10종, `:65` `COMPLAINTS` 13건, `:451` `pickComplaint` | 10유형·13민원 | 변경 없음. 단골 정의는 신규 `src/data/regulars.ts`로 분리 |
| 민원 시스템 `src/systems/complaintSystem.ts` | `:80` `intervalMs`, `:87` `createComplaintQueue`, `:101` `maybeSpawn`, `:125` `activateNext`, `:138` `dismissComplaint`, `:155` `resolveComplaint` | 초기 간격 고정 | 페이즈 배율을 간격 계산에 주입(순수 함수 인자 추가) |
| NPC `src/entities/PatronNpc.ts` | `:6` 클래스, `:7` `typeId`, `:8` `served`, `:16` `label`, `:20` `isServed`, `:24` `setServed`, `:28` draw(응대 시 alpha 0.45, `:36`) | 유형 라벨·응대 표시만 | 단골 이름/기억 말풍선 표시용 선택 필드 추가 |
| 태스크 로직 `src/tasks/callNumberLogic.ts` | `:66` `authorMarkOf`, `:82` `buildCallNumber`, `:88` `000` 폴백, `:93` `fullLabel`, `:107` `validateCallNumber`, `:169` `makeLabelChoices` | 청구기호 생성/검증 | 반납 정렬·서가 읽기에서 재사용(변경 없음) |
| 라벨 태스크 `src/tasks/callNumberLabelTask.ts` | `:20`~`:42` `parseCallNumber`, `:48` `createLabelRound`, `:62` 선택지 4개, `:67` `evaluateLabel` | 라벨 4지선다 | 반납/서가 읽기의 청구기호 파싱 재사용 |
| 서가 배치 `src/tasks/shelvingTask.ts` | `:39` `createShelvingRound`, `:44` `correctMainClass`, `:54` `evaluateShelving` | KDC 대분류 4지선다 | 변경 없음(회귀 대상) |
| 도서 찾기 `src/tasks/bookSearchTask.ts` | `:74` `createSearchRound`, `:83` 단서 2개, `:86`~`:91` 후보 3~4권, `:97` `evaluateSearch` | 단서→후보 매칭 | 예약도서 후보 생성 패턴 재사용 |
| KDC `src/data/kdc.ts` | `:8`~`:19` KDC 10종, `:22` `kdcMainClassOf`, `:31` `kdcClassNameOf`, `:36` `isValidClassNo` | 분류 유틸 | 변경 없음(장서 확충·서가 읽기에서 재사용) |
| 에셋 `src/assets/assetRegistry.ts` | `:21` `ShelfAssetKey`, `:22` `PatronAssetKey`, `:24`~`:31` `AssetKey`, `:33` `AssetPaintOptions`, `:38` `AssetPainter`, `:51`~`:62` `KDC_SHELF_CLASSES`, `:65`~`:76` `PATRON_VISUALS`, `:193` `paintShelf`, `:262` `paintPatron`, `:286` `createPrototypePainterImpl`, `:342` `activePainter`, `:345` `setAssetPainter`, `:349` `getAssetPainter`, `:353` `paintAsset`, `:362`~`:365` 미등록 키 폴백 | 프로토타입 페인터 | 반납 카트·예약 선반 키 추가(미등록 키 폴백 활용) |
| 스타일 `src/ui/styles.css` | `:1`~`:12` `:root` 토큰, `:62` `.hud`, `:73` `.hud-card`, `:145` `.modal-overlay`, `:156` `.modal-panel`, `:261` `.modal-actions`, `:268` `.choice-grid`, `:275`~`:276` `.button-primary`/`.button-ghost` 공통, `:295` `.button-primary`, `:302` `.button-ghost`, `:476` `.task-choices`, `:482` `.task-choice`, `:698` `.complaint-choices`, `:735` `.summary-overlay`, `:746` `.summary-panel`, `:795` `.summary-grid`, `:831` `.summary-actions` | 기존 토큰·패널 | 페이즈 배지·평판/예산·반납/예약 정렬 UI 클래스 추가 |
| 부트스트랩 `src/main.ts` | `:22` bootstrap DOM, `:33` Application 1280×720, `:38` init, `:41` HUD, `:52` selector, `:62` `state.change`, `:67` `state.set(USER)`, `:71` `selector.open` | 선택 즉시 Day1 | 도서관 선택 시 저장된 진행 로드 후 Day/만족도/평판/예산 복원 |
| 빌드/검증 | `package.json` scripts: `dev`, `build`(`npm run typecheck && vite build`), `preview`, `test`, `typecheck`, `lint`, `lint:fix`, `format`, `format:check`, `check`; deps `melonjs ^20.18.0`; devDeps `@types/node`, `oxfmt`, `oxlint`, `typescript`, `vite`, `vitest`; `vite.config.ts:7` port 5173, `:12`~`:15` test node / `tests/**/*.test.ts`; `tsconfig.json:6` strict true; `index.html:14`~`:23` `#app`/`#screen`, `:24`~`:28` `#hud-root`/`#modal-root` | 9파일/99테스트 통과 | 신규 순수 모듈 Vitest 추가, 기존 테스트 회귀 0 |

### 3.2 데이터

- **기존**: `BookRecord`(ISBN·서명·저자·출판사·분류·청구기호), `LibraryInfo`(`libCode` 포함), `DayConfig`/`DayState`/`DaySummary`/`GameSession`, `Complaint`/`PatronType`.
- **신규(1차)**: `DayPhase`, `PhaseConfig`, `DayPhaseState`, `ReturnRound`, `HoldRequest`, `HoldRound`, `RegularPatron`, `LibraryProgress`.
- **신규(2차)**: `OverdueCase`, `ShelfReadingRound`.
- **합성 데이터 원칙**: 실제 대출/예약/연체 API가 없으므로(정보나루 응답에 상태 필드 없음) 예약 요청·연체일은 **세션 장서 기반 합성 데이터**로 만들고, seeded RNG를 주입해 결정적으로 생성한다.
- **외부 API 계약 변경 없음**.

## 4. 기능 요구사항 (FR-n)

- **FR-1 3페이즈 Day**: `durationSec`을 25/50/25 비율(페이즈 최소 20초)로 분할하고 라벨 `개관 준비`/`피크`/`마감`을 표시한다. 페이즈별 목표 문구·민원 밀도·HUD 표시를 제공하며 Day 종료(`remainingMs<=0`) 또는 목표 달성 시 결산으로 전환한다.
- **FR-2 반납함 정리(1차)**: 반납 도서 5권을 청구기호 오름차순으로 정렬한다. 기존 `buildCallNumber`/`callNumberLogic`을 재사용하고, 정답 +2/오답 -3, 첫 오류에 위치 안내를 제공한다. 개관 준비·마감 페이즈에서 등장한다.
- **FR-3 예약도서 선반(1차)**: 예약 요청(서명·저자·ISBN)과 후보 3~4권 중 정답 1권을 골라 예약 선반에 배치한다. 정답 +3/오답 -3. 피크 페이즈에서 등장한다.
- **FR-4 연체/분실 안내(2차)**: 합성 연체일 기반으로 `연체료 안내`/`반납 독려`/`분실 처리` 중 올바른 안내를 선택한다. 정답 +3/오답 -3, 민원·`PATRON` 유형과 연결한다.
- **FR-5 서가 읽기(2차)**: 6~8권 중 청구기호 순서가 틀린 1권을 찾아 올바른 위치를 안내한다. 정답 +2/오답 -3.
- **FR-6 단골·동료·관장(1차)**: 단골 5명(이름·유형·마지막 방문일·기억 1~3개), 동료 사서/관장 2명(일일 팁·목표)을 둔다. 응대 시 짧은 대화를 제공하고 단골 기억은 Day 간 유지한다.
- **FR-7 평판·예산(1차)**: 평판 0~100, 예산 >=0. Day 결산 통과 시 평판 +3·예산 `100 + 완료×10`, 실패 시 평판 -5·예산 +30. HUD·결산에 표시하며 2차에서 예산으로 KDC 분야 장서를 확충한다.
- **FR-8 진행 저장(1차)**: `library-game.progress.v1`에 `{ version: 1, libraries: Record<libCode, LibraryProgress> }`를 저장한다. 도서관 선택 시 로드, Day 결산 시 저장, 버전 불일치/손상 시 새 진행으로 폴백한다. PII를 저장하지 않는다.
- **FR-9 HUD/결산 확장(1차)**: HUD에 페이즈·페이즈 남은 시간·평판·예산·반납/예약 카운트를, 결산에 페이즈별 완료/시도·평판/예산 증감·만난 단골을 표시한다.
- **FR-10 장서 확충·Day 7 이벤트(2차)**: 예산으로 KDC 분야 투자 레벨을 올리고, Day 7 특별 이벤트(예: 어린이 프로그램)로 목표·민원 구성을 변화시킨다. 외부 API 장서는 변경하지 않고 세션 내 보너스/표시로 구현한다.
- **FR-11 `INT-20261204-191151` 호환**: 새 코어 루프(공간 조작·대기열·시간 압박) 위에서 동작하고 기존 FR/AC 회귀 0, 기존 99테스트 통과를 유지한다.
- **FR-12 키보드 접근성**: 신규 업무(반납/예약/연체/서가 읽기)를 키보드만으로 수행할 수 있고 포커스 표시·포커스 트랩·Esc 닫기를 제공한다.

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 성능**: 1280×720 데스크톱에서 60fps 유지. `localStorage` 쓰기는 Day 결산·스테이지 전환 시로 배치하고 매 프레임 쓰기를 금지한다.
- **NFR-2 보안·프라이버시**: 로컬 전용. PII·계정·시크릿 저장 0건. 저장 데이터는 진행 수치·단골 기억(가상 이름)으로 한정한다.
- **NFR-3 저장 신뢰성**: 스키마 `version` 검증, 도서관(`libCode`)별 분리, 손상 JSON·quota 초과·storage 비활성 시 메모리 폴백(게임 진행은 계속).
- **NFR-4 호환성**: `INT-20261204-191151` 및 기존 99테스트와 호환, 최신 데스크톱 브라우저(Chromium/Firefox/Safari) 지원.
- **NFR-5 유지보수·테스트**: 페이즈/반납/예약/연체/서가 읽기/평판/저장을 순수 함수로 분리하고 RNG를 주입해 Vitest로 검증한다.
- **NFR-6 접근성**: 키보드 조작, `prefers-reduced-motion` 존중, 텍스트 대비 4.5:1 이상.
- **NFR-7 한국어 UI**: 업무·분류 용어 표기 일관성(예: `청구기호`, `예약도서`, `연체`).
- **NFR-8 데이터 무결성**: 합성 대출/예약/연체 데이터는 seeded RNG로 결정적으로 생성하고 중복 ISBN을 제거한다.

## 6. 인터페이스 · 데이터 스키마

### 6.1 확정(계약)

```ts
export type DayPhase = "opening" | "peak" | "closing";

export interface PhaseConfig {
  phase: DayPhase;
  startMs: number;
  endMs: number;
  label: string;
  goal: string;
  complaintIntervalMultiplier: number;
}

export interface DayPhaseState {
  phase: DayPhase;
  phaseElapsedMs: number;
  phaseRemainingMs: number;
}

export interface ReturnRound {
  books: BookRecord[];
  expectedOrder: string[]; // isbn13 오름차순(청구기호 기준)
}

export interface HoldRequest {
  id: string;
  bookname: string;
  authors: string;
  isbn13?: string;
  patronTypeId: PatronTypeId;
}

export interface HoldRound {
  request: HoldRequest;
  candidates: BookRecord[];
  targetIsbn13: string;
}

export interface OverdueCase {
  book: BookRecord;
  dueDate: string;
  daysOverdue: number;
}

export interface ShelfReadingRound {
  books: BookRecord[];
  misplacedIsbn13: string;
  expectedIndex: number;
}

export interface RegularPatron {
  id: string;
  name: string;
  patronTypeId: PatronTypeId;
  lastSeenDay: number;
  memory: string[];
}

export interface LibraryProgress {
  version: 1;
  libCode: string;
  day: number;
  satisfaction: number;
  reputation: number;
  budget: number;
  regulars: Record<string, RegularPatron>;
  history: DaySummary[];
}
```

### 6.2 확정 함수 시그니처

```ts
phaseConfig(day: number): PhaseConfig[];
phaseAt(elapsedMs: number, durationSec: number): DayPhaseState;
createReturnRound(books: BookRecord[], rand: () => number): ReturnRound | null;
createHoldRound(books: BookRecord[], rand: () => number): HoldRound | null;
createOverdueCase(book: BookRecord, day: number, rand: () => number): OverdueCase | null;
createShelfReadingRound(books: BookRecord[], rand: () => number): ShelfReadingRound | null;
applyMetaOutcome(progress: LibraryProgress, summary: DaySummary): LibraryProgress;
loadProgress(libCode: string): LibraryProgress | null;
saveProgress(progress: LibraryProgress): void;
clearProgress(libCode: string): void;
```

### 6.3 초안(구현 조정 가능)

- 상수: `PHASE_RATIOS = [0.25, 0.5, 0.25]`, `MIN_PHASE_MS = 20000`, `RETURN_BOOKS = 5`, `HOLD_CANDIDATES = 4`, `SHELF_READING_BOOKS = 7`, `REPUTATION_PASS_DELTA = 3`, `REPUTATION_FAIL_DELTA = -5`, `BUDGET_PASS_BASE = 100`, `BUDGET_PER_COMPLETED = 10`, `BUDGET_FAIL_BASE = 30`, `REGULAR_MEMORY_MAX = 3`.
- 초기값: 평판 50, 예산 500(밸런스 조정 가능).
- 저장 키: `library-game.progress.v1`. 손상/버전 불일치 시 `null` 반환 후 새 진행 생성.
- 페이즈 경계: `elapsedMs` 기준으로 계산하며 마지막 페이즈는 Day 종료까지 유지한다.
- 민원 밀도: `complaintIntervalMultiplier` opening `1.2` / peak `0.75` / closing `1.0`(간격에 곱함).
- `DaySummary`·`DayState`·`GameSession` 확장은 **optional 필드 추가만** 허용한다(하위 호환):
  - `DayState.phase?: DayPhase`
  - `DaySummary.phases?: { phase: DayPhase; completed: number; attempts: number }[]`
  - `DaySummary.reputationDelta?: number`, `budgetDelta?: number`, `regularsMet?: string[]`
  - `GameSession.reputation?: number`, `budget?: number`
- `TaskKind`는 기존 3종을 유지하고 신규 업무는 별도 `RealisticTaskKind = "return" | "hold" | "overdue" | "shelfReading"`로 분리한다(기존 유니온 확장으로 인한 회귀 방지).

## 7. 예외 · 엣지 케이스

| # | 상황 | 기대 동작 |
| :--- | :--- | :--- |
| 1 | 세션 장서 0권 또는 유효 ISBN 0권 | 신규 업무 시작 불가 + 기존 한국어 안내 문구(hint) 표시, Day는 계속 |
| 2 | 중복 ISBN 존재 | `uniqueByIsbn`으로 제거 후 라운드 생성 |
| 3 | 반납 정렬 대상 5권 미만 | 가능한 권수로 축소, 2권 미만이면 업무 스킵 |
| 4 | 예약 후보 3권 미만 | 후보 수를 실제 권수로 축소, 1권이면 업무 스킵 |
| 5 | 예약 요청과 후보 불일치(합성 데이터 오류) | 라운드 폐기 후 재생성 1회, 재실패 시 스킵 |
| 6 | 페이즈 경계와 Day 종료가 동시 발생 | Day 종료 우선, 결산 1회만 전환 |
| 7 | 응대(모달) 중 페이즈 전환 | 모달 유지, 복귀 후 최신 페이즈로 HUD 갱신 |
| 8 | `localStorage` 비활성/예외 | 메모리 폴백, 저장 실패를 게임 흐름에 전파하지 않음 |
| 9 | 저장 JSON 손상/스키마 불일치 | `null` 반환 후 새 진행, 손상 데이터 덮어쓰기 |
| 10 | quota 초과 | 저장 생략 + 콘솔 경고 1회, 진행은 메모리 유지 |
| 11 | 도서관 변경 | `libCode`별 진행 분리, 이전 도서관 진행 보존 |
| 12 | 평판/예산 범위 초과 | 평판 0~100, 예산 >=0으로 클램프 |
| 13 | 연체일 계산 불가(날짜 파싱 실패) | 해당 케이스 스킵, 예외 전파 금지 |
| 14 | 서가 읽기 대상 3권 미만 | 업무 스킵 + 안내 |
| 15 | 결산 중복 저장 | 동일 Day 결산 1회만 저장(멱등) |
| 16 | `INT-20261204-191151` 미완료 | 구현 착수 차단(문서 게이트만 개방) |
| 17 | 키보드 포커스 이탈 | 포커스 트랩 + Esc로 모달 닫기, 트리거로 포커스 복귀 |

## 8. 수용 기준 (AC-n)

- **AC-1 (FR-1)**: Given Day1(120초) 시작, When Day가 진행되면, Then 페이즈가 30/60/30초로 `개관 준비`→`피크`→`마감` 순 전환되고 각 페이즈 최소 20초가 보장된다.
- **AC-2 (FR-2)**: Given 반납 5권, When 청구기호 오름차순으로 정렬 제출하면, Then 정답 +2가 적용되고 오답 시 -3과 첫 오류 위치 안내가 표시된다.
- **AC-3 (FR-3)**: Given 예약 요청 1건과 후보 3~4권, When 정답 도서를 예약 선반에 배치하면, Then 정답 +3, 오답 -3이 적용된다.
- **AC-4 (FR-4)**: Given 합성 연체 케이스, When 올바른 안내를 선택하면, Then 정답 +3, 오답 -3이 적용되고 민원 만족도에 반영된다.
- **AC-5 (FR-5)**: Given 6~8권, When 순서가 틀린 1권을 지목하면, Then 정답 +2, 오답 -3이 적용된다.
- **AC-6 (FR-6)**: Given 단골 5명, When Day를 넘겨 재방문하면, Then 마지막 방문일과 기억(최대 3개)이 유지되고 대화가 표시된다.
- **AC-7 (FR-7)**: Given Day 결산, When 통과하면, Then 평판 +3·예산 `100 + 완료×10`이 적용되고, 실패하면 평판 -5·예산 +30이 적용되며 값이 0~100/>=0으로 클램프된다.
- **AC-8 (FR-8)**: Given Day 결산, When 저장 후 새로고침하면, Then 동일 `libCode`에서 day/평판/예산/단골이 복원되고 타 도서관 진행은 분리된다.
- **AC-9 (FR-9)**: Given 플레이 중, When HUD를 보면, Then 페이즈·페이즈 남은 시간·평판·예산·반납/예약 카운트가 표시되고 결산에는 페이즈별 완료/시도·증감·단골이 표시된다.
- **AC-10 (FR-10)**: Given 2차 범위, When 예산으로 KDC 분야에 투자하면, Then 레벨이 저장되고 Day 7 이벤트가 목표/민원 구성을 바꾼다.
- **AC-11 (FR-11)**: Given `INT-20261204-191151` 완료 상태, When 기존 3업무·민원·결산을 수행하면, Then 기존 동작과 99테스트가 회귀 없이 통과한다.
- **AC-12 (FR-12)**: Given 신규 업무 모달, When 키보드만으로 선택·제출·닫기를 수행하면, Then 마우스 없이 완료되고 포커스 표시·트랩·Esc가 동작한다.
- **AC-13 (회귀)**: Given 전체 테스트 스위트, When `npm test`를 실행하면, Then 기존 99건 + 신규 테스트가 모두 통과한다.
- **AC-14 (빌드/정적/브라우저)**: Given 최종 변경, When `npm run lint`·`npm run typecheck`·`npm test`·`npm run build`를 실행하고 주요 플로우를 브라우저로 수행하면, Then 모두 exit 0이고 콘솔 error 0건이다.

## 9. 가정과 리스크

### 9.1 가정

- `INT-20261204-191151`(코어 루프) 완료 후 구현을 착수한다.
- 데스크톱 1280×720, 최신 브라우저, 단일 플레이어.
- 실제 대출/예약/연체 API가 없으므로 합성 데이터를 사용한다.
- 저장은 `localStorage` 로컬 전용이며 PII를 저장하지 않는다.
- 페이즈 비율·상수·초기 평판/예산은 초안이며 플레이테스트로 조정한다.
- **결정 반영**: D-03(3페이즈)=FR-1, D-04(반납·예약 1차, 연체·서가 읽기·프로그램 후속)=FR-2·FR-3·FR-4·FR-5, D-05(단골·평판/예산 1차, 장서 확충·Day 7 이벤트 후속)=FR-6·FR-7·FR-10, D-06(localStorage)=FR-8, D-07(intent 1 완료 후 착수)=§1·§9.1, D-08(업무 동사 우선·행정 절차 단순화)=FR-2~FR-5.

### 9.2 리스크

| 리스크 | 가능성 | 영향 | 완화 | 담당 Step |
| :--- | :--- | :--- | :--- | :--- |
| `INT-20261204-191151` 미완료/지연 | 높음 | 높음 | 구현 착수 차단, 문서 게이트만 개방, 선행 완료 후 재개 | §1 |
| 저장 스키마 변경·마이그레이션 | 중간 | 중간 | `version` 고정, 손상/불일치 시 새 진행, 도서관별 분리 | Step 1 |
| 장서 데이터 부족(합성 업무) | 중간 | 중간 | 라운드 축소·스킵 규칙, seeded RNG, 중복 ISBN 제거 | Step 3·5 |
| 범위 과다(1·2차 혼재) | 높음 | 중간 | 1차/2차 Step 분리, 2차는 후속 릴리스 | Step 5·6 |
| 밸런스(평판/예산/페이즈 길이) | 중간 | 중간 | 초안 상수 + 플레이테스트 2회 조정 | Step 8 |
| 기존 테스트·동작 회귀 | 중간 | 높음 | optional 필드만 추가, 기존 시그니처 유지, 전수 테스트 | Step 7·8 |
| 프라이버시(로컬 저장) | 낮음 | 중간 | PII 0, 가상 이름만, 저장 키/스키마 문서화 | Step 1 |
| 접근성(신규 모달) | 중간 | 중간 | 키보드 우선 구현, 포커스 트랩·Esc, 대비 검사 | Step 7 |

### 9.3 11범주 × 대조표

| # | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① | 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② | 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1·§2 | §5 | 기록 |
| ③ | 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ | 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템`, `- 참조:` | §3 | §2 | 기록(드리프트 보정) |
| ⑤ | 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ | 결정 `D-n`·근거·폐기 대안 | `- D-01`~`- D-08` | §9 | §5 | 기록 |
| ⑦ | 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ | 용어·표기·선호·기각 접근 | `- D-04`·`- D-08` 폐기 대안 | §6·§7 | §5 | 기록 |
| ⑨ | 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 기록 |
| ⑩ | 미확정·가정 | `## 미해결 질문`, `## 제약` | §9·§10 | §5 | 기록 |
| ⑪ | 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 기록 |

- ④ line drift 보정: intent 참조 7건 line drift → 2026-12-04 19:16:34 재포맷 기준 실측 행으로 보정
- 6요소 대조: 원 요구(§1) / `D-n`(§2·§9.1) / `경로:라인`(§3.1) / 범위 밖·전제(§2·§9.1) / 환경·재현(§5·§9.1) / 인계 지시(§1·§9.4) — 6/6 반영.
- 원문 보존: 수치(`120`·`180`·`8`·`18`~`60`·`99`), 명령(`npm run dev`·`npm test`·`npm run build`·`npm run lint`·`npm run typecheck`), 버전(`melonjs ^20.18.0`·Node 22.22.0·npm 11.12.1·vitest 5.1.2), `경로:라인`은 원문/실측 그대로 기재.

### 9.4 새 세션 모의 독해

- spec/plan만으로 T-01~T-07을 순서대로 구현 가능(intent 1 완료 후).

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
