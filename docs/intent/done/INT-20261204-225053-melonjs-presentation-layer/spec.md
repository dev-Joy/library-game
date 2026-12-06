# Spec: melonJS 2.5D 사선 시점·연출·표현 계층 고도화
- Intent: [INT-20261204-225053](intent.md) | Status: planned | 작성일: 2026-12-04
- Intent updated_at: 2026-12-06T14:33:21+09:00

## 1. 개요

- **현재 상태(실측)**: melonJS 표면은 `Application`·`Stage`·`Renderable`·`Text`·`input` 최소 사용에 머문다. 부트스트랩은 `src/main.ts:5`의 `import { Application, state } from "melonjs";`, `src/main.ts:36-40`의 `new Application(1280, 720, { parent: "screen", scale: "auto", scaleMethod: "fit" })`, `src/main.ts:41`의 `await app.init()`, `src/main.ts:42`의 월드 배경, `src/main.ts:44`의 HUD 구성이 전부다. 렌더러 옵션을 주지 않으므로 melonJS 기본 AUTO(WebGPU→WebGL2→Canvas)가 선택되고, `loader`/`preload` 호출은 `src/` 전체에 0건이다.
- **연출 계층**: 피드백은 DOM/CSS 기반 `JuiceLayer`가 담당한다(`src/ui/JuiceLayer.ts:17` 클래스, `:22-27` 생성자, `:29-47` `float`, `:49-56` `flash`, `:58-67` `zoom`, `:69-72` `destroy`; 스타일은 `src/ui/styles.css:1057` 이하, reduced-motion 블록 `src/ui/styles.css:1184`). 월드 좌표와 분리된 화면 좌표·`setTimeout` 수명이라 게임 오브젝트와 시각적으로 어긋난다. `JuiceLayer` 호출 지점은 `src/stages/DayPlayStage.ts:298,634,856,907,1047,1051,1069,1073,1122,1142`다.
- **그래픽 계층**: 스프라이트 아틀라스/프레임 애니메이션이 없고 7개 절차 도형 페인터가 전부다(`src/assets/assetRegistry.ts:109` `paintFloor`, `:131` `paintDesk`, `:152` `paintCart`, `:171` `paintLabelDesk`, `:195` `paintShelf`, `:239` `paintLibrarian`, `:264` `paintPatron`). 교체 지점은 `createPrototypePainter` `:346`, `setAssetPainter` `:353`, `getAssetPainter` `:357`, 단일 진입점 `paintAsset` `:361-376`(미등록 키 회색 폴백 `:370-374`).
- **카메라 계층**: `Camera2d`·`viewport` 사용이 0건이고 화면은 고정 1280×720이다(`src/main.ts:36-40`). 캐릭터 이동은 수동 클램프(`src/entities/LibrarianAvatar.ts:43-48`, 경계 리터럴 `:69-74`), 충돌은 수동 AABB(`src/stages/DayPlayStage.ts:556-572`)다.
- **문제**: 정답/오답·만족도 피드백이 월드와 분리되어 "어디서 일어난 일인지"가 약하고, NPC·사서가 정지 이미지라 살아있는 느낌이 없으며, 화면 스케일과 연출이 따로 논다.
- **제안 결과**: (0) 2.5D 사선(3/4) 시점 — y축 깊이 정렬·높이 압출·접지 그림자, (1) `Camera2d` 연출 리그(데드존 추적·포커스 줌·셰이크·Day 페이드), (2) 엔진 `Tween`·`ParticleEmitter`·월드 좌표 플로팅 텍스트, (3) CC0 스프라이트 아틀라스/프레임 애니메이션 + 코드 도형 폴백, (4) 인월드 한정 9-slice/폰트 스킨, (5) 풀링·`manualChunks` 기반 성능 관리. HUD·모달·결산 DOM은 그대로 둔다.
- **성공 판정**: 위 5개 축이 플래그로 켜지고, 플래그를 끄면 현재 동작(코드 도형 + DOM 주스)으로 즉시 복귀하며, 콘솔 에러 0건·60fps 목표·번들 증가가 측정·기록된다.

## 2. 범위 (In-scope / Out-of-scope)

**In-scope**

