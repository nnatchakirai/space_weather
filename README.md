# PARKER — 우주환경센터(KASA) 실시간 인터랙티브 시각화 웹 플랫폼

[![CI](https://github.com/nnatchakirai/space_weather/actions/workflows/ci.yml/badge.svg)](https://github.com/nnatchakirai/space_weather/actions/workflows/ci.yml)

우주항공청 우주환경센터(`https://spaceweather.kasa.go.kr/api/`)의 실시간 공공 Open API와 NOAA SWPC의 행성간 자기장(IMF) 자료를 수집·정제·캐싱하여, **마우스 커서 및 스크롤 물리 모션**으로 직관적으로 보여주는 웹 플랫폼입니다.  
태양에서 지구까지 스크롤로 따라가는 **여정 화면** 하나에, 같은 3D 장면을 직접 조작하는 **탐색 모드**를 함께 담았습니다.

화면 사용법은 [사용자 매뉴얼](docs/USER_MANUAL.md)을 보세요.

## 주요 URL
- **여정 (기본 화면)**: `http://localhost:5173/` (챕터 주소: `/#sun`, `/#wind`, `/#earth`, `/#jeju`, `/#impact`)
- **직접 탐색 (3D 자유 조작)**: `http://localhost:5173/explore`
  - 예전 비교용 주소 `/v1`, `/v2`는 각각 여정과 탐색 화면으로 이동합니다.
- **백엔드 API**: `http://localhost:8080/api/space-weather/live`
  - 폭풍 시뮬레이션: `GET /api/space-weather/live?mode=storm`
  - SQL 스냅샷 이력: `GET /api/space-weather/history`
  - 수동 즉시 갱신: `POST /api/space-weather/refresh`
  - SSE 실시간 스트림: `GET /api/space-weather/stream`

## 아키텍처 & 기술 스택
- **Backend (`backend/`)**
  - **Java 21 + Virtual Threads (`spring.threads.virtual.enabled=true`)**
  - **Spring Boot 3.5.16** (`Web`, `Data JPA`, `Validation`)
  - **`CompletableFuture` + `HttpClient` 병렬 수집**: KASA 공공 API 8개와 NOAA SWPC 행성간 자기장(IMF) API 1개를 비동기로 동시 호출 및 개별 장애 격리
  - **데이터 정제·다운샘플링**: 결측치(`-99999.0`) 필터링, 제주 1초 주기 관측자료(약 50,400건) 및 ACE 태양풍(약 1,246건) 균등 샘플링, 비정형 HTML(`day3`) 안전 정규식 파싱
  - **H2 SQL 스냅샷 저장**: 수집 시점별 요약 지표 영속화 (`/h2-console`)
  - **Server-Sent Events (`SseEmitter`)**: 주기 갱신 시 브라우저 실시간 푸시
- **Frontend (`frontend/`)**
  - **React 19 + TypeScript + Vite 6**
  - **오픈소스 그래픽·지리·모션 스택**:
    - **`three` + `OrbitControls` + `EffectComposer` / `UnrealBloomPass` / `OutputPass`**: 공식 3D 카메라 컨트롤 및 HDR Bloom 후처리
    - **Ashima Arts / Stefan Gustavson 3D Simplex Noise GLSL (MIT)**: 태양 대류층 광구, 프레넬 Rayleigh 대기권 산란, 볼류메트릭 극지방 오로라 커튼, 자기력선 에너지 펄스 셰이더
    - **`d3-geo` + `topojson-client` + `world-atlas` (`countries-110m.json`)**: 실제 세계 대륙·해안선·경위선 지리 렌더링(폭 780px 이하이거나 동작 줄이기 설정일 때 3D 대신 쓰는 2D 지구본)
    - **공개 자료로 만든 3D 장면**: NASA Blue Marble / Black Marble 지구, ACE·GOES·Suomi NPP 위성 모델, 실제 은하수 지도와 별 목록, CC BY 4.0 구름·태양 표면 텍스처 (압축 비율 기준: `frontend/src/scene/scale.ts`, 출처와 라이선스: `frontend/public/space/CREDITS.md`)
    - **`simplex-noise`**: 태양풍 컬 노이즈 난류 유선, 구름 레이어, 지형 기복, 코로나/오로라 실시간 파동
    - **`gsap` (`ScrollTrigger`) + `lenis`**: 관성 스무스 스크롤, 챕터 카드 스태거 입장 애니메이션, 3D 카메라 Fly-To
    - **`d3-shape`**: Catmull-Rom 부드러운 곡선 스파크라인/영역 차트
  - **공통 기능**: `LIVE 실황` / `G4 폭풍 시뮬레이션` 원클릭 전환, `한국어 / 日本語` 즉시 전환

## 프론트엔드 구조 (`frontend/src`)
| 폴더 | 역할 |
| --- | --- |
| `journey/` | 스크롤로 태양에서 지구까지 따라가는 여정 화면. 챕터(`chapters/`: 첫 화면, 태양, 태양풍, 지구, 영향)와 거리 레일, 스크롤과 장면을 맞추는 `useChapterSync` |
| `explore/` | 3D 장면을 직접 돌려 보는 탐색 화면의 챕터 이동과 인스펙터 |
| `scene/` | 3D 장면. 크기와 거리(`scale.ts`), 챕터별 카메라(`cameraRig.ts`), 태양풍·자기권·코로나 고리·위성, 천체 이름표, 3D를 못 쓸 때의 2D 캔버스(`JourneyCanvas.tsx`) |
| `graphics/` | GLSL 셰이더, 별과 은하수(`sky.ts`), 이미지·모델 불러오기, 세계 지도 데이터 |
| `components/` | 두 화면이 함께 쓰는 상단 바, 차트, Kp 추이, 예보 확률 막대, 분야별 영향, 텔레메트리 바 |
| `i18n/` | 한국어·일본어 문구와 한국 시간 표시 함수 |
| `tokens.css` | 색, 글자 크기, 간격 변수. 색은 이 변수로만 씁니다 |

- **화면 구성**: 한 페이지에 두 가지 보기가 있습니다. `/`는 여정, `/explore`는 자유 탐색입니다.
- **시간**: 백엔드는 스냅샷의 모든 시각을 UTC로 내려 주고, 화면에는 모두 한국 시간으로 표시합니다.
- **이미지·모델 출처**: `frontend/public/space/CREDITS.md`에 파일별 출처와 라이선스를 적었습니다.

## 실행 방법

### 1. 백엔드 실행 (포트 `8080`)
```bash
cd backend
./gradlew bootRun
```
테스트 실행:
```bash
cd backend
./gradlew test
```

### 2. 프론트엔드 실행 (포트 `5173`)
```bash
cd frontend
npm install
npm run dev
```

## 개발 워크플로우 (Git & CI)
- **브랜치 전략 (GitHub Flow)**: `main` 브랜치는 항상 빌드·테스트가 통과하는 상태를 유지하고, 기능 개발 및 개선 작업은 `feat/*`, `fix/*`, `chore/*` 브랜치에서 진행 후 PR을 통해 병합합니다.
- **커밋 컨벤션 (Conventional Commits)**: `feat`, `fix`, `chore`, `refactor`, `test`, `docs` 접두사를 사용해 변경 의도를 명확히 기록합니다.
- **자동 검증 (GitHub Actions CI)**: `main` 푸시 및 PR 생성 시 백엔드(`./gradlew test`, Java 21)와 프론트엔드(`npm ci && npm run build`, Node 22)를 병렬 검증합니다.
- **PR 템플릿**: `.github/PULL_REQUEST_TEMPLATE.md`를 통해 변경 요약, 검증 방법, 체크리스트를 일관되게 관리합니다.
