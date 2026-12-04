# Spec: 도서관 정보나루 기반 melonJS 사서 업무 체험 게임
- Intent: [INT-20261203-004114](intent.md) | Status: planned | 작성일: 2026-12-03
- Intent updated_at: 2026-12-03T14:36:53+09:00

## 1. 개요
- **배경 및 문제**: 현재 `/Users/dev-juhee/dev-Joy/library-game` 워크스페이스는 소스 코드·빌드 설정이 없는 그린필드 상태이며, 실제 공공도서관 장서 데이터(도서관 정보나루 Open API)와 실제 사서 응대 지침(`이용자유형별응대지침.jpeg`)을 결합해 사서 업무(서가 배치, 도서 검색·안내, 청구기호 라벨 마크 작업, 이용자 유형별 민원 응대)를 직접 체험할 수 있는 인터랙티브 2D 웹 게임이 구현되어 있지 않다.
- **원 요구 요약**: 도서관 정보나루를 이용해 `https://github.com/melonjs/melonJS`로 사서 업무 체험 게임을 제작한다. 게임 시작 전 정보나루에서 제공하는 도서관을 계층적으로 선택(예: `서울 > 관악구 > 성현동작은도서관`)하면 해당 도서관의 소장 도서 데이터가 게임에 공유·연동된다. 게임 내에서는 `이용자유형별응대지침.jpeg` 기반으로 랜덤 민원이 들어오면 대응하고, 책 서가 배치하기·책 찾아주기·책 마크하기 등 사서 업무를 직접 체험한다. (출처: 대화 요청)
- **확정된 핵심 설계 방향** (`intent.md:33-34`, `intent.md:43-46`):
  - **게임 엔진 (`D-02`)**: `melonJS` (`https://github.com/melonjs/melonJS`, `melonjs` v20.x.x) 기반 2D 웹 게임.
  - **API 및 시크릿 보호**: 로컬/백엔드 프록시 경유(Vite dev proxy 또는 경량 Node 서버)로 도서관 정보나루 Open API를 호출하고 루트 `.env` 인증키를 서버 측에 격리한다.
  - **책 마크하기 메커니즘**: 청구기호(KDC 분류기호·저자기호) 라벨 부착 미니게임.
  - **게임 진행 구조**: 하루 일과(`Day`) 스테이지 방식(제한 시간·일일 목표·만족도 평가).
  - **1차 그래픽 수준**: 프로토타입 2D 그래픽(코드 기반 픽셀/도형·깔끔한 HUD) 우선 구현 후 에셋 교체 가능한 구조(`AssetRegistry`).
- **다음 단계 (인계 지시)**: 본 `spec.md`와 `plan.md`로 Spec/Plan Gate를 개방하고, `§10` 미해결 질문 HITL 정리 후 사용자 명시 구현 지시에 따라 Tier 3 구현 파이프라인에 착수한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. **그린필드 프로젝트 초기화 및 보안 설정**: TypeScript + Vite + `melonjs` 프로젝트 구성, `.gitignore` 생성(`.env` 필수 포함), 로컬/백엔드 프록시 서버 구성.
2. **도서관 계층 선택 및 장서 연동**: 도서관 정보나루 Open API(`libSrch`, `itemSrch`, `loanItemSrch`)를 프록시 경유로 호출하여 `지역 > 세부지역 > 도서관`(예: `서울 > 관악구 > 성현동작은도서관`) 선택 UI 및 선택 도서관 소장 도서 세션 공유 구현.
3. **하루 일과(Day) 스테이지 게임 루프**: Day 시작(목표·제한 시간 안내) → 실시간 사서 업무 + 랜덤 민원 발생/대응 → Day 종료 결산(업무 달성률·이용자 만족도·성공/재도전·다음 Day 진행).
4. **사서 핵심 업무 3종 체험**:
   - 책 서가 배치하기(KDC 대분류 기반 서가 분류·배치)
   - 책 찾아주기(소장 도서 검색 및 서가 안내·전달)
   - 책 마크하기(KDC 분류기호 + 저자기호 조합 청구기호 라벨 부착 미니게임)
