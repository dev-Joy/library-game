# Spec: 사서 게임 코어 루프 재설계: 공간 조작·동시성·게임 필
- Intent: [INT-20261204-191151](intent.md) | Status: active | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T23:45:52+09:00

## 1. 개요

- **목표**: 현재의 `작업대 클릭 → 4지선다 모달 → 정답 판정` 루프를 `이동·집기·나르기·정렬·전달`의 **공간 조작** + **시간 압박** + **즉각 피드백**으로 전환한다.
- **재미 가설**: "바쁘지만 통제 가능한 느낌" — 속도·정확도·친절도의 트레이드오프에서 재미가 발생한다(D-03).
- **1차 버티컬 슬라이스**: ① 서가 배치 ② 청구기호 정렬 ③ 도서 찾기 ④ 민원 대기열·인내심 ⑤ 리스크 응대 ⑥ 주스(효과음·트윈·플로팅 텍스트·NPC 반응) ⑦ 계측 ⑧ 재미 검증 하네스(퍼널 뷰·밸런스 오버라이드·헤드리스 봇) ⑨ 5명 플레이테스트.
- **성공 지표(가설, 플레이테스트로 보정)**: 첫 업무까지 20초 이내 / 세션 10분 이상 / 모달 취소율 20% 미만 / 재도전율 50% 이상.
- **원 요구**: "게임인데 너무 재미가없고 실감나지도 않는데 … 어떤 도구를 사용해서 단계를 밟아서 재밌게할건지" (출처: 대화 요청 2026-12-04).
- **인계**: T-01(계측) → T-02(공간 조작) → T-03(대기열) → T-04(응대 리스크) → T-05(주스) → T-06(재미 검증 하네스·플레이테스트) → T-07(회귀) 순으로 구현한다.

## 2. 범위 (In-scope / Out-of-scope)

**In-scope (1차 버티컬 슬라이스)**
- 서가 배치·청구기호 정렬·도서 찾기의 공간 조작화(집기/운반/배치/전달).
- 민원 대기열·인내심 게이지·응대 제한 시간·Day 타이머 비정지.
- 관찰 단서 기반 리스크 응대(톤/행동 선택) + 응대 후 지침 피드백.
- 게임 필: 효과음 5종(pickup/place/success/fail/dayEnd), 트윈, 플로팅 텍스트, NPC 표정/말풍선, 카메라 줌, 음소거, reduced motion.
- HUD 확장(대기 인원/인내심/든 책/응대 남은 시간), 3단계 온보딩 튜토리얼 1회.
- 계측(localStorage `library-game.telemetry.v1`), 키보드 접근성, 회귀 검증.
- 재미 검증 하네스: `?debug=funnel` 퍼널 뷰(세션→첫 업무→첫 민원→Day 종료→재도전), `balance.ts` 쿼리 오버라이드, 느림·보통·공격적 3전략 헤드리스 봇(신규 의존성 0, Vitest).

**Out-of-scope**
- 모바일·터치 입력, 멀티플레이, 서버 저장/계정.
- 최종 그래픽 에셋 교체(코드 기반 프로토타입 유지, CC0 효과음만 도입).
- 하루 리듬·리얼리즘·메타 진행(별도 intent 2), 온라인 리더보드.
- 세션 저장/이어하기(기존 `sessionStore` 메모리 상태 유지).
- 기존 청구기호 라벨 부착 모달 업무는 이번 1차에서 **청구기호 정렬 업무로 대체**한다. `src/tasks/callNumberLogic.ts`의 `buildCallNumber`/`validateCallNumber`는 정렬 키·검증에 재사용한다.

## 3. 영향 시스템 · 모듈 · 데이터

> 실측 기준: 2026-12-04 19:16:34 소스 재포맷 이후. 모든 `경로:라인`은 해당 시점 ±0행 실측값이다.

