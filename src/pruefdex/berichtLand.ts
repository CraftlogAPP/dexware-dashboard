// Titel und Grundlage der Prüfliste je Land des Betriebs, wie der Bericht der App (mobile/src/pdf/landPdf.ts, lib/rechtLaender.ts).
// Deutschland und Betriebe ohne Land bleiben bei DGUV Vorschrift 3. In Österreich, der Schweiz und Liechtenstein steht das
// eigene Recht, überall sonst der neutrale Satz: Dort nennt die Prüfliste keine deutschen Regeln.
// Die Sätze sind wörtlich aus der App, tests/pruefdex-bericht-land.test.mjs vergleicht sie.
import { LEGAL_BASIS } from './types';

const SATZ: Readonly<Record<string, string>> = {
  AT: 'Grundlage (Österreich): Elektroschutzverordnung 2012 (ESV 2012), §§ 7 bis 11.',
  CH: 'Grundlage (Schweiz): Verordnung über die Unfallverhütung (VUV), Art. 32b (Instandhaltung von Arbeitsmitteln).',
  LI: 'Grundlage: Verordnung über die Sicherheit und den Gesundheitsschutz der Arbeitnehmer am Arbeitsplatz (LGBl. 1998 Nr. 111), Art. 45.',
};
const NEUTRAL = 'Maßgeblich sind die örtlichen Vorschriften und die Angaben des Herstellers.';
const GRENZWERTE = 'Die Grenzwerte stammen aus EN 50699 und EN 50678.';
/** „Elektrofachkraft“ verlangt die ESV 2012 in Österreich, anderswo neutral (wie die App) */
const WER_AT = 'Prüfung und Bewertung erfolgen durch eine Elektrofachkraft; PrüfDex dient der Dokumentation.';
const WER = 'Prüfung und Bewertung macht die prüfende Person; PrüfDex dient der Dokumentation.';

export interface BerichtLand {
  /** Überschrift und Name der Datei */
  titel: string;
  /** Kasten unter dem Kopf */
  grundlage: string;
}

/** Das Land steht erst seit dem 23.12.2026 am Betrieb: leer oder unbekannt heißt Deutschland, wie in der App. */
export function berichtLand(land: string | null | undefined): BerichtLand {
  const l = land || 'DE';
  if (l === 'DE') return { titel: 'DGUV-V3-Prüfliste', grundlage: LEGAL_BASIS };
  return { titel: 'Prüfliste', grundlage: `${SATZ[l] ?? NEUTRAL} ${GRENZWERTE} ${l === 'AT' ? WER_AT : WER}` };
}
