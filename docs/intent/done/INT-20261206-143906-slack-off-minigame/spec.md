# Spec: 사서의 몰래 딴짓 — 관장 순찰 회피 미니게임
- Intent: [INT-20261206-143906](intent.md) | Status: done | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T16:42:07+09:00

## 1. 개요

- **목표**: 하루 플레이 중 1회, 사서가 업무를 잠시 멈추고 도서관 바닥의 간식(도넛)을 줍는 인월드 이벤트를 추가한다. 순찰하는 관장 NPC의 시야·근접에 걸리면 추격이 시작되고, 접촉하면 만족도가 소폭 감소한 뒤 이벤트만 종료된다. 접촉 없이 시간이 끝나면 평판·예산 보너스를 받는다.
- **재미 가설**: "업무 사이 짧은 위험-보상 놀이가 모달 반복의 리듬 피로를 끊는다." 이동·회피 자체가 보상이므로 신규 조작 체계 없이 기존 아바타 이동(`src/entities/LibrarianAvatar.ts:115-120`)만 재사용한다.
- **접근**: 규칙(발생·지속·스폰·감지·점수)은 DOM/melonJS 비의존 순수 모듈 `src/minigames/slackOff.ts`로 분리하고(D-07), `DayPlayStage`에는 ① 플래그 게이트 ② `update` 블록 1개 ③ 상호작용 진입점 가드 ④ 정리 경로만 추가한다. 결과는 `DaySummary`의 delta 경로로 결산에서 **1회** 반영한다.

## 2. 범위 (In-scope / Out-of-scope)

**In-scope**
- `minigame` 기능 플래그(기본 off) 및 하루 1회 확률·조건 기반 자동 발생.
- 간식 스폰·획득(점수는 표시·계측용), 관장 순찰(웨이포인트)·시야/근접 감지·추격·접촉 판정.
- 실패(만족도 -2, 이벤트만 종료) / 성공(평판 +1·예산 +2, 결산 1회 반영)과 성공·실패·획득·감지 피드백.
- 이벤트 중 Day 타이머 유지, 민원 스폰·인내심 감소만 보류, E 상호작용·업무/민원 모달 진입 차단.
- HUD 상태 표시(남은 시간·획득 수·경계 상태), 텔레메트리 2종, 관장·간식 코드 도형 에셋, 단위 테스트.

**Out-of-scope**
- 모바일·터치 입력, 외부 이미지/사운드 에셋 추가, 다중 시나리오·난이도 단계.
- 최고 점수/기록 영구 저장, 신규 효과음 제작(기존 `SfxKey` 5종만 재사용).
- 신규 외부 API·런타임 의존성, 멀티플레이, 별도 스테이지 전환.
- 코어 루프 재설계(`INT-20261204-191151`)의 공간 조작·동시성 변경 대체.

## 3. 영향 시스템 · 모듈 · 데이터

> 실측 기준: 2026-12-06 현재 워킹 트리(미커밋 변경 포함). 아래 모든 `경로:라인`은 해당 시점 ±0행 실측값이며, 합계 **13개 파일**(신규 3 = 소스 2 + 테스트 1 / 수정 10 = 소스 9 + 기존 테스트 1)이다.

