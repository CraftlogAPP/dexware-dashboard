// Vorschriften im Prüfbericht je Land — für alle Prüf-Apps gleich und wie in den App-PDFs (pdf/report.ts).
// Der Bericht nennt nur Vorschriften aus dem Land des Betriebs: Deutsche Quellen (DGUV, ASR, TRBS, DIN …) standen vorher
// auch in Berichten für Österreich und die Schweiz. Für beide gilt der Rechtssatz ihres Landes (LEGAL_BASIS in types.ts).

/** Für andere Länder ist kein Rechtssatz hinterlegt: neutral bleiben, nie die Vorschrift eines fremden Landes nennen. */
const RECHTSSATZ_NEUTRAL = 'Maßgeblich sind die örtlichen Vorschriften und die Angaben des Herstellers.';

export function rechtssatz(saetze: Record<string, string>, land: string): string {
  return saetze[land] ?? RECHTSSATZ_NEUTRAL;
}

/** Deutsche Quelle (z. B. der Checkliste): nur im deutschen Bericht nennen. */
export function nurDE(land: string, text: string): string {
  return land === 'DE' ? text : '';
}

/** Bezeichnungen außerhalb Deutschlands ohne die angehängte deutsche Vorschrift: „Prüfung (DIN 1234)“ → „Prüfung“. */
export function ohneVorschrift(land: string, text: string): string {
  return land === 'DE' ? text : text.replace(/ \((?:ASR|DIN|DGUV|BetrSichV)[^()]*\)/g, '');
}
