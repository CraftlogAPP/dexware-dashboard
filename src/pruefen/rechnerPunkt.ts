// Der Ablegereife-Rechner stellt seinen Prüfpunkt selbst auf „Mangel“, sobald er rot ist. Er rechnet aber bei jedem Tastendruck:
// Wer bei 8 mm Nenndicke „7,6“ tippt, ist nach der „7“ schon im Roten. Bis 26.12.2026 blieb der Punkt danach auf „Mangel“, und
// „Trotzdem speichern“ machte daraus einen offenen Mangel an einem guten Teil. Jetzt nimmt der Rechner zurück, was nur er gesetzt hat.
import type { CheckResult } from './config';

/** Was der Rechner am Prüfpunkt geändert hat. Gilt nur für dieses eine Teil und diesen Punkt. */
export interface RechnerPunkt {
  teil: string;
  punkt: string;
  /** Wert, bevor der Rechner rot wurde */
  vorher: CheckResult;
  /** Mängel, die es da schon gab: Ein frei benannter von vorher gehört nicht zu diesem Punkt. */
  schon: readonly string[];
  /** Der Kunde hat den Punkt bei rotem Rechner selbst angetippt: Seine Wahl bleibt für dieses Teil stehen, nichts springt mehr um. */
  kunde?: boolean;
}

export interface RechnerLage {
  teil: string;
  /** Prüfpunkt des Rechners (chainWear, wireBreaks, opening), undefined = Teil ohne Rechner */
  punkt: string | undefined;
  /** Name des Punkts in der Checkliste */
  name: string;
  rot: boolean;
  /** Wert, der jetzt in der Checkliste steht */
  jetzt: CheckResult | undefined;
  maengel: readonly { key: string; title: string; punkt?: string }[];
}

/** Nach jeder Änderung am Ergebnis oder an den Mängeln. `setzen` = neuer Wert des Punkts, fehlt er, bleibt alles stehen. */
export function rechnerSchritt(merk: RechnerPunkt | null, l: RechnerLage): { merk: RechnerPunkt | null; setzen?: CheckResult } {
  if (!l.punkt || l.jetzt === undefined) return { merk: null };
  const eigen = merk && merk.teil === l.teil && merk.punkt === l.punkt ? merk : null;
  if (eigen?.kunde) return { merk: eigen };
  if (l.rot) {
    if (eigen || l.jetzt === 'defect') return { merk: eigen };
    return { merk: { teil: l.teil, punkt: l.punkt, vorher: l.jetzt, schon: l.maengel.map((m) => m.key) }, setzen: 'defect' };
  }
  if (!eigen || l.jetzt !== 'defect') return { merk: null };
  // Hat der Kunde den Mangel schon eingetragen, bleibt der Punkt. Nimmt er ihn wieder heraus, geht auch der Punkt zurück.
  const eingetragen = l.maengel.some((m) => m.punkt === l.punkt || m.title.trim() === l.name || (!m.punkt && !eigen.schon.includes(m.key)));
  return eingetragen ? { merk: eigen } : { merk: null, setzen: eigen.vorher };
}

/**
 * Der Kunde hat den Punkt des Rechners selbst angetippt. Tut er es bei rotem Rechner, setzt der Rechner ihn bei diesem Teil nicht
 * wieder um. Verloren geht dabei nichts: Solange der Rechner rot ist, fragt die App beim Speichern trotzdem nach.
 */
export function rechnerNachTipp(merk: RechnerPunkt | null, teil: string, punkt: string, rot: boolean): RechnerPunkt | null {
  if (merk?.kunde && merk.teil === teil && merk.punkt === punkt) return merk;
  return rot ? { teil, punkt, vorher: 'ok', schon: [], kunde: true } : null;
}
