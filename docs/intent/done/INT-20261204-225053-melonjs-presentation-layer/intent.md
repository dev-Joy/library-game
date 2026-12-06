---
id: INT-20261204-225053
title: melonJS 2.5D 사선 시점·연출·표현 계층 고도화
status: done
priority: P2
created: 2026-12-04
updated: 2026-12-06
updated_at: 2026-12-06T14:33:21+09:00
---

# Intent: melonJS 2.5D 사선 시점·연출·표현 계층 고도화

## 문제 (Problem)

- 현재 melonJS 사용은 `Application`·`Stage`·`Renderable`·`Text`·`input` 최소 표면에 머문다: `src/main.ts:5`, `src/stages/DayPlayStage.ts:6`, 엔티티 3종, `src/assets/assetRegistry.ts:6`.
- 연출은 DOM/CSS와 `setTimeout`에 의존한다: `src/ui/JuiceLayer.ts:38-66`, `src/styles.css:1070,1099,1112`. 엔진 Tween/Camera2d/ParticleEmitter는 0건.
- 그래픽은 절차적 도형(7개 paint 함수)이고 스프라이트 아틀라스/프레임 애니메이션이 없다: `src/assets/assetRegistry.ts:107-335`, `:353-368`, `:345-347`(교체 지점).
- HUD·모달·결산은 전부 DOM이다: `src/ui/HudOverlay.ts:47-112`, `src/ui/TaskModal.ts:84-86`, `src/stages/DaySummaryStage.ts:63-90`.
- 카메라·줌·셰이크가 없고 화면은 고정 1280×720이다: `src/main.ts:35-39`; 이동은 수동 클램프 `src/entities/LibrarianAvatar.ts:43-48`.
- 물리/충돌·타일맵·풀링·코드 분할이 없다: 수동 AABB `src/stages/DayPlayStage.ts:440-480`, 단일 번들 `dist/assets/index-D4GCPy-S.js` 약 1.0MB, `vite.config.ts:9-11`.
- 결과적으로 정답/오답 피드백이 게임 월드와 분리되고, 캐릭터·NPC가 정지 이미지라 살아있는 느낌이 약하며, 화면 스케일과 연출이 따로 논다.
- 시점이 정면 2D 평면이라 공간의 깊이·높이·원근이 없고, 사물과 캐릭터가 모두 같은 크기로 겹쳐 그려져 "3D 같은" 입체감과 움직임이 없다.

## 제안 결과 (Proposed outcome)

- 2.5D 사선(3/4) 시점: 월드 y축을 깊이로 사용하는 투영, y-깊이 정렬, 높이 압출·접지 그림자. 기존 AABB·클릭 판정은 유지한다.
- Camera2d 연출 리그: 데드존 추적, 업무/민원 포커스 줌, 오답 셰이크, Day 전환 페이드.
- 게임 월드 좌표 기반 엔진 주스: Tween + ParticleEmitter + BitmapText 플로팅 피드백(정답/오답/만족도/포인트). DOM JuiceLayer는 접근성 폴백으로 축소.
- 스프라이트 아틀라스/프레임 애니메이션 파이프라인: 사서 걷기, NPC 대기/초조, 책 픽업·반짝임. `setAssetPainter` 교체 지점으로 도입하고 코드 도형 페인터를 폴백으로 유지.
- 9-slice/비트맵 폰트를 인월드 라벨·패널에만 적용하고 HUD·모달·결산은 DOM을 유지한다(전면 엔진 UI 전환은 후속).
- 성능: 파티클·플로팅 텍스트 풀링, 아틀라스, 필요 시 `manualChunks`로 melonjs 분리, before/after FPS·번들 측정.
- melonJS 공식 예제 참조: `platformer`·`hello-world`(카메라/뷰포트), `particle-editor`·`platformer`(파티클), `aseprite`·`texture-packer`·`sprite`(아틀라스/애니메이션), `ui`·`text`·`gradients`(9-slice/폰트/스킨), `shader-effects`·`blend-modes`·`trail`(이펙트), `lights`·`normal-map`(조명, 후속 후보), `tiled-map-loader`·`ldtk-level-loader`(타일맵, 후속 후보), `benchmark`(성능).

## 영향 사용자 및 시스템 (Affected users and systems)

