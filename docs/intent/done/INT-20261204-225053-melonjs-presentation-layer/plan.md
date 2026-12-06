# Plan: melonJS 2.5D 사선 시점·연출·표현 계층 고도화
- Intent: [INT-20261204-225053](intent.md) | Tier: 3 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-06T14:33:21+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **판정: Tier 3 (Strict) — 잠정, `zAgent-code-planner` 교차 검증 대상.**
- **근거**:
  - 다중 모듈: `src/main.ts`·`src/stages/*`·`src/entities/*`·`src/assets/*`·`src/ui/*`·`src/services/*`·`vite.config.ts` + 신규 `src/render/*`·`src/assets/*` 모듈이 동시에 변경된다.
  - 렌더링 파이프라인 변경: `Camera2d` 뷰포트 도입, 2.5D 사선 투영·깊이 정렬, `loader.preload`, `TextureAtlas`/`Sprite`/`FrameAnimation`, `ParticleEmitter`/`Tween`, `NineSliceSprite` — 런타임 렌더 경로 자체가 바뀐다.
  - 브라우저 검증 필수: F-E 렌더 결과·포인터 히트·reduced-motion·플래그 롤백·AUTO 렌더러 차이는 단위 테스트로 검증 불가(현 테스트 env `node`, DOM 테스트 0건).
  - 전역 영향: `FeatureFlag` 유니온 확장은 모든 `isEnabled` 호출부에 영향, `AssetPainter` 옵션 확장은 엔티티 3종 draw 경로에 영향.
  - 성능 목표(60fps)·번들 측정·접근성 회귀가 완료 조건에 포함된다.
- **상향/하향 여지**: `zAgent-code-planner`가 실제 diff를 보고 모듈 수·계약 파급을 재산정한다. 다만 본 계획은 Tier 3 전제(전수 검증 + 정합성 2-pass)로 작성한다.
- **설계 생략 불가**: Tier 1 Fast-path 미적용.

## 2. 실행 순서 (Steps)

> 공통 규칙: 각 Step은 원자적이며, 실패 시 해당 Step만 되돌린다(롤백 = 해당 Step 변경 파일 `git checkout -- 변경파일` 또는 신규 파일 삭제). 플래그 기본값은 Step 완료 시점까지 기존 동작을 보존한다.

### Step 0 — 프리플라이트(착수 차단 해제)
- active `INT-20261204-191151-core-loop-redesign` 완료 확인(`docs/intent/active/` 비움 또는 `done/` 이동 확인). 미완료면 **착수 중단**.
  - **블로커 면제(2026-12-06, 사용자 승인)**: `INT-20261204-191151`·`INT-20261204-191152`는 코드가 이미 머지(`27003ed`·`67c5f67`)되어 동일 Stage/엔티티 파일 충돌 위험이 해소됐다. 두 intent의 문서 상태 전이는 별도 후속으로 두고 본 intent 착수 블로커를 면제한다. 잔여 리스크: 두 intent가 `active/`로 남아 INDEX 태스크 집계가 실제 구현과 다르게 보인다.
- dirty 트리(수정 10개 파일, HEAD `27003ed`)에서 spec §3의 `경로:라인` **±0행 재확인**. 드리프트 시 spec 정정 후 진행(코드 수정 0건 상태에서).
- 기준선 측정: 환경(macOS, Node 22.22.0, 포트 5173)에서 `npm run check`, `npm test`(18파일/185케이스), `npm run build` → `dist/assets/index-UAMGGkqU.js` 1,106,215 B, CSS 17,088 B, 콘솔 에러 0 기록.
- **검증**: 위 4개 종료 코드 0 + 기준선 수치 기록. **롤백**: 없음(읽기/측정만).

