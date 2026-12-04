---
id: INT-20261204-191151
title: 사서 게임 코어 루프 재설계: 공간 조작·동시성·게임 필
status: active
priority: P2
created: 2026-12-04
updated: 2026-12-04
updated_at: 2026-12-04T23:45:52+09:00
---

# Intent: 사서 게임 코어 루프 재설계: 공간 조작·동시성·게임 필

## 문제 (Problem)

- 현재 코어 루프는 작업대 클릭 → 4지선다 모달 → 정답 판정 구조로, 사서 업무의 몸짓·긴장·우선순위 판단이 없다. 모달이 열린 동안 Day 타이머가 정지해 압박감도 사라진다.
- 플레이어(사서 업무 체험 이용자)는 게임을 "도서관 상식 퀴즈"로 느끼며, 2일차 이후 반복 피로가 크다.

## 제안 결과 (Proposed outcome)

- 사서 캐릭터의 이동이 업무 수행의 핵심이 된다: 책을 집어 나르고, 서가에 꽂고, 청구기호 순으로 정렬하고, 이용자에게 전달한다.
- 민원 이용자가 카운터에 대기하고 인내심 게이지가 줄어들며, 응대 중에도 시간이 흐른다. 플레이어는 누구를 먼저 응대할지, 업무를 잠시 양해 구할지 판단한다.
- 응대는 단일 정답 대신 관찰 단서 + 톤/행동 선택의 리스크 판단이 된다.
- 행동마다 효과음·트윈·플로팅 텍스트·NPC 반응이 즉시 피드백한다.
- 계측과 5명 플레이테스트로 세션 길이·취소율·재도전율을 확인한다.

## 영향 사용자 및 시스템 (Affected users and systems)

- 사용자: 사서 업무를 체험하는 플레이어(데스크톱 웹 브라우저).
- 시스템: `src/stages/DayPlayStage.ts`(코어 루프·모달·타이머), `src/entities/LibrarianAvatar.ts`(이동), `src/entities/BookshelfZone.ts`(서가 클릭), `src/entities/PatronNpc.ts`, `src/tasks/*`(업무 3종), `src/systems/complaintSystem.ts`(대기열·판정), `src/ui/TaskModal.ts`·`src/ui/ComplaintModal.ts`·`src/ui/HudOverlay.ts`, `src/assets/assetRegistry.ts`(렌더링), `src/data/patrons.ts`(10유형·13민원), `src/state/gameSession.ts`, `tests/*`.

## 제약 (Constraints)

- 기존 `melonJS` 20.18.0 + Vite + TypeScript strict 스택을 유지하고 신규 의존성은 최소화한다(사운드는 Web Audio 또는 경량 라이브러리).
- 기존 도서관 정보나루 연동, KDC 10대분류, 10개 이용자 유형·13건 민원 데이터 계약을 깨지 않는다.
- `.env`의 `DATA4LIBRARY_API_KEY`를 포함한 시크릿을 코드·로그·커밋·표준출력에 노출하지 않는다.
- 1차는 데스크톱 키보드/마우스 기준으로 하고 모바일·터치 입력은 범위 밖으로 둔다.
- 그래픽은 기존 코드 기반 프로토타입을 유지하고, 효과음은 CC0/무료 라이선스만 사용한다(에셋 교체는 후속).
- 세션 저장/이어하기는 이번 범위가 아니며, 기존 `sessionStore`의 메모리 상태를 유지한다.

## 배경 · 결정 · 참조 (Context handoff)