- 사용자: 사서 업무를 체험하는 데스크톱 웹 브라우저 플레이어.
- 시스템: `src/main.ts`(Application·뷰포트), `src/stages/DayPlayStage.ts`(연출·카메라), `src/stages/DaySummaryStage.ts`(전환), `src/entities/LibrarianAvatar.ts`·`BookshelfZone.ts`·`PatronNpc.ts`(스프라이트/애니메이션), `src/assets/assetRegistry.ts`(페인터 교체 지점), `src/ui/JuiceLayer.ts`(폴백 축소), `src/services/featureFlags.ts`(롤백 플래그), `src/services/audio.ts`(유지), `vite.config.ts`(분할), `tests/*`(렌더/플래그 순수 로직).

## 제약 (Constraints)

- melonJS 20.18.0 + Vite 8 + TypeScript strict 유지, 신규 의존성 최소화.
- 스프라이트/폰트/사운드는 CC0/무료 라이선스만 사용하고 출처를 기록한다.
- `src/services/featureFlags.ts:9-14`의 `spatial`·`audio`·`telemetry`·`juice` 플래그 방식으로 신규 연출도 롤백 가능해야 한다.
- `prefers-reduced-motion`을 존중한다(`src/ui/JuiceLayer.ts:3`, `src/styles.css:1157`).
- 기존 정보나루 프록시(`server/*`)·KDC 10대분류·10 이용자 유형·13 민원 데이터 계약을 깨지 않는다.
- HUD·모달·결산은 DOM을 유지하고 1차에는 인월드 라벨·패널에만 엔진 9-slice/비트맵 폰트를 적용한다(전면 엔진 UI 전환은 범위 밖).
- 물리 엔진·진짜 3D/WebGPU·비디오·게임패드는 범위 밖이며, 2.5D(사선 시점·y 깊이 정렬·높이 압출·그림자)는 범위에 포함한다. 모바일·터치도 범위 밖.
- 기존 Web Audio 서비스(`src/services/audio.ts:42-100`)는 유지하고 melonJS Sound로 교체하지 않는다.
- `.env`의 `DATA4LIBRARY_API_KEY` 등 시크릿을 코드·로그·커밋·표준출력에 노출하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)

