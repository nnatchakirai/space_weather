import { Compass, Plane, Radio, Satellite, Zap } from 'lucide-react';

export const SECTOR_KEYS = ['satellite', 'aviation', 'navigation', 'power', 'broadcast'] as const;
export type SectorKey = (typeof SECTOR_KEYS)[number];

export const SECTOR_ICONS: Record<SectorKey, typeof Satellite> = {
  satellite: Satellite,
  aviation: Plane,
  navigation: Compass,
  power: Zap,
  broadcast: Radio,
};
