# Changelog

이 파일은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/) 형식을 따르며, `z_skill_git_commit`·`z_skill_git_to_merge`가 `main`/`master` 반영 시 실제 변경 내역을 기록합니다.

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
