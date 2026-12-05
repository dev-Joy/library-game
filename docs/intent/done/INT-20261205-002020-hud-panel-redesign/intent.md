---
id: INT-20261205-002020
title: HUD·패널 정보구조·비주얼 리디자인 (4코너 HUD)
status: done
priority: P2
created: 2026-12-05
updated: 2026-12-05
updated_at: 2026-12-05T00:20:20+09:00
---

# Intent: HUD·패널 정보구조·비주얼 리디자인 (4코너 HUD)

## 문제 (Problem)

- 화면이 게임이 아니라 "웹 대시보드 + 모달 폼"으로 보인다: `.hud`가 동일 골격 카드 6개를 한 줄에 나열하고(`src/ui/styles.css:63`), 도서관 선택·업무·민원·반납·예약·결산이 모두 같은 `.modal-overlay`/`.modal-panel` 셸(`src/ui/styles.css:146`·`:157`)을 쓴다.
- 정보 위계가 없다: 라벨 11px·값 17px 고정(`src/ui/styles.css:99`·`:106`)에 타이머만 20px(`:120`). 정작 중요한 남은 시간·목표·만족도가 도서관명(`flex:1 1 240px`, `:88`)보다 약하다.
- 상태·피드백의 시각 언어가 없다: 만족도 바는 값과 무관하게 항상 파랑→초록(`src/ui/styles.css:137`), 활동별 색 구분이 없고, 10종 이용자 초상이 응대 패널에 없다(유형 데이터 `src/data/patrons.ts:14`, 절차 아바타 `src/assets/assetRegistry.ts:65`는 이미 존재).
- 월드와 UI가 분리되어 시선이 상단 HUD와 중앙 모달을 왕복한다(캔버스 내 라벨·말풍선은 0건이며 `INT-20261204-225053` 담당).

## 제안 결과 (Proposed outcome)

- 3계층 UI: World(캔버스 내 라벨·말풍선, `INT-20261204-225053` 담당) / HUD(4코너) / Panel(맥락 패널).
- 4코너 HUD: 중앙 상단 타이머 링+목표, 좌상 도서관·Day·페이즈, 우상 만족도 게이지(60% 임계), 좌하 대기열 칩(초상), 우하 든 책·평판·예산.
- 활동별 그릇 분화: 카트=하단 시트, 서가=우측 패널, 민원=하단 대화 패널(초상), 결산=보고서+통과/재도전 도장.
- 시각 언어: 타입 4단(11/14/20/32), 활동별 액센트 1색(배치 amber·정렬 teal·민원 rose), 만족도 임계 색, tabular 숫자, Day 전환·패널 슬라이드·수치 롤 모션(reduced motion 존중).
- 플레이어가 첫 10초에 "무엇을 보고 판단해야 하는지"를 색·크기·위치로 안다.

## 영향 사용자 및 시스템 (Affected users and systems)

- 사용자: 사서 업무를 체험하는 데스크톱 웹 브라우저 플레이어(1280×720 기준).
- 시스템: `src/ui/HudOverlay.ts`, `src/ui/styles.css`, `src/ui/TaskModal.ts`·`src/ui/ComplaintModal.ts`·`src/ui/ReturnCartModal.ts`·`src/ui/HoldShelfModal.ts`·`src/ui/LibrarySelectorModal.ts`·`src/ui/TutorialOverlay.ts`, `src/stages/DaySummaryStage.ts`, `src/stages/DayPlayStage.ts`(HUD 갱신·패널 호출), `src/main.ts`, `src/services/featureFlags.ts`, `src/assets/assetRegistry.ts`(초상 재사용), `tests/*`.

## 제약 (Constraints)

