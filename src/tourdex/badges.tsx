// TourDex-Badges: Fahrt-Kategorie und Bestätigungs-Status.

import { CATEGORY_LABELS, type TripCategory } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/td.ts';

const CATEGORY_BADGE_CLASS: Record<TripCategory, string> = {
  business: 'badge green',
  private: 'badge',
  commute: 'badge amber',
};

export function CategoryBadge({ category }: { category: TripCategory | null }) {
  if (!category || !CATEGORY_LABELS[category]) {
    return <span className="badge">{$t('td.badges.fahrt')}</span>;
  }
  return (
    <span className={CATEGORY_BADGE_CLASS[category]}>{CATEGORY_LABELS[category]}</span>
  );
}

export function ConfirmedBadge({ confirmed }: { confirmed: boolean | null }) {
  return confirmed ? (
    <span className="badge green">{$t('td.badges.bestaetigt')}</span>
  ) : (
    <span className="badge amber">{$t('td.badges.unbestaetigt')}</span>
  );
}
