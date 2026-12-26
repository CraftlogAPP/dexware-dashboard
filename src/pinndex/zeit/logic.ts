// Laufzettel — Zeiterfassung (Arbeitszeitbuch je Person): reine Rechenlogik ohne Abfragen, per Node testbar
// (tests/laufzettel-zeit.test.mjs). Datenquelle: Tabelle zeit (NACHTRAG-ZEITERFASSUNG-2026-12-01), ein Block = eine Strecke
// einer Person (beim Kunden / Fahrt & Sonstiges / Arbeit (Büro) / Pause). Gleiche Regeln wie die App.
//
// Regeln:
//  - Arbeitstag = Kette von Blöcken einer Person mit Lücken unter 6 Std.; gehört zum Kalendertag seines Beginns (eine
//    Nachtschicht bleibt EIN Tag). Gestrichene Blöcke zählen nie (stehen nur durchgestrichen dabei).
//  - Arbeitszeit = alles außer Pause; beim Kunden = auftrag; Fahrt & Sonstiges = fahrt + sonst.
//  - Offene Blöcke zählen bis jetzt — außer „Ende fehlt“ (offen über 16 Std. oder seit einem früheren Tag und schon nach
//    12 Uhr): dann zählt der Block nicht, bis Chef/Büro das Ende eintragen.
//  - Hinweise (leise, nie Sperre): Pause (AT § 11 AZG / DE § 4 ArbZG / CH Art. 15 ArG), Höchstarbeitszeit (AT 12 Std.
//    § 9 AZG / DE 10 Std. § 3 ArbZG / CH keine Tagesgrenze), Ruhezeit 11 Std. (§ 12 AZG / § 5 ArbZG / Art. 15a ArG),
//    Ende fehlt, Überschneidung.
//  - Feiertage bundesweit (AT/DE/CH) wie AngebotDex (installateurdex/planung/zeitbuch.ts holidays); andere Länder: feiertageLand.ts.
//  - Soll/Saldo nur, wenn der Betrieb eine Normalarbeitszeit gesetzt hat (org.soll_woche_min + soll_tage); Feiertage ohne Soll —
//    außerhalb von DE/AT/CH nur, wo das Arbeitsrecht frei gibt oder „An Feiertagen kein Soll“ an ist (feiertageAlleFrei).
// Suite-Datumsregel: Kalendertage immer LOKAL (dayKey), nie über toISOString().slice(0, 10).

import { addDays, dayKey, MONTHS, parseDay, startOfDay, WD_SHORT } from '../logic';
import type { PinnOrg, ZeitAenderung, ZeitArt, ZeitBlock } from '../types';
import { alleTageFrei, einzelneTageFrei, feiertagSollWaehlbar, hatLandFeiertage, landFeiertage, osterSonntag } from './feiertageLand';

export const ART_LABEL: Record<ZeitArt, string> = { auftrag: 'Beim Kunden', fahrt: 'Fahrt & Sonstiges', sonst: 'Arbeit', pause: 'Pause' };
export const ARTEN: ZeitArt[] = ['auftrag', 'fahrt', 'sonst', 'pause'];

/** XX = Land, dessen Arbeitszeitrecht hier nicht hinterlegt ist: keine Gesetzes-Hinweise, neutraler Titel (Feiertage: feiertagsLand) */
export type LawLand = 'AT' | 'DE' | 'CH' | 'XX';
/** Ohne Angabe gilt Österreich — die Aufrufer setzen vorher mitLand/buchOrg ein; jedes andere Land bekommt nie fremdes Recht, sondern XX. */
export const lawLandOf = (land: string | null | undefined): LawLand => (!land || land === 'AT' ? 'AT' : land === 'DE' || land === 'CH' ? land : 'XX');
const LAW = {
  AT: { pause: '§ 11 AZG', rest: '§ 12 AZG', max: '§ 9 AZG', maxMin: 720, name: 'AZG', buch: 'Arbeitszeitaufzeichnung nach § 26 AZG' },
  DE: { pause: '§ 4 ArbZG', rest: '§ 5 ArbZG', max: '§ 3 ArbZG', maxMin: 600, name: 'ArbZG', buch: 'Arbeitszeitaufzeichnung (Beginn, Ende, Dauer; BAG 13.09.2022, § 16 Abs. 2 ArbZG)' },
  CH: { pause: 'Art. 15 ArG', rest: 'Art. 15a ArG', max: '', maxMin: 0, name: 'ArG', buch: 'Arbeitszeiterfassung nach Art. 73 ArGV 1' },
  XX: { pause: '', rest: '', max: '', maxMin: 0, name: '', buch: 'Arbeitszeitaufzeichnung' },
} as const;
export const lawName = (l: LawLand) => LAW[l].name;
export const lawBuch = (l: LawLand) => LAW[l].buch;
/** Stunden je Auftrag sind kein Arbeitszeitbuch; die Gesetze nur in AT, DE und CH nennen (dort immer derselbe Satz) */
export const keineAufzeichnung = (l: LawLand) => `Keine Arbeitszeitaufzeichnung${l === 'XX' ? '' : ' im Sinne von § 16 Abs. 2 ArbZG bzw. § 26 AZG'} (Pausen, Fahrten außerhalb von Aufträgen fehlen).`;