| 레이어 | 파일 | 실측 `경로:라인` | 현재 동작 / 변경 지점 |
| :--- | :--- | :--- | :--- |
| 스테이지(입력·정리) | `src/stages/DayPlayStage.ts` | `:80` WorkStation pointerdown 등록, `:91` 해제, `:176` `onDestroyEvent` | 클릭 입력 등록/해제·정리 지점. 공간 조작 입력과 리스너 정리를 함께 확장한다. |
| 스테이지(코어 루프) | `src/stages/DayPlayStage.ts` | `:145` `update`, `:150` `!interactionActive && !ended` 게이트, `:151` `tick`, `:152` `maybeSpawn`, `:154` 종료/목표 체크 | 게이트가 참일 때만 Day 시간·민원 스폰이 진행되어 모달 중 시간이 정지한다 → 업무/응대 중에도 Day 타이머를 계속 흐르게 한다. |
| 스테이지(민원 진입) | `src/stages/DayPlayStage.ts` | `:159`~`:163` `activateNext`→`runComplaint`, `:168`~`:171` HUD 200ms 갱신 | 활성/대기 민원이 1건뿐인 순차 처리 → 인내심 있는 대기열로 교체. |
| 스테이지(씬 구성) | `src/stages/DayPlayStage.ts` | `:203` `buildScene`, `:207` 서가 루프, `:210`~`:211` 서가 좌표, `:218` 서가 라벨 | 서가 10개를 `BookshelfZone`으로 배치. 공간 조작의 드롭 대상이 된다. |
| 스테이지(스테이션) | `src/stages/DayPlayStage.ts` | `:228` 라벨 작업대(820,180,420,105), `:231` 데스크(820,310,420,110), `:234` 카트(40,570,320,110) | 클릭 시 모달을 여는 업무 진입점 → 집기/배치/전달 진입점으로 재해석. |
| 스테이지(NPC) | `src/stages/DayPlayStage.ts` | `:242`~`:243` NPC 루프(860/980/1100, y=450), `:263` 사서(620,600), `:266` 힌트(40,688) | 장식 NPC → 인내심·표정·말풍선을 가진 대기 이용자. |
| 스테이지(업무) | `src/stages/DayPlayStage.ts` | `:276` `onShelfClick`, `:283` `startTask`, `:290`/`:299`/`:309` 라운드 생성, `:295`/`:304`/`:314` `runTask` | 서가 클릭은 하이라이트·힌트만 갱신(업무 미연동) → 배치 목적지 선택으로 연결. |
| 스테이지(판정) | `src/stages/DayPlayStage.ts` | `:320` `runTask`, `:330` `interactionActive=true`, `:331` freeze, `:337`~`:341` `modal.open`, `:353` 취소, `:358` `evaluate`, `:360` `applyOutcome`, `:361` 만족도 +2/+3/-3, `:362` 세션 반영, `:365` 힌트 | 모달 취소 = 무페널티 취소 → 공간 조작 실패/취소 페널티 규칙으로 대체. |
| 스테이지(민원) | `src/stages/DayPlayStage.ts` | `:369` `runComplaint`, `:374` active true, `:380` `modal.show`, `:393` `resolveComplaint`, `:396` 만족도 delta, `:397`~`:400` `complaintsHandled`, `:408` `markPatronServed`, `:410`~`:412` `dismissComplaint` | 응대 시작 시 freeze, 모달 종료까지 시간 정지 → 응대 중 인내심·Day 시간 계속. |
| 스테이지(결산) | `src/stages/DayPlayStage.ts` | `:418` `withBookContext`, `:423` `GENERIC_COMPLAINT_CONTEXT`, `:440` `adjustSatisfaction`, `:445` `endDay`, `:449`~`:453` 모달 close, `:455`~`:458` `summarize`→`withSummary`→`state.change` | Day 종료 시 진행 중 업무/응대 정리 규칙을 명시해야 한다. |
| 민원 시스템 | `src/systems/complaintSystem.ts` | `:5` `QueuedComplaint`, `:11` `ComplaintResolution`, `:20` `ComplaintQueue`, `:30` `ComplaintContext`, `:42` `GENERIC_COMPLAINT_CONTEXT` | 대기열 타입에 인내심 필드가 없다 → `PatronQueueEntry`/`ComplaintRuntime` 확장. |
| 민원 시스템 | `src/systems/complaintSystem.ts` | `:87` `createComplaintQueue`, `:101` `maybeSpawn`, `:106` active/pending 게이트, `:125` `activateNext`, `:138` `dismissComplaint`, `:155` `resolveComplaint`, `:168`~`:169` 선택지 확정, `:177` `resolved` 누적 | 순수 함수 구조를 유지한 채 인내심 감소·다중 대기·스킵 페널티를 추가한다. |
| 민원 데이터 | `src/data/patrons.ts` | `:7` `PatronType`, `:14` `PATRON_TYPES` 10종, `:65` `COMPLAINTS` 13건, `:451` `pickComplaint` | 유형별 관찰 단서 메타를 추가하되 10종·13건 계약은 유지. |
| Day 시스템 | `src/systems/dayCycleSystem.ts` | `:5` `dayConfig`, `:19` `createDayState`, `:32` `tick`, `:47` `applyOutcome`, `:58` `isGoalReached`(완료 건수만), `:66` `summarize`, `:70` `complaintScore=satisfaction`, `:77` `passed = completed>=target && satisfaction>=60` | Day1 120초/8건, +15초(최대 180초)·+2건, 민원 간격 18~60초. 통과 조건은 유지. |
| 세션 상태 | `src/state/gameSession.ts` | `:11` `createGameSession`, `:23` `withLibrary`, `:45` `withDay`, `:49` `withOutcome`, `:53` `withSatisfaction`, `:57` `withSummary`, `:67`~`:92` `sessionStore`, `:70` `export const sessionStore` | 메모리 단일 객체+구독자 Set. 계측은 세션 밖 별도 저장소로 분리. |
| 엔티티(사서) | `src/entities/LibrarianAvatar.ts` | `:12`~`:21` 키 바인딩, `:28` `speed=260`, `:31`~`:32` 크기 38×52, `:39` `setFrozen`, `:43` `moveBy`, `:50` `update`, `:69`~`:74` 경계 `{x:20,y:150,width:1240,height:540}`, `:83` `dispose` | 이동은 결과에 영향이 없는 장식 → 운반·배치의 주체로 승격. |
| 엔티티(서가) | `src/entities/BookshelfZone.ts` | `:6` `mainClass`, `:10` 생성자, `:23` pointerdown, `:29` `setHighlight`, `:49` `dispose` | 클릭 콜백만 존재 → 드롭 대상/배치 판정 API 추가. |
| 엔티티(이용자) | `src/entities/PatronNpc.ts` | `:7` `typeId`, `:10` 생성자 44×60, `:16` label, `:20` `isServed`, `:24` `setServed`, `:28` draw | 표정/말풍선/인내심 표시를 draw 계층에서 확장. |
| UI(업무 모달) | `src/ui/TaskModal.ts` | `:13` `TaskResult`, `:65`~`:68` `open` 오버로드, `:115`~`:137` 서가 분기(인용 기준 `:121`), `:138`~`:181` 검색 분기(`:144`), `:182`~`:195` 라벨 분기(`:188`), `:253` overlay, `:263` Esc, `:271` Promise, `:276` `close`, `:280` `finish` | 4지선다 모달 → 공간 조작 보조 패널(정렬/라벨 확인)로 축소·대체. |
| UI(민원 모달) | `src/ui/ComplaintModal.ts` | `:9` `ComplaintResult`, `:19` `patronInfo`, `:49` `show`, `:61` `choose`, `:75`~`:100` 피드백, `:88`~`:91` 지침 표시, `:127`~`:133` ×, `:155` overlay, `:164`~`:168` Esc, `:182` `finish` | 단일 정답 선택 → 관찰 단서 + 톤/행동 선택 + 지침 피드백 패널. |
| UI(HUD) | `src/ui/HudOverlay.ts` | `:24` `mount`, `:28`~`:35` 표시 노드, `:65` `update`, `:73`~`:76` 장서 수, `:77`~`:82` 지역, `:85` `dayConfig`, `:89`~`:91` 시간, `:92`~`:95` 목표, `:97`~`:106` 만족도, `:109` `destroy` | 대기 인원/인내심/든 책/응대 남은 시간 노드를 추가. |
| 에셋 | `src/assets/assetRegistry.ts` | `:24` `AssetKey`, `:38` `AssetPainter`, `:51` `KDC_SHELF_CLASSES`, `:65` `PATRON_VISUALS`, `:338` 기본 페인터, `:345` `setAssetPainter`, `:353` `paintAsset`, `:362`~`:365` 미등록 키 폴백 | 모든 엔티티 그리기의 단일 진입점. 새 키(든 책·인내심 바·표정)를 추가. |
| 부트스트랩 | `src/main.ts` | `:22`~`:25` bootstrap DOM 조회, `:33` Application 1280×720, `:38` `init`, `:41` HUD, `:52` selector, `:62` `state.change`, `:67` `state.set(USER)`, `:71` `selector.open` | 오디오 언락·튜토리얼·계측 초기화 지점. |
| 타입(도서관) | `src/types/library.ts` | `:5` `LibraryInfo`, `:17` `BookRecord` | `BookRecord`: `isbn13`·`bookname`·`authors`·`publisher`·`publicationYear`·`classNo`·`className`·`kdcMainClass`·`callNumber?`·`bookImageURL?`. |
| 타입(게임) | `src/types/game.ts` | `:4`~`:14` `PatronTypeId` 10종, `:16` `CallNumber`, `:22` `ComplaintChoice`, `:30` `Complaint`, `:37` `DayConfig`, `:44` `TaskKind`, `:46` `TaskOutcome`, `:52` `DayState`, `:63` `DaySummary`, `:72` `GameBookSource`, `:80` `GameSession` | optional 필드 추가만 허용(하위 호환). |
| 데이터(KDC) | `src/data/kdc.ts` | `:8` `KDC_MAIN_CLASSES` 10종, `:22` `kdcMainClassOf`, `:31` `kdcClassNameOf`, `:36` `isValidClassNo` | 배치 판정의 기준 데이터. 변경 없음. |
| 태스크(배치) | `src/tasks/shelvingTask.ts` | `:5` `ShelvingRound`, `:11` `ShelvingEvaluation`, `:39` `createShelvingRound`, `:54`~`:57` `evaluateShelving` | 순수 로직 재사용(서가 드롭 판정에 `correctMainClass` 사용). |
| 태스크(검색) | `src/tasks/bookSearchTask.ts` | `:4` `SearchClue`, `:9` `SearchRound`, `:15` `SearchEvaluation`, `:74` `createSearchRound`, `:97`~`:100` `evaluateSearch` | 단서 1~2개·후보 3~4권 재사용, 전달 대상 판정 추가. |
| 태스크(라벨) | `src/tasks/callNumberLabelTask.ts` | `:7` `LabelRound`, `:13` `LabelEvaluation`, `:48` `createLabelRound`, `:67`~`:75` `evaluateLabel` | 정렬 업무로 확장(5권 순서 판정). |
| 태스크(청구기호) | `src/tasks/callNumberLogic.ts` | `:66` `authorMarkOf`, `:82` `buildCallNumber`, `:107` `validateCallNumber`, `:169` `makeLabelChoices` | 정렬 키 산출에 재사용. |
| UI 스타일 | `src/ui/styles.css` | `:31` `#app`, `:37` `#screen`, `:45` canvas, `:49` `#hud-root`, `:55` `#modal-root`, `:62` `.hud`, `:73` `.hud-card`, `:145` `.modal-overlay`, `:156` `.modal-panel`, `:428` `.task-panel`, `:476` `.task-choices`, `:482` `.task-choice`, `:615` `.task-feedback`, `:659` `.complaint-*`, `:735` `.summary-overlay` | 인내심 바·플로팅 텍스트·포커스 링·특수 효과 스타일 추가. |

