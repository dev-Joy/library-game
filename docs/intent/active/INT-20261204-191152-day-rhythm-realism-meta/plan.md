# Plan: 사서 게임 하루 리듬·리얼리즘 업무·메타 진행 확장
- Intent: [INT-20261204-191152](intent.md) | Tier: 3 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T19:16:30+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **Tier 3 (Strict)** — 근거: Day 루프(`dayCycleSystem`/`DayPlayStage`)·신규 업무 2종(반납·예약)·단골/평판/예산·`localStorage` 진행 저장·HUD/결산·테스트를 다중 모듈에 걸쳐 변경하며, 사용자 체감의 핵심이고 기존 3업무·민원·결산 회귀 위험이 있다.
- **선행 의존(구현 차단)**: 이 intent의 구현은 `INT-20261204-191151`(코어 루프 재설계) 완료 후 착수한다. 선행 intent 미완료 시 **코드·설정 수정 0건으로 구현을 차단**한다(본 spec/plan 문서 게이트는 개방 가능, 구현 착수는 차단).
- **Tier 2 하향 불가 사유**: 페이즈·저장·메타 상태가 세션/스테이지/UI/타입에 동시에 걸리고 기존 99테스트 회귀 검증이 필요해 단일 모듈 국소 수정으로 볼 수 없다.
- **§A 정합성 게이트**: `필수(하드)` — 근거 ① Tier 3(상시 2-pass). 문서 게이트 개방과 별개로 구현 후 `zAgent-code-tester` → `zAgent-conformance-reviewer` 2-pass를 수행한다.

## 2. 실행 순서 (Steps)

> 각 Step은 원자적으로 완료·검증 가능해야 하며, 실패 시 해당 Step만 롤백한다. 1차(Step 1~4, 7)와 2차(Step 5~6)를 분리해 릴리스한다.
> **롤백 전제**: 기준 커밋 `080cf4d`(feat: 정보나루 연동 melonJS 사서 업무 체험 게임 구현)가 있으므로 수정 파일은 `git checkout -- <path>`로 복원하고, 신규 파일은 삭제한다. 이후 변경분은 Step 단위 커밋으로 남겨 롤백 지점을 유지한다.

