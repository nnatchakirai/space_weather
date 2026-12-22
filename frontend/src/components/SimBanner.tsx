import { Zap } from 'lucide-react';
import { translations } from '../i18n/translations';
import type { Lang } from '../types/spaceWeather';

export function SimBanner({ lang }: { lang: Lang }) {
  return (
    <div className="sim-banner" role="status">
      <Zap size={13} aria-hidden="true" />
      <span>{translations[lang].v2.simBanner}</span>
    </div>
  );
}
