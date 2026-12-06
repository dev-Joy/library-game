# Plan: 사서의 몰래 딴짓 — 관장 순찰 회피 미니게임
- Intent: [INT-20261206-143906](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T16:42:07+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

**판정: Tier 2 (Standard)**

| 축 | 관찰 | 판정 근거 |
| :--- | :--- | :--- |
| 아키텍처 파급 | 신규 서브시스템 1개(순수 규칙 + NPC) 추가, 기존 Stage/시스템 구조 유지 | 전면 개편 아님 |
| 공개 계약 변경 | `GameSession`·`ComplaintRuntime`·`DayState` 무변경. `DaySummary` 선택 필드 2개·`TelemetryEventType` 2값·`FeatureFlag` 1값 추가 | 하위 호환(브레이킹 0) |
| 구현 패턴 | 순수 모듈(`tests/holdTask.test.ts:25-31` 시드 패턴), Renderable NPC(`src/entities/PatronNpc.ts:12-226`), 플래그·밸런스·텔레메트리 기존 경로 복제 | 신규 패턴 발명 없음 |
| 변경 규모 | 13개 파일(신규 3 / 수정 10), 5개 모듈 영역(Stage·UI·systems·services·assets) | 다중 모듈 → Tier 1 불가 |
| 되돌림 비용 | `minigame` 플래그 기본 off로 즉시 롤백, 기존 경로 분기 미변경 | 위험 통제 가능 |

- **Tier 3 아님**: 배포·계약 자산 경로 변경 0, 브레이킹 체인지·마이그레이션 0, 보안·인증 변경 0, 전역 구조 개편 0.
- **브라우저 검증을 Tier 3 수준으로 포함하는 이유**: 이 변경의 핵심 결함은 정적 분석으로 잡히지 않는다(감지 각도·추격 체감·HUD 표시·이벤트 중 Day 타이머 유지·모달 차단). 따라서 `?minigame=1` 실제 플레이 시나리오 1회를 DoD에 포함해 콘솔 error 0건·이벤트 1회 발생·60fps 체감을 확인한다(§4). 이는 Tier 등급 상향이 아니라 검증 범위 확대다.
- 설계 생략 아님: 다중 모듈·결산 경로 변경이므로 `zAgent-code-planner` 교차 검증 대상이다.

## 2. 실행 순서 (Steps)

각 Step은 독립 커밋 가능한 원자 단위이며, 실패 시 `minigame` 플래그 off 상태로 되돌리면 기존 루프가 그대로 동작한다(공통 롤백).

| Step | 작업 | 산출물 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| **S-01** 순수 규칙 + 단위 테스트 | `src/minigames/slackOff.ts` 구현(발생 판정·스폰·패트롤·감지·추격·획득·점수) + `src/systems/balance.ts` 상수 추가 + `tests/slackOff.test.ts`. 시드 LCG로 결정성·경계값 검증 | 신규 2파일, 수정 1파일 | `npx vitest run tests/slackOff.test.ts` exit 0, 감지 3분기·획득 중복·dt 클램프·타임아웃 케이스 포함 | 파일 삭제 + `balance.ts` 상수 블록 제거(다른 상수 무변경) |
| **S-02** 관장 NPC | `src/entities/PatrolNpc.ts`(Renderable, `setPose`/`setAlert`, `paintAsset("patrol", …)`) + `src/assets/assetRegistry.ts`에 `"patrol"`·`"snack"` 키와 코드 도형 페인터 | 신규 1파일, 수정 1파일 | `npm run typecheck` exit 0, `paintAsset` 미등록 폴백(`#334155`) 미발생 확인 | 파일 삭제 + `AssetKey`·`has`·`paint` 추가분 revert |
| **S-03** Stage 통합 | `DayPlayStage` 필드 3개·`onResetEvent` 초기화·`update` 블록 1개(발생/진행/민원 보류)·진입점 가드·`endDay`/`onDestroyEvent` 정리 | 수정 1파일 | `npm run typecheck`·`npm test` exit 0, 플래그 off에서 기존 테스트 전건 통과 | 플래그 off + Stage diff revert(플래그 게이트가 단일 진입점) |
| **S-04** HUD | `HudExtras.slackOff`·`HudOverlay` 카드·`styles.css` 클래스·`refreshHud` extras 전달 | 수정 3파일 | HUD 수동 확인(이벤트 중 표시/종료 후 hidden), `npm run lint` exit 0 | extras 전달 제거 → 카드 미표시(다른 HUD 무영향) |
| **S-05** 보상·텔레메트리 | `TelemetryEventType` 2값, `DaySummary.bonusReputation`/`bonusBudget`, `progressStore.metaDeltasOf` 가산, `endDay` 결산 순서, `tests/progressStore.test.ts` 케이스 추가 | 수정 4파일 | `npx vitest run tests/progressStore.test.ts tests/telemetry.test.ts` exit 0, 동일 summary 2회 적용 시 1회 증가 확인 | bonus 필드 미전달(=0)로 동작 무변경, 타입 추가만 유지 |
| **S-06** 연출·피드백 | 획득/감지/성공/실패 `sfx`·`JuiceLayer.float`·`WorldFx.burst` 연결(신규 사운드 0) | 수정 1~2파일 | `npm run check` exit 0, reduced motion 환경에서 모션 없이 텍스트 표시 | 연출 호출 제거(규칙·보상 무영향) |
| **S-07** 전체 검증 | `npm run check`·`npm test`·`npm run build` + `?minigame=1` 브라우저 시나리오 1회 | 검증 로그 | 3개 명령 exit 0, 콘솔 error 0, 이벤트 1회 발생·성공/실패 각 1회 재현 | 플래그 기본 off 상태로 배포(기능 미노출) |

## 3. Intent 태스크 매핑

| Intent 태스크 | 내용 | 대응 Step | 완료 판정 |
| :--- | :--- | :--- | :--- |
| T-01 [P2] | 순수 규칙 모듈 + `tests/slackOff.test.ts`(시드 PRNG) | S-01 | 단위 테스트 exit 0, 결정성 케이스 포함 |
| T-02 [P2] | 관장 순찰 NPC(`PatrolNpc.ts`): 순찰 경로·시야/근접 감지·추격 | S-01(규칙) + S-02(표시) | 감지 3분기 테스트 + NPC 렌더 수동 확인 |
| T-03 [P2] | 이벤트 트리거·HUD: Stage 발생/종료·동시 실행 차단, `HudOverlay` 표시 | S-03 + S-04 | AC-01·AC-02·AC-08·AC-09·AC-10 |
| T-04 [P2] | 보상·페널티·텔레메트리: `balance.ts` 상수, 결과 반영, `TelemetryEventType` 확장 | S-01(상수) + S-05 | AC-06·AC-07·AC-11 |
| T-05 [P2] | 에셋·연출: 관장·간식 절차 스프라이트, 성공/실패 피드백 | S-02 + S-06 | 코드 도형 렌더 + 피드백 수동 확인 |
| T-06 [P2] | 검증: `npm run check`·`npm test`·`npm run build`, `minigame` on 브라우저 1회 | S-07 | AC-12 |

## 4. 검증 계획 (DoD)

`게이트: 조건부-실행 / 근거: Tier 2·저위험 3조건 중 ① 미충족(변경 파일 13개·다중 모듈) / 방식: 1-pass`

- **Tier 2 DoD**: 영향 모듈 단위 테스트 + 타겟 타입·린트 통과.
  - `npm run check` (typecheck + oxlint + oxfmt `--check`, exit 0)
  - `npm test` (vitest, 기존 22개 파일 + 신규 `tests/slackOff.test.ts` 전건 통과)
  - `npm run build` (typecheck + vite build, exit 0)
- **브라우저 검증(Tier 3 수준 포함)**: `npm run dev`(포트 5173) → `?minigame=1` → 하루 플레이에서 이벤트 1회 발생 → 간식 획득 → 관장 감지·추격 → 접촉 실패 1회, 재도전에서 무접촉 성공 1회 → 결산 화면의 평판·예산 delta가 1회만 반영되는지 확인. 콘솔 error 0건, 60fps 체감 유지.
- **회귀 확인**: `?minigame=0`(또는 플래그 미설정)에서 기존 업무 3종·민원·결산이 이전과 동일하게 동작하고 `slack_off_*` 텔레메트리 0건.
- **정적 규약**: `src/minigames/slackOff.ts`에 DOM/melonJS import 0, `Math.random` 직접 호출 0(주입만), 신규 의존성 0, `.env` 시크릿 미참조.
- **정합성 게이트**: 위 1줄 고정. `zAgent-conformance-reviewer` 1-pass 판정이 `PASS` 또는 비차단 근거가 있는 `PASS_WITH_NOTES`여야 완료로 인정한다.

| AC | 검증 수단 | Step |
| :--- | :--- | :--- |
| AC-01 | 플래그 off 통합 + 텔레메트리 0건 | 3·7 |
| AC-02 | `shouldStartSlackOff` 단위 | 1 |
| AC-03 | `tickSlackOff` 단위(누적 dt) | 1 |
| AC-04 | `collectSnacks` 단위(중복 획득) | 1 |
| AC-05 | `detectPlayer` 단위(3분기 경계) | 1 |
| AC-06 | 접촉 단위 + 만족도 클램프 | 1·3 |
| AC-07 | `metaDeltasOf`/`applyMetaOutcome` 단위 + 브라우저 결산 | 5·7 |
| AC-08 | Stage 통합(스폰·인내심 호출 0건) | 3 |
| AC-09 | 수동 입력 차단 + 모달 미개방 | 3·7 |
| AC-10 | `endDay`/`onDestroyEvent` 정리 수동·로그 | 3·7 |
| AC-11 | `telemetry` 단위 | 5 |
| AC-12 | 3개 명령 + 브라우저 콘솔 | 7 |

## 5. 리스크 · 파급

| 리스크 | 가능성 | 영향 | 완화 |
| :--- | :--- | :--- | :--- |
| `DayPlayStage`(1,817줄) 비대화 | 높음 | 중간 | 로직 전량 `slackOff.ts` 분리, Stage에는 필드 3개·`update` 블록 1개·가드 predicate 1개·정리만 추가. 코드리뷰에서 Stage diff 크기 확인 |
| "이벤트 중 시간 정지" 오해 | 중간 | 높음 | `tick(this.dayState, dt)`(`src/stages/DayPlayStage.ts:439`)는 유지하고 `spawnPatron`(`:447`)·`tickPatronPatience`(`:450`)만 조건 분기. AC-08로 고정, 힌트로 "민원 접수만 잠시 보류" 안내 |
| 평판·예산 이중 반영/유실 | 중간 | 높음 | `metaDeltasOf`가 유일 적용 경로. `endDay`는 `bonusReputation`/`bonusBudget`만 실어 보내고 `reputationDelta` 재계산에 맡긴다. `applyMetaOutcome` 2회 적용 멱등 테스트 |
| 감지·추격 밸런스 붕괴 | 중간 | 중간 | 추격 200 < 플레이어 260, 시야 220·±40°, 근접 70, 이탈 2,500ms. 전부 `balance.ts` 초안 상수로 1곳 조정 |
| 이벤트 중 민원 공정성(인내심 정지) | 중간 | 중간 | 인내심 감소만 보류하고 Day 타이머는 계속, 보류 사실을 HUD/힌트로 명시. 스폰 재개 시 기존 `maybeSpawn` 로직 그대로 |
| 시트 레이아웃 회귀(`spriteFrames.test.ts:67-90`) | 낮음 | 높음 | 아틀라스 미확장. `patrol`·`snack`은 `assetRegistry` 코드 도형(`paintAsset` 미등록 폴백 경로 사용). `spriteFrames.ts`·해당 테스트 무변경 |
| 기존 22개 테스트 회귀 | 낮음 | 높음 | `GameSession`·`DayState` 무변경, `DaySummary` 선택 필드·유니온 값 추가만. S-03·S-05에서 `npm test` 조기 실행 |

## 6. 실행 흐름

```mermaid
flowchart TD
    A[Day 플레이 루프 tick] --> B{minigame 플래그 on?}
    B -- off --> A
    B -- on --> C{최소 경과·미발생·상호작용 없음?}
    C -- 아니오 --> A
    C -- 예 --> D{확률 판정 rand < 0.6}
    D -- 실패 --> A
    D -- 성공 --> E[이벤트 시작: 간식 5개·관장 스폰·slack_off_start]
    E --> F[update: Day tick 유지 · 민원 스폰/인내심 보류]
    F --> G{플레이어 간식 반경 진입?}
    G -- 예 --> H[획득 +1 · pickup 피드백]
    G -- 아니오 --> I
    H --> I{관장 시야/근접 감지?}
    I -- 예 --> J[추격: chase 속도 200 · 경계 상태 chasing]
    I -- 아니오 --> K{지속 시간 종료?}
    J --> L{중심 거리 ≤ 28?}
    L -- 예 --> M[실패: 만족도 -2 · 이벤트만 종료]
    L -- 아니오 --> K
    K -- 아니오 --> F
    K -- 예 --> N{접촉 이력 없음?}
    N -- 예 --> O[성공: bonusReputation 1 · bonusBudget 2]
    N -- 아니오 --> M
    M --> P[slack_off_end]
    O --> P
    P --> Q[결산 endDay: metaDeltasOf가 보너스 1회 가산]
    Q --> R[DaySummary 표시 · 평판/예산 반영 · 다음 Day]
```