| Step | 변경 내용 | 대상 파일 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| **1. 진행 저장·페이즈 모델** (T-01, T-06) | `LibraryProgress` 스키마(`version:1`, `libraries[libCode]`), `loadProgress`/`saveProgress`/`clearProgress`, 손상·quota·storage 비활성 폴백. `phaseConfig`/`phaseAt` 순수 함수(25/50/25, `MIN_PHASE_MS=20000`). | 신규 `src/systems/progressStore.ts`, `src/systems/dayPhase.ts`, `src/types/game.ts`(optional 필드), 신규 `tests/dayPhase.test.ts`, `tests/progressStore.test.ts` | `npm run typecheck`; Vitest: 페이즈 경계·손상 JSON·버전 불일치·quota 폴백 | 신규 파일 삭제 + `git checkout -- src/types/game.ts` |
| **2. 페이즈 Day 루프·HUD·결산** (T-01) | `durationSec`을 3페이즈로 분할, 페이즈 라벨·목표·민원 밀도 배율 적용, `DayState.phase` 갱신. HUD에 페이즈·페이즈 남은 시간, 결산에 페이즈별 완료/시도 표시. | `src/systems/dayCycleSystem.ts`, `src/systems/complaintSystem.ts`, `src/stages/DayPlayStage.ts`, `src/stages/DaySummaryStage.ts`, `src/ui/HudOverlay.ts`, `src/ui/styles.css` | `npm test`(dayCycle/complaint), HUD 렌더 육안, 페이즈 경계 수동 확인 | `git checkout --` 대상 6개 파일 |
| **3. 반납함·예약도서 업무** (T-02) | 반납 5권 청구기호 정렬(+2/-3, 첫 오류 안내), 예약 요청↔후보 3~4권 매칭(+3/-3). 기존 `callNumberLogic`/`bookSearchTask` 패턴 재사용, 반납 카트·예약 선반 UI와 에셋 키 추가. | 신규 `src/tasks/returnTask.ts`, `src/tasks/holdTask.ts`, 신규 `src/ui/ReturnCartModal.ts`, `src/ui/HoldShelfModal.ts`, `src/stages/DayPlayStage.ts`, `src/assets/assetRegistry.ts`, `src/ui/styles.css`, 신규 `tests/returnTask.test.ts`, `tests/holdTask.test.ts` | Vitest: 정렬·오답 판정·후보 부족/불일치; 키보드 조작 확인 | 신규 파일 삭제 + `git checkout --` 수정 3개 파일 |
| **4. 단골·동료/관장·평판/예산** (T-04) | 단골 5명(이름·유형·마지막 방문일·기억 최대 3개) 데이터, 응대 대화, `applyMetaOutcome`(통과 +3/실패 -5, 예산 +100+완료×10/+30), 클램프. HUD·결산에 평판/예산·만난 단골 표시. | 신규 `src/data/regulars.ts`, `src/systems/progressStore.ts`, `src/stages/DayPlayStage.ts`, `src/stages/DaySummaryStage.ts`, `src/ui/HudOverlay.ts`, `src/entities/PatronNpc.ts`, `src/ui/styles.css`, 신규 `tests/regulars.test.ts` | Vitest: 평판/예산 증감·클램프·단골 기억 유지; `npm run typecheck` | 신규 파일 삭제 + `git checkout --` 수정 5개 파일 |
| **5. 연체/분실·서가 읽기 (2차)** (T-03) | 합성 연체 케이스(연체료/반납 독려/분실 처리 3택, +3/-3), 서가 읽기 6~8권 중 순서 오류 1권(+2/-3). 민원·서가 UI 연결. | 신규 `src/tasks/overdueTask.ts`, `src/tasks/shelfReadingTask.ts`, `src/stages/DayPlayStage.ts`, 신규 `tests/overdueTask.test.ts`, `tests/shelfReadingTask.test.ts` | Vitest: 날짜 파싱 실패 스킵·오류 위치 판정; 3권 미만 스킵 | 신규 파일 삭제 + `git checkout -- src/stages/DayPlayStage.ts` |
| **6. 장서 확충·Day 7 이벤트 (2차)** (T-05) | 예산 소비 → KDC 분야 투자 레벨 저장, Day 7 이벤트 수정자(목표/민원 구성 변화). 외부 API 장서 변경 없음. | `src/systems/progressStore.ts`, `src/data/regulars.ts`, `src/systems/dayCycleSystem.ts`, `src/stages/DaySummaryStage.ts`, `src/ui/HudOverlay.ts`, 신규 `tests/dayEvent.test.ts` | Vitest: 예산 차감·레벨 저장·이벤트 수정자 | `git checkout --` 대상 5개 파일 |
| **7. intent 1 통합·접근성** (T-07) | `INT-20261204-191151` 코어 루프(공간 조작·대기열)와 신규 업무 연결, 도서관 선택 시 진행 로드. 신규 모달 키보드 조작·포커스 트랩·Esc, `prefers-reduced-motion` 대응. | `src/stages/DayPlayStage.ts`, `src/main.ts`, `src/state/gameSession.ts`, `src/ui/styles.css`, 신규 `tests/accessibility.test.ts` | 수동 키보드 플로우, 기존 3업무·민원 회귀, `npm test` | `git checkout --` 대상 4개 파일 |
| **8. 플레이테스트·전수 검증** (T-07) | 5명 think-aloud 2회(페이즈 리듬·반납/예약 이해도·재도전율·세션 길이), 지표 비교, 전수 검증. | `tests/*`, 문서 기록(워크로그), 코드 수정은 발견 결함에 한정 | `npm run lint`·`npm run typecheck`·`npm test`·`npm run build`, Playwright 주요 플로우, 콘솔 error 0, 60fps | 결함별 개별 커밋 revert |

