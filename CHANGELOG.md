# Changelog

이 파일은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/) 형식을 따르며, `z_skill_git_commit`·`z_skill_git_to_merge`가 `main`/`master` 반영 시 실제 변경 내역을 기록합니다.

## [0.1.9] - 2026-12-06

### Changed

- 패키지 매니저를 npm에서 pnpm 10.26.1로 전환하고 `packageManager` 필드로 버전을 고정
- `build`·`check` 스크립트의 내부 호출을 `pnpm run` 기반으로 변경
- `package-lock.json`을 제거하고 `pnpm-lock.yaml`을 추적 대상으로 추가
- README 설치·실행·검증 명령 안내를 pnpm 기준으로 갱신

## [0.1.8] - 2026-12-06

### Added

- `minigame` 플래그(기본 off) 게이트의 인월드 "몰래 딴짓" 이벤트: 도넛 5개 스폰·획득, 관장 순찰 NPC(4웨이포인트·시야 220/±40°·근접 70)·추격·접촉 판정
- 순수 규칙 모듈 `src/minigames/slackOff.ts`(발생·지속·감지·점수, DOM/melonJS·Math.random 비의존)와 `PatrolNpc`·`SnackToken`, 절차 도형 에셋 `patrol`·`snack`
- HUD "몰래 딴짓" 카드(남은 시간·도넛 n/5·경계 상태 calm/suspicious/chasing)
- 사서 8열 스프라이트 시트 확장과 `pickup`·`work` 액션 프레임, `playAction` 연출

### Changed

- 이벤트 중 Day 타이머는 유지하고 민원 스폰·인내심 감소만 보류, E 상호작용·모달 진입 8곳 차단 가드
- 성공 보너스(평판 +1·예산 +2)를 `DaySummary.bonusReputation`/`bonusBudget`로 결산 1회만 반영하고, 실패는 만족도 -2 후 이벤트만 종료
- 텔레메트리 `slack_off_start`/`slack_off_end` 2종 추가(로컬 전용·PII 없음)

## [0.1.7] - 2026-12-05

### Changed

- INT-20261205-002020 완료 전이: result.md 작성, T-01~T-06 완료 처리, INDEX 재작성
- spec/plan 문서 정합성 정리(인용 규약 `경로#심볼`·코드 기준 스냅샷·FR-8/AC-6 폭 규칙 확정)

## [0.1.6] - 2026-12-05

### Added

- 4코너 HUD: 중앙 상단 타이머 링·목표, 좌상 도서관·Day·페이즈, 우상 만족도 임계 게이지, 좌하 대기열 초상 칩, 우하 든 책·평판·예산
- 활동별 패널 그릇 분화: 카트 하단 시트, 서가 우측 패널, 민원 하단 대화 패널(이용자 초상), 결산 보고서+통과/재도전 도장
- 디자인 토큰 확장(타입 4단·활동 액센트 3색·만족도 임계·간격·모션)과 `uiV2` 플래그·레거시 롤백(`?uiV2=0`)
- Day 전환·패널 등장·수치 롤 모션(reduced motion 존중)

### Changed

- HUD 라벨·값·타이머 폰트를 토큰 참조로 치환하고 결산 제목에 32px 타입 적용
- HUD/DOM 계층을 4코너로 재편해 캔버스 시야 확보, 2.5D 연출과 겹치지 않도록 z-index 정리

### Fixed

- 레거시 HUD(`?uiV2=0`)에서 "든 책" 행이 누락되던 문제

## [0.1.5] - 2026-12-05

### Added

- 2.5D 사선 시점·y/z 깊이 정렬·높이 압출·접지 그림자와 순수 투영 모듈
- Camera2d 연출 리그(데드존 팔로우·포커스 줌·셰이크·Day 페이드)와 camera 플래그
- 월드 좌표 Tween·Particle·플로팅 텍스트 FX 및 고정 풀링(juice 플래그)
- 절차적 CC0 스프라이트 시트 파이프라인(사서 6프레임·이용자 10종 idle/anxious)과 sprites 폴백
- 인월드 9-slice 라벨·패널, 페이즈 색온도·비네트, iso 플래그
- 매니페스트/투영/프레임/플래그 순수 로직 테스트 4종

