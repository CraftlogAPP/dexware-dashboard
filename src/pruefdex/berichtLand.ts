// Welche Vorschrift gilt im Land des Betriebs? Für die Anzeige (dguvGilt) und für Titel und Grundlage der Prüfliste,
// wie in der App (mobile/src/lib/dguv.ts, pdf/landPdf.ts, lib/rechtLaender.ts).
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

/**
 * DGUV Vorschrift 3 nur bei Betrieben in Deutschland, wie dguvGilt() der App. Das Land steht erst seit dem 23.12.2026 am
 * Betrieb: leer heißt Deutschland.
 */
export const dguvGilt = (land: string | null | undefined): boolean => !land || land === 'DE';

export interface BerichtLand {
  /** Überschrift und Name der Datei */
  titel: string;
  /** Kasten unter dem Kopf */
  grundlage: string;
}

export function berichtLand(land: string | null | undefined): BerichtLand {
  if (!land || dguvGilt(land)) return { titel: 'DGUV-V3-Prüfliste', grundlage: LEGAL_BASIS };
  return { titel: 'Prüfliste Elektrogeräte', grundlage: `${SATZ[land] ?? NEUTRAL} ${GRENZWERTE} ${land === 'AT' ? WER_AT : WER}` };
}
