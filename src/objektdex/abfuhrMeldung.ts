// ObjektDex — was das Formular zu einer Kalenderdatei sagt, die keine oder kaum noch künftige Termine enthält. Zum Jahreswechsel
// laden viele noch den alten Plan. Dieselben Regeln und Sätze wie in der App (lib/abfuhrText.ts: dateiFehler, endetText).
import { type KalenderErgebnis, ohneTermine, WARNUNG_TAGE } from './abfuhrkalender.ts';
import { type Day, daysBetween, formatDay } from './turnus.ts';
import { $t } from '../i18n/index.ts';
import '../i18n/de/od-pages.ts';

/** Titel der Einträge ohne lesbaren Termin, jeder nur einmal */
export const nichtGelesenText = (titel: readonly string[]): string => $t('od.pages.AbfuhrEinlesen.nichtGelesen', { titel: [...new Set(titel)].slice(0, 8).join(', ') });

/** Die gewählte Datei passt nicht: ein Absatz je Eintrag. null = Es gibt Termine zum Übernehmen */
export function dateiFehler(e: KalenderErgebnis): string[] | null {
  if (e.gruppen.length) return null;
  const nichtGelesen = e.nichtGelesen.length ? [nichtGelesenText(e.nichtGelesen)] : [];
  const leer = ohneTermine(e);
  if (leer) {
    const was = leer.letzter ? $t('od.pages.AbfuhrEinlesen.leerVorbei', { tag: formatDay(leer.letzter) }) : $t('od.pages.AbfuhrEinlesen.leerGanz');
    return [was, ...nichtGelesen, $t('od.pages.AbfuhrEinlesen.leerWasTun')];
  }
  if (!e.termine) return [$t('od.pages.AbfuhrEinlesen.keineKalenderdatei')];
  return e.nurHinweis ? [`${$t('od.pages.AbfuhrEinlesen.nurNachricht')} ${e.nurHinweis}`] : nichtGelesen;
}

/** Der gelesene Kalender endet bald: Kurz vor Silvester gibt es beim Entsorger oft schon den neuen. null = Er reicht weit genug */
export function endetText(e: KalenderErgebnis, heute: Day): string | null {
  const bis = e.gruppen.flatMap((g) => g.tage).sort().at(-1);
  return bis && daysBetween(heute, bis) <= WARNUNG_TAGE ? $t('od.pages.AbfuhrEinlesen.endetBald', { tag: formatDay(bis) }) : null;
}
