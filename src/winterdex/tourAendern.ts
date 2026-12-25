// Eine bestehende Straßen-Tour ändern: Hinaus geht nur, was hier geändert wurde (25.12.2026). Bis dahin schickten Tour-Seite und
// Tour-Editor immer die ganze Tour. Der Stand auf der Seite kann aber Stunden alt sein: Hatte inzwischen jemand neu aufgenommen,
// waren mit einem neuen Namen oder mit „Pausieren“ sein Weg und die Straßen wieder weg.
// Weg und Straßen gehören zusammen (die Straßen sind Stellen auf dem Weg) und gehen nur gemeinsam hinaus. Ist der Weg am Server
// inzwischen ein anderer, wird nichts gespeichert, sondern gesagt. Gleiche Regeln wie die App (mobile/src/data/routes.ts).

import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchRoute, type LatLng, type Route } from './routes';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd-pages.ts';

export interface TourFelder {
  name?: string;
  notes?: string | null;
  active?: boolean;
  source?: 'recorded';
  path?: LatLng[];
  abschnitte?: { name: string; von: number; bis: number; quelle?: 'buero' }[] | null;
}

/** Nur diese Felder ändern. 0 Zeilen = kein Recht (RLS übergeht die Zeile still) → wie eine Ablehnung melden. */
export async function aendereTour(sb: SupabaseClient, id: string, felder: TourFelder): Promise<void> {
  if (!Object.keys(felder).length) return;
  const { data, error } = await sb.from('route').update(felder).eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('permission denied');
}

/** Was der Tour-Editor speichert: genau die Spalten, die auch die App schreibt (route.name/path/abschnitte) */
export interface TourDaten {
  name: string;
  path: LatLng[];
  /**
   * „quelle“ nicht weglassen: Der Server speichert sie nicht, sie macht die Liste aber immer anders als die gespeicherte.
   * Neuer Weg mit wortgleicher Straßenliste hieße für ihn „alte App nimmt neu auf“, und er leerte die Straßen (route_tour_bi).
   */
  abschnitte: { name: string; von: number; bis: number; quelle: 'buero' }[];
  /**
   * Woher jede Straße kommt (gleiche Reihenfolge wie abschnitte): nr = ihre Nummer in der gespeicherten Tour, orig = dieselbe,
   * solange ihre Linie unverändert ist. name = wie im Formular (leer = ohne Namen).
   */
  strassen: { nr: number | null; orig: number | null; name: string }[];
}

/** Jemand anderes hat Weg oder Straßen geändert, seit die Tour hier geöffnet wurde. Es wurde nichts gespeichert. */
export class TourInzwischenGeaendert extends Error {
  constructor() {
    super($t('wd.pages.TourEditor.inzwischenGeaendert'));
  }
}

/** Weg und Stellen der Straßen, ohne die Namen */
const lage = (x: { path?: readonly LatLng[] | null; abschnitte?: readonly { von: number; bis: number }[] | null }): string =>
  JSON.stringify([x.path ?? [], (x.abschnitte ?? []).map((a) => [a.von, a.bis])]);

/**
 * Bestehende Tour aus dem Tour-Editor speichern.
 * @param route     die Tour, wie sie beim Öffnen war
 * @param versucht  was diese Seite schon gesendet hat, ohne dass eine Antwort kam. Es kann trotzdem am Server stehen: Dann ist der
 *                  andere Weg dort der eigene, und auch was seitdem zurückgestellt wurde, muss hinaus.
 */
export async function speichereTour(sb: SupabaseClient, route: Route, t: TourDaten, versucht: readonly TourDaten[] = []): Promise<void> {
  const felder: TourFelder = {};
  if ([route, ...versucht].some((x) => x.name.trim() !== t.name)) felder.name = t.name;

  // Alte Strecke ohne Straßenliste: im Editor eine namenlose Straße über die ganze Linie (tourBau.ts vorlageLesen)
  const bisher = route.abschnitte ?? [];
  const alteStrecke = !bisher.length;
  const anzahl = alteStrecke ? ((route.path?.length ?? 0) >= 2 ? 1 : 0) : bisher.length;
  const umbenannt = t.strassen.map(
    ({ nr, name }) =>
      nr === null ||
      name.trim() !== (bisher[nr]?.name ?? '').trim() ||
      versucht.some((v) => v.strassen.some((s) => s.nr === nr && s.name.trim() !== name.trim())),
  );
  const namenNeu = umbenannt.some(Boolean);
  const wegNeu = t.strassen.length !== anzahl || t.strassen.some((s, i) => s.orig !== i) || (alteStrecke && namenNeu);

  if (wegNeu || namenNeu || versucht.length) {
    const jetzt = await fetchRoute(sb, route.id);
    if (!jetzt) throw new Error($t('wd.pages.TourEditor.dieseStrassenTourWurde'));
    if (lage(jetzt) === lage(route)) {
      // Der Weg ist noch der von hier. Straßen, die hier niemand umbenannt hat, behalten den Namen, den sie jetzt haben.
      const da = jetzt.abschnitte ?? [];
      if (wegNeu) {
        felder.path = t.path;
        felder.abschnitte = t.abschnitte.map((a, i) => ({ ...a, name: umbenannt[i] ? a.name : (da[t.strassen[i].nr!]?.name ?? a.name) }));
      } else if (namenNeu) {
        felder.path = jetzt.path ?? [];
        felder.abschnitte = da.map((a, i) => ({ name: umbenannt[i] ? t.abschnitte[i].name : a.name, von: a.von, bis: a.bis, quelle: 'buero' as const }));
      }
    } else if (versucht.some((v) => lage(v) === lage(jetzt))) {
      felder.path = t.path;
      felder.abschnitte = t.abschnitte;
    } else {
      throw new TourInzwischenGeaendert();
    }
  }
  await aendereTour(sb, route.id, felder);
}