/** Länder, die der Betrieb wählen kann (Spalte org.land) */
export type OrgLand = 'AT' | 'DE' | 'CH';
export const LAENDER: readonly OrgLand[] = ['AT', 'DE', 'CH'];
export const LAND_NAME: Record<OrgLand, string> = { AT: 'Österreich', DE: 'Deutschland', CH: 'Schweiz' };
const ZONE_LAND: Record<string, OrgLand | undefined> = { 'Europe/Vienna': 'AT', 'Europe/Berlin': 'DE', 'Europe/Zurich': 'CH' };
function geraeteZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
}
/** Land nach der Zeitzone des Geräts, sonst null. Nie nach der Region: In Österreich stehen viele Handys auf „Deutsch (Deutschland)“. */
export const zeitzonenLand = (zone: string = geraeteZone()): OrgLand | null => ZONE_LAND[zone] ?? null;
/** Für Hinweise am Bildschirm: Solange der Betrieb kein Land gewählt hat, gilt das der Zeitzone (andere Zone: wie bisher Österreich). */
export const mitLand = <T extends Pick<PinnOrg, 'land'>>(org: T, zone?: string): T => (org.land ? org : { ...org, land: zeitzonenLand(zone) });
/**
 * Für das Arbeitszeitbuch: muss für alle Personen eines Betriebs gleich sein, darf also nie vom Gerät abhängen. Ohne gewähltes
 * Land daher neutral: kein Paragraf, keine Gesetzes-Hinweise, keine Feiertage und deshalb auch kein Soll/Saldo. Ein gewähltes
 * Land ohne Feiertagsliste (Ungarn) behält sein Land, hat aber ebenfalls kein Soll: Sonst zählte der 1. Jänner als Arbeitstag
 * und der Saldo wäre zu niedrig (landHinweis sagt das unter der Länderwahl).
 */
export const buchOrg = <T extends PinnOrg>(org: T): T => {
  if (!org.land) return { ...org, land: 'XX', soll_woche_min: null };
  return lawLandOf(org.land) !== 'XX' || hatLandFeiertage(org.land) ? org : { ...org, soll_woche_min: null };
};

/** Uhrzeiten in Excel: Zeitzone des Landes. Nicht genannt = dieselbe Uhrzeit wie Berlin, Wien und Zürich. */
const EXCEL_ZONE: Readonly<Record<string, string>> = { GB: 'Europe/London', IE: 'Europe/Dublin', FI: 'Europe/Helsinki', RO: 'Europe/Bucharest', BG: 'Europe/Sofia' };
export const excelZone = (land: string | null | undefined): string => EXCEL_ZONE[land ?? ''] ?? 'Europe/Berlin';

/** Nachtrag eingespielt? (die Spalte org.zeit_an gibt es) */
export const zeitVerfuegbar = (org: Pick<PinnOrg, 'zeit_an'>) => typeof org.zeit_an === 'boolean';
/** Zeiterfassung im Betrieb eingeschaltet? */
export const zeitAktiv = (org: Pick<PinnOrg, 'zeit_an'>) => org.zeit_an === true;

const MIN = 60_000;
export const KETTE_LUECKE_MIN = 6 * 60;
export const ENDE_FEHLT_MIN = 16 * 60;
const pad = (n: number) => String(n).padStart(2, '0');

/** „7:45“ (Std:Min) */
export const fmtHM = (min: number) => `${Math.floor(Math.max(0, Math.round(min)) / 60)}:${pad(Math.max(0, Math.round(min)) % 60)}`;
/** „7:45 h“ */
export const fmtStd = (min: number) => `${fmtHM(min)} h`;
/** „+2:30“ / „−1:15“ / „±0:00“ */
export const fmtSaldo = (min: number) => `${min > 0 ? '+' : min < 0 ? '−' : '±'}${fmtHM(Math.abs(min))}`;
/** Dezimalstunden, 2 Stellen (Zahl) — wie roundHours */
export const stunden2 = (min: number) => Math.round((Math.max(0, min) / 60) * 100) / 100;
/** Dezimalstunden mit Komma, 2 Stellen */
export const stundenText = (min: number) => stunden2(min).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
/** „08:05“ */
export const uhr = (iso: string | number) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** „01.12.“ */
const ddmm = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
/** „Di 01.12.“ */
export const tagKurz = (key: string) => {
  const d = parseDay(key);
  return `${WD_SHORT[d.getDay()]} ${ddmm(d)}`;
};
/** „01.12.2026“ */
export const datumLang = (iso: string) => {
  const d = new Date(iso);
  return `${ddmm(d)}${d.getFullYear()}`;
};
/** Monatsname je Land (AT „Jänner“) */
export const monatName = (m: number, land: LawLand = 'AT') => (m === 0 && land === 'AT' ? 'Jänner' : MONTHS[m]);

export const istAktiv = (b: Pick<ZeitBlock, 'gestrichen_am'>) => !b.gestrichen_am;
/** Unter 30 Sek. und ohne Kennzeichen (z. B. „Pause“ und sofort „Weiter“) — in Tageslisten ausgeblendet; gerundet 0:00, passt zur Summe. */
export const kurzUndUnmarkiert = (b: Pick<ZeitBlock, 'beginn' | 'ende' | 'nachgetragen' | 'korrigiert_am' | 'nachgereicht_am' | 'gestrichen_am'>) =>
  !!b.ende && Date.parse(b.ende) - Date.parse(b.beginn) < 30_000 && !b.nachgetragen && !b.korrigiert_am && !b.nachgereicht_am && !b.gestrichen_am;

/** Offen und das Ende fehlt (über 16 Std. offen oder seit einem früheren Tag und schon nach 12 Uhr) → zählt nicht. */
export function endeFehlt(b: Pick<ZeitBlock, 'beginn' | 'ende'>, now: number): boolean {
  if (b.ende) return false;
  const s = Date.parse(b.beginn);
  if (now - s > ENDE_FEHLT_MIN * MIN) return true;
  const heute = startOfDay(new Date(now));
  return s < heute.getTime() && new Date(now).getHours() >= 12;
}

