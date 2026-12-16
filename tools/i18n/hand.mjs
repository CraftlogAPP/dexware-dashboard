// Mehrsprachigkeit Dashboard: Handänderungen am Ausgangsstand (tools/i18n/hand.json) — für Stellen, die mehr brauchen als
// Text → t('schlüssel'): Vergleich per Kennzeichen statt Text, Wochentag als Zahl, Nachweise in der Berichtssprache …
// Jede Änderung ist ein genau EINMAL vorkommender Ausschnitt (vorher → nachher) mit Grund. Der Umbau (umbau.mjs) und der
// Beweis „Deutsch unverändert“ (tests/i18n-deutsch-unveraendert.test.mjs) arbeiten beide vom so geänderten Ausgangsstand;
// dass jede Änderung auf Deutsch nichts ändert, prüfen eigene Tests (siehe „test“ je Eintrag).
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

export function handLaden(wurzel) {
  const f = path.join(wurzel, 'tools', 'i18n', 'hand.json');
  if (!existsSync(f)) return [];
  return JSON.parse(readFileSync(f, 'utf8')).aenderungen ?? [];
}

/** Änderungen einer Datei auf den Text anwenden (wirft, wenn ein Ausschnitt nicht genau einmal vorkommt). */
export function handAnwenden(rel, text, liste) {
  let t = text;
  for (const a of liste) {
    if (a.datei !== rel) continue;
    for (const [vorher, nachher] of a.ersetzen) {
      const n = t.split(vorher).length - 1;
      if (n !== 1) throw new Error(`hand.json ${rel} (${a.grund.slice(0, 60)}…): Ausschnitt ${n}× gefunden (muss genau 1× sein):\n${vorher.slice(0, 200)}`);
      t = t.replace(vorher, () => nachher);
    }
  }
  return t;
}

export const handDateien = (liste) => [...new Set(liste.map((a) => a.datei))];
