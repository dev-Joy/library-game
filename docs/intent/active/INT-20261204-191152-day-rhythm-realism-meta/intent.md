---
id: INT-20261204-191152
title: 사서 게임 하루 리듬·리얼리즘 업무·메타 진행 확장
status: active
priority: P2
created: 2026-12-04
updated: 2026-12-05
updated_at: 2026-12-04T19:16:30+09:00
---

# Intent: 사서 게임 하루 리듬·리얼리즘 업무·메타 진행 확장

## 문제 (Problem)

- 현재 하루는 균일한 타이머와 3종 퀴즈의 반복이라 리듬·맥락·장기 동기가 약하다.
- 실제 사서 업무(반납·예약·연체·서가 읽기·프로그램)와 단골 이용자·평판/예산 같은 세계가 없어 2일차 이후 플레이 동기가 떨어진다.

## 제안 결과 (Proposed outcome)

- 하루가 개관 준비 → 피크 → 마감 3페이즈로 리듬을 갖는다.
- 반납함 정리, 예약도서 선반, 연체/분실 안내, 서가 읽기(순서 오류 찾기), 프로그램 접수 등 실제 업무가 단계적으로 추가된다.
- 단골 이용자·동료 사서·관장 목표, 도서관 평판/예산, 장서 확충(KDC 분야 투자), Day 이벤트가 진행감을 만든다.
- Day 7 단위 사건과 도서관 성장으로 장기 목표가 생긴다.

## 영향 사용자 및 시스템 (Affected users and systems)

- 사용자: 사서 업무를 체험하는 플레이어(데스크톱 웹 브라우저).
- 시스템: `src/systems/dayCycleSystem.ts`(페이즈·평가), `src/stages/DayPlayStage.ts`(업무 트리거·HUD), `src/state/gameSession.ts`(진행 저장), `src/data/patrons.ts`(단골·민원), 신규 반납/예약/연체/서가 읽기 시스템, `src/ui/*`, `src/assets/assetRegistry.ts`, `tests/*`.

## 제약 (Constraints)

- intent 1의 새 코어 루프(공간 조작·대기열·시간 압박) 위에서 동작해야 한다.
- 기존 정보나루 연동·KDC·10유형 데이터 계약을 유지한다.
- 1차는 리얼리즘 업무 2종(반납함·예약도서)과 단골 NPC·평판/예산까지로 제한하고, 장서 확충·Day 이벤트는 후속으로 둔다.
- 진행 저장은 서버 없이 `localStorage`로 처리하는 방안을 우선 검토한다.
- 모바일·멀티플레이·실제 도서관 행정 시스템 연동은 범위 밖이다.

## 배경 · 결정 · 참조 (Context handoff)