**데이터 계약(유지 대상)**
- `BookRecord`(`src/types/library.ts:17`): 위 10개 필드. `callNumber?`는 선택 필드.
- `Complaint`/`ComplaintChoice`(`src/types/game.ts:22`·`:30`): `id`·`patronTypeId`·`situation`·`choices[]`, 선택지는 `id`·`text`·`isRecommended`·`satisfactionDelta`·`feedback`.
- `DayState`(`src/types/game.ts:52`): `day`·`elapsedMs`·`remainingMs`·`completed`·`wrong`·`satisfaction`·`complaintsHandled`·`status`.
- `TaskOutcome`(`src/types/game.ts:46`): `kind`·`correct`·`bookIsbn13`.
- `GameSession`(`src/types/game.ts:80`): `library`·`books`·`bookSource`·지역 3필드·`day`·`satisfaction`·`outcomes`·`history`.
- **외부 API 계약 변경 없음**: 정보나루 프록시·정규화 응답(`LibraryInfo`)과 KDC 10대분류는 그대로 사용한다.

## 4. 기능 요구사항 (FR-n)

- **FR-1 공간 조작 기본**: 사서 캐릭터가 책 1권을 집고(`CarriedBook`), 이동·운반·배치/전달할 수 있다. 클릭과 키보드(`E` 집기/놓기, 방향키 이동) 양쪽을 지원한다.
- **FR-2 서가 배치**: 카트의 책을 KDC 대분류에 맞는 서가에 배치한다. 정답 +2, 오답 -3. 배치된 책이 해당 서가 위에 시각적으로 표시된다.
- **FR-3 청구기호 정렬**: 반납 5권을 청구기호 순으로 정렬한다. `callNumber ?? buildCallNumber(classNo, authors, bookname).fullLabel` 기준 `localeCompare("ko", { numeric: true })`, 동률은 `isbn13`. 정답 +2, 오답 -3, 첫 오류 위치를 안내한다. (기존 라벨 부착 모달은 정렬 업무로 대체)
- **FR-4 도서 찾아주기**: 단서 1~2개로 후보 3~4권 중 정답을 찾아 이용자에게 전달한다. 정답 +3, 오답 -3.
- **FR-5 민원 대기열·인내심**: 민원 이용자가 2~4명 대기하고 각자 20~40초 인내심을 가진다. 응대 중에도 인내심과 Day 타이머가 계속 감소한다.
- **FR-6 응대 제한 시간**: 응대 1건당 8초. 타임아웃 또는 닫기 = 건너뜀으로 처리하고 페널티를 적용한다.
- **FR-7 관찰 단서**: 이용자 유형별 최소 2개의 관찰 단서를 제공하되, 선택 전 정답/권장 여부를 노출하지 않는다(`dataset.correct` 등 사전 노출 금지).
- **FR-8 리스크 기반 응대**: 선택지 3개, 만족도·대기 영향이 차등. 선택 후 이용자 유형별 응대 지침을 피드백한다.
- **FR-9 게임 필**: 효과음 5종(`pickup`/`place`/`success`/`fail`/`dayEnd`), 트윈, 플로팅 텍스트, NPC 표정/말풍선, 카메라 줌, 음소거, `prefers-reduced-motion` 대응.
- **FR-10 HUD·온보딩**: HUD에 대기 인원·인내심·든 책·응대 남은 시간을 표시한다. 3단계 튜토리얼을 최초 1회 제공한다.
- **FR-11 계측**: 세션 시작/업무 시작·완료·취소/민원 시작·해결·스킵/Day 종료/재도전을 `localStorage` `library-game.telemetry.v1`에 기록한다. 최대 500건, PII 없음.
- **FR-12 키보드 접근성**: 모든 업무·민원을 키보드만으로 수행할 수 있다. 포커스 표시·포커스 트랩·Esc 닫기를 제공한다.
- **FR-13 기존 흐름 회귀**: 도서관 선택, Day 결산, 재도전, 기존 99개 테스트가 그대로 통과한다.
- **FR-14 재미 퍼널 뷰**: `?debug=funnel`로 접근하는 개발 전용 오버레이에서 텔레메트리를 5단계 퍼널(세션 시작 → 첫 업무 → 첫 민원 → Day 종료 → 재도전)과 Day별 이탈 지점으로 집계해 표시한다. 텔레메트리가 꺼져 있으면 안내 문구만 표시하고 게임 진행을 막지 않는다.
- **FR-15 밸런스 오버라이드·헤드리스 봇**: `balance.ts` 상수를 URL 쿼리(`?patience=30&response=6&waiting=3`)로 덮어쓸 수 있고, 느림·보통·공격적 3전략 봇이 Day를 시뮬레이션해 전략별 통과율·평균 만족도·이탈 건수를 산출한다(신규 의존성 0, Vitest로 검증).

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 성능**: 데스크톱 1280×720에서 60fps를 유지한다. 동시 렌더러블 수에 상한을 둔다.
- **NFR-2 보안·프라이버시**: 시크릿 노출 0건. 텔레메트리는 로컬 전용이며 PII를 기록하지 않는다.
- **NFR-3 호환성**: 최신 Chrome/Safari/Firefox 데스크톱에서 동작한다.
- **NFR-4 유지보수·테스트 가능성**: 순수 로직을 UI/스테이지에서 분리하고 RNG를 주입해 Vitest로 검증한다.
- **NFR-5 접근성·모션 감소**: `prefers-reduced-motion` 존중, 키보드 수행, 대비 확보.
- **NFR-6 신뢰성**: 빈 장서/중복 ISBN/빠른 연속 클릭/중도 종료에도 크래시 0건.
- **NFR-7 로컬 저장 실패 폴백**: quota 초과·저장 비활성 시 메모리 저장으로 폴백하고 게임 진행을 막지 않는다.
- **NFR-8 한국어 UI**: 모든 신규 문구는 기존 한국어 톤과 용어를 유지한다.