- melonJS 20.18.0 + Vite 8 + TypeScript strict 유지, 신규 의존성 0(UI 프레임워크·CSS 라이브러리 도입 금지).
- HUD·모달·결산은 DOM을 유지한다(엔진 UI 전환은 `INT-20261204-225053` 경계).
- 게임 규칙·밸런스·데이터 계약(도서관·KDC 10대분류·10 이용자 유형·13 민원·평판/예산)을 바꾸지 않는다 — 순수 표현 계층.
- 1280×720 데스크톱 기준이며 모바일·터치는 범위 밖이다(기존 `@media (max-width: 720px)` 규칙은 유지).
- 접근성: 기존 `focus-visible`(`src/ui/styles.css:883-888`) 유지·확장, `prefers-reduced-motion`(`:1184`) 존중, 본문 대비 WCAG AA.
- `uiV2` 플래그로 기존 레이아웃과 공존하고 즉시 롤백할 수 있어야 한다.
- `.env`의 `DATA4LIBRARY_API_KEY` 등 시크릿을 코드·로그·커밋·표준출력에 노출하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)

- 원 요구: "ui도 너무 단순한거같은데" (출처: 대화 요청 2026-12-05), "3d 같은게 좋지않나? 내생각엔 그래 / 좀 움직임이 있고 이래야 재밋지" (출처: 대화 요청 2026-12-05) — 진짜 3D는 2.5D로, HUD는 4코너 분산형으로 확정(사용자 지정).
- D-01: 표현 계층 중 DOM UI(HUD·패널·결산)를 별도 intent로 분리한다 — 근거: 월드 렌더링(`INT-20261204-225053`)과 파일군·수용 기준이 겹치지 않음 / 폐기 대안: 225053에 흡수(범위 혼합).
- D-02: 분해 — 그룹 1/1(HUD 위계·패널 그릇·시각 토큰·초상·모션) 묶음 — 근거: ③ 동일 변경 단위(`src/ui/styles.css` 토큰 + 패널 셸)와 ① 결과 공유(단일 화면 인상)로 분리 시 재작업 발생 / 폐기 대안: HUD·패널·모션 3개 intent 분리.
- D-03: HUD를 4코너 분산형으로 재배치한다(사용자 지정) — 근거: 중앙 캔버스 시야 확보·정보 위계 / 폐기 대안: 상단 1줄 유지, 하단 바로 이동.
- D-04: 활동별 패널 그릇을 레이아웃 수준에서 분화한다(카트=하단 시트, 서가=우측 패널, 민원=하단 대화 패널, 결산=보고서) — 근거: 동일 모달 셸 반복이 단조로움의 주원인 / 폐기 대안: 단일 모달 유지+색만 변경.
- D-05: 시각 톤은 현재 다크 네이비(`#0b1120`)를 유지하고 2.5D 월드와 맞춘 색온도·그림자로 분위기를 만든다 — 근거: 기존 대비·토큰 재사용·에셋 리스크 0 / 폐기 대안: 우드·베이지 따뜻한 팔레트 전면 교체.
- D-06: 이용자 초상은 신규 에셋 대신 `assetRegistry`의 `PATRON_VISUALS` 절차 아바타를 재사용한다 — 근거: 라이선스 리스크 0·구현 비용 최소 / 폐기 대안: CC0 초상 스프라이트 도입.
- D-07: `uiV2` 플래그로 신·구 레이아웃을 공존시키고 문제 시 즉시 기존으로 복귀한다 — 근거: 회귀 안전 / 폐기 대안: 전면 교체.
- D-08: 시각 토큰은 `:root`에 정의하고 컴포넌트 하드코딩을 금지한다 — 근거: 일관성·A/B·롤백 / 폐기 대안: 클래스별 개별 스타일.
- 용어: World=캔버스 렌더 영역(2.5D 월드), HUD=4코너 상시 정보, Panel=활동 중 맥락 패널, 초상=이용자 유형 절차 아바타, 임계 색=만족도 60%/인내심 0% 기준 경고색.
- 참조: `src/ui/styles.css:9-16` — 색 토큰 8종(`--bg`·`--panel`·`--text`·`--accent`·`--danger`·`--success`·`--warning`).
- 참조: `src/ui/styles.css:63` `.hud` flex+wrap, `:74` `.hud-card` min-width 160px, `:88` `.hud-library` `flex:1 1 240px`, `:99` `.hud-label` 11px, `:106` `.hud-value` 17px, `:120` `.hud-timer` 20px, `:127` `.hud-bar`, `:137` `.hud-bar-fill`.
- 참조: `src/ui/styles.css:146` `.modal-overlay`, `:157` `.modal-panel` 760px — 6개 오버레이가 공유하는 셸.
- 참조: `src/ui/styles.css:364` `@media (max-width: 720px)`, `:883-888` `focus-visible`, `:1184` `prefers-reduced-motion`.
- 참조: `src/ui/HudOverlay.ts:18` `HudExtras`(waitingCount·maxPatienceRatio·carriedTitle·responseRemainingMs·phase·returnCount·holdCount), `:53` `mount`(카드 6개 구성), `:65` `update`.
- 참조: `src/stages/DaySummaryStage.ts:23` 클래스, `:133-160` 결산 오버레이 DOM.
- 참조: `src/stages/DayPlayStage.ts:168-171` HUD 200ms 갱신.
- 참조: `src/assets/assetRegistry.ts:65` `PATRON_VISUALS`(10유형 절차 아바타), `:353` `paintAsset` 단일 렌더 진입점.
- 참조: `src/data/patrons.ts:14` `PATRON_TYPES` 10종.
- 참조: `src/services/featureFlags.ts:5` `FeatureFlag = "spatial" | "audio" | "telemetry" | "juice"` — `uiV2` 추가 지점.
- 참조: `src/main.ts:41-44` HUD 마운트·초기 갱신.
- 범위 밖·전제: 모바일·터치, 엔진 UI 전환, 게임 규칙·밸런스·콘텐츠, 신규 그래픽 에셋, 다국어. 전제: 데스크톱 1280×720, 기존 기능 플래그·테스트 유지, 2.5D 월드(`INT-20261204-225053`)와 시각 톤 합의.
- 환경·재현: macOS, Node 22.22.0, `npm run dev`(포트 5173), `npm run check`, `npm test`(18개 파일), `npm run build`.
- 인계 지시: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성해 Spec/Plan Gate를 통과한 뒤, T-01(IA·토큰) → T-02(4코너 HUD) → T-03(패널 그릇) → T-04(초상·상태색) → T-05(모션·접근성) → T-06(검증) 순으로 구현한다. 구현 착수 전 `INT-20261204-225053`의 2.5D 착수 순서와 파일 충돌 여부를 확인한다.
- 관련 intent: INT-20261204-225053