## 3. Intent 태스크 매핑

| Intent 태스크 | Plan Step | DoD(1줄) |
| :--- | :--- | :--- |
| T-01 [P1] 3페이즈 Day 구조 | Step 1-2 | Day1 30/60/30초로 3페이즈가 전환되고 페이즈별 목표·민원 밀도·HUD가 표시된다. |
| T-02 [P1] 반납함·예약도서 업무 | Step 3 | 반납 정렬·예약 매칭이 각각 +2/-3, +3/-3로 판정되고 모달이 완결된다. |
| T-03 [P2] 연체/분실 + 서가 읽기 | Step 5 | 연체 3택과 서가 순서 오류 찾기가 합성 데이터로 동작한다. |
| T-04 [P2] 단골·동료/관장·평판/예산 | Step 4 | 단골 기억이 Day 간 유지되고 평판/예산이 결산에 반영·클램프된다. |
| T-05 [P2] 장서 확충·Day 7 이벤트 | Step 6 | 예산으로 KDC 투자 레벨이 저장되고 Day 7 이벤트가 목표/민원을 바꾼다. |
| T-06 [P2] `localStorage` 진행 저장 | Step 1 | `library-game.progress.v1` 저장/복원/폴백이 도서관별로 동작한다. |
| T-07 [P2] 검증·플레이테스트 | Step 7-8 | lint/typecheck/test/build exit 0, 콘솔 error 0, 플레이테스트 지표가 기록된다. |

- 1차 릴리스 범위: T-01·T-02·T-04·T-06(+T-07 검증). 2차: T-03·T-05.

## 4. 검증 계획 (DoD)

- **Tier 3 DoD**: 전체 빌드·정적 분석·테스트 통과 + F-E 브라우저 검증(콘솔 error 0, 정상 렌더링, 60fps).
- **게이트**: `게이트: 필수(하드) / 근거: ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음(계획 단계)`
- **정적·테스트 명령**:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
- **브라우저(Playwright) 주요 플로우**: 도서관 선택 → 개관 준비 페이즈 → 반납 정렬 → 피크 페이즈 예약 매칭 → 민원 응대 → 마감 → Day 결산 → 저장 → 새로고침 후 진행 복원. 콘솔 error 0건, 프레임 60fps 유지 확인.
- **접근성**: 키보드만으로 신규 업무 완료, 포커스 표시·트랩·Esc 확인.
- **AC 매핑**:

| AC | 검증 Step | 검증 수단 |
| :--- | :--- | :--- |
| AC-1 | Step 2 | Vitest(phaseAt 경계) + 수동 HUD |
| AC-2 | Step 3 | Vitest(returnTask) |
| AC-3 | Step 3 | Vitest(holdTask) |
| AC-4 | Step 5 | Vitest(overdueTask) |
| AC-5 | Step 5 | Vitest(shelfReadingTask) |
| AC-6 | Step 4 | Vitest(regulars) + 수동 Day 전환 |
| AC-7 | Step 4 | Vitest(평판/예산 증감·클램프) |
| AC-8 | Step 1·7 | Vitest(progressStore) + 새로고침 수동 |
| AC-9 | Step 2·4 | HUD/결산 육안 + 스냅샷 텍스트 확인 |
| AC-10 | Step 6 | Vitest(장서 확충·이벤트) |
| AC-11 | Step 7 | 기존 99테스트 + 수동 회귀 |
| AC-12 | Step 7 | 키보드 수동 + accessibility 테스트 |
| AC-13 | Step 8 | `npm test` 전체 |
| AC-14 | Step 8 | lint/typecheck/build + Playwright 콘솔 0 |

## 5. 리스크 · 파급