- 2.5D 사선(3/4) 시점: y축 깊이 투영·정렬, 높이 압출·접지 그림자, 오브젝트 모션(집기 아크·삽입·흔들림), 시간대 색온도. 기존 AABB·클릭 판정은 유지한다.
- `Camera2d` 연출 리그: 데드존 추적(follow + `setDeadzone`), 업무/민원 포커스 줌, 오답 셰이크, Day 전환 페이드, 카메라 경계(`setBounds`), `camera` 플래그.
- 월드 좌표 기반 엔진 주스: `Tween`, `ParticleEmitter`, 월드 좌표 플로팅 텍스트(엔진 `Text` 우선, BMFont 확보 시 `BitmapText`), `prefers-reduced-motion` 즉시 반영, 파티클·텍스트 풀링. `juice` 플래그가 월드 FX를 지배한다.
- 스프라이트 파이프라인: `loader.preload` 매니페스트, `TextureAtlas`/`Sprite`/`FrameAnimation`, `setAssetPainter` 교체 지점을 통한 스프라이트 페인터, 엔티티별 프레임/facing/motion 상태, 코드 도형 폴백.
- 인월드 라벨·패널 한정 9-slice(`NineSliceSprite`, 런타임 `HTMLCanvasElement` 텍스처 허용) 및 비트맵/엔진 `Text` 스킨. HUD·모달·결산은 DOM 유지.
- 기능 플래그 `camera`·`sprites`·`iso` 추가(기존 storage key 유지, additive).
- 성능: 파티클/텍스트 풀링, 아틀라스, 필요 시 `manualChunks`, before/after FPS·번들 측정.
- 에셋 라이선스/출처 기록(CC0/무료만).

**Out-of-scope**

- HUD·모달·결산의 엔진 UI 전환(DOM 유지).
- 타일맵(Tiled/LDtk)·경로탐색(후속 별도 intent), 물리 엔진.
- 진짜 3D/WebGPU/비디오/게임패드, 모바일·터치(2.5D 사선 시점은 In-scope).
- 게임 규칙·콘텐츠·밸런스 변경, 오디오 엔진 마이그레이션(기존 Web Audio 유지).
- 정보나루 프록시(`server/*`)·KDC 10대분류·10 이용자 유형·13 민원 데이터 계약 변경.

## 3. 영향 시스템 · 모듈 · 데이터

