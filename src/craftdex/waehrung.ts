// Währung der Beträge wie in der CraftDex-App (src/lib/waehrung.ts, International 24.12.2026). Reine Logik, getestet in
// tests/craftdex-waehrung.test.mjs.
//   • Die Währung steht im Projekt (`currency`). Fehlt sie, sind die Beträge Euro — so wie alle bis dahin.
//   • Es wird nie umgerechnet. Der erste Betrag eines Projekts legt die Währung fest.
//   • Vorgabe für den ersten Betrag: neuestes Projekt mit Beträgen → Land des Browsers → Euro.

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

export function formatBetrag(wert: number, waehrung: string): string {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: waehrung }).format(wert);
}

/** Zeichen für Feldnamen: „€“, „CHF“, „PLN“. */
export const waehrungZeichen = (w: string): string => (w === 'EUR' ? '€' : w === 'GBP' ? '£' : w);
