# Plan: 사서 게임 코어 루프 재설계: 공간 조작·동시성·게임 필
- Intent: [INT-20261204-191151](intent.md) | Tier: 3 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T23:45:52+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **Tier 3 (Strict)** — 근거:
  - 다중 모듈 동시 변경: 스테이지(`src/stages/DayPlayStage.ts`)·엔티티 3종·태스크 4종·시스템 2종·상태·UI 3종·에셋·데이터·타입·테스트.
  - 코어 루프·입력·오디오·로컬 저장·UI·테스트를 한 번에 바꾸는 사용자 체감 핵심 변경.
  - 기존 99개 테스트와 Day 결산/재도전 회귀 위험이 크고, 변경 파일 수 >5.
  - `§A` 게이트 ① Tier 3 충족.
- **Tier 2 하향 불가 사유**: 코어 루프·입력·저장 신규 도입이 3개 이상 모듈에 걸쳐 있어 단일 모듈 국소 수정(Tier 2) 범위를 초과한다.

## 2. 실행 순서 (Steps)

> 공통 원칙: 각 Step은 독립 커밋·독립 롤백 가능한 원자 단위로 수행한다. 신규 순수 로직은 Vitest로 먼저 고정하고 UI를 붙인다.

### Step 1 — 계측·피처 플래그 (T-01)
- **변경 내용**: 텔레메트리 서비스 신규(`session_start`/`task_*`/`complaint_*`/`day_end`/`retry`), 500건 상한·quota 폴백, 기능 플래그(공간 조작·오디오·텔레메트리) 추가.
- **대상 파일**: `src/services/telemetry.ts`(신규), `src/services/featureFlags.ts`(신규), `tests/telemetry.test.ts`(신규), `src/main.ts`.
- **검증**: 단위 테스트(기록/상한/폴백/clear), `npm run typecheck`.
- **롤백**: 플래그 off + 신규 2파일 제거. 기존 경로 영향 0.

### Step 2 — 공간 상호작용 기반 (T-02)
- **변경 내용**: `CarriedBook` 상태, 집기/놓기(클릭+`E`), 서가 존 드롭 판정, 운반 중 HUD 표시, `assetRegistry`에 든 책·인내심 바 키 추가.
- **대상 파일**: `src/stages/DayPlayStage.ts`, `src/entities/LibrarianAvatar.ts`, `src/entities/BookshelfZone.ts`, `src/assets/assetRegistry.ts`, `src/types/game.ts`.
- **검증**: 집기/놓기/경계/서가 밖 드롭 단위 테스트 + 수동 입력 확인.
- **롤백**: `spatialEnabled` 플래그 off로 기존 클릭 업무 경로 복귀.

### Step 3 — 업무 3종 공간화 (T-02)
- **변경 내용**: 서가 배치(FR-2)·청구기호 정렬(FR-3)·도서 찾기 전달(FR-4). `src/tasks/sortTask.ts` 신규, 기존 `shelvingTask`/`bookSearchTask`/`callNumberLogic` 순수 로직 재사용. `TaskModal`은 정렬/라벨 보조 패널로 축소. 기존 청구기호 라벨 부착 모달은 정렬 업무로 대체하고, `callNumberLogic`은 정렬 키 계산에 재사용한다.
- **대상 파일**: `src/tasks/sortTask.ts`(신규), `tests/sortTask.test.ts`(신규), `src/stages/DayPlayStage.ts`, `src/ui/TaskModal.ts`.
- **검증**: 정렬 키·동률 ISBN·첫 오류 위치 단위 테스트, 기존 태스크 테스트 회귀 0.
- **롤백**: Step 2 상태에서 업무 진입만 기존 모달로 되돌림.

