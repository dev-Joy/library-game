# Result: HUD·패널 정보구조·비주얼 리디자인 (4코너 HUD)
- Intent: [INT-20261205-002020](intent.md) | 완료일: 2026-12-05 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- HUD를 4코너 분산형(중앙 타이머 링·좌상 도서관/Day·우상 만족도 임계·좌하 대기열 초상 칩·우하 자원)으로 재편하고, 활동별 패널 그릇(카트 하단 시트/서가 우측/민원 하단+초상/결산 보고서+도장)을 분화했다.
- `uiV2` 플래그(기본 on)와 `?uiV2=0` 롤백으로 기존 레이아웃과 공존하며, 게임 규칙·데이터 계약 변경은 0건이다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `src/ui/HudOverlay.ts` | 수정 | 4코너 DOM·타이머 링·대기열 초상 칩·임계 클래스·Day 전환 모션 |
| `src/ui/styles.css` | 수정 | 디자인 토큰·4코너 HUD·패널 그릇·초상·모션 규칙 추가(+475행) |
| `src/ui/ComplaintModal.ts` | 수정 | 하단 대화 패널 + 발화자 초상 |
| `src/ui/ReturnCartModal.ts` | 수정 | 하단 시트(`panel-cart`) |
| `src/ui/HoldShelfModal.ts` | 수정 | 우측 패널(`panel-shelf`) |
| `src/ui/TaskModal.ts` | 수정 | `data-task` 기반 활동 액센트 |
| `src/stages/DaySummaryStage.ts` | 수정 | 보고서형 결산 + 통과/재도전 도장 |
| `src/stages/DayPlayStage.ts` | 수정 | `queuePatrons` 전달 1줄 |
| `src/services/featureFlags.ts` | 수정 | `uiV2` 플래그 추가 |
| `src/main.ts` | 수정 | `HudMountOptions.variant` 분기 |
| `docs/intent/.../spec.md`·`plan.md` | 수정 | 명세·계획(심볼 인용 규약·코드 기준 스냅샷) |
| `package.json`·`CHANGELOG.md`·`VERSION_HISTORY.md` | 수정 | 버전 0.1.6 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 설계 명세(코드 충돌 8건 사전 해소) |
| 정적 분석·린트 | Pass | `npm run check` exit 0(oxlint 경고 5건 전부 기존 라인: `src/systems/progressStore.ts`, `src/main.ts`, `src/stages/DayPlayStage.ts`, `server/data4libraryProxy.ts`) |
| 단위·통합 테스트 | Pass | `npm test` exit 0, `Test Files 22 passed (22)` / `Tests 217 passed (217)` |
| 빌드 | Pass | `npm run build` exit 0(54 modules, css 23.92 kB, js 137.30 kB) |
| 브라우저 검증(ego-browser 1280×720) | Pass | 4코너 겹침 0·중앙 가시 72.5%, 링 `strokeDashoffset` 단조 증가, 만족도 62/55/25%→없음/`is-warn`/`is-danger`, 칩 0/3/4, 패널 폭 760·720·760·680·520, 초상 10색 일치·`<img>` 0, `?uiV2=0` 복귀, 키보드 5단계, reduced-motion `1e-06s`, 콘솔 error 0 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음 / Pass | 앱 저장소·배포 자산 경로 변경 0 / 수정 파일 UTF-8 No BOM·CR 0 |
| 정합성 게이트 | `필수(하드) / 근거: ① Tier 3(UI 다파일 구조 변경) / 방식: 2-pass + 재판정 1회 / 미검증: 해당 없음` | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1차 PASS_WITH_NOTES → 2차 반증 FAIL(AC-1 `--type-lg`) → 수정 후 재판정 PASS_WITH_NOTES |

## 잔여 리스크 및 후속
- 후속 intent 후보: (해당 사항 없음) — 2.5D 월드는 `INT-20261204-225053` 담당
- 알려진 제약: 초상 이니셜 대비 `expert` 4.45:1·`arrogant` 4.01:1(비텍스트 3:1 충족) / 25자 장문 도서관명 합성 시 중앙 가시 58.4%(실데이터 68.7%) / 롤백: 런타임 `?uiV2=0` 또는 localStorage `library-game.flags.v1` `uiV2:false`, 코드 `git revert e3e1168`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미운영(디렉터리 부재)으로 미기록 · 커밋: `e3e1168`
