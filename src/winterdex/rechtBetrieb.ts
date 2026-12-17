// Rechtstext im Nachweis für Betriebe außerhalb DE/AT/CH (Mehrsprachigkeit Dashboard) — dieselbe Auswahl wie die App
// (mobile/src/lib/recht.ts rechtsGebiet + rechtText, Daten mobile/src/lib/rechtLaender.ts). Die Dateien liegen als
// Zeichen-für-Zeichen-Kopie in ./appRecht (Gleichstand-Test tests/i18n-ausland.test.mjs [Recht]).
//
// DE/AT/CH: Gebiet = Land des Betriebs, Text aus LEGAL_BASIS wie bisher (types.ts rechtsBasis) — außer die Quelle hat einen
// Text in der Sprache des Nachweises (Schweiz auf Französisch/Italienisch), genau wie die App.
// Laden: recht.ts braucht die Länder-/Regionsgrenzen (~370 kB) — nur für Betriebe außerhalb DE/AT/CH und erst bei Bedarf
// (WinterdexArea lädt vor, sobald der Betrieb geladen ist). Solange nicht geladen: der neutrale Satz der Quelle
// („Maßgeblich sind die örtlichen Vorschriften“) — nie ein geratenes Recht.
import { NEUTRAL, RECHT } from './appRecht/lib/rechtLaender';

type RechtModul = typeof import('./appRecht/lib/recht');

/** Ort eines Objekts bzw. der erste Punkt einer Fahrt (ohne gültige Zahlen: kein Ort) */
export type RechtOrt = { lat?: unknown; lng?: unknown } | null | undefined;

let modul: RechtModul | null = null;
let laden: Promise<boolean> | null = null;

/** Betriebs-Angaben für die Provinz-/Straßeneigentümer-Texte (org.region, org.strassen_eigentuemer; fehlen → keine) */
let betrieb: { land: string | null; region: string | null; strassenEigentuemer: boolean } = { land: null, region: null, strassenEigentuemer: false };

const istDach = (land: unknown): boolean => land === 'DE' || land === 'AT' || land === 'CH';

/** Recht-Modul laden (einmal); true = da. Fehlschlag (offline) → false, Nachweise nehmen den neutralen Satz. */
export function rechtLaden(): Promise<boolean> {
  laden ??= import('./appRecht/lib/recht')
    .then((m) => {
      modul = m;
      m.setzeBetriebsRegion(betrieb.land, betrieb.region, betrieb.strassenEigentuemer);
      return true;
    })
    .catch(() => {
      laden = null;
      return false;
    });
  return laden;
}

/** Ist der Rechtstext für Länder außerhalb DE/AT/CH geladen? */
export const rechtGeladen = (): boolean => modul !== null;

/**
 * Betrieb anmelden (WinterdexArea, wenn der Betrieb geladen ist): Provinz/Bundesstaat und CZ-Straßeneigentümer wie in der
 * App (setzeBetriebsRegion). Betrieb außerhalb DE/AT/CH → Recht-Modul vorladen. DE/AT/CH: nichts.
 */
export function rechtBetrieb(org: { land?: unknown; region?: unknown; strassen_eigentuemer?: unknown } | null | undefined): void {
  const land = typeof org?.land === 'string' ? org.land.toUpperCase() : null;
  betrieb = {
    land,
    region: typeof org?.region === 'string' ? org.region : null,
    strassenEigentuemer: org?.strassen_eigentuemer === true,
  };
  modul?.setzeBetriebsRegion(betrieb.land, betrieb.region, betrieb.strassenEigentuemer);
  if (land && !istDach(land)) void rechtLaden();
}

/**
 * Gebiet des Rechtstexts (wie die App rechtsGebiet): Betrieb in DE/AT/CH → sein Land; sonst Land bzw. Region des Orts
 * (Grenzen aus appRecht) — solange nicht geladen: das Land des Betriebs.
 */
export function rechtsGebietFuer(land: string, ort: RechtOrt): string {
  if (istDach(land) || !modul) return land;
  const o = ort && typeof ort.lat === 'number' && typeof ort.lng === 'number' ? { lat: ort.lat, lng: ort.lng } : null;
  return modul.rechtsGebiet(land, o);
}

/** Grundsprache einer Sprach-Variante („en-US“ → „en“), wie die App (recht.ts grund) */
const grund = (s: string): string => String(s ?? '').split('-')[0];

/**
 * Rechtstext eines Gebiets in Sprache s, ohne Rahmen „Rechtlicher Rahmen …:“ (wie die App rechtText): DE/AT/CH → null
 * (= LEGAL_BASIS), außer die Quelle hat einen Text in s; sonst der Text der Recherche bzw. der neutrale Satz.
 * s auch als Variante (sprachTag, „en-US“): eigener Text der Variante, wo es einen gibt (neutraler Satz ohne „gritting“),
 * sonst der der Grundsprache — auch solange das Recht-Modul nicht geladen ist.
 */
export function rechtTextFuer(gebiet: string, s: string): string | null {
  if (istDach(gebiet)) return RECHT[gebiet]?.text?.[s] ?? RECHT[gebiet]?.text?.[grund(s)] ?? null;
  const neutral = NEUTRAL[s] ?? NEUTRAL[grund(s)] ?? NEUTRAL.en;
  return modul ? (modul.rechtText(gebiet, s) ?? neutral) : neutral;
}

/** Erster gültiger Punkt [lat, lng, …] aus Linien (Fahrt: Spur, dann Vorlage) — wie die App (pdf/routeReport.ts ersterOrt) */
export function ersterOrt(...linien: (readonly (readonly number[])[] | null | undefined)[]): { lat: number; lng: number } | null {
  for (const l of linien) {
    const p = Array.isArray(l) ? l.find((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])) : undefined;
    if (p) return { lat: p[0], lng: p[1] };
  }
  return null;
}