5. **10개 이용자 유형 랜덤 민원 대응**: `이용자유형별응대지침.jpeg`의 10개 유형별 특징 및 대응 요령을 반영한 랜덤 민원 시나리오·선택지 응대·만족도 판정·지침 피드백.
6. **에셋 교체 가능한 프로토타입 2D 그래픽**: 코드 기반 픽셀/도형 렌더러 + 깔끔한 HUD를 기본 구현하되, 추상화 계층을 통해 추후 외부 스프라이트·타일맵으로 교체 가능하게 설계.

### Out-of-scope
- 다중 플레이어(멀티플레이) 및 온라인 랭킹/계정 시스템
- 외부 클라우드/프로덕션 서버 배포 인프라 구축
- 도서관 정보나루 외 타 도서관 시스템(KOLAS 등) 연동
- 완전한 MARC21 서지 편집기 또는 물리 바코드 스캐너 연동
- 1차 구현 단계에서의 고해상도 커스텀 스프라이트 아트·외부 유료 에셋 제작(교체 가능한 구조만 제공)

### 전제 (Preconditions)
- 도서관 정보나루 Open API 인증키가 워크스페이스 루트 `.env`에 준비되어 있거나 실행 시 제공된다.
- 로컬 개발 및 실행 환경은 macOS(Node.js `v22.22.0`, npm `11.12.1`, pnpm `10.26.1`) 및 최신 데스크톱 브라우저를 기준으로 한다.

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 워크스페이스 실존 파일 및 디렉터리 (재실존 검증 기준)
| 경로 | 라인 / 크기 | 역할 및 비고 |
| :--- | :--- | :--- |
| `/Users/dev-juhee/dev-Joy/library-game/docs/intent/planned/INT-20261203-004114-melonjs-librarian-game/intent.md` | `L1-L49` | 요구사항 원본(Frontmatter `L1-L9`, 문제 `L13-L14`, 제안 결과 `L16-L19`, 영향 `L21-L23`, 제약 `L25-L29`, 배경·결정·참조 `L31-L40`, 미해결 질문 `L42-L46`, 작업 `L48-L49`) |
| `/Users/dev-juhee/dev-Joy/library-game/docs/intent/INDEX.md` | `L1-L29` | Intent 대장(`L1-L8` 요약 `planned: 1` / 합계 `1`, `L10-L13` Planned 섹션, `L13` `INT-20261203-004114` 링크) |
| `/Users/dev-juhee/dev-Joy/library-game/이용자유형별응대지침.jpeg` | 450,050 bytes | 10개 이용자 유형별 특징·대응 요령 원본 참조 이미지 |
| `/Users/dev-juhee/dev-Joy/library-game/.env` | 76 bytes | 미추적 환경변수 파일(보안 규칙상 내용 비열람, `.gitignore` 필수 등록 대상) |
| `/Users/dev-juhee/dev-Joy/library-game/.git/` | 디렉터리 | Git 저장소(`main` 브랜치, 최초 커밋 없음, `origin/main [gone]`) |

### 3.2 외부 시스템 및 의존성
- **도서관 정보나루 Open API (`https://www.data4library.kr`)**:
  - 엔드포인트: `http://data4library.kr/api/libSrch` (정보공개 도서관 조회), `http://data4library.kr/api/itemSrch` (도서관별 장서/대출 데이터 조회), `http://data4library.kr/api/loanItemSrch` (인기대출도서 조회)
  - 호출 제한: 인증키 기준 1일 최대 30,000건
- **melonJS (`https://github.com/melonjs/melonJS`)**:
  - 패키지: `melonjs` (v20.x.x, 예: `20.18.0`, WebGPU / WebGL 2 / Canvas 2D)
  - 공식 템플릿 참조: `https://github.com/melonjs/typescript-boilerplate` (`npm create melonjs`, Vite 기반 `npm run dev` / `npm run build` / `npm run preview`)
  - 핵심 API: `Application` (`new Application(...)` + `await app.init()`), `app.world` / `game.world`, `Stage` (`onResetEvent`, `onDestroyEvent`), `state`, `Renderable` (`update(dt)`, `draw(renderer)`), `Sprite`, `input`, `loader`

