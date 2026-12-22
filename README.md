# SOLARIS — 우주환경센터(KASA) 실시간 인터랙티브 시각화 웹 플랫폼

[![CI](https://github.com/nnatchakirai/space_weather/actions/workflows/ci.yml/badge.svg)](https://github.com/nnatchakirai/space_weather/actions/workflows/ci.yml)

우주항공청 우주환경센터(`https://spaceweather.kasa.go.kr/api/`)의 실시간 공공 Open API를 수집·정제·캐싱하여, **마우스 커서 및 스크롤 물리 모션**으로 직관적으로 보여주는 웹 플랫폼입니다.  
태양에서 지구까지 스크롤로 따라가는 **여정 화면** 하나에, 같은 3D 장면을 직접 조작하는 **탐색 모드**를 함께 담았습니다.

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
  - **`CompletableFuture` + `HttpClient` 병렬 수집**: 6개 KASA 공공 API 비동기 동시 호출 및 개별 장애 격리
  - **데이터 정제·다운샘플링**: 결측치(`-99999.0`) 필터링, 제주 1초 주기 관측자료(약 50,400건) 및 ACE 태양풍(약 1,246건) 균등 샘플링, 비정형 HTML(`day3`) 안전 정규식 파싱
  - **H2 SQL 스냅샷 저장**: 수집 시점별 요약 지표 영속화 (`/h2-console`)
  - **Server-Sent Events (`SseEmitter`)**: 주기 갱신 시 브라우저 실시간 푸시
- **Frontend (`frontend/`)**
  - **React 19 + TypeScript + Vite 6**
  - **오픈소스 그래픽·지리·모션 스택**:
    - **`three` + `OrbitControls` + `EffectComposer` / `UnrealBloomPass` / `OutputPass`**: 공식 3D 카메라 컨트롤 및 HDR Bloom 후처리
    - **Ashima Arts / Stefan Gustavson 3D Simplex Noise GLSL (MIT)**: 태양 대류층 광구, 프레넬 Rayleigh 대기권 산란, 볼류메트릭 극지방 오로라 커튼, 자기력선 에너지 펄스 셰이더
    - **`d3-geo` + `topojson-client` + `world-atlas` (`countries-110m.json`)**: 오프라인 실제 세계 대륙·해안선·경위선 지리 렌더링(1안 정사영 지구본, 2안 `2048×1024` 알베도/범프 텍스처)
    - **`simplex-noise`**: 태양풍 컬 노이즈 난류 유선, 구름 레이어, 지형 기복, 코로나/오로라 실시간 파동
    - **`gsap` (`ScrollTrigger`) + `lenis`**: 관성 스무스 스크롤, 챕터 카드 스태거 입장 애니메이션, 3D 카메라 Fly-To
    - **`d3-shape`**: Catmull-Rom 부드러운 곡선 스파크라인/영역 차트
  - **공통 기능**: `LIVE 실황` / `G4 폭풍 시뮬레이션` 원클릭 전환, `한국어 / 日本語` 즉시 전환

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

## MIC株式会社 면접 어필 포인트
1. **Java 21 Virtual Threads + 비동기 병렬 처리**: 6개 공공 API를 순차 대신 병렬 호출하고, 엔드포인트별 타임아웃과 부분 성공(`PARTIAL`) 처리를 구현.
2. **대용량·비정형 공공 데이터 정규화 파이프라인**: 약 50,000건 이상의 관측 시계열 다운샘플링, 결측치 제거, 오타가 섞인 HTML 예보문 정규식 파싱을 백엔드에서 안정적으로 수행.
3. **실시간 스트리밍 & UX 전환 설계**: `SseEmitter` 실시간 푸시, `LIVE / G4 STORM` 시뮬레이션 전환, `KO / JP` 다국어 전환으로 운영자와 일반 사용자 모두 3초 만에 우주환경 상태를 이해하도록 설계.

## 개발 워크플로우 (Git & CI)
- **브랜치 전략 (GitHub Flow)**: `main` 브랜치는 항상 빌드·테스트가 통과하는 상태를 유지하고, 기능 개발 및 개선 작업은 `feat/*`, `fix/*`, `chore/*` 브랜치에서 진행 후 PR을 통해 병합합니다.
- **커밋 컨벤션 (Conventional Commits)**: `feat`, `fix`, `chore`, `refactor`, `test`, `docs` 접두사를 사용해 변경 의도를 명확히 기록합니다.
- **자동 검증 (GitHub Actions CI)**: `main` 푸시 및 PR 생성 시 백엔드(`./gradlew test`, Java 21)와 프론트엔드(`npm ci && npm run build`, Node 22)를 병렬 검증합니다.
- **PR 템플릿**: `.github/PULL_REQUEST_TEMPLATE.md`를 통해 변경 요약, 검증 방법, 체크리스트를 일관되게 관리합니다.

## 3D 에셋 출처

- 위성 모델 `frontend/public/models/ace.glb`, `sdo.glb`: [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) (Advanced Composition Explorer, Solar Dynamics Observatory). NASA 저작물로 저작권이 없으며 NASA 미디어 이용 지침을 따릅니다.
- 지구 텍스처 `frontend/public/textures/earth/*`: three.js 예제 텍스처(MIT), 원본은 NASA Blue Marble / Black Marble 영상(퍼블릭 도메인).
- 태양은 KASA 흑점 데이터로 셰이더에서 직접 그립니다. 자세한 내용은 `frontend/public/CREDITS.md`를 참고하세요.
