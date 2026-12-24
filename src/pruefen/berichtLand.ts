// Vorschriften im Prüfbericht je Land — für alle Prüf-Apps gleich und wie in den App-PDFs (pdf/report.ts).
// Der Bericht nennt nur Vorschriften aus dem Land des Betriebs: Deutsche Quellen (DGUV, ASR, TRBS, DIN …) standen vorher
// auch in Berichten für Österreich und die Schweiz. Für beide gilt der Rechtssatz ihres Landes (LEGAL_BASIS in types.ts),
// für andere Länder der aus src/<app>/recht.ts, in der Sprache des Landes und nie übersetzt.
import { istDach, type RechtTabelle } from './abstand.ts';
import type { PruefConfig } from './config.ts';
import { artName } from './landTexte.ts';

/** Für andere Länder ist kein Rechtssatz hinterlegt: neutral bleiben, nie die Vorschrift eines fremden Landes nennen. */
const RECHTSSATZ_NEUTRAL = 'Maßgeblich sind die örtlichen Vorschriften und die Angaben des Herstellers.';

export function rechtssatz(saetze: Record<string, string>, land: string): string {
  return saetze[land] ?? RECHTSSATZ_NEUTRAL;
}

/**
 * Rechtssatz des Berichts als HTML. Belgien hat zwei Fassungen, beide stehen untereinander. Darunter fett der Hinweis des
 * Landes, dass der eigene Bericht die Prüfung durch die zugelassene Stelle nicht ersetzt (wie in den App-PDFs).
 */
export function rechtssatzLand(saetze: Record<string, string>, tabelle: RechtTabelle, land: string, esc: (s: string) => string): string {
  const eintrag = land && !istDach(land) ? tabelle[land] : undefined;
  const fassungen = (texte: Readonly<Record<string, string>>, fett = false) =>
    Object.entries(texte)
      .map(([sprache, text]) => `<span lang="${sprache}">${fett ? `<b>${esc(text)}</b>` : esc(text)}</span>`)
      .join('<br />');
  const satz = eintrag?.satz ? fassungen(eintrag.satz) : esc(rechtssatz(saetze, land));
  return eintrag?.hinweis ? `${satz}<br />${fassungen(eintrag.hinweis, true)}` : satz;
}

/** Deutsche Quelle (z. B. der Checkliste): nur im deutschen Bericht nennen. */
export function nurDE(land: string, text: string): string {
  return land === 'DE' ? text : '';
}

/** Name der Prüfart im Bericht: in Österreich und der Schweiz der bisherige ohne die deutsche Vorschrift, in anderen Ländern der neutrale. */
export function artImBericht(cfg: Pick<PruefConfig, 'neutral'>, land: string, art: string, label: string): string {
  return ohneVorschrift(land, istDach(land) ? label : artName(cfg, land, art, label));
}

/** Bezeichnungen außerhalb Deutschlands ohne die angehängte deutsche Vorschrift: „Prüfung (DIN 1234)“ → „Prüfung“. */
export function ohneVorschrift(land: string, text: string): string {
  return land === 'DE' ? text : text.replace(/ \((?:ASR|DIN|DGUV|BetrSichV)[^()]*\)/g, '');
}
