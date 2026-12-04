# Plan: 도서관 정보나루 기반 melonJS 사서 업무 체험 게임
- Intent: [INT-20261203-004114](intent.md) | Tier: 3 | 작성일: 2026-12-03
- Intent updated_at: 2026-12-03T14:36:53+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 3 (Strict)**
- **산정 근거**:
  1. **그린필드 신규 아키텍처 구축**: 소스 코드·빌드 설정이 전혀 없는 저장소에 Vite + TypeScript + `melonjs` v20.x 프런트엔드와 로컬/백엔드 API 프록시 구조를 신규 설계·구현한다.
  2. **보안·자격증명 경계 포함**: 루트 `.env` (76 bytes) 내 도서관 정보나루 API 인증키를 `.gitignore` 및 프록시 계층으로 완전 격리해야 하므로 보안 검증이 필수다.
  3. **복합 도메인 및 F-E 상호작용**: 외부 Open API 계층 선택·장서 세션 공유, `melonJS` 2D 캔버스 렌더링, 하루 일과(Day) 루프, 사서 업무 3종, 10개 이용자 유형 랜덤 민원 시스템이 결합되어 전수 빌드·정적 분석·단위 테스트·브라우저 검증이 필요하다.

## 2. 실행 순서 (Steps)
### Step 1. 프로젝트 스캐폴딩 및 보안 기초 설정
- **목표**: Vite + TypeScript + `melonjs` + `vitest` 기반 그린필드 프로젝트 초기화 및 `.env` 보안 차단 구성(환경: macOS, Node.js `v22.22.0`, npm `11.12.1`, pnpm `10.26.1`).
- **산출물**: `.gitignore`(`.env`, `node_modules/`, `dist/` 포함), `package.json`, `tsconfig.json`(`strict: true`), `vite.config.ts`, `index.html`, `src/main.ts` 기본 엔트리.
- **검증**: `git status`에서 `.env` 미노출 확인, 패키지 설치 및 `tsc --noEmit` Exit Code 0, `npm run dev` / `npm run build` 정상 구동.
- **롤백**: 그린필드 초기 생성 파일 제거(`git clean -fd`, 단 `.env`·`이용자유형별응대지침.jpeg`·`docs/` 제외).

### Step 2. 로컬/백엔드 프록시 및 정보나루 API 정규화 모듈 구현
- **목표**: Vite dev/preview 서버 미들웨어(또는 경량 Node 서버)로 `/api/library/libs`(`libSrch`), `/api/library/items`(`itemSrch`), `/api/library/popular`(`loanItemSrch`) 프록시 구현.
- **산출물**: `server/data4libraryProxy.ts`, `server/normalize.ts`, `src/services/libraryApi.ts`, `src/types/library.ts`.
- **검증**: 단위 테스트(`vitest`)로 단일 객체/배열 정규화·오류 응답 시크릿 미노출·메모리 캐시 히트 검증, 로컬 프록시 실호출 확인(키 미노출).
- **롤백**: `server/` 및 `src/services/libraryApi.ts` 원복.

### Step 3. 도메인 데이터·게임 세션 스토어·KDC/청구기호 순수 로직 구현
- **목표**: `이용자유형별응대지침.jpeg` 10개 이용자 유형 데이터, KDC 대분류(`000`~`900`) 매핑, 청구기호(KDC 분류기호 + 저자기호) 생성·검증기, `GameSession` 상태 관리, `DayCycleSystem` 순수 로직 구현.
- **산출물**: `src/data/patrons.ts`, `src/data/regions.ts`, `src/data/kdc.ts`, `src/types/game.ts`, `src/state/gameSession.ts`, `src/tasks/callNumberLogic.ts`, `src/systems/dayCycleSystem.ts`.
- **검증**: `vitest` 단위 테스트로 10개 이용자 유형 커버리지, KDC 분류(`class_no` 누락 폴백 포함), 청구기호 생성/검증, Day 점수·만족도·종료 판정 전수 통과.
- **롤백**: 해당 `src/data/`, `src/state/`, `src/systems/` 신규 모듈 원복.

### Step 4. 도서관 계층 선택 UI 및 소장 도서 세션 연동
- **목표**: 게임 시작 전 `지역 > 세부지역 > 도서관`(예: `서울 > 관악구 > 성현동작은도서관`) 계층 선택 모달 구현 및 선택 도서관 장서 로드·세션 공유·에러 복구 UI 구현.
- **산출물**: `src/ui/LibrarySelectorModal.ts`, `src/ui/styles.css`.
- **검증**: 계층 선택 → 프록시 조회 → 장서 로드 완료 후 HUD에 선택 도서관명·장서 수 표시 확인, 장서 0건/API 오류 시 안내 및 재선택 동작 확인.
- **롤백**: `src/ui/LibrarySelectorModal.ts` 및 진입 연결부 원복.

