import type { ImpactLevel, Lang, OverallLevel, SpaceWeatherSnapshot } from '../types/spaceWeather';

export const LEVEL_COLORS: Record<OverallLevel, string> = {
  CALM: 'var(--color-level-calm)',
  WATCH: 'var(--color-level-watch)',
  WARNING: 'var(--color-level-warning)',
  SEVERE: 'var(--color-level-severe)',
};

export const IMPACT_COLORS: Record<ImpactLevel, string> = {
  LOW: 'var(--color-level-calm)',
  MODERATE: 'var(--color-level-watch)',
  HIGH: 'var(--color-level-severe)',
};

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * Snapshot times are all UTC, written as "2026-12-22T05:27:04Z", "2026-12-22 03:00:00" or "202612220516(52)".
 * Returns the Korean date and time to show, or null when the text is not a time.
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

/** Clock time only, for chart labels: "12:00". */
export function formatKstClock(raw: string): string {
  return toKst(raw)?.time ?? raw;
}

export function getHeroNarrative(snapshot: SpaceWeatherSnapshot, lang: Lang): string {
  const speedKmh = Math.round((snapshot.solarWind.bulkSpeed * 3600) / 10000);
  const kp = snapshot.geomagnetic.kpCurrent.toFixed(1);
  if (lang === 'ja') {
    if (snapshot.overallLevel === 'SEVERE') {
      return `太陽風が時速約${speedKmh}万kmで到達し、地磁気指数Kp ${kp}の極端な磁気嵐が磁気圏を圧縮しています。`;
    }
    if (snapshot.overallLevel === 'WARNING') {
      return `太陽風が時速約${speedKmh}万kmまで加速しています。Kp ${kp}で衛星通信とGPSの監視が必要です。`;
    }
    if (snapshot.overallLevel === 'WATCH') {
      return `太陽風は時速約${speedKmh}万kmです。Kp ${kp}で磁気圏に軽微な変動が観測されています。`;
    }
    return `太陽風は時速約${speedKmh}万kmで静穏に推移し、地球磁気圏はKp ${kp}で安定しています。`;
  }
  if (snapshot.overallLevel === 'SEVERE') {
    return `태양풍이 시속 약 ${speedKmh}만 km로 도달하고 있으며, Kp ${kp} 수준의 지자기 폭풍이 자기권을 강하게 압축하고 있습니다.`;
  }
  if (snapshot.overallLevel === 'WARNING') {
    return `태양풍이 시속 약 ${speedKmh}만 km로 가속되었습니다. Kp ${kp} 수준으로 위성 통신과 GPS 감시가 필요합니다.`;
  }
  if (snapshot.overallLevel === 'WATCH') {
    return `태양풍이 시속 약 ${speedKmh}만 km로 흐르며, Kp ${kp}의 경미한 자기권 변동이 관측되고 있습니다.`;
  }
  return `태양풍이 시속 약 ${speedKmh}만 km로 흐르고, 지구 자기권은 안정적입니다(Kp ${kp}).`;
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
    loadingTitle: '우주환경 데이터를 수신 중입니다…',
    loadingSub: '우주항공청 우주환경센터(KASA) 6개 공공 Open API 병렬 수집 중',
    level: {
      CALM: '평온',
      WATCH: '주의',
      WARNING: '경보',
      SEVERE: '심각',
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
        CALM: '오늘 태양과 지구 사이는 평온합니다',
        WATCH: '오늘 우주날씨는 주의 단계입니다',
        WARNING: '오늘 우주날씨는 경보 단계입니다',
        SEVERE: '오늘 우주날씨는 심각 단계입니다',
        storm: 'G4 극심한 지자기 폭풍이 온다면',
      },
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
        desc: '흑점은 강한 자기장이 집중된 영역입니다. 크기와 자기장 복잡도가 커지면 X선 폭발(R)과 코로나 물질 방출(CME) 가능성이 높아집니다.',
        activeCount: '관측 흑점 수',
        spotHint: '태양의 흑점에 커서를 올리면 변화 내역이 보입니다.',
        noSpots: '현재 특이 흑점 없음',
        flareProb: '흑점 폭발 확률 (R1 / R3)',
        colNum: '번호',
        colLoc: '위치',
        colSize: '크기 변화',
        colMag: '자기장 변화',
      },
      wind: {
        title: 'ACE 위성이 재는 태양풍',
        desc: '태양과 지구 사이 150만 km 전방의 ACE 위성이 실시간 태양풍을 계측합니다.',
        speed: '태양풍 속도',
        density: '양성자 밀도',
        temp: '이온 온도',
        speedNote: '평소 300~450 km/s, 폭풍 시 700+ km/s',
        trendTitle: '실시간 태양풍 속도 추이 (km/s)',
      },
      earth: {
        title: '지구 자기권과 제주 관측소',
        desc: '태양풍 압력이 커질수록 전면 자기권(Bow Shock)이 압축되고 극지방 오로라 활동이 강해집니다.',
        kpChartTitle: '최근 24시간 Kp(전역) 대비 Kk(한반도)',
        jejuTitle: '제주 지구자기장 관측소 (33.49°N, 126.53°E)',
        totalF: '전체 자기장 세기 (F)',
      },
      impact: {
        title: '지상 5대 인프라 영향 및 3일 예보',
        desc: 'KASA 3일 예보와 경보 확률을 인프라별 영향 등급으로 정리했습니다.',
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
        tryStorm: 'G4 폭풍 시뮬레이션 비교',
        backLive: '실시간 실황 복귀',
      },
      footerSource: '데이터 출처: 우주항공청 우주환경센터(KASA) 공공 Open API',
      footerImagery: '이미지·3D 모델: NASA, Solar System Scope (CC BY 4.0)',
      footerStack: '엔진: React, Three.js, d3-geo, d3-shape, simplex-noise, GSAP, Lenis',
    },
    v2: {
      missionTitle: '시점 이동',
      bodies: {
        sun: { name: '태양', fact: '지름 139만 km, 지구의 109배' },
        ace: { name: 'ACE', fact: '지구에서 150만 km' },
        earth: { name: '지구', fact: '지름 1만 2,756 km' },
      },
      orbitHint: '드래그하면 회전하고 휠로 확대합니다. 천체에 커서를 올리면 설명이 나옵니다.',
      cameraPresets: {
        overview: '전체 조망',
        sun: '태양과 흑점',
        wind: '태양풍 경로',
        earth: '지구 자기권',
        jeju: '제주 관측소',
      },
      inspectorTitle: '관측값 한눈에 보기',
      kpLabel: 'Kp 전역 / Kk 한반도',
      windLabel: '태양풍 (ACE)',
      jejuLabel: '제주 자기장 (F)',
      probLabel: '3일 경보 확률',
      impactLabel: '5대 인프라 영향도',
      seriesLabel: '24시간 Kp / Kk 추이',
      simBanner: 'G4 극심한 지자기 폭풍 시뮬레이션 중 (가상 데이터)',
      tooltip: {
        sun: '태양 (Active Sun)',
        sunDesc: '흑점 폭발과 태양풍의 근원입니다. 활동 수준에 따라 코로나 강도가 변합니다.',
        sunspot: '관측 흑점 AR',
        earth: '지구 (Earth)',
        earthDesc: '극지방 오로라 링은 실시간 Kp 지수에 비례해 강도와 높이가 달라집니다.',
        shield: '지구 자기권 방어막',
        shieldDesc: '태양풍 입자를 편향시키는 자기장 영역입니다. Kp 상승 시 태양 쪽으로 압축됩니다.',
        jeju: '제주 지구자기장 관측소',
        jejuDesc: '대한민국 제주(33.49°N, 126.53°E)에서 자기장 3축(Hx, Hy, Hz)과 총 세기(F)를 계측합니다.',
        satelliteImpact: '위성 운영 영향',
        craft: {
          ace: { name: 'ACE 태양풍 관측위성', desc: '태양과 지구 사이 L1 지점에서 태양풍을 먼저 계측합니다. 이 화면의 태양풍 수치가 여기서 옵니다.' },
          goes: { name: 'GOES 정지궤도 위성', desc: '지구 자전과 함께 돌며 같은 자리를 내려다봅니다. 태양 X선과 고에너지 입자도 감시합니다.' },
          npp: { name: 'Suomi NPP 극궤도 위성', desc: '남극과 북극 상공을 지나며 구름, 오로라, 야간 불빛을 촬영합니다.' },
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
    loadingTitle: '宇宙天気データを受信中…',
    loadingSub: '韓国宇宙環境センター(KASA) 6つの公開APIを並列取得中',
    level: {
      CALM: '静穏',
      WATCH: '注意',
      WARNING: '警報',
      SEVERE: '深刻',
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
        CALM: '今日、太陽と地球の間は穏やかです',
        WATCH: '今日の宇宙天気は注意レベルです',
        WARNING: '今日の宇宙天気は警報レベルです',
        SEVERE: '今日の宇宙天気は深刻レベルです',
        storm: 'G4の極端な磁気嵐が来たら',
      },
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
        desc: '黒点は強い磁場が集中した領域です。規模と磁場構造が複雑化するとX線フレア(R)とCMEの発生確率が高まります。',
        activeCount: '観測黒点数',
        spotHint: '太陽の黒点にカーソルを合わせると変化の内訳が見られます。',
        noSpots: '現在、特筆すべき黒点はありません',
        flareProb: 'フレア発生確率 (R1 / R3)',
        colNum: '番号',
        colLoc: '位置',
        colSize: '規模変化',
        colMag: '磁場変化',
      },
      wind: {
        title: 'ACE衛星が測る太陽風',
        desc: '太陽と地球の間、150万km前方のACE衛星が太陽風をリアルタイム観測しています。',
        speed: '太陽風速度',
        density: '陽子密度',
        temp: 'イオン温度',
        speedNote: '平常 300〜450 km/s、嵐 700+ km/s',
        trendTitle: 'リアルタイム太陽風速度推移 (km/s)',
      },
      earth: {
        title: '地球磁気圏と済州観測所',
        desc: '太陽風の圧力が高まると前面磁気圏(Bow Shock)が圧縮され、極域オーロラが強まります。',
        kpChartTitle: '直近24時間 Kp(世界) 対 Kk(韓国)、韓国時間',
        jejuTitle: '済州 地磁気観測所 (33.49°N, 126.53°E)',
        totalF: '全磁力 (F)',
      },
      impact: {
        title: '地上5大インフラ影響と3日間予報',
        desc: 'KASAの3日間予報と警報確率をインフラ別の影響度で整理しました。',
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
        tryStorm: 'G4 嵐シミュレーション比較',
        backLive: 'リアルタイム実況に戻る',
      },
      footerSource: 'データ出典: 韓国宇宙環境センター(KASA) 公開 Open API',
      footerImagery: '画像・3Dモデル: NASA, Solar System Scope (CC BY 4.0)',
      footerStack: '技術: React, Three.js, d3-geo, d3-shape, simplex-noise, GSAP, Lenis',
    },
    v2: {
      missionTitle: '視点の移動',
      bodies: {
        sun: { name: '太陽', fact: '直径139万km、地球の109倍' },
        ace: { name: 'ACE', fact: '地球から150万km' },
        earth: { name: '地球', fact: '直径1万2,756km' },
      },
      orbitHint: 'ドラッグで回転、ホイールで拡大。天体にカーソルを合わせると説明が出ます。',
      cameraPresets: {
        overview: '全体俯瞰',
        sun: '太陽と黒点',
        wind: '太陽風経路',
        earth: '地球磁気圏',
        jeju: '済州観測所',
      },
      inspectorTitle: '観測値の一覧',
      kpLabel: 'Kp 世界 / Kk 韓国',
      windLabel: '太陽風 (ACE)',
      jejuLabel: '済州 地磁気 (F)',
      probLabel: '3日間 警報確率',
      impactLabel: '5大インフラ影響度',
      seriesLabel: '24時間 Kp / Kk 推移 (韓国時間)',
      simBanner: 'G4 極端な地磁気嵐シミュレーション中（仮想データ）',
      tooltip: {
        sun: '太陽 (Active Sun)',
        sunDesc: '黒点爆発と太陽風の源です。活動レベルに応じてコロナ強度が変化します。',
        sunspot: '観測黒点 AR',
        earth: '地球 (Earth)',
        earthDesc: '極域オーロラリングはリアルタイムKp指数に比例して変化します。',
        shield: '地球磁気圏シールド',
        shieldDesc: '太陽風粒子を偏向させる磁場領域です。Kp上昇時に太陽側へ圧縮されます。',
        jeju: '済州 地磁気観測所',
        jejuDesc: '韓国・済州(33.49°N, 126.53°E)で地磁気3軸(Hx, Hy, Hz)と全磁力(F)を計測します。',
        satelliteImpact: '衛星運用への影響',
        craft: {
          ace: { name: 'ACE 太陽風観測衛星', desc: '太陽と地球の間のL1点で太陽風をいち早く計測します。この画面の太陽風の値はここから届きます。' },
          goes: { name: 'GOES 静止軌道衛星', desc: '地球の自転とともに回り、同じ場所を見守ります。太陽X線と高エネルギー粒子も監視します。' },
          npp: { name: 'Suomi NPP 極軌道衛星', desc: '北極と南極の上空を通り、雲、オーロラ、夜の光を撮影します。' },
        },
      },
    },
  },
} as const;