### Step 1 — 플래그 + 에셋 매니페스트 + 로더 + 크레딧
- `src/services/featureFlags.ts:5`에 `"camera"`·`"sprites"`·`"iso"` 추가, `:9-14` DEFAULTS `true` 등록(키·파서 불변).
- 신규 `src/assets/manifest.ts`: `AssetManifestEntry { name, type, src, license, source }`, CC0/무료 에셋만 등록.
- 신규 `src/render/assetLoader.ts`: `loader.preload` 래퍼, 실패를 수집해 반환(throw 금지).
- `src/assets/CREDITS.md`(또는 매니페스트 주석)에 출처·라이선스 기록.
- **검증**: `npm run check` 0, 매니페스트 순수 로직 단위 테스트(중복 name·필수 필드), 플래그 테스트(`?camera=0` 파싱). **롤백**: 신규 파일 삭제 + `featureFlags.ts` 원복.

### Step 1B — 2.5D 사선 시점·깊이 정렬
- 신규 `src/render/projection.ts`: `toScreen(worldX, worldY)`·`depthOf(y, height)`·`extrudeOffset` 순수 함수. 클릭·드롭 히트 판정은 기존 2D 좌표를 그대로 사용해 시각/판정 어긋남을 차단한다.
- `src/stages/DayPlayStage.ts:375-474` `buildScene`과 `src/assets/assetRegistry.ts:353-376` `paintAsset`에 사선 배치·y 깊이 정렬·높이 압출·접지 그림자를 적용한다. `iso` 플래그 off면 기존 정면 배치로 복귀.
- **검증**: 투영·정렬 순수 로직 단위 테스트, 앞/뒤 겹침과 히트 판정 일치, `?iso=0` 복귀, 콘솔 0. **롤백**: `?iso=0` + 신규 파일 삭제 + draw 분기 원복.

### Step 2 — Camera2d 연출 리그
- 신규 `src/render/CameraRig.ts`(spec §6 초안 인터페이스). `stage.cameras.get("default")` 부착, `follow`+`setDeadzone`, `focus` 줌, `shake`, `fadeOut/fadeIn`, `setBounds`, `reset`.
- **전제 검증**: 월드 1280×720 = 뷰포트 1280×720이므로 기본 zoom 1.0이면 follow는 no-op. 기본 배율 > 1(1.15~1.35)을 적용하거나, 히트 판정 회귀 시 줌을 끄고 셰이크/페이드 전용으로 축소.
- `src/main.ts:36-44` 부트스트랩과 `src/stages/DayPlayStage.ts:210-269/271-325/327-373` 수명주기에 연결. `camera` off면 미생성.
- `src/stages/DaySummaryStage.ts:121` 전환에 페이드 연결(DOM 오버레이 유지, 레이스 가드).
- **검증**: 수동 — 팔로우/포커스/셰이크/페이드 각 1회, 포인터 히트 정확도, 스테이지 재진입 잔상 0, 콘솔 0. **롤백**: `?camera=0` + 신규 파일 삭제.

### Step 3 — 월드 FX + 풀링 + reduced-motion
- 신규 `src/render/WorldFx.ts`: `Tween` 기반 플로팅 텍스트, `ParticleEmitter` 버스트, 고정 크기 풀, `update(dt)` 구동.
- `src/stages/DayPlayStage.ts:1026-1054/1288-1291` 결과 지점에 월드 좌표 FX 연결. `juice` off면 미생성.
- `src/ui/JuiceLayer.ts`는 reduced-motion 폴백으로 축소(시그니처 유지). `prefers-reduced-motion` 시 이동/버스트 억제.
- **검증**: FX가 오브젝트 위치에서 발생, 풀 고갈 시 신규 할당 0, reduced-motion 즉시 반영, `?juice=0` 0건. **롤백**: `?juice=0` + 신규 파일 삭제.