## 6. 인터페이스 · 데이터 스키마

> **확정(계약)**: FR/AC가 직접 의존하는 타입·함수 시그니처. 하위 호환을 깨지 않는다.
> **초안(구현 조정 가능)**: 상수값·내부 필드명. 플레이테스트(T-06)로 조정 가능하다.

**확정(계약) — 타입**
```ts
export type SpatialTaskKind = "shelving" | "sorting" | "bookSearch";
export interface CarriedBook { book: BookRecord; origin: "cart" | "shelf" | "desk"; }
export interface PatronQueueEntry {
  id: string; complaint: Complaint; patronTypeId: PatronTypeId;
  patienceMaxMs: number; patienceRemainingMs: number;
  state: "waiting" | "active" | "leaving";
}
export interface ComplaintRuntime {
  entries: PatronQueueEntry[]; activeId: string | null; nextSpawnAtMs: number;
  intervalSec: [number, number]; lastComplaintId?: string; resolved: ComplaintResolution[];
}
export interface SortRound { books: BookRecord[]; expectedOrder: string[]; }
export interface TelemetryEvent {
  type: "session_start" | "task_start" | "task_complete" | "task_cancel"
    | "complaint_start" | "complaint_resolve" | "complaint_skip" | "day_end" | "retry";
  at: number; day: number; payload?: Record<string, string | number | boolean>;
}
```