/** Ende eines Blocks in ms: Ende, sonst jetzt — bei „Ende fehlt“ der Beginn (zählt 0). */
export function endeMs(b: Pick<ZeitBlock, 'beginn' | 'ende'>, now: number): number {
  const s = Date.parse(b.beginn);
  if (b.ende) return Math.max(s, Date.parse(b.ende));
  return endeFehlt(b, now) ? s : Math.max(s, now);
}

export const sekundenOf = (b: Pick<ZeitBlock, 'beginn' | 'ende'>, now: number) => Math.max(0, (endeMs(b, now) - Date.parse(b.beginn)) / 1000);
export const minutenOf = (b: Pick<ZeitBlock, 'beginn' | 'ende'>, now: number) => Math.round(sekundenOf(b, now) / 60);

const nachBeginn = (a: ZeitBlock, b: ZeitBlock) => Date.parse(a.beginn) - Date.parse(b.beginn) || a.id.localeCompare(b.id);

export interface Kette {
  blocks: ZeitBlock[];
  beginn: number;
  ende: number;
  offen: boolean;
}

/** Arbeitstage einer Person: aktive Blöcke, Lücke unter 6 Std. = derselbe Tag. */
export function ketten(blocks: ZeitBlock[], now: number): Kette[] {
  const out: Kette[] = [];
  for (const b of blocks.filter(istAktiv).sort(nachBeginn)) {
    const s = Date.parse(b.beginn);
    const e = endeMs(b, now);
    const last = out[out.length - 1];
    if (last && s - last.ende < KETTE_LUECKE_MIN * MIN) {
      last.blocks.push(b);
      last.ende = Math.max(last.ende, e);
      last.offen = last.offen || (!b.ende && !endeFehlt(b, now));
    } else out.push({ blocks: [b], beginn: s, ende: e, offen: !b.ende && !endeFehlt(b, now) });
  }
  return out;
}

export interface Summen {
  arbeit: number;
  kunde: number;
  fahrt: number;
  pause: number;
}

/** Summen in MINUTEN (aus Sekunden gerechnet, erst am Ende gerundet). */
export function summen(blocks: ZeitBlock[], now: number): Summen {
  const s = { arbeit: 0, kunde: 0, fahrt: 0, pause: 0 };
  for (const b of blocks) {
    if (!istAktiv(b)) continue;
    const sek = sekundenOf(b, now);
    if (b.art === 'pause') s.pause += sek;
    else {
      s.arbeit += sek;
      if (b.art === 'auftrag') s.kunde += sek;
      else s.fahrt += sek;
    }
  }
  return { arbeit: Math.round(s.arbeit / 60), kunde: Math.round(s.kunde / 60), fahrt: Math.round(s.fahrt / 60), pause: Math.round(s.pause / 60) };
}

/** Mindestpause je Arbeitszeit (Minuten) — wie AngebotDex pauseNeed. */
export function pauseNoetig(arbeit: number, land: LawLand): number {
  if (land === 'XX') return 0;
  if (land === 'CH') return arbeit > 9 * 60 ? 60 : arbeit > 7 * 60 ? 30 : arbeit > 5.5 * 60 ? 15 : 0;
  return arbeit > 9 * 60 && land === 'DE' ? 45 : arbeit > 6 * 60 ? 30 : 0;
}