| 레이어 | 파일 | 변경 | 실측 근거 `경로:라인` | 변경 지점 |
| :--- | :--- | :--- | :--- | :--- |
| 순수 규칙(신규) | `src/minigames/slackOff.ts` | 신규 | `src/stages/DayPlayStage.ts:425-484`(`update` 단일 루프), `src/entities/LibrarianAvatar.ts:115-120`(이동 경계) | 발생 판정·스폰·패트롤 이동·감지·추격·획득·점수·종료를 순수 함수로 구현. DOM/melonJS import 0. |
| NPC(신규) | `src/entities/PatrolNpc.ts` | 신규 | `src/entities/PatronNpc.ts:12`(class extends Renderable), `:26`(생성자 `super(x, y, 44, 60)`), `:36-39`(`registerPointerEvent`), `:136`(`update`), `:151`(`draw`), `:214`(`dispose`) | 관장 표시 전용 Renderable. 위치·상태는 `SlackOffState`가 소유하고 NPC는 `setPose`/`setAlert`로만 갱신(로직 중복 금지). |
| 스테이지 | `src/stages/DayPlayStage.ts` | 수정 | `:277`(class, 1,817줄), `:332-423`(`onResetEvent`), `:425-484`(`update`), `:433`(튜토리얼 조기 반환), `:439`(Day tick), `:447`(민원 스폰), `:450`(인내심 감소), `:486-543`(`onDestroyEvent`), `:490-493`(플래그 리셋), `:702-708`(`pollKeyboard`), `:711-720`(`handleInteract` 가드), `:1642-1719`(`endDay`), `:1649-1665`(동시성 플래그 리셋), `:1682-1693`(메타 결산), `:1712`(결산 전환), `:1721-1746`(`refreshHud`), `:1748-1753`(`recordEvent`) | 필드 3개(`slackOff`·`slackOffNpc`·`slackOffRolled`), `update` 블록 1개(발생/진행/보류), 진입점 가드, `endDay`/`onDestroyEvent` 정리, HUD extras 전달. |
| 타입 | `src/types/game.ts` | 수정 | `:157-166`(`TelemetryEventType` 닫힌 유니온), `:169`(`TelemetryEvent`), `:176-193`(`DaySummary`), `:187-190`(`reputationDelta`/`budgetDelta`), `:224-239`(`GameSession` 무변경) | `TelemetryEventType` 2값 추가, `DaySummary.bonusReputation`·`bonusBudget` 선택 필드 추가, HUD 전달용 `SlackOffHudState` 정의. |
| 밸런스 | `src/systems/balance.ts` | 수정 | `:5-18`(기존 상수 블록), `src/systems/dayCycleSystem.ts:5-17`(Day 길이·목표) | `SLACK_OFF_*` 상수 추가(§6). 기존 상수 값 변경 0건. |
| 진행 반영 | `src/systems/progressStore.ts` | 수정 | `:204-217`(`metaDeltasOf`), `:209-216`(평판·예산 delta 계산), `:234-251`(`applyMetaOutcome`) | `bonusReputation`/`bonusBudget`을 기본 delta에 **1회** 가산. `applyMetaOutcome`은 계속 `metaDeltasOf` 단일 경로만 사용(이중 반영 차단). |
| HUD | `src/ui/HudOverlay.ts` | 수정 | `:67-76`(`HudExtras`), `:118-275`(`mount`), `:268-272`(4코너 배치), `:277-397`(`update`) | `HudExtras.slackOff?` 추가, `hud-tr` 영역에 `hud-card hud-slackoff` 1개 추가, `hidden` 토글로 표시/비표시. |
| 스타일 | `src/ui/styles.css` | 수정 | `:113`(`.hud-card`), `:1367`(`.hud-region`), `:1382`(`.hud-tr`) | `.hud-slackoff`·`.hud-slackoff-alert.is-chasing` 등 소수 클래스. 기존 규칙 값 변경 0건. |
| 에셋 | `src/assets/assetRegistry.ts` | 수정 | `:26-35`(`AssetKey`), `:37`(`AssetMotion`), `:326-340`(`createPrototypePainterImpl().has`), `:446-461`(`paintAsset` 폴백), `src/assets/spritePainter.ts:224`(`has` 위임), `:229-232`(비아틀라스 키 폴백) | `AssetKey`에 `"patrol"`·`"snack"` 추가, `paintPatrol`/`paintSnack` 코드 도형 구현. 아틀라스 시트는 확장하지 않아 `src/assets/spriteFrames.ts`·`src/assets/spritePainter.ts`는 무변경. |
| 플래그 | `src/services/featureFlags.ts` | 수정 | `:5-13`(`FeatureFlag` 8종), `:15`(`STORAGE_KEY`), `:17-26`(`DEFAULTS` 전부 true), `:44-52`(URL 규칙), `:66`(`isEnabled`), `:70`(`setEnabled`), `:80`(`resetFlagsForTest`) | `"minigame"` 유니온 추가 + `DEFAULTS.minigame = false`(다른 8종 true 유지). |
| 텔레메트리 | `src/services/telemetry.ts` | 수정 | `:69`(`record`), `:81`(`snapshot`), `:89`(`clear`), `:108`(`telemetry`) | 코드 변경 없음(타입 확장만으로 동작). 회귀 확인 대상. |
| 테스트(신규) | `tests/slackOff.test.ts` | 신규 | `vite.config.ts:18-21`(node env·`tests/**/*.test.ts`), `tests/holdTask.test.ts:25-31`(로컬 `seeded` LCG), `:75-76`(동일 시드 결정성 비교) | 규칙 단위 테스트(발생·지속·감지·추격·획득·점수·결정성). |
| 테스트(수정) | `tests/progressStore.test.ts` | 수정 | `:190`(`describe("applyMetaOutcome")`), `:203-215`(`applyMetaOutcome`·`metaDeltasOf` 기대값) | 보너스 1회 가산·재적용 멱등·상한 클램프 케이스 추가. |

