// „Heute“ im Klartext: WELCHE Leistung ist überfällig, offen oder erledigt — die Datenbank (today_overview) liefert je Objekt
// nur Zahlen. Gleiche Regeln wie dort (turnus.ts); passt die eigene Rechnung nicht zu den Zahlen des Servers, gibt es keine
// Aufgabenliste (die Seite zeigt dann wie früher nur die Zahlen), nie eine falsche.
import { istTonne } from './festeTermine.ts';
import { abfuhrTagZu, addDays, dayOf, erledigtAb, isDue, lastDueBefore, nochOffenVon, type Day, type ServiceLike } from './turnus.ts';
import type { OdOperation, OdService, OdSollIstRow, OdTodayRow } from './types.ts';

export interface HeuteAufgabe {
  id: string;
  name: string;
  art: 'overdue' | 'open' | 'done';
  /** überfällig: der verpasste Termin (wie in der App) */
  seit: Day | null;
  /** erledigt: der Einsatz dazu, wenn er geladen ist */
  einsatz: OdOperation | null;
  /** nur feste Termine mit Vorlauf, offen: Tag der Abfuhr (heute oder später) */
  abfuhr?: Day;
  /** dazu: Es ist keine Tonne, „rausstellen“ und „Abfuhr“ passen nicht */
  keineTonne?: true;
}
export interface HeuteObjekt {
  /** null = nicht sicher bestimmbar → nur die Zahlen des Servers zeigen */
  aufgaben: HeuteAufgabe[] | null;
  /** Der geladene Zeitraum reicht nicht (alle 14 Tage, monatlich …): letzte Erledigung je Leistung nachladen (soll_ist) */
  nachladen: boolean;
}

export const alsTurnus = (s: OdService): ServiceLike => ({ id: s.id, active: s.active, cadence: s.cadence, weekdays: s.weekdays, monthDay: s.month_day, monthInterval: s.month_interval, startOn: s.start_on, endOn: s.end_on, ...(s.cadence === 'dates' ? { dueDates: s.due_dates, dueUntil: s.due_until } : {}) });

const RANG = { overdue: 0, open: 1, done: 2 };

/**
 * @param ops     Einsätze ab opsAb (neueste zuerst), auch anderer Objekte
 * @param letzte  letzte Erledigung je Leistung (soll_ist.last_done), wenn nachgeladen
 */
export function heuteObjekt(row: OdTodayRow, services: OdService[], ops: OdOperation[], heute: Day, opsAb: Day, letzte?: Map<string, string | null>): HeuteObjekt {
  const eigene = ops.filter((o) => o.property_id === row.property_id && !o.canceled);
  const liste: { s: OdService; mit: OdOperation[]; heuteFaellig: boolean; abfuhr: Day | null; heuteErledigt: boolean | null; termin: Day | null; terminErledigt: boolean | null }[] = [];
  for (const s of services) {
    if (s.property_id !== row.property_id || !s.active) continue;
    const t = alsTurnus(s);
    const mit = eigene.filter((o) => o.service_ids.includes(s.id));
    /** seit diesem Tag erledigt? null = der geladene Zeitraum reicht dafür nicht */
    const seitErledigt = (ab: Day): boolean | null => {
      if (mit.some((o) => dayOf(o.started_at) >= ab && dayOf(o.started_at) <= heute)) return true;
      if (ab >= opsAb) return false;
      if (!letzte?.has(s.id)) return null;
      const l = letzte.get(s.id);
      return !!l && dayOf(l) >= ab;
    };
    // Rausstellen verpasst: bis zum Abfuhrtag ist die Arbeit noch offen, erst danach überfällig (wie today_overview)
    const offenVon = nochOffenVon(t, new Set(mit.map((o) => dayOf(o.started_at))), heute);
    const heuteFaellig = isDue(t, heute) || offenVon !== null;
    const bis = heuteFaellig ? abfuhrTagZu(t, offenVon ?? heute) : heute;
    const abfuhr = offenVon !== null || bis > heute ? bis : null;
    const termin = lastDueBefore(t, heute);
    liste.push({ s, mit, heuteFaellig, abfuhr, heuteErledigt: heuteFaellig ? seitErledigt(erledigtAb(t, heute)) : false, termin, terminErledigt: termin ? seitErledigt(erledigtAb(t, termin)) : true });
  }
  // Offene Fragen klären meist schon die Zahlen des Servers: sind alle überfälligen gefunden, sind die übrigen erledigt
  // (bzw. umgekehrt). Nur wenn mehrere Antworten möglich sind, muss nachgeladen werden.
  const klaeren = (feld: 'heuteErledigt' | 'terminErledigt', wert: boolean, soll: number) => {
    const offen = liste.filter((x) => x[feld] === null);
    const rest = soll - liste.filter((x) => (feld === 'heuteErledigt' ? x.heuteFaellig : x.termin) && x[feld] === wert).length;
    if (rest === 0) offen.forEach((x) => (x[feld] = !wert));
    else if (rest === offen.length) offen.forEach((x) => (x[feld] = wert));
  };
  klaeren('heuteErledigt', true, row.done);
  klaeren('terminErledigt', false, row.overdue);
  if (liste.some((x) => x.heuteErledigt === null || x.terminErledigt === null)) return { aufgaben: null, nachladen: !letzte };

  const aufgaben: HeuteAufgabe[] = [];
  for (const { s, mit, heuteFaellig, abfuhr, heuteErledigt, termin, terminErledigt } of liste) {
    const vonHeute = mit.find((o) => dayOf(o.started_at) === heute) ?? null;
    if (!terminErledigt) aufgaben.push({ id: s.id, name: s.name, art: 'overdue', seit: termin, einsatz: null });
    else if (heuteFaellig && !heuteErledigt) aufgaben.push({ id: s.id, name: s.name, art: 'open', seit: null, einsatz: null, ...(abfuhr ? { abfuhr, ...(istTonne(s) ? {} : { keineTonne: true as const }) } : {}) });
    else if (heuteFaellig || vonHeute) aufgaben.push({ id: s.id, name: s.name, art: 'done', seit: null, einsatz: vonHeute });
  }
  const passt =
    liste.filter((x) => x.heuteFaellig).length === row.due &&
    liste.filter((x) => x.heuteFaellig && x.heuteErledigt).length === row.done &&
    aufgaben.filter((a) => a.art === 'overdue').length === row.overdue;
  // überfällig zuerst (ältester Termin oben), dann offen, dann erledigt; sonst die Reihenfolge der Leistungen
  aufgaben.sort((a, b) => RANG[a.art] - RANG[b.art] || (a.seit ?? '').localeCompare(b.seit ?? ''));
  return { aufgaben: passt ? aufgaben : null, nachladen: false };
}

