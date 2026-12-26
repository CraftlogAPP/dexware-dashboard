// Weihnachtsgeschenk 2026 im Browser (26.12.2026): wo und wie lange gibt es die Seite /app/<app>/weihnachten und den Hinweis in der
// Übersicht? Kleine Datei ohne Importe, weil jeder Bereich sie lädt (components/AppArea.tsx) — Seite und Regeln (lib/weihnachten.ts)
// kommen erst beim Anzeigen dazu. Ob ein Code gilt, entscheidet allein der Server (Funktion „gutschein“).

/** Beginn der Aktion (23.12.2026, 0:00 Uhr Wien) und Ende des Einlösens (04.01.2027, 23:59 Uhr Wien) — gleich WEIHNACHTEN_ENDE in lib/gutschein.ts */
export const GESCHENK_START = Date.parse('2026-12-23T00:00:00+01:00');
export const GESCHENK_ENDE = Date.parse('2027-01-05T00:00:00+01:00');
/** Am letzten Tag eingelöste Wochen laufen bis 11.01.2027 — so lange zeigt die Seite noch „Pro bis …“, danach ist sie weg */
export const GESCHENK_SEITE_BIS = Date.parse('2027-01-12T00:00:00+01:00');

/**
 * Bereiche mit Geschenk-Seite: Apps aus dem Geschenk, in denen der Browser die Woche wirklich als Pro erkennt (org_pro_active bzw.
 * suite-status mit &app=<app>). NICHT dabei: AngebotDex (Tarif des Betriebs rechnet der Server ohne Suite-Server), DokuDex (im Browser
 * ist nichts gesperrt), HausDex (kein Bereich), BaumDex (eigenes Portal mit Code-Feld).
 */
export const GESCHENK_BEREICHE: readonly string[] = [
  'winterdex', 'objektdex', 'spieldex', 'pruefdex', 'leiterdex', 'feuerdex', 'toredex', 'gurtdex', 'geruestdex', 'regaldex', 'hebedex',
  'schutzdex', 'kfzdex', 'tourdex', 'craftdex',
];
/** Nur diese Apps zeigen das Geschenk in jeder Sprache, alle anderen nur auf Deutsch — der Browser hält es genauso */
const IN_JEDER_SPRACHE: readonly string[] = ['winterdex', 'objektdex'];

export const geschenkBereich = (appId: string, sprache: string): boolean =>
  GESCHENK_BEREICHE.includes(appId) && (sprache === 'de' || IN_JEDER_SPRACHE.includes(appId));

export const geschenkPfad = (appId: string): string => `/app/${appId}/weihnachten`;

/**
 * Was gehört zu dieser Adresse? 'seite' = Geschenk-Seite statt des Bereichs, 'hinweis' = Hinweis über der Übersicht,
 * 'zurueck' = die Seite gibt es (für diese App, Sprache oder Zeit) nicht → zur Übersicht, null = nichts davon.
 */
export function geschenkWeg(appId: string, pfad: string, sprache: string, jetzt: number = Date.now()): 'seite' | 'hinweis' | 'zurueck' | null {
  const p = pfad.replace(/\/+$/, '');
  if (p === geschenkPfad(appId)) return geschenkBereich(appId, sprache) && jetzt < GESCHENK_SEITE_BIS ? 'seite' : 'zurueck';
  if (p === `/app/${appId}` && geschenkBereich(appId, sprache) && jetzt >= GESCHENK_START && jetzt < GESCHENK_ENDE) return 'hinweis';
  return null;
}