**확정(계약) — 함수 시그니처**
```ts
createSortRound(books: BookRecord[], rand: () => number): SortRound | null;
evaluateSort(order: string[], expected: string[]): { ok: boolean; firstMismatchIndex: number };
createPatronRuntime(cfg: DayConfig, rand: () => number): ComplaintRuntime;
tickPatronPatience(runtime: ComplaintRuntime, deltaMs: number): ComplaintRuntime;
spawnPatron(runtime: ComplaintRuntime, elapsedMs: number, rand: () => number): ComplaintRuntime;
resolvePatron(runtime: ComplaintRuntime, choiceId: string, nowMs: number):
  { runtime: ComplaintRuntime; result: ComplaintResolution | null };
telemetry.record(event); telemetry.snapshot(); telemetry.clear();
audio.play(key: SfxKey); audio.setMuted(muted: boolean);
```

**초안(구현 조정 가능) — 상수**
```
PATIENCE_MIN_MS=20000, PATIENCE_MAX_MS=40000, RESPONSE_LIMIT_MS=8000,
ABANDON_PENALTY=4, PATIENCE_ZERO_PENALTY=6, MAX_WAITING=3
```

**확정(계약) — 정렬 키**
- `book.callNumber ?? buildCallNumber(book.classNo, book.authors, book.bookname).fullLabel`
- 비교: `localeCompare("ko", { numeric: true })`, 동률은 `isbn13`.