### Step 4 — 민원 대기열·인내심 (T-03)
- **변경 내용**: `ComplaintRuntime`/`PatronQueueEntry` 도입, 2~4명 대기·20~40초 인내심, 응대 중에도 Day 타이머·인내심 계속, 이탈 페널티.
- **대상 파일**: `src/systems/complaintSystem.ts`(확장) 또는 `src/systems/patronQueue.ts`(신규), `tests/patronQueue.test.ts`(신규), `src/stages/DayPlayStage.ts`, `src/ui/HudOverlay.ts`.
- **검증**: 인내심 감소/0 도달 1회 페널티/중복 active 차단/Day 종료 정리 단위 테스트.
- **롤백**: 기존 `ComplaintQueue` 경로 유지, 신규 런타임 미사용 플래그.

### Step 5 — 리스크 응대·관찰 단서 (T-04)
- **변경 내용**: `patrons`에 유형별 관찰 단서 메타(최소 2개), `ComplaintPanel` 3지 선택·효과 차등·선택 후 지침 피드백, 선택 전 정답 비노출.
- **대상 파일**: `src/data/patrons.ts`, `src/ui/ComplaintModal.ts`, `src/types/game.ts`, `tests/patrons.test.ts`.
- **검증**: 단서 2개 이상·정답 사전 노출 0·선택지 효과 차등 단위 테스트.
- **롤백**: 기존 4지선다 `ComplaintModal`로 복귀.

### Step 6 — 주스·HUD·접근성 (T-05)
- **변경 내용**: Web Audio 효과음 5종, 트윈, 플로팅 텍스트, NPC 표정/말풍선, 카메라 줌, 음소거, reduced motion. HUD 확장, 3단계 튜토리얼 1회, 키보드/포커스 트랩/Esc.
- **대상 파일**: `src/services/audio.ts`(신규), `src/ui/JuiceLayer.ts`(신규), `src/ui/HudOverlay.ts`, `src/ui/TaskModal.ts`, `src/ui/ComplaintModal.ts`, `src/ui/styles.css`, `src/entities/PatronNpc.ts`.
- **검증**: 오디오 차단 폴백, reduced motion 즉시 완료, 키보드만으로 AC-12 수행.
- **롤백**: `audioEnabled`/`juiceEnabled` 플래그 off.

### Step 7 — 재미 검증 하네스·밸런싱·플레이테스트 (T-06)
- **변경 내용 — 퍼널 뷰**: `?debug=funnel`에서 텔레메트리를 5단계(세션 시작 → 첫 업무 → 첫 민원 → Day 종료 → 재도전) 전환율과 Day별 이탈 지점으로 집계해 표시하는 개발 전용 오버레이. `telemetry` 플래그 off 또는 이벤트 0건이면 안내만 표시한다.
- **변경 내용 — 밸런스 오버라이드**: `src/systems/balance.ts`에 `?patience=30&response=6&waiting=3` 쿼리(및 localStorage) 오버라이드를 추가하고, 기본값·허용 범위(인내심 10~60초, 응대 3~15초, 대기 1~5명)를 순수 함수로 검증한다.
- **변경 내용 — 헤드리스 봇**: 느림·보통·공격적 3전략이 Day를 시뮬레이션해 전략별 통과율·평균 만족도·이탈 건수·세션 길이를 산출한다. 신규 의존성 0, Vitest로 고정하고 결과 표를 콘솔/문서로 남긴다.
- **변경 내용 — 사람 검증**: 5명 think-aloud 2회. "억울했다" 발언을 원인 귀속(내 조작/내 선택/난이도)별로 분류하고 그 결과로 상수를 확정한다.
- **대상 파일**: `src/ui/FunnelOverlay.ts`(신규), `src/systems/balanceSim.ts`(신규), `src/systems/balance.ts`, `tests/balance.test.ts`·`tests/balanceSim.test.ts`(신규), `src/main.ts`, `src/ui/styles.css`. 플레이테스트 결과는 저장소에 `docs/works/`가 없으면 생성하지 않는다.
- **검증**: AC-15·AC-16, 지표 전/후 비교표, 첫 업무 20초·세션 10분·취소율 20% 미만·재도전 50% 가설 대조, `npm test` 회귀 0.
- **롤백**: `?debug` 미사용·상수 기본값 복귀로 기존 동작 유지(게임 경로에 상시 오버헤드 0).