## 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)

- [x] T-01 [P1] IA·디자인 토큰: 정보 3계층 확정, 타입 4단(11/14/20/32)·색 역할·간격 토큰을 `:root`에 정의. (2026-12-05)
- [x] T-02 [P1] 4코너 HUD: 중앙 타이머 링·목표, 좌상 도서관·Day·페이즈, 우상 만족도 임계 게이지, 좌하 대기열 칩, 우하 든 책·평판·예산. (2026-12-05)
- [x] T-03 [P1] 활동별 패널 그릇: 카트·서가·민원·결산의 레이아웃 분화와 전환. (2026-12-05)
- [x] T-04 [P2] 초상·상태색: 10유형 초상 재사용, 만족도·인내심 임계 색, 활동 액센트. (2026-12-05)
- [x] T-05 [P2] 모션·접근성: Day 전환·패널 슬라이드·수치 롤, reduced motion·focus-visible·대비 AA. (2026-12-05)
- [x] T-06 [P2] 검증: Playwright before/after 스크린샷, 콘솔 0, `npm run check`·`npm test`, 키보드 플로우. (2026-12-05)

## 결과

- 4코너 HUD·활동별 패널 그릇 구현 완료(커밋 e3e1168, v0.1.6)
- 상세: [result.md](result.md)