**확정(계약) — 하위 호환**
- `TaskOutcome`/`DayState`/`GameSession` 변경은 **optional 필드 추가**로 한정한다. 기존 테스트·시그니처를 깨지 않는다.
- 기존 `ComplaintQueue` 기반 함수는 유지하고, 새 `ComplaintRuntime`은 병행 도입 후 교체한다.

## 7. 예외 · 엣지 케이스

1. **빈 장서**: `books.length === 0`이면 모든 업무 시작을 차단하고 힌트만 표시(기존 `:290` 패턴 유지).
2. **유효 classNo 없음**: `isValidClassNo`가 false인 책은 배치/정렬 대상에서 제외하거나 `000` 분류로 폴백.
3. **중복 ISBN**: 정렬·후보 생성 시 `isbn13` 중복을 제거해 판정 모호성을 없앤다.
4. **서가 밖 드롭**: 운반 중 서가/스테이션 밖에 놓으면 원위치(카트)로 복귀하고 페널티 없음.
5. **운반 중 다른 책 집기**: 이미 `CarriedBook`이 있으면 두 번째 집기를 거부하고 HUD에 안내.
6. **응대 중 인내심 0**: 대기자가 `leaving`으로 전이하고 `PATIENCE_ZERO_PENALTY`를 1회만 적용(중복 차감 금지).
7. **중복 active**: `activeId`가 이미 있으면 새 응대를 열지 않는다(기존 `:126` 게이트 유지).
8. **Day 종료 중 응대/운반**: `endDay`에서 진행 중 런타임·운반을 정리하고 페널티를 추가 적용하지 않는다.
9. **오디오 자동재생 차단**: 첫 사용자 제스처 전 `AudioContext`는 suspended 상태로 두고, 재생 실패는 무음 폴백.
10. **localStorage 불가/쿼터**: try/catch 후 메모리 배열로 폴백, 최대 500건 유지.
11. **reduced motion**: 트윈·카메라 줌·플로팅 텍스트를 즉시 완료/생략하되 판정 결과는 동일.
12. **더블 클릭/중복 제출**: `interactionActive`/제출 플래그로 1회만 처리.
13. **기존 `callNumber` 파싱 실패**: `callNumber`가 비정상 문자열이면 `buildCallNumber` 결과로 대체.
14. **작은 화면/스케일**: 1280×720 고정 캔버스 스케일에서 HUD/패널이 잘리지 않도록 상대 단위 사용.

