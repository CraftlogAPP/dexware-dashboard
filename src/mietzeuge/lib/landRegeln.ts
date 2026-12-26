// KOPIE aus Mietzeuge/mobile/src/lib/landRegeln.ts (Stand 26.12.2026, Mietzeuge 77c331e), nur was der Browser braucht — gleiche
// Regeln wie die App, nur dort ändern und hierher kopieren.
// Was je Land anders ist: DE/AT/CH bleiben Zeichen für Zeichen wie bisher; jedes andere Land bekommt NIE deutsches,
// österreichisches oder Schweizer Recht, sondern einen neutralen Satz oder nichts.

/** Gibt es für das Land hinterlegte Vorschriften und Fristen? */
export const hatLandesrecht = (land: string): boolean => land === 'DE' || land === 'AT' || land === 'CH';

// Währung des Landes; nicht genannt = Euro (Bulgarien seit 01.01.2026)
const WAEHRUNG: Readonly<Record<string, string>> = { CH: 'CHF', LI: 'CHF', GB: 'GBP', CZ: 'CZK', DK: 'DKK', HU: 'HUF', NO: 'NOK', PL: 'PLN', RO: 'RON', SE: 'SEK' };
/** „€“ bzw. der Währungscode („CHF“, „PLN“). */
export const waehrungZeichen = (land: string): string => WAEHRUNG[land] ?? '€';
