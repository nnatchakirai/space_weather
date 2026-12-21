import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  Activity,
  ChevronDown,
  Compass,
  Plane,
  Radio,
  Satellite,
  Sun,
  Zap,
} from 'lucide-react';
import { DualBarChart, Sparkline } from '../components/Charts';
import {
  IMPACT_COLORS,
  LEVEL_COLORS,
  formatZoneTime,
  getHeroNarrative,
  translations,
} from '../i18n/translations';
import type { Lang, SpaceWeatherSnapshot, ViewMode } from '../types/spaceWeather';
import { JourneyCanvas, type HoveredSpot } from './JourneyCanvas';

gsap.registerPlugin(ScrollTrigger);

interface VariantJourneyProps {
  snapshot: SpaceWeatherSnapshot;
  lang: Lang;
  onChangeMode: (m: ViewMode) => void;
}

const SECTOR_ICONS = {
  satellite: Satellite,
  aviation: Plane,
  navigation: Compass,
  power: Zap,
  broadcast: Radio,
} as const;

function formatSpotText(text: string, lang: Lang): string {
  if (lang !== 'ja') return text;
  return text
    .replaceAll('유지', '維持')
    .replaceAll('급증', '急増')
    .replaceAll('증가', '増加')
    .replaceAll('감소', '減少')
    .replaceAll('복잡', '複雑')
    .replaceAll('상승', '上昇');
}