### 3.3 신규 구축 예정 모듈 구조 (그린필드 설계 초안)
- **프로젝트 설정**: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `index.html`
- **로컬 프록시 계층**: `server/data4libraryProxy.ts` (Vite dev middleware 및 preview/경량 Node 서버 공용 라우터: `.env` 로드, `authKey` 주입, 응답 정규화, 메모리 캐시)
- **도메인 데이터·타입**: `src/types/library.ts`, `src/types/game.ts`, `src/data/regions.ts`, `src/data/patrons.ts` (10개 이용자 유형 및 민원 시나리오), `src/data/kdc.ts` (KDC 000~900 분류표)
- **서비스·세션 상태**: `src/services/libraryApi.ts`, `src/state/gameSession.ts` (선택 도서관·소장 도서·현재 Day·점수·만족도 공유 스토어)
- **에셋 추상화 계층**: `src/assets/assetRegistry.ts` (코드 기반 프로토타입 2D 렌더러 기본 구현 + 외부 스프라이트/타일맵 교체 인터페이스)
- **melonJS 게임 코어·스테이지**: `src/main.ts`, `src/stages/DayPlayStage.ts`, `src/stages/DaySummaryStage.ts`, `src/entities/LibrarianAvatar.ts`, `src/entities/BookshelfZone.ts`, `src/entities/PatronNpc.ts`
- **사서 업무 3종 및 민원 시스템**: `src/tasks/shelvingTask.ts`, `src/tasks/bookSearchTask.ts`, `src/tasks/callNumberLabelTask.ts`, `src/systems/complaintSystem.ts`, `src/systems/dayCycleSystem.ts`
- **UI/HUD 오버레이**: `src/ui/LibrarySelectorModal.ts`, `src/ui/HudOverlay.ts`, `src/ui/TaskModal.ts`, `src/ui/ComplaintModal.ts`

## 4. 기능 요구사항 (FR-n)
- **FR-1 (프로젝트 부트스트랩 및 시크릿 격리)**:
  - Vite + TypeScript + `melonjs` v20.x 기반 웹 애플리케이션을 초기화하고 루트 `.gitignore`에 `.env`, `node_modules/`, `dist/`를 포함한다.
  - `.env` 파일의 API 인증키는 프록시 서버 프로세스(`process.env`)에서만 읽으며, 클라이언트 번들(`VITE_*` 접두사 사용 금지), HTTP 응답 본문/헤더, 브라우저 콘솔, 서버 표준출력 로그에 절대 노출하지 않는다.
- **FR-2 (로컬 프록시 기반 도서관 정보나루 Open API 연동)**:
  - 로컬 프록시는 `/api/library/libs`(`libSrch`), `/api/library/items`(`itemSrch`), `/api/library/popular`(`loanItemSrch`) 엔드포인트를 제공한다.
  - 프록시는 서버 측에서 `authKey`와 `format=json`을 주입해 정보나루 Open API를 호출하고, 응답 배열/단일 객체 편차를 정규화한 JSON을 클라이언트에 반환한다.
  - 동일 쿼리(지역·세부지역·도서관 코드)에 대해 세션 단위 인메모리 캐시를 적용해 불필요한 중복 호출을 방지한다.
- **FR-3 (도서관 계층 선택 및 소장 도서 세션 공유)**:
  - 게임 시작 전 `지역(region)` → `세부지역(dtl_region)` → `도서관(libCode)` 순으로 계층 선택 UI를 제공한다(예: `서울 > 관악구 > 성현동작은도서관`).
  - 도서관 선택 완료 시 `itemSrch`로 해당 도서관의 소장 도서 목록을 조회(부족 시 페이지네이션 또는 `loanItemSrch` 보조)해 `GameSession`에 저장하고, 이후 모든 사서 업무(FR-5~FR-7)와 민원(FR-8)이 해당 도서관의 실제 도서 메타데이터(`bookname`, `authors`, `publisher`, `class_no`, `class_nm`, `isbn13`)를 공유해 사용한다.
  - 선택된 도서관명·지역·로드된 장서 건수를 상단 HUD에 표시하며, 게임 중 또는 Day 간 도서관 변경을 지원한다.
