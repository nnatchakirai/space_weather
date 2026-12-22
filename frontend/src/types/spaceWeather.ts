export type ViewMode = 'live' | 'storm';
export type Lang = 'ko' | 'ja';
/** guide: the scroll journey drives the camera; explore: the visitor flies the 3D scene freely */
export type ViewKind = 'guide' | 'explore';
export type OverallLevel = 'CALM' | 'WATCH' | 'WARNING' | 'SEVERE';
export type ImpactLevel = 'LOW' | 'MODERATE' | 'HIGH';

export interface KpPoint {
  time: string;
  kp: number;
  kk: number;
}

export interface Geomagnetic {
  kpCurrent: number;
  kkCurrent: number;
  kpMax24: number;
  kkMax24: number;
  observedAt: string;
  recentSeries: KpPoint[];
}

export interface SolarWindPoint {
  time: string;
  speed: number;
  density: number;
  temp: number;
}

export interface SolarWind {
  bulkSpeed: number;
  protonDensity: number;
  ionTemp: number;
  lastUpdate: string;
  trend: SolarWindPoint[];
}

export interface DayProb {
  dayOffset: number;
  r1: number;
  r3: number;
  s1: number;
  s3: number;
  g1: number;
  g2: number;
}

export interface Probabilities {
  updatedAt: string;
  days: DayProb[];
}

export interface MagPoint {
  time: string;
  totalF: number;
  hx: number;
  hy: number;
  hz: number;
}

export interface JejuMagnetism {
  observedAt: string;
  hx: number;
  hy: number;
  hz: number;
  totalF: number;
  trend: MagPoint[];
}

export interface Sunspot {
  number: string;
  location: string;
  latDeg: number;
  lonDeg: number;
  sizeChange: string;
  magneticChange: string;
}

export interface ForecastSummary {
  dayTitle: string;
  daySummary: string;
  day3Title: string;
  writer: string;
}

export interface SpaceWeatherSnapshot {
  mode: 'LIVE' | 'STORM';
  fetchedAt: string;
  sourceStatus: 'LIVE' | 'PARTIAL' | 'FALLBACK' | 'SIMULATION';
  overallLevel: OverallLevel;
  geomagnetic: Geomagnetic;
  solarWind: SolarWind;
  probabilities: Probabilities;
  jejuMagnetism: JejuMagnetism;
  sunspots: Sunspot[];
  sectorImpacts: Record<string, ImpactLevel>;
  forecastSummary: ForecastSummary;
}