| 경로 | 현재 확인 사실(스냅샷) | 변경 성격 |
| :--- | :--- | :--- |
| `src/main.ts` | `:5` melonjs import, `:36-40` Application(1280×720, scale auto/fit), `:41` init, `:42` 월드 배경, `:44` HUD. 렌더러 옵션 없음(AUTO), loader 0건 | 수정: 카메라 리그/에셋 프리로드 훅 연결 |
| `src/stages/DayPlayStage.ts` | `:166` 클래스, `:180` `juice` 필드, `:210-269` `onResetEvent`(`:232` `world.reset()`, `:256` `isEnabled("juice")`), `:271-325` `update`(`:311-314` Day 종료 트리거), `:327-373` `onDestroyEvent`(`:343` `juice.destroy()`, `:372` `world.reset()`), `:375-474` `buildScene`(`world.addChild` `:377,388,397,421-425,447,459,463,473`), `:556-572` 수동 AABB, `:1294-1322` `applyTaskOutcome`, `:1288-1291` `adjustSatisfaction`, `:1293-1356` `endDay`(`:1355` `state.change(DAY_SUMMARY_STATE, ...)`, `:1391` `sfx`) | 수정: 카메라 팔로우 대상·포커스/셰이크/페이드, 월드 FX 호출, 스프라이트 상태 전달 |
| `src/stages/DaySummaryStage.ts` | `:23` 클래스, `:27-164` `onResetEvent`, `:121` `state.change(state.USER, false, ctx)`, `:133-160` 오버레이 DOM, `:163` append. `state.transition` 미사용 | 수정: Day 전환 페이드 연결(오버레이 DOM 유지) |
| `src/entities/LibrarianAvatar.ts` | `:27` 클래스, `:28` speed, `:31-37` 생성자(`super(x,y,38,52)`), `:43-48` 수동 클램프, `:50-76` `update`(경계 리터럴 `:69-74`), `:78-80` `draw`, `:83-87` `dispose` | 수정: motion/facing 상태, 스프라이트 draw 분기 |
| `src/entities/PatronNpc.ts` | `:8` 클래스, `:17` `super(x,y,44,60)`, `:22` `registerPointerEvent`, `:69-125` `draw`, `:127` `dispose` | 수정: 대기/초조 상태, 스프라이트 draw 분기 |
| `src/entities/BookshelfZone.ts` | `:8` 클래스, `:14-31` 생성자(`:24` `isKinematic=false`, `:27` pointer), `:46-66` `draw`, `:69` `releasePointerEvent` | 수정: 9-slice 라벨/하이라이트 |
| `src/assets/assetRegistry.ts` | `AssetKey` `:24-33`, `AssetPaintOptions` `:35-38`, `AssetPainter` `:40-51`, 페인터 7종 `:109-285`, `createPrototypePainterImpl` `:288-343`(tint 오버레이 `:334-338`), `createPrototypePainter` `:346`, active `:350`, `setAssetPainter` `:353`, `getAssetPainter` `:357`, `paintAsset` `:361-376`(폴백 `:370-374`) | 수정: 옵션 확장, 스프라이트 페인터 추가. `AssetPainter` 시그니처는 유지 |
| `src/ui/JuiceLayer.ts` | `JuiceTone` `:7`, `reducedMotion()` `:9-15`, 클래스 `:17`, 생성자 `:22-27`, `float` `:29-47`, `flash` `:49-56`, `zoom` `:58-67`, `destroy` `:69-72`. DOM/CSS only | 수정: reduced-motion 폴백으로 축소, 월드 FX와 역할 분리 |
| `src/services/featureFlags.ts` | `:5` `FeatureFlag = "spatial" \| "audio" \| "telemetry" \| "juice"`, `:7` storage key `library-game.flags.v1`, `:9-14` DEFAULTS, `:16-45` `readOverrides`, `:54` `isEnabled`, `:58` `setEnabled`, `:68` `resetFlagsForTest` | 수정: `"camera"`·`"sprites"`·`"iso"` 추가 |
| `src/services/audio.ts` | `SfxKey` `:5`, `play` `:100`. 변경 없음 | 유지(불변) |
| `src/ui/styles.css` | juice 규칙 `:1057` 이하(플로팅/플래시/줌), reduced-motion 블록 `:1184-1191` | 수정: 폴백 축소분만 조정 |
| `vite.config.ts` | `:9-11` `chunkSizeWarningLimit: 1200`, `manualChunks` 없음, `:13` test env `node`, `:14` include | 수정: `manualChunks`(측정 후) |
| `tests/*` | 18개 파일 / 185 케이스, env `node`, DOM 테스트 0건, featureFlags 테스트 0건 | 수정: 순수 로직(매니페스트 선택·플래그·풀 크기·프레임 인덱스) 단위 테스트 추가 |
| `src/assets/manifest.ts` | 없음 | **신규**: 에셋 매니페스트(이름·타입·src·license·source) |
| `src/render/projection.ts` | 없음 | **신규**: 2.5D 사선 투영·깊이 정렬·압출/그림자 오프셋 순수 함수 |
| `src/render/CameraRig.ts` | 없음 | **신규**: Camera2d 래퍼(팔로우·포커스·셰이크·페이드·리셋) |
| `src/render/WorldFx.ts` | 없음 | **신규**: Tween/파티클/플로팅 텍스트 + 풀 |
| `src/assets/spritePainter.ts` | 없음 | **신규**: `AssetPainter` 구현(아틀라스 + 도형 폴백) |
| `src/render/assetLoader.ts` | 없음 | **신규**: `loader.preload` 래퍼·실패 허용 |

- **데이터**: 저장 데이터 스키마 변경 없음. 신규 localStorage 키 없음(기존 `library-game.flags.v1`에 키만 추가). 게임 세이브(`progressStore`) 무변경.
- **라인 스냅샷 주의**: 작업 트리가 dirty(수정 10개 파일, HEAD `27003ed`)이므로 위 라인은 작성 시점 스냅샷이며 구현 직전 재확인이 필요하다(§9).

## 4. 기능 요구사항 (FR-n)

