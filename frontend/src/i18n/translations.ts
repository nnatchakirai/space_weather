import type { ImpactLevel, Lang, OverallLevel, SpaceWeatherSnapshot } from '../types/spaceWeather';

export const LEVEL_COLORS: Record<OverallLevel, string> = {
  CALM: '#38f2c2',
  WATCH: '#fbbf24',
  WARNING: '#fb923c',
  SEVERE: '#ff4d6d',
};

export const IMPACT_COLORS: Record<ImpactLevel, string> = {
  LOW: '#38f2c2',
  MODERATE: '#fbbf24',
  HIGH: '#ff4d6d',
};

export function getHeroNarrative(snapshot: SpaceWeatherSnapshot, lang: Lang): string {
  const speedKmh = Math.round((snapshot.solarWind.bulkSpeed * 3600) / 10000); // 만 km/h
  const kp = snapshot.geomagnetic.kpCurrent.toFixed(1);
  if (lang === 'ja') {
    if (snapshot.overallLevel === 'SEVERE') {
      return `現在、太陽風が時速約${speedKmh}万kmで到達しており、地磁気指数Kp ${kp}の極端な磁気嵐が地球の磁気圏を強く圧縮しています。`;
    }
    if (snapshot.overallLevel === 'WARNING') {
      return `太陽風が時速約${speedKmh}万kmまで加速しています。地磁気指数Kp ${kp}で、衛星通信やGPSに注意が必要な状態です。`;
    }
    if (snapshot.overallLevel === 'WATCH') {
      return `太陽風は時速約${speedKmh}万kmで流れています。地磁気指数Kp ${kp}で、磁気圏にわずかな揺らぎが観測されています。`;
    }
    return `現在、太陽風は時速約${speedKmh}万kmで穏やかに流れており、地球の磁気シールド（Kp ${kp}）が安定して私たちの生活を守っています。`;
  }
  if (snapshot.overallLevel === 'SEVERE') {
    return `지금 태양풍이 시속 약 ${speedKmh}만 km로 강타하고 있으며, 지자기 지수 Kp ${kp}의 극심한 폭풍이 지구 자기권 방어막을 크게 압축하고 있습니다.`;
  }
  if (snapshot.overallLevel === 'WARNING') {
    return `태양풍이 시속 약 ${speedKmh}만 km로 빨라졌습니다. 지자기 지수 Kp ${kp} 수준으로 위성 통신·항공·GPS 주의가 필요합니다.`;
  }
  if (snapshot.overallLevel === 'WATCH') {
    return `태양풍이 시속 약 ${speedKmh}만 km로 흐르고 있습니다. 지자기 지수 Kp ${kp}로 자기권에 경미한 흔들림이 관측됩니다.`;
  }
  return `지금 태양풍은 시속 약 ${speedKmh}만 km로 평온하게 흐르고 있으며, 지구 자기장 방어막(Kp ${kp})이 안정적으로 일상을 지키고 있습니다.`;
}