### Step 4 — 스프라이트 페인터/애니메이션 + 폴백
- 신규 `src/assets/spritePainter.ts`: `AssetPainter` 구현(아틀라스 `Sprite`/`FrameAnimation` → `paint`), `AssetPaintOptions`의 `frame/facing/motion` 소비.
- `src/assets/assetRegistry.ts:35-38` 옵션 확장(기존 필드 유지), `:353` `setAssetPainter`로 교체, 실패/off 시 `createPrototypePainter()` 폴백.
- 엔티티 3종(`LibrarianAvatar.ts:50-80`, `PatronNpc.ts:69-125`, `BookshelfZone.ts:46-66`)에 motion/facing 상태 전달.
- **검증**: 사서 걷기·NPC 대기/초조·책 픽업 프레임 재생, `?sprites=0`/로드 실패 폴백 시각 회귀 0, 콘솔 0. **롤백**: `?sprites=0` + 신규 파일 삭제 + `assetRegistry` 원복.

### Step 4B — 오브젝트 모션·시간대 조명
- 책 집기 아크·서가 삽입·운반 흔들림·NPC 접근/이탈을 `Tween`으로 처리한다(Step 4의 프레임 애니메이션과 역할 분리). reduced motion이면 최종 상태로 즉시 전환.
- Day 페이즈(`src/systems/dayPhase.ts`)에 따라 배경 색온도·비네트·그림자 강도를 바꾸고, 저사양/Canvas 폴백에서는 색온도만 적용한다.
- **검증**: 모션 1회 재생·중첩 0, reduced-motion 즉시 완료, 페이즈별 색온도 차이 확인. **롤백**: `?iso=0` 또는 모션 상수 원복.

### Step 5 — 인월드 9-slice/폰트
- 서가/스테이션 라벨·힌트 텍스트에 `NineSliceSprite`(런타임 `HTMLCanvasElement` 텍스처 허용)와 엔진 `Text`(BMFont 없을 때) 적용. HUD·모달·결산 DOM 불변.
- **검증**: 인월드 라벨 스킨 적용 + DOM HUD/모달/결산 노드 유지 확인, 콘솔 0. **롤백**: 변경 draw 분기 원복.

### Step 6 — 성능(manualChunks/측정)
- 파티클/텍스트 풀 상한 확정, 아틀라스 1회 로드 확인.
- `npm run build` 측정 후 필요 시 `vite.config.ts:9-11`에 `manualChunks`(melonjs 분리). `chunkSizeWarningLimit` 경고 0 확인.
- **검증**: before/after 번들 크기·FPS 30초 표본 기록, 60fps 목표 무회귀. **롤백**: `manualChunks` 제거.

### Step 7 — Tier 3 검증 + 정합성 2-pass
- `npm run check` → `npm test` → `npm run build` 순 실행, 브라우저 콘솔 0건, reduced-motion·플래그 4종 롤백, FPS/번들 before-after, WebGL2·Canvas 2백엔드.
- `zAgent-conformance-reviewer` **2-pass**(1차 순방향 → 2차 반증 전용, 1차 리포트 입력 배제). `PASS`/`PASS_WITH_NOTES`(비차단 근거 1줄)만 완료.
- **롤백**: 실패 결함은 Step 단위로 회귀, 3회 루프 소진 시 중단·진단 리포트.

## 3. Intent 태스크 매핑