- **FR-1 카메라 리그**: `Camera2d`를 기본 뷰포트(`Stage.cameras` 키 `"default"`)에 붙이고, 사서를 데드존 추적으로 팔로우하며, 업무/민원 상호작용 시 대상으로 포커스 줌, 오답 시 `shake`, Day 종료 시 `fadeOut`→`DaySummaryStage`→`fadeIn`을 수행한다. `setBounds`로 월드 경계를 고정하고 `onDestroyEvent`에서 카메라 상태를 기본값으로 리셋한다. `camera` 플래그 off면 `Camera2d` 미생성·기존 고정 뷰 유지.
- **FR-2 월드 FX**: `applyTaskOutcome`·`adjustSatisfaction`·민원 결과 지점에서 월드 좌표 기준 플로팅 텍스트와 파티클 버스트를 발생시킨다(성공/실패/만족도/포인트). 수명은 `Tween`/엔진 시간 기준이며 `setTimeout`에 의존하지 않는다. `prefers-reduced-motion: reduce`면 이동·버스트 없이 즉시 표시 후 소멸(또는 DOM 폴백)한다. `juice` 플래그 off면 월드 FX를 생성하지 않는다.
- **FR-3 스프라이트 파이프라인**: `loader.preload`로 매니페스트를 1회 로드하고 `TextureAtlas`/`Sprite`/`FrameAnimation`으로 사서 걷기, NPC 대기/초조, 책 픽업/반짝임을 재생한다. 엔티티는 `motion`·`facing`·`frame` 상태를 보유하고 `paintAsset` 옵션으로 전달한다. `sprites` 플래그 off 또는 에셋 로드 실패 시 코드 도형 페인터로 폴백한다.
- **FR-4 인월드 9-slice/폰트**: 인월드 라벨·패널(서가 라벨, 스테이션 라벨, 힌트 텍스트)에만 9-slice/엔진 텍스트 스킨을 적용한다. HUD·모달·결산 DOM은 변경하지 않는다. BMFont가 없으면 엔진 `Text`(에셋 불필요)로 폴백한다.
- **FR-5 플래그**: `FeatureFlag`에 `"camera"`·`"sprites"`·`"iso"`를 추가하고 `DEFAULTS`에 `true`로 등록한다(기존 `library-game.flags.v1`·`?flag=0/off/false` 파서 재사용). `juice`는 월드 FX를, `camera`는 카메라 리그를, `sprites`는 스프라이트 페인터를, `iso`는 2.5D 사선 시점을 각각 지배한다. 어느 플래그든 off면 해당 계층은 기존 동작으로 복귀한다.
- **FR-6 성능**: 파티클·플로팅 텍스트는 고정 크기 풀에서 재사용하고 프레임마다 신규 할당하지 않는다. 아틀라스는 1회 로드 후 재사용한다. 측정 결과 단일 청크가 임계 이상이면 `manualChunks`로 melonjs를 분리한다. before/after FPS 표본과 번들 크기를 기록한다.
- **FR-7 에셋 라이선스/출처**: 도입하는 모든 이미지·폰트는 CC0/무료 라이선스만 사용하고 매니페스트에 `license`·`source`를 필수 기록한다. 출처 불명 에셋은 반입하지 않는다.
- **FR-8 폴백·불변 계약**: 렌더러 AUTO(WebGPU/WebGL2/Canvas) 어디서든 기능이 동작하거나 안전하게 폴백한다. 셰이더 기반 효과(`PixelateTransitionEffect` 등)는 Canvas에서 무해하게 무시된다. 정보나루 프록시·KDC 10대분류·10 이용자 유형·13 민원 데이터 계약, Web Audio 서비스는 불변이다.
- **FR-9 2.5D 사선 시점**: 월드 좌표를 3/4 투영 함수(순수 모듈)로 변환해 y축을 깊이로 사용한다. 렌더 순서는 `y + height` 기준으로 정렬하고, 사물은 높이 압출과 접지 그림자를 그린다. 기존 AABB·포인터 히트 판정은 2D 좌표를 유지해 어긋남을 막는다. `iso` 플래그 off면 기존 정면 2D 배치로 복귀한다.
  - **구현 노트(2026-12-06)**: 1차 구현은 `src/render/projection.ts`의 좌표 변환을 항등으로 두고 y-깊이 정렬·높이 압출·접지 그림자로 의사(pseudo) 3/4 시점을 만든다. 실제 shear/원근 변환은 클릭·드롭 히트 좌표를 동시에 변환해야 하므로 후속 intent로 둔다(§7 리스크).
