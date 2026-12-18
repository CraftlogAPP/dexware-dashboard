// Uhrzeiten im Nachweis (seit 26.11.2026, Tagescheck Fund 31): Fahrt-Detail, Karte, Zeitleiste, Straßenverlauf und die
// PDFs zeigen IMMER die Ortszeit des Betriebs — nie die Zeitzone des Geräts, auf dem jemand den Bericht erstellt
// (Laptop im Urlaub, PC auf UTC). Alle drei Länder des Betriebs (AT/DE/CH) haben dieselben Regeln (MEZ/MESZ); die
// Zone folgt trotzdem dem Land, damit der Bericht sie richtig benennt. Excel-Export rechnet ebenso fest (Europe/Berlin).
// Reine Rechnung — getestet in tests/bericht-2611.test.mjs.

import { gebiet, sprache } from '../i18n/index.ts';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export type NachweisLand = 'AT' | 'DE' | 'CH';

export const NACHWEIS_TZ: Record<NachweisLand, string> = {
  AT: 'Europe/Vienna',
  DE: 'Europe/Berlin',
  CH: 'Europe/Zurich',
};
/** Ohne bekanntes Land (Betrieb noch nicht geladen, Beispieldaten): Wien — gleiche Regeln wie Berlin/Zürich. */
export const STANDARD_TZ = 'Europe/Vienna';

const LAND_NAME: Record<NachweisLand, string> = { get AT() { return $t('wd.nachweisZeit.oesterreich'); }, get DE() { return $t('wd.nachweisZeit.deutschland'); }, get CH() { return $t('wd.nachweisZeit.schweiz'); } };

/** Zeitzone für Nachweise eines Betriebs (Land AT/DE/CH), sonst Wien. */
export function nachweisZone(land?: string | null): string {
  return land && land in NACHWEIS_TZ ? NACHWEIS_TZ[land as NachweisLand] : STANDARD_TZ;
}

/**
 * Zone je Land für Betriebe außerhalb DE/AT/CH ohne eigene Angabe: Länder mit EINER Zeitzone (wie der Server, land_zone).
 * USA/Kanada fehlen bewusst (mehrere Zonen) — ohne Angabe am Betrieb gilt dort UTC, im Nachweis ausgewiesen statt geraten.
 */
export const LAND_ZONE: Readonly<Record<string, string>> = {
  LI: 'Europe/Vaduz',
  FI: 'Europe/Helsinki',
  SE: 'Europe/Stockholm',
  NO: 'Europe/Oslo',
  DK: 'Europe/Copenhagen',
  PL: 'Europe/Warsaw',
  HU: 'Europe/Budapest',
  CZ: 'Europe/Prague',
  RO: 'Europe/Bucharest',
  BG: 'Europe/Sofia',
  IT: 'Europe/Rome',
  FR: 'Europe/Paris',
  BE: 'Europe/Brussels',
  LU: 'Europe/Luxembourg',
  GB: 'Europe/London',
  IE: 'Europe/Dublin',
  EE: 'Europe/Tallinn',
  LV: 'Europe/Riga',
  LT: 'Europe/Vilnius',
  NL: 'Europe/Amsterdam',
  HR: 'Europe/Zagreb',
  SI: 'Europe/Ljubljana',
  SK: 'Europe/Bratislava',
  IS: 'Atlantic/Reykjavik',
};

/** Zonen mit MEZ/MESZ wie DE/AT/CH/LI — nur dort heißt der Versatz auf Deutsch „MEZ“/„MESZ“. */
export const MEZ_ZONEN: ReadonlySet<string> = new Set(['Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich', 'Europe/Vaduz']);