/** Land für die Feiertage: wie lawLandOf, andere Länder mit eigener Liste unter ihrem Code (XX = keine Liste) */
export const feiertagsLand = (land: string | null | undefined): string => {
  const l = lawLandOf(land);
  return l === 'XX' && hatLandFeiertage(land) ? land : l;
};
/** Gesetzliche Feiertage bundesweit (JJJJ-MM-TT → Name) — DE/AT/CH: gleiche Liste wie AngebotDex holidays() ohne Bundesland. */
export function feiertage(year: number, land: string): Map<string, string> {
  if (land === 'XX') return new Map();
  if (hatLandFeiertage(land)) return new Map([...andereFeiertage(year, land)].map(([k, f]) => [k, f.name]));
  const e = osterSonntag(year);
  const rel = (n: number) => dayKey(addDays(e, n));
  const fix = (m: number, d: number) => `${year}-${pad(m)}-${pad(d)}`;
  const list: [string, string][] =
    land === 'DE'
      ? [[fix(1, 1), 'Neujahr'], [rel(-2), 'Karfreitag'], [rel(1), 'Ostermontag'], [fix(5, 1), 'Tag der Arbeit'], [rel(39), 'Christi Himmelfahrt'], [rel(50), 'Pfingstmontag'], [fix(10, 3), 'Tag der Deutschen Einheit'], [fix(12, 25), '1. Weihnachtstag'], [fix(12, 26), '2. Weihnachtstag']]
      : land === 'CH'
        ? [[fix(1, 1), 'Neujahr'], [rel(39), 'Auffahrt'], [fix(8, 1), 'Bundesfeier'], [fix(12, 25), 'Weihnachten']]
        : [[fix(1, 1), 'Neujahr'], [fix(1, 6), 'Heilige Drei Könige'], [rel(1), 'Ostermontag'], [fix(5, 1), 'Staatsfeiertag'], [rel(39), 'Christi Himmelfahrt'], [rel(50), 'Pfingstmontag'], [rel(60), 'Fronleichnam'], [fix(8, 15), 'Mariä Himmelfahrt'], [fix(10, 26), 'Nationalfeiertag'], [fix(11, 1), 'Allerheiligen'], [fix(12, 8), 'Mariä Empfängnis'], [fix(12, 25), 'Christtag'], [fix(12, 26), 'Stefanitag']];
  return new Map(list);
}
const andereFeiertage = (year: number, land: string) => landFeiertage(land, year, (name) => `${name} (Ersatztag)`);
/** Steht „An Feiertagen kein Soll“ an? Wo das Gesetz bestimmt, zählt die Angabe des Betriebs nicht. */
export const feiertageAlleFrei = (land: string | null | undefined, gewaehlt?: boolean | null): boolean => (feiertagSollWaehlbar(land) ? gewaehlt : null) ?? alleTageFrei(land);
/** Davon die Tage ohne Soll: DE/AT/CH alle, andere Länder alle (feiertageAlleFrei) oder nur die, an denen das Gesetz frei gibt */
export function feiertageOhneSoll(year: number, land: string, gewaehlt?: boolean | null): Map<string, string> {
  if (!hatLandFeiertage(land) || feiertageAlleFrei(land, gewaehlt)) return feiertage(year, land);
  if (alleTageFrei(land)) return new Map(); // umstellbar und ausgeschaltet (Italien)
  return new Map([...andereFeiertage(year, land)].filter(([, f]) => f.frei).map(([k, f]) => [k, f.name]));
}
/** Schalter „An Feiertagen kein Soll“: nur wo der Betrieb das festlegt und der Server die Angabe kennt */
export const mitFeiertagSchalter = (land: string | null | undefined, org: Pick<PinnOrg, 'feiertag_frei'>): boolean => org.feiertag_frei !== undefined && feiertagSollWaehlbar(land);
/** Satz unter der Länderwahl für ein anderes Land als DE/AT/CH, Wort für Wort wie in der App; sonst null. name = Name des Landes */
export function landHinweis(land: string | null | undefined, name: string, gewaehlt?: boolean | null): string | null {
  if (!land || lawLandOf(land) !== 'XX') return null;
  if (!hatLandFeiertage(land))
    return 'Für dein Land sind keine Pausenregeln und keine Feiertage hinterlegt. In der App zählt ein Feiertag beim Soll wie ein normaler Arbeitstag. Im Arbeitszeitbuch steht kein Soll.';
  if (feiertageAlleFrei(land, gewaehlt)) return `${name}: Die App zeigt die landesweiten Feiertage und zählt dort kein Soll. Regionale Feiertage und Pausenregeln sind nicht hinterlegt.`;
  return einzelneTageFrei(land)
    ? `${name}: Die App zeigt die landesweiten Feiertage. Beim Soll zählen sie wie ein normaler Arbeitstag, außer das Gesetz gibt an dem Tag frei. Regionale Feiertage und Pausenregeln sind nicht hinterlegt.`
    : `${name}: Die App zeigt die landesweiten Feiertage. Beim Soll zählen sie wie ein normaler Arbeitstag. Regionale Feiertage und Pausenregeln sind nicht hinterlegt.`;
}

// ---------------------------------------------------------------- Soll (Normalarbeitszeit des Betriebs)

