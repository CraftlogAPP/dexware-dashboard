// DokuDex-Badges: Dokumenttyp.

import { TYPE_LABELS, type DocType } from './types';

// Farben wie die App (DokuDex utils/helpers.js DOC_TYPES): Vertrag blau, Rechnung grün, Arztbrief rot, Behörde orange
const TYPE_BADGE_CLASS: Record<DocType, string> = {
  contract: 'badge external',
  invoice: 'badge green',
  doctor: 'badge red',
  authority: 'badge amber',
  other: 'badge',
};

export function TypeBadge({ type }: { type: DocType | null }) {
  if (!type || !TYPE_LABELS[type]) {
    return <span className="badge">Dokument</span>;
  }
  return <span className={TYPE_BADGE_CLASS[type]}>{TYPE_LABELS[type]}</span>;
}