| Intent 태스크 | 매핑 Step | 산출물 | 완료 판정 |
| :--- | :--- | :--- | :--- |
| T-01 [P1] Camera2d 연출 리그 + `camera` 플래그 | Step 1(플래그)·Step 2 | `CameraRig.ts`, `main.ts`, `DayPlayStage.ts`, `DaySummaryStage.ts` | AC-1·AC-10 |
| T-02 [P1] 엔진 주스(Tween/Particle/플로팅) + JuiceLayer 폴백 | Step 1(플래그)·Step 3 | `WorldFx.ts`, `DayPlayStage.ts`, `JuiceLayer.ts` | AC-2·AC-5 |
| T-03 [P1] 스프라이트 아틀라스/프레임 애니메이션 + 도형 폴백 | Step 1(매니페스트/로더)·Step 4 | `manifest.ts`, `assetLoader.ts`, `spritePainter.ts`, `assetRegistry.ts`, 엔티티 3종 | AC-3·AC-11 |
| T-04 [P2] 9-slice·폰트 인월드 라벨/패널 | Step 4(옵션)·Step 5 | 라벨 draw 경로, `Text`/`NineSliceSprite` | AC-4 |
| T-05 [P2] 성능(풀링·아틀라스·manualChunks·측정) | Step 3(풀)·Step 6 | `WorldFx` 풀, `vite.config.ts`, 측정 기록 | AC-8·AC-9 |
| T-06 [P2] 검증(check/test/build·콘솔 0·reduced-motion·플래그·before/after) | Step 0(기준선)·Step 7 | 검증 로그·스크린샷 | AC-6·AC-7·AC-8·AC-9·AC-12 |
| T-07 [P1] 2.5D 사선 시점·깊이 정렬 | Step 1B | `projection.ts`, `DayPlayStage.ts`, `assetRegistry.ts` | AC-13 |
| T-08 [P1] 오브젝트 모션(집기/삽입/접근) | Step 4B | 모션 경로, `Tween` 설정 | AC-14 |
| T-09 [P2] 시간대 조명(페이즈 색온도·비네트) | Step 4B | 배경/그림자 색상 경로 | AC-14 |

- 모든 태스크는 Step 0 완료(active intent 종료 + 기준선) 후에만 착수한다.

## 4. 검증 계획 (DoD)

**DoD(전 항목 충족 시 완료)**

1. `npm run check` 종료 코드 0(strict TS·lint·format).
2. `npm test` 종료 코드 0 — 기존 18파일/185케이스 유지 + 신규 순수 로직 테스트 통과.
3. `npm run build` 종료 코드 0, `chunkSizeWarningLimit` 경고 0, 번들 before(1,106,215 B)/after 기록.
   - 실측(2026-12-06): JS after 1,138,325 B(`index-CB4aPvh0.js` 138,730 B + `melonjs-CHIYL-D7.js` 999,595 B) = **+32,110 B(+2.90%)**, CSS after 23,928 B = **+6,840 B**. 최대 청크 999,595 B < `chunkSizeWarningLimit` 1,200,000 B, 경고 0.
4. 브라우저 콘솔 에러 0건, WebGL2·Canvas 최소 2백엔드에서 정상 렌더.
5. `prefers-reduced-motion: reduce`에서 셰이크/페이드/파티클 이동 0, 결과 표시 유지.
6. 플래그 롤백 4종(`?camera=0`·`?sprites=0`·`?juice=0`·`?iso=0`) 각각 해당 계층만 비활성.
7. FPS 30초 표본 before/after 무회귀(60fps 목표).
   - 실측(2026-12-06, macOS·Chromium·120Hz): **before 프록시**(`?camera=0&sprites=0&juice=0&iso=0`, WebGL2, 30초 표본) 평균 **115.0 fps**, **after**(표현 계층 on, WebGPU, 30초 표본) 평균 **120.0 fps**(50ms 초과 프레임 0). 60fps 목표·무회귀 충족. ※ before는 플래그 4종 off 프록시이며 백엔드가 달라 절대 비교가 아닌 회귀 없음 판정 근거로 사용.
8. HUD·모달·결산 DOM 유지, 매니페스트 전 항목 `license`·`source` 기재.
9. `zAgent-conformance-reviewer` 2-pass `PASS` 또는 `PASS_WITH_NOTES`(비차단 근거 1줄).
10. `iso` on에서 3/4 사선·y 깊이 정렬·압출·그림자가 적용되고 히트 판정이 시각 위치와 일치, `?iso=0`에서 기존 정면 배치로 복귀.
11. 모션(T-08·T-09)이 reduced motion에서 생략되고 결과 상태는 동일하다.

