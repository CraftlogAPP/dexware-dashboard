// Berichtssprache des Betriebs (Mehrsprachigkeit Dashboard, wie die WinterDex-App mobile/src/i18n/bericht.ts): Was an
// Kunden und Auftraggeber geht — PDF-Nachweis, Fahrt-/Fahrtenbuch-PDF, Schadenfall-Akte, Winterdienst-Plan, Begleittext
// zum Kunden-Link — folgt dem BETRIEB, nicht der Sprache der Oberfläche: ein englisches Dashboard in einem Wiener Betrieb
// erzeugt deutsche Nachweise. Mitarbeiter-Infos bleiben in der Sprache der Oberfläche.
//
// Sprache: org.berichtssprache (Wahl in der App, Server-Nachtrag NACHTRAG-BERICHTSSPRACHE; Spalte fehlt → nicht da),
// sonst aus dem Land: DE/AT/CH/LI oder ohne Land → Deutsch, sonst die erste PDF-Sprache des Landes (Tabelle wie
// mobile/src/lib/rechtLaender.ts), sonst Englisch. Auf Deutsch (DACH) ändert sich damit nichts.
import { inSprache, mitRegion, SPRACHEN, type Sprache } from './index.ts';

/** PDF-Sprachen je Land — gleich mit der App (mobile/src/lib/rechtLaender.ts, pdfSprachen); fehlt das Land: Englisch */
const PDF_SPRACHEN: Readonly<Record<string, readonly string[]>> = {
  DE: ['de'],
  AT: ['de'],
  CH: ['de', 'fr', 'it'],
  LI: ['de'],
  LU: ['de', 'fr'],
  FI: ['fi', 'sv'],
  SE: ['sv'],
  NO: ['nb'],
  DK: ['da'],
  PL: ['pl'],
  HU: ['hu'],
  CZ: ['cs'],
  RO: ['ro'],
  BG: ['bg'],
  IT: ['it'],
  FR: ['fr'],
  BE: ['fr', 'nl'],
  GB: ['en'],
  IE: ['en'],
  US: ['en'],
  CA: ['en', 'fr'],
  EE: ['en'],
  LV: ['en'],
  LT: ['en'],
  NL: ['en'],
  HR: ['en'],
  SI: ['en'],
  SK: ['en'],
  IS: ['en'],
  JP: ['en'],
  KR: ['en'],
};

const kann = (s: string): s is Sprache => (SPRACHEN as readonly string[]).includes(s);

/** Betrieb, soweit für die Berichtssprache nötig (org-Zeile; berichtssprache nur, wenn der Server sie kennt) */
export type BerichtsBetrieb = { land?: string | null; berichtssprache?: unknown };

/** Standard-Berichtssprache für ein Land (wie die App berichtsSpracheFuerLand). */
export function berichtsSpracheFuerLand(land: string | null | undefined): Sprache {
  const l = String(land ?? '').toUpperCase();
  if (!l || l === 'DE' || l === 'AT' || l === 'CH' || l === 'LI') return 'de';
  for (const s of PDF_SPRACHEN[l] ?? ['en']) if (kann(s)) return s;
  return 'en';
}

/**
 * Berichtssprache beim ANLEGEN eines Betriebs (wie die App i18n/bericht.ts berichtsSpracheBeimAnlegen, Entscheidung
 * 16.12.2026): außerhalb DE/AT/CH/LI die Sprache der Oberfläche, wenn sie eine PDF-Sprache des Landes ist (Belgien fr/nl,
 * Kanada en/fr, Finnland fi/sv), sonst die des Landes — einmal am Betrieb gespeichert, danach wechselt sie nicht mehr von
 * selbst. DE/AT/CH/LI und ohne Land: null (nichts speichern, wie bisher).
 */
export function berichtsSpracheBeimAnlegen(land: string | null | undefined, oberflaeche: Sprache): Sprache | null {
  const l = String(land ?? '').toUpperCase();
  if (!l || l === 'DE' || l === 'AT' || l === 'CH' || l === 'LI') return null;
  if ((PDF_SPRACHEN[l] ?? ['en']).includes(oberflaeche) && kann(oberflaeche)) return oberflaeche;
  return berichtsSpracheFuerLand(l);
}

/** Berichtssprache des Betriebs: gespeicherte Wahl (org.berichtssprache), sonst nach dem Land. Ohne Betrieb: Deutsch. */
export function berichtsSpracheVon(org: BerichtsBetrieb | null | undefined): Sprache {
  if (!org) return 'de';
  const roh = typeof org.berichtssprache === 'string' ? org.berichtssprache.trim().toLowerCase() : '';
  const w = roh === 'no' || roh === 'nn' ? 'nb' : roh;
  if (kann(w)) return w;
  return berichtsSpracheFuerLand(org.land);
}

/**
 * `baue` in der Berichtssprache des Betriebs (synchron), Datums-/Uhrzeitform nach dem Land des Betriebs (en-US 12 h,
 * en-GB, fr-CA …; Deutsch unverändert). Das Wörterbuch lädt WinterdexArea vorab (spracheLaden); ist es (noch) nicht da,
 * bleibt die Sprache der Oberfläche — nie ein Gemisch zweier Fremdsprachen.
 */
export function imBericht<T>(org: BerichtsBetrieb | null | undefined, baue: () => T): T extends PromiseLike<unknown> ? never : T {
  return inSprache(berichtsSpracheVon(org), () => mitRegion(org?.land, baue));
}
