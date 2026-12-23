// ObjektDex — Turnus/Fälligkeit, Soll/Ist und Heute-Status. KOPIE von ObjektDex/mobile/src/lib/turnus.ts
// (gleiche Regeln wie die Datenbank: od_is_due, od_due_count, today_overview). Bei Änderungen beide Stellen pflegen.
//
//
// Kalendertage sind Texte „JJJJ-MM-TT“ und immer BERLINER Tage (Suite-Regel: nie toISOString().slice(0,10)).
// Rechnen mit Tagen über Date.UTC — so spielen Sommer-/Winterzeit keine Rolle.

import { $t, $gebiet, $modulText, sprache } from '../i18n/index.ts';
import '../i18n/de/od.ts';
import { betriebZone } from './betrieb.ts';

/**
 * „dates“ = feste Termine (Abfuhrkalender, 23.12.2026). In der Datenbank steht dafür cadence = on_demand samt Spalte due_dates:
 * Ältere App-Versionen kennen die Spalte nicht und zeigen die Leistung als „Nach Bedarf“ — nie etwas Falsches.
 */
export type Cadence = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'on_demand' | 'dates';
export type Day = string; // 'YYYY-MM-DD'

export interface TurnusSpec {
  cadence: Cadence;
  weekdays: number[]; // 1 = Mo … 7 = So
  monthDay?: number | null; // 1–31 (31 = Monatsletzter)
  /** „monatlich“ alle n Monate (1, 2, 3, 6, 12); Rhythmus ab dem Monat von startOn (Server: service.month_interval) */
  monthInterval?: number | null;
  /** nur bei „dates“: Tage, an denen rausgestellt wird, aufsteigend ohne Doppelte (Server: service.due_dates) */
  dueDates?: Day[] | null;
  /** gleich lang wie dueDates: der Abfuhrtag dazu, am selben Tag oder bis 7 Tage später (Server: service.due_until) */
  dueUntil?: Day[] | null;
  startOn: Day;
  endOn?: Day | null; // fällig nur VOR diesem Tag
}

const DAY_MS = 86400000;
const pad = (n: number) => String(n).padStart(2, '0');