## 4. 기능 요구사항 (FR-n)

- **FR-01 발생 조건**: `isEnabled("minigame")`가 true이고, 해당 Day에서 아직 발생하지 않았으며(`slackOffRolled === false`), `dayState.elapsedMs >= SLACK_OFF_MIN_ELAPSED_MS`이고, 진행 중 상호작용이 없을 때(`serving`·`sortingActive`·`returnActive`·`holdActive`·`legacyInteractionActive`·`tutorialOpen` 모두 false, `carried === null`, `searchRequest === null`) `rand() < SLACK_OFF_TRIGGER_CHANCE`이면 1회 발생한다. 판정은 `shouldStartSlackOff()` 순수 함수로 검증한다. 플래그 off면 판정 자체를 호출하지 않는다.
- **FR-02 지속 시간**: 이벤트는 `SLACK_OFF_DURATION_MS`(45,000ms, 30~60초 범위 내 기본값) 동안 유지되고, `remainingMs`가 0 이하가 되면 종료 판정으로 전환한다. dt는 틱당 `SLACK_OFF_MAX_STEP_MS`로 클램프한다.
- **FR-03 간식 스폰·획득**: 시작 시 `SLACK_OFF_SNACK_COUNT`(5)개의 간식을 이동 가능 영역(`x:20, y:150, width:1240, height:540`) 안에 시드 기반으로 배치하고, 플레이어 중심 거리 `SLACK_OFF_SNACK_RADIUS` 이내 진입 시 1회 획득 처리한다(중복 획득 금지). 획득 수는 `SLACK_OFF_SNACK_SCORE`(1)씩 누적하되 **만족도에는 직접 반영하지 않는다**(표시·계측 전용).
- **FR-04 관장 순찰**: 관장은 이동 영역 안 4개 웨이포인트를 순환하며 `SLACK_OFF_PATROL_SPEED`(80 px/s)로 이동하고, 진행 방향으로 `facing`을 갱신한다. 웨이포인트 도달 판정은 거리 임계값 이내로 처리하며 프레임 독립적이어야 한다.
- **FR-05 감지**: `detectPlayer(patrol, player, config)`가 (a) 거리 ≤ `SLACK_OFF_SIGHT_RANGE`(220) AND 시야 반각 ±`SLACK_OFF_SIGHT_HALF_ANGLE_DEG`(40°) 이내, 또는 (b) 거리 ≤ `SLACK_OFF_PROXIMITY_RANGE`(70, 360° 근접)일 때 `"chasing"`을 반환하고, 시야에만 들어온 경우 `"suspicious"`, 그 외 `"calm"`을 반환한다. `"chasing"` 진입 시 phase를 `"chase"`로 전환하고 텔레메트리·HUD 경계 상태를 갱신한다.
- **FR-06 추격·실패**: 추격 중 관장은 `SLACK_OFF_CHASE_SPEED`(200 px/s, 플레이어 260보다 느림)로 플레이어를 향해 이동한다. 중심 거리 ≤ `SLACK_OFF_CATCH_RADIUS`(28)면 접촉으로 판정해 `adjustSatisfaction(-SLACK_OFF_FAIL_PENALTY)`(2, 0~100 클램프)를 적용하고 phase를 `"ended"`로 전환한다. **하루는 종료되지 않는다**. 시야를 `SLACK_OFF_LOSE_CHASE_MS`(2,500ms) 연속 벗어나면 `"active"`/`"calm"`으로 복귀한다.
- **FR-07 성공 보상**: 지속 시간이 끝날 때 접촉 이력이 없으면 성공이며, 획득 수 ≥ 1이면 평판 `SLACK_OFF_SUCCESS_REPUTATION`(1)·예산 `SLACK_OFF_SUCCESS_BUDGET`(2)을 `DaySummary.bonusReputation`/`bonusBudget`에 누적한다. 획득 0이면 보너스 0(페널티 없음). 반영은 `metaDeltasOf`가 기본 delta에 보너스를 가산하는 **결산 1회** 경로로만 수행하고, 이벤트 종료 시점에는 세션 평판·예산을 직접 수정하지 않는다.
- **FR-08 이벤트 중 민원 처리**: 이벤트 phase가 `"active"`/`"chase"`인 동안 `spawnPatron` 호출과 `tickPatronPatience` 호출만 건너뛴다(`src/stages/DayPlayStage.ts:447`, `:450`). Day tick(`tick(this.dayState, dt)`, `:439`)은 계속 실행되어 타이머·페이즈·목표 판정이 정상 진행되고, 대기 민원의 인내심은 감소하지 않는다(공정성).
- **FR-09 상호작용·모달 차단**: 이벤트 중에는 E 상호작용과 업무/민원 모달 진입을 차단한다. 구현은 `handleInteract` 상단과 포인터 진입점(`onShelfClick`·`onCartClick`·`onReturnClick`·`onHoldClick`) 상단의 동일 predicate 1줄 가드로 처리하며, 차단 중 힌트 문구를 1회 표시한다.
- **FR-10 HUD**: 이벤트 중 `refreshHud`가 `HudExtras.slackOff`에 `{ remainingMs, collected, total, alert }`를 전달하고, HUD는 남은 시간(초)·획득 수(`n/5`)·경계 상태(calm/suspicious/chasing)를 표시한다. 갱신은 기존 200ms 스로틀을 그대로 사용하고, 비활성 시 카드에 `hidden`을 적용한다.
- **FR-11 텔레메트리**: `TelemetryEventType`에 `"slack_off_start"`·`"slack_off_end"`를 추가하고, 시작 시 `{ day }`, 종료 시 `{ day, outcome, collected, score, durationMs }`를 `record()`로 1회씩 기록한다. `"telemetry"` 플래그 off면 기존 경로와 동일하게 기록하지 않는다.
- **FR-12 피드백**: 획득 시 `sfx("pickup")` + `JuiceLayer.float("+1 도넛", "success")`, 감지 시 `juice.flash("fail")` + 힌트, 성공 시 `sfx("success")` + `WorldFx.burst("success", …)`, 실패 시 `sfx("fail")` + `WorldFx.burst("fail", …)`를 사용한다. reduced motion이면 `JuiceLayer`/`WorldFx` 자체 가드에 위임하고 별도 분기를 추가하지 않는다.
- **FR-13 정리**: `endDay()` 진입 시 이벤트를 `"aborted"`로 종료 처리(보너스·페널티 0)하고 NPC를 제거하며, `onDestroyEvent`에서도 동일 정리를 수행한다. 정리 후 `slackOff = null`, `slackOffNpc = null`로 되돌리고 `endDay`의 HUD 갱신에는 `slackOff: null`을 전달한다.
- **FR-14 reduced motion·키보드**: 이벤트는 기존 아바타 키 입력(방향키·WASD, `lib-*`)만 사용하고 신규 입력을 요구하지 않는다. 감지·추격의 시각 경고는 색·텍스트로도 전달되어 모션 없이 상태를 알 수 있어야 한다.

