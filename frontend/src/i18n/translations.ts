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

export function formatZoneTime(raw: string | undefined, zone: 'KST' | 'UTC' = 'KST'): string {
  if (!raw) return `미수신 ${zone}`;
  const trimmed = raw.trim();
  if (/^\d{12,14}$/.test(trimmed)) {
    const hh = trimmed.slice(8, 10);
    const mm = trimmed.slice(10, 12);
    return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)} ${hh}:${mm} ${zone}`;
  }
  const isoMatch = trimmed.match(/(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]} ${isoMatch[2]} ${zone}`;
  }
  return `${trimmed} ${zone}`;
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
  return `태양풍이 시속 약 ${speedKmh}만 km로 평온하게 흐르며, 지구 자기권은 Kp ${kp}로 안정 상태입니다.`;
}

export const translations = {
  ko: {
    brandSub: 'KASA 우주환경 관제',
    navGuide: '여정',
    navExplore: '직접 탐색',
    modeLive: 'LIVE 실황',
    modeStorm: 'G4 폭풍 시뮬레이션',
    refresh: '갱신',
    sseLive: '실시간 스트림 연결됨',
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
      satellite: { title: '위성 운영', desc: '자세 제어, 태양전지판, 신호 안정성' },
      aviation: { title: '항공 운항', desc: '극지방 항로 방사선, 장거리 무선 통신' },
      navigation: { title: 'GPS 항법', desc: '전리권 교란에 따른 위치 오차 가능성' },
      power: { title: '전력망', desc: '고위도 송전선 유도 전류 및 변압기 부하' },
      broadcast: { title: '방송·통신', desc: '단파(HF) 통신 감쇠 및 위성 방송 간섭' },
    },
    v1: {
      cursorHint: '커서를 움직여 태양풍 입자와 자기장 라인 반응을 확인할 수 있습니다.',
      scrollNext: '태양 및 흑점 구간으로 이동',
      heroMetrics: {
        kp: '지자기 교란 (Kp)',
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
        spotHint: '캔버스의 흑점 마커에 커서를 올리면 변화 내역을 볼 수 있습니다.',
        noSpots: '현재 특이 흑점 없음',
        flareProb: '흑점 폭발 확률 (R1 / R3)',
        colNum: '번호',
        colLoc: '위치',
        colSize: '크기 변화',
        colMag: '자기장 변화',
      },
      wind: {
        title: 'L1 ACE 위성 태양풍 스트림',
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
      footerStack: '엔진: React, Three.js, d3-geo, d3-shape, simplex-noise, GSAP, Lenis',
    },
    v2: {
      missionTitle: '카메라 뷰 프리셋',
      orbitHint: '드래그 회전 / 휠 줌 / 오브젝트 호버 해설',
      cameraPresets: {
        overview: '전체 조망',
        sun: '태양과 흑점',
        wind: '태양풍 경로',
        earth: '지구 자기권',
        jeju: '제주 관측소',
      },
      inspectorTitle: '실시간 텔레메트리',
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
        satellite: '궤도 위성 (Satellite)',
        satelliteDesc: '통신, GPS, 기상 위성은 고에너지 입자 유입 시 자세 제어와 신호 영향을 받습니다.',
        ace: 'ACE 탐사선 (L1)',
        aceDesc: '지구에서 태양 쪽으로 약 150만 km 떨어진 L1 지점에서 태양풍을 먼저 측정합니다. 이 값이 지구 도착 약 1시간 전 경보가 됩니다.',
        sdo: 'SDO 태양 관측 위성',
        sdoDesc: '지구 정지궤도에서 태양 표면을 12초마다 촬영합니다. 흑점과 플레어를 가장 먼저 보는 눈입니다.',
      },
    },
  },
  ja: {
    brandSub: 'KASA 宇宙天気管制',
    navGuide: '旅程',
    navExplore: '自由探索',
    modeLive: 'LIVE 実況',
    modeStorm: 'G4 嵐シミュレーション',
    refresh: '更新',
    sseLive: 'リアルタイム接続中',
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
      satellite: { title: '衛星運用', desc: '姿勢制御、太陽電池パネル、信号安定性' },
      aviation: { title: '航空運航', desc: '極域航路の被ばく、長距離無線通信' },
      navigation: { title: 'GPS測位', desc: '電離圏擾乱による測位誤差の可能性' },
      power: { title: '電力網', desc: '高緯度送電線の誘導電流および変圧器負荷' },
      broadcast: { title: '放送・通信', desc: '短波(HF)通信減衰および衛星放送干渉' },
    },
    v1: {
      cursorHint: 'カーソルを動かすと太陽風粒子と磁力線の反応を確認できます。',
      scrollNext: '太陽・黒点セクションへ移動',
      heroMetrics: {
        kp: '地磁気擾乱 (Kp)',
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
        spotHint: 'キャンバス上の黒点マーカーにカーソルを合わせると詳細を表示します。',
        noSpots: '現在、特筆すべき黒点はありません',
        flareProb: 'フレア発生確率 (R1 / R3)',
        colNum: '番号',
        colLoc: '位置',
        colSize: '規模変化',
        colMag: '磁場変化',
      },
      wind: {
        title: 'L1 ACE 衛星 太陽風ストリーム',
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
        kpChartTitle: '直近24時間 Kp(世界) 対 Kk(韓国)',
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
      footerStack: '技術: React, Three.js, d3-geo, d3-shape, simplex-noise, GSAP, Lenis',
    },
    v2: {
      missionTitle: 'カメラビュー切替',
      orbitHint: 'ドラッグ回転 / ホイールズーム / ホバー解説',
      cameraPresets: {
        overview: '全体俯瞰',
        sun: '太陽と黒点',
        wind: '太陽風経路',
        earth: '地球磁気圏',
        jeju: '済州観測所',
      },
      inspectorTitle: 'リアルタイム・テレメトリ',
      kpLabel: 'Kp 世界 / Kk 韓国',
      windLabel: '太陽風 (ACE)',
      jejuLabel: '済州 地磁気 (F)',
      probLabel: '3日間 警報確率',
      impactLabel: '5大インフラ影響度',
      seriesLabel: '24時間 Kp / Kk 推移',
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
        satellite: '軌道衛星 (Satellite)',
        satelliteDesc: '通信、GPS、気象衛星は高エネルギー粒子で姿勢や信号に影響を受けます。',
        ace: 'ACE 探査機 (L1)',
        aceDesc: '地球から太陽方向へ約150万 km の L1 点で太陽風を先に測ります。この値が地球到達の約1時間前の警報になります。',
        sdo: 'SDO 太陽観測衛星',
        sdoDesc: '静止軌道から太陽表面を12秒ごとに撮影します。黒点やフレアを最初に捉える目です。',
      },
    },
  },
} as const;
