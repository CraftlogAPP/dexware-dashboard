// Vorgeschlagenes Prüfintervall für ein neues Gerät — wie startIntervall() in der App (mobile/src/lib/dguv.ts): 6 Monate,
// in Ländern mit eigener Angabe der dortige Wert (recht.ts → „geraet“, z. B. Frankreich 12). Nur ein Startwert.
// Ohne Land (die Spalte gibt es bei PrüfDex erst mit einem Datenbank-Nachtrag), in DE, AT und CH bleibt es bei 6 Monaten.
// Ohne React und mit Dateiendungen: Die Tests laden diese Datei direkt mit Node.
import { istDach, landVon, landVorgabe } from '../pruefen/abstand.ts';
import { RECHT } from './recht.ts';

type Betrieb = Record<string, unknown> | object | null | undefined;
const landDes = (org: Betrieb) => landVon(org as Record<string, unknown> | null | undefined);

export const startIntervall = (org: Betrieb): number => landVorgabe(RECHT, landDes(org), 'geraet')?.monate ?? 6;

/** Hinweis unter dem Feld „Prüfintervall“: Die DGUV Vorschrift 3 steht nicht bei Betrieben in anderen Ländern. */
export function intervallHinweis(org: Betrieb): string {
  const land = landDes(org);
  return !land || istDach(land)
    ? 'Richtwert DGUV Vorschrift 3: 6 Monate, Baustelle 3. 12 bzw. 24 Monate (Büro) nur als Höchstwert bei Fehlerquote unter 2 % — die Frist legt der Arbeitgeber fest.'
    : 'Die Frist legt der Arbeitgeber fest. Je rauer der Einsatz, desto kürzer.';
}

/** „Leer = 6 Monate (Richtwert DGUV Vorschrift 3)“ in der Import-Vorlage */
export function intervallLeer(org: Betrieb): string {
  const land = landDes(org);
  return `${startIntervall(org)} Monate${!land || istDach(land) ? ' (Richtwert DGUV Vorschrift 3)' : ''}`;
}