- 원 요구 (2026-12-04): "https://melonjs.github.io/melonJS/examples/ 참고해서 더 보완할 방법이 없을까?" (출처: 대화 요청 2026-12-04)
- 원 요구 (2026-12-05): "3d 같은게 좋지않나? 내생각엔 그래 / 좀 움직임이 있고 이래야 재밋지" → 진짜 3D 대신 2.5D 사선 시점으로 확정 (출처: 대화 요청 2026-12-05)
- D-01: 이번 intent는 게임 규칙·콘텐츠가 아니라 표현 계층(카메라·이펙트·스프라이트·UI 스킨)만 다룬다 — 근거: active 코어 루프(INT-20261204-191151)·planned 하루 리듬(INT-20261204-191152)과 변경 충돌 방지 / 폐기 대안: 게임플레이 개선과 혼합.
- D-02: 1차 범위는 Camera2d, 엔진 Tween·ParticleEmitter·BitmapText, 스프라이트 아틀라스/프레임 애니메이션, 인월드 라벨·패널 스킨까지로 한다(HUD·모달은 DOM 유지) — 근거: 현재 CSS/DOM 연출·절차적 도형의 체감 개선 폭 대비 구현 비용 / 폐기 대안: 엔진 UI·타일맵까지 동시 도입.
- D-03: `src/assets/assetRegistry.ts:345-347`의 `setAssetPainter` 교체 지점을 유지해 코드 도형 페인터와 CC0 스프라이트 아틀라스 페인터를 플래그로 공존시킨다 — 근거: 회귀·롤백 안전 / 폐기 대안: 코드 도형 제거 후 전면 교체.
- D-04: `src/ui/JuiceLayer.ts`의 DOM/CSS 연출은 제거하지 않고 `prefers-reduced-motion` 폴백으로 축소한다 — 근거: 접근성·기존 검증 자산 보존 / 폐기 대안: 즉시 삭제.
- D-05: 기존 Web Audio 서비스(`src/services/audio.ts:100`)는 유지하고 melonJS Sound로 교체하지 않는다 — 근거: 동작 검증됨·마이그레이션 이득 낮음 / 폐기 대안: 엔진 오디오 통합.
- D-06: 물리 엔진·3D·WebGPU·비디오·게임패드는 도입하지 않는다 — 근거: 2D 캐주얼 범위·의존성 최소화 / 폐기 대안: WebGPU/3D 연출.
- D-07: 성능 작업은 파티클/플로팅 텍스트 풀링·아틀라스·필요 시 `manualChunks`로 한정한다 — 근거: 단일 청크 약 1.0MB(`vite.config.ts:9-11`) / 폐기 대안: 렌더러 교체.
- D-08: active `INT-20261204-191151` 완료 후 착수하고 이번 intent는 `planned`로 둔다 — 근거: 동일 Stage/엔티티 파일 동시 수정 충돌 방지 / 폐기 대안: 즉시 병행.
- D-09: 월드 표현을 2.5D 사선(3/4) 시점으로 전환한다(y축 깊이 정렬·높이 압출·접지 그림자·카메라 팔로우/포커스 줌·오브젝트 모션 포함, 사용자 지정 2026-12-05) — 근거: "3D 같은" 느낌의 핵심은 폴리곤 수가 아니라 깊이·움직임·반응이며 melonJS에서 가장 비용 효율적 / 폐기 대안: Three.js 저폴리 진짜 3D(렌더 계층 재작성 4~8주), 2D 유지(정적인 인상 잔존).
- 참조: `src/main.ts:5`, `src/main.ts:35-39`, `src/main.ts:43-44` — `Application` 부트스트랩, 고정 1280×720 뷰포트, 리사이즈 처리.
- 참조: `src/stages/DayPlayStage.ts:6`, `:104`, `:311`, `:349`, `:365`, `:440-480`, `:1078-1082` — Stage 구성, 업무/민원 흐름, 수동 AABB, 마무리 연출.
- 참조: `src/entities/LibrarianAvatar.ts:34-36`, `:43-48` — 이동·수동 클램프; `src/entities/BookshelfZone.ts:27`; `src/entities/PatronNpc.ts:21` — 엔티티 3종의 최소 렌더링 표면.
- 참조: `src/assets/assetRegistry.ts:6`, `:107-335`, `:345-347`, `:353-368` — 에셋 레지스트리, 7개 절차 도형 paint 함수, `setAssetPainter` 교체 지점, 단일 렌더링 진입점.
- 참조: `src/ui/JuiceLayer.ts:3`, `:38-66` — reduced-motion 검사와 `setTimeout` 기반 DOM 연출; `src/ui/HudOverlay.ts:47-112`; `src/ui/TaskModal.ts:84-86`; `src/stages/DaySummaryStage.ts:63-90` — HUD·모달·결산 DOM 구성.
- 참조: `src/services/audio.ts:42-100` — 기존 Web Audio 서비스; `src/services/featureFlags.ts:9-14` — `spatial`·`audio`·`telemetry`·`juice` 플래그.
- 참조: `vite.config.ts:9-11`, `:13` — 단일 번들 구성; `src/styles.css:1070`, `:1099`, `:1112`, `:1157` — DOM 연출·reduced-motion 스타일.
- 참조: 공식 예제 목록 출처 `https://melonjs.github.io/melonJS/examples/` (Aseprite, Texture Packer, Sprite, UI, Text, Gradient, Shader Effects, Blend Modes, Trail, Lights, Normal Map, Tiled Map Loader, LDtk Level Loader, Benchmark, Platformer, Particle Editor, Hello World).
- 참조: 시점 — `src/main.ts:33-39` 고정 1280×720 뷰포트, `src/stages/DayPlayStage.ts:207` 서가 절차 배치(y 정렬 없음), `src/entities/LibrarianAvatar.ts:43-48` 수동 경계 클램프, `src/stages/DayPlayStage.ts:440-480` 수동 AABB.
- 참조: 모션 — `src/entities/LibrarianAvatar.ts:50-76` 이동만 있고 걸음/방향 프레임 0건, `src/entities/PatronNpc.ts:69-125` 정지 draw, `src/assets/assetRegistry.ts:353-368` 단일 `paintAsset` 진입점(2.5D 압출·그림자 옵션 추가 지점).
- 범위 밖·전제: 타일맵·경로탐색(후속 별도 intent), HUD·모달·결산 엔진 UI 전환, 물리 엔진, 3D/WebGPU, 비디오, 게임패드, 모바일·터치, 게임 규칙·콘텐츠 변경, 오디오 교체. 전제: active INT-20261204-191151 완료, 데스크톱 최신 브라우저, 기존 정보나루 API 키, CC0 에셋 확보.
- 환경·재현: macOS, Node 22.22.0, melonJS 20.18.0, Vite 8, TypeScript 5.9 strict, `npm run dev`(포트 5173), `npm run check`, `npm test`(13개 파일 약 132건), `npm run build`, 프로덕션 단일 청크 `dist/assets/index-D4GCPy-S.js` 약 1.0MB.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan을 재동기화한 뒤, T-01(플래그·매니페스트) → T-07(2.5D 시점) → T-02(카메라) → T-08(오브젝트 모션) → T-03(스프라이트) → T-09(시간대 조명) → T-04(9-slice·폰트) → T-05(성능) → T-06(검증) 순으로 구현한다. active intent 완료 후 착수.