## 8. 수용 기준 (AC-n)

- **AC-1 (FR-1)**
  - Given 책이 카트에 있고 사서가 근처에 있다 / When 클릭 또는 `E`로 집는다 / Then `CarriedBook`이 HUD에 표시되고 이동해도 유지된다.
- **AC-2 (FR-2)**
  - Given 책을 들고 있다 / When 올바른 KDC 서가에 놓는다 / Then 만족도 +2, 서가에 책이 표시된다. / When 틀린 서가에 놓는다 / Then 만족도 -3과 오배치 피드백.
- **AC-3 (FR-3)**
  - Given 반납 5권이 있다 / When 청구기호 순으로 정렬한다 / Then +2. / When 순서가 틀리다 / Then -3과 첫 오류 위치 안내.
- **AC-4 (FR-4)**
  - Given 단서 1~2개와 후보 3~4권 / When 정답을 골라 전달한다 / Then +3. / 오답이면 -3.
- **AC-5 (FR-5)**
  - Given 민원 2~4명이 대기 / When 응대 중 10초가 흐른다 / Then 모든 대기자 인내심과 Day 남은 시간이 함께 감소한다.
- **AC-6 (FR-6)**
  - Given 응대 패널이 열려 있다 / When 8초가 지나거나 닫기를 누른다 / Then 건너뜀 처리 + 페널티, 다음 대기자로 넘어간다.
- **AC-7 (FR-7)**
  - Given 응대 패널이 열려 있다 / When 선택 전 DOM을 검사한다 / Then 권장/정답 표시가 노출되지 않고 단서가 2개 이상 보인다.
- **AC-8 (FR-8)**
  - Given 선택지 3개 / When 하나를 고른다 / Then 만족도·대기 영향이 선택별로 다르고 지침 피드백이 표시된다.
- **AC-9 (FR-9)**
  - Given 업무 성공/실패/집기/놓기/Day 종료 / When 해당 행동이 발생한다 / Then 대응 효과음 1회 재생 + 시각 피드백. 음소거 시 무음, reduced motion 시 즉시 완료.
- **AC-10 (FR-10)**
  - Given Day 시작 / When HUD를 본다 / Then 대기 인원·인내심·든 책·응대 남은 시간이 보인다. 최초 1회 3단계 튜토리얼이 뜬다.
- **AC-11 (FR-11)**
  - Given 새 세션 / When 주요 이벤트가 발생한다 / Then `library-game.telemetry.v1`에 500건 이하로 누적되고 PII가 없다.
- **AC-12 (FR-12)**
  - Given 마우스를 쓰지 않는다 / When Tab/Enter/방향키/E/Esc만 사용한다 / Then 업무 3종·민원 응대를 완료할 수 있고 포커스가 보인다.
