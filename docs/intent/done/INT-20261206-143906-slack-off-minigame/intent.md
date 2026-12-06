---
id: INT-20261206-143906
title: 사서의 몰래 딴짓 — 관장 순찰 회피 미니게임
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-06
updated_at: 2026-12-06T16:42:07+09:00
---

# Intent: 사서의 몰래 딴짓 — 관장 순찰 회피 미니게임

## 문제 (Problem)

- 현재 하루 플레이는 "작업대 상호작용 → DOM 모달 4지선다/정렬"의 업무 연속이며(`src/stages/DayPlayStage.ts:710-782`, `src/ui/TaskModal.ts:27-44`), 업무 사이에 능동적 유희·긴장 완화 구간이 없다.
- 사서 아바타의 이동·공간은 업무 수행 경로로만 쓰이고(`src/entities/LibrarianAvatar.ts:75-126`), "쫓고 쫓기는" 위험-보상 놀이가 없다. `src/` 전체에 collision/collide/body 사용 0건으로 이런 상호작용은 신규 구현이다.
- 플레이어는 하루 후반으로 갈수록 같은 모달 리듬의 반복 피로를 느낀다(이 근본 문제는 `INT-20261204-191151`이 별도로 다루며, 본 intent는 그 위에 얹는 짧은 유희 루프다).

## 제안 결과 (Proposed outcome)

- 하루 중 1회(확률·쿨다운) "몰래 딴짓" 이벤트가 발생한다: 30~60초 동안 도서관 바닥에 흩어진 간식(도넛)을 줍고, 순찰하는 관장의 시야·접근을 피한다.
- 감지되면 추격이 시작되고, 잡히면 경미한 페널티(만족도 소폭 감소/시간 소모) 후 이벤트만 종료된다. 무사히 끝내면 보너스(평판·예산 소폭 증가)를 받는다.
- 이벤트 중에도 Day 타이머는 계속 흐르고, 민원 스폰만 일시 보류한다(동시 실행 차단 플래그).
- HUD에 이벤트 남은 시간·획득 수·관장 경계 상태가 표시되고, 성공/실패 피드백은 기존 `src/ui/JuiceLayer.ts:18-40`·`src/render/WorldFx.ts:141` API를 재사용한다.
- 프로토타입 1개 시나리오로 재미 가설("업무 사이 짧은 위험-보상 놀이가 반복 피로를 끊는다")을 검증한다.

## 영향 사용자 및 시스템 (Affected users and systems)

- 사용자: 사서 업무를 체험하는 데스크톱 웹 브라우저 플레이어(1280×720).
- 시스템: `src/stages/DayPlayStage.ts`(이벤트 트리거·감지 루프·결과 반영·HUD 갱신·`onDestroyEvent`/`endDay` 정리), 기존 `src/entities/LibrarianAvatar.ts`(이동 재사용), 신규 `src/entities/PatrolNpc.ts`(관장 순찰·시야), 신규 `src/minigames/slackOff.ts`(순수 규칙: 스폰·감지 판정·점수·타이머), `src/types/game.ts`(이벤트 상태·`TelemetryEventType` 확장), `src/systems/balance.ts`(보상·페널티·지속시간 상수), `src/ui/HudOverlay.ts`+`src/ui/styles.css`(이벤트 HUD), `src/assets/assetRegistry.ts`·`src/assets/spritePainter.ts`·`src/assets/spriteFrames.ts`(관장·간식 스프라이트, 외부 에셋 없이 절차 생성), `src/services/featureFlags.ts`(`minigame` 플래그), `src/services/telemetry.ts`, 신규 `tests/slackOff.test.ts`.

## 제약 (Constraints)