- **FR-10 오브젝트 모션·시간대**: 책 집기 아크, 서가 삽입, 운반 흔들림, NPC 접근/이탈을 엔진 `Tween`으로 재생한다(프레임 애니메이션 T-03과 역할 분리). Day 페이즈(개관 준비·피크·마감)에 따라 배경 색온도·비네트·그림자 강도를 바꾼다. `prefers-reduced-motion`이면 이동을 생략하고 결과 상태로 즉시 전환한다.

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 성능**: 데스크톱 최신 브라우저에서 60fps 목표, 기존 대비 회귀 없음. 파티클/텍스트 풀링으로 프레임당 GC 압력 최소화. FPS는 before/after 각 30초 이상 표본으로 비교한다.
- **NFR-2 의존성**: 신규 런타임 의존성 0건. melonJS 20.18.0·Vite 8·TypeScript 5.9 strict 범위 내에서 구현한다. 테스트 도구도 기존 것을 재사용한다.
- **NFR-3 정적 품질**: `npm run check`(타입·lint·format) 통과, strict 유지, `any` 신규 도입 금지.
- **NFR-4 번들**: 기준선 `dist/assets/index-UAMGGkqU.js` = 1,106,215 B, CSS 17,088 B. 변경 후 크기를 측정해 기록하고, 증가분의 근거(아틀라스 코드/매니페스트)를 남긴다. `chunkSizeWarningLimit: 1200` 경고 미발생을 확인한다.
- **NFR-5 접근성**: `prefers-reduced-motion: reduce`에서 카메라 셰이크/페이드/파티클 이동을 억제하고 즉시 결과만 반영한다(기존 `src/ui/JuiceLayer.ts:9-15`, `src/ui/styles.css:1184-1191` 패턴 준수). 키보드 조작 경로는 불변.
- **NFR-6 보안**: `.env`의 `DATA4LIBRARY_API_KEY` 등 시크릿을 코드·로그·커밋·표준출력에 노출하지 않는다. 에셋 URL에 자격 증명을 넣지 않는다.
- **NFR-7 플랫폼·환경**: 데스크톱 웹(마우스+키보드) 대상. 모바일·터치는 범위 밖이며 기존 레이아웃을 깨지 않는다. 환경·재현: macOS, Node 22.22.0, melonJS 20.18.0, Vite 8, TypeScript 5.9 strict, `npm run dev`(포트 5173), `npm run check`·`npm test`·`npm run build`.
- **NFR-8 관측성**: 카메라/스프라이트/FX 활성 여부와 폴백 사유를 콘솔 1회 로그(개발 모드)로 남겨 롤백 진단이 가능해야 한다.

## 6. 인터페이스 · 데이터 스키마

**확정(기존 계약 — 변경 금지)**

- `AssetKey`(`src/assets/assetRegistry.ts:24-33`): `"floor" | "desk" | "cart" | "labelDesk" | "returnCart" | "holdShelf" | "librarian" | shelf.* | patron.*`.
- `AssetPainter`(`:40-51`): `has(key: AssetKey): boolean`, `paint(renderer, key, x, y, w, h, opts?): void`. 시그니처 유지.
- `paintAsset`(`:361-376`): 미등록 키는 회색 사각형 폴백(`:370-374`).
- `FeatureFlag`(`src/services/featureFlags.ts:5`) 및 storage key `library-game.flags.v1`(`:7`), `isEnabled`/`setEnabled`/`resetFlagsForTest`(`:54,58,68`).
- `JuiceTone`/`JuiceLayer` public 메서드(`src/ui/JuiceLayer.ts:7,29,49,58,69`) — 폴백 역할로 축소하되 시그니처는 유지.
- melonJS 확정 API: `Stage.cameras: Map<string, Camera2d>`(기본 키 `"default"`), `Camera2d.follow/setDeadzone/zoom/shake/fadeIn/fadeOut/setBounds`, `state.transition(kind, color, duration?)`, `Tween.to/start/stop/onComplete`, `ParticleEmitter.burstParticles/streamParticles`(`settings.image` 선택), `BitmapText`(BMFont 필요), `Text`(에셋 불필요), `NineSliceSprite`(`image` 필수, `HTMLCanvasElement` 허용), `loader.preload`.

**초안(신규 — 구현 중 확정)**

