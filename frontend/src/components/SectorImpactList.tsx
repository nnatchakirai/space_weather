import { IMPACT_COLORS, translations } from '../i18n/translations';
import type { ImpactLevel, Lang } from '../types/spaceWeather';
import { SECTOR_ICONS, SECTOR_KEYS } from './sectors';

interface SectorImpactListProps {
  impacts: Record<string, ImpactLevel>;
  lang: Lang;
  /** card: chapter ledger with descriptions; compact: one row per sector for side panels */
  variant?: 'card' | 'compact';
}

export function SectorImpactList({ impacts, lang, variant = 'card' }: SectorImpactListProps) {
  const t = translations[lang];

  if (variant === 'compact') {
    return (
      <div className="ins-sectors">
        {SECTOR_KEYS.map((key) => {
          const Icon = SECTOR_ICONS[key];
          const lvl = impacts[key] ?? 'LOW';
          const color = IMPACT_COLORS[lvl];
          return (
            <div key={key} className="ins-sector-row">
              <span className="ins-sector-name">
                <Icon size={12} style={{ color }} aria-hidden="true" />
                <span>{t.sectors[key].title}</span>
              </span>
              <b style={{ color }}>{t.impact[lvl]}</b>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="sector-ledger">
      {SECTOR_KEYS.map((key) => {
        const Icon = SECTOR_ICONS[key];
        const lvl = impacts[key] ?? 'LOW';
        const color = IMPACT_COLORS[lvl];
        return (
          <div key={key} className="sector-cell">
            <Icon size={16} style={{ color }} aria-hidden="true" />
            <h3>{t.sectors[key].title}</h3>
            <p>{t.sectors[key].desc}</p>
            <span className="impact-badge" style={{ color }}>
              {t.impact[lvl]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