- **FR-4 (하루 일과 `Day` 스테이지 진행 및 평가)**:
  - 게임은 `Day 1`, `Day 2`, ... 형태의 하루 일과 스테이지로 진행한다.
  - 각 Day는 제한 시간(예: 120~180초), 일일 업무 목표 건수(서가 배치·도서 찾기·라벨 마크 합산), 이용자 만족도(초기값 100%, 하한 0% / 상한 100%)를 가진다.
  - 제한 시간 종료 또는 목표 달성 후 Day 결산 화면에서 처리 업무 수, 정확도, 민원 대응 점수, 최종 만족도, 통과(Pass)/재도전(Retry) 판정을 표시하고 다음 Day 진입 또는 재도전을 제공한다.
  - Day가 올라갈수록 업무 목표량·민원 발생 빈도가 점진적으로 증가한다.
- **FR-5 (사서 업무 ① — 책 서가 배치하기)**:
  - 반납대/북트럭에 도착한 실제 소장 도서 카드를 확인하고, 도서의 KDC 분류기호(`class_no` 첫 자리 `000` 총류 ~ `900` 역사)에 해당하는 도서관 내 서가 구역에 배치한다.
  - 올바른 서가 배치 시 업무 카운트·점수가 증가하고, 오배치 시 올바른 KDC 대분류 안내 피드백과 함께 재시도 또는 감점 처리한다.
- **FR-6 (사서 업무 ② — 책 찾아주기)**:
  - 데스크에 방문한 이용자가 소장 도서 중 1권의 단서(서명 일부, 저자명, 출판사, 주제 분류 중 1~2개)를 제시하면, 플레이어는 도서관 소장 도서 검색 패널에서 해당 도서를 조회해 일치하는 도서를 선택·안내한다.
  - 정답 도서 안내 시 업무 카운트·만족도가 상승하고, 오답 안내 시 힌트 제공 및 재탐색/감점 처리한다.
- **FR-7 (사서 업무 ③ — 책 마크하기: 청구기호 라벨 부착 미니게임)**:
  - 신착/미정리 도서의 서지 정보(`bookname`, `authors`, `class_no`)를 보고, KDC 분류기호(`class_no` 정수/소수 부분)와 저자기호(저자 성/첫 글자 + 규칙 코드)로 구성된 청구기호 라벨을 조합하거나 올바른 라벨을 선택해 도서 등(spine) 지정 위치에 부착한다.
  - 정확한 청구기호 라벨 부착 시 업무 완료로 집계되며, 오부착 시 분류기호/저자기호 오류 지점을 시각적으로 안내한다.
- **FR-8 (10개 이용자 유형 기반 랜덤 민원 대응)**:
  - Day 진행 중 일정 간격으로 랜덤 민원 이벤트가 발생하며, `이용자유형별응대지침.jpeg`에 정의된 10개 이용자 유형(전문가형, 우유부단형, 빨리빨리형, 트집형, 거만형, 쾌활형(명랑형), 온순형, 의심형, 무조건 요구형, 어린이 동반이용자) 중 하나가 선택된다.
  - 각 민원은 해당 유형의 특징이 드러나는 대사·상황(선택 도서관의 실제 도서/운영 정보와 결합 가능)과 3~4개의 응대 선택지를 제시한다.
  - 지침의 대응 요령에 부합하는 선택 시 만족도 유지/상승 + 긍정 피드백을, 지침에 어긋나는 선택(예: 전문가형에게 반론, 온순형의 무응답을 해결로 오인, 어린이 동반이용자의 어린이를 무시 등) 시 만족도 하락 + 해당 유형의 올바른 응대 요령 해설을 표시한다.
- **FR-9 (프로토타입 2D 그래픽 및 에셋 교체 가능 구조)**:
  - `melonJS` `Application` + `Stage` + `Renderable`을 사용해 도서관 평면(데스크, 북트럭, KDC 서가 구역, 라벨 작업대, 이용자 대기/이동 동선)을 코드 기반 픽셀/도형 그래픽으로 렌더링하고, 상단/모달은 가독성 높은 HTML/CSS HUD 오버레이로 구성한다.
  - 모든 시각 요소(바닥 타일, 서가, 데스크, 사서, 이용자 유형별 아이콘/캐릭터)는 `AssetRegistry` 키를 통해 조회하도록 설계하여, 추후 스프라이트 시트·타일맵 에셋 파일 추가 시 게임 로직 수정 없이 렌더링 소스만 교체할 수 있게 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (보안 및 비밀정보 보호)**:
  - `.env`는 `.gitignore`에 등록되어야 하며, `git status` 및 커밋 이력에 포함되지 않는다.
  - 프로덕션 빌드 산출물(`dist/`) 및 브라우저 네트워크 응답/콘솔에서 API 인증키가 노출되지 않는다(노출 건수 0건).
