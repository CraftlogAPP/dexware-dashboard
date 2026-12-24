// Währung der Beträge wie in der CraftDex-App (src/lib/waehrung.ts, International 24.12.2026). Reine Logik, getestet in
// tests/craftdex-waehrung.test.mjs.
//   • Die Währung steht im Projekt (`currency`). Fehlt sie, sind die Beträge Euro — so wie alle bis dahin.
//   • Es wird nie umgerechnet. Der erste Betrag eines Projekts legt die Währung fest.
//   • Vorgabe für den ersten Betrag: neuestes Projekt mit Beträgen → Land des Browsers → Euro.

import { sprache } from '../i18n/index.ts';

const JE_LAND: Record<string, string> = {
  CH: 'CHF', LI: 'CHF', GB: 'GBP', GG: 'GBP', JE: 'GBP', IM: 'GBP', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON',
  SE: 'SEK', NO: 'NOK', SJ: 'NOK', DK: 'DKK', GL: 'DKK', FO: 'DKK',
};

interface MitBetraegen {
  budget?: number | null;
  costs?: unknown[] | null;
  currency?: string | null;
}

export const hatBetraege = (p: MitBetraegen): boolean => p.budget != null || (p.costs ?? []).length > 0;

/** Kürzel, das Intl versteht; Unlesbares gilt wie „nichts angegeben“ als Euro. */
const kuerzel = (w: string | null | undefined): string => (w && /^[A-Z]{3}$/.test(w) ? w : 'EUR');

/** Währung, in der ein Projekt angezeigt wird. */
export const projektWaehrung = (p: MitBetraegen, vorgabe = 'EUR'): string => kuerzel(hatBetraege(p) ? p.currency : vorgabe);

/** Beim ersten Betrag die Währung festhalten; Euro wird wie in der App nicht eigens gespeichert. */
export function mitWaehrung<T extends MitBetraegen>(p: T, vorgabe: string): T {
  if (hatBetraege(p)) return p;
  return { ...p, currency: vorgabe === 'EUR' ? undefined : vorgabe };
}

export interface WaehrungZeile {
  id: string;
  created_ms: number | null;
  currency: string | null;
  budget: number | null;
  erster_preis: number | null;
}

export function waehrungVorgabe(zeilen: WaehrungZeile[], land: string | null): string {
  let neueste: WaehrungZeile | null = null;
  for (const z of zeilen) {
    if (z.id.startsWith('seed-') || (z.budget == null && z.erster_preis == null)) continue;
    if (!neueste || (z.created_ms ?? 0) > (neueste.created_ms ?? 0)) neueste = z;
  }
  return neueste ? kuerzel(neueste.currency) : (JE_LAND[(land ?? '').toUpperCase()] ?? 'EUR');
}

/** Land aus der Browser-Sprache („de-CH“ → CH), sonst null. */
export const browserLand = (sprache: string | undefined): string | null => /[-_]([A-Za-z]{2})\b/.exec(sprache ?? '')?.[1] ?? null;

const ZEICHEN: Record<string, string> = {
  EUR: '€', CHF: 'CHF', GBP: '£', PLN: 'zł', CZK: 'Kč', HUF: 'Ft', RON: 'lei', SEK: 'kr', NOK: 'kr', DKK: 'kr',
};

/** Zeichen der Währung wie in der App; ein unbekanntes Kürzel bleibt sichtbar. */
export const waehrungZeichen = (w: string): string => ZEICHEN[w] ?? w;

const MIT_LEERZEICHEN = ['fr', 'pl', 'cs', 'hu', 'bg', 'fi', 'sv', 'nb'];

/** Zahl eines Betrags wie in der App (src/lib/money.ts formatMoney): „1.500,00“, „1,500.00“, Franken „1’500.00“, „1 500,00“. */
function betragZahl(wert: number, s: string, stellen: number, waehrung: string): string {
  const [ganz, rest] = wert.toFixed(stellen).split('.');
  const trenner = s === 'en' ? ',' : waehrung === 'CHF' ? '’' : MIT_LEERZEICHEN.includes(s) ? '\u00A0' : '.';
  const gruppen = ganz.replace(/\B(?=(\d{3})+(?!\d))/g, trenner);
  return gruppen + (rest ? (s === 'en' || waehrung === 'CHF' ? '.' : ',') + rest : '');
}

/** Betrag mit Zeichen wie in der App (src/lib/waehrung.ts formatBetrag): „1.500,00 €“, „CHF 1’500.00“, „£1,500.00“, „1 500,00 zł“. */
export function formatBetrag(wert: number, waehrung: string, s: string = sprache()): string {
  const n = Number.isFinite(wert) ? wert : 0;
  const minus = n < 0 ? '-' : '';
  // Forint wird ohne Nachkommastellen geschrieben, außer jemand hat welche eingegeben
  const zahl = betragZahl(Math.abs(n), s, waehrung === 'HUF' && Number.isInteger(n) ? 0 : 2, waehrung);
  const z = waehrungZeichen(waehrung);
  if (waehrung === 'GBP') return `${minus}${z}${zahl}`;
  if (waehrung === 'CHF' || (waehrung === 'EUR' && s === 'nl')) return `${minus}${z}\u00A0${zahl}`;
  return `${minus}${zahl}\u00A0${z}`;
}