export const translations = {
  ko: {
    brandSub: 'KASA 우주환경 실시간 시각화',
    navV1: '1안 · 시네마틱 여정',
    navV2: '2안 · 3D 관제실',
    modeLive: 'LIVE 실황',
    modeStorm: 'G4 폭풍 시뮬레이션',
    refresh: '갱신',
    sseLive: '실시간 연결',
    sseWait: '연결 대기',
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
      satellite: { title: '위성 운영', desc: '위성 자세 제어·태양전지판·신호 안정성' },
      aviation: { title: '항공 운항', desc: '극지방 항로 방사선·장거리 무선 통신' },
      navigation: { title: 'GPS 항법', desc: '전리권 교란에 따른 위치 오차 가능성' },
      power: { title: '전력망', desc: '고위도 송전선 유도 전류 및 변압기 부하' },
      broadcast: { title: '방송·통신', desc: '단파(HF) 통신 감쇠 및 위성 방송 간섭' },
    },
    v1: {
      eyebrow: 'REAL-TIME SPACE WEATHER ODYSSEY',
      scrollHint: '스크롤하여 태양에서 지구까지의 우주 여정을 탐험하세요',
      cursorHint: '마우스 커서를 움직여 태양풍 입자와 자기장 라인과 상호작용해 보세요',
      heroMetrics: {
        kp: '지자기 교란 (Kp)',
        kk: '한반도 지자기 (Kk)',
        wind: '태양풍 속도',
        g1: '오늘 G1 확률',
      },
      chapters: [
        { id: 'hero', label: '개요' },
        { id: 'sun', label: '태양 & 흑점' },
        { id: 'wind', label: '태양풍' },
        { id: 'earth', label: '자기권 & 제주' },
        { id: 'impact', label: '지상 영향' },
      ],
      sun: {
        tag: 'CHAPTER 01 · ACTIVE SUN',
        title: '모든 우주날씨의 시작,\n태양 표면과 흑점',
        desc: '흑점은 태양 표면의 강력한 자기장이 뭉친 영역입니다. 흑점이 크고 복잡해지면 X선 폭발(R)과 플라즈마 방출(CME)이 발생해 지구로 향합니다.',
        activeCount: '현재 관측 흑점',
        spotHint: '태양 위 발광 마커에 커서를 올리면 흑점 변화를 확인할 수 있습니다.',
        noSpots: '현재 특이 흑점 없음',
        flareProb: '흑점 폭발 확률 (R1 / R3)',
      },
      wind: {
        tag: 'CHAPTER 02 · ACE SATELLITE L1',
        title: '150만 km 전방에서 감시하는\n태양풍 스트림',
        desc: '태양과 지구 사이 L1 라그랑주 지점의 ACE 위성이 실시간으로 태양풍을 측정합니다. 커서로 입자를 가르면 속도와 밀도가 주는 에너지를 직관적으로 느낄 수 있습니다.',
        speed: '태양풍 속도',
        density: '양성자 밀도',
        temp: '이온 온도',
        speedNote: '평소 300~450 km/s · 폭풍 시 700+ km/s',
        trendTitle: '실시간 태양풍 속도 추이 (km/s)',
      },
      earth: {
        tag: 'CHAPTER 03 · MAGNETOSPHERE & JEJU',
        title: '보이지 않는 방패,\n지구 자기권과 한반도 관측',
        desc: '태양풍이 거세질수록 지구 자기장 방어막(Bow Shock)이 눌리고 극지방의 오로라가 짙어집니다. 아래는 국내 제주 관측소가 1초 단위로 측정한 실시간 자기장 값입니다.',
        kpChartTitle: '최근 24시간 Kp(전역) vs Kk(한반도)',
        jejuTitle: '제주 지구자기장 관측소 (33.5°N, 126.5°E)',
        totalF: '전체 자기장 세기 (F)',
      },
      impact: {
        tag: 'CHAPTER 04 · EARTH IMPACT & FORECAST',
        title: '오늘 우주날씨가\n지상 5대 인프라에 미치는 영향',
        desc: '우주환경센터(KASA) 3일 예보와 경보 확률을 일상 인프라 언어로 번역했습니다.',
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
        tryStorm: 'G4 폭풍 시뮬레이션으로 변화 비교하기',
        backLive: '실시간 실황 데이터로 돌아가기',
      },
    },
    v2: {
      missionTitle: '3D 실시간 우주 관제실',
      orbitHint: '드래그: 회전 · 휠: 줌 · 오브젝트 호버: 실시간 해설',
      cameraPresets: {
        overview: '전체 조망',
        sun: '태양 & 흑점',
        wind: '태양풍 경로',
        earth: '지구 자기권',
        jeju: '제주 관측소',
      },
      inspectorTitle: '실시간 텔레메트리',
      kpLabel: 'Kp 전역 / Kk 한국',
      windLabel: '태양풍 (ACE 위성)',
      jejuLabel: '제주 자기장 (F)',
      probLabel: '3일 경보 확률',
      impactLabel: '5대 인프라 영향도',
      seriesLabel: '24시간 Kp / Kk 추이',
      simBanner: 'G4 극심한 지자기 폭풍 시뮬레이션 중 (가상 데이터)',
      tooltip: {
        sun: '태양 (Active Sun)',
        sunDesc: '흑점 폭발과 태양풍의 근원입니다. 현재 활동 수준에 따라 코로나 색온도가 변합니다.',
        sunspot: '관측 흑점 AR',
        earth: '지구 (Earth)',
        earthDesc: '지구 자전축 극지방의 오로라 링은 실시간 Kp 지수에 비례해 강렬하게 진동합니다.',
        shield: '지구 자기권 방어막',
        shieldDesc: '태양풍 입자를 튕겨내는 보이지 않는 방패입니다. Kp가 높아질수록 태양 쪽으로 압축됩니다.',
        jeju: '제주 지구자기장 관측소',
        jejuDesc: '대한민국 제주(33.5°N, 126.5°E)에서 실시간 자기장 3축(Hx, Hy, Hz)과 총 세기(F)를 감시합니다.',
        satellite: '궤도 위성 (Satellite)',
        satelliteDesc: '통신·GPS·기상 위성은 태양풍 및 고에너지 입자 유입 시 자세 제어와 신호 영향을 받습니다.',
      },
    },
  },
  ja: {
    brandSub: 'KASA 宇宙天気リアルタイム可視化',
    navV1: '案1 · シネマティック体験',
    navV2: '案2 · 3D 管制室',
    modeLive: 'LIVE 実況',
    modeStorm: 'G4 嵐シミュレーション',
    refresh: '更新',
    sseLive: 'リアルタイム接続',
    sseWait: '接続待機中',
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
      satellite: { title: '衛星運用', desc: '姿勢制御・太陽電池パネル・信号安定性' },
      aviation: { title: '航空運航', desc: '極域航路の被ばく・長距離無線通信' },
      navigation: { title: 'GPS測位', desc: '電離圏擾乱による測位誤差の可能性' },
      power: { title: '電力網', desc: '高緯度送電線の誘導電流・変圧器負荷' },
      broadcast: { title: '放送・通信', desc: '短波(HF)通信減衰・衛星放送干渉' },
    },
    v1: {
      eyebrow: 'REAL-TIME SPACE WEATHER ODYSSEY',
      scrollHint: 'スクロールして太陽から地球までの宇宙の旅を体感してください',
      cursorHint: 'マウスカーソルを動かして太陽風粒子や磁力線と干渉してみましょう',
      heroMetrics: {
        kp: '地磁気擾乱 (Kp)',
        kk: '朝鮮半島指数 (Kk)',
        wind: '太陽風速度',
        g1: '本日 G1 確率',
      },
      chapters: [
        { id: 'hero', label: '概要' },
        { id: 'sun', label: '太陽・黒点' },
        { id: 'wind', label: '太陽風' },
        { id: 'earth', label: '磁気圏・済州' },
        { id: 'impact', label: '地上影響' },
      ],
      sun: {
        tag: 'CHAPTER 01 · ACTIVE SUN',
        title: 'すべての宇宙天気の始まり、\n太陽表面と黒点',
        desc: '黒点は太陽表面の強い磁場が集まる領域です。大きく複雑になるとX線フレア(R)やプラズマ放出(CME)を起こし、地球へ向かいます。',
        activeCount: '観測中の黒点',
        spotHint: '太陽上の発光マーカーにカーソルを合わせると詳細を表示します。',
        noSpots: '現在、特筆すべき黒点はありません',
        flareProb: 'フレア発生確率 (R1 / R3)',
      },
      wind: {
        tag: 'CHAPTER 02 · ACE SATELLITE L1',
        title: '150万km前方から監視する\n太陽風ストリーム',
        desc: '太陽と地球の間のL1点にあるACE衛星が太陽風をリアルタイム観測。カーソルで粒子をかき分けると速度と密度のエネルギーが体感できます。',
        speed: '太陽風速度',
        density: '陽子密度',
        temp: 'イオン温度',
        speedNote: '平常 300〜450 km/s · 嵐 700+ km/s',
        trendTitle: 'リアルタイム太陽風速度推移 (km/s)',
      },
      earth: {
        tag: 'CHAPTER 03 · MAGNETOSPHERE & JEJU',
        title: '見えない盾、\n地球磁気圏と済州観測所',
        desc: '太陽風が強まるほど磁気シールド(Bow Shock)が圧縮され、極域オーロラが激しく輝きます。下は韓国・済州観測所のリアルタイム地磁気値です。',
        kpChartTitle: '直近24時間 Kp(世界) vs Kk(韓国)',
        jejuTitle: '済州 地磁気観測所 (33.5°N, 126.5°E)',
        totalF: '全磁力 (F)',
      },
      impact: {
        tag: 'CHAPTER 04 · EARTH IMPACT & FORECAST',
        title: '今日の宇宙天気が\n地上5大インフラに与える影響',
        desc: 'KASAの3日予報と警報確率を、日常インフラの言葉に翻訳して可視化しました。',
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
        tryStorm: 'G4 嵐シミュレーションで変化を比較する',
        backLive: 'リアルタイム実況データに戻る',
      },
    },
    v2: {
      missionTitle: '3D リアルタイム宇宙管制室',
      orbitHint: 'ドラッグ: 回転 · ホイール: ズーム · ホバー: リアルタイム解説',
      cameraPresets: {
        overview: '全体俯瞰',
        sun: '太陽・黒点',
        wind: '太陽風経路',
        earth: '地球磁気圏',
        jeju: '済州観測所',
      },
      inspectorTitle: 'リアルタイム・テレメトリ',
      kpLabel: 'Kp 世界 / Kk 韓国',
      windLabel: '太陽風 (ACE 衛星)',
      jejuLabel: '済州 地磁気 (F)',
      probLabel: '3日間 警報確率',
      impactLabel: '5大インフラ影響度',
      seriesLabel: '24時間 Kp / Kk 推移',
      simBanner: 'G4 極端な地磁気嵐シミュレーション中（仮想データ）',
      tooltip: {
        sun: '太陽 (Active Sun)',
        sunDesc: '黒点爆発と太陽風の源です。活動レベルに応じてコロナの色温度が変化します。',
        sunspot: '観測黒点 AR',
        earth: '地球 (Earth)',
        earthDesc: '極域のオーロラリングはリアルタイムKp指数に比例して強く発光・振動します。',
        shield: '地球磁気圏シールド',
        shieldDesc: '太陽風粒子を防ぐ見えない盾です。Kpが高まるほど太陽側へ圧縮されます。',
        jeju: '済州 地磁気観測所',
        jejuDesc: '韓国・済州(33.5°N, 126.5°E)で地磁気3軸(Hx, Hy, Hz)と全磁力(F)を監視しています。',
        satellite: '軌道衛星 (Satellite)',
        satelliteDesc: '通信・GPS・気象衛星は太陽風や高エネルギー粒子で姿勢・信号に影響を受けます。',
      },
    },
  },
} as const;
