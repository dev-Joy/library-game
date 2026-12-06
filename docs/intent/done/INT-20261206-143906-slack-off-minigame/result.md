# Result: 사서의 몰래 딴짓 — 관장 순찰 회피 미니게임
- Intent: [INT-20261206-143906](intent.md) | 완료일: 2026-12-06 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 하루 중 1회 발생하는 인월드 이벤트(도넛 줍기 + 관장 순찰 회피)를 순수 규칙 모듈(`src/minigames/slackOff.ts`)·관장 NPC(`src/entities/PatrolNpc.ts`)·Stage 트리거·HUD·결산 보상으로 구현했다.
- 감지 시 추격, 접촉 시 만족도 소폭 감소 후 이벤트만 종료(하루 계속), 무접촉 종료 시 평판·예산 보너스를 결산에서 1회만 반영한다.
- `minigame` 플래그 기본 off로 기존 업무 루프와 공존하며, 플래그 off에서 `slack_off_*` 텔레메트리·HUD·이벤트 발생은 0건이다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `src/minigames/slackOff.ts` | 신규 | 순수 규칙 403줄 — 발생 판정·라운드 생성·감지(시야/근접)·간식 획득·tick·점수 |
| `src/entities/PatrolNpc.ts` | 신규 | 관장 순찰 NPC(경계 상태 `calm`/`suspicious`/`chasing` 표시·pose·dispose) |
| `tests/slackOff.test.ts` | 신규 | 순수 규칙 단위 테스트 6개 describe(시드 PRNG) |
| `src/stages/DayPlayStage.ts` | 수정 | 이벤트 트리거 가드·감지/추격 루프·간식 스폰/수거·HUD 전달·결산 보너스 전달·`endDay`/`onDestroyEvent` 정리 |
| `src/ui/HudOverlay.ts` | 수정 | `slackOff` 선택 prop + `hud-slackoff` 카드(남은 시간·획득 수·경계 문구, 기본 hidden) |
| `src/ui/styles.css` | 수정 | `hud-slackoff` 카드·`is-suspicious`/`is-chasing` 경계 스타일(+42행) |
| `src/types/game.ts` | 수정 | `SlackOffHudState`·`DaySummary.bonusReputation`/`bonusBudget`(선택)·`TelemetryEventType` 2종 추가 |
| `src/systems/balance.ts` | 수정 | `SLACK_OFF_*` 초안 상수 18종(지속 45초·시야 220/40°·추격 200·보상 1/2·페널티 2) |
| `src/systems/progressStore.ts` | 수정 | `metaDeltasOf`에서 보너스 가산(`?? 0`) — 기존 평판·예산 계산 경로 유지 |
| `src/services/featureFlags.ts` | 수정 | `minigame` 플래그 추가(기본 `false`) |
| `src/assets/assetRegistry.ts` | 수정 | `patrol`·`snack` AssetKey + 절차 도형 페인터(시트 레이아웃 미확장) |
| `tests/progressStore.test.ts` | 수정 | 보너스 가산·멱등 재적용·평판 상한 클램프 테스트 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계 명세(`plan.md` §1~§6, 공개 시그니처·상수·AC-01~12 매핑) |
| 정적 분석·린트 | Pass | `npm run check` exit 0(`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `npm test` exit 0, `Test Files 23 passed (23)` / `Tests 232 passed (232)` |
| 빌드 | Pass | `npm run build` exit 0 |
| 브라우저 검증(ego-browser 1280×720) | Pass | `?minigame=1` 3런 콘솔 error 0 — 이벤트 1회 발생, 실패 런 만족도 100→98·Day 계속 진행, 결산 평판·예산 delta(-4/+32) 1회만 반영, `?minigame=0`에서 `slack_off_*` 0건 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음 | 앱 저장소 단독·배포 자산 경로(`src/prompts`·`scripts`·`config`) 변경 0건 |
| 정합성 게이트 | `조건부-실행 / 근거: Tier 2·저위험 3조건 중 ① 미충족(변경 파일 12개·다중 모듈) / 방식: 1-pass / 미검증: 해당 없음` | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1-pass 판정 — FR-01~14·AC-01~12 전량 충족·컨벤션 위반 0, 노트는 문서 문구·경로 표기 한정(비차단) |

## 설계 드리프트
| # | 드리프트 | 성격 |
| :--- | :--- | :--- |
| D1 | `src/types/game.ts`에 `SlackOffHudState`·`DaySummary.bonusReputation`/`bonusBudget` **선택 필드** 추가 | 순수 추가(기존 호출부 무영향) |
| D2 | `TelemetryEventType`에 `slack_off_start`·`slack_off_end` 유니온 추가 | 순수 추가 |
| D3 | `src/systems/balance.ts`에 `SLACK_OFF_*` 상수군 추가 — 기존 상수 값·시그니처 무변경 | 순수 추가 |
| D4 | `metaDeltasOf`가 보너스를 `?? 0` 기본값으로 가산 — 기존 평판·예산 계산식·클램프 경로 유지 | 순수 추가(하위 호환) |
| D5 | `assetRegistry`에 `patrol`·`snack` 키와 코드 도형 페인터 추가 — 아틀라스 시트 레이아웃·`spriteFrames.ts` 미변경 | 순수 추가 |
| D6 | `HudOverlay`에 선택 prop `slackOff`와 기본 hidden 카드 추가 — 기존 4코너 HUD 구성 무변경 | 순수 추가 |
| D7 | `featureFlags`에 `minigame` 추가(기본 `false`) — 기존 플래그 기본값 무변경 | 순수 추가 |
| D8 | `DayPlayStage`에 이벤트 블록·가드 predicate 추가 — `spawnPatron`/`tickPatronPatience`만 보류, Day 타이머·만족도·데이터 계약 무변경 | 순수 추가(계약 보존) |
| D9 | 규칙·NPC·테스트를 신규 파일 3개로 분리 — 기존 모듈 공개 API 변경 0 | 순수 추가 |

- **브레이킹 체인지 0건**: 기존 공개 시그니처·데이터 계약·필수 필드 변경 없음(전부 선택 필드·신규 모듈·신규 키).

## 잔여 리스크 및 후속
- 후속 intent 후보: (해당 사항 없음) — 수치 보정은 플레이테스트 후 별도 판단
- 알려진 제약: ① 선행 intent(`INT-20261204-225053`) dirty 미커밋 변경분(`src/assets/spriteFrames.ts`·`spritePainter.ts`·`src/entities/LibrarianAvatar.ts`·`tests/spriteFrames.test.ts`)이 워킹트리에 혼재해 본 intent 변경분만 분리 커밋해야 함 ② AC-08(이벤트 중 `spawnPatron`·`tickPatronPatience` 호출 0건)은 정적 검토·수동 로그로만 증명(자동 회귀 테스트 없음) ③ 밸런스 수치(45초·시야 220/40°·추격 200·페널티 2)는 초안으로 플레이테스트 미검증
- 롤백: 런타임 `?minigame=0` 또는 localStorage `library-game.flags.v1` `minigame:false`(코드 되돌림 없이 비활성), 코드 `git revert <커밋>`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미운영(디렉터리 부재)으로 미기록 · 커밋/PR: - (미확정)
