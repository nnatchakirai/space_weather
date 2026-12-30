<div align="center">

**한국어** | [日本語](README.ja.md)

<h1><li>"유진 파커를 기리며"</li></h1>

**Eugene N. Parker, 1927–2022**

1958년, 그는 태양에서 바람이 불어온다고 예측했습니다.<br>
이 프로젝트의 이름은 그에게서 빌려 왔습니다.

</div>

---

# PARKER

**태양에서 지구까지 스크롤과 3D로 즐길 수 있는 우주날씨 웹 앱**

[![CI](https://github.com/nnatchakirai/space_weather/actions/workflows/ci.yml/badge.svg)](https://github.com/nnatchakirai/space_weather/actions/workflows/ci.yml)

**▶ [space-weather-delta.vercel.app](https://space-weather-delta.vercel.app)**

설치 없이 브라우저에서 바로 볼 수 있습니다. 한동안 접속이 없으면 서버가 잠들어, 처음에는 자료가 나오기까지 1분쯤 걸릴 수 있습니다. 3D 화면은 컴퓨터에서 볼 수 있습니다.

| 항목 | 내용 |
| --- | --- |
| 유형 | 개인 프로젝트 |
| 데이터 | 우주항공청(KASA) 우주환경센터 Open API, NOAA SWPC IMF API |
| 언어 | 일본어·한국어 전환 지원 (화면 오른쪽 위에서 변경) |
| API 키 | 불필요 (바로 로컬 실행 가능) |

<!-- 데모 스크린샷이나 GIF를 추가하려면 docs/images/ 에 넣고 아래 주석을 해제하세요
![PARKER 화면 예시](docs/images/preview.png)
-->

자세한 사용법은 [사용자 매뉴얼](docs/USER_MANUAL.md)을 확인해 주세요.

---

## 1. 제작 배경

평소 ‘우주’를 좋아했습니다. KASA와 NOAA가 실시간 우주날씨 데이터를 공개하고 있다는 걸 알게 되었지만, 숫자와 표만으로는 잘 와닿지 않았습니다.<br>
그래서 **어려운 우주 데이터를 눈으로 보고 바로 이해할 수 있는 화면**으로 만들고 싶었습니다.

이 프로젝트에서는 기술을 뽐내는 것보다 **“어떻게 하면 사용자가 흥미를 잃지 않고 끝까지 즐길 수 있을까”**에 가장 집중했습니다.<br>
또한 대학생 혼자서도 **AI를 함께 고민하는 파트너로 활용하면, 평소 좋아하는 주제를 실제로 동작하는 웹 앱까지 완성할 수 있다**는 걸 직접 해 본 도전이기도 합니다.

---

## 2. 흥미를 잃지 않게 고민한 점

- **이야기가 있는 스크롤 화면 (여정)**<br>
  단순히 숫자를 나열하지 않고, 태양 → 태양풍 → 지구(제주·이천) → 지상 영향 순서로 여행하듯 스크롤하며 볼 수 있습니다.
- **직접 움직이는 3D 모드 (직접 탐색)**<br>
  `/explore`에서는 3D 지구와 태양을 마우스로 돌리고 확대하며 직접 살펴볼 수 있습니다.
- **G4 지자기 폭풍 시뮬레이션**<br>
  평소 우주날씨는 조용한 날이 많아, 버튼 한 번으로 “큰 지자기 폭풍이 오면 어떻게 보일까”를 바로 비교할 수 있게 했습니다.
- **작은 발견: 숨겨진 이스터에그**<br>
  단순한 데이터 앱으로 끝나지 않도록, 일부러 **숨겨진 이스터에그**를 넣어 두었습니다.<br>
  힌트: 탐색 모드에서 지구를 바짝 확대해 보세요. 겨울철에만 나타나는 특별한 모습도 있습니다.
- **일본어 / 한국어 바로 전환**<br>
  상단 버튼 한 번으로 화면의 모든 문구를 일본어와 한국어로 바로 바꿀 수 있습니다.
- **스마트폰이나 사양이 낮은 PC에서도 보기 쉽게**<br>
  화면이 좁거나(780px 이하) 동작 줄이기 설정을 켠 환경에서는 무거운 3D 대신 가벼운 2D 지구본으로 자동 전환됩니다.

---

## 3. 시스템 구성도

```mermaid
flowchart LR
    KASA["KASA Open API (8종)"] --> BE["Spring Boot Backend<br/>(병렬 수집·정리)"]
    NOAA["NOAA SWPC IMF API"] --> BE
    BE --> H2["H2 Database<br/>(기록 저장)"]
    BE -- "SSE / REST API" --> FE["React + Three.js Frontend"]
    FE --> J["여정 화면 (/)"]
    FE --> E["직접 탐색 (/explore)"]
```

---

## 4. 주요 URL·API

- **여정 (기본 화면)**: `http://localhost:5173/` (`/#sun`, `/#wind`, `/#earth`, `/#jeju`, `/#impact`)
- **직접 탐색 (3D 자유 조작)**: `http://localhost:5173/explore`
  - 이전 비교용 주소 `/v1`, `/v2`는 자동으로 이동합니다.
- **백엔드 API**: `http://localhost:8080/api/space-weather/live`
  - 폭풍 시뮬레이션: `GET /api/space-weather/live?mode=storm`
  - 저장된 스냅샷 이력: `GET /api/space-weather/history`
  - 수동 즉시 갱신: `POST /api/space-weather/refresh`
  - SSE 실시간 스트림: `GET /api/space-weather/stream`

---

## 5. 기술 구성 (역할 중심)

| 파트 | 사용 기술 | 역할 |
| --- | --- | --- |
| Backend | Java 21 (Virtual Threads), Spring Boot 3.5.16, `CompletableFuture`, `HttpClient` | 9개 API를 병렬 수집해 일부 오류에도 화면이 멈추지 않게 하고, 결측치(`-99999.0`)와 대용량 데이터를 정리합니다. |
| DB / 전송 | H2 Database (`/h2-console`), Server-Sent Events (`SseEmitter`) | 수집 시점별 요약 데이터를 H2에 저장하고, 갱신 시 브라우저로 바로 보냅니다. |
| Frontend | React 19, TypeScript, Vite 6 | 화면 구성과 한·일 언어 전환. |
| 3D / 움직임 | Three.js (`OrbitControls`, `EffectComposer`, `UnrealBloomPass`), GLSL, `simplex-noise`, GSAP (`ScrollTrigger`), Lenis | 태양·지구·오로라·태양풍 3D 표현과 스크롤 연동 카메라 이동. |
| 2D / 지도 | `d3-geo`, `topojson-client`, `world-atlas`, `d3-shape` | 그래프 및 3D 대신 쓰는 2D 지구본 렌더링. |

---

## 6. 프론트엔드 폴더 구조 (`frontend/src`)

| 폴더 | 역할 |
| --- | --- |
| `journey/` | 스크롤 여정 화면 (`chapters/`와 `useChapterSync`) |
| `explore/` | 3D 자유 탐색 화면 |
| `scene/` | 3D 장면 (크기 `scale.ts`, 카메라 `cameraRig.ts`, 위성, 2D용 `JourneyCanvas.tsx`) |
| `graphics/` | 셰이더, 별과 은하수(`sky.ts`), 이미지·모델 불러오기, 지도 데이터 |
| `components/` | 공통 상단 바, 그래프, 예보, 영향 영역, 하단 데이터 바 |
| `i18n/` | 한·일 문구와 한국 시간(KST) 표시 |
| `tokens.css` | 색·글자 크기·여백 디자인 변수 |

※ 화면의 시간은 모두 한국 시간(KST)으로 표시합니다. (백엔드는 UTC로 응답합니다.)<br>
※ 이미지와 3D 모델의 출처·라이선스는 `frontend/public/space/CREDITS.md`에 적혀 있습니다.

---

## 7. 실행 방법

API 키 설정 없이 바로 실행할 수 있습니다.

### Backend (포트 `8080`)
```bash
cd backend
./gradlew bootRun
```
테스트:
```bash
cd backend
./gradlew test
```

### Frontend (포트 `5173`)
```bash
cd frontend
npm install
npm run dev
```

---

## 8. 개발 워크플로우 (Git & CI)

- **브랜치**: `main`은 항상 동작하는 상태로 두고, `feat/*`·`fix/*`·`chore/*` 브랜치에서 PR로 병합합니다.
- **커밋**: `feat`, `fix`, `chore`, `refactor`, `test`, `docs`를 붙여 알아보기 쉽게 적습니다.
- **자동 테스트(CI)**: GitHub Actions로 `main`에 push하거나 PR을 올릴 때 백엔드(`./gradlew test`, Java 21)와 프론트엔드(`npm ci && npm run build`, Node 22)를 자동으로 검사합니다.
- **PR 템플릿**: `.github/PULL_REQUEST_TEMPLATE.md`로 변경 내용과 확인한 것을 정리합니다.

---

## 9. 출처 및 크레딧

- 관측 데이터: KASA 우주환경센터(`spaceweather.kasa.go.kr`), NOAA SWPC
- 지구·위성·별·구름 리소스: NASA Blue Marble / Black Marble, CC BY 4.0 소재 등 (자세한 내용은 `frontend/public/space/CREDITS.md`)
- 3D Simplex Noise GLSL: Ashima Arts / Stefan Gustavson (MIT License)