## 5. 비기능 요구사항 (NFR-n)

- **NFR-01 성능**: 60fps 유지. `update` 추가 비용은 O(간식 수 + 웨이포인트 수 + 1 NPC)이며, 간식 5개·웨이포인트 4개 기준 프레임당 상수 수준이다. 이벤트 중 신규 타이머·`setInterval`·DOM 재생성 0건.
- **NFR-02 결정성·테스트**: `src/minigames/slackOff.ts`는 `rand: () => number` 주입만 사용하고 `Math.random`을 직접 호출하지 않는다. 시드 미제공 시 호출자가 `Math.random`을 전달한다. 동일 시드·동일 입력 시퀀스는 동일 상태·점수를 반환한다.
- **NFR-03 Stage 최소 침습**: `DayPlayStage` 추가는 ① 플래그 게이트 1곳 ② `update` 블록 1개 ③ 진입점 가드 1 predicate ④ `endDay`/`onDestroyEvent` 정리 ⑤ HUD extras 전달로 한정한다. 업무·민원·결산 기존 분기 로직 변경 0건.
- **NFR-04 무회귀**: 기존 22개 테스트 파일 전부 통과, `src/assets/spriteFrames.ts`·`tests/spriteFrames.test.ts` 무변경(시트 레이아웃 회귀 0). `GameSession`·`ComplaintRuntime`·`DayState` 계약 변경 0건(`DaySummary`는 선택 필드 추가만).
- **NFR-05 접근성**: 이벤트 상태는 텍스트로도 전달되고(reduced motion 대응), 키보드만으로 회피·획득이 가능하다. HUD 카드는 `aria-live` 없이 시각 텍스트만 갱신해 스크린리더 소음을 만들지 않는다.
- **NFR-06 보안·프라이버시**: `.env`의 `DATA4LIBRARY_API_KEY`를 읽거나 기록하지 않는다. 텔레메트리는 로컬 전용이며 payload에 PII·자유 서술 문자열을 넣지 않는다.
- **NFR-07 코드 규약**: TypeScript strict·melonJS 20.18.0·Vite 8 유지, 신규 런타임 의존성 0. `npm run check`(typecheck + oxlint + oxfmt) 및 `npm test`·`npm run build` 통과.