- **AC-13 (FR-13)**
  - Given 기존 앱 / When 도서관 선택→Day→결산→재도전을 수행한다 / Then 기존 흐름이 유지되고 기존 99개 테스트가 통과한다.
- **AC-14 (빌드·정적·품질)**
  - Given 전체 변경 / When `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`를 실행한다 / Then 모두 exit 0, 브라우저 콘솔 error 0건.
- **AC-15 (FR-14)**
  - Given 텔레메트리 이벤트가 쌓여 있다 / When `?debug=funnel`로 접속한다 / Then 5단계 퍼널 전환율과 Day별 이탈 지점이 표시된다. / When `telemetry=0`이면 / Then 안내 문구만 표시되고 Day 진행은 정상이다.
- **AC-16 (FR-15)**
  - Given 기본 상수 / When `?patience=30&response=6&waiting=3`으로 접속한다 / Then 인내심 30초·응대 6초·최대 대기 3명이 적용된다. / When 3전략 봇 시뮬레이션을 실행한다 / Then 전략별 통과율·평균 만족도·이탈 건수 표가 산출되고 Vitest가 통과한다.

## 9. 가정과 리스크

**가정**
- 데스크톱 1280×720, 최신 브라우저, 기존 정보나루 API 키(`.env` `DATA4LIBRARY_API_KEY`)가 유효하다.
- 기존 데이터 계약(`BookRecord`·`Complaint`·KDC 10대분류·10유형/13민원)을 유지한다.
- 1차는 클릭 기반 집기/배치를 기본으로 하고 드래그는 선택 사항이다.
- 모달은 응대/정렬 보조 패널로 대체하되, 패널 중에도 Day 타이머는 멈추지 않는다.

**리스크**
| 리스크 | 가능성 | 영향 | 완화 |
| :--- | :--- | :--- | :--- |
| 범위가 커 1차 슬라이스가 지연 | 높음 | 높음 | Step 1~8 원자 분할, 각 Step 독립 롤백 |
| melonJS 입력/드래그 제약 | 중간 | 중간 | 클릭+키보드 우선, 드래그는 후순위 |
| 오디오 라이선스·자동재생 차단 | 중간 | 중간 | CC0만 사용, 제스처 후 재생, 무음 폴백 |
| 타이머-인내심 밸런스 붕괴 | 높음 | 높음 | 상수 초안 + T-06에서 5명 플레이테스트 보정 |
| 기존 테스트 회귀 | 중간 | 높음 | optional 필드만 추가, `npm test` 99건 유지 |
| 키보드 접근성 미달 | 중간 | 중간 | AC-12를 Step 6에서 선검증 |
| 텔레메트리 프라이버시 | 낮음 | 높음 | 로컬 전용·PII 0·500건 상한 |

**인계 충실성 — 11범주 대조표**

| # | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① | 원 요구·출처 | `- 원 요구:` | §1 | §2 Step 1 | 반영 |
| ② | 문제·영향 | `## 문제`, `## 영향` | §1·§2 | §5 | 반영 |
| ③ | 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 반영 |
| ④ | 영향 시스템·`경로:라인` | `## 영향`, `- 참조:` | §3 | §2·§5 | 반영 — intent 참조 15건 line drift → 2026-12-04 19:16:34 재포맷 기준 실측 행으로 보정 |
| ⑤ | 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 반영 |
| ⑥ | 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-10:` | §9 | §5 | 반영 |
| ⑦ | 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 반영 |
| ⑧ | 용어·표기·선호·기각 접근 | `- D-0n: … 폐기 대안` | §6·§7 | §5 | 반영 |
| ⑨ | 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 반영 |
| ⑩ | 미확정·가정 | `## 미해결 질문`·`## 제약` | §9·§10 | §5 | 반영 |
| ⑪ | 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 반영 |

- **원문 보존**: 수치(120초/8건, +15초·최대 180초, 18~60초, 20~40초, 8초, 99건), 명령(`npm run dev`·`npm test`·`npm run build`), 버전(Node 22.22.0, melonJS 20.18.0)은 원문 그대로 유지했다. `경로:라인`은 intent 참조 중 15건의 line drift를 2026-12-04 19:16:34 재포맷 기준 실측 행으로 보정했다(§3·§9 ④).
- **새 세션 모의 독해**: spec/plan만으로 T-01~T-07을 순서대로 구현 가능.

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
