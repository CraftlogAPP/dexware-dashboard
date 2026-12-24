// Was die Kundenseite nach einem Abruf zeigt (24.12.2026). Rein, ohne React.
// Regel: Über einem Nachweis steht immer die Auswahl, zu der er gehört. Scheitert der Wechsel des Zeitraums, bleibt der
// bisherige Nachweis stehen, die Auswahl springt auf ihn zurück und ein Hinweis bietet „Erneut versuchen“ an.
import type { NachweisAntwort, ZeitraumWahl } from './nachweisDaten';

export type Anfrage = Pick<ZeitraumWahl, 'id' | 'von' | 'bis'>;

export interface NachweisStand {
  antwort: NachweisAntwort | null;
  /** Auswahl, zu der `antwort` gehört */
  gezeigt: Anfrage;
  /** gescheiterte Auswahl, solange der bisherige Nachweis stehen bleibt */
  offen: Anfrage | null;
}

export const standAnfang = (erste: Anfrage): NachweisStand => ({ antwort: null, gezeigt: erste, offen: null });

export function nachAbruf(alt: NachweisStand, anfrage: Anfrage, a: NachweisAntwort): NachweisStand {
  if (alt.antwort?.status === 'ok' && a.status === 'fehler') return { ...alt, offen: anfrage };
  return { antwort: a, gezeigt: anfrage, offen: null };
}
