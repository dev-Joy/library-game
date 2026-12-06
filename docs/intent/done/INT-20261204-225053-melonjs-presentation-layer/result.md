# Result: melonJS 2.5D 사선 시점·연출·표현 계층 고도화
- Intent: [INT-20261204-225053](intent.md) | 완료일: 2026-12-06 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 2.5D 표현 계층(카메라 리그·월드 FX·스프라이트/프레임·인월드 스킨·분위기)을 구현하고 플래그 4종 롤백(`camera`·`sprites`·`juice`·`iso`)을 검증했다.
- 갭 보정: juice off 시 DOM JuiceLayer 유지, 라벨 스킨 상시화, pickup/work 전용 프레임, 매니페스트 런타임 검증, 가구 iso 압출 도달.
- `check`·`test`(22파일/218케이스)·`build` exit 0, WebGPU·WebGL2·Canvas 콘솔 0, 30초 FPS 120(회귀 없음).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `src/render/CameraRig.ts` | 신규 | 데드존 팔로우·포커스 줌·셰이크·페이드·리셋 |
| `src/render/WorldFx.ts` | 신규 | Tween 플로팅 텍스트·파티클·오브젝트 모션 + 고정 풀 |
| `src/render/projection.ts` | 신규 | y-깊이·압출/그림자 오프셋 순수 함수 |
| `src/render/{assetLoader,atmosphere,motion,uiSkin}.ts` | 신규 | 프리로드 래퍼·페이즈 색온도·reduced-motion·9-slice 라벨 |
| `src/assets/{manifest,spriteFrames,spritePainter}.ts` | 신규 | CC0 매니페스트·프레임 인덱스·아틀라스 페인터/폴백 |
| `src/stages/DayPlayStage.ts` | 수정 | 카메라·FX·스프라이트·라벨·분위기 연결, 가구 iso 압출 옵션 |
| `src/stages/DaySummaryStage.ts` | 수정 | Day 전환 페이드 |
| `src/entities/{LibrarianAvatar,PatronNpc,BookshelfZone}.ts` | 수정 | motion/facing/frame 전달, pickup/work 액션, NPC 접근 모션 |
| `src/main.ts` | 수정 | 스프라이트 페인터 설치(실패 허용) |
| `src/services/featureFlags.ts` | 수정 | `camera`·`sprites`·`iso` 추가 |
| `vite.config.ts` | 수정 | melonjs `manualChunks` 분리 |
| `tests/{featureFlags,manifest,projection,spriteFrames}.test.ts` | 신규/수정 | 순수 로직 단위 테스트 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 교차 검증·FR/AC 갭 감사(코드 수정 4건·문서/검증 4건 도출) |
| 정적 분석·린트 | Pass | `npm run check` → exit 0 (tsc 0, oxlint 경고만, oxfmt 82파일 통과) |
| 단위·통합 테스트 | Pass | `npm test` → exit 0, 22 files / 218 tests (기존 185 + 신규 33) |
| 빌드 | Pass | `npm run build` → exit 0, JS 138,730 B + `melonjs` 999,595 B + CSS 23,928 B, 경고 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Aside/Playwright, dev 5174. 기본·플래그 4종·reduced-motion 각각 콘솔 error 0, canvas 1, HUD DOM 53. `?juice=0` `.juice-layer` DOM 1(폴백 유지). 카메라 팔로우 이동 전/후 스크린샷으로 팬 확인 |
| 백엔드 | Pass | WebGPU(기본)·WebGL2(`navigator.gpu` 제거)·Canvas(webgl/webgl2 차단) 3종 정상 렌더·콘솔 0 |
| FPS | Pass | before 프록시(플래그 4종 off·WebGL2) 30초 115.0fps / after(WebGPU) 30초 120.0fps, 50ms 초과 0 |
| reduced-motion | Pass | `[presentation] camera=off … juice=off (reduced-motion)`, 셰이크/페이드/모션 조기 반환 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음 | 로컬 웹 앱, 배포 스크립트 없음. 변경 8파일 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3(다중 모듈·렌더 파이프라인·브라우저 검증) / 방식: 2-pass + 재판정 1회 / 미검증: 해당 없음 | 1차 FAIL(가구 압출·증거·문서) → 수정 → 2차 FAIL(기준선 FPS·INDEX/result.md) → 보완 → 재판정 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1차 FAIL(가구 압출·증거·문서) → 수정 → 2차 FAIL(기준선 FPS·INDEX/result.md) → 보완 → 재판정에서 남은 FPS 수치 드리프트(113→120.0) 정정 완료. NOTE: `iso=0`에서도 라벨 패널 상시 표시(AC-4 의도), before/after 백엔드 상이, 브라우저 원시 로그는 본 문서 수치로 대체 |

## 잔여 리스크 및 후속
- 후속 intent 후보: 실제 shear/원근 투영(히트 좌표 동시 변환), 타일맵·경로탐색.
- 알려진 제약: FPS before는 플래그 off 프록시(WebGL2)로 측정해 after(WebGPU)와 백엔드가 다르다. `active/`의 INT-20261204-191151·191152 문서 상태는 별도 후속.
- 롤백: `?camera=0`·`?sprites=0`·`?juice=0`·`?iso=0` 또는 `git checkout -- 변경파일`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미운영으로 미기록 · 커밋/PR: `f2bb3b4`(구현) + 갭 수정(미커밋)
