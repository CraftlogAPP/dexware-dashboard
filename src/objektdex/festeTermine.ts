// ObjektDex — feste Termine (Abfuhrkalender): Zeile der Datenbank ↔ Leistung, Kalendertag (Abfuhr) ↔ Arbeitstag.
// In der Datenbank bleibt die Leistung cadence = 'on_demand'; die Tage stehen in service.due_dates (rausstellen) und
// gleich lang in service.due_until (Abfuhrtag dazu, NACHTRAG-FESTE-TERMINE-2026-12-23). So zeigen ältere App-Versionen „Nach Bedarf“ und verlieren nichts.
import { abfuhrTage, neueTermine, RAUSSTELLEN, tagUmschalten, tonnenart, type Rausstellart, type Rausstellen, type TerminListe } from './abfuhrkalender.ts';
import type { Gebiet } from './feiertage.ts';
import { abfuhrTagZu, isDue, type Cadence, type Day, type TurnusSpec } from './turnus.ts';
import type { OdService } from './types.ts';

/** Rhythmus, wie ihn die Datenbank kennt (ohne „dates“) */
export type CadenceZeile = Exclude<Cadence, 'dates'>;

interface ZeileMitTurnus {
  cadence: Cadence;
  weekdays: number[];
  due_dates?: Day[] | null;
  due_until?: Day[] | null;
}

/** Zeile der Datenbank → Leistung. Fehlen die Spalten (Nachtrag noch nicht eingespielt), bleibt alles wie bisher. */
export function leistungLesen<T extends ZeileMitTurnus>(zeile: T): T {
  const s = { ...zeile, weekdays: (zeile.weekdays ?? []).map(Number) };
  return s.cadence === 'on_demand' && Array.isArray(s.due_dates) ? { ...s, cadence: 'dates' as const } : s;
}

/** Kennt die Datenbank feste Termine? (an einer gelesenen Leistung erkennbar) */
export const hatTerminSpalten = (zeile: object): boolean => 'due_dates' in zeile;

/**
 * Rhythmus einer Eingabe → Spalten zum Speichern. Die Termin-Listen gehen nur mit, wenn sie in der Eingabe stehen: Wer bloß den
 * Namen ändert, überschreibt so keine Termine, die inzwischen in der App dazugekommen sind.
 */
export function turnusSpalten(s: ZeileMitTurnus & { month_day: number | null; month_interval?: number | null }) {
  return {
    cadence: (s.cadence === 'dates' ? 'on_demand' : s.cadence) as CadenceZeile,
    weekdays: s.cadence === 'weekly' || s.cadence === 'biweekly' ? s.weekdays : [],
    month_day: s.cadence === 'monthly' ? s.month_day ?? 1 : null,
    // nur mitschicken, wenn gewählt — sonst behält der Server den Rhythmus aus der App
    ...(s.cadence === 'monthly' && s.month_interval != null ? { month_interval: s.month_interval } : {}),
    ...(s.due_dates !== undefined ? { due_dates: s.due_dates, due_until: s.due_dates ? s.due_until ?? s.due_dates : null } : {}),
  };
}

// ---------------------------------------------------------------------------- Formular: Abfuhrtage und „wann zu tun“
// Im Kalender stehen die Tage aus dem Plan (Abfuhrtage); die Listen der Datenbank bildet abfuhrkalender.ts (gleich wie die App).

export const listeVon = (s: { due_dates?: Day[] | null; due_until?: Day[] | null } | null | undefined): TerminListe => ({ dueDates: s?.due_dates ?? [], dueUntil: s?.due_until ?? s?.due_dates ?? [] });

/** Eine Leistung mit den Feldnamen der App: So bleibt feiertagWahl.ts hier dieselbe Datei wie dort */
export interface Tonnenleistung extends TerminListe {
  id: string;
  propertyId: string;
  name: string;
  active: boolean;
  cadence: Cadence;
}
export const alsTonnenleistung = (s: OdService): Tonnenleistung => ({ id: s.id, propertyId: s.property_id, name: s.name, active: s.active, cadence: s.cadence, ...listeVon(s) });