- melonJS 20.18.0 + Vite + TypeScript strict 유지, 신규 런타임 의존성 0.
- 외부 이미지/사운드 에셋 추가 금지 — 기존 `spritePainter`/`assetRegistry` 절차 생성(고정 8열·11행 시트 레이아웃 확장, `src/assets/spriteFrames.ts:5-31`) 또는 코드 도형 폴백.
- 물리 엔진 도입 금지 — 기존 관례(`nearRect`, `src/stages/DayPlayStage.ts:784-800`)로 감지/추격 구현.
- Day 타이머·만족도·평판·예산·KDC·이용자/민원 데이터 계약을 깨지 않는다.
- `.env` 시크릿(`DATA4LIBRARY_API_KEY`)을 코드·로그·커밋·표준출력에 노출하지 않는다.
- 데스크톱 키보드 기준, 모바일·터치 범위 밖.
- `minigame` 기능 플래그 기본 off로 기존 루프와 공존·즉시 롤백.
- 순수 규칙은 DOM/melonJS 비의존으로 분리하고 node 환경 Vitest + 시드 PRNG로 검증한다(`vite.config.ts:18-21`, `tests/holdTask.test.ts:25-31`).

## 배경 · 결정 · 참조 (Context handoff)

- 원 요구: "Slackman (2005, Solo Pixel) — 사무실에서 몰래 도넛을 먹는 게임 … 이거 맞아 이런거 넣으면 재밌지않을까? 책 줍기 라던가? 별로인가? @z_skill_intent_create 해서" (출처: 대화 요청 2026-12-06)
- D-01: 분해 — 그룹 1/1(규칙 엔진·인월드 진입·감지·보상 반영·HUD·에셋) 묶음 — 근거: ④ 의존 관계(규칙·진입·결과가 동일 루프/파일에 걸쳐 단독 완료·독립 검증 불가) / 폐기 대안: 규칙 엔진과 연출·보상을 2개 intent로 분리.
- D-02: 테마는 "사서의 몰래 딴짓"으로 확정(사용자 지정) — 근거: 기존 사서 아바타·도서관 공간 재사용, '업무 체험' 톤 유지 / 폐기 대안: 이용자 잠입(역할 반전), 단순 책 줍기 액션.
- D-03: 진입은 하루 중 랜덤 이벤트 30~60초(사용자 지정), 기본 45초를 밸런스 상수로 둔다 — 근거: 코어 루프를 방해하지 않는 리듬 브레이크 / 폐기 대안: 자발적 휴식 버튼, 별도 스테이지.
- D-04: 결과는 가벼운 페널티+보너스(사용자 지정) — 근거: 위험-보상 성립, 이탈 위험 최소 / 폐기 대안: 페널티 없음, 강한 페널티.
- D-05: 실패 시 이벤트만 종료되고 하루는 계속된다(즉시 게임오버 없음) — 근거: 체험형 게임의 좌절 최소화 / 폐기 대안: 하루 실패 처리.
- D-06: 구현은 DOM 모달이 아니라 인월드 이벤트로 한다 — 근거: 회피 놀이에 이동이 필수 / 폐기 대안: 모달 미니게임.
- D-07: 감지·추격은 거리/시야각 순수 함수로 구현하고 `src/minigames/slackOff.ts`에 분리한다 — 근거: `DayPlayStage`(1,817줄) 비대화 방지·테스트 가능 / 폐기 대안: Stage 내부 구현.
- D-08: 보상/페널티 수치는 `balance.ts` 상수로 두고 텔레메트리 이벤트를 추가한다 — 근거: 밸런싱·재미 검증 하네스 연동 / 폐기 대안: 하드코딩.
- D-09: `minigame` 기능 플래그 기본 off, 프로토타입 1 시나리오로 한정한다 — 근거: 회귀 안전·범위 통제 / 폐기 대안: 상시 on.
- D-10: 착수 순서는 코어 루프 재설계(`INT-20261204-191151`) 이후로 한다 — 근거: 동일 파일(`DayPlayStage`)·공간 조작/동시성 기반 위에 얹어야 재작업 없음 / 폐기 대안: 병행 착수.
- 용어: 이벤트=몰래 딴짓 발생 구간, 관장=순찰 NPC(상사), 감지=시야/근접 판정, 딴짓=간식 줍기.
- 참조: `src/stages/DayPlayStage.ts:277` 단일 Stage, `:710-782` 상호작용 디스패치, `:784-800` `nearRect`, `:1712` 결산 전환, `:1721-1746` `refreshHud`.
- 참조: `src/entities/LibrarianAvatar.ts:75-126` 입력 폴링·좌표 클램프 이동(물리 없음), `:35` speed 260.
- 참조: `src/ui/TaskModal.ts:27-44` 모달 계약, `src/ui/dom.ts:12-50` `el()`, `src/ui/JuiceLayer.ts:18-40`, `src/render/WorldFx.ts:141`.
- 참조: `src/types/game.ts:64-70` TaskKind 닫힌 유니온, `src/systems/balance.ts:5-18` 상수, `src/services/featureFlags.ts:5-26` 플래그, `src/assets/assetRegistry.ts:26-35` AssetKey, `src/assets/spriteFrames.ts:5-31` 시트 레이아웃.
- 참조: `vite.config.ts:18-21` vitest node env, `tests/holdTask.test.ts:25-31` 시드 PRNG 패턴.
- 참조: `docs/intent/active/INT-20261204-191151-core-loop-redesign/intent.md` 코어 루프 재설계(선행 의존).
- 범위 밖·전제: 모바일·터치, 외부 에셋, 다중 시나리오·난이도 단계, 장기 최고점수 저장, 사운드 신규 제작. 전제: `INT-20261204-191151` 완료 후 착수, `minigame` 플래그 off 기본.
- 환경·재현: macOS, Node 22.22.0, `npm run dev`(포트 5173), `npm run check`, `npm test`, `npm run build`. 재현: `minigame` 플래그 on 후 하루 플레이 중 이벤트 발생 확인.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 후, T-01 순수 규칙 → T-02 관장 순찰·감지 → T-03 이벤트 트리거·HUD → T-04 보상·페널티·텔레메트리 → T-05 에셋·연출 → T-06 검증 순으로 구현한다. 착수 전 `INT-20261204-191151`의 공간 조작 완료 여부와 `DayPlayStage` 충돌을 확인한다.
- 관련 intent: INT-20261204-191151