### Step 5. `melonJS` 코어, `AssetRegistry` 및 하루 일과(Day) 스테이지 구현
- **목표**: `melonJS` `Application`·`Stage`·`Renderable` 기반 도서관 2D 공간(데스크, 북트럭, KDC 서가 구역, 라벨 작업대, 이용자 동선)을 프로토타입 2D 그래픽으로 렌더링하고 `AssetRegistry` 교체 추상화 적용. Day 시작·진행·결산 스테이지 전환 구현.
- **산출물**: `src/assets/assetRegistry.ts`, `src/stages/DayPlayStage.ts`, `src/stages/DaySummaryStage.ts`, `src/entities/LibrarianAvatar.ts`, `src/entities/BookshelfZone.ts`, `src/entities/PatronNpc.ts`, `src/ui/HudOverlay.ts`.
- **검증**: 캔버스 정상 렌더링, 캐릭터 이동/상호작용, Day 타이머 종료 시 `onDestroyEvent` 정리 및 결산 화면 전환 확인.
- **롤백**: `src/assets/`, `src/stages/`, `src/entities/` 원복.

### Step 6. 사서 업무 3종(서가 배치·책 찾아주기·청구기호 라벨 부착) 구현
- **목표**: `GameSession`의 실제 소장 도서 데이터를 소비하는 사서 업무 3종 인터랙션 및 미니게임 구현.
- **산출물**: `src/tasks/shelvingTask.ts`, `src/tasks/bookSearchTask.ts`, `src/tasks/callNumberLabelTask.ts`, `src/ui/TaskModal.ts`.
- **검증**: 각 업무별 정답/오답 판정, 피드백 표시, 일일 목표 업무 카운트·점수 반영 단위 테스트 및 인터랙션 확인.
- **롤백**: `src/tasks/` 및 `src/ui/TaskModal.ts` 원복.

### Step 7. 10개 이용자 유형 랜덤 민원 대응 시스템 통합
- **목표**: Day 진행 중 랜덤 간격으로 10개 이용자 유형 민원 발생, 대기열 관리(타 모달 중복 방지), 선택지 응대·만족도 증감·지침 해설 피드백 통합.
- **산출물**: `src/systems/complaintSystem.ts`, `src/ui/ComplaintModal.ts`.
- **검증**: 10개 유형별 민원 출제·정답/오답 판정(온순형 무응답 함정 등 포함)·만족도 변화 단위 테스트 및 UI 연동 확인.
- **롤백**: `src/systems/complaintSystem.ts`, `src/ui/ComplaintModal.ts` 원복.

### Step 8. 전수 검증(빌드·정적 분석·테스트·브라우저·보안)
- **목표**: Tier 3 DoD 전 항목 실행 및 보안·정합성 검증 완료.
- **산출물**: 검증 실행 로그(빌드, `tsc --noEmit`, 린트, `vitest`, 브라우저 검증, `dist/` 시크릿 스캔).
- **검증**: 전 명령 Exit Code 0, 브라우저 콘솔 에러 0건, `.env` 시크릿 노출 0건.
- **롤백**: 결함 발견 시 해당 Step 모듈만 최소 수정 후 재검증(최대 3회 루프).

## 3. Intent 태스크 매핑
- 현재 `intent.md:48-49`의 `## 작업 (Tasks)`는 `- [ ] T-01 [P2] (착수 시 분해 예정)`으로 미분해 상태이다.
- 구현 착수(`planned` → `active` 전이) 시 `T-01`을 아래 Step 대응 태스크로 분해한다:

| Intent 태스크 | 대응 Plan Step | 대응 Spec FR / AC |
| :--- | :--- | :--- |
| `T-01` (착수 시 `T-01`~`T-08`로 분해 예정) | Step 1 (스캐폴딩·보안) | `FR-1`, `AC-1` |
| ↳ 분해 예정 2 | Step 2 (로컬 프록시·정보나루 API) | `FR-2`, `AC-2` |
| ↳ 분해 예정 3 | Step 3 (도메인 데이터·세션·KDC/청구기호) | `FR-3`, `FR-4`, `FR-7`, `FR-8` |
| ↳ 분해 예정 4 | Step 4 (도서관 계층 선택 UI) | `FR-3`, `AC-2` |
| ↳ 분해 예정 5 | Step 5 (`melonJS` 코어·`AssetRegistry`·Day 스테이지) | `FR-4`, `FR-9`, `AC-3`, `AC-8` |
| ↳ 분해 예정 6 | Step 6 (사서 업무 3종) | `FR-5`, `FR-6`, `FR-7`, `AC-4`, `AC-5`, `AC-6` |
| ↳ 분해 예정 7 | Step 7 (10개 유형 랜덤 민원 대응) | `FR-8`, `AC-7` |
| ↳ 분해 예정 8 | Step 8 (전수 검증·보안·브라우저) | `NFR-1`~`NFR-5`, `AC-9` |