## 6. 인터페이스 · 데이터 스키마

**(확정) 순수 규칙 — `src/minigames/slackOff.ts`**

```ts
export type SlackOffPhase = "idle" | "active" | "chase" | "ended";
export type SlackOffAlert = "calm" | "suspicious" | "chasing";
export type SlackOffOutcome = "success" | "fail" | "aborted";

export interface PlayArea { x: number; y: number; width: number; height: number }
export interface Point { x: number; y: number }
export interface Snack { id: number; x: number; y: number; collected: boolean }
export interface PatrolPoint extends Point { }
export interface SlackOffPatrol extends Point { facing: number; waypointIndex: number }
export interface SlackOffConfig {
  durationMs: number;
  snackCount: number;
  snackRadius: number;
  snackScore: number;
  patrolSpeed: number;
  chaseSpeed: number;
  sightRange: number;
  sightHalfAngleDeg: number;
  proximityRange: number;
  catchRadius: number;
  loseChaseMs: number;
  maxStepMs: number;
}
export interface SlackOffState {
  phase: SlackOffPhase;
  elapsedMs: number;
  remainingMs: number;
  snacks: Snack[];
  collected: number;
  patrol: SlackOffPatrol;
  alert: SlackOffAlert;
  caught: boolean;
  lostSightMs: number;
}
export interface SlackOffInput extends Point { }
export interface SlackOffResult {
  outcome: SlackOffOutcome;
  collected: number;
  score: number;
  reputationBonus: number;
  budgetBonus: number;
  satisfactionPenalty: number;
}

export function patrolWaypointsOf(area: PlayArea): PatrolPoint[];
export function shouldStartSlackOff(rand: () => number, elapsedMs: number, alreadyRolled: boolean, chance: number): boolean;
export function createSlackOffRound(rand: () => number, config: SlackOffConfig, area: PlayArea): SlackOffState;
export function detectPlayer(patrol: SlackOffPatrol, player: SlackOffInput, config: SlackOffConfig): SlackOffAlert;
export function collectSnacks(state: SlackOffState, player: SlackOffInput, config: SlackOffConfig): SlackOffState;
export function tickSlackOff(state: SlackOffState, dt: number, input: SlackOffInput, config: SlackOffConfig): SlackOffState;
export function scoreRound(state: SlackOffState, config: SlackOffConfig): SlackOffResult;
```

**(확정) 타입 확장 — `src/types/game.ts`**

```ts
export type TelemetryEventType =
  | "session_start" | "task_start" | "task_complete" | "task_cancel"
  | "complaint_start" | "complaint_resolve" | "complaint_skip"
  | "day_end" | "retry"
  | "slack_off_start" | "slack_off_end";          // 추가 2값

export interface DaySummary {
  /* 기존 필드 유지 */
  bonusReputation?: number;  // 추가: 몰래 딴짓 성공 보너스(결산 1회 가산)
  bonusBudget?: number;      // 추가
}

/** HUD 전달용(직렬화·저장 없음). */
export interface SlackOffHudState {
  remainingMs: number;
  collected: number;
  total: number;
  alert: "calm" | "suspicious" | "chasing";
}
```

**(확정) HUD — `src/ui/HudOverlay.ts`**

```ts
export interface HudExtras {
  /* 기존 필드 유지 */
  slackOff?: SlackOffHudState | null;
}
```

**(확정) 진행 반영 — `src/systems/progressStore.ts`**