| 리스크 | 가능성 | 영향 | 완화 | 담당 Step |
| :--- | :--- | :--- | :--- | :--- |
| `INT-20261204-191151` 미완료/지연 | 높음 | 높음 | 구현 착수 차단(문서 게이트만 개방), 선행 완료 후 재개 | 전체 |
| 저장 스키마·마이그레이션 | 중간 | 중간 | `version:1` 고정, 손상/불일치 새 진행, 도서관별 분리 | Step 1 |
| 합성 데이터 부족·불일치 | 중간 | 중간 | 라운드 축소·스킵, seeded RNG, 중복 ISBN 제거 | Step 3·5 |
| 범위 과다(1·2차) | 높음 | 중간 | 1차/2차 릴리스 분리 | Step 5·6 |
| 밸런스(페이즈·평판·예산) | 중간 | 중간 | 초안 상수 + 플레이테스트 2회 조정 | Step 8 |
| 기존 테스트 회귀 | 중간 | 높음 | optional 필드만 추가, 기존 시그니처 유지 | Step 7·8 |
| 프라이버시 | 낮음 | 중간 | PII 0, 가상 이름만, 로컬 전용 | Step 1 |
| 접근성 | 중간 | 중간 | 키보드 우선·포커스 트랩·Esc·대비 | Step 7 |

- **Blast radius(변경 파일)**:
  - 수정: `src/systems/dayCycleSystem.ts`, `src/systems/complaintSystem.ts`, `src/stages/DayPlayStage.ts`, `src/stages/DaySummaryStage.ts`, `src/ui/HudOverlay.ts`, `src/ui/styles.css`, `src/state/gameSession.ts`, `src/main.ts`, `src/types/game.ts`, `src/assets/assetRegistry.ts`, `src/entities/PatronNpc.ts`, `tests/*`.
  - 신규: `src/systems/dayPhase.ts`, `src/systems/progressStore.ts`, `src/tasks/returnTask.ts`, `src/tasks/holdTask.ts`, `src/tasks/overdueTask.ts`(2차), `src/tasks/shelfReadingTask.ts`(2차), `src/data/regulars.ts`, `src/ui/ReturnCartModal.ts`, `src/ui/HoldShelfModal.ts`, `tests/dayPhase.test.ts`, `tests/progressStore.test.ts`, `tests/returnTask.test.ts`, `tests/holdTask.test.ts`, `tests/regulars.test.ts`.
- **하위 호환**: `DayConfig`/`DayState`/`DaySummary`/`GameSession`은 optional 필드 추가만, `TaskKind` 기존 3종 유지(신규 업무는 별도 유니온), 기존 99테스트 회귀 0.
- **프라이버시**: 로컬 저장만, PII·계정·시크릿 0건.
- **일정**: 1차 2주 + 2차 1주(총 2~3주 가정), 선행 intent 완료 시점에 따라 이동.
- **의존성**: `INT-20261204-191151` 완료가 착수 전제.
- **line drift 보정**: intent 참조 7건 line drift → 2026-12-04 19:16:34 재포맷 기준 실측 행으로 보정(spec §3·§9 참조).

## 6. 실행 흐름

```mermaid
flowchart TD
  A[Day 시작] --> B[저장된 진행 로드]
  B --> C[개관 준비 페이즈]
  C --> D[반납함 정리와 민원 응대]
  D --> E{페이즈 종료}
  E -- 아니오 --> D
  E -- 예 --> F[피크 페이즈]
  F --> G[예약도서 매칭과 민원 응대]
  G --> H{페이즈 종료}
  H -- 아니오 --> G
  H -- 예 --> I[마감 페이즈]
  I --> J[반납 정리와 마무리 업무]
  J --> K[Day 결산]
  K --> L[평판과 예산 반영]
  L --> M[진행 저장]
  M --> N{통과}
  N -- 예 --> O[다음 Day]
  N -- 아니오 --> P[같은 Day 재도전]
  O --> A
  P --> A
```
