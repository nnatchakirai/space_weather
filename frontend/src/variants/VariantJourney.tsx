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
  ShieldAlert,
  Sun,
  Wind,
  Zap,
} from 'lucide-react';
import { DualBarChart, Sparkline } from '../components/Charts';
import { IMPACT_COLORS, LEVEL_COLORS, getHeroNarrative, translations } from '../i18n/translations';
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
    const lenis = new Lenis({
      duration: 1.15,
      smoothWheel: true,
      wheelMultiplier: 0.95,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      // Master scroll progress trigger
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

      // Staggered entrances for chapter glass cards
      gsap.utils.toArray<HTMLElement>('.chapter-card').forEach((card) => {
        gsap.fromTo(
          card,
          { y: 46, opacity: 0.25 },
          {
            y: 0,
            opacity: 1,
            duration: 0.85,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 84%',
              toggleActions: 'play none none reverse',
            },
          }
        );
      });

      // Staggered entrance for sector impact cards
      gsap.fromTo(
        '.sector-card',
        { y: 28, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: '.sector-grid',
            start: 'top 85%',
            toggleActions: 'play none none reverse',
          },
        }
      );
    }, rootRef);

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { duration: 1.1 });
    } else {
      el.scrollIntoView({ behavior: 'smooth' });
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
            <Sun size={13} />
            <strong>AR {hoveredSpot.spot.number}</strong>
            <span>{hoveredSpot.spot.location}</span>
          </div>
          <div className="spot-tooltip__meta">
            <span>{formatSpotText(hoveredSpot.spot.sizeChange, lang)}</span>
            <span>{formatSpotText(hoveredSpot.spot.magneticChange, lang)}</span>
          </div>
        </div>
      )}

      <aside className="chapter-rail" aria-label="Chapter Navigation">
        {t.v1.chapters.map((ch, i) => (
          <button
            key={ch.id}
            type="button"
            className={`rail-dot ${activeIdx === i ? 'is-active' : ''}`}
            onClick={() => jumpTo(ch.id)}
          >
            <span className="rail-label">{ch.label}</span>
            <span className="rail-circle" />
          </button>
        ))}
      </aside>

      <main className="journey-sections">
        {/* HERO */}
        <section id="hero" className="j-section j-hero">
          <div className="j-hero__content">
            <div className="status-badge" style={{ borderColor: levelColor, color: levelColor }}>
              <span className="pulse-dot" style={{ background: levelColor }} />
              <span>{t.level[snapshot.overallLevel]}</span>
              <span className="badge-sep">·</span>
              <span>{snapshot.sourceStatus}</span>
            </div>

            <div className="eyebrow">{t.v1.eyebrow}</div>
            <h1 className="hero-title">
              {isStorm
                ? lang === 'ja'
                  ? 'G4 極端な磁気嵐'
                  : 'G4 극심한 지자기 폭풍'
                : lang === 'ja'
                  ? '今日の宇宙天気'
                  : '오늘의 우주날씨'}
            </h1>
            <p className="hero-narrative">{getHeroNarrative(snapshot, lang)}</p>

            <div className="hero-metrics">
              <div className="metric-chip">
                <span className="metric-label">{t.v1.heroMetrics.kp}</span>
                <strong className="metric-value" style={{ color: levelColor }}>
                  {snapshot.geomagnetic.kpCurrent.toFixed(1)}
                </strong>
              </div>
              <div className="metric-chip">
                <span className="metric-label">{t.v1.heroMetrics.kk}</span>
                <strong className="metric-value">{snapshot.geomagnetic.kkCurrent.toFixed(1)}</strong>
              </div>
              <div className="metric-chip">
                <span className="metric-label">{t.v1.heroMetrics.wind}</span>
                <strong className="metric-value">
                  {snapshot.solarWind.bulkSpeed.toFixed(0)} <small>km/s</small>
                </strong>
              </div>
              <div className="metric-chip">
                <span className="metric-label">{t.v1.heroMetrics.g1}</span>
                <strong className="metric-value">{day1Prob?.g1 ?? 0}%</strong>
              </div>
            </div>

            <div className="hero-hints">
              <span>{t.v1.cursorHint}</span>
            </div>
          </div>

          <button type="button" className="scroll-cue" onClick={() => jumpTo('sun')}>
            <span>{t.v1.scrollHint}</span>
            <ChevronDown size={18} />
          </button>
        </section>

        {/* CHAPTER 1: SUN & SUNSPOTS */}
        <section id="sun" className="j-section align-right">
          <div className="glass-card chapter-card">
            <div className="chapter-tag">
              <Sun size={14} />
              <span>{t.v1.sun.tag}</span>
            </div>
            <h2 className="chapter-title">{t.v1.sun.title}</h2>
            <p className="chapter-desc">{t.v1.sun.desc}</p>

            <div className="inline-stat">
              <span>{t.v1.sun.activeCount}</span>
              <strong>{snapshot.sunspots.length}</strong>
            </div>
            <p className="micro-hint">{t.v1.sun.spotHint}</p>

            <div className="spot-list">
              {snapshot.sunspots.length === 0 ? (
                <div className="empty-note">{t.v1.sun.noSpots}</div>
              ) : (
                snapshot.sunspots.map((s) => (
                  <div key={s.number} className="spot-row">
                    <span className="spot-num">AR {s.number}</span>
                    <span className="spot-loc">{s.location}</span>
                    <span className="spot-chg">{formatSpotText(s.sizeChange, lang)}</span>
                    <span className="spot-chg is-dim">{formatSpotText(s.magneticChange, lang)}</span>
                  </div>
                ))
              )}
            </div>

            {day1Prob && (
              <div className="prob-strip">
                <span className="prob-strip__label">{t.v1.sun.flareProb}</span>
                <div className="prob-strip__vals">
                  <strong>R1: {day1Prob.r1}%</strong>
                  <strong>R3: {day1Prob.r3}%</strong>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* CHAPTER 2: SOLAR WIND */}
        <section id="wind" className="j-section align-left">
          <div className="glass-card chapter-card">
            <div className="chapter-tag">
              <Wind size={14} />
              <span>{t.v1.wind.tag}</span>
            </div>
            <h2 className="chapter-title">{t.v1.wind.title}</h2>
            <p className="chapter-desc">{t.v1.wind.desc}</p>

            <div className="kpi-grid-3">
              <div className="kpi-mini">
                <span>{t.v1.wind.speed}</span>
                <strong style={{ color: isStorm ? '#ff4d6d' : '#38f2c2' }}>
                  {snapshot.solarWind.bulkSpeed.toFixed(1)}
                </strong>
                <small>km/s</small>
              </div>
              <div className="kpi-mini">
                <span>{t.v1.wind.density}</span>
                <strong>{snapshot.solarWind.protonDensity.toFixed(1)}</strong>
                <small>p/cm³</small>
              </div>
              <div className="kpi-mini">
                <span>{t.v1.wind.temp}</span>
                <strong>{(snapshot.solarWind.ionTemp / 1000).toFixed(0)}</strong>
                <small>×10³ K</small>
              </div>
            </div>
            <p className="micro-hint">{t.v1.wind.speedNote}</p>

            <div className="chart-box">
              <div className="chart-title">{t.v1.wind.trendTitle}</div>
              <Sparkline
                values={windSpeeds}
                color={isStorm ? '#ff4d6d' : '#38e8ff'}
                unit=" km/s"
              />
            </div>
          </div>
        </section>

        {/* CHAPTER 3: MAGNETOSPHERE & JEJU */}
        <section id="earth" className="j-section align-right">
          <div className="glass-card chapter-card">
            <div className="chapter-tag">
              <Activity size={14} />
              <span>{t.v1.earth.tag}</span>
            </div>
            <h2 className="chapter-title">{t.v1.earth.title}</h2>
            <p className="chapter-desc">{t.v1.earth.desc}</p>

            <div className="chart-box">
              <div className="chart-title">{t.v1.earth.kpChartTitle}</div>
              <DualBarChart items={kpItems} colorA={isStorm ? '#ff4d6d' : '#38f2c2'} colorB="#60a5fa" />
            </div>

            <div className="jeju-panel">
              <div className="chart-title">{t.v1.earth.jejuTitle}</div>
              <div className="jeju-total">
                <span>{t.v1.earth.totalF}</span>
                <strong>{snapshot.jejuMagnetism.totalF.toFixed(2)} nT</strong>
              </div>
              <div className="jeju-axes">
                <span>Hx <b>{snapshot.jejuMagnetism.hx.toFixed(1)}</b></span>
                <span>Hy <b>{snapshot.jejuMagnetism.hy.toFixed(1)}</b></span>
                <span>Hz <b>{snapshot.jejuMagnetism.hz.toFixed(1)}</b></span>
              </div>
              <Sparkline
                values={magValues}
                color={isStorm ? '#ff70a6' : '#38f2c2'}
                height={48}
                unit=" nT"
              />
            </div>
          </div>
        </section>

        {/* CHAPTER 4: EARTH IMPACT & 3-DAY FORECAST */}
        <section id="impact" className="j-section j-impact">
          <div className="impact-container">
            <div className="impact-head">
              <div className="chapter-tag">
                <ShieldAlert size={14} />
                <span>{t.v1.impact.tag}</span>
              </div>
              <h2 className="chapter-title">{t.v1.impact.title}</h2>
              <p className="chapter-desc">{t.v1.impact.desc}</p>
            </div>

            <div className="sector-grid">
              {(['satellite', 'aviation', 'navigation', 'power', 'broadcast'] as const).map((key) => {
                const Icon = SECTOR_ICONS[key];
                const lvl = snapshot.sectorImpacts[key] ?? 'LOW';
                const color = IMPACT_COLORS[lvl];
                return (
                  <div key={key} className="glass-card sector-card" style={{ borderTopColor: color }}>
                    <div className="sector-card__top">
                      <Icon size={18} style={{ color }} />
                      <span className="impact-badge" style={{ color, background: `${color}22` }}>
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
              <div className="glass-card prob-card">
                <div className="chart-title">{t.v1.impact.probTitle}</div>
                <div className="prob-days">
                  {snapshot.probabilities.days.map((d) => {
                    const dayLabel =
                      d.dayOffset === 1 ? t.v1.impact.day1 : d.dayOffset === 2 ? t.v1.impact.day2 : t.v1.impact.day3;
                    return (
                      <div key={d.dayOffset} className="prob-day-row">
                        <span className="prob-day-name">{dayLabel}</span>
                        <div className="prob-bars">
                          <div className="pbar">
                            <span>{t.v1.impact.probLegend.g1}</span>
                            <div className="pbar-track">
                              <i style={{ width: `${d.g1}%`, background: d.g1 >= 50 ? '#ff4d6d' : '#38f2c2' }} />
                            </div>
                            <b>{d.g1}%</b>
                          </div>
                          <div className="pbar">
                            <span>{t.v1.impact.probLegend.g2}</span>
                            <div className="pbar-track">
                              <i style={{ width: `${d.g2}%`, background: '#fb923c' }} />
                            </div>
                            <b>{d.g2}%</b>
                          </div>
                          <div className="pbar">
                            <span>{t.v1.impact.probLegend.r1}</span>
                            <div className="pbar-track">
                              <i style={{ width: `${d.r1}%`, background: '#fbbf24' }} />
                            </div>
                            <b>{d.r1}%</b>
                          </div>
                          <div className="pbar">
                            <span>{t.v1.impact.probLegend.s1}</span>
                            <div className="pbar-track">
                              <i style={{ width: `${d.s1}%`, background: '#60a5fa' }} />
                            </div>
                            <b>{d.s1}%</b>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="glass-card summary-card">
                <div className="chart-title">{t.v1.impact.summaryTitle}</div>
                <div className="summary-subject">
                  {lang === 'ja' && isStorm
                    ? 'G4 極端な地磁気嵐シミュレーション'
                    : lang === 'ja'
                      ? `${snapshot.forecastSummary.dayTitle}（原文・KASA）`
                      : snapshot.forecastSummary.dayTitle}
                </div>
                <p className="summary-body">
                  {lang === 'ja' && isStorm
                    ? '大規模なコロナ質量放出(CME)が地球磁気圏に到達した仮想シナリオです。太陽風速度が平時の2倍以上に達し、衛星・航空・GPS・短波通信への影響可能性が高まります。'
                    : lang === 'ja'
                      ? `${getHeroNarrative(snapshot, 'ja')} （韓国宇宙環境センターの原文ブリーフィングを元にリアルタイム集計）`
                      : snapshot.forecastSummary.daySummary}
                </p>
                {snapshot.forecastSummary.writer && (
                  <div className="summary-writer">KASA · {snapshot.forecastSummary.writer}</div>
                )}

                <button
                  type="button"
                  className={`cta-btn ${isStorm ? 'is-live' : 'is-storm'}`}
                  onClick={() => onChangeMode(isStorm ? 'live' : 'storm')}
                >
                  <Zap size={16} />
                  <span>{isStorm ? t.v1.impact.backLive : t.v1.impact.tryStorm}</span>
                </button>
              </div>
            </div>

            <div className="oss-credit">
              Powered by Lenis · GSAP ScrollTrigger · d3-geo · d3-shape · world-atlas · simplex-noise
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