- `metaDeltasOf(progress, summary)`: 평판 목표값 계산 시 `summary.bonusReputation ?? 0`을 더한 뒤 클램프하고, 예산도 `budgetGain + (summary.bonusBudget ?? 0)`으로 계산한다. 반환 타입·시그니처 불변.
- `applyMetaOutcome`: 무변경(내부에서 `metaDeltasOf`만 사용하므로 보너스가 1회 적용되고, `isSameSummary` 멱등 판정도 유지).
- `endDay`: `summary = { ...base, bonusReputation, bonusBudget }` → `{ ...summary, ...metaDeltasOf(progress, summary) }` 순서를 지켜 표시값(`reputationDelta`/`budgetDelta`)에 보너스가 포함되게 한다.

**(초안 — 튜닝 대상) `src/systems/balance.ts` 추가 상수**

```ts
export const SLACK_OFF_DURATION_MS = 45_000;        // 30~60초 범위 내 기본값
export const SLACK_OFF_MIN_ELAPSED_MS = 30_000;     // 발생 최소 경과
export const SLACK_OFF_TRIGGER_CHANCE = 0.6;        // 하루 1회 판정 확률
export const SLACK_OFF_SNACK_COUNT = 5;
export const SLACK_OFF_SNACK_RADIUS = 14;
export const SLACK_OFF_SNACK_SCORE = 1;
export const SLACK_OFF_PATROL_SPEED = 80;
export const SLACK_OFF_CHASE_SPEED = 200;           // 플레이어 260보다 느림
export const SLACK_OFF_SIGHT_RANGE = 220;
export const SLACK_OFF_SIGHT_HALF_ANGLE_DEG = 40;
export const SLACK_OFF_PROXIMITY_RANGE = 70;
export const SLACK_OFF_CATCH_RADIUS = 28;
export const SLACK_OFF_LOSE_CHASE_MS = 2_500;
export const SLACK_OFF_MAX_STEP_MS = 100;
export const SLACK_OFF_SUCCESS_REPUTATION = 1;
export const SLACK_OFF_SUCCESS_BUDGET = 2;
export const SLACK_OFF_FAIL_PENALTY = 2;            // 만족도 -2
```

**(확정) NPC — `src/entities/PatrolNpc.ts`**

```ts
export class PatrolNpc extends Renderable {
  constructor(x: number, y: number);
  setPose(x: number, y: number, facing: number): void;  // 위치·방향은 State가 소유
  setAlert(alert: "calm" | "suspicious" | "chasing"): void;
  override update(dt: number): boolean;                  // 프레임 변경 시에만 true
  override draw(renderer: Renderer): void;               // paintAsset(renderer, "patrol", …)
  dispose(): void;
}
```

**(확정) 플래그** — `FeatureFlag`에 `"minigame"` 추가, `DEFAULTS.minigame = false`.

## 7. 예외 · 엣지 케이스

- **이벤트 중 Day 종료**: `isGoalReached`/`status === "ended"`로 `endDay()`가 호출되면 이벤트를 `"aborted"`로 정리하고 보너스·페널티 없이 결산한다. NPC·간식 참조를 즉시 해제한다.
- **중복 발생**: `slackOffRolled`를 발생 시도 시점에 true로 고정해 하루 1회를 보장한다. 확률 판정 실패도 재시도하지 않는다.
- **dt 스파이크**: 탭 비활성·프레임 드랍으로 dt가 커지면 `SLACK_OFF_MAX_STEP_MS`(100ms)로 클램프해 감지·추격이 순간이동하지 않게 한다. Day tick은 기존 동작을 유지한다(변경 금지).
- **시드 미제공**: `Math.random`을 주입해 기존 `createPatronRuntime`·`createShelvingRound`와 동일한 패턴을 쓴다. 테스트는 `seeded()` LCG를 주입한다.
- **감지 후 이탈**: 시야에서 `SLACK_OFF_LOSE_CHASE_MS` 연속 벗어나면 추격을 해제하고 순찰을 재개한다. 추격 중 이벤트 시간이 끝나면 접촉 전이므로 성공으로 판정한다.
- **순찰 도달 불가 구석**: 웨이포인트는 이동 영역 내부 마진(간식 반경·캐치 반경 이상)으로 클램프해 생성하고, 한 틱 이동량이 구간 길이를 넘으면 다음 웨이포인트로 스냅한다.
- **간식 겹침**: 스폰 시 기존 간식과 최소 거리(≥ 2 × `SLACK_OFF_SNACK_RADIUS`)를 두고, 충돌 시 최대 8회 재시도 후 마지막 좌표를 사용한다(무한 루프 금지).
- **플래그 토글(이벤트 중 off)**: 이미 진행 중인 이벤트는 중단하지 않고 종료까지 진행한다(판정은 발생 시점 1회). 다음 Day부터 발생하지 않는다.
- **이벤트 중 새로고침/재시작**: 이벤트 상태는 저장하지 않으므로 복원 대상이 아니다. `onResetEvent`에서 필드를 초기화해 이전 상태 잔존을 막는다.
- **모달 열림 상태에서 발생 시도**: FR-01의 상호작용 부재 조건이 false이므로 발생하지 않는다. 튜토리얼(`tutorialOpen`) 중에도 동일하게 차단된다.
- **간식 0개 성공**: `scoreRound`가 `success`·`reputationBonus 0`·`budgetBonus 0`을 반환한다(빈손 성공에 보상 없음).