**정합성 게이트**

- `게이트: 필수(하드) / 근거: ① Tier 3(다중 모듈·렌더링 파이프라인·브라우저 검증 필요) / 방식: 2-pass`

## 5. 리스크 · 파급

- **dirty 트리·라인 드리프트**: 수정 10개 파일(HEAD `27003ed`) 상태에서 모든 `경로:라인`은 스냅샷. Step 0에서 ±0행 재확인 필수.
- **active intent 중첩**: `INT-20261204-191151`와 동일 Stage/엔티티 파일 동시 수정 시 충돌. Step 0가 하드 차단.
- **에셋 라이선싱**: CC0 증빙·출처 누락 시 반입 금지. 라이선스 불명 커밋 리스크 → 매니페스트 필수 필드로 차단.
- **카메라/포인터 정합**: 줌 도입 시 `gameWorldX/Y`(기본 뷰포트 기준)와 히트 판정 어긋남. 실패 시 줌 off 폴백.
- **2.5D 깊이/히트 정합**: 사선 투영으로 그린 위치와 클릭 판정이 어긋날 수 있다. 투영을 순수 모듈로 분리해 테스트하고, 판정은 기존 2D 좌표를 유지한다. 실패 시 압출·그림자만 축소.
- **카메라 no-op 전제**: 월드=뷰포트(1280×720)라 zoom 1.0이면 follow 무의미. 기본 배율 > 1 또는 셰이크/페이드 전용으로 축소.
- **AUTO 렌더러 차이**: WebGPU/WebGL2/Canvas 간 파티클 tint·셰이더 효과 차이. Canvas에서 셰이더 효과 무시 처리.
- **성능 회귀**: 파티클/텍스트 남용 시 프레임 드랍. 풀 상한·아틀라스 재사용 필수.
- **stale intent 사실**: intent.md의 `src/styles.css`·`:35-39`·`:345-347`·`:21`·`:34-36`·`:440-480`·13파일/132건·`index-D4GCPy-S.js`는 실제와 다름(spec §9 정정본 사용).
- **DOM 테스트 부재**: 테스트 env `node`, DOM/렌더 자동 검증 0건 → 순수 로직 분리 테스트 + 브라우저 수동 검증으로 보완.
- **파급**: `FeatureFlag` 유니온 확장은 전 `isEnabled` 호출부, `AssetPaintOptions` 확장은 엔티티 3종 draw 경로에 영향. 두 변경 모두 additive로 유지.

## 6. 실행 흐름

```mermaid
flowchart TD
    A[Step 0 프리플라이트<br/>active intent 완료·라인 재확인·기준선] -->|중단 조건| A0[착수 보류]
    A --> B[Step 1 플래그·매니페스트·로더·크레딧]
    B --> B2[Step 1B 2.5D 사선 시점·깊이 정렬]
    B2 --> C[Step 2 Camera2d 리그·페이드·셰이크]
    C --> D[Step 3 월드 FX·풀링·reduced-motion]
    D --> E[Step 4 스프라이트 페인터·프레임 애니메이션·폴백]
    E --> E2[Step 4B 오브젝트 모션·시간대 조명]
    E2 --> F[Step 5 인월드 9-slice·폰트]
    F --> G[Step 6 성능 manualChunks·FPS/번들 측정]
    G --> H[Step 7 Tier 3 검증<br/>check/test/build·콘솔0·플래그 롤백]
    H --> I{정합성 2-pass}
    I -->|PASS / PASS_WITH_NOTES| J[완료]
    I -->|FAIL| K[Step 회귀·재검증]
    K --> H
    C -.->|?camera=0| C1[기존 고정 뷰]
    D -.->|?juice=0| D1[DOM JuiceLayer만]
    E -.->|?sprites=0 / 로드 실패| E1[코드 도형 페인터]
```