```ts
// (신규, 초안) src/assets/manifest.ts
export type AssetType = "image" | "json" | "binary" | "aseprite" | "fontface";
export interface AssetManifestEntry {
  name: string;
  type: AssetType;
  src: string;
  license: string; // "CC0-1.0" 등
  source: string;  // 원 출처 URL
}

// (신규, 초안) AssetPaintOptions 확장 — 기존 필드는 유지
export interface AssetPaintOptions {
  tint?: string;
  alpha?: number;
  frame?: number;                          // 아틀라스 프레임 인덱스
  facing?: "left" | "right";               // 좌우 반전
  motion?: "idle" | "walk" | "work" | "anxious" | "pickup";
}

// (신규, 초안) src/render/CameraRig.ts
export interface CameraRig {
  attach(app: Application): void;
  follow(target: { pos: { x: number; y: number } }): void;
  focus(x: number, y: number, zoom: number, durationMs?: number): void;
  shake(intensity: number, durationMs: number): void;
  fadeOut(color?: string, durationMs?: number): Promise<void>;
  fadeIn(color?: string, durationMs?: number): Promise<void>;
  reset(): void;
  destroy(): void;
}

// (신규, 초안) src/render/WorldFx.ts
export interface WorldFx {
  float(text: string, tone: JuiceTone, worldX: number, worldY: number): void;
  burst(kind: "success" | "fail" | "pickup", worldX: number, worldY: number): void;
  update(dt: number): void;
  destroy(): void;
}

// (신규, 초안) src/assets/spritePainter.ts
export function createSpritePainter(
  atlas: TextureAtlas,
  fallback: AssetPainter,
): AssetPainter;

// (신규, 초안) src/render/assetLoader.ts
export function preloadAssets(
  entries: readonly AssetManifestEntry[],
): Promise<{ ok: string[]; failed: string[] }>;
```

- `FeatureFlag` 확장(확정 필요): `"spatial" | "audio" | "telemetry" | "juice" | "camera" | "sprites" | "iso"`. 기존 키·기본값·파서는 그대로 두고 멤버만 추가한다.
- 카메라 부착 위치: `app.viewport`가 아니라 `stage.cameras.get("default")`를 사용한다(`app.camera`/`renderer.camera` 없음). `input.pointer.gameWorldX/gameWorldY`는 기본 뷰포트 기준이므로 커스텀 카메라 도입 시 좌표 변환을 명시한다(§7).

## 7. 예외 · 엣지 케이스

- **에셋 로드 실패/부재**: 매니페스트 항목 실패 시 해당 키는 코드 도형 페인터로 폴백하고 `sprites` 활성 상태를 유지한다. 전면 실패 시 `setAssetPainter(createPrototypePainter())`로 즉시 복귀한다.
- **플래그 off/롤백**: `?camera=0`·`?sprites=0`·`?juice=0` 및 localStorage로 계층별 비활성화. off 상태에서 카메라/로더/FX 생성 코드 경로가 실행되지 않아야 하며, off→on 전환은 새로고침 기준으로 정의한다(런타임 토글은 범위 밖).
- **reduced-motion**: 셰이크·페이드·파티클 이동·줌 애니메이션을 억제하고 결과만 즉시 반영. DOM 폴백(`JuiceLayer`)도 기존 규칙 유지.
- **카메라 줌 + 포인터 히트 정확도**: 줌/스크롤 상태에서 `input.pointer` 좌표와 `nearRect` 판정이 어긋나지 않아야 한다. 커스텀 `Camera2d` 사용 시 `gameWorldX/Y`가 기본 뷰포트 기준이므로 `localToWorld`/`worldToLocal` 변환 적용 여부를 확정하고, 어긋나면 줌을 비활성(1.0)으로 두고 셰이크/페이드만 사용한다.
- **월드 1280×720 vs 카메라 팔로우**: 월드 크기와 뷰포트가 동일(1280×720)하므로 기본 zoom이 1.0이면 follow는 **수학적으로 no-op**이다. 따라서 FR-1의 추적/포커스 줌은 **기본 배율 > 1(예: 1.15~1.35) 전제**에서만 의미가 있으며, 이 전제가 성립하지 않으면 카메라는 셰이크/페이드 전용으로 축소한다. 이 조건을 구현 전에 명시적으로 검증한다.
- **스테이지 파괴**: `onDestroyEvent`에서 카메라 리셋·FX 풀 해제·Tween 정지·이벤트 리스너 해제를 수행한다. 미해제 시 다음 스테이지에서 잔상/중복 콜백이 발생한다.
- **다중 이미터/풀 고갈**: 동시 버스트가 풀 크기를 초과하면 가장 오래된 인스턴스를 재사용하고 신규 할당하지 않는다. 초과분은 드롭하되 카운터를 남긴다.
- **Day 전환 페이드 레이스**: `fadeOut` 완료 전 `endDay`/`state.change`가 중복 호출되면 1회만 전환한다(진행 중 플래그). `onResetEvent` 진입 시 페이드 상태를 초기화한다.
- **렌더러 차이**: AUTO 선택에 따라 WebGPU/WebGL2/Canvas 동작이 다르다. 셰이더 기반 전환/이펙트는 Canvas에서 무시되고, 파티클 tint·9-slice는 Canvas에서도 동작해야 한다. 세 백엔드 중 최소 WebGL2·Canvas에서 콘솔 에러 0건을 확인한다.
- **BMFont 부재**: 문자열 폰트 `BitmapText`는 loader 등록 BMFont가 필요하므로, 미확보 시 `Text`로 폴백한다(§FR-4).