export function VariantJourney({ snapshot, lang, onChangeMode }: VariantJourneyProps) {
  const t = translations[lang];
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeIdx, setActiveIdx] = useState(0);
  const [hoveredSpot, setHoveredSpot] = useState<HoveredSpot | null>(null);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    if (!reducedMotion) {
      lenis = new Lenis({
        duration: 1.05,
        smoothWheel: true,
        wheelMultiplier: 0.95,
      });
      lenisRef.current = lenis;
      lenis.on('scroll', ScrollTrigger.update);
      tick = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: rootRef.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => {
          const p = self.progress;
          setScrollProgress(p);
          setActiveIdx(Math.min(4, Math.floor(p * 5 + 0.25)));
        },
      });

      if (!reducedMotion) {
        gsap.utils.toArray<HTMLElement>('.instrument-sheet').forEach((sheet) => {
          gsap.fromTo(
            sheet,
            { y: 20 },
            {
              y: 0,
              duration: 0.45,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: sheet,
                start: 'top 88%',
                toggleActions: 'play none none none',
              },
            }
          );
        });
      }
    }, rootRef);

    return () => {
      ctx.revert();
      if (tick) {
        gsap.ticker.remove(tick);
      }
      if (lenis) {
        lenis.destroy();
      }
      lenisRef.current = null;
    };
  }, []);

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { duration: 1.0 });
    } else {
      el.scrollIntoView({ behavior: 'auto' });
    }
  };

  const levelColor = LEVEL_COLORS[snapshot.overallLevel];
  const isStorm = snapshot.mode === 'STORM';
  const day1Prob = snapshot.probabilities.days[0];
  const kpItems = snapshot.geomagnetic.recentSeries.map((pt) => ({
    label: pt.time.slice(11, 16) || pt.time,
    a: pt.kp,
    b: pt.kk,
  }));
  const windSpeeds = snapshot.solarWind.trend.map((pt) => pt.speed);
  const magValues = snapshot.jejuMagnetism.trend.map((pt) => pt.totalF);
  const fetchedTime = formatZoneTime(snapshot.fetchedAt, 'KST');
  const jejuTime = formatZoneTime(snapshot.jejuMagnetism.observedAt, 'KST');
  const forecastTime = formatZoneTime(snapshot.probabilities.updatedAt, 'KST');

  return (
    <div ref={rootRef} className={`journey-root ${isStorm ? 'is-storm' : ''}`}>
      <JourneyCanvas
        snapshot={snapshot}
        scrollProgress={scrollProgress}
        lang={lang}
        onHoverSpot={setHoveredSpot}
      />

      {hoveredSpot && (
        <div
          className="spot-tooltip"
          style={{ left: hoveredSpot.x + 18, top: hoveredSpot.y - 12 }}
        >
          <div className="spot-tooltip__head">
            <Sun size={13} aria-hidden="true" />
            <strong className="measure">AR {hoveredSpot.spot.number}</strong>
            <span className="measure">{hoveredSpot.spot.location}</span>
          </div>
          <div className="spot-tooltip__meta">
            <span>{formatSpotText(hoveredSpot.spot.sizeChange, lang)}</span>
            <span>{formatSpotText(hoveredSpot.spot.magneticChange, lang)}</span>
          </div>
        </div>
      )}

      <aside className="chapter-rail" aria-label="Section Navigation">
        {t.v1.chapters.map((ch, i) => (
          <button
            key={ch.id}
            type="button"
            className={`rail-dot ${activeIdx === i ? 'is-active' : ''}`}
            aria-current={activeIdx === i ? 'true' : undefined}
            onClick={() => jumpTo(ch.id)}
          >
            <span className="rail-label">{ch.label}</span>
            <span className="rail-tick" aria-hidden="true" />
          </button>
        ))}
      </aside>

      <main id="main-content" className="journey-sections">
        {/* HERO: Rim Ledge Posture */}
        <section id="hero" className="j-section j-hero">
          <div className="hero-frame ticks">
            <div className="hero-top">
              <h1 className="hero-title">
                {isStorm
                  ? lang === 'ja'
                    ? 'G4 極端な磁気嵐'
                    : 'G4 극심한 지자기 폭풍'
                  : lang === 'ja'
                    ? '今日の宇宙天気'
                    : '오늘의 우주날씨'}
              </h1>

              <div className="hero-aside">
                <div className="hero-meta-row">
                  <span
                    className="level-tag"
                    style={{ borderColor: levelColor, color: levelColor }}
                    role="status"
                  >
                    {t.level[snapshot.overallLevel]}
                  </span>
                  <span className="measure">{fetchedTime}</span>
                </div>
                <p className="hero-narrative">{getHeroNarrative(snapshot, lang)}</p>
                <div className="hero-actions">
                  <button
                    type="button"
                    className={`btn-primary ${isStorm ? 'is-live' : ''}`}
                    onClick={() => onChangeMode(isStorm ? 'live' : 'storm')}
                  >
                    <Zap size={14} aria-hidden="true" />
                    <span>{isStorm ? t.v1.impact.backLive : t.v1.impact.tryStorm}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => jumpTo('sun')}
                  >
                    <span>{t.v1.scrollNext}</span>
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <div className="hero-telemetry">
              <div className="telemetry-cell">
                <strong className="telemetry-val measure" style={{ color: levelColor }}>
                  {snapshot.geomagnetic.kpCurrent.toFixed(1)}
                  <span className="telemetry-unit">Kp</span>
                </strong>
                <span className="telemetry-label">{t.v1.heroMetrics.kp}</span>
              </div>
              <div className="telemetry-cell">
                <strong className="telemetry-val measure">
                  {snapshot.geomagnetic.kkCurrent.toFixed(1)}
                  <span className="telemetry-unit">Kk</span>
                </strong>
                <span className="telemetry-label">{t.v1.heroMetrics.kk}</span>
              </div>
              <div className="telemetry-cell">
                <strong className="telemetry-val measure">
                  {snapshot.solarWind.bulkSpeed.toFixed(0)}
                  <span className="telemetry-unit">km/s</span>
                </strong>
                <span className="telemetry-label">{t.v1.heroMetrics.wind}</span>
              </div>
              <div className="telemetry-cell">
                <strong className="telemetry-val measure">
                  {day1Prob?.g1 ?? 0}
                  <span className="telemetry-unit">%</span>
                </strong>
                <span className="telemetry-label">{t.v1.heroMetrics.g1}</span>
              </div>
            </div>

            <div className="hero-foot">
              <span>{t.v1.cursorHint}</span>
              <span className="measure">{snapshot.sourceStatus}</span>
            </div>
          </div>
        </section>

        {/* CHAPTER 1: SUN & SUNSPOTS */}
        <section id="sun" className="j-section align-right">
          <article className="instrument-sheet ticks">
            <header className="sheet-head">
              <h2 className="chapter-title">{t.v1.sun.title}</h2>
              <p className="chapter-desc">{t.v1.sun.desc}</p>
            </header>

            <div className="stat-pair">
              <span>{t.v1.sun.activeCount}</span>
              <strong className="measure">{snapshot.sunspots.length}</strong>
            </div>

            {snapshot.sunspots.length === 0 ? (
              <div className="empty-note">{t.v1.sun.noSpots}</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{t.v1.sun.colNum}</th>
                    <th scope="col">{t.v1.sun.colLoc}</th>
                    <th scope="col">{t.v1.sun.colSize}</th>
                    <th scope="col">{t.v1.sun.colMag}</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.sunspots.map((s) => (
                    <tr key={s.number}>
                      <td className="is-spot-num measure">AR {s.number}</td>
                      <td className="measure">{s.location}</td>
                      <td>{formatSpotText(s.sizeChange, lang)}</td>
                      <td>{formatSpotText(s.magneticChange, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <p className="micro-hint">{t.v1.sun.spotHint}</p>

            {day1Prob && (
              <div className="prob-strip">
                <span className="prob-strip__label">{t.v1.sun.flareProb}</span>
                <div className="prob-strip__vals measure">
                  <strong>R1 {day1Prob.r1}%</strong>
                  <strong>R3 {day1Prob.r3}%</strong>
                </div>
              </div>
            )}
          </article>
        </section>

        {/* CHAPTER 2: SOLAR WIND */}
        <section id="wind" className="j-section align-left">
          <article className="instrument-sheet ticks">
            <header className="sheet-head">
              <h2 className="chapter-title">{t.v1.wind.title}</h2>
              <p className="chapter-desc">{t.v1.wind.desc}</p>
            </header>

            <div className="kpi-strip">
              <div className="kpi-cell">
                <span>{t.v1.wind.speed}</span>
                <strong
                  className="measure"
                  style={{ color: isStorm ? 'var(--color-level-severe)' : 'var(--color-accent-2)' }}
                >
                  {snapshot.solarWind.bulkSpeed.toFixed(1)}
                </strong>
                <small className="measure">km/s</small>
              </div>
              <div className="kpi-cell">
                <span>{t.v1.wind.density}</span>
                <strong className="measure">{snapshot.solarWind.protonDensity.toFixed(1)}</strong>
                <small className="measure">p/cm³</small>
              </div>
              <div className="kpi-cell">
                <span>{t.v1.wind.temp}</span>
                <strong className="measure">{(snapshot.solarWind.ionTemp / 1000).toFixed(0)}</strong>
                <small className="measure">×10³ K</small>
              </div>
            </div>

            <p className="micro-hint">{t.v1.wind.speedNote}</p>

            <div className="chart-section">
              <div className="chart-title">{t.v1.wind.trendTitle}</div>
              <Sparkline
                values={windSpeeds}
                color={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent-2)'}
                unit=" km/s"
              />
            </div>
          </article>
        </section>

        {/* CHAPTER 3: MAGNETOSPHERE & JEJU */}
        <section id="earth" className="j-section align-right">
          <article className="instrument-sheet ticks">
            <header className="sheet-head">
              <h2 className="chapter-title">{t.v1.earth.title}</h2>
              <p className="chapter-desc">{t.v1.earth.desc}</p>
            </header>

            <div className="chart-section">
              <div className="chart-title">{t.v1.earth.kpChartTitle}</div>
              <DualBarChart
                items={kpItems}
                colorA={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent)'}
                colorB="var(--color-accent-2)"
              />
            </div>

            <div className="jeju-section">
              <div className="chart-title">
                <Activity size={12} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
                {t.v1.earth.jejuTitle}
              </div>
              <div className="jeju-total">
                <span>{t.v1.earth.totalF}</span>
                <strong className="measure">{snapshot.jejuMagnetism.totalF.toFixed(2)} nT</strong>
              </div>
              <div className="jeju-axes measure">
                <span>Hx <b>{snapshot.jejuMagnetism.hx.toFixed(1)}</b></span>
                <span>Hy <b>{snapshot.jejuMagnetism.hy.toFixed(1)}</b></span>
                <span>Hz <b>{snapshot.jejuMagnetism.hz.toFixed(1)}</b></span>
                <span>{jejuTime}</span>
              </div>
              <Sparkline
                values={magValues}
                color={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent-2)'}
                height={54}
                unit=" nT"
              />
            </div>
          </article>
        </section>

        {/* CHAPTER 4: EARTH IMPACT & 3-DAY FORECAST */}
        <section id="impact" className="j-section j-impact">
          <div className="impact-sheet ticks">
            <header className="impact-head">
              <div>
                <h2 className="chapter-title">{t.v1.impact.title}</h2>
                <p className="chapter-desc">{t.v1.impact.desc}</p>
              </div>
              <span className="micro-hint measure">{forecastTime}</span>
            </header>

            <div className="sector-ledger">
              {(['satellite', 'aviation', 'navigation', 'power', 'broadcast'] as const).map((key) => {
                const Icon = SECTOR_ICONS[key];
                const lvl = snapshot.sectorImpacts[key] ?? 'LOW';
                const color = IMPACT_COLORS[lvl];
                return (
                  <div key={key} className="sector-cell">
                    <div className="sector-cell__top">
                      <Icon size={16} style={{ color }} aria-hidden="true" />
                      <span className="impact-badge" style={{ color, borderColor: color }}>
                        {t.impact[lvl]}
                      </span>
                    </div>
                    <h3>{t.sectors[key].title}</h3>
                    <p>{t.sectors[key].desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="impact-bottom">
              <div>
                <div className="chart-title">{t.v1.impact.probTitle}</div>
                <div className="prob-days">
                  {snapshot.probabilities.days.map((d) => {
                    const dayLabel =
                      d.dayOffset === 1
                        ? t.v1.impact.day1
                        : d.dayOffset === 2
                          ? t.v1.impact.day2
                          : t.v1.impact.day3;
                    return (
                      <div key={d.dayOffset} className="prob-day-row">
                        <span className="prob-day-name">{dayLabel}</span>
                        <div className="prob-bars">
                          <div className="pbar">
                            <span>{t.v1.impact.probLegend.g1}</span>
                            <div className="pbar-track">
                              <i
                                style={{
                                  transform: `scaleX(${Math.max(0, Math.min(1, d.g1 / 100))})`,
                                  background:
                                    d.g1 >= 50 ? 'var(--color-level-severe)' : 'var(--color-accent-2)',
                                }}
                              />
                            </div>
                            <b className="measure">{d.g1}%</b>
                          </div>
                          <div className="pbar">
                            <span>{t.v1.impact.probLegend.g2}</span>
                            <div className="pbar-track">
                              <i
                                style={{
                                  transform: `scaleX(${Math.max(0, Math.min(1, d.g2 / 100))})`,
                                  background: 'var(--color-accent)',
                                }}
                              />
                            </div>
                            <b className="measure">{d.g2}%</b>
                          </div>
                          <div className="pbar">
                            <span>{t.v1.impact.probLegend.r1}</span>
                            <div className="pbar-track">
                              <i
                                style={{
                                  transform: `scaleX(${Math.max(0, Math.min(1, d.r1 / 100))})`,
                                  background: 'var(--color-level-watch)',
                                }}
                              />
                            </div>
                            <b className="measure">{d.r1}%</b>
                          </div>
                          <div className="pbar">
                            <span>{t.v1.impact.probLegend.s1}</span>
                            <div className="pbar-track">
                              <i
                                style={{
                                  transform: `scaleX(${Math.max(0, Math.min(1, d.s1 / 100))})`,
                                  background: 'var(--color-accent-2)',
                                }}
                              />
                            </div>
                            <b className="measure">{d.s1}%</b>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="summary-col">
                <div className="chart-title">{t.v1.impact.summaryTitle}</div>
                <div className="summary-subject">
                  {lang === 'ja' && isStorm
                    ? 'G4 極端な地磁気嵐シミュレーション'
                    : lang === 'ja'
                      ? `${snapshot.forecastSummary.dayTitle}（原文 KASA）`
                      : snapshot.forecastSummary.dayTitle}
                </div>
                <p className="summary-body">
                  {lang === 'ja' && isStorm
                    ? '大規模なコロナ質量放出(CME)が地球磁気圏に到達した仮想シナリオです。太陽風速度が平時の2倍以上に達し、衛星・航空・GPS・短波通信への影響可能性が高まります。'
                    : lang === 'ja'
                      ? `${getHeroNarrative(snapshot, 'ja')}（韓国宇宙環境センターの原文ブリーフィングを基にリアルタイム集計）`
                      : snapshot.forecastSummary.daySummary}
                </p>
                <div className="summary-meta measure">
                  {snapshot.forecastSummary.writer && (
                    <span>KASA / {snapshot.forecastSummary.writer}</span>
                  )}
                  <span>{forecastTime}</span>
                </div>

                <button
                  type="button"
                  className="btn-secondary summary-cta"
                  onClick={() => onChangeMode(isStorm ? 'live' : 'storm')}
                >
                  <Zap size={14} aria-hidden="true" />
                  <span>{isStorm ? t.v1.impact.backLive : t.v1.impact.tryStorm}</span>
                </button>
              </div>
            </div>
          </div>

          <footer className="site-footer">
            <span>{t.v1.footerSource}</span>
            <span>{t.v1.footerStack}</span>
          </footer>
        </section>
      </main>
    </div>
  );
}