export function dayToUTC(d: Day): number {
  const [y, m, dd] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, dd);
}
export function utcToDay(ms: number): Day {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function addDays(d: Day, n: number): Day {
  return utcToDay(dayToUTC(d) + n * DAY_MS);
}
export function daysBetween(a: Day, b: Day): number {
  return Math.round((dayToUTC(b) - dayToUTC(a)) / DAY_MS);
}
/** ISO-Wochentag: 1 = Montag … 7 = Sonntag */
export function isoDow(d: Day): number {
  const w = new Date(dayToUTC(d)).getUTCDay();
  return w === 0 ? 7 : w;
}
export function daysInMonth(d: Day): number {
  const [y, m] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export function firstOfMonth(d: Day): Day {
  return d.slice(0, 8) + '01';
}
export function lastOfMonth(d: Day): Day {
  return d.slice(0, 8) + pad(daysInMonth(d));
}
/** Monate addieren, Tag am Monatsende kappen (31.08. + 6 = 28./29.02.). */
export function addMonths(d: Day, n: number): Day {
  const [y, m, dd] = d.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const first = `${ny}-${pad(nm)}-01`;
  return `${ny}-${pad(nm)}-${pad(Math.min(dd, daysInMonth(first)))}`;
}

const tagFmt = new Map<string, Intl.DateTimeFormat | null>();
/**
 * Berliner Kalendertag eines Zeitpunkts — für Betriebe außerhalb DE/AT/CH/LI der Kalendertag in der Zone des Betriebs
 * (betrieb.ts, wie die App). Rückfall: Gerätezeit, falls Intl ohne Zeitzonen.
 */
export function berlinDay(date: Date = new Date()): Day {
  const zone = betriebZone();
  let berlinFmt = tagFmt.get(zone);
  if (berlinFmt === undefined) {
    try {
      berlinFmt = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(berlinFmt.format(new Date(0)))) berlinFmt = null;
    } catch {
      berlinFmt = null;
    }
    tagFmt.set(zone, berlinFmt);
  }
  if (berlinFmt) {
    try {
      const parts = berlinFmt.formatToParts(date);
      const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
      const s = `${get('year')}-${get('month')}-${get('day')}`;
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    } catch {
      /* Rückfall unten */
    }
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
/** Berliner Kalendertag eines ISO-Zeitstempels. */
export function dayOf(iso: string): Day {
  return berlinDay(new Date(iso));
}
export function todayBerlin(): Day {
  return berlinDay(new Date());
}

/** Monate von a nach b (nur Jahr/Monat zählen). */
export function monatsAbstand(a: Day, b: Day): number {
  return Number(b.slice(0, 4)) * 12 + Number(b.slice(5, 7)) - (Number(a.slice(0, 4)) * 12 + Number(a.slice(5, 7)));
}
/** Wahl im Leistungs-Formular: „monatlich“ alle n Monate. */
export const INTERVALLE = [1, 2, 3, 6, 12] as const;
/** „alle n Monate“ (1 = jeden Monat bzw. kein Monats-Turnus). */
export function intervallMonate(s: Pick<TurnusSpec, 'cadence' | 'monthInterval'>): number {
  const n = s.cadence === 'monthly' ? Number(s.monthInterval ?? 1) : 1;
  return [2, 3, 6, 12].includes(n) ? n : 1;
}
/**
 * Ab welchem Tag zählt ein Einsatz für den Termin? Alle 2–12 Monate: der ganze Monat des Termins (die vierteljährliche
 * Kontrolle am 10. erfüllt den Termin am 15.); sonst nur der Termin-Tag. Wie od_done_from in der Datenbank.
 */
export function erledigtAb(s: TurnusSpec, termin: Day): Day {
  if (intervallMonate(s) <= 1) return termin;
  const m = firstOfMonth(termin);
  return m > s.startOn ? m : s.startOn;
}

/** So viele Tage darf das Rausstellen höchstens vor der Abfuhr liegen (Montag → Freitag sind 3) */
export const MAX_VORLAUF = 7;
/** Feste Termine: der Abfuhrtag zu einem Rausstelltag. Ohne Vorlauf derselbe Tag. */
export function abfuhrTagZu(s: Pick<TurnusSpec, 'dueDates' | 'dueUntil'>, day: Day): Day {
  const bis = s.dueUntil?.[(s.dueDates ?? []).indexOf(day)];
  return bis && bis > day ? bis : day;
}

/** Ist die Leistung an diesem Tag fällig? */
export function isDue(s: TurnusSpec, day: Day): boolean {
  if (day < s.startOn) return false;
  if (s.endOn && day >= s.endOn) return false;
  switch (s.cadence) {
    case 'daily':
      return true;
    case 'weekly':
      return s.weekdays.includes(isoDow(day));
    case 'biweekly': {
      if (!s.weekdays.includes(isoDow(day))) return false;
      const weekStart = (d: Day) => addDays(d, -(isoDow(d) - 1));
      const weeks = Math.round(daysBetween(weekStart(s.startOn), weekStart(day)) / 7);
      return weeks % 2 === 0;
    }
    case 'monthly': {
      if (!s.monthDay) return false;
      const dd = Number(day.slice(8, 10));
      if (dd !== Math.min(s.monthDay, daysInMonth(day))) return false;
      const n = intervallMonate(s);
      return n <= 1 || monatsAbstand(s.startOn, day) % n === 0;
    }
    case 'dates':
      return (s.dueDates ?? []).includes(day);
    default:
      return false;
  }
}

/** Soll-Termine im Zeitraum [from, to] (beide einschließlich); null bei „nach Bedarf“. */
export function dueCount(s: TurnusSpec, from: Day, to: Day): number | null {
  if (s.cadence === 'on_demand') return null;
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isDue(s, d)) n++;
  return n;
}

/**
 * Letzter Soll-Termin VOR day (höchstens lookback Tage zurück; bei „alle n Monate“ n Monate + 1).
 * Feste Termine zählen erst nach dem Abfuhrtag: Bis dahin kann die Tonne noch hinaus.
 */
export function lastDueBefore(s: TurnusSpec, day: Day, lookback?: number): Day | null {
  const n = intervallMonate(s);
  lookback ??= n > 1 ? 31 * n + 31 : 62;
  for (let i = 1; i <= lookback; i++) {
    const d = addDays(day, -i);
    if (isDue(s, d) && (s.cadence !== 'dates' || abfuhrTagZu(s, d) < day)) return d;
  }
  return null;
}

/** Nächster Soll-Termin ab day (einschließlich), höchstens 400 Tage voraus. */
export function nextDue(s: TurnusSpec, day: Day): Day | null {
  if (s.cadence === 'on_demand') return null;
  for (let i = 0; i <= 400; i++) {
    const d = addDays(day, i);
    if (isDue(s, d)) return d;
  }
  return null;
}

// ---------------------------------------------------------------------------- Soll/Ist + Heute

/** Minimal-Form eines Einsatzes für die Rechnung. */
export interface OpLike {
  startedAt: string; // ISO
  serviceIds: string[];
  canceled: boolean;
}
export interface ServiceLike extends TurnusSpec {
  id: string;
  active: boolean;
}

/** Berliner Tage, an denen die Leistung erledigt wurde (nicht stornierte Einsätze). */
export function doneDays(serviceId: string, ops: OpLike[]): Set<Day> {
  const out = new Set<Day>();
  for (const o of ops) if (!o.canceled && o.serviceIds.includes(serviceId)) out.add(dayOf(o.startedAt));
  return out;
}

export interface SollIst {
  soll: number | null;
  ist: number;
}
/** Soll/Ist im Zeitraum: Ist = Anzahl Tage mit mindestens einem Einsatz, der die Leistung enthält. */
export function sollIst(s: ServiceLike, ops: OpLike[], from: Day, to: Day): SollIst {
  let ist = 0;
  for (const d of doneDays(s.id, ops)) if (d >= from && d <= to) ist++;
  return { soll: dueCount(s, from, to), ist };
}

/**
 * Feste Termine: Vom Rausstelltag bis zum Abfuhrtag ist die Arbeit offen, erst danach überfällig (Freitag nicht erledigt,
 * Abfuhr Montag: Samstag, Sonntag und Montag noch offen). Gibt den Rausstelltag eines solchen Termins von früher zurück.
 */
export function nochOffenVon(s: TurnusSpec, done: Set<Day>, day: Day): Day | null {
  if (s.cadence !== 'dates') return null;
  let erledigt = false;
  for (let i = 1; i <= MAX_VORLAUF; i++) {
    const d = addDays(day, -i);
    if (done.has(d)) erledigt = true;
    if (!erledigt && isDue(s, d) && abfuhrTagZu(s, d) >= day) return d;
  }
  return null;
}

export interface ServiceToday {
  dueToday: boolean;
  doneToday: boolean;
  /** heutiger Termin erfüllt (= doneToday; bei „alle n Monate“ ein Einsatz im Termin-Monat bis heute) */
  terminErledigt: boolean;
  /** seit einem früheren Termin nicht erledigt */
  overdue: boolean;
  /** war bis gestern überfällig, ist heute nicht fällig und wurde heute nachgeholt */
  nachgeholt: boolean;
  lastDue: Day | null;
}
export function serviceToday(s: ServiceLike, ops: OpLike[], day: Day): ServiceToday {
  const done = doneDays(s.id, ops);
  const dueToday = s.active && (isDue(s, day) || nochOffenVon(s, done, day) !== null);
  const doneToday = done.has(day);
  const ab = erledigtAb(s, day);
  let terminErledigt = doneToday;
  for (const d of done) if (d >= ab && d <= day) terminErledigt = true;
  const lastDue = s.active ? lastDueBefore(s, day) : null;
  let overdue = false;
  let nachgeholt = false;
  if (lastDue) {
    const von = erledigtAb(s, lastDue);
    let vorherErledigt = false;
    for (const d of done) if (d >= von && d < day) vorherErledigt = true;
    overdue = !vorherErledigt && !doneToday;
    nachgeholt = !vorherErledigt && doneToday && !dueToday;
  }
  return { dueToday, doneToday, terminErledigt, overdue, nachgeholt, lastDue };
}

export type DayStatus = 'overdue' | 'open' | 'done' | 'none';
export interface PropertyToday {
  status: DayStatus;
  due: number;
  done: number;
  overdue: number;
  /** heute nachgeholt, obwohl nicht heute fällig — das Objekt gilt damit als erledigt statt als „nichts fällig“ */
  nachgeholt: number;
  /** IDs der Leistungen, die man jetzt vorwählt (heute fällig oder überfällig, noch nicht erledigt) */
  preselect: string[];
}
/** Status eines Objekts für „Heute“ (Rangfolge wie in der Datenbank: überfällig > offen > erledigt > nichts). */
export function propertyToday(services: ServiceLike[], ops: OpLike[], day: Day): PropertyToday {
  let due = 0, done = 0, overdue = 0, nachgeholt = 0;
  const preselect: string[] = [];
  for (const s of services) {
    if (!s.active) continue;
    const t = serviceToday(s, ops, day);
    if (t.dueToday) due++;
    if (t.dueToday && t.terminErledigt) done++;
    if (t.overdue) overdue++;
    if (t.nachgeholt) nachgeholt++;
    if ((t.dueToday && !t.terminErledigt) || t.overdue) preselect.push(s.id);
  }
  const status: DayStatus = overdue > 0 ? 'overdue' : due > done ? 'open' : due + nachgeholt > 0 ? 'done' : 'none';
  return { status, due, done, overdue, nachgeholt, preselect };
}

// ---------------------------------------------------------------------------- Texte

const $WEEKDAY_SHORT = () => ['', $t('od.turnus.mo'), $t('od.turnus.di'), $t('od.turnus.mi'), $t('od.turnus.do'), $t('od.turnus.fr'), $t('od.turnus.sa'), $t('od.turnus.so')];
export let WEEKDAY_SHORT = $WEEKDAY_SHORT();
$modulText(() => (WEEKDAY_SHORT = $WEEKDAY_SHORT()));
const $WEEKDAY_LONG = () => ['', $t('od.turnus.montag'), $t('od.turnus.dienstag'), $t('od.turnus.mittwoch'), $t('od.turnus.donnerstag'), $t('od.turnus.freitag'), $t('od.turnus.samstag'), $t('od.turnus.sonntag')];
let WEEKDAY_LONG = $WEEKDAY_LONG();
$modulText(() => (WEEKDAY_LONG = $WEEKDAY_LONG()));

export const CADENCE_LABELS: Record<Cadence, string> = {
  get daily() { return $t('od.turnus.taeglich'); },
  get weekly() { return $t('od.turnus.woechentlich'); },
  get biweekly() { return $t('od.turnus.alle14Tage'); },
  get monthly() { return $t('od.turnus.monatlich'); },
  get dates() { return $t('od.turnus.festeTermine'); },
  get on_demand() { return $t('od.turnus.nachBedarf'); },
};

function dayList(w: number[]): string {
  const s = [...w].sort((a, b) => a - b);
  if (s.join() === '1,2,3,4,5') return `${WEEKDAY_SHORT[1]}–${WEEKDAY_SHORT[5]}`;
  if (s.join() === '1,2,3,4,5,6') return `${WEEKDAY_SHORT[1]}–${WEEKDAY_SHORT[6]}`;
  if (s.length === 1) return WEEKDAY_LONG[s[0]];
  return s.map((d) => WEEKDAY_SHORT[d]).join(' + ');
}

export const INTERVALL_LABELS: Record<number, string> = {
  get 1() { return $t('od.turnus.monatlich'); },
  get 2() { return $t('od.turnus.alle2Monate'); },
  get 3() { return $t('od.turnus.vierteljaehrlich'); },
  get 6() { return $t('od.turnus.halbjaehrlich'); },
  get 12() { return $t('od.turnus.jaehrlich'); },
};
const monatKurz = () => ['', $t('od.turnus.monatKurz.jan'), $t('od.turnus.monatKurz.feb'), $t('od.turnus.monatKurz.mrz'), $t('od.turnus.monatKurz.apr'), $t('od.turnus.monatKurz.mai'), $t('od.turnus.monatKurz.jun'), $t('od.turnus.monatKurz.jul'), $t('od.turnus.monatKurz.aug'), $t('od.turnus.monatKurz.sep'), $t('od.turnus.monatKurz.okt'), $t('od.turnus.monatKurz.nov'), $t('od.turnus.monatKurz.dez')];
/** Grundform („Dezember“) */
const monatName = () => ['', $t('od.turnus.monatName.jan'), $t('od.turnus.monatName.feb'), $t('od.turnus.monatName.mrz'), $t('od.turnus.monatName.apr'), $t('od.turnus.monatName.mai'), $t('od.turnus.monatName.jun'), $t('od.turnus.monatName.jul'), $t('od.turnus.monatName.aug'), $t('od.turnus.monatName.sep'), $t('od.turnus.monatName.okt'), $t('od.turnus.monatName.nov'), $t('od.turnus.monatName.dez')];
/** Form im Datum („15. Dezember“; andere Sprachen beugen: „15 grudnia“) */
const monatImDatum = () => ['', $t('od.turnus.monatImDatum.jan'), $t('od.turnus.monatImDatum.feb'), $t('od.turnus.monatImDatum.mrz'), $t('od.turnus.monatImDatum.apr'), $t('od.turnus.monatImDatum.mai'), $t('od.turnus.monatImDatum.jun'), $t('od.turnus.monatImDatum.jul'), $t('od.turnus.monatImDatum.aug'), $t('od.turnus.monatImDatum.sep'), $t('od.turnus.monatImDatum.okt'), $t('od.turnus.monatImDatum.nov'), $t('od.turnus.monatImDatum.dez')];
/** Monate im Rhythmus (1–12, aufsteigend), z. B. vierteljährlich ab März → [3, 6, 9, 12]. */
export function rhythmusMonate(startOn: Day, n: number): number[] {
  const m0 = Number(startOn.slice(5, 7));
  const out: number[] = [];
  for (let k = 0; k < 12; k += n) out.push(((m0 - 1 + k) % 12) + 1);
  return out.sort((a, b) => a - b);
}

/** „Jeden Montag“, „Mo + Do“, „Alle 14 Tage · Mo“, „Monatlich am 15.“, „Monatlich am Monatsletzten“, „Vierteljährlich am 15. · Mär · Jun · Sep · Dez“ … */
export function cadenceText(s: Pick<TurnusSpec, 'cadence' | 'weekdays' | 'monthDay' | 'monthInterval'> & { startOn?: Day }): string {
  const n = intervallMonate(s);
  if (n > 1 && s.monthDay && s.startOn) {
    const monate = rhythmusMonate(s.startOn, n);
    if (n === 12)
      return s.monthDay >= 31 ? $t('od.turnus.jaehrlichLetzten', { monat: monatName()[monate[0]] }) : $t('od.turnus.jaehrlichAm', { monthDay: s.monthDay, monat: monatImDatum()[monate[0]] });
    const tag = s.monthDay >= 31 ? $t('od.turnus.monatsletzten') : $t('od.turnus.amTag', { monthDay: s.monthDay });
    const kurz = monatKurz();
    return `${INTERVALL_LABELS[n]} ${tag} · ${monate.map((m) => kurz[m]).join(' · ')}`;
  }
  switch (s.cadence) {
    case 'daily':
      return $t('od.turnus.taeglich');
    case 'weekly':
      return s.weekdays.length === 1 ? $t('od.turnus.jeden', { w: WEEKDAY_LONG[s.weekdays[0]] }) : $t('od.turnus.woechentlich2', { dayList: dayList(s.weekdays), '#': s.weekdays.length });
    case 'biweekly':
      return $t('od.turnus.alle14Tage2', { dayList: dayList(s.weekdays) });
    case 'monthly':
      return !s.monthDay ? $t('od.turnus.monatlich') : s.monthDay >= 31 ? $t('od.turnus.monatlichAmMonatsletzten') : $t('od.turnus.monatlichAm', { monthDay: s.monthDay });
    case 'dates':
      return $t('od.turnus.festeTermine');
    default:
      return $t('od.turnus.nachBedarf');
  }
}

/** „4 von 4“ bzw. „3 (nach Bedarf)“ */
export function sollIstText(x: SollIst): string {
  if (x.soll == null) return $t('od.turnus.nachBedarf2', { ist: x.ist });
  if (x.soll === 0) return x.ist > 0 ? $t('od.turnus.nochNichtFaellig', { ist: x.ist }) : $t('od.turnus.nochNichtFaellig2');
  return $t('od.turnus.von', { ist: x.ist, soll: x.soll });
}

const TAG_VOLL: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' };
const tagFormate = new Map<string, Intl.DateTimeFormat>();
/** Datumsform des Landes wie lib/format.ts fmtDate (Kalendertag, darum UTC). */
function tagFormat(ohneJahr = false): Intl.DateTimeFormat {
  const gebiet = $gebiet('de-DE');
  const k = `${gebiet}|${ohneJahr}`;
  let f = tagFormate.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(gebiet, ohneJahr ? { day: '2-digit', month: '2-digit', timeZone: 'UTC' } : TAG_VOLL);
    tagFormate.set(k, f);
  }
  return f;
}

/** „JJJJ-MM-TT“ → „TT.MM.JJJJ“; andere Sprachen in der Form des Landes („22/12/2026“, „12/22/2026“, „2026-12-22“). */
export function formatDay(d: Day): string {
  if (sprache() !== 'de') return tagFormat().format(dayToUTC(d));
  return `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
}
/** Kurz ohne Jahr: „22.12.“; andere Sprachen Tag/Monat in der Form des Landes („22/12“, „12/22“). */
export function formatTagKurz(d: Day): string {
  return sprache() === 'de' ? formatDay(d).slice(0, 6) : tagFormat(true).format(dayToUTC(d));
}

/** Zusatz zu einem Termin mit Vorlauf: „rausstellen, Abfuhr Mo 11.01.“ oder „Abfuhr heute“ — ohne Tonne „zu tun, Termin …“ */
export function terminZusatz(abfuhr: Day, heute: Day, tonne: boolean): string {
  if (abfuhr <= heute) return tonne ? $t('od.turnus.abfuhrHeute') : $t('od.turnus.terminHeute');
  const tag = `${WEEKDAY_SHORT[isoDow(abfuhr)]} ${formatTagKurz(abfuhr)}`;
  return tonne ? $t('od.turnus.rausAbfuhr', { tag }) : $t('od.turnus.zuTunTermin', { tag });
}

/** Eingabemuster fürs Datumsfeld: „TT.MM.JJJJ“; andere Sprachen nach Land, z. B. „DD/MM/YYYY“, „MM/DD/YYYY“. */
export function datumsMuster(): string {
  if (sprache() === 'de') return 'TT.MM.JJJJ';
  return tagFormat()
    .formatToParts(Date.UTC(2026, 11, 19))
    .map((p) => (p.type === 'day' ? $t('od.turnus.muster.tag') : p.type === 'month' ? $t('od.turnus.muster.monat') : p.type === 'year' ? $t('od.turnus.muster.jahr') : p.value))
    .join('');
}

/**
 * Datumseingabe → „JJJJ-MM-TT“ oder null. Deutsch genau wie bisher (parseGermanDay). Andere Sprachen: Reihenfolge wie die
 * Anzeige (formatDay), Trenner . , / - oder Leerzeichen, zweistelliges Jahr = 20JJ; Jahr zuerst („2026-12-19“) immer.
 */
export function parseDay(text: string): Day | null {
  if (sprache() === 'de') return parseGermanDay(text);
  const e = text.trim().replace(/\D+$/, ''); // Ungarisch „2026. 12. 19.“, Bulgarisch „19.12.2026 г.“
  const z = /^(\d{1,4})[\s.,/-]+(\d{1,4})[\s.,/-]+(\d{1,4})$/.exec(e);
  if (!z) return null;
  const folge = z[1].length === 4 ? ['year', 'month', 'day'] : tagFormat().formatToParts(Date.UTC(2026, 11, 19)).map((p) => p.type).filter((x) => x === 'day' || x === 'month' || x === 'year');
  const w: Record<string, string> = {};
  folge.forEach((k, i) => (w[k] = z[i + 1]));
  if (w.day.length > 2 || w.month.length > 2 || (w.year.length !== 2 && w.year.length !== 4)) return null;
  const y = w.year.length === 2 ? 2000 + Number(w.year) : Number(w.year);
  const mo = Number(w.month);
  const d = Number(w.day);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(`${y}-${pad(mo)}-01`)) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** „TT.MM.JJJJ“ (auch „T.M.JJ“) → „JJJJ-MM-TT“ oder null */
export function parseGermanDay(text: string): Day | null {
  const m = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\s*$/.exec(text);
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const mo = Number(m[2]);
  const d = Number(m[1]);
  if (mo < 1 || mo > 12 || d < 1) return null;
  const first = `${y}-${pad(mo)}-01`;
  if (d > daysInMonth(first)) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}
