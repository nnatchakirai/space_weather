import { translations } from '../../i18n/translations';
import { formatSpotText } from '../formatSpotText';
import type { ChapterProps } from './types';

export function SunChapter({ snapshot, lang }: ChapterProps) {
  const t = translations[lang];
  const day1Prob = snapshot.probabilities.days[0];

  return (
    <section id="sun" className="j-section align-right">
      <article className="instrument-sheet">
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
        <p className="micro-hint turn-hint">{t.v1.sun.turnHint}</p>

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
  );
}
