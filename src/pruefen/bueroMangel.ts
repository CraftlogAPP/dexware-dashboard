// Mangel im Büro melden wie in der App (Qualitätsrunde 01.12.2026): Stufen mit Pflicht-Sperre fragen nach, wenn der
// Sperr-Vermerk fehlt (Rückfrage wortgleich aus der App, eine Quelle: <app>/vorOrt.ts severities[].blockQuestion);
// (HebeDex Rot: in der App vorbelegt, abgewählt kommt dieselbe Rückfrage — im Büro also ebenfalls die Rückfrage). Vorher konnte man im Dashboard einen roten Mangel ohne jede Rückfrage
// und ohne Sperre speichern — Nachweis und Einstufung passten dann nicht zusammen.
import { blockWords, severityOf, type PruefConfig } from './config';

/**
 * Endgültiger Sperr-Vermerk beim Speichern. `frage` zeigt die Rückfrage (OK = „Ja, gesperrt“, Abbrechen = „Noch nicht“,
 * wie die beiden Knöpfe der App); Standard ist window.confirm.
 */
export function sperreBeimMelden(
  cfg: Pick<PruefConfig, 'labels' | 'severities'>,
  severityId: string,
  gesperrt: boolean,
  hatEinheit: boolean,
  frage: (text: string) => boolean = (t) => window.confirm(t),
): boolean {
  if (gesperrt) return true;
  const w = blockWords(cfg, severityOf(cfg as PruefConfig, severityId), hatEinheit);
  if (!w.question) return false;
  return frage(`${w.question}\n\nOK = „${cfg.labels.blockedYes}“ · Abbrechen = „Noch nicht“`);
}
