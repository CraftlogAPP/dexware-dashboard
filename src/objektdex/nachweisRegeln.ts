// ObjektDex-Bereich: Regeln, die App und Web gleich halten müssen (Qualitätsrunde 01.12.2026). Reine Funktionen, getestet in
// tests/objektdex-qualitaet.test.mjs.
//  • Kartenpunkt: Wird die Adresse geändert, darf der alte Punkt nicht stehen bleiben — der Server rechnet aus ihm bei jedem
//    neuen Einsatz den „Abstand zum Objekt“ und schreibt ihn unveränderlich in den Prüfcode (schema.sql operation_bi).
//    Die App fragt in diesem Fall nach (PropertyFormScreen) und bestimmt einen leeren Punkt still neu (PropertiesScreen).
//  • PDF-Nachweis: gleicher Start-Zeitraum und gleiche Mängel-Auswahl wie die App (lib/dates startZeitraum, ReportScreen).
//  • „Mangel gemeldet“ statt „Kontrolle vor Ort“: wie die App (mobile/src/lib/nachweisRegeln.ts) und die Seite für den Auftraggeber.
import { addMonths, dayOf, firstOfMonth, lastOfMonth, type Day } from './turnus';

/** Adressen vergleichen wie ein Mensch: Leerzeichen und Groß/Klein zählen nicht als Änderung. */
export function adresseNorm(a: string | null | undefined): string {
  return (a ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Hat das Objekt einen Kartenpunkt und wurde die Adresse inhaltlich geändert? */
export function adresseGeaendertMitPunkt(alt: { address: string | null; lat: number | null; lng: number | null } | null | undefined, neueAdresse: string): boolean {
  if (!alt || alt.lat == null || alt.lng == null) return false;
  return adresseNorm(alt.address) !== adresseNorm(neueAdresse);
}

/** Kartenpunkt beim Speichern leeren? Nur bei geänderter Adresse und wenn „neu bestimmen“ gewählt ist. */
export function kartenpunktLeeren(
  alt: { address: string | null; lat: number | null; lng: number | null } | null | undefined,
  neueAdresse: string,
  neuBestimmen: boolean,
): boolean {
  return neuBestimmen && adresseGeaendertMitPunkt(alt, neueAdresse);
}

/** Kennungen der Einsätze, zu denen ein Mangel gemeldet ist, egal ob offen oder erledigt. Immer aus ALLEN Mängeln, nicht nur denen des Zeitraums. */
export function einsaetzeMitMangel(defects: readonly { operation_id: string | null }[]): Set<string> {
  return new Set(defects.map((d) => d.operation_id).filter((x): x is string => !!x));
}

/** Wer nur einen Mangel gemeldet hat: „Mangel gemeldet“ statt „Kontrolle vor Ort“, zählt nirgends als Einsatz (auch nicht als stornierter). */
export function nurMangel(o: { id: string; service_ids?: readonly string[] | null; services?: readonly unknown[] | null }, mitMangel: ReadonlySet<string>): boolean {
  return ohneLeistung(o) && mitMangel.has(o.id);
}

/** Eintrag ganz ohne Leistung: eine Kontrolle oder eine reine Mangel-Meldung */
export const ohneLeistung = (o: { service_ids?: readonly string[] | null; services?: readonly unknown[] | null }) => !o.services?.length && !o.service_ids?.length;

/**
 * Rechnung: Ist der Eintrag von selbst angehakt? Eine reine Mangel-Meldung nie. Ließen sich die Mängel nicht laden (null),
 * auch kein Eintrag ohne Leistung: Er kann so eine Meldung sein und würde sonst unbemerkt verrechnet.
 */
export function vorabAngehakt(o: { id: string; service_ids?: readonly string[] | null; services?: readonly unknown[] | null }, mitMangel: ReadonlySet<string> | null): boolean {
  return mitMangel ? !nurMangel(o, mitMangel) : !ohneLeistung(o);
}

/** Zeitraum des Vormonats bzw. des laufenden Monats (Berliner Tage, laufender Monat bis heute). */
export function monatsZeitraum(scope: 'prev' | 'month', today: Day): { from: Day; to: Day } {
  if (scope === 'month') return { from: firstOfMonth(today), to: today };
  const prev = addMonths(firstOfMonth(today), -1);
  return { from: prev, to: lastOfMonth(prev) };
}

/**
 * Start-Zeitraum des PDF-Nachweises wie in der App: der Vormonat (Abrechnung läuft meist für den Vormonat) — außer der
 * Vormonat hat für dieses Objekt keinen Einsatz, der laufende Monat aber schon (neues Objekt). Stornos zählen nicht.
 */
export function startZeitraum(ops: { started_at: string; canceled?: boolean | null }[], today: Day): 'prev' | 'month' {
  const echt = ops.filter((o) => !o.canceled);
  const drin = (p: { from: Day; to: Day }) => echt.some((o) => {
    const d = dayOf(o.started_at);
    return d >= p.from && d <= p.to;
  });
  if (drin(monatsZeitraum('prev', today))) return 'prev';
  return drin(monatsZeitraum('month', today)) ? 'month' : 'prev';
}

/**
 * Mängel im Nachweis wie in der App: jeder, der im Zeitraum irgendwann offen war — gemeldet bis zum Ende und erledigt
 * erst ab dem Anfang oder gar nicht. (Bis 24.12.2026 fehlte ein Mangel, der vor dem Zeitraum gemeldet und erst danach
 * erledigt wurde: „Keine Mängel im Zeitraum“, obwohl er die ganze Zeit offen war.) Später Erledigtes steht mit dem
 * Erledigt-Datum da. Erledigt ohne Datum (gibt es vom Server nicht) zählt mit dem Tag der Meldung.
 */
export function maengelImZeitraum<T extends { status: 'open' | 'done'; created_at: string; resolved_at: string | null }>(defects: T[], from: Day, to: Day): T[] {
  return defects.filter((d) => {
    const c = dayOf(d.created_at);
    return c <= to && (d.status === 'open' || dayOf(d.resolved_at ?? d.created_at) >= from);
  });
}