- **NFR-2 (성능 및 API 쿼터 절약)**:
  - 데스크톱 브라우저에서 `melonJS` 게임 루프가 안정적으로 동작하며(목표 60fps, WebGPU/WebGL 2/Canvas 2D 폴백), 메모리 누수 없이 Stage 전환(`onDestroyEvent` 리소스 정리)이 이루어진다.
  - 정보나루 Open API 일일 한도(30,000건)를 고려해 동일 도서관·지역 조회는 프록시 인메모리 캐시(예: TTL 10분)로 재사용한다.
- **NFR-3 (개발 환경 및 파일 인코딩)**:
  - macOS 환경(Node.js `v22.22.0`, npm `11.12.1`, pnpm `10.26.1`)에서 단일 설치·실행 명령으로 프록시와 프런트엔드가 함께 기동되어야 한다.
  - 모든 텍스트 소스·문서는 UTF-8(No BOM) 및 순수 LF(CR 0건)로 작성한다.
- **NFR-4 (유지보수성 및 테스트 가능성)**:
  - TypeScript `strict: true`를 적용하고, 핵심 도메인 로직(API 정규화, KDC 서가 매핑, 청구기호 생성·검증, 10개 이용자 유형 민원 판정, Day 상태 전이)은 `melonJS` 캔버스와 분리된 순수 모듈로 구현해 단위 테스트 가능하게 유지한다.
- **NFR-5 (오류 복원력 및 가용성)**:
  - 정보나루 API 장애·타임아웃·빈 장서 응답 시 UI 크래시 없이 명확한 오류 안내, 재시도, 다른 도서관 선택으로 복구할 수 있어야 한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 외부 API 계약 — 도서관 정보나루 Open API **[확정]**
- Base URL: `http://data4library.kr/api` (프록시 설정으로 변경 가능)
- 공통 쿼리 파라미터: `authKey` (프록시 서버 측 주입), `format=json`, `pageNo`, `pageSize`
- 엔드포인트별 파라미터 및 응답 필드:
  1. `GET /libSrch` (정보공개 도서관 조회):
     - 파라미터: `region` (예: 서울 `11`), `dtl_region`, `libCode`, `pageNo`, `pageSize`
     - 응답: `response.resultNum`, `response.libs[].lib` (`libCode`, `libName`, `address`, `tel`, `fax`, `latitude`, `longitude`, `homepage`, `closed`, `operatingTime`)
  2. `GET /itemSrch` (도서관별 장서/대출 데이터 조회):
     - 파라미터: `libCode`, `type=ALL` / `startDt` / `endDt`, `pageNo`, `pageSize`
     - 응답: `response.libCode`, `response.libNm`, `response.numFound`, `response.resultNum`, `response.pageNo`, `response.pageSize`, `response.docs[].doc` (`bookname`, `authors`, `publisher`, `publication_year`, `isbn13`, `set_isbn13`, `bookImageURL`, `class_no`, `class_nm`, `osCode`, `osNm`)
  3. `GET /loanItemSrch` (인기대출도서 조회 — 장서 부족/보조용):
     - 파라미터: `libCode`, `startDt`, `endDt`, `region`, `dtl_region`, `pageNo`, `pageSize`

### 6.2 이용자 유형별 응대 지침 스키마 (`이용자유형별응대지침.jpeg` 기반) **[확정]**
| ID | 유형명 | 특징 (원문 반영) | 대응 요령 (정답 판정 기준) |
| :--- | :--- | :--- | :--- |
| `expert` | 전문가형 | 과시형 | 칭찬·감탄·반론 금지 |
| `indecisive` | 우유부단형 | 빙빙 돌림 | 솔직한 생각 유도·해결방안 제시 |
| `impatient` | 빨리빨리형 | 재촉 심함 | 시원시원한 말·빠른 행동·지연 사유 언급 후 양해 |
| `nitpicker` | 트집형 | 사사건건 불평 | 경청·사과 |
| `arrogant` | 거만형 | 뽐냄·큰소리 | 칭찬·맞장구·장소 전환·낮은 목소리 |
| `cheerful` | 쾌활형(명랑형) | 무난함 | Yes/No 분명히·예의 유지 |
| `gentle` | 온순형 | 저자세·속으로 날카롭게 관찰 | 정중·온화·빈틈없는 처리·무응답을 해결로 착각 금지 |
| `skeptical` | 의심형 | 재차 확인 | 분명한 증거·근거 제시·필요시 책임자 응대 |
| `demanding` | 무조건 요구형 | 무리한 부탁 | 입장 이해 표현 후 차근차근 납득 설명 |
| `with_child` | 어린이 동반이용자 | 어린이 관심을 본인 관심으로 여김 | 어린이 배려 행동 |

