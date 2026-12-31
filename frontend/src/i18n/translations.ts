import { isKoreaMoreActive, levelOf } from '../geomagneticLevel';
import type { GeomagneticLevel, ImpactLevel, Lang, SpaceWeatherSnapshot } from '../types/spaceWeather';

export const LEVEL_COLORS: Record<GeomagneticLevel, string> = {
  QUIET: 'var(--color-level-calm)',
  ACTIVE: 'var(--color-level-watch)',
  G1: 'var(--color-level-warning)',
  G2: 'var(--color-level-warning)',
  G3: 'var(--color-level-severe)',
  G4: 'var(--color-level-severe)',
  G5: 'var(--color-level-severe)',
};

export const IMPACT_COLORS: Record<ImpactLevel, string> = {
  LOW: 'var(--color-level-calm)',
  MODERATE: 'var(--color-level-watch)',
  HIGH: 'var(--color-level-severe)',
};

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * 스냅샷 시각은 모두 UTC이며 "2026-12-22T05:27:04Z", "2026-12-22 03:00:00", "202612220516(52)" 형식으로 온다.
 * 화면에 보여 줄 한국 날짜와 시각을 돌려주고, 시각이 아닌 글이면 null을 돌려준다.
 */
function toKst(raw: string | undefined): { date: string; time: string } | null {
  const m = raw?.trim().match(/^(\d{4})-?(\d{2})-?(\d{2})[T ]?(\d{2}):?(\d{2})/);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const iso = new Date(Date.UTC(y, mo - 1, d, h, mi) + KST_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export function formatKst(raw: string | undefined): string {
  const k = toKst(raw);
  return k ? `${k.date} ${k.time} KST` : '--:-- KST';
}

/** 그래프 눈금에 쓰는 시각만: "12:00". */
export function formatKstClock(raw: string): string {
  return toKst(raw)?.time ?? raw;
}

/** 숫자를 먼저, 그 뜻을 다음에, 한국이 지구 전체와 다를 때는 한국 상황을 마지막에 쓴다. */
export function getHeroNarrative(snapshot: SpaceWeatherSnapshot, lang: Lang): string {
  const speedKmh = Math.round((snapshot.solarWind.bulkSpeed * 3600) / 10000);
  const kp = snapshot.geomagnetic.kpCurrent.toFixed(1);
  const kk = snapshot.geomagnetic.kkCurrent.toFixed(1);
  const meaning = translations[lang].v1.levelMeaning[levelOf(snapshot)];
  if (lang === 'ja') {
    const korea = isKoreaMoreActive(snapshot) ? `ただし、朝鮮半島では地磁気が活発です（Kk ${kk}）。` : '';
    return `Kp ${kp}、太陽風は時速約${speedKmh}万kmです。${meaning}${korea}`;
  }
  const korea = isKoreaMoreActive(snapshot) ? ` 다만 한반도에서는 지자기가 활발합니다(Kk ${kk}).` : '';
  return `Kp ${kp}, 태양풍은 시속 약 ${speedKmh}만 km입니다. ${meaning}${korea}`;
}

export const translations = {
  ko: {
    brandSub: 'KASA 우주환경 관제',
    navGuide: '여정',
    navExplore: '직접 탐색',
    modeLive: '실시간',
    modeStorm: 'G4 폭풍 시뮬레이션',
    refresh: '갱신',
    sseLive: '실시간 스트림 연결됨',
    sseWait: '연결 대기',
    sseLiveShort: '연결됨',
    loadingLine: '우리는 모두,\n한 별의 바람 속에 살고 있습니다',
    loadingTribute: '1958년, 유진 파커가 그 바람을 처음 예측했습니다',
    loadingStatus: '데이터를 수신 중입니다',
    level: {
      QUIET: '조용함',
      ACTIVE: '약간 활발',
      G1: '지자기 폭풍 G1',
      G2: '지자기 폭풍 G2',
      G3: '지자기 폭풍 G3',
      G4: '지자기 폭풍 G4',
      G5: '지자기 폭풍 G5',
    },
    impact: {
      LOW: '낮음',
      MODERATE: '보통',
      HIGH: '높음',
    },
    sectors: {
      satellite: { title: '위성 운영', desc: '자세 제어, 태양전지판, 신호 안정성' },
      aviation: { title: '항공 운항', desc: '극지방 항로 방사선, 장거리 무선 통신' },
      navigation: { title: 'GPS 항법', desc: '전리권 교란에 따른 위치 오차 가능성' },
      power: { title: '전력망', desc: '고위도 송전선 유도 전류 및 변압기 부하' },
      broadcast: { title: '방송·통신', desc: '단파(HF) 통신 감쇠 및 위성 방송 간섭' },
    },
    v1: {
      cursorHint: '크기와 거리는 한 화면에 담기도록 줄였습니다. 실제 태양은 지구에서 1억 5천만 km 떨어져 있습니다.',
      scrollNext: '태양부터 살펴보기',
      heroTitle: {
        QUIET: '오늘 지구 자기장은 조용합니다',
        ACTIVE: '지구 자기장이 조금 흔들리고 있습니다',
        G1: '약한 지자기 폭풍이 왔습니다',
        G2: '지자기 폭풍이 불고 있습니다',
        G3: '강한 지자기 폭풍이 불고 있습니다',
        G4: '매우 강한 지자기 폭풍이 불고 있습니다',
        G5: '가장 강한 등급의 지자기 폭풍입니다',
        storm: 'G4 극심한 지자기 폭풍이 온다면',
      },
      levelMeaning: {
        QUIET: '지금은 지자기 폭풍이 없습니다.',
        ACTIVE: '아직 폭풍은 아닙니다.',
        G1: '전력망과 위성에 약한 영향이 있을 수 있습니다.',
        G2: '고위도에서 전압이 불안정하거나 단파통신이 끊길 수 있습니다.',
        G3: '위성항법(GPS)과 단파통신에 가끔 문제가 생길 수 있습니다.',
        G4: '전력망, GPS, 통신에 장애가 생길 수 있습니다.',
        G5: '넓은 지역의 전력망과 통신에 큰 문제가 생길 수 있습니다.',
      },
      levelBasis: 'G1~G5는 NASA·NOAA·KASA가 함께 쓰는 지자기 폭풍 등급입니다.',
      asOf: '기준',
      heroMetrics: {
        kp: '지구 자기 교란 (Kp)',
        kk: '한반도 지자기 (Kk)',
        wind: '태양풍 속도',
        g1: '오늘 G1 확률',
      },
      chapters: [
        { id: 'hero', label: '개요' },
        { id: 'sun', label: '태양과 흑점' },
        { id: 'wind', label: '태양풍' },
        { id: 'earth', label: '자기권과 제주' },
        { id: 'impact', label: '지상 영향' },
      ],
      sun: {
        title: '태양 표면과 활성 흑점',
        desc: '흑점은 강한 자기장이 뭉친 영역입니다. 크기와 자기장이 복잡해지면 단파통신 장애를 일으키는 X선 폭발(R)과 수십억 톤 규모의 플라즈마 구름(CME)이 방출될 가능성이 높아집니다.',
        activeCount: '관측 흑점 수',
        spotHint: '태양의 흑점에 커서를 올리면 변화 내역이 보입니다.',
        turnHint: '태양을 좌우로 끌면 돌려 볼 수 있습니다. 지구에서 안 보이는 뒷면은 관측 자료가 없어 흑점을 그리지 않습니다.',
        noSpots: '현재 특이 흑점 없음',
        flareProb: '흑점 폭발 확률 (R1 / R3)',
        colNum: '번호',
        colLoc: '위치',
        colSize: '크기 변화',
        colMag: '자기장 변화',
      },
      wind: {
        title: 'ACE 위성이 재는 태양풍',
        desc: '회전하는 스프링클러가 물방울을 뿌리듯 태양이 내뿜는 입자 바람(태양풍)을 지구 150만 km 앞의 ACE 위성이 먼저 계측합니다.',
        speed: '태양풍 속도',
        density: '양성자 밀도',
        temp: '이온 온도',
        speedNote: '평소 300~450 km/s(시속 약 108만~162만 km), 폭풍 시 700 km/s(시속 약 252만 km) 이상',
        trendTitle: '실시간 태양풍 속도 추이 (km/s)',
        imfTitle: '행성간 자기장 (NOAA SWPC)',
        imfBz: '남북 자기장 (Bz)',
        imfHint: '지구 자기장은 북쪽(+)을 향합니다. 태양풍 자기장 Bz가 반대인 남쪽(-)으로 내려갈수록 방패 문이 열려 폭풍이 커집니다 (-10 nT 이하 주의).',
        imfTrendTitle: '실시간 Bz 추이 (nT · 음수일수록 남향)',
      },
      earth: {
        title: '지구 자기권과 제주 관측소',
        desc: '지구 주위의 보이지 않는 자기 방패(자기권)가 태양풍을 막아냅니다. 태양풍이 강해지면 태양 쪽 경계(자기권계면)가 지구 쪽으로 눌리고 극지방 오로라가 강해집니다.',
        kpChartTitle: '최근 24시간 Kp(전역) 대비 Kk(한반도)',
        kpHint: '태풍·지진 등급처럼 지구 자기장의 흔들림을 0~9로 표시합니다 (Kp 5부터 G1 폭풍).',
        jejuTitle: '제주 지구자기장 관측소 (33.43°N, 126.30°E)',
        totalF: '전체 자기장 세기 (F)',
        jejuHint: '제주의 자기장 세기는 평소 약 49,200 nT입니다. 짧은 시간에 수십~수백 nT가 변하면 지구 자기장이 흔들리고 있다는 신호입니다.',
        jejuPhotoAlt: '위성에서 본 제주도. 가운데에 초록빛 한라산이 있습니다.',
        ionoTitle: '이천 전리권 관측소 (GPS 신호 흔들림)',
        ionoS4: '신틸레이션 (S4 최대)',
        ionoAvg: '평균',
        ionoMax24: '24시간 최대',
        ionoTec: '전자량(TEC)',
        ionoSat: '위성',
        ionoHint: '별빛이 깜빡이듯 전리권 전자밀도 변화로 GPS 전파가 흔들리는 정도입니다 (S4 0.3 미만 안정 · L1 보정 전 1 TECU당 약 16 cm 지연).',
      },
      impact: {
        title: '분야별 영향과 3일 예보',
        desc: 'KASA 3일 예보와 3종 1~5등급 경보 확률(R 단파통신 · S 극항로 방사선 · G 지자기 폭풍)을 일상 인프라 영향으로 정리했습니다.',
        probTitle: '향후 3일간 경보 발생 확률',
        probLegend: {
          r1: 'R1 전파두절',
          s1: 'S1 태양입자',
          g1: 'G1 지자기교란',
          g2: 'G2 중간폭풍',
        },
        day1: '오늘',
        day2: '내일',
        day3: '모레',
        summaryTitle: '예보관 브리핑',
        outlookTitle: '27일 장기 전망 (태양 자전 주기)',
        outlookKp: '예상 일중 최대 Kp',
        outlookFlux: '태양전파 플럭스 (F10.7, sfu)',
        outlookFluxHint: '태양 기본 활동량 지표(극소기 약 65~70, 활동기 150~250+ sfu). 높을수록 고층 대기가 팽창해 저궤도 위성의 공기 저항이 커집니다.',
        tryStorm: 'G4 폭풍 시뮬레이션 비교',
        backLive: '실시간 실황 복귀',
      },
      footerSource: '데이터 출처: 우주항공청 우주환경센터(KASA) · NOAA SWPC 공공 Open API',
      footerImagery: '이미지·3D 모델: NASA, Solar System Scope (CC BY 4.0), Copernicus Sentinel-2',
      footerStack: '엔진: React, Three.js, d3-geo, d3-shape, simplex-noise, GSAP, Lenis',
    },
    v2: {
      missionTitle: '시점 이동',
      bodies: {
        sun: { name: '태양', fact: '지름 139만 km, 지구의 109배' },
        ace: { name: 'ACE', fact: '지구에서 150만 km' },
        earth: { name: '지구', fact: '지름 1만 2,756 km' },
        goes: { name: 'GOES', fact: '' },
        npp: { name: 'Suomi NPP', fact: '' },
        iss: { name: 'ISS', fact: '' },
        hubble: { name: '허블', fact: '' },
        parker: { name: '파커 탐사선', fact: '' },
      },
      orbitHint: '드래그하면 회전하고 휠로 확대합니다. 천체에 커서를 올리면 설명이 나옵니다.',
      speedNote: (globe: number, orbit: number) =>
        `보기 편하도록 지구 자전은 실제의 ${globe}배, 낮게 도는 위성은 ${orbit}배 속도로 보여 줍니다. 그래서 위성이 지구 자전에 비해 실제보다 느려 보입니다.`,
      cameraPresets: {
        overview: '전체 조망',
        sun: '태양과 흑점',
        wind: '태양풍 경로',
        earth: '지구 자기권',
        jeju: '제주 관측소',
        parker: '파커 탐사선',
      },
      inspectorTitle: '관측값 한눈에 보기',
      kpLabel: 'Kp 전역 / Kk 한반도',
      windLabel: '태양풍 (ACE)',
      imfLabel: '행성간 자기장 (Bt / Bz)',
      jejuLabel: '제주 자기장 (F)',
      ionoLabel: '이천 전리권 (S4 / TEC)',
      probLabel: '3일 경보 확률',
      impactLabel: '24시간 분야별 영향 (KASA 예보)',
      seriesLabel: '24시간 Kp / Kk 추이',
      simBanner: 'G4 극심한 지자기 폭풍 시뮬레이션 중 (가상 데이터)',
      tooltip: {
        sun: '태양 (Active Sun)',
        sunDesc: '흑점 폭발과 태양풍의 근원입니다. 활동 수준에 따라 코로나 강도가 변합니다.',
        sunspot: '관측 흑점 AR',
        earth: '지구 (Earth)',
        earthDesc: '극지방 오로라 링은 실시간 Kp 지수에 비례해 강도와 높이가 달라집니다.',
        shield: '지구 자기권 방어막',
        shieldDesc: '태양풍 입자를 튕겨 내는 지구 주위의 보이지 않는 자기 방패입니다. Kp가 오르면 태양 쪽 경계(자기권계면)가 지구 쪽으로 눌립니다.',
        jeju: '제주 지구자기장 관측소',
        jejuDesc: '대한민국 제주(33.43°N, 126.30°E)에서 자기장 3축(Hx, Hy, Hz)과 총 세기(F)를 계측합니다.',
        satelliteImpact: '위성 운영 영향',
        altitude: '고도',
        parkerNow: (km: string, speed: string) => `지금 태양에서 ${km}만 km, 초속 ${speed} km`,
        starlink: (year: number, speed: string, lap: number) =>
          `${year}년에 발사한 인터넷 위성입니다. 초속 ${speed} km로 날며 ${lap}분마다 지구를 한 바퀴 돕니다.`,
        craft: {
          ace: { name: 'ACE 태양풍 관측위성', desc: '태양과 지구 사이 L1 지점에서 태양풍을 먼저 계측합니다. 이 화면의 태양풍 수치가 여기서 옵니다.' },
          goes: { name: 'GOES 정지궤도 위성', desc: '지구 자전과 함께 돌며 같은 자리를 내려다봅니다. 태양 X선과 고에너지 입자도 감시합니다.' },
          npp: { name: 'Suomi NPP 극궤도 위성', desc: '남극과 북극 상공을 지나며 구름, 오로라, 야간 불빛을 촬영합니다.' },
          iss: { name: '국제우주정거장 (ISS)', desc: '우주비행사가 머무는 연구 시설입니다. 약 93분마다 지구를 한 바퀴 돕니다.' },
          hubble: { name: '허블 우주망원경', desc: '1990년부터 대기 밖에서 우주를 찍어 온 망원경입니다.' },
          parker: { name: '파커 태양 탐사선', desc: '태양 코로나 속까지 들어가 태양풍이 시작되는 곳을 직접 재는 NASA 탐사선입니다. 약 88일마다 태양을 한 바퀴 돕니다.' },
        },
      },
    },
  },
  ja: {
    brandSub: 'KASA 宇宙天気管制',
    navGuide: '旅程',
    navExplore: '自由探索',
    modeLive: 'リアルタイム',
    modeStorm: 'G4 嵐シミュレーション',
    refresh: '更新',
    sseLive: 'リアルタイム接続中',
    sseWait: '接続待機中',
    sseLiveShort: '接続中',
    loadingLine: '私たちはみな、\nひとつの星の風の中で生きている',
    loadingTribute: '1958年、ユージン・パーカーがその風を初めて予測しました',
    loadingStatus: 'データを受信しています',
    level: {
      QUIET: '静穏',
      ACTIVE: 'やや活発',
      G1: '磁気嵐 G1',
      G2: '磁気嵐 G2',
      G3: '磁気嵐 G3',
      G4: '磁気嵐 G4',
      G5: '磁気嵐 G5',
    },
    impact: {
      LOW: '低',
      MODERATE: '中',
      HIGH: '高',
    },
    sectors: {
      satellite: { title: '衛星運用', desc: '姿勢制御、太陽電池パネル、信号安定性' },
      aviation: { title: '航空運航', desc: '極域航路の被ばく、長距離無線通信' },
      navigation: { title: 'GPS測位', desc: '電離圏擾乱による測位誤差の可能性' },
      power: { title: '電力網', desc: '高緯度送電線の誘導電流および変圧器負荷' },
      broadcast: { title: '放送・通信', desc: '短波(HF)通信減衰および衛星放送干渉' },
    },
    v1: {
      cursorHint: '大きさと距離は一画面に収まるよう縮めています。実際の太陽は地球から1億5千万km離れています。',
      scrollNext: '太陽から見ていく',
      heroTitle: {
        QUIET: '今日の地球の磁場は穏やかです',
        ACTIVE: '地球の磁場が少し乱れています',
        G1: '弱い磁気嵐が起きています',
        G2: '磁気嵐が起きています',
        G3: '強い磁気嵐が起きています',
        G4: '非常に強い磁気嵐が起きています',
        G5: '最も強い等級の磁気嵐です',
        storm: 'G4の極端な磁気嵐が来たら',
      },
      levelMeaning: {
        QUIET: '今は磁気嵐は起きていません。',
        ACTIVE: 'まだ磁気嵐ではありません。',
        G1: '電力網や衛星に弱い影響が出ることがあります。',
        G2: '高緯度で電圧が不安定になったり、短波通信が途切れたりすることがあります。',
        G3: '衛星測位(GPS)や短波通信に時々問題が起きることがあります。',
        G4: '電力網、GPS、通信に障害が起きることがあります。',
        G5: '広い地域の電力網や通信に大きな問題が起きることがあります。',
      },
      levelBasis: 'G1〜G5はNASA・NOAA・KASAが共通で使う磁気嵐の等級です。',
      asOf: '時点',
      heroMetrics: {
        kp: '地球の地磁気擾乱 (Kp)',
        kk: '朝鮮半島指数 (Kk)',
        wind: '太陽風速度',
        g1: '本日 G1 確率',
      },
      chapters: [
        { id: 'hero', label: '概要' },
        { id: 'sun', label: '太陽と黒点' },
        { id: 'wind', label: '太陽風' },
        { id: 'earth', label: '磁気圏と済州' },
        { id: 'impact', label: '地上影響' },
      ],
      sun: {
        title: '太陽表面と活動黒点',
        desc: '黒点は強い磁場が集中した領域です。規模と磁場構造が複雑になると、短波通信障害を起こすX線フレア(R)や数十億トン規模のプラズマ雲(CME)が放出される可能性が高まります。',
        activeCount: '観測黒点数',
        spotHint: '太陽の黒点にカーソルを合わせると変化の内訳が見られます。',
        turnHint: '太陽を左右にドラッグすると回せます。地球から見えない裏側は観測データがないため、黒点を描いていません。',
        noSpots: '現在、特筆すべき黒点はありません',
        flareProb: 'フレア発生確率 (R1 / R3)',
        colNum: '番号',
        colLoc: '位置',
        colSize: '規模変化',
        colMag: '磁場変化',
      },
      wind: {
        title: 'ACE衛星が測る太陽風',
        desc: '回転するスプリンクラーが水滴を飛ばすように太陽が放つ粒子の風(太陽風)を、地球から150万km手前のACE衛星がいち早く計測しています。',
        speed: '太陽風速度',
        density: '陽子密度',
        temp: 'イオン温度',
        speedNote: '平常 300〜450 km/s(時速約108万〜162万km)、嵐 700 km/s(時速約252万km)以上',
        trendTitle: 'リアルタイム太陽風速度推移 (km/s)',
        imfTitle: '惑星間磁場 (NOAA SWPC)',
        imfBz: '南北磁場 (Bz)',
        imfHint: '地球の磁場は北向き(+)です。太陽風の磁場Bzが逆の南向き(-)へ下がるほど盾の扉が開き磁気嵐が強まります (-10 nT以下で注意)。',
        imfTrendTitle: 'リアルタイム Bz 推移 (nT・負ほど南向き)',
      },
      earth: {
        title: '地球磁気圏と済州観測所',
        desc: '地球を包む見えない磁気の盾(磁気圏)が太陽風を防いでいます。太陽風が強まると太陽側の境界(磁気圏界面)が地球側へ押し込まれ、極域オーロラが強まります。',
        kpChartTitle: '直近24時間 Kp(世界) 対 Kk(韓国)、韓国時間',
        kpHint: '台風や地震の階級のように地磁気の揺れを0〜9で表します (Kp 5からG1磁気嵐)。',
        jejuTitle: '済州 地磁気観測所 (33.43°N, 126.30°E)',
        totalF: '全磁力 (F)',
        jejuHint: '済州の磁場の強さは普段 約49,200 nTです。短い時間に数十〜数百 nT変わると、地球の磁場が乱れているサインです。',
        jejuPhotoAlt: '衛星から見た済州島。中央に緑の漢拏山があります。',
        ionoTitle: '利川 電離圏観測所 (GPS電波の揺らぎ)',
        ionoS4: 'シンチレーション (S4最大)',
        ionoAvg: '平均',
        ionoMax24: '24時間最大',
        ionoTec: '電子数(TEC)',
        ionoSat: '衛星',
        ionoHint: '星が瞬くように電離圏の電子密度変化でGPS電波が揺らぐ度合いです (S4 0.3未満で安定・L1補正前で1 TECUあたり約16 cm遅延)。',
      },
      impact: {
        title: '分野別の影響と3日間予報',
        desc: 'KASAの3日間予報と3種1〜5段階の警報確率(R 短波通信・S 極域放射線・G 地磁気嵐)をインフラ別の影響度で整理しました。',
        probTitle: '今後3日間の警報発生確率',
        probLegend: {
          r1: 'R1 電波障害',
          s1: 'S1 太陽粒子',
          g1: 'G1 地磁気擾乱',
          g2: 'G2 中規模嵐',
        },
        day1: '本日',
        day2: '明日',
        day3: '明後日',
        summaryTitle: '予報官ブリーフィング',
        outlookTitle: '27日間 長期見通し (太陽自転周期)',
        outlookKp: '予想 日最大 Kp',
        outlookFlux: '太陽電波フラックス (F10.7, sfu)',
        outlookFluxHint: '太陽の基本的な活動指標(極小期 約65〜70、活動期 150〜250+ sfu)。高いほど上層大気が膨張し低軌道衛星の空気抵抗が増えます。',
        tryStorm: 'G4 嵐シミュレーション比較',
        backLive: 'リアルタイム実況に戻る',
      },
      footerSource: 'データ出典: 韓国宇宙環境センター(KASA)・NOAA SWPC 公開 Open API',
      footerImagery: '画像・3Dモデル: NASA, Solar System Scope (CC BY 4.0), Copernicus Sentinel-2',
      footerStack: '技術: React, Three.js, d3-geo, d3-shape, simplex-noise, GSAP, Lenis',
    },
    v2: {
      missionTitle: '視点の移動',
      bodies: {
        sun: { name: '太陽', fact: '直径139万km、地球の109倍' },
        ace: { name: 'ACE', fact: '地球から150万km' },
        earth: { name: '地球', fact: '直径1万2,756km' },
        goes: { name: 'GOES', fact: '' },
        npp: { name: 'Suomi NPP', fact: '' },
        iss: { name: 'ISS', fact: '' },
        hubble: { name: 'ハッブル', fact: '' },
        parker: { name: 'パーカー探査機', fact: '' },
      },
      orbitHint: 'ドラッグで回転、ホイールで拡大。天体にカーソルを合わせると説明が出ます。',
      speedNote: (globe: number, orbit: number) =>
        `見やすいように、地球の自転は実際の${globe}倍、低い軌道の衛星は${orbit}倍の速さで表示しています。そのため衛星は、地球の自転に比べて実際より遅く見えます。`,
      cameraPresets: {
        overview: '全体俯瞰',
        sun: '太陽と黒点',
        wind: '太陽風経路',
        earth: '地球磁気圏',
        jeju: '済州観測所',
        parker: 'パーカー探査機',
      },
      inspectorTitle: '観測値の一覧',
      kpLabel: 'Kp 世界 / Kk 韓国',
      windLabel: '太陽風 (ACE)',
      imfLabel: '惑星間磁場 (Bt / Bz)',
      jejuLabel: '済州 地磁気 (F)',
      ionoLabel: '利川 電離圏 (S4 / TEC)',
      probLabel: '3日間 警報確率',
      impactLabel: '24時間の分野別影響 (KASA予報)',
      seriesLabel: '24時間 Kp / Kk 推移 (韓国時間)',
      simBanner: 'G4 極端な地磁気嵐シミュレーション中（仮想データ）',
      tooltip: {
        sun: '太陽 (Active Sun)',
        sunDesc: '黒点爆発と太陽風の源です。活動レベルに応じてコロナ強度が変化します。',
        sunspot: '観測黒点 AR',
        earth: '地球 (Earth)',
        earthDesc: '極域オーロラリングはリアルタイムKp指数に比例して変化します。',
        shield: '地球磁気圏シールド',
        shieldDesc: '太陽風粒子を跳ね返す地球周囲の見えない磁気の盾です。Kpが上がると太陽側の境界(磁気圏界面)が地球側へ押し込まれます。',
        jeju: '済州 地磁気観測所',
        jejuDesc: '韓国・済州(33.43°N, 126.30°E)で地磁気3軸(Hx, Hy, Hz)と全磁力(F)を計測します。',
        satelliteImpact: '衛星運用への影響',
        altitude: '高度',
        parkerNow: (km: string, speed: string) => `現在、太陽から${km}万km、秒速${speed} km`,
        starlink: (year: number, speed: string, lap: number) =>
          `${year}年に打ち上げられたインターネット衛星です。秒速${speed} kmで飛び、${lap}分で地球を1周します。`,
        craft: {
          ace: { name: 'ACE 太陽風観測衛星', desc: '太陽と地球の間のL1点で太陽風をいち早く計測します。この画面の太陽風の値はここから届きます。' },
          goes: { name: 'GOES 静止軌道衛星', desc: '地球の自転とともに回り、同じ場所を見守ります。太陽X線と高エネルギー粒子も監視します。' },
          npp: { name: 'Suomi NPP 極軌道衛星', desc: '北極と南極の上空を通り、雲、オーロラ、夜の光を撮影します。' },
          iss: { name: '国際宇宙ステーション (ISS)', desc: '宇宙飛行士が滞在する研究施設です。約93分で地球を1周します。' },
          hubble: { name: 'ハッブル宇宙望遠鏡', desc: '1990年から大気の外で宇宙を撮り続けている望遠鏡です。' },
          parker: { name: 'パーカー・ソーラー・プローブ', desc: '太陽コロナの中まで入り、太陽風が生まれる場所を直接測るNASAの探査機です。約88日で太陽を1周します。' },
        },
      },
    },
  },
} as const;