### Step 8 — 회귀·전수 검증 (T-07)
- **변경 내용**: 전체 정적/테스트/빌드, Playwright 주요 플로우, 콘솔 error 0, 60fps 측정.
- **대상 파일**: `tests/**`, `e2e/**`(도입 시), 설정 변경 없음.
- **검증**: `npm run lint`·`npm run typecheck`·`npm test`·`npm run build` exit 0, E2E 통과, 콘솔 error 0.
- **롤백**: Step 단위 커밋 revert.

## 3. Intent 태스크 매핑

| Task | Step | DoD (1줄) |
| :--- | :--- | :--- |
| T-01 계측 기반선 | Step 1 | 주요 9개 이벤트가 로컬에 500건 이하로 기록되고 quota 실패 시 메모리 폴백한다. |
| T-02 공간 조작·업무 3종 | Step 2–3 | 서가 배치/정렬/찾기가 집기→이동→배치·전달로 완료되고 +2/+3/-3이 반영된다. |
| T-03 민원 동시성 | Step 4 | 2~4명이 동시 대기하고 응대 중에도 인내심·Day 시간이 감소하며 이탈 페널티가 1회 적용된다. |
| T-04 응대 리스크 | Step 5 | 단서 2개 이상·정답 사전 비노출·선택지 효과 차등·지침 피드백이 성립한다. |
| T-05 주스 | Step 6 | 효과음 5종·트윈·플로팅 텍스트·NPC 반응·음소거·reduced motion이 동작한다. |
| T-06 재미 검증 하네스·밸런싱·플레이테스트 | Step 7 | 퍼널 뷰·쿼리 오버라이드·3전략 봇이 동작하고, 5명×2회 결과로 상수를 확정해 지표 비교표를 남긴다. |
| T-07 회귀 검증 | Step 8 | lint/typecheck/test/build exit 0, E2E 주요 플로우 통과, 콘솔 error 0, 60fps. |

## 4. 검증 계획 (DoD)

- **Tier 3 DoD**: 전체 빌드·정적 분석·테스트 통과 + 브라우저 검증(콘솔 error 0건, 정상 렌더링, 주요 플로우 E2E).
- **게이트**: `게이트: 필수(하드) / 근거: ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음(계획 단계)`
- **명령**:
  - `npm run lint` (oxlint, exit 0)
  - `npm run typecheck` (`tsc --noEmit`, exit 0)
  - `npm test` (vitest, 기존 9파일 99건 + 신규)
  - `npm run build` (typecheck + vite build)
- **브라우저 검증**: Playwright 주요 플로우 — 도서관 선택 → 업무 3종(배치·정렬·찾기) → 민원 응대/스킵 → Day 결산 → 재도전. 콘솔 error 0건, 60fps 수동 측정.
- **접근성 검증**: 키보드만으로 업무·민원 완료(AC-12), Esc 닫기, 포커스 표시/트랩.

| AC | 검증 수단 | Step |
| :--- | :--- | :--- |
| AC-1 | 집기/놓기 단위 + 수동 | 2 |
| AC-2 | `evaluateShelving` 단위 + 통합 | 2–3 |
| AC-3 | `evaluateSort` 단위 | 3 |
| AC-4 | `evaluateSearch` 단위 + 전달 통합 | 3 |
| AC-5 | `tickPatronPatience` 단위 + 통합 | 4 |
| AC-6 | 응대 타이머 통합 | 4–5 |
| AC-7 | DOM 사전 노출 검사 | 5 |
| AC-8 | 선택지 효과 단위 | 5 |
| AC-9 | 오디오/모션 통합 + 수동 | 6 |
| AC-10 | HUD 렌더 + 튜토리얼 1회 | 6 |
| AC-11 | `telemetry` 단위 | 1 |
| AC-12 | 키보드 E2E | 6·8 |
| AC-13 | 기존 99건 회귀 | 8 |
| AC-14 | lint/typecheck/test/build + 콘솔 | 8 |
| AC-15 | 퍼널 뷰 렌더 + 플래그 off 폴백 | 7 |
| AC-16 | 오버라이드 단위 + 봇 시뮬레이션 단위 | 7 |