- 원 요구: "게임인데 너무 재미가없고 실감나지도 않는데 좋은 아이디어가 없니? 너가 게임전문가라고 가정하고 어떤 도구를 사용해서 단계를 밟아서 재밌게할건지 얘기해봐" → "그 내용을 @z_skill_intent_create 해서 만들어줄래?" (출처: 대화 요청 2026-12-04)
- D-01: 기존 melonJS 20.18.0 + Vite + TypeScript strict 스택과 정보나루·KDC 10대분류·10개 이용자 유형 데이터 계약을 유지한다 — 근거: 기존 검증 자산 재사용·회귀 위험 최소화 / 폐기 대안: 엔진·데이터 모델 교체.
- D-02: 분해 — 그룹 1/2(공간 조작·민원 동시성·응대 리스크·게임 필·계측) 묶음 — 근거: ④ 의존 관계(필·계측의 수용 기준이 새 코어 루프 위에서 성립하고, 대기열·응대는 동일 루프/시간 시스템을 공유해 분리 시 재작업 발생) / 폐기 대안: 필·계측을 독립 intent로 분리.
- D-03: 재미 가설을 "바쁘지만 통제 가능한 느낌"으로 정의한다 — 근거: 제안의 핵심이 속도·정확도·친절도의 트레이드오프에 있음 / 폐기 대안: 콘텐츠 양·그래픽 품질만 증대.
- D-04: 코어 루프를 '클릭→4지선다'에서 '이동·집기·나르기·정렬·전달'의 공간 조작으로 전환한다 — 근거: 아바타 이동이 결과에 영향을 주지 않아 장식에 머묾 / 폐기 대안: 퀴즈 콘텐츠 확장.
- D-05: 민원 대기열+인내심 게이지를 도입하고 모달 중 시간 정지를 제거한다 — 근거: 시간 정지가 긴장·우선순위 판단을 제거 / 폐기 대안: 팝업 유지+타이머만 계속.
- D-06: 응대를 단일 정답에서 관찰 단서+톤/행동 리스크 선택으로 확장한다 — 근거: 정답 맞히기는 판단의 재미가 없음 / 폐기 대안: 기존 4지선다 유지.
- D-07: 1차 버티컬 슬라이스에 주스 패스(효과음·트윈·플로팅 텍스트·NPC 반응)와 계측/플레이테스트를 포함한다 — 근거: 코어 루프와 피드백을 함께 검증해야 '재미' 가설을 확인 가능 / 폐기 대안: 주스·계측을 독립 intent로 분리.
- D-08: 도구는 Tiled(맵), Aseprite/CC0 에셋(스프라이트), Web Audio/Howler(사운드), Figma(페이퍼 프로토타입), Google Sheets(밸런싱), Vitest/Playwright/Chrome DevTools(검증), 5명 think-aloud(플레이테스트)를 사용한다 — 근거: 현재 스택 재사용·최소 의존성 / 폐기 대안: 새 엔진 도입.
- D-09: 이번 intent는 1차 버티컬 슬라이스로 한정하고, 하루 리듬·리얼리즘·메타는 별도 intent에서 다룬다 — 근거: 코어 루프 가설을 먼저 검증 / 폐기 대안: 전체 로드맵 단일 intent.
- D-10: T-06을 "5명 플레이테스트"에서 "재미 검증 하네스(퍼널 지표 뷰·밸런스 오버라이드·헤드리스 봇 3전략) + 5명 think-aloud"로 확장한다 — 근거: 텔레메트리와 밸런스 초안 상수는 이미 있으나 이를 읽고 조정하는 루프가 없어 재미 가설을 검증할 수 없음 / 폐기 대안: 별도 검증 intent 신설(중복·게이트 분산) 또는 육안 플레이테스트만 유지.
- 참조: `src/stages/DayPlayStage.ts:154` — `interactionActive` 동안 `tick`·`maybeSpawn`을 호출하지 않아 모달 중 시간이 정지한다.
- 참조: `src/stages/DayPlayStage.ts:287` — `startTask`가 업무 종류별 라운드를 생성하고 모달로 진입한다.
- 참조: `src/stages/DayPlayStage.ts:324` — `runTask`가 `modal.open` 결과 choiceId로 정답을 판정하고 만족도를 조정한다.
- 참조: `src/stages/DayPlayStage.ts:373` — `runComplaint`가 민원 모달을 await하고 `resolveComplaint`로 판정한다.
- 참조: `src/systems/complaintSystem.ts:97` — `maybeSpawn`이 활성/대기 민원이 있으면 새 민원을 스폰하지 않는다(순차 1건).
- 참조: `src/systems/complaintSystem.ts:147` — `resolveComplaint`가 선택지의 `isRecommended`·`satisfactionDelta`를 확정한다.
- 참조: `src/entities/LibrarianAvatar.ts:29` — 이동 속도 `speed = 260`(px/s), 경계는 `:70` `{x:20, y:150, width:1240, height:540}`.
- 참조: `src/entities/BookshelfZone.ts:24` — 서가 클릭 콜백이 `onClick(mainClass)`를 호출하지만 `src/stages/DayPlayStage.ts:280` 핸들러는 하이라이트·힌트만 갱신해 업무와 미연동이다.
- 참조: `src/ui/TaskModal.ts:71` — 모달 `open`이 오버레이 DOM을 생성하고 서가 121·검색 144·라벨 188 분기에서 선택지를 렌더링한다.
- 참조: `src/tasks/shelvingTask.ts:39` — `createShelvingRound`가 무작위 도서 1권+KDC 4지선다를 생성한다.
- 참조: `src/tasks/bookSearchTask.ts:74` — `createSearchRound`가 정답 1권+단서 1~2개+후보 3~4권을 생성한다.
- 참조: `src/tasks/callNumberLabelTask.ts:52` — `createLabelRound`가 장서 1권+청구기호 라벨 4지선다를 생성한다.
- 참조: `src/data/patrons.ts:14` — `PATRON_TYPES` 10종, `:60` — `COMPLAINTS` 13건.
- 참조: `src/systems/dayCycleSystem.ts:10` — Day1 120초/8건, Day 증가 시 +15초(최대 180초)·+2건, 민원 간격 18~60초.
- 참조: `src/systems/dayCycleSystem.ts:82` — 통과 조건은 `completed >= targetTasks && satisfaction >= 60`.
- 참조: `src/stages/DayPlayStage.ts:365` — 업무 정답 +2(도서찾기 +3), 오답 -3.
- 참조: `src/assets/assetRegistry.ts:353` — `paintAsset`이 모든 엔티티 그리기의 단일 진입점이며 `:345` `setAssetPainter`로 교체 가능하다.
- 참조: `src/state/gameSession.ts:70` — `sessionStore`는 메모리 단일 객체+구독자 Set 기반(영속화 없음).
- 참조: 사운드 — `src/` 전체 `audio|sound|sfx|howl` 검색 결과 0건(없음).
- 참조: 저장 — `src/systems/progressStore.ts:5` `PROGRESS_STORAGE_KEY='library-game.progress.v1'`(localStorage, 미가용 시 메모리 폴백, `:148`·`:166` 저장) — 작성 시점 "저장 0건" 기록은 이후 구현으로 대체됨.
- 참조: 계측 — `src/services/telemetry.ts:8` `TELEMETRY_STORAGE_KEY='library-game.telemetry.v1'`, `:9` `TELEMETRY_MAX_EVENTS=500`; 9종 이벤트(`session_start`·`task_*`·`complaint_*`·`day_end`·`retry`)를 쌓지만 집계·열람 화면은 0건.
- 참조: 밸런스 — `src/systems/balance.ts:5` `PATIENCE_MIN_MS=20_000`·`:7` `RESPONSE_LIMIT_MS=8_000`·`:10` `MAX_WAITING=4` 초안 상수, 모듈 주석에 "T-06 결과에 따라 조정" 명시.
- 참조: 플래그 — `src/services/featureFlags.ts:5` `FeatureFlag = "spatial" | "audio" | "telemetry" | "juice"` + URL 쿼리/localStorage 오버라이드 패턴(밸런스 오버라이드에 재사용).
- 범위 밖·전제: 모바일·터치, 멀티플레이, 외부 배포 인프라, 실제 도서관 행정 시스템 연동, 세션 저장/이어하기, 그래픽 에셋 최종 교체. 전제: 데스크톱 최신 브라우저와 기존 정보나루 API 키.
- 환경·재현: macOS, Node 22.22.0, `npm run dev`(포트 5173), `npm test`(9파일 99건), `npm run build`, 기존 번들 `dist/assets/index-w742m27d.js` 1,053,733 bytes.
- 인계 지시: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성하고 미해결 질문을 확정한 뒤, T-01(계측) → T-02(공간 조작) → T-03(대기열) → T-04(응대 리스크) → T-05(주스) → T-06(플레이테스트) 순으로 구현한다.
- 관련 intent: INT-20261204-191152