## 8. 수용 기준 (AC-n)

- **AC-1**: `camera` on에서 사서 이동 시 카메라가 데드존 팔로우하고, 상호작용 시 포커스 줌, 오답 시 셰이크, Day 종료 시 페이드 인/아웃이 1회씩 관찰된다. `?camera=0`에서 카메라가 고정되고 콘솔 에러 0건.
- **AC-2**: 정답/오답/만족도 이벤트에서 월드 좌표 플로팅 텍스트·파티클이 해당 오브젝트 위치에서 발생한다(화면 중앙 고정 아님). `?juice=0`에서 월드 FX 0건.
- **AC-3**: `sprites` on에서 사서 걷기·NPC 대기/초조·책 픽업 프레임이 재생되고, `?sprites=0` 또는 로드 실패 시 코드 도형 렌더로 폴백하며 시각 회귀(빈 화면/예외) 0건.
- **AC-4**: 인월드 라벨/패널에 9-slice/텍스트 스킨이 적용되고, HUD·모달·결산은 DOM 노드로 유지된다(개발자도구에서 DOM 확인).
- **AC-5**: `prefers-reduced-motion: reduce` 에뮬레이션에서 셰이크·페이드·파티클 이동이 발생하지 않고 결과 표시는 유지된다.
- **AC-6**: `npm run check` 종료 코드 0.
- **AC-7**: `npm test` 종료 코드 0, 기존 18파일/185케이스 유지 + 신규 순수 로직 테스트 통과.
- **AC-8**: `npm run build` 종료 코드 0, 번들 크기 before(1,106,215 B)/after 기록, `chunkSizeWarningLimit` 경고 0건.
- **AC-9**: 브라우저 수동 검증에서 콘솔 에러 0건, FPS 표본이 기존 대비 유의미한 회귀 없음(60fps 목표), WebGL2·Canvas 최소 2개 백엔드 확인.
- **AC-10**: 각 신규 플래그를 개별 off 했을 때 해당 계층만 꺼지고 나머지는 정상 동작한다(롤백 시나리오 4종: camera/sprites/juice/iso).
- **AC-11**: 매니페스트의 모든 에셋에 `license`·`source`가 채워져 있고 CC0/무료가 아닌 항목이 0건이다.
- **AC-12**: 정보나루 프록시·KDC·이용자 유형·민원 데이터 관련 기존 테스트가 모두 통과한다(계약 불변).
- **AC-13**: `iso` on에서 월드가 의사 3/4(압출·접지 그림자·y-깊이 정렬)로 렌더링되고 y-깊이 정렬·높이 압출·접지 그림자가 관찰된다. 앞쪽 사물이 뒤쪽 사물을 덮고, 클릭/드롭 히트 판정이 시각 위치와 일치한다(오차 0건). `?iso=0`에서 기존 정면 배치로 복귀한다.
- **AC-14**: 책 집기·서가 삽입·NPC 접근 모션이 Tween으로 1회 재생되고, `prefers-reduced-motion: reduce`에서 모션 없이 최종 상태로 즉시 전환된다.

## 9. 가정과 리스크

**가정**