## 5. 리스크 · 파급

| 리스크 | 가능성 | 영향 | 완화 | 담당 Step |
| :--- | :--- | :--- | :--- | :--- |
| 범위 과다로 지연 | 높음 | 높음 | Step 원자 분할·플래그로 부분 출시 | 1–8 |
| melonJS 입력/드래그 제약 | 중간 | 중간 | 클릭+키보드 우선, 드래그 후순위 | 2 |
| 오디오 자동재생·라이선스 | 중간 | 중간 | CC0, 제스처 후 재생, 무음 폴백 | 6 |
| 타이머-인내심 밸런스 | 높음 | 높음 | 초안 상수 + T-06 5명 보정 | 4·7 |
| 기존 테스트 회귀 | 중간 | 높음 | optional 필드만 추가, 99건 유지 | 2–5·8 |
| 접근성 미달 | 중간 | 중간 | AC-12 선검증 | 6 |
| 텔레메트리 프라이버시 | 낮음 | 높음 | 로컬 전용·PII 0·500건 | 1 |
| 검증 하네스 과설계 | 중간 | 중간 | 퍼널 뷰·쿼리 오버라이드·3전략 봇 3기능으로 한정, 신규 의존성 0 | 7 |

- **Blast radius(변경 파일군)**: `src/stages/DayPlayStage.ts`, `src/entities/{LibrarianAvatar,BookshelfZone,PatronNpc}.ts`, `src/tasks/{sortTask(신규),callNumberLogic,bookSearchTask}`, `src/systems/{complaintSystem,patronQueue(신규),dayCycleSystem}.ts`, `src/state/gameSession.ts`, `src/ui/{TaskModal,ComplaintModal,HudOverlay,styles.css,JuiceLayer(신규)}`, `src/assets/assetRegistry.ts`, `src/data/patrons.ts`, `src/types/{game,library}.ts`, `src/services/{telemetry,audio,featureFlags,balance}(신규)`, `src/main.ts`, `tests/*`.
- **하위 호환**: `TaskOutcome`/`DayState`/`GameSession`은 optional 필드 추가만. 신규 기능은 피처 플래그로 기본 off 가능(회귀 시 즉시 복귀).
- **프라이버시**: 텔레메트리는 `localStorage` 로컬 전용, 이벤트 payload에 식별자·자유 텍스트를 넣지 않는다.
- **일정(가정)**: 1인 기준 2~3주. Step 1–2(1주), 3–5(1주), 6–8(0.5~1주).
- **line drift 보정**: intent 참조 15건 line drift → 2026-12-04 19:16:34 재포맷 기준 실측 행으로 보정(상세는 `spec.md` §3).

## 6. 실행 흐름

```mermaid
flowchart TD
    A[Day 시작] --> B[관찰: 대기줄 / 카트 / 서가]
    B --> C[우선순위 판단]
    C --> D{업무 vs 민원}
    D -->|업무| E[집기 → 이동 → 배치/정렬/전달]
    D -->|민원| F[관찰 단서 → 톤/행동 선택]
    E --> G[즉각 피드백 / 만족도 변화]
    F --> G
    G --> H{목표/시간 충족?}
    H -->|계속| B
    H -->|종료| I[Day 결산]
    I --> J{재도전?}
    J -->|예| A
    J -->|아니오| K[세션 종료 · 계측 기록]
```
