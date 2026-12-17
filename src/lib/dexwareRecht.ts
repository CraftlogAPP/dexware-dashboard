// Rechtstexte von Dexware auf dexware.app (AGB, Datenschutz, Impressum, Widerruf & Erstattung, Verträge kündigen, Vertrag
// widerrufen, Konto löschen) in der Sprache der Seite (Update 2, U8). Deutsch oder ohne Sprache → die deutschen Seiten,
// Adresse Zeichen für Zeichen wie bisher. Die übersetzten Fassungen liegen unter dexware.app/<sprache>/ mit denselben
// Dateinamen (en fr it nl pl cs hu ro bg fi sv nb da); no/nn → nb, jede andere Sprache → /en/. Außerhalb von WinterDex ist
// die Seite immer deutsch (i18n/wahl.ts) — dort ändert sich nichts.
// Nicht verwechseln mit lib/rechtsUrl.ts: das sind die Rechtstexte von WinterDex (winterdex.dexware.app).
import { sprache } from '../i18n/index.ts';
import { rechtDeutsch } from './rechtsUrl';

export const DEXWARE_WEB = 'https://dexware.app';

export type DexwareSeite = 'agb' | 'datenschutz' | 'impressum' | 'erstattung' | 'kuendigen' | 'widerrufen' | 'konto-loeschen';

/** Sprachen mit eigener Fassung unter dexware.app/<sprache>/ */
export const DEXWARE_RECHT_SPRACHEN: readonly string[] = ['en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da'];

/** Ordner der Fassung: null = deutsch (Wurzel), sonst die Sprache oder „en“ als Rückfall */
export function dexwareRechtSprache(s?: string | null): string | null {
  if (rechtDeutsch(s)) return null;
  const k = String(s).trim().toLowerCase().split(/[-_]/)[0];
  const l = k === 'no' || k === 'nn' ? 'nb' : k;
  return DEXWARE_RECHT_SPRACHEN.includes(l) ? l : 'en';
}

/** Adresse einer Seite auf dexware.app in der Sprache `s` (Standard: Sprache der Seite), `suche` z. B. „?app=winterdex“ */
export function dexwareRechtUrl(seite: DexwareSeite, suche = '', s: string | null = sprache()): string {
  const l = dexwareRechtSprache(s);
  return `${DEXWARE_WEB}/${l ? `${l}/` : ''}${seite}.html${suche}`;
}

/** Die drei Links unter der Kasse (AGB, Datenschutz, Widerruf & Erstattung) in der Sprache der Seite */
export function dexwareRecht(s: string | null = sprache()): { agb: string; datenschutz: string; erstattung: string } {
  return { agb: dexwareRechtUrl('agb', '', s), datenschutz: dexwareRechtUrl('datenschutz', '', s), erstattung: dexwareRechtUrl('erstattung', '', s) };
}