/** Kennt der Browser diese IANA-Zeitzone? */
export function zoneGueltig(zone: unknown): zone is string {
  if (typeof zone !== 'string' || !/^[A-Za-z][A-Za-z0-9_+\-/]{1,63}$/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Zeitzone eines Betriebs für Nachweise, Listen und Anzeigen. DE/AT/CH oder ohne Land: nachweisZone, genau wie bisher
 * (eine gespeicherte Zone gilt dort nicht — wie am Server betrieb_zone); Liechtenstein: Vaduz. Sonst die am Betrieb
 * gespeicherte Zone (org.zeitzone, von der App gesetzt), sonst die des Landes, sonst UTC (ausgewiesen, nie still Wien).
 */
export function betriebsZone(org: { land?: string | null; zeitzone?: unknown } | null | undefined): string {
  const land = org?.land;
  if (!land || land in NACHWEIS_TZ) return nachweisZone(land);
  if (land === 'LI') return LAND_ZONE.LI;
  const eigen = org?.zeitzone;
  if (zoneGueltig(eigen)) return eigen;
  return LAND_ZONE[land] ?? 'UTC';
}

/** Name eines Landes für den Zonen-Hinweis: DE/AT/CH aus dem Wörterbuch (wie bisher), andere über Intl in der Sprache. */
function landName(land: string | null | undefined): string | null {
  if (!land) return null;
  if (land in LAND_NAME) return LAND_NAME[land as NachweisLand];
  if (!/^[A-Z]{2}$/.test(land)) return null;
  try {
    return new Intl.DisplayNames([gebiet('de-DE')], { type: 'region' }).of(land) ?? null;
  } catch {
    return null;
  }
}

/** Versatz zu UTC in Minuten zu einem Zeitpunkt (z. B. 60 = MEZ, 120 = MESZ); NaN bei unbekannter Zone. */
export function utcVersatzMin(timeZone: string, ms: number): number {
  try {
    const t: Record<string, number> = {};
    const f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    });
    for (const p of f.formatToParts(new Date(ms))) if (p.type !== 'literal') t[p.type] = Number(p.value);
    const alsUtc = Date.UTC(t.year, t.month - 1, t.day, t.hour % 24, t.minute, t.second);
    return Math.round((alsUtc - Math.floor(ms / 1000) * 1000) / 60000);
  } catch {
    return NaN;
  }
}

function versatzText(min: number, timeZone: string): string {
  // „MEZ“/„MESZ“: deutsche Namen der mitteleuropäischen Zeit — nur dort und nur auf Deutsch (Helsinki UTC+2 ist keine MESZ)
  const mez = sprache() === 'de' && MEZ_ZONEN.has(timeZone);
  if (min === 60 && mez) return 'MEZ = UTC+1';
  if (min === 120 && mez) return 'MESZ = UTC+2';
  if (!Number.isFinite(min)) return '';
  const h = Math.trunc(Math.abs(min) / 60);
  const m = Math.abs(min) % 60;
  return `UTC${min < 0 ? '−' : '+'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

/**
 * Hinweis für den Bericht: „Alle Uhrzeiten in Ortszeit Österreich (Europe/Vienna, MEZ = UTC+1)“. Mehrere Zeitpunkte
 * (Beginn/Ende) über eine Zeitumstellung → „MESZ = UTC+2 bzw. MEZ = UTC+1“.
 */
export function zonenHinweis(timeZone: string, land: string | null | undefined, zeitpunkte: readonly number[]): string {
  // Betrieb außerhalb DE/AT/CH ohne Zone (betriebsZone → UTC): so ausweisen, nicht als Ortszeit
  if (timeZone === 'UTC' && land && !(land in LAND_NAME)) return $t('wd.nachweisZeit.alleUhrzeitenInUtc');
  const name = landName(land);
  const versatz = [...new Set(zeitpunkte.filter(Number.isFinite).map((ms) => versatzText(utcVersatzMin(timeZone, ms), timeZone)))].filter(Boolean);
  return $t('wd.nachweisZeit.alleUhrzeitenInOrtszeit', { w: name ? ` ${name}` : '', timeZone, w2: versatz.length ? `, ${versatz.join(sprache() === 'de' ? ' bzw. ' : ' / ')}` : '' });
}
