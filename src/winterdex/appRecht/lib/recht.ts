// Welcher Rechtstext steht im Kopf eines Nachweises (Mehrsprachigkeit, 16.12.2026)? Daten: lib/rechtLaender.ts.
//
// Gebiet (rechtsGebiet): Betrieb in DE/AT/CH → das Land des Betriebs, genau wie bisher (Entscheidung 16.12.: „Land je
// Objekt“ auch für DACH erst nach der Saison, falls Alex es will). Sonst das Land der Objekt-Position (landFuerObjekt) und
// darin, wo die Quelle eigene Texte hat, die Region (Südtirol, Ontario, Québec, Elsass-Mosel, Schottland, Nordirland) —
// nur wenn die Position sicher in der Region liegt (lib/regionen.ts), sonst der allgemeine Text des Landes.
//
// Text (rechtText) in der Berichtssprache:
//  1. DE/AT/CH: null → Wörterbuch recht.basis.DE/AT/CH (zeichengleich wie bisher).
//  2. Text der Quelle in dieser Sprache → genau dieser.
//  3. Nichts Belegtes (neutral) → der neutrale Satz der Quelle in dieser Sprache (sonst Englisch).
//  4. Region mit ausdrücklichem Ersatz (Québec auf Englisch → Kanada allgemein „municipal by-law“).
//  5. Sonst: neutraler Satz + Rechtstext in der Landessprache (Normen im Original) — nie selbst übersetzte Paragrafen.
import { NEUTRAL, RECHT } from './rechtLaender';
import { istDach, landFuerObjekt } from './laender';
import { regionAusPosition, regionLand, regionUnsicher } from './regionen';

// Provinz/Bundesstaat und „Straßeneigentümer“ (CZ) aus der Betriebs-Einstellung (Phase 2, 16.12.2026; gesetzt von
// i18n/geraet.ts bzw. später vom Server, siehe supabase/NACHTRAG-BETRIEB-REGION-2026-12-16.sql). Gelten nur für Betriebe
// in genau dem Land (land = Land des Betriebs, für das sie gespeichert wurden).
const betrieb: { land: string | null; region: string | null; strassenEigentuemer: boolean } = { land: null, region: null, strassenEigentuemer: false };

/** Provinz (z. B. 'CA-ON', ISO 3166-2) und CZ-Einstellung des Betriebs setzen; land = Land, zu dem sie gehören. */
export function setzeBetriebsRegion(land: string | null, region: string | null, strassenEigentuemer: boolean): void {
  const l = land ? land.toUpperCase() : null;
  betrieb.land = l;
  betrieb.region = l && region && region.toUpperCase().startsWith(`${l}-`) ? region.toUpperCase() : null;
  betrieb.strassenEigentuemer = l === 'CZ' && strassenEigentuemer === true;
}

/** Provinz/Bundesstaat des Betriebs, wenn sie zum Land des Betriebs passt; sonst null. */
export function betriebsRegion(betriebsLand: string | null | undefined): string | null {
  return betrieb.land && betrieb.land === String(betriebsLand ?? '').toUpperCase() ? betrieb.region : null;
}

/** CZ: Betrieb räumt für Eigentümer/Verwalter von Straßen und Gehwegen (Text CZ-STRASSE, Winterdienst-Tagebuch). */
export function betriebStrassenEigentuemer(betriebsLand: string | null | undefined): boolean {
  return betrieb.land === 'CZ' && String(betriebsLand ?? '').toUpperCase() === 'CZ' && betrieb.strassenEigentuemer;
}

/** Regionen ohne eigenen Text in einer Sprache, deren Land-Text dort ebenso gilt (Quelle: gleiche Aussage). */
const ERSATZ: Readonly<Record<string, string>> = { 'CA-QC': 'CA' };

/**
 * Gebiet des Rechtstexts für ein Objekt bzw. den ersten Ort einer Fahrt: 'AT', 'IT', 'IT-BZ', 'CA-ON', 'CZ-STRASSE' …
 * Region: sicher aus der Position. Unsicher (Grenzfluss, Ufer, 3 km an der Grenze) oder ohne Position: die Provinz aus
 * der Betriebs-Einstellung — nur, wenn das Objekt im Land des Betriebs liegt und die Provinz dort möglich ist; sonst der
 * allgemeine Text des Landes („übrige Provinzen“). Nie raten.
 */
export function rechtsGebiet(betriebsLand: string, ort?: { lat?: number | null; lng?: number | null } | null): string {
  const land = landFuerObjekt(betriebsLand, ort);
  if (istDach(land)) return land;
  const eigenesLand = land === String(betriebsLand ?? '').toUpperCase();
  if (land === 'CZ' && eigenesLand && betriebStrassenEigentuemer(betriebsLand)) return 'CZ-STRASSE';
  const r = regionAusPosition(ort?.lat, ort?.lng);
  if (r && regionLand(r) === land) return r;
  const br = eigenesLand ? betriebsRegion(betriebsLand) : null;
  if (br && RECHT[br]) {
    const hatPosition = typeof ort?.lat === 'number' && typeof ort?.lng === 'number' && !(Math.abs(ort.lat) < 0.5 && Math.abs(ort.lng) < 0.5);
    if (!hatPosition || (regionUnsicher(ort?.lat, ort?.lng) as string[]).includes(br)) return br;
  }
  return land;
}

/** Grundsprache einer Sprach-Variante („en-US“ → „en“) */
const grund = (sprache: string): string => String(sprache ?? '').split('-')[0];
const neutral = (sprache: string): string => NEUTRAL[sprache] ?? NEUTRAL[grund(sprache)] ?? NEUTRAL.en;
/** Text eines Eintrags in der Variante (z. B. „en-US“), sonst in der Grundsprache */
const inSprache = (text: Readonly<Record<string, string>> | undefined, sprache: string): string | undefined => text?.[sprache] ?? text?.[grund(sprache)];

/**
 * Rechtstext eines Gebiets in einer Sprache (ohne Rahmen „Rechtlicher Rahmen …:“); null = DE/AT/CH aus dem Wörterbuch.
 * Sprache auch als Variante („en-US“): eigener Text der Variante, wo es einen gibt (neutraler Satz), sonst Grundsprache.
 */
export function rechtText(gebiet: string, sprache: string): string | null {
  const g = String(gebiet ?? '').toUpperCase();
  if (istDach(g)) return inSprache(RECHT[g]?.text, sprache) ?? null;
  const e = RECHT[g] ?? (g.length > 2 ? RECHT[g.slice(0, 2)] : undefined);
  if (!e) return neutral(sprache);
  const eigen = inSprache(e.text, sprache);
  if (eigen) return eigen;
  if (e.neutral) return neutral(sprache);
  const ersatz = ERSATZ[g] ? inSprache(RECHT[ERSATZ[g]]?.text, sprache) : undefined;
  if (ersatz) return ersatz;
  const lokal = e.pdfSprachen.map((s) => e.text?.[s]).find((x): x is string => !!x);
  return lokal ? `${neutral(sprache)} ${lokal}` : neutral(sprache);
}

/** PDF-Sprachen des Landes laut Quelle (erste = Hauptsprache); unbekannt → Englisch. */
export function pdfSprachen(land: string | null | undefined): string[] {
  return RECHT[String(land ?? '').toUpperCase()]?.pdfSprachen ?? ['en'];
}