## 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)

- [x] T-01 [P2] 순수 규칙 모듈 `src/minigames/slackOff.ts`: 이벤트 발생·지속·점수·감지 판정 + `tests/slackOff.test.ts`(시드 PRNG). (2026-12-06)
- [x] T-02 [P2] 관장 순찰 NPC(`src/entities/PatrolNpc.ts`): 순찰 경로·시야/근접 감지·추격. (2026-12-06)
- [x] T-03 [P2] 이벤트 트리거·HUD: `DayPlayStage` 발생/종료·동시 실행 차단 플래그, `HudOverlay` 남은 시간·획득 수. (2026-12-06)
- [x] T-04 [P2] 보상·페널티·텔레메트리: `balance.ts` 상수, 결과 반영, `TelemetryEventType` 확장. (2026-12-06)
- [x] T-05 [P2] 에셋·연출: 관장·간식 절차 스프라이트, 성공/실패 피드백(`JuiceLayer`·`WorldFx`). (2026-12-06)
- [x] T-06 [P2] 검증: `npm run check`·`npm test`·`npm run build`, `minigame` on 브라우저 시나리오 1회. (2026-12-06)

## 결과

- 신규 3·수정 9(총 12파일)로 순수 규칙(`src/minigames/slackOff.ts`)·관장 순찰 NPC·이벤트 트리거/HUD·보상·페널티·텔레메트리를 구현했고, `minigame` 플래그 기본 off로 기존 루프와 공존한다.
- `npm run check`·`npm test`(23파일 232건)·`npm run build` exit 0, 브라우저 `?minigame=1` 3런 콘솔 error 0·이벤트 1회 발생·보상 1회 반영, `?minigame=0`에서 `slack_off_*` 0건.
- 정합성 게이트 `조건부-실행`/1-pass **PASS_WITH_NOTES**(FR-01~14·AC-01~12 전량 충족, 비차단 근거).
- 상세: [result.md](result.md)