const WOCHE = [1, 2, 3, 4, 5, 6, 0];
export interface Soll {
  wocheMin: number;
  tage: number[];
}
/** Soll des Betriebs oder null (keine Überstunden-Anzeige). */
export function sollOf(org: Pick<PinnOrg, 'soll_woche_min' | 'soll_tage'>): Soll | null {
  const w = org.soll_woche_min;
  const tage = (org.soll_tage ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return typeof w === 'number' && w > 0 && tage.length ? { wocheMin: w, tage: [...new Set(tage)] } : null;
}
/** Tagessoll: Wochensoll gleichmäßig auf die Arbeitstage (Restminuten ab Montag), Feiertage ohne Soll 0 — wie AngebotDex dayTarget. */
export function tagesSoll(s: Soll | null, d: Date, hol: Map<string, string>): number {
  if (!s || !s.tage.includes(d.getDay()) || hol.has(dayKey(d))) return 0;
  const order = WOCHE.filter((x) => s.tage.includes(x));
  const base = Math.floor(s.wocheMin / order.length);
  return base + (order.indexOf(d.getDay()) < s.wocheMin - base * order.length ? 1 : 0);
}
/** „40 h/Woche · Mo–Fr“ */
export function sollText(s: Soll | null): string {
  if (!s) return 'keine Normalarbeitszeit';
  const h = String(Math.round((s.wocheMin / 60) * 100) / 100).replace('.', ',');
  const order = WOCHE.filter((d) => s.tage.includes(d));
  const idx = order.map((d) => WOCHE.indexOf(d));
  const run = order.length >= 3 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  return `${h} h/Woche · ${run ? `${WD_SHORT[order[0]]}–${WD_SHORT[order[order.length - 1]]}` : order.map((d) => WD_SHORT[d]).join(' ')}`;
}
/** „38,5“ / „38:30“ → Minuten (höchstens 80 h), sonst null */
export function wochenStunden(s: string): number | null {
  const v = s.trim();
  const clock = v.match(/^(\d{1,2}):(\d{2})$/);
  if (!clock && !/^\d{1,2}([.,]\d{1,2})?$/.test(v)) return null;
  const min = clock ? +clock[1] * 60 + +clock[2] : Math.round(Number(v.replace(',', '.')) * 60);
  return Number.isFinite(min) && min > 0 && min <= 4800 && (!clock || +clock[2] < 60) ? min : null;
}

// ---------------------------------------------------------------- Tage einer Person (Arbeitszeitbuch)

export interface TagZeile {
  key: string;
  /** aktive Blöcke der Arbeitstage, die an diesem Kalendertag beginnen (nach Beginn) */
  blocks: ZeitBlock[];
  /** gestrichene Blöcke mit Beginn an diesem Tag (zählen nicht) */
  gestrichen: ZeitBlock[];
  beginn: string | null;
  ende: string | null;
  offen: boolean;
  endeFehlt: boolean;
  summen: Summen;
  kunden: string[];
  feiertag: string | null;
  soll: number;
  hinweise: string[];
  korrigiert: boolean;
  nachgereicht: boolean;
  nachgetragen: boolean;
  ueberschneidung: boolean;
}

/** Überschneidungen (mehr als 1 Min.) zwischen aktiven Blöcken einer Person. */
export function ueberschneidungen(blocks: ZeitBlock[], now: number): Set<string> {
  const ids = new Set<string>();
  const list = blocks.filter(istAktiv).sort(nachBeginn);
  let maxEnde = -Infinity;
  let maxId: string | null = null;
  for (const b of list) {
    const s = Date.parse(b.beginn);
    if (maxId && s < maxEnde - MIN) {
      ids.add(b.id);
      ids.add(maxId);
    }
    const e = endeMs(b, now);
    if (e > maxEnde) {
      maxEnde = e;
      maxId = b.id;
    }
  }
  return ids;
}

/**
 * Jeder Kalendertag im Zeitraum [from, to) für EINE Person. blocks = Blöcke dieser Person (mit etwas Vorlauf geladen, damit
 * die Ruhezeit zum Vortag stimmt).
 */
export function tageDerPerson(blocks: ZeitBlock[], from: Date, to: Date, org: Pick<PinnOrg, 'land' | 'soll_woche_min' | 'soll_tage' | 'feiertag_frei'>, now: number): TagZeile[] {
  const land = lawLandOf(org.land);
  const soll = sollOf(org);
  const ks = ketten(blocks, now);
  const ueber = ueberschneidungen(blocks, now);
  const kettenJeTag = new Map<string, Kette[]>();
  ks.forEach((k) => {
    const key = dayKey(new Date(k.beginn));
    kettenJeTag.set(key, [...(kettenJeTag.get(key) ?? []), k]);
  });
  const hol = new Map<string, string>();
  const ohneSoll = new Map<string, string>();
  const fl = feiertagsLand(org.land);
  for (let y = from.getFullYear(); y <= addDays(to, -1).getFullYear(); y++) {
    feiertage(y, fl).forEach((v, k) => hol.set(k, v));
    feiertageOhneSoll(y, fl, org.feiertag_frei).forEach((v, k) => ohneSoll.set(k, v));
  }
  const out: TagZeile[] = [];
  for (let d = startOfDay(from); d < to; d = addDays(d, 1)) {
    const key = dayKey(d);
    const meine = kettenJeTag.get(key) ?? [];
    const list = meine.flatMap((k) => k.blocks).sort(nachBeginn);
    const gestrichen = blocks.filter((b) => !istAktiv(b) && dayKey(new Date(b.beginn)) === key).sort(nachBeginn);
    const sum = summen(list, now);
    const fehlt = list.some((b) => endeFehlt(b, now));
    const offen = meine.some((k) => k.offen);
    const hinweise: string[] = [];
    if (fehlt) hinweise.push('Ende fehlt — bitte das Ende eintragen (zählt bis dahin nicht).');
    const noetig = pauseNoetig(sum.arbeit, land);
    if (!offen && noetig > sum.pause) hinweise.push(`Bei ${fmtStd(sum.arbeit)} Arbeitszeit sind mindestens ${noetig} Minuten Pause vorgesehen (${LAW[land].pause}).`);
    if (LAW[land].maxMin && sum.arbeit > LAW[land].maxMin)
      hinweise.push(`${fmtStd(sum.arbeit)} an einem Tag — mehr als die Höchstgrenze von ${LAW[land].maxMin / 60} Stunden (${LAW[land].max}).`);
    if (meine.length) {
      const erste = meine[0];
      const vorher = ks.filter((k) => k.ende <= erste.beginn && summen(k.blocks, now).arbeit > 0).pop();
      if (vorher) {
        const luecke = Math.round((erste.beginn - vorher.ende) / MIN);
        if (LAW[land].rest && luecke < 11 * 60) hinweise.push(`Nur ${fmtStd(luecke)} Ruhezeit seit dem letzten Arbeitstag — vorgesehen sind mindestens 11 Stunden (${LAW[land].rest}).`);
      }
    }
    const uebers = list.some((b) => ueber.has(b.id));
    if (uebers) hinweise.push('Zeitblöcke überschneiden sich — bitte prüfen.');
    const kunden = [...new Set(list.filter((b) => b.art === 'auftrag' && b.kunde).map((b) => b.kunde!))];
    const letzteEnde = list.length && !offen ? Math.max(...list.map((b) => endeMs(b, now))) : null;
    out.push({
      key,
      blocks: list,
      gestrichen,
      beginn: list[0]?.beginn ?? null,
      ende: letzteEnde !== null ? new Date(letzteEnde).toISOString() : null,
      offen,
      endeFehlt: fehlt,
      summen: sum,
      kunden,
      feiertag: hol.get(key) ?? null,
      soll: tagesSoll(soll, d, ohneSoll),
      hinweise,
      korrigiert: [...list, ...gestrichen].some((b) => !!b.korrigiert_am),
      nachgereicht: list.some((b) => !!b.nachgereicht_am),
      nachgetragen: list.some((b) => b.nachgetragen && !b.korrigiert_am),
      ueberschneidung: uebers,
    });
  }
  return out;
}

export interface MonatsSumme extends Summen {
  tage: number;
  /** Soll bis heute (null = keine Normalarbeitszeit gesetzt) */
  soll: number | null;
  saldo: number | null;
  hinweise: number;
}

/**
 * Summe eines Zeitraums. Soll bis heute: vergangene Tage voll, HEUTE erst nach Feierabend voll (vorher höchstens das schon
 * Gearbeitete), künftige Tage gar nicht — wie AngebotDex.
 */
/** Soll, das ein Tag zählt: heute erst nach Feierabend voll, vorher (oder ohne Stempel) höchstens das schon Gearbeitete. */
export function sollGezaehlt(t: Pick<TagZeile, 'key' | 'soll' | 'blocks' | 'offen' | 'summen'>, heute: string): number {
  return t.key < heute || (t.blocks.length && !t.offen) ? t.soll : Math.min(t.soll, t.summen.arbeit);
}

export function zeitraumSumme(tage: TagZeile[], org: Pick<PinnOrg, 'soll_woche_min' | 'soll_tage'>, now: number): MonatsSumme {
  const heute = dayKey(new Date(now));
  const s: MonatsSumme = { arbeit: 0, kunde: 0, fahrt: 0, pause: 0, tage: 0, soll: sollOf(org) ? 0 : null, saldo: null, hinweise: 0 };
  for (const t of tage) {
    s.arbeit += t.summen.arbeit;
    s.kunde += t.summen.kunde;
    s.fahrt += t.summen.fahrt;
    s.pause += t.summen.pause;
    if (t.summen.arbeit > 0) s.tage++;
    s.hinweise += t.hinweise.length;
    if (s.soll !== null && t.key <= heute) s.soll += sollGezaehlt(t, heute);
  }
  if (s.soll !== null) s.saldo = s.arbeit - s.soll;
  return s;
}

// ---------------------------------------------------------------- Zustand jetzt (Übersicht „Wer ist wann wo“)

export type JetztArt = 'kunde' | 'zwischen' | 'arbeit' | 'pause' | 'feierabend' | 'nicht';
export interface Jetzt {
  art: JetztArt;
  /** seit wann (laufender Block) bzw. Feierabend-Zeitpunkt */
  seit: string | null;
  wo: string | null;
  jobId: string | null;
  /** Arbeitszeit des heutigen Arbeitstags in Minuten */
  heute: number;
  endeFehlt: boolean;
}

/** Zustand einer Person aus ihren Stempeln — keine Ortung, nur was sie selbst gestempelt hat. */
export function jetztVon(blocks: ZeitBlock[], now: number): Jetzt {
  const heute = dayKey(new Date(now));
  const ks = ketten(blocks, now);
  const k = [...ks].reverse().find((x) => x.offen || dayKey(new Date(x.beginn)) === heute || dayKey(new Date(x.ende)) === heute);
  const fehlt = blocks.some((b) => istAktiv(b) && endeFehlt(b, now));
  if (!k) return { art: 'nicht', seit: null, wo: null, jobId: null, heute: 0, endeFehlt: fehlt };
  const arbeit = summen(k.blocks, now).arbeit;
  const offen = k.blocks.filter((b) => !b.ende && !endeFehlt(b, now)).sort(nachBeginn).pop();
  if (!offen) return { art: 'feierabend', seit: new Date(k.ende).toISOString(), wo: null, jobId: null, heute: arbeit, endeFehlt: fehlt };
  const art: JetztArt = offen.art === 'pause' ? 'pause' : offen.art === 'auftrag' ? 'kunde' : offen.art === 'fahrt' ? 'zwischen' : 'arbeit';
  return { art, seit: offen.beginn, wo: offen.art === 'auftrag' ? offen.kunde : null, jobId: offen.job_id, heute: arbeit, endeFehlt: fehlt };
}

/** Zustand in Worten: „bei Familie Maier seit 08:05“, „zwischen Aufträgen seit 10:41“ … — bewusst nie „unterwegs“. */
export function jetztText(j: Jetzt): string {
  const seit = j.seit ? ` seit ${uhr(j.seit)}` : '';
  switch (j.art) {
    case 'kunde':
      return `bei ${j.wo ?? 'einem Auftrag'}${seit}`;
    case 'zwischen':
      return `zwischen Aufträgen${seit}`;
    case 'arbeit':
      return `arbeitet${seit}`;
    case 'pause':
      return `Pause${seit}`;
    case 'feierabend':
      return `Feierabend ${j.seit ? uhr(j.seit) : ''}`.trim();
    default:
      return 'noch nicht begonnen';
  }
}

// ---------------------------------------------------------------- Tagesband

export interface BandSegment {
  id: string;
  art: ZeitArt;
  von: number;
  bis: number;
  offen: boolean;
  jobId: string | null;
  text: string;
}

/** Blöcke eines Tages als Abschnitte (auf [tagVon, tagBis] begrenzt), gestrichene nicht. */
export function bandSegmente(blocks: ZeitBlock[], tagVon: number, tagBis: number, now: number): BandSegment[] {
  return blocks
    .filter(istAktiv)
    .map((b) => {
      const s = Math.max(tagVon, Date.parse(b.beginn));
      const e = Math.min(tagBis, endeMs(b, now));
      return { id: b.id, art: b.art, von: s, bis: e, offen: !b.ende && !endeFehlt(b, now), jobId: b.job_id, text: b.art === 'auftrag' ? (b.kunde ?? 'Auftrag') : ART_LABEL[b.art] };
    })
    .filter((x) => x.bis > x.von || x.offen)
    .sort((a, b) => a.von - b.von);
}

/** Achse eines Tages in ganzen Stunden: mindestens 6–18 Uhr, erweitert auf alle Blöcke/Termine. */
export function bandAchse(zeiten: { von: number; bis: number }[], tag: Date): { von: number; bis: number } {
  const t0 = startOfDay(tag).getTime();
  let a = 6;
  let z = 18;
  for (const x of zeiten) {
    const v = (x.von - t0) / 3_600_000;
    const b = (x.bis - t0) / 3_600_000;
    if (Number.isFinite(v)) a = Math.min(a, Math.floor(Math.max(0, v)));
    if (Number.isFinite(b)) z = Math.max(z, Math.ceil(Math.min(24, b)));
  }
  return { von: a, bis: Math.max(z, a + 1) };
}

// ---------------------------------------------------------------- Stundenzettel (je Auftrag oder Kunde)

export interface ZettelZeile {
  key: string;
  person: string;
  von: string;
  bis: string | null;
  min: number;
  anfahrt: boolean;
  helfer: boolean;
  block: ZeitBlock;
}

/**
 * Zeilen für den Stundenzettel: Blöcke „beim Kunden“ für den Auftrag (jobId) bzw. den Kunden (kunde), je Person eine
 * Zeile; mitAnfahrt = die Fahrt derselben Person, die direkt (± 2 Min.) vor dem Kundenblock endet, als eigene Zeile.
 * hauptId = zugewiesener Monteur (alle anderen gelten als Helfer).
 */
export function stundenzettel(blocks: ZeitBlock[], wahl: { jobId?: string; kunde?: string }, mitAnfahrt: boolean, hauptId: string | null, now: number): ZettelZeile[] {
  const aktiv = blocks.filter(istAktiv);
  const passt = (b: ZeitBlock) => b.art === 'auftrag' && (wahl.jobId ? b.job_id === wahl.jobId : !!wahl.kunde && b.kunde === wahl.kunde);
  const zeile = (b: ZeitBlock, anfahrt: boolean): ZettelZeile => ({
    key: dayKey(new Date(b.beginn)),
    person: b.user_name || 'Ohne Namen',
    von: b.beginn,
    bis: b.ende,
    min: minutenOf(b, now),
    anfahrt,
    helfer: !!hauptId && !!b.user_id && b.user_id !== hauptId,
    block: b,
  });
  const out: ZettelZeile[] = [];
  const benutzt = new Set<string>();
  for (const b of aktiv.filter(passt).sort(nachBeginn)) {
    if (mitAnfahrt) {
      const s = Date.parse(b.beginn);
      const f = aktiv.find((x) => x.art === 'fahrt' && x.user_id === b.user_id && !!x.ende && Math.abs(Date.parse(x.ende) - s) <= 2 * MIN && !benutzt.has(x.id));
      if (f) {
        benutzt.add(f.id);
        out.push(zeile(f, true));
      }
    }
    out.push(zeile(b, false));
  }
  return out;
}

// ---------------------------------------------------------------- Kennzeichen / Fußnoten

const AENDER_FELDER: { k: 'art' | 'beginn' | 'ende'; label: string }[] = [
  { k: 'art', label: 'Art' },
  { k: 'beginn', label: 'Beginn' },
  { k: 'ende', label: 'Ende' },
];

/** „Ende 17:35 → 18:20“ — was sich an einem Block geändert hat (aus dem Verlauf). */
export function aenderungText(a: Pick<ZeitAenderung, 'vorher' | 'nachher' | 'art'>): string {
  if (a.art === 'gestrichen') return 'gestrichen';
  if (!a.vorher) return 'nachgetragen';
  const wert = (k: 'art' | 'beginn' | 'ende', v: string | undefined) => (!v ? '—' : k === 'art' ? ART_LABEL[v as ZeitArt] ?? v : uhr(v));
  // Vergleich wie angezeigt (Minuten): 17:07:23 → 17:07:00 ist keine sichtbare Änderung
  const teile = AENDER_FELDER.filter((f) => wert(f.k, a.vorher?.[f.k]) !== wert(f.k, a.nachher?.[f.k])).map(
    (f) => `${f.label} ${wert(f.k, a.vorher?.[f.k])} → ${wert(f.k, a.nachher?.[f.k])}`,
  );
  if (a.vorher?.job_id !== a.nachher?.job_id) teile.push('Auftrag geändert');
  return teile.join(', ') || 'geändert';
}

export interface Fussnote {
  nr: number;
  text: string;
}

/**
 * Fußnoten für das Arbeitszeitbuch: je korrigiertem / gestrichenem / nachgereichtem Block eine Nummer mit Text. Korrekturen
 * aus dem Verlauf (alt → neu, wer, wann, Grund); ohne Verlauf aus den Kennzeichen am Block.
 */
export function fussnoten(blocks: ZeitBlock[], verlauf: ZeitAenderung[]): { je: Map<string, number[]>; liste: Fussnote[] } {
  const je = new Map<string, number[]>();
  const liste: Fussnote[] = [];
  const add = (id: string, text: string) => {
    const nr = liste.length + 1;
    liste.push({ nr, text });
    je.set(id, [...(je.get(id) ?? []), nr]);
  };
  for (const b of [...blocks].sort(nachBeginn)) {
    const eigene = verlauf.filter((a) => a.zeit_id === b.id && (a.art === 'korrektur' || a.art === 'gestrichen')).sort((x, y) => x.at.localeCompare(y.at));
    if (eigene.length) {
      for (const a of eigene)
        add(b.id, `${a.art === 'gestrichen' ? 'gestrichen' : 'korrigiert'} am ${datumLang(a.at)} von ${a.actor_name || 'Unbekannt'}${a.actor_rolle === 'dispatcher' ? ' (Büro)' : a.actor_rolle === 'owner' ? ' (Chef)' : ''}: ${aenderungText(a)}${a.grund ? ` — „${a.grund}“` : ''}`);
    } else {
      if (b.korrigiert_am) add(b.id, `korrigiert am ${datumLang(b.korrigiert_am)} von ${b.korrigiert_name || 'Unbekannt'}${b.korrektur_grund ? ` — „${b.korrektur_grund}“` : ''}`);
      if (b.gestrichen_am) add(b.id, `gestrichen am ${datumLang(b.gestrichen_am)} von ${b.gestrichen_name || 'Unbekannt'}${b.gestrichen_grund ? ` — „${b.gestrichen_grund}“` : ''}`);
    }
    if (b.nachgereicht_am) add(b.id, `nachgereicht am ${datumLang(b.nachgereicht_am)} (mehr als 8 Tage nach Beginn übermittelt, Eingang am Server)`);
  }
  return { je, liste };
}

/** Kurzes Kennzeichen eines Blocks für Listen. */
export function kennzeichen(b: ZeitBlock): string[] {
  const k: string[] = [];
  if (b.gestrichen_am) k.push(`gestrichen von ${b.gestrichen_name || 'Unbekannt'}`);
  if (b.korrigiert_am) k.push(`✎ korrigiert von ${b.korrigiert_name || 'Unbekannt'}`);
  if (b.nachgereicht_am) k.push(`⧗ nachgereicht am ${datumLang(b.nachgereicht_am)}`);
  if (b.nachgetragen && !b.korrigiert_am) k.push('selbst nachgetragen');
  return k;
}

/**
 * Alle Abschnitte, aus denen diese Tage bestehen, auch die gestrichenen. Eine Schicht vom Monatsletzten bringt ihre
 * Abschnitte nach Mitternacht mit, die der Schicht davor bleiben draußen: So stimmen Tage, Abschnitte und Fußnoten überein.
 */
export const abschnitteDerTage = (tage: TagZeile[]): ZeitBlock[] => tage.flatMap((t) => [...t.blocks, ...t.gestrichen]);

/** Zeitraum eines Monats [1., 1. des Folgemonats). */
export function monatsZeitraum(anker: Date): { from: Date; to: Date } {
  const from = new Date(anker.getFullYear(), anker.getMonth(), 1);
  return { from, to: new Date(from.getFullYear(), from.getMonth() + 1, 1) };
}

/** Lokales Datum + Uhrzeit (Eingabefelder) → ISO. */
export function isoAus(tag: string, zeit: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || !/^\d{1,2}:\d{2}$/.test(zeit)) return null;
  const d = parseDay(tag);
  const [h, m] = zeit.split(':').map(Number);
  if (h > 23 || m > 59) return null;
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

/** Grund geprüft wie am Server (mind. 3 Zeichen, höchstens 300). */
export const grundOk = (g: string) => g.trim().length >= 3 && g.trim().length <= 300;

/**
 * Beginn und Ende aus dem Korrektur-Formular (Uhrzeiten zum Tag `basisTag`). `alt` = der geöffnete Block, fehlt beim Nachtragen.
 * Ein eingetragenes Ende lässt sich ändern, aber nicht mehr entfernen (25.12.2026, wie in der App). Offen bleiben darf nur eine
 * Zeit, die beim Öffnen noch lief.
 */
export function zeitenAusFormular(
  w: { beginn: string; ende: string; folgetag: boolean },
  basisTag: string,
  alt?: Pick<ZeitBlock, 'beginn' | 'ende'>,
): { fehler: string } | { fehler: null; beginn: string; ende: string | null } {
  if (alt?.ende && !w.ende.trim()) return { fehler: 'Ein Ende, das schon eingetragen war, bleibt Pflicht.' };
  // Unverändert gelassenes Feld behält den gestempelten Wert (mit Sekunden) — sonst zählt es als Änderung (Klicktest 01.12.)
  const beginn = alt && w.beginn.trim() === uhr(alt.beginn) ? alt.beginn : isoAus(basisTag, w.beginn);
  const altFolgetag = !!alt?.ende && dayKey(new Date(alt.ende)) !== dayKey(new Date(alt.beginn));
  const endeAlt = alt?.ende && w.ende.trim() === uhr(alt.ende) && w.folgetag === altFolgetag ? alt.ende : null;
  let ende = endeAlt ?? (w.ende ? isoAus(basisTag, w.ende) : null);
  if (!beginn || (w.ende && !ende)) return { fehler: 'Bitte Beginn und Ende als Uhrzeit eingeben (z. B. 07:30).' };
  if (ende && !endeAlt && w.folgetag) ende = new Date(Date.parse(ende) + 86_400_000).toISOString();
  if (ende && Date.parse(ende) < Date.parse(beginn)) return { fehler: 'Das Ende liegt vor dem Beginn — bei Nachtarbeit „Ende am Folgetag“ ankreuzen.' };
  return { fehler: null, beginn, ende };
}