- 원 요구: "게임인데 너무 재미가없고 실감나지도 않는데 좋은 아이디어가 없니? 너가 게임전문가라고 가정하고 어떤 도구를 사용해서 단계를 밟아서 재밌게할건지 얘기해봐" → "그 내용을 @z_skill_intent_create 해서 만들어줄래?" (출처: 대화 요청 2026-12-04) (공통 — INT-20261204-191151)
- D-01: 기존 melonJS 20.18.0 + Vite + TypeScript strict 스택과 정보나루·KDC 10대분류·10개 이용자 유형 데이터 계약을 유지한다 — 근거: 기존 검증 자산 재사용·회귀 위험 최소화 / 폐기 대안: 엔진·데이터 모델 교체. (공통 — INT-20261204-191151)
- D-02: 분해 — 그룹 2/2(하루 3페이즈·리얼리즘 업무·단골 NPC·평판/예산·장서 확충/Day 이벤트) 묶음 — 근거: ④ 의존 관계(코어 루프/대기열 없이는 페이즈·업무 확장의 체감과 검증이 성립하지 않아 intent 1 완료 후 착수) / 폐기 대안: 기존 퀴즈 루프에 페이즈만 추가.
- D-03: 하루를 개관 준비→피크→마감 3페이즈로 나눈다 — 근거: 균일 타이머는 리듬이 없음 / 폐기 대안: Day 길이만 증가.
- D-04: 리얼리즘 업무는 반납함·예약도서를 1차로 하고 연체/분실·서가 읽기·프로그램 접수는 후속으로 단계 도입한다 — 근거: 실제 업무 빈도와 구현 비용 / 폐기 대안: 5종 동시 도입.
- D-05: 메타는 단골 NPC+평판/예산을 1차로 하고 장서 확충(KDC 투자)·Day 7 이벤트는 후속으로 둔다 — 근거: 구현 비용 대비 체감 / 폐기 대안: 전체 메타 동시 도입.
- D-06: 진행 저장은 `localStorage` 기반을 우선 검토한다 — 근거: 단일 플레이어·서버 불필요 / 폐기 대안: 저장 없이 세션 유지.
- D-07: intent 1 완료 후 착수한다 — 근거: 새 코어 루프의 페이즈·대기열 위에서만 리듬이 성립 / 폐기 대안: 기존 루프에 페이즈만 추가.
- D-08: 리얼리즘은 실제 사서 업무의 동사를 우선하되 결과·행정 절차는 단순화한다 — 근거: 재미 우선·구현 비용 통제 / 폐기 대안: 행정 절차 완전 재현.
- 참조: `src/systems/dayCycleSystem.ts:10` — Day1 120초/8건, Day 증가 시 +15초(최대 180초)·+2건, 민원 간격 18~60초.
- 참조: `src/systems/dayCycleSystem.ts:71` — `summarize`가 정확도·민원점수·만족도를 산출.
- 참조: `src/systems/dayCycleSystem.ts:82` — 통과 조건 `completed >= targetTasks && satisfaction >= 60`.
- 참조: `src/stages/DayPlayStage.ts:149` — `update`가 Day 틱·민원 스폰·업무/민원 트리거를 처리.
- 참조: `src/stages/DayPlayStage.ts:207` — `buildScene`이 서가 10개·작업대 3개·NPC 3명을 배치.
- 참조: `src/stages/DayPlayStage.ts:451` — `endDay`가 `summarize`→`withSummary`→DaySummary 전환.
- 참조: `src/state/gameSession.ts:11` — `createGameSession` 초기값(day 1, satisfaction 100, outcomes/history 빈 배열).
- 참조: `src/state/gameSession.ts:70` — `sessionStore` 메모리 전용, 영속화 없음.
- 참조: `src/data/patrons.ts:14` — `PATRON_TYPES` 10종, `:60` — `COMPLAINTS` 13건.
- 참조: `src/types/game.ts:30` — `Complaint`는 situation+choices(3~4개) 구조.
- 참조: `src/assets/assetRegistry.ts:353` — `paintAsset` 단일 렌더링 진입점, `:345` 교체 가능.
- 참조: `src/stages/DayPlayStage.ts:246` — 화면 NPC 3명은 Day에 따라 `PATRON_TYPES`를 순환 배치하고 응대 시 `markPatronServed`로 표시만 바뀐다.
- 범위 밖·전제: 모바일·터치, 멀티플레이, 서버 저장, 실제 도서관 행정 시스템 연동, 그래픽 에셋 최종 교체. 전제: intent 1의 코어 루프 완료.
- 환경·재현: macOS, Node 22.22.0, `npm run dev`(포트 5173), `npm test`(9파일 99건), `npm run build`, 기존 번들 `dist/assets/index-w742m27d.js` 1,053,733 bytes. (공통 — INT-20261204-191151)
- 인계 지시: intent 1 완료 후 `z_skill_intent_to_specplan`으로 spec/plan 작성, T-01(3페이즈) → T-02(반납·예약) → T-03(연체·서가 읽기) → T-04(단골·평판/예산) → T-05(장서 확충·이벤트) 순으로 구현한다.
- 관련 intent: INT-20261204-191151

## 미해결 질문 (Open questions)

- [x] 1차 리얼리즘 업무 2종을 반납함+예약도서로 확정할지, 아니면 연체/분실·서가 읽기·프로그램 접수 중 다른 우선순위를 원하는지? → 답변: 반납함 + 예약도서로 확정 (2026-12-04)
- [x] 메타 1차 범위를 단골 NPC+평판/예산으로 확정할지, 장서 확충·Day 7 이벤트까지 포함할지? → 답변: 단골 NPC + 평판/예산까지 1차 포함 (2026-12-04)

## 작업 (Tasks)

- [x] T-01 [P1] 3페이즈 Day 구조: 개관 준비·피크·마감, 페이즈별 목표·민원 밀도·HUD 표시. (2026-12-05)
- [x] T-02 [P1] 반납함·예약도서 업무: 반납 카트 정렬, 예약 선반 매칭. (2026-12-05)
- [ ] T-03 [P2] 연체/분실 안내 + 서가 읽기(순서 오류 찾기). — 2차 릴리스
- [x] T-04 [P2] 단골 이용자·동료/관장 NPC, 도서관 평판/예산. (2026-12-05)
- [ ] T-05 [P2] 장서 확충(KDC 분야 투자)·Day 7 이벤트. — 2차 릴리스
- [x] T-06 [P2] `localStorage` 진행 저장(검토 후). (2026-12-05)
- [x] T-07 [P2] 검증·플레이테스트: Day 리듬 체감, 재도전율, 세션 길이. (2026-12-05)
- 1차 릴리스 완료(2026-12-05): T-01·T-02·T-04·T-06·T-07 / Vitest 196건·build·브라우저 콘솔 0건·정합성 PASS_WITH_NOTES / 2차(T-03·T-05) 후속