## 미해결 질문 (Open questions)

- [x] 1차 그래픽/사운드 수준: 기존 코드 기반 그래픽 유지 + CC0 효과음만 도입할지, 아니면 CC0 스프라이트/타일셋까지 교체할지? → 답변: 코드 그래픽 유지 + CC0 효과음만 도입 (2026-12-04)
- [x] 민원 인내심/응대 제한 시간의 초기값을 인내심 20~40초·응대 8초로 시작할지, 다른 기준을 원하는지? → 답변: 인내심 20~40초·응대 8초로 시작 (2026-12-04)

## 작업 (Tasks)

- [x] T-01 [P1] 재미 가설 계측 기반선 구축: 세션 길이·업무 시작/취소·민원 스킵·재도전 이벤트를 로컬 telemetry로 기록.
- [x] T-02 [P1] 공간 조작 전환: 서가 배치(책 집기→서가 이동), 청구기호 정렬(반납 카트), 책 찾아주기(서가 이동→이용자 전달).
- [x] T-03 [P1] 민원 동시성: 카운터 대기열·인내심 게이지·응대 중 시간 흐름·우선순위 선택·이탈 페널티.
- [x] T-04 [P1] 응대 리스크 선택: 관찰 단서, 톤/행동 선택, 유형별 효과 차등.
- [x] T-05 [P1] 주스 패스: 효과음 5종, 트윈, 플로팅 텍스트, NPC 표정/말풍선, 카메라 연출.
- [ ] T-06 [P2] 재미 검증 하네스 + 밸런싱·플레이테스트: `?debug=funnel` 퍼널 뷰(세션→첫 업무→첫 민원→Day 종료→재도전 전환율·Day별 이탈 지점), `balance.ts` 쿼리 오버라이드(`?patience=30&response=6&waiting=3`), 느림·보통·공격적 3전략 헤드리스 봇(신규 의존성 0, Vitest), 5명 think-aloud 2회와 "억울했다" 원인 귀속(내 조작/내 선택/난이도) 분류로 상수 확정.
- [x] T-07 [P2] 회귀 검증: Vitest 순수 로직, Playwright 주요 플로우, 60fps, 키보드 접근성. — 2026-12-04 검증: lint/typecheck/129 tests/build exit 0, 브라우저 주요 흐름·콘솔 error 0·120fps·키보드 E 전달 확인
