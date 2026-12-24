import { sprachTag } from '../i18n/index.ts';

/** Name des Landes in der Sprache der Seite („Frankreich“, „Francja“); ohne Namen der Code. */
export function landName(land: string): string {
  try {
    return new Intl.DisplayNames([sprachTag()], { type: 'region' }).of(land.toUpperCase()) ?? land;
  } catch {
    return land;
  }
}

/**
 * Länderauswahl unter „Betrieb bearbeiten“: Deutschland, Österreich, Schweiz und dazu das Land, in dem der Betrieb heute
 * steht. Ohne den eigenen Eintrag zeigt der Browser den ersten der Liste, ein italienischer Betrieb sah dort „Deutschland“.
 */
export function landWahl(dach: readonly { value: string; label: string }[], heute: string): { value: string; label: string }[] {
  return heute && !dach.some((o) => o.value === heute) ? [...dach, { value: heute, label: landName(heute) }] : [...dach];
}