### 6.3 내부 로컬 프록시 REST API 계약 **[초안]**
- `GET /api/library/libs?region=11&dtl_region=...&pageNo=1&pageSize=100`
  - 응답 `200`: `{ resultNum: number, libs: LibraryInfo[] }`
- `GET /api/library/items?libCode=...&pageNo=1&pageSize=50`
  - 응답 `200`: `{ libCode: string, libName: string, numFound: number, books: BookRecord[] }`
- `GET /api/library/popular?libCode=...&pageNo=1&pageSize=30`
  - 응답 `200`: `{ books: BookRecord[] }`
- 공통 오류 응답 (`400`/`502`/`503`): `{ error: { code: string, message: string } }` (시크릿·내부 키값 포함 금지)

### 6.4 내부 TypeScript 도메인 모델 **[초안]**
```ts
export interface LibraryInfo {
  libCode: string;
  libName: string;
  address: string;
  tel: string;
  homepage: string;
  closed: string;
  operatingTime: string;
}

export interface BookRecord {
  isbn13: string;
  bookname: string;
  authors: string;
  publisher: string;
  publicationYear: string;
  classNo: string;        // 예: "813.7"
  className: string;      // 예: "문학 > 한국문학 > 소설"
  kdcMainClass: string;   // "000" ~ "900"
  bookImageURL?: string;
}

export interface CallNumber {
  kdcCode: string;        // 분류기호 (예: "813.7")
  authorMark: string;     // 저자기호 (예: "김85ㄱ")
  fullLabel: string;      // 예: "813.7-김85ㄱ"
}

export type PatronTypeId =
  | "expert" | "indecisive" | "impatient" | "nitpicker" | "arrogant"
  | "cheerful" | "gentle" | "skeptical" | "demanding" | "with_child";

export interface ComplaintChoice {
  id: string;
  text: string;
  isRecommended: boolean;
  satisfactionDelta: number;
  feedback: string;
}

export interface DayConfig {
  day: number;
  durationSec: number;
  targetTasks: number;
  complaintIntervalSec: [number, number];
}
```

## 7. 예외 · 엣지 케이스
1. **`.env` 부재 또는 인증키 미설정**: 프록시가 키값을 노출하지 않고 `ENV_KEY_MISSING` 오류(`503`)를 반환하며, UI는 도서관 선택 화면에 `.env` 설정 안내를 표시한다.
2. **정보나루 JSON 단일 객체 vs 배열 직렬화 편차**: 결과가 1건일 때 `response.libs` 또는 `response.docs`가 배열이 아닌 단일 객체로 반환될 수 있으므로, 프록시 정규화 유틸리티(`normalizeArray`)로 항상 배열로 변환한다.
3. **장서 0건 또는 `class_no` 누락 도서**:
   - 선택 도서관의 `itemSrch` 결과가 0건이면 `loanItemSrch` 보조 조회를 시도하고, 여전히 0건이면 "소장 도서 데이터가 없는 도서관입니다. 다른 도서관을 선택해 주세요." 안내와 함께 선택 UI를 유지한다.
   - 개별 도서의 `class_no`가 비어 있거나 숫자로 시작하지 않으면 `000`(총류/미분류)으로 안전 매핑하고, 청구기호 라벨 미니게임 출제 대상에서는 `class_no`가 유효한 도서를 우선 선정한다.