## 4. 검증 계획 (DoD)
- `게이트: 필수(하드) / 근거: ① Tier 3, ④ 보안·인증·자격증명(.env API 키 프록시 격리) / 방식: 2-pass`
- **정적 분석·타입 검사**: `tsc --noEmit` 및 프로젝트 린트 스크립트 Exit Code 0.
- **단위·통합 테스트**: `vitest run` 전 테스트 통과(프록시 정규화·에러 처리·캐시, KDC 대분류 매핑, 청구기호 생성·검증, 10개 이용자 유형 민원 판정, Day 스테이지 상태 전이).
- **전체 빌드**: `npm run build` (또는 `pnpm build`) Exit Code 0.
- **보안 검증**:
  - `.gitignore`에 `.env` 포함 및 `git status` 미추적 확인.
  - `dist/` 번들·프록시 응답·콘솔 로그에서 `.env` 시크릿 노출 0건 확인.
- **브라우저 검증 (F-E Tier 3 필수)**:
  - 도구 우선순위: `ego-browser` → `Aside MCP` → `Playwright`.
  - 확인 항목: 도서관 계층 선택 UI 표시 및 장서 로드, `melonJS` 2D 캔버스 정상 렌더링, 사서 업무 3종 및 민원 모달 상호작용, Day 결산 전환, 브라우저 콘솔 에러 0건.
- **인코딩 및 규격**: 모든 신규·수정 파일 UTF-8(No BOM)·순수 LF(CR 0건) 확인.

## 5. 리스크 · 파급
| 리스크 / 파급 | 영향 | 완화 전략 |
| :--- | :--- | :--- |
| `.env` 인증키 노출 또는 키명 불일치 | 보안 사고 또는 프록시 기동 실패 | `.gitignore` 최우선 등록, `VITE_*` 금지, 프록시 서버 전용 로드, `spec.md §10`으로 키명 사전 확인 |
| 도서관 정보나루 API 응답 편차(`docs`/`libs` 단건 객체)·HTTP/HTTPS 이슈·일일 30,000건 한도 | 장서 로드 실패 또는 쿼터 소진 | 프록시 정규화 함수(`normalizeArray`), 인메모리 캐시, 설정 가능한 upstream URL, 장서 0건/장애 시 재시도·타 도서관 선택 UI |
| `melonjs` v20.x TypeScript 시그니처 및 렌더링 컨텍스트 차이 | 컴파일 오류 또는 스테이지 정리 누락 | Step 1 설치 직후 실제 타입 선언 검증, `Stage.onDestroyEvent`에서 이벤트/타이머 일괄 해제 |
| `D-01`/`D-02` 결정 파급 (단일 intent 일괄 구축, 타 엔진·더미 전용 구성 폐기) | 초기 구현 범위 확대 | Step 1~8 원자적 분할 및 순수 도메인 로직(`src/data`, `src/tasks`, `src/systems`)과 `melonJS` 렌더링 계층 분리 |
| 프로토타입 그래픽 이후 에셋 교체 비용 | 추후 아트 교체 시 코드 전면 수정 위험 | `AssetRegistry` 추상화 계층을 Step 5부터 강제 적용해 렌더러 구현과 게임 로직 분리 |

## 6. 실행 흐름
```mermaid
flowchart TD
    S0["Spec/Plan Gate 개방 및 §10 HITL 확인"] --> S1["Step 1: 프로젝트 스캐폴딩 & .gitignore 보안 설정"]
    S1 --> S2["Step 2: 로컬 API 프록시 & 정보나루 정규화"]
    S2 --> S3["Step 3: 도메인 데이터(10유형·KDC) & 세션/Day 로직"]
    S3 --> S4["Step 4: 도서관 계층 선택 UI & 장서 세션 연동"]
    S4 --> S5["Step 5: melonJS 코어 · AssetRegistry · Day 스테이지"]
    S5 --> S6["Step 6: 사서 업무 3종(서가·찾기·청구기호 마크)"]
    S6 --> S7["Step 7: 10개 유형 랜덤 민원 대응 & HUD 통합"]
    S7 --> S8["Step 8: Tier 3 전수 검증(빌드·테스트·브라우저·보안)"]
    S8 --> S9["§A 정합성 검증(필수 하드 2-pass)"]
    S9 --> S10["완료 보고 및 result.md 생성"]
```