/** Geht es um eine Tonne? Alles andere mit festen Terminen (Treppenhausreinigung) wird nicht „rausgestellt“. */
export const istTonne = (s: Pick<OdService, 'template_key' | 'name'>): boolean => s.template_key === 'bins' || tonnenart(s.name) !== 'sonst';

const MERKER = 'od.rausstellen';
/** Zuletzt in diesem Browser gespeicherte Einstellung „Wann rausstellen?“ — zählt nur, wenn die Termine selbst nichts verraten */
export function gemerktesRausstellen(): Rausstellart | null {
  try {
    const w = localStorage.getItem(MERKER);
    return RAUSSTELLEN.find((r) => r === w) ?? null;
  } catch {
    return null;
  }
}
export function rausstellenMerken(wann: Rausstellart): void {
  try {
    localStorage.setItem(MERKER, wann);
  } catch {
    // ohne Browserspeicher bleibt es bei der üblichen Vorauswahl
  }
}

/**
 * Abfuhrtage, die feststehen, weil ihr Arbeitstag vorbei ist (Server: service_biu) — auch die Abfuhr von heute, wenn gestern
 * herausgestellt wurde. Ist die Leistung heute schon erledigt, zählt der heutige Tag dazu, sonst wäre sie gleich noch einmal fällig.
 */
export function festeTage(liste: TerminListe, heute: Day, heuteErledigt = false): Set<Day> {
  const fest = new Set(liste.dueDates.filter((d) => d < heute || (heuteErledigt && d === heute)).map((d) => abfuhrTagZu(liste, d)));
  return heuteErledigt ? fest.add(heute) : fest;
}

/** Andere Abfuhrtage gewählt: nur diese kommen dazu oder gehen weg. Von Hand verschobene Rausstelltage der übrigen bleiben. */
export function tageSetzen(liste: TerminListe, tage: readonly Day[], wann: Rausstellen, heute: Day, heuteErledigt = false): TerminListe {
  const da = abfuhrTage(liste);
  const anders = [...da.filter((d) => !tage.includes(d)), ...tage.filter((d) => !da.includes(d))];
  return anders.reduce((l, d) => tagUmschalten(l, d, wann, heute, heuteErledigt), liste);
}

/** „Wann rausstellen?“ in der Leistung umgestellt: alle offenen Termine neu, auch von Hand verschobene (sonst behielten sie ihren Tag) */
export const wannUmstellen = (liste: TerminListe, wann: Rausstellen, heute: Day, heuteErledigt = false): TerminListe =>
  neueTermine(neueTermine(liste, [], wann, heute, null, heuteErledigt), abfuhrTage(liste), wann, heute, null, heuteErledigt);

export const alsSpalten = (l: TerminListe) => ({ due_dates: l.dueDates, due_until: l.dueUntil });

/**
 * Abfuhrtage → Spalten der Datenbank. Vergangenes bleibt, wie es war.
 * @param heuteErledigt heute schon ein Einsatz mit dieser Leistung
 * @param zeitraum      nur diesen Zeitraum ersetzen (neue Kalenderdatei); null = alles Künftige
 * @param vorher        Gebiete, mit deren Feiertagen die vorhandenen Termine gerechnet sein können (feiertagWahl.ts)
 */
export function terminSpalten(alt: TerminListe, tage: readonly Day[], wann: Rausstellen, heute: Day, heuteErledigt = false, zeitraum: { von: Day; bis: Day } | null = null, vorher: readonly Gebiet[] = []): { due_dates: Day[]; due_until: Day[] } {
  return alsSpalten(neueTermine(alt, [...tage], wann, heute, zeitraum, heuteErledigt, vorher));
}

/** Wie viele Termine noch kommen (ab heute) und der letzte Abfuhrtag — damit niemand übersieht, dass der Plan ausläuft. */
export function terminVorrat(s: TurnusSpec, heute: Day): { n: number; letzter: Day | null } {
  const offen = (s.dueDates ?? []).filter((d) => d >= heute && isDue(s, d));
  return { n: offen.length, letzter: offen.length ? abfuhrTagZu(s, offen.at(-1)!) : null };
}