4. **외부 API 타임아웃·네트워크 장애·일일 쿼터(30,000건) 초과**: 요청 타임아웃(예: 10초)을 설정하고 실패 시 구조화 오류와 재시도 버튼을 제공하며 게임 런타임 크래시를 방지한다.
5. **정보나루 HTTP vs HTTPS 접속 차이**: `data4library.kr/api/*`의 HTTPS 지원 여부가 미확인이므로 프록시에서 `http://data4library.kr/api`를 기본 upstream으로 사용하되 환경 설정으로 전환 가능하게 구성한다.
6. **Day 종료 시 진행 중 모달/타이머 충돌**: 제한 시간 만료 시 열려 있는 업무/민원 모달을 안전하게 닫고 진행 중 타이머·입력 리스너를 `Stage.onDestroyEvent`에서 정리해 중복 결산이나 메모리 누수를 방지한다.
7. **온순형 등 함정 민원 판정**: 온순형 이용자가 침묵·저자세로 넘어가는 선택지를 "해결됨"으로 착각하는 오답 케이스를 명시적으로 감점 처리하고 응대 지침 해설을 제공한다.
8. **중복 민원 동시 팝업 방지**: 이미 민원 모달 또는 사서 업무 모달이 활성화된 동안에는 다음 랜덤 민원을 대기열에 보관했다가 현재 상호작용 종료 후 순차 표시한다.

## 8. 수용 기준 (AC-n)
- **AC-1 (프로젝트 초기화 및 보안 격리)**: 루트 `.gitignore`에 `.env`가 포함되어 있고 `git status`에 `.env`가 추적 대상으로 노출되지 않으며, 프로덕션 빌드(`dist/`) 및 브라우저 네트워크/콘솔에서 `.env` 인증키 문자열이 0건 검출된다.
- **AC-2 (로컬 프록시 및 계층 도서관 선택)**: 로컬 개발 서버 기동 후 `지역 > 세부지역 > 도서관`(예: `서울 > 관악구 > 성현동작은도서관` 또는 실조회 가능한 정보나루 도서관)을 계층적으로 선택할 수 있고, 프록시(`/api/library/libs`, `/api/library/items`)를 통해 소장 도서 목록이 정상 로드되어 게임 세션에 공유된다.
- **AC-3 (하루 일과 `Day` 스테이지 루프)**: 도서관 선택 후 `Day 1`이 시작되어 제한 시간·목표 업무 수·만족도 HUD가 동작하며, 시간 종료 또는 목표 완료 시 Day 결산 화면에서 성적 판정과 다음 Day 진행/재도전이 정상 동작한다.
- **AC-4 (사서 업무 ① — 책 서가 배치하기)**: 선택 도서관의 실제 소장 도서 `class_no`(KDC)를 기반으로 서가 배치 업무를 수행할 수 있으며, 정답 배치 시 완료 카운트·점수가 증가하고 오배치 시 KDC 분류 안내 피드백이 표시된다.
- **AC-5 (사서 업무 ② — 책 찾아주기)**: 선택 도서관 장서에서 출제된 이용자 요청 단서로 소장 도서를 검색·선택해 안내할 수 있으며, 정답/오답 판정과 만족도 반영이 정상 동작한다.
- **AC-6 (사서 업무 ③ — 책 마크하기 청구기호 라벨 부착)**: 소장 도서의 KDC 분류기호와 저자기호로 청구기호 라벨을 조합·부착하는 미니게임이 동작하며, 정답/오답 검증 및 완료 집계가 정상 동작한다.
- **AC-7 (10개 이용자 유형 랜덤 민원 대응)**: `이용자유형별응대지침.jpeg`의 10개 유형 전체가 데이터 모듈에 정의되어 랜덤 민원으로 발생 가능하며, 각 유형의 지침 기반 정답/오답 선택 시 만족도 증감과 응대 요령 피드백이 출력된다.
- **AC-8 (프로토타입 2D 그래픽 및 에셋 교체 구조)**: `melonJS` 캔버스에 도서관 공간(서가·데스크·작업대·캐릭터)이 프로토타입 2D 그래픽으로 렌더링되고, `AssetRegistry` 추상화 계층을 통해 외부 스프라이트/타일맵으로 교체 가능한 인터페이스가 구현된다.
- **AC-9 (빌드·정적 분석·테스트·브라우저 무결성)**: `tsc --noEmit`, 린트, 단위 테스트(프록시 정규화·KDC 분류·청구기호·10종 민원·Day 루프), 프로덕션 빌드 모두 Exit Code 0으로 통과하고, 브라우저 실행 시 콘솔 에러 0건으로 주요 플로우가 렌더링된다.