## 미해결 질문 (Open questions)

- [x] 1차 그래픽 방향: CC0 스프라이트 아틀라스 도입(코드 도형 폴백 유지) vs 코드 도형 유지 + 엔진 이펙트만? (기존 코어 루프 D-01의 "코드 그래픽 유지"와 충돌 가능) → 답변: 하이브리드 — CC0 스프라이트 아틀라스 도입 + 코드 도형 폴백 유지 (2026-12-04)
- [x] HUD/모달 엔진화 수준: 1차는 인월드 라벨·플로팅 텍스트만 vs HUD까지 9-slice 스킨 vs 모달까지 전면 전환? → 답변: 인월드 라벨·플로팅 텍스트만 엔진화, HUD·모달·결산은 DOM 유지 (2026-12-04)
- [x] 타일맵 도입: 현재 절차 배치 유지 vs Tiled/LDtk 타일맵 전환(경로탐색 포함)? → 답변: 절차 배치 유지 — Tiled/LDtk 전환은 후속 별도 intent (2026-12-04)

## 작업 (Tasks)

- [x] T-01 [P1] Camera2d 연출 리그: 데드존 추적, 포커스 줌, 오답 셰이크, Day 전환 페이드 + `camera` 플래그. (2026-12-06) — `src/render/CameraRig.ts`, `DayPlayStage.ts:397-400,1325,1619,1715`, `DaySummaryStage.ts:41-42`
- [x] T-02 [P1] 엔진 주스: Tween·ParticleEmitter·BitmapText 플로팅 피드백을 월드 좌표에 적용, JuiceLayer는 reduced-motion 폴백으로 축소. (2026-12-06) — `src/render/WorldFx.ts`, `DayPlayStage.ts:390-391,401-403,1623-1635`
- [x] T-03 [P1] 스프라이트 아틀라스/프레임 애니메이션 파이프라인: 사서 걷기·NPC 대기/초조·책 픽업, `assetRegistry` 페인터 교체 + 코드 도형 폴백. (2026-12-06) — `src/assets/{manifest,spriteFrames,spritePainter}.ts`, `main.ts:47-53`
- [x] T-04 [P2] 9-slice·비트맵 폰트 인월드 라벨·패널 스킨(HUD·모달·결산은 DOM 유지). (2026-12-06) — `src/render/uiSkin.ts`, `DayPlayStage.ts:565-574,592,673`
- [x] T-05 [P2] 성능: 파티클·플로팅 텍스트 풀링, 아틀라스, 필요 시 `manualChunks`, FPS·번들 before/after 측정. (2026-12-06) — `WorldFx.ts` 풀, `vite.config.ts:9-15`, JS +32,110 B(+2.90%)·30초 120.0 fps
- [x] T-06 [P2] 검증: `npm run check`·`npm test`·`npm run build`, 브라우저 콘솔 에러 0건, reduced-motion·플래그 롤백 확인, before/after 스크린샷. (2026-12-06) — check/test(218)/build exit 0, 플래그 4종·WebGPU 콘솔 0
- [x] T-07 [P1] 2.5D 사선 시점: 3/4 투영 순수 모듈, y-깊이 정렬, 높이 압출·접지 그림자, 기존 AABB·클릭 판정 유지. (2026-12-06) — `src/render/projection.ts`, `assetRegistry.ts:349-378`, `DayPlayStage.ts:243-250,543-556,784-798`
- [x] T-08 [P1] 오브젝트 모션: 책 집기 아크·서가 삽입·운반 흔들림·NPC 접근/이탈을 Tween으로 처리(T-03 프레임 애니메이션과 역할 분리), reduced motion 시 즉시 완료. (2026-12-06) — `WorldFx.ts:196-227`, `PatronNpc.ts:99-134`, `LibrarianAvatar.ts:56-66`
- [x] T-09 [P2] 시간대 조명: 개관/피크/마감에 따라 배경 색온도·비네트·그림자 강도를 바꾸고 저사양 폴백을 둔다. (2026-12-06) — `src/render/atmosphere.ts`, `DayPlayStage.ts:180-221,688-698`

## 결과

- 2.5D 표현 계층(카메라·월드 FX·스프라이트·인월드 스킨·분위기)과 플래그 4종 롤백을 구현·검증 완료.
- `npm run check`·`npm test`(22파일/218케이스)·`npm run build` exit 0, 브라우저 콘솔 0건, 30초 평균 120.0fps(WebGPU, before 프록시 115.0fps).
- 상세: [result.md](result.md)