- active `INT-20261204-191151`(core-loop-redesign)이 완료된 뒤 착수한다(D-08). 완료 전 구현은 동일 Stage/엔티티 파일 충돌 위험이 있다.
- 참조 원천은 melonJS 공식 예제 목록 `https://melonjs.github.io/melonJS/examples/`(Aseprite, Texture Packer, Sprite, UI, Text, Gradient, Shader Effects, Blend Modes, Trail, Lights, Normal Map, Tiled Map Loader, LDtk Level Loader, Benchmark, Platformer, Particle Editor, Hello World)이며, 1차 채택은 Camera2d·Tween·Particle·Atlas/Sprite·9-slice/Text로 한정한다.
- CC0/무료 스프라이트 아틀라스·(선택) BMFont를 확보할 수 있다. 확보 실패 시 코드 도형 폴백으로 기능은 성립한다.
- 데스크톱 최신 Chromium/Firefox/Safari 계열에서 검증한다.
- 카메라 팔로우/줌은 기본 배율 > 1 전제에서만 유효하다(§7). 전제 불성립 시 셰이크/페이드 전용으로 축소한다.
- 월드가 1280×720 단일 화면이므로 타일맵·스크롤 월드 확장은 후속 intent다.
- 2.5D는 투영·정렬·압출 렌더링만으로 구현하며 3D 모델·물리·조명 엔진은 도입하지 않는다.

**리스크**

- **작업 트리 dirty(수정 10개 파일, HEAD `27003ed`)**: 본 문서의 모든 `경로:라인`은 스냅샷이며 구현 직전 재확인이 필요하다(±0행 재실존 필수).
- **intent 인용 드리프트(정정 기록)**: intent.md의 다음 인용은 실제와 다르므로 본 spec이 정정본을 사용한다.
  - `src/styles.css` → 실제 `src/ui/styles.css`(juice `:1057` 이하, reduced-motion `:1184-1191`).
  - `src/main.ts:35-39` → 실제 `:36-40`(Application), loader 0건.
  - `src/assets/assetRegistry.ts:345-347` → 실제 `createPrototypePainter` `:346`, `setAssetPainter` `:353`.
  - `src/entities/PatronNpc.ts:21` → 실제 pointer 등록 `:22`.
  - `src/entities/LibrarianAvatar.ts:34-36` → 실제 생성자 `:31-37`, 클램프 `:43-48`.
  - `src/stages/DayPlayStage.ts:440-480` → 실제 수동 AABB `:556-572`.
  - 테스트 "13개 파일 약 132건" → 실제 **18개 파일 / 185케이스**(env `node`, DOM 테스트 0).
  - 번들 `index-D4GCPy-S.js` 약 1.0MB → 실제 `dist/assets/index-UAMGGkqU.js` = **1,106,215 B**(CSS 17,088 B).
- **에셋 라이선싱**: CC0 증빙·출처 기록 누락 시 반입 금지. 라이선스 불명 에셋의 커밋 리스크.
- **카메라/포인터 정합**: 줌 도입 시 히트 판정 어긋남 위험. 검증 실패 시 줌 축소 폴백 필요.
- **2.5D 깊이/히트 정합**: 사선 투영 시 y-정렬과 클릭 판정이 어긋날 수 있다. 투영을 순수 모듈(`src/render/projection.ts`)로 분리해 단위 테스트하고, 실패 시 압출·줌만 축소한다.
- **AUTO 렌더러 차이**: WebGPU/WebGL2/Canvas 간 파티클 tint·셰이더 효과 차이.
- **성능**: 파티클/텍스트 남용 시 프레임 드랍. 풀링·상한 필수.
- **DOM 테스트 부재**: 기존 테스트는 `node` env라 렌더/카메라 자동 검증이 없다. 브라우저 수동 검증과 순수 로직 분리 테스트로 보완한다.
- **active intent 중첩**: 동일 파일 동시 수정 시 머지 충돌. Step 0 프리플라이트로 차단한다.

**인계 충실성 11범주 대조표**

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구 (2026-12-04)` | §1 | §2 Step 0 | 반영 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3 | §2 | 반영(드리프트 정정) |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01`~`D-09` | §9 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 반영 |
| ⑧ 용어·표기·기각 접근 | `- D-0n … 폐기 대안` | §6·§7 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`·`## 제약` | §9·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 반영 |

- **모의 독해 판정**: 새 세션이 spec/plan만으로 착수 가능 — **예**. 근거: §3 실존 경로·라인, §4/§8 검증 가능 FR/AC, plan §2 Step·검증·롤백, §4 게이트·DoD, §7 카메라 no-op 전제와 폴백이 모두 명시되어 있다.

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
