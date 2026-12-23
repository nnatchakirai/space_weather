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

export interface ImfPoint {
  time: string;
  bt: number;
  bz: number;
}

export interface InterplanetaryMag {
  observedAt: string;
  source: string;
  bt: number;
  bx: number;
  by: number;
  bz: number;
  trend: ImfPoint[];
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

export interface IonospherePoint {
  time: string;
  s4Avg: number;
  s4Max: number;
  tecAvg: number;
}

export interface Ionosphere {
  observedAt: string;
  satelliteCount: number;
  s4Avg: number;
  s4Max: number;
  s4Max24: number;
  tecAvg: number;
  tecMax: number;
  trend: IonospherePoint[];
}

export interface Day27Point {
  date: string;
  flux: number;
  maxKp: number;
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
  interplanetaryMag: InterplanetaryMag;
  probabilities: Probabilities;
  jejuMagnetism: JejuMagnetism;
  ionosphere: Ionosphere;
  sunspots: Sunspot[];
  sectorImpacts: Record<string, ImpactLevel>;
  forecastSummary: ForecastSummary;
  outlook27: Day27Point[];
}