## 8. 수용 기준 (AC-n)

- **AC-01 플래그 off 회귀**: Given `minigame` 플래그가 off, When 하루를 끝까지 플레이하면, Then 이벤트·NPC·간식·HUD 카드·텔레메트리 `slack_off_*`가 0건이고 기존 업무/민원/결산 결과가 플래그 on 이전과 동일하다.
- **AC-02 발생 1회**: Given 플래그 on·최소 경과 충족·상호작용 없음, When `shouldStartSlackOff`를 확률 true 시드로 호출하면, Then true를 반환하고 같은 Day에서 두 번째 호출은 false다.
- **AC-03 지속·종료**: Given 이벤트 시작, When 누적 dt가 `SLACK_OFF_DURATION_MS`에 도달하면, Then phase가 `"ended"`이고 `remainingMs <= 0`이며 획득 ≥ 1이면 `success`로 점수화된다.
- **AC-04 간식 획득**: Given 간식 5개, When 플레이어가 간식 반경 안으로 이동하면, Then 해당 간식만 `collected: true`가 되고 `collected`가 1 증가하며 같은 간식 재획득은 발생하지 않는다.
- **AC-05 시야·근접 감지**: Given 관장 facing 0(오른쪽), When 플레이어가 시야 반각 40°·거리 220 이내에 있으면 `"chasing"`, 거리 70 이내 후방이면 `"chasing"`, 시야 밖 300이면 `"calm"`을 반환한다.
- **AC-06 실패 처리**: Given 추격 중, When 중심 거리 ≤ 28이 되면, Then 만족도가 2 감소(0~100 클램프)하고 이벤트만 종료되며 `dayState.status`는 `"running"`을 유지한다.
- **AC-07 보상 1회 반영**: Given 성공·획득 3개, When `endDay()`가 결산하면, Then `DaySummary.bonusReputation === 1`·`bonusBudget === 2`이고 `metaDeltasOf` 결과 delta에 보너스가 포함되며, `applyMetaOutcome`을 같은 summary로 두 번 적용해도 진행 평판·예산은 1회만 증가한다.
- **AC-08 민원 보류·Day 유지**: Given 이벤트 진행 중, When 1초 분의 update를 실행하면, Then `dayState.elapsedMs`는 증가하고 `spawnPatron`·`tickPatronPatience` 호출은 0건이며 대기 민원 인내심도 감소하지 않는다.
- **AC-09 상호작용 차단**: Given 이벤트 진행 중, When E 입력 또는 카트/서가/반납/예약 클릭을 수행하면, Then `TaskModal`·`ComplaintModal` 등 어떤 모달도 열리지 않고 차단 힌트만 표시된다.
- **AC-10 정리**: Given 이벤트 진행 중, When `endDay()` 또는 `onDestroyEvent()`가 실행되면, Then `slackOff === null`·`slackOffNpc === null`이고 NPC 자식이 씬에서 제거되며 텔레메트리 `slack_off_end`가 outcome `"aborted"`로 1회 기록된다.
- **AC-11 텔레메트리**: Given 이벤트 1회 완료, When 세션을 확인하면, Then `slack_off_start` 1건·`slack_off_end` 1건이 기록되고 payload에 `day`·`outcome`·`collected`·`durationMs`만 포함된다.
- **AC-12 전체 검증**: Given 구현 완료, When `npm run check`·`npm test`·`npm run build`를 실행하면, Then 모두 exit 0이고 `?minigame=1`로 하루 플레이 시 브라우저 콘솔 error 0건·이벤트 1회 발생·프레임 저하 없이 종료된다.

## 9. 가정과 리스크

