// Prüfung im Büro nachtragen wie in der App (Qualitätsrunde 01.12.2026):
//   • kein Zeitpunkt in der Zukunft — ein Nachtrag gilt einer erfolgten Prüfung; ein Zukunftsdatum verschöbe die
//     Fälligkeit (die nächste Frist rechnet ab dem Prüfzeitpunkt)
//   • Prüfpunkte „Mangel“ melden keinen Mangel von selbst (in der App öffnet ein Mangel-Punkt den Mangel-Dialog). Im
//     Büro fragt der Dialog deshalb nach und öffnet danach „Mangel melden“ mit vorgewählter Einheit bzw. Ort.
// Reine Logik + Adressen; getestet in tests/pruefen-buero-pruefung.test.mjs.
import { defectsPathOf, wordsOf, type PruefConfig } from './config';

/** Spielraum für Uhren, die ein paar Minuten vorgehen. */
const TOLERANZ_MS = 5 * 60_000;

export function pruefeZeitpunkt(iso: string, jetzt: number = Date.now()): void {
  const t = new Date(iso).getTime();
  if (Number.isFinite(t) && t > jetzt + TOLERANZ_MS) {
    throw new Error('Der Zeitpunkt darf nicht in der Zukunft liegen — ein Nachtrag im Büro gilt einer bereits erfolgten Prüfung.');
  }
}

/** Anzahl der Prüfpunkte mit „Mangel“/„Schaden“ (Wert 'defect' in allen Orts-Apps). */
export function mangelPunkte(checklist: Record<string, string>): number {
  return Object.values(checklist).filter((v) => v === 'defect').length;
}

/**
 * Rückfrage bei Mangel-Punkten. true = nach dem Speichern gleich den Mangel melden, false = nur speichern,
 * null = keine Mangel-Punkte (keine Frage).
 */
export function mangelNachfrage(
  cfg: Pick<PruefConfig, 'labels' | 'defectsPath'>,
  checklist: Record<string, string>,
  frage: (text: string) => boolean = (t) => window.confirm(t),
): boolean | null {
  const n = mangelPunkte(checklist);
  if (n === 0) return null;
  const w = wordsOf(cfg);
  return frage(
    `${n} ${n === 1 ? 'Prüfpunkt' : 'Prüfpunkte'} als „${w.defect.one}“ markiert. Die ${w.insp.one} meldet den ${w.defect.one} nicht von selbst — Einstufung und ggf. Sperre gehören zu „${w.defect.many}“.\n\nOK = speichern und gleich den ${w.defect.one} melden · Abbrechen = nur speichern`,
  );
}

/** Adresse der Mängel-Seite mit geöffnetem „melden“-Dialog und Vorwahl (Einheit und/oder Ort). */
export function meldenPfad(
  cfg: Pick<PruefConfig, 'defectsPath'>,
  appId: string,
  vorwahl: { einheit?: string; ort?: string },
): string {
  const q = new URLSearchParams({ melden: '1' });
  if (vorwahl.einheit) q.set('einheit', vorwahl.einheit);
  if (vorwahl.ort) q.set('ort', vorwahl.ort);
  return `/app/${appId}/${defectsPathOf(cfg)}?${q.toString()}`;
}

/** Vorwahl aus der Adresse lesen (Mängel-Seite). null = kein „melden“-Aufruf. */
export function meldenVorwahl(params: URLSearchParams): { einheit: string; ort: string } | null {
  if (params.get('melden') !== '1') return null;
  return { einheit: params.get('einheit') ?? '', ort: params.get('ort') ?? '' };
}
