import { Zap } from 'lucide-react';
import { Sparkline } from '../../components/Charts';
import { ForecastProbBars } from '../../components/ForecastProbBars';
import { SectorImpactList } from '../../components/SectorImpactList';
import { formatKst, getHeroNarrative, translations } from '../../i18n/translations';
import type { ChapterProps } from './types';

export function ImpactChapter({ snapshot, lang, onChangeMode }: ChapterProps) {
  const t = translations[lang];
  const isStorm = snapshot.mode === 'STORM';
  const forecastTime = formatKst(snapshot.probabilities.updatedAt);
  const outlook = snapshot.outlook27;
  const outlookRange = outlook.length >= 2 ? `${outlook[0].date} ~ ${outlook[outlook.length - 1].date}` : '';

  return (
    <section id="impact" className="j-section j-impact">
      <div className="impact-sheet">
        <header className="impact-head">
          <div>
            <h2 className="chapter-title">{t.v1.impact.title}</h2>
            <p className="chapter-desc">{t.v1.impact.desc}</p>
          </div>
          <span className="micro-hint measure">{forecastTime}</span>
        </header>

        <SectorImpactList impacts={snapshot.sectorImpacts} lang={lang} />

        <div className="impact-bottom">
          <div>
            <div className="chart-title">{t.v1.impact.probTitle}</div>
            <ForecastProbBars days={snapshot.probabilities.days} lang={lang} />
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

        {outlook.length >= 2 && (
          <div className="outlook-section">
            <div className="outlook-head">
              <span className="chart-title">{t.v1.impact.outlookTitle}</span>
              <span className="micro-hint measure">{outlookRange}</span>
            </div>
            <div className="outlook-grid">
              <div>
                <div className="chart-title">{t.v1.impact.outlookKp}</div>
                <Sparkline
                  values={outlook.map((pt) => pt.maxKp)}
                  color={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent)'}
                  height={52}
                />
              </div>
              <div>
                <div className="chart-title">{t.v1.impact.outlookFlux}</div>
                <Sparkline
                  values={outlook.map((pt) => pt.flux)}
                  color={isStorm ? 'var(--color-level-warning)' : 'var(--photosphere)'}
                  height={52}
                  decimals={0}
                />
                <p className="micro-hint">{t.v1.impact.outlookFluxHint}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      <footer className="site-footer">
        <strong className="site-footer__mast">PARKER</strong>
        <div className="site-footer__lines">
          <span>{t.v1.footerSource}</span>
          <span>{t.v1.footerImagery}</span>
          <span>{t.v1.footerStack}</span>
        </div>
      </footer>
    </section>
  );
}