**가정**
- 데스크톱 1280×720, 최신 Chromium/Firefox, 키보드 입력. melonJS 20.18.0·Vite 8·TypeScript strict 유지.
- `INT-20261204-191151`의 공간 조작·동시성 기반이 완료된 상태에서 착수한다(D-10). 미완료면 `DayPlayStage` 충돌 확인 후 착수한다.
- 이벤트는 하루 1회·프로토타입 1 시나리오이며, 수치는 플레이테스트로 보정 가능한 초안이다.
- 간식 점수는 표시·계측 전용이고 보상은 성공 시 고정값이다(이중 보상 없음).

**리스크**
| 리스크 | 가능성 | 영향 | 완화 |
| :--- | :--- | :--- | :--- |
| `DayPlayStage`(1,817줄) 비대화 | 높음 | 중간 | 규칙 전량 `slackOff.ts` 분리, Stage 추가 블록 1개·가드 predicate 1개로 제한(NFR-03) |
| "이벤트 중 시간 정지" 오해로 Day 타이머 중단 | 중간 | 높음 | FR-08 명시: `spawnPatron`·`tickPatronPatience`만 보류, `tick` 유지. AC-08로 고정 |
| 보상 이중 반영/유실(`metaDeltasOf` 재계산) | 중간 | 높음 | 보너스는 `DaySummary.bonusReputation`/`bonusBudget`로만 전달하고 `metaDeltasOf` 단일 경로에서 1회 가산. AC-07 멱등 검증 |
| 감지·추격 밸런스 붕괴(즉시 피격/회피 불가) | 중간 | 중간 | 추격 속도 200 < 플레이어 260, 시야 220·반각 40°, 이탈 2,500ms 규칙. 상수는 `balance.ts` 초안 |
| 이벤트 중 민원 인내심 공정성 | 중간 | 중간 | 인내심 감소만 보류하고 Day 타이머는 유지, 보류 사실을 힌트로 안내 |
| 시트 레이아웃 회귀 | 낮음 | 높음 | 아틀라스 시트 미확장(`patrol`·`snack`은 코드 도형), `spriteFrames.ts`·`tests/spriteFrames.test.ts` 무변경 |
| 기존 22개 테스트 회귀 | 낮음 | 높음 | 선택 필드·유니온 추가만, `npm test` 전수 확인 |

**인계 충실성 — 11범주 대조표**

| # | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① | 원 요구·출처 | `- 원 요구:` | §1 | §2 S-01 | 반영 |
| ② | 문제·영향 사용자·시스템 | `## 문제`, `## 영향 사용자 및 시스템` | §1·§3 | §5 | 반영 |
| ③ | 제안 결과 | `## 제안 결과` | §2·§4·§8 | §3 | 반영 |
| ④ | 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템`, `- 참조:` | §3 | §2·§5 | 반영 — 인용 2건 귀속 보정(`paintAsset`·`createPrototypePainterImpl`은 `src/assets/assetRegistry.ts`, `TaskModal` 클래스는 `:62`) |
| ⑤ | 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 반영 |
| ⑥ | 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-10:`, `- 용어:` | §1·§9 | §5 | 반영 |
| ⑦ | 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 반영 |
| ⑧ | 용어·표기·선호·기각 접근 | `- 용어:`, `- D-0n: … 폐기 대안` | §6·§7 | §5 | 반영 |
| ⑨ | 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 반영 |
| ⑩ | 미확정·가정 | `## 미해결 질문`, `## 제약` | §9·§10 | §5 | 반영 |
| ⑪ | 다음 단계·인계 지시 | `- 인계 지시:`, `- 관련 intent:` | §1·§9 | §3·§6 | 반영 |

- **원문 보존**: 수치(45초·30~60초, 1,817줄, 8열·11행, 밀리초 상수군), 명령(`npm run dev`·`npm run check`·`npm test`·`npm run build`, 포트 5173), 버전(melonJS 20.18.0, Node 22.22.0, Vite 8), `경로:라인`(§3 13개 파일 전량 ±0행 실측)을 원문 그대로 유지했다. 인용 귀속 보정 2건은 §9 ④에 기록했다(드리프트 은폐 없음).
- **새 세션 모의 독해**: spec/plan만으로 구현 착수 가능: 예 — §3 파일·라인, §6 확정 시그니처·상수, §2 Step별 검증·롤백, AC-01~12가 구현 순서와 완료 조건을 자기완결적으로 제시한다.

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