## 9. 가정과 리스크
### 확정 결정 및 폐기 대안 (`intent.md:33-34`, `intent.md:43-46`)
- **D-01 (범위 묶음)**: 그린필드 상태에서 게임 골격·도서관 연동·사서 업무 3종·민원 대응을 1개 intent로 묶어 일괄 구축(폐기 대안: 기능별 별도 intent 분리).
- **D-02 (엔진·데이터 소스)**: `melonJS` + 도서관 정보나루 Open API + `이용자유형별응대지침.jpeg` 10개 유형 채택(폐기 대안: Phaser 등 타 2D 엔진, 정적 더미 도서 데이터 전용 구성).
- **미해결 질문 4건 확정**: ① 로컬/백엔드 프록시 경유 ② 청구기호(KDC 분류·저자기호) 라벨 부착 미니게임 ③ 하루 일과(Day) 스테이지 방식 ④ 프로토타입 2D 그래픽(코드 기반 픽셀/도형·깔끔한 HUD) 우선 구현 후 에셋 교체 가능한 구조.

### 가정 및 기술 리스크
- **R-1 (`.env` 환경변수 키명 미확인)**: 보안 규칙상 루트 `.env` 내용을 열람하지 않아 내부 키 이름이 미확인 상태이다(§10 HITL 확인 대상).
- **R-2 (`성현동작은도서관` 실조회 코드 미확인)**: `서울(11)` 하위 `관악구`의 정확한 `dtl_region` 코드 및 `성현동작은도서관`의 실제 `libCode`와 장서 보유 여부는 구현 시 프록시를 통한 실조회로 확인한다.
- **R-3 (정보나루 API 응답 형식·HTTPS 변동성)**: `data4library.kr/api/*` HTTPS 지원 여부 및 단건 응답 시 `docs`/`libs` 객체 직렬화 예외가 있을 수 있어 프록시 계층에서 방어적 정규화와 설정 가능한 base URL을 적용한다.
- **R-4 (`melonjs` v20.x TypeScript API 차이)**: 패키지 설치 후 실제 `melonjs` v20.x 타입 선언 시그니처(`Application`, `Stage`, `Renderable`)에 맞춰 어댑팅이 필요할 수 있다.

### 맥락 인벤토리 11범주 대조표
| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `intent.md:32` (`- 원 요구:`) | §1 | §2 | 통과 |
| ② 문제·영향 | `intent.md:13-14` (`## 문제`) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `intent.md:16-19` (`## 제안 결과`) | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `intent.md:21-23`, `35-37` (`## 영향` + `- 참조:`) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `intent.md:25-29` (`## 제약`) | §5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `intent.md:33-34` (`- D-01:`, `- D-02:`) | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `intent.md:38` (`- 범위 밖·전제:`) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `intent.md:34-35`, `43-46` (`D-02` 폐기 대안·확정 4건) | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `intent.md:39` (`- 환경·재현:`) | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `intent.md:42-46` (`## 미해결 질문` 확정 완료), `29`·`38` | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `intent.md:40` (`- 인계 지시:`) | §1·§9(모의 독해) | §3·§6 | 통과 |

- **모의 독해 판정**: 통과 — 새 세션이 `spec.md`와 `plan.md`만으로 그린필드 프로젝트 초기화, 프록시 기반 정보나루 연동, `melonJS` 하루 일과 스테이지, 사서 업무 3종, 10개 이용자 유형 민원 대응, Tier 3 검증까지 원문 맥락 손실 없이 실행 가능하다(단, `§10` `.env` 키명 1건 HITL 확인 후 착수 권장).

## 10. 미해결 질문 (Open questions)
- [x] 워크스페이스 루트 `.env` 파일에 설정된 도서관 정보나루 Open API 인증키의 **환경변수 키 이름**(값은 입력하지 말고 키 이름만, 예: `DATA4LIBRARY_API_KEY` 또는 `LIBRARY_API_KEY`)은 무엇인가요? (미지정 시 구현 단계에서 표준 키명 지정 또는 `.env` 키명 매핑 규약을 적용합니다) → 답변: DATA4LIBRARY_API_KEY (2026-12-03)