### Changed

- melonJS 청크 분리(manualChunks)와 에셋 매니페스트·로더 도입
- 엔티티 draw에 motion/facing/iso 옵션 전달, NPC·사서 프레임 애니메이션

### Fixed

- 도서 전달 피드백·포커스가 이용자 위치에서 발생하도록 좌표 수정
- 접지 그림자 fillEllipse 인자, iso=0 롤백, reduced-motion 가드

## [0.1.4] - 2026-12-05

### Added

- 하루 리듬 3페이즈(개관 준비·피크·마감)와 페이즈별 목표·민원 밀도·HUD 표시
- 반납함 정리(청구기호 정렬)·예약도서 매칭 업무와 전용 모달
- 단골 이용자 5명, 도서관 평판/예산 메타 진행, `localStorage` 진행 저장(`library-game.progress.v1`)

### Changed

- Day 결산에 페이즈별 완료/시도, 평판/예산 증감, 만난 단골 표시
- 민원 스폰 간격에 페이즈 배율 적용(개관 1.2 / 피크 0.75 / 마감 1.0)

### Fixed

- 저장 불가(quota·비활성) 시 메모리 폴백으로 진행 누적 유지
- 재도전에서 동일 수치로 실패해도 평판/예산이 회차별로 반영되도록 attemptId 도입

## [0.1.3] - 2026-12-04

### Added

- 공간 조작 코어 루프(집기·운반·서가 배치·청구기호 정렬·도서 찾기 전달)
- 민원 대기열·인내심·8초 응대 제한과 리스크 기반 3지 응대
- 로컬 텔레메트리·기능 플래그·절차적 효과음·주스 레이어·3단계 튜토리얼
- 청구기호 정렬 태스크, 관찰 단서 데이터, 신규 단위 테스트 30건

### Changed

- Day 타이머가 업무·응대 패널 중에도 계속 흐르도록 코어 루프 개편
- HUD에 대기 인원·인내심·든 책·응대 남은 시간 추가
- 민원 선택지 순서·ID 무작위화로 정답 사전 노출 차단

### Fixed

- NPC 유형 동기화, 키보드 E 전달 경로, 응대 중 입력 중첩 방지

## [0.1.2] - 2026-12-04

### Added

- 게임 재미·실감 개선을 위한 intent 2건(코어 루프 재설계, 하루 리듬·리얼리즘·메타)과 각 intent/spec/plan 문서 추가

## [0.1.1] - 2026-12-04

### Added

- oxlint·oxfmt 도입과 `.oxlintrc.json`·`.oxfmtrc.json` 설정으로 코드 컨벤션을 자동 강제
- `typecheck`·`lint`·`lint:fix`·`format`·`format:check`·`check` npm 스크립트 추가

### Changed

- 전체 소스·테스트를 oxfmt 기준(printWidth 100, 더블쿼트, 세미콜론, 2스페이스, 트레일링 콤마, LF)으로 정규화
- README npm 스크립트 표에 린트·포맷 명령 반영

## [0.1.0] - 2026-12-04

### Added

- 도서관 정보나루 Open API 프록시(Vite 미들웨어)와 지역·세부지역·도서관 계층 선택 UI
- melonJS 기반 Day 스테이지 게임 루프(타이머·목표·만족도·결산/재도전)
- 사서 업무 3종: KDC 서가 배치, 장서 단서로 책 찾아주기, 청구기호 라벨 부착
- 이용자 유형 10종 랜덤 민원 대응 시스템과 유형별 응대 지침 피드백
- 코드 기반 프로토타입 2D 렌더링과 AssetRegistry 교체 추상화
- 단위 테스트 99건(정규화·프록시·KDC·청구기호·민원·Day·업무·세션)