/** Ältester verpasster Termin eines Objekts (zum Sortieren: am längsten überfällig zuerst). */
export const aeltesterTermin = (a: HeuteAufgabe[] | null | undefined): Day => a?.find((x) => x.art === 'overdue')?.seit ?? '9999-12-31';

/**
 * Soll/Ist im Klartext: WELCHE Termine fehlen („21 von 22“ → 17.12.). Ein Termin gilt als erledigt, wenn die Leistung bis zum
 * Tag vor dem nächsten Termin gemacht wurde (nachgeholt zählt, wie bei „überfällig“). Nur, wenn Soll, Ist und Fehlzahl genau
 * zu den Zahlen des Servers passen — sonst null (dann stehen nur die Zahlen da), nie ein falscher Tag.
 * @param ops Einsätze des Zeitraums (auch anderer Objekte)
 */
export function fehlendeTermine(row: Pick<OdSollIstRow, 'service_id' | 'soll' | 'ist'>, s: OdService | undefined, ops: OdOperation[], from: Day, to: Day): Day[] | null {
  if (!s || row.soll == null || row.ist >= row.soll) return null;
  const t = alsTurnus(s);
  const termine: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (isDue(t, d)) termine.push(d);
  const erledigt = new Set<Day>();
  for (const o of ops) {
    if (o.canceled || o.property_id !== s.property_id || !o.service_ids.includes(s.id)) continue;
    const d = dayOf(o.started_at);
    if (d >= from && d <= to) erledigt.add(d);
  }
  if (termine.length !== row.soll || erledigt.size !== row.ist) return null;
  const fehlt = termine.filter((termin, i) => {
    const ab = erledigtAb(t, termin);
    const vor = termine[i + 1] ? erledigtAb(t, termine[i + 1]) : null;
    const bis = abfuhrTagZu(t, termin); // feste Termine: bis zum Abfuhrtag zählt jeder Einsatz
    return ![...erledigt].some((d) => d >= ab && (vor === null || d < vor || d <= bis));
  });
  return fehlt.length === row.soll - row.ist ? fehlt : null;
}

/** Erfüllte Termine in ganzen Prozent: 100 nur, wenn wirklich alles erledigt ist, und nie 0, wenn etwas erledigt ist. null = kein Soll. */
export function quoteProzent(erledigt: number, termine: number): number | null {
  if (termine <= 0) return null;
  const p = Math.round((erledigt / termine) * 100);
  if (p >= 100 && erledigt < termine) return 99;
  if (p <= 0 && erledigt > 0) return 1;
  return p;
}
