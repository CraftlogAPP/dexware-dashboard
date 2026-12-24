// WinterDex — Einsätze, Strecken-Fahrten und Objekte als Excel-Liste (Dashboard). Reine Logik ohne React.
//
// Zweck: ABRECHNEN und AUSWERTEN (Rechnung je Auftraggeber, Bauhof-Stunden, Kontrolle). Kein Nachweis — eine
// Excel-Datei lässt sich beliebig ändern; rechtssicher bleibt das Nachweis-PDF (GPS-Stempel, Wetter, Prüfcode).
// Aufbau jeder Liste:
//   1. gültige Einträge chronologisch — Spalten lassen sich direkt summieren (Stornos stehen NICHT darin)
//   2. Summen je Objekt bzw. Strecke (Rechnungsgrundlage)
//   3. „Storniert“ mit Grund (nur wenn es Stornos gibt) — append-only bleibt nachvollziehbar
//   4. „Info“: Betrieb, Filter, Zeitraum, Stand, Hinweis „kein Nachweis“
// Stunden: je Zeile auf 2 Stellen gerundet, Summen aus den gerundeten Zeilen (Excel-Summe = Summe im Blatt).
// Monatsbericht zum Abrechnen (Kundenwunsch 03.12.2026: Anfahrtspauschale je Objekteinsatz, Streupauschale, Stundensatz
// Hand, Zuschlag Gerät bzw. Fahrzeug):
//   • immer: Einzelliste mit „Dauer (Min.)“ und „Objekteinsatz-Nr.“, „Je Objekt“ mit „Objekteinsätze“ und „davon mit
//     Streuen“ (Regel in objekteinsaetze.ts), Blatt „Je Mitarbeiter“, Hinweis zum Aufrunden auf 5 Minuten im Info-Blatt
//   • nur wenn ein gültiger Einsatz eine Ausführung (Hand / Gerät / Fahrzeug) hat: Spalte „Ausführung“, Stunden je Maßnahme
//     und Std. Hand / Gerät / Fahrzeug / ohne Angabe — dann immer alle (feste Spaltenfolge für eigene Formeln)
//   • nur wenn ein gültiger Einsatz eine Streumenge hat: Blatt „Streumittel“ (Summen je Objekt und Sorte, nur gleiche
//     Einheiten, g/m² nie summiert, nicht lesbare Mengen gezählt, streumenge.ts) und „Streumittel gesamt“ im Info-Blatt
// Die Einzelliste gibt es auch als CSV (operationCsv).

import { betriebsZone } from './nachweisZeit';
import { excelSerial, type XlsxCell, type XlsxSheet, type XlsxValue } from '../lib/xlsx';
import { fmtDateTime } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { GPS_WEAK_M } from './einsatz/gps';
import { quelleListe, weatherLabel } from './labels';
import { excelWetter, herkunftText, quellenTexte, wetterImBericht, wetterKarte, type WetterBeleg, type WetterInfo, type WetterJe } from './wetterBeleg';
import type { RunMeta } from './routes';
import {
  ACTION_LABELS,
  AUSFUEHRUNG_LABELS,
  AUSFUEHRUNGEN,
  ausfuehrungText,
  leseAusfuehrung,
  type Ausfuehrung,
  type Operation,
  type OperationAction,
  type Property,
} from './types';
import { OBJEKTEINSATZ_REGEL, objekteinsaetze, objekteinsatzZahlen } from './objekteinsaetze';
import { STREUMITTEL, streumittelName } from './streumittel';
import { istLeer, streuGesamt, streuHinweis, streuKurz, streuSummen } from './streumenge';
import { sheetToCsv } from '../lib/csv';
import { $t, $gebiet, $modulText } from '../i18n/index.ts';
import { laengeWert, STREU_EINHEIT_US, usMasse, usStreuWert } from '../lib/masse.ts';
import { streuMengeText } from './streuUS';
import '../i18n/de/wd.ts';

export const EXPORT_TZ = 'Europe/Berlin';

/** Zone der Listen: DE/AT/CH und ohne Land wie bisher Europe/Berlin; sonst die des Betriebs (wie die Nachweise, ggf. UTC). */
export function exportZone(org: { land?: string | null; zeitzone?: unknown } | null | undefined): string {
  const land = org?.land;
  return !land || land === 'DE' || land === 'AT' || land === 'CH' ? EXPORT_TZ : betriebsZone(org);
}

/** Zeit-Hinweis im Info-Blatt: DE/AT/CH der bisherige Satz; sonst die Zone des Betriebs (UTC ausgewiesen) + Dauer-Satz. */
function zeitHinweis(bisher: string, dauer: string, zone: string): string {
  if (zone === EXPORT_TZ) return bisher;
  return [zone === 'UTC' ? $t('wd.exportLists.alleZeitenInUtc') : $t('wd.exportLists.alleZeitenInOrtszeit', { zone }), dauer].join(' ');
}
const $DAUER_NOTE = () => $t('wd.exportLists.dauerEndeBeginnIn');
let DAUER_NOTE = $DAUER_NOTE();
$modulText(() => (DAUER_NOTE = $DAUER_NOTE()));
const $OP_DAUER_NOTE = () => $t('wd.exportLists.dauerEndeBeginnIn2');
let OP_DAUER_NOTE = $OP_DAUER_NOTE();
$modulText(() => (OP_DAUER_NOTE = $OP_DAUER_NOTE()));

const $EXPORT_NOTE = () => $t('wd.exportLists.arbeitslisteZumAbrechnenUnd');
export let EXPORT_NOTE = $EXPORT_NOTE();
$modulText(() => (EXPORT_NOTE = $EXPORT_NOTE()));

const $TIME_NOTE = () => $t('wd.exportLists.alleZeitenInOrtszeit2');
let TIME_NOTE = $TIME_NOTE();
$modulText(() => (TIME_NOTE = $TIME_NOTE()));

export interface ExportPeriod {
  /** yyyy-mm-dd aus dem Filter (lokale Kalendertage) */
  from: string;
  to: string;
}

/** „01.11.2026 – 22.11.2026“ — Kalendertage ohne Zeitzonen-Verschiebung. */
export function periodLabel(p: ExportPeriod): string {
  const d = (s: string) => s.split('-').reverse().join('.');
  return `${d(p.from)} – ${d(p.to)}`;
}

/** Stunden zwischen zwei Zeitpunkten, 2 Stellen; ohne Ende oder unplausibel (Ende vor Beginn) = leer. */
export function hoursBetween(start: string, end: string | null | undefined): number | null {
  if (!end) return null;
  const ms = Date.parse(end) - Date.parse(start);
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.round((ms / 36e5) * 100) / 100;
}

/** Blattnamen — in der Sprache der Liste (der Info-Text nennt Blätter beim Namen); Excel kürzt/entschärft sie (sheetNames) */
const BLATT = {
  get info() { return $t('wd.exportLists.info'); },
  get einsaetze() { return $t('wd.exportLists.einsaetze'); },
  get jeObjekt() { return $t('wd.exportLists.jeObjekt'); },
  get jeMitarbeiter() { return $t('wd.exportLists.jeMitarbeiter'); },
  get streumittel() { return $t('wd.exportLists.streumittel'); },
  get storniert() { return $t('wd.exportLists.storniert'); },
  get fahrten() { return $t('wd.exportLists.fahrten'); },
  get jeStrecke() { return $t('wd.exportLists.jeStrecke'); },
  get objekte() { return $t('wd.exportLists.objekte'); },
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Dauer in ganzen Minuten (gerundet); ohne Ende oder unplausibel = leer. */
export function minutesBetween(start: string, end: string | null | undefined): number | null {
  if (!end) return null;
  const ms = Date.parse(end) - Date.parse(start);
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.round(ms / 60000);
}

/** Ende als Uhrzeit — an einem anderen Kalendertag mit Datum (sonst wäre „00:20“ mehrdeutig). */
function endCell(start: string, end: string | null | undefined, zone: string = EXPORT_TZ): XlsxValue | XlsxCell {
  if (!end) return null;
  return excelSerial(start, zone, true) === excelSerial(end, zone, true) ? end : { v: end, kind: 'datetime' };
}

function gpsCell(op: Operation): string {
  if (op.gps_mocked || op.end_mocked) return $t('wd.exportLists.fakeGpsGemeldet');
  if (op.lat == null || op.lng == null) return op.nachgetragen ? $t('wd.exportLists.neinNachgetragen') : 'nein';
  if (op.gps_accuracy_m != null && op.gps_accuracy_m > GPS_WEAK_M) return $t('wd.exportLists.ungenauM', { round: laengeWert(Math.round(op.gps_accuracy_m)) });
  return 'ja';
}

const proofCode = (hash: string | null | undefined) => (hash ? hash.slice(0, 12) : null);

// Wetterverlauf (Bauplan P3): zwei Spalten, aber nur wenn für mindestens einen Eintrag ein Stand außer „aus“/„nur_pro“
// geladen wurde (Free bekommt die Liste genau wie bisher)
const hatWetter = (w: Map<string, WetterInfo> | null | undefined, xs: Array<{ id: string }>) => !!w && xs.some((x) => wetterImBericht(w.get(x.id)));
const WETTER_SPALTEN = (an: boolean) => (an ? [{ header: $t('wd.exportLists.wetterKurzsatz'), width: 48 }, { header: $t('wd.exportLists.wetterPruefcode') }] : []);
/** Info-Blatt: Herkunft nach den enthaltenen Stufen (Analyse 15 Min. / Stundenwerte nachträglich), Quellen nur der enthaltenen Belege */
function wetterInfo(ladung: WetterJe | undefined, xs: Array<{ id: string }>): [string, XlsxValue][] {
  if (ladung === 'fehler') return [[$t('wd.exportLists.wetterverlauf'), $t('wd.wetterBeleg.nichtGeladenImBericht')]];
  const w = wetterKarte(ladung);
  if (!hatWetter(w, xs)) return [];
  const belege = xs.map((x) => w?.get(x.id)?.beleg).filter((b): b is WetterBeleg => !!b);
  const q = quellenTexte(belege);
  const herkunft = belege.length ? ` ${herkunftText(belege)}` : '';
  return [[$t('wd.exportLists.wetterverlauf'), $t('wd.exportLists.kurzsatzAusDemVersiegelten', { herkunft })], ...q.map((t, i): [string, XlsxValue] => [i === 0 ? $t('wd.exportLists.wetterdaten') : '', t])];
}
/** Zeile „Wetter“ mit der Quelle der Momentwerte; im Ausland ohne Werte keine Zeile (labels.ts quelleListe) */
function quellZeile(ws: readonly unknown[], land: string | null | undefined): [string, XlsxValue][] {
  const q = quelleListe(ws, land);
  return q ? [[$t('wd.exportLists.wetter'), q]] : [];
}
const byStart = <T extends { started_at: string; id: string }>(a: T, b: T) =>
  a.started_at < b.started_at ? -1 : a.started_at > b.started_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const cmpText = (a: string, b: string) => a.localeCompare(b, $gebiet('de'), { sensitivity: 'base', numeric: true });

function infoSheet(title: string, lines: [string, XlsxValue | XlsxCell][]): XlsxSheet {
  return {
    name: BLATT.info,
    table: false,
    landscape: false,
    columns: [{ header: '', width: 24 }, { header: '', width: 90 }],
    rows: [[{ v: title, bold: true }], [], ...lines.map(([k, v]) => (k ? [{ v: k, bold: true }, v] : []))],
  };
}

const created = () => fmtDateTime(new Date().toISOString());

// ---------------------------------------------------------------------------- Einsätze

export interface OperationExportInput {
  org: Org;
  properties: Property[];
  /** alle Einsätze im Zeitraum (inkl. Stornos), beliebige Reihenfolge */
  ops: Operation[];
  period: ExportPeriod;
  /** gewähltes Objekt (null = alle) */
  propertyId: string | null;
  /** Wetterverlauf je Einsatz (wetter_beleg) — mit Daten kommen die Spalten „Wetter (Kurzsatz)“, „Wetter-Prüfcode“ dazu; 'fehler' steht im Info-Blatt */
  wetter?: WetterJe;
}

export function operationSheets(input: OperationExportInput): XlsxSheet[] {
  const props = new Map(input.properties.map((p) => [p.id, p]));
  const ops = [...input.ops].sort(byStart);
  const valid = ops.filter((o) => !o.canceled);
  const canceled = ops.filter((o) => o.canceled);
  const gone = $t('wd.exportLists.objektNichtMehrVorhanden');
  const wetterJe = wetterKarte(input.wetter);
  const mitWetter = hatWetter(wetterJe, valid);
  // Ausführung (Hand/Gerät/Fahrzeug) nur, wenn im Zeitraum mindestens ein gültiger Einsatz eine Angabe hat (sonst Liste
  // ohne diese Spalten). Mit Angaben IMMER dieselben Spalten (alle Maßnahmen, alle Ausführungen, ohne Angabe) — wer mit
  // Formeln weiterrechnet, braucht jeden Monat dieselbe Spaltenfolge.
  const mitAusf = valid.some((o) => leseAusfuehrung(o.ausfuehrung));
  // Objekteinsätze (objekteinsaetze.ts): Nummer je Einsatz + Zahlen je Objekt
  const oe = objekteinsaetze(valid);
  const oeZahlen = objekteinsatzZahlen(oe.gruppen);

  const rows = valid.map((op) => {
    const p = props.get(op.property_id);
    return [
      op.started_at,
      op.started_at,
      endCell(op.started_at, op.ended_at, exportZone(input.org)),
      hoursBetween(op.started_at, op.ended_at),
      minutesBetween(op.started_at, op.ended_at),
      p?.name ?? gone,
      p?.address ?? null,
      p?.customer_name ?? null,
      oe.nrVon.get(op.id) ?? null,
      ACTION_LABELS[op.action] ?? op.action,
      ...(mitAusf ? [ausfuehrungText(op.ausfuehrung) || null] : []),
      op.grit_material == null ? op.grit_material : streumittelName(op.grit_material),
      streuMengeText(op.grit_amount),
      op.performer_name,
      op.weather ? weatherLabel(op.weather) : null,
      gpsCell(op),
      op.notes,
      proofCode(op.entry_hash),
      ...(mitWetter ? excelWetter(wetterJe?.get(op.id), 'operation') : []),
    ];
  });

  // Je Objekt: Rechnungsgrundlage. Ohne Objekt-Filter auch aktive Objekte ohne Einsatz (Kontrolle „wo waren wir nicht“).
  interface Sum {
    id: string;
    count: number;
    by: Record<OperationAction, number>;
    hours: number;
    /** Stunden je Maßnahme und je Ausführung (aus den gerundeten Zeilen) */
    hoursBy: Record<OperationAction, number>;
    hoursAusf: AusfStunden;
    noEnd: number;
    first: string | null;
    last: string | null;
    canceled: number;
  }
  const sums = new Map<string, Sum>();
  const sumOf = (id: string) => {
    let s = sums.get(id);
    if (!s) {
      s = {
        id,
        count: 0,
        by: { cleared: 0, gritted: 0, cleared_gritted: 0, checked_no_action: 0 },
        hours: 0,
        hoursBy: { cleared: 0, gritted: 0, cleared_gritted: 0, checked_no_action: 0 },
        hoursAusf: ausfStundenLeer(),
        noEnd: 0,
        first: null,
        last: null,
        canceled: 0,
      };
      sums.set(id, s);
    }
    return s;
  };
  if (!input.propertyId) {
    for (const p of input.properties) if (p.active) sumOf(p.id);
  } else if (props.has(input.propertyId)) {
    sumOf(input.propertyId);
  }
  for (const op of valid) {
    const s = sumOf(op.property_id);
    s.count++;
    if (op.action in s.by) s.by[op.action]++;
    const h = hoursBetween(op.started_at, op.ended_at);
    if (h === null) s.noEnd++;
    else {
      s.hours = round2(s.hours + h);
      if (op.action in s.hoursBy) s.hoursBy[op.action] = round2(s.hoursBy[op.action] + h);
      ausfStundenPlus(s.hoursAusf, op.ausfuehrung, h);
    }
    s.first ??= op.started_at;
    s.last = op.started_at;
  }
  for (const op of canceled) sumOf(op.property_id).canceled++;
  const sumSorted = [...sums.values()]
    .map((s) => ({ s, p: props.get(s.id) }))
    .sort(
      (a, b) =>
        // Auftraggeber zusammen (ohne Auftraggeber zuletzt), darin nach Objekt
        Number(!a.p?.customer_name) - Number(!b.p?.customer_name) ||
        cmpText(a.p?.customer_name ?? '', b.p?.customer_name ?? '') ||
        cmpText(a.p?.name ?? gone, b.p?.name ?? gone),
    );
  const sumRows = sumSorted.map(({ s, p }) => [
    p?.name ?? gone,
    p?.address ?? null,
    p?.customer_name ?? null,
    s.count,
    oeZahlen.get(s.id)?.anzahl ?? 0,
    oeZahlen.get(s.id)?.mitStreuen ?? 0,
    s.by.cleared,
    s.by.gritted,
    s.by.cleared_gritted,
    s.by.checked_no_action,
    s.hours,
    ...(mitAusf ? [...ALLE_MASSNAHMEN.map((a) => s.hoursBy[a]), ...ausfStundenZeile(s.hoursAusf)] : []),
    s.noEnd,
    s.first,
    s.last,
    s.canceled,
  ]);

  // Je Mitarbeiter („Durchgeführt von“): Einsätze, Objekte, Stunden — kein Lohn, keine Bewertung
  const jeMa = new Map<string, { name: string; count: number; objekte: Set<string>; hours: number; hoursAusf: AusfStunden; noEnd: number }>();
  for (const op of valid) {
    const name = (op.performer_name ?? '').trim() || OHNE_NAMEN;
    let m = jeMa.get(name);
    if (!m) jeMa.set(name, (m = { name, count: 0, objekte: new Set(), hours: 0, hoursAusf: ausfStundenLeer(), noEnd: 0 }));
    m.count++;
    m.objekte.add(op.property_id);
    const h = hoursBetween(op.started_at, op.ended_at);
    if (h === null) m.noEnd++;
    else {
      m.hours = round2(m.hours + h);
      ausfStundenPlus(m.hoursAusf, op.ausfuehrung, h);
    }
  }
  const maRows = [...jeMa.values()]
    .sort((a, b) => Number(a.name === OHNE_NAMEN) - Number(b.name === OHNE_NAMEN) || cmpText(a.name, b.name))
    .map((m) => [m.name, m.count, m.objekte.size, m.hours, ...(mitAusf ? ausfStundenZeile(m.hoursAusf) : []), m.noEnd]);

  const totalHours = round2(valid.reduce((a, o) => a + (hoursBetween(o.started_at, o.ended_at) ?? 0), 0));
  const totalAusf = ausfStundenLeer();
  for (const o of valid) {
    const h = hoursBetween(o.started_at, o.ended_at);
    if (h !== null) ausfStundenPlus(totalAusf, o.ausfuehrung, h);
  }

  // Streumittel je Objekt und Sorte (Stornos nie) — Objekte in derselben Reihenfolge wie „Je Objekt“
  // Blatt „Streumittel“ nur, wenn im Zeitraum mindestens ein gültiger Einsatz eine Streumenge hat
  const mitStreu = valid.some((o) => !istLeer(o.grit_amount));
  const streu = mitStreu ? streuSummen(valid, sumSorted.map(({ s }) => s.id), STREUMITTEL) : [];
  const streuAlle = streuGesamt(streu, STREUMITTEL);

  const sheets: XlsxSheet[] = [
    {
      name: BLATT.einsaetze,
      columns: [
        { header: $t('wd.exportLists.datum'), kind: 'date' },
        { header: $t('wd.exportLists.beginn'), kind: 'time' },
        { header: $t('wd.exportLists.ende'), kind: 'time' },
        { header: $t('wd.exportLists.dauerStd'), kind: 'dec2' },
        { header: $t('wd.exportLists.dauerMin'), kind: 'int' },
        { header: $t('wd.exportLists.objekt') },
        { header: $t('wd.exportLists.adresse') },
        { header: $t('wd.exportLists.auftraggeber') },
        { header: $t('wd.exportLists.objekteinsatzNr'), kind: 'int' },
        { header: $t('wd.exportLists.massnahme') },
        ...(mitAusf ? [{ header: $t('wd.exportLists.ausfuehrung') }] : []),
        { header: $t('wd.exportLists.streumittel') },
        { header: $t('wd.exportLists.streumenge') },
        { header: $t('wd.exportLists.durchgefuehrtVon') },
        { header: $t('wd.exportLists.wetterArchiviert') },
        { header: 'GPS-Stempel' },
        { header: $t('wd.exportLists.notiz') },
        { header: $t('wd.exportLists.pruefcode') },
        ...WETTER_SPALTEN(mitWetter),
      ],
      rows,
    },
    {
      name: BLATT.jeObjekt,
      columns: [
        { header: $t('wd.exportLists.objekt') },
        { header: $t('wd.exportLists.adresse') },
        { header: $t('wd.exportLists.auftraggeber') },
        { header: $t('wd.exportLists.einsaetze'), kind: 'int' },
        { header: $t('wd.exportLists.objekteinsaetze'), kind: 'int' },
        { header: $t('wd.exportLists.davonMitStreuen'), kind: 'int' },
        { header: $t('wd.exportLists.geraeumt'), kind: 'int' },
        { header: $t('wd.exportLists.gestreut'), kind: 'int' },
        { header: $t('wd.exportLists.geraeumtGestreut'), kind: 'int' },
        { header: $t('wd.exportLists.kontrolliertKeineMassnahme'), kind: 'int' },
        { header: $t('wd.exportLists.stunden'), kind: 'dec2' },
        ...(mitAusf ? [...ALLE_MASSNAHMEN.map((a) => ({ header: STD_TITEL[a], kind: 'dec2' as const })), ...AUSF_SPALTEN] : []),
        { header: $t('wd.exportLists.ohneEndeOhneStunden'), kind: 'int' },
        { header: $t('wd.exportLists.ersterEinsatz'), kind: 'datetime' },
        { header: $t('wd.exportLists.letzterEinsatz'), kind: 'datetime' },
        { header: $t('wd.exportLists.storniert'), kind: 'int' },
      ],
      rows: sumRows,
    },
  ];
  if (valid.length) {
    sheets.push({
      name: BLATT.jeMitarbeiter,
      columns: [
        { header: $t('wd.exportLists.durchgefuehrtVon') },
        { header: $t('wd.exportLists.einsaetze'), kind: 'int' },
        { header: $t('wd.exportLists.objekteAnzahl'), kind: 'int' },
        { header: $t('wd.exportLists.stunden'), kind: 'dec2' },
        ...(mitAusf ? AUSF_SPALTEN : []),
        { header: $t('wd.exportLists.ohneEndeOhneStunden'), kind: 'int' },
      ],
      rows: maRows,
    });
  }
  if (mitStreu && streu.length) {
    sheets.push({
      name: BLATT.streumittel,
      columns: [
        { header: $t('wd.exportLists.objekt') },
        { header: $t('wd.exportLists.adresse') },
        { header: $t('wd.exportLists.auftraggeber') },
        { header: $t('wd.exportLists.streumittel') },
        { header: $t('wd.exportLists.menge'), kind: 'num' },
        { header: $t('wd.exportLists.einheit') },
        { header: $t('wd.exportLists.einsaetze'), kind: 'int' },
        { header: $t('wd.exportLists.hinweis'), width: 60 },
      ],
      rows: streu.map((s) => {
        const p = props.get(s.propertyId);
        return [
          p?.name ?? gone,
          p?.address ?? null,
          p?.customer_name ?? null,
          streumittelName(s.material),
          s.menge !== null && usMasse() && (s.art === 'kg' || s.art === 'l') ? usStreuWert(s.menge, s.art) : s.menge,
          usMasse() && (s.art === 'kg' || s.art === 'l' || s.art === 'g/m²') ? STREU_EINHEIT_US[s.art] : s.art === 'kg' ? 'kg' : s.art === 'l' ? $t('wd.exportLists.liter') : s.art === 'g/m²' ? 'g/m²' : null,
          s.einsaetze,
          streuHinweis(s) || null,
        ];
      }),
    });
  }
  if (canceled.length) {
    sheets.push({
      name: BLATT.storniert,
      columns: [
        { header: $t('wd.exportLists.datum'), kind: 'date' },
        { header: $t('wd.exportLists.beginn'), kind: 'time' },
        { header: $t('wd.exportLists.objekt') },
        { header: $t('wd.exportLists.massnahme') },
        { header: $t('wd.exportLists.durchgefuehrtVon') },
        { header: $t('wd.exportLists.storniertAm'), kind: 'datetime' },
        { header: $t('wd.exportLists.stornoGrund') },
        { header: $t('wd.exportLists.pruefcode') },
      ],
      rows: canceled.map((op) => [
        op.started_at,
        op.started_at,
        props.get(op.property_id)?.name ?? gone,
        ACTION_LABELS[op.action] ?? op.action,
        op.performer_name,
        op.canceled_at,
        op.cancel_reason,
        proofCode(op.entry_hash),
      ]),
    });
  }
  const oeAlle = oe.gruppen.length;
  const oeStreu = oe.gruppen.filter((g) => g.mitStreuen).length;
  sheets.push(
    infoSheet($t('wd.exportLists.winterdexEinsatzliste'), [
      [$t('wd.exportLists.betrieb'), input.org.name],
      [$t('wd.exportLists.objekt'), input.propertyId ? (props.get(input.propertyId)?.name ?? gone) : $t('wd.exportLists.alleObjekte')],
      [$t('wd.exportLists.zeitraum'), periodLabel(input.period)],
      [$t('wd.exportLists.erstellt'), created()],
      [$t('wd.exportLists.einsaetze'), { v: valid.length, kind: 'int' }],
      [$t('wd.exportLists.objekteinsaetze'), { v: oeAlle, kind: 'int' }],
      [$t('wd.exportLists.davonMitStreuen'), { v: oeStreu, kind: 'int' }],
      [$t('wd.exportLists.stundenGesamt'), { v: totalHours, kind: 'dec2' }],
      ...(mitAusf
        ? AUSF_REIHE.map((a): [string, XlsxCell] => [$t('wd.exportLists.stunden2', { w: AUSF_TITEL[a] }), { v: totalAusf[a], kind: 'dec2' }])
        : []),
      [$t('wd.exportLists.storniert'), canceled.length ? $t('wd.exportLists.eigenesBlattStorniertNicht', { length: canceled.length }) : 'keine'],
      ...streuAlle.map((s, i): [string, XlsxValue] => [i === 0 ? $t('wd.exportLists.streumittelGesamt') : ' ', `${streumittelName(s.material)}: ${streuKurz(s)}`]),
      ['', null],
      [$t('wd.exportLists.hinweis'), EXPORT_NOTE],
      [$t('wd.exportLists.zeiten'), zeitHinweis(OP_TIME_NOTE, OP_DAUER_NOTE, exportZone(input.org))],
      [$t('wd.exportLists.aufrunden'), AUFRUNDEN_NOTE],
      [$t('wd.exportLists.objekteinsatz'), OBJEKTEINSATZ_REGEL],
      ...(mitAusf ? ([[$t('wd.exportLists.ausfuehrung'), AUSF_NOTE]] as [string, XlsxValue][]) : []),
      ...(streu.length ? ([[$t('wd.exportLists.streumittel'), STREU_NOTE]] as [string, XlsxValue][]) : []),
      ...quellZeile(ops.map((o) => o.weather), input.org.land),
      ...wetterInfo(input.wetter, valid),
    ]),
  );
  return sheets;
}

// Stunden je Maßnahme und je Ausführung (Hand / Gerät / Fahrzeug / ohne Angabe) — gleiche Spalten in „Je Objekt“ und
// „Je Mitarbeiter“, Summen aus den gerundeten Zeilen; zusammen ergeben sie immer die Stunden der Zeile.
const ALLE_MASSNAHMEN: OperationAction[] = ['cleared', 'gritted', 'cleared_gritted', 'checked_no_action'];
const STD_TITEL: Record<OperationAction, string> = {
  get cleared() { return $t('wd.exportLists.stdGeraeumt'); },
  get gritted() { return $t('wd.exportLists.stdGestreut'); },
  get cleared_gritted() { return $t('wd.exportLists.stdGeraeumtGestreut'); },
  get checked_no_action() { return $t('wd.exportLists.stdKontrolliert'); },
};
type AusfSchluessel = Ausfuehrung | 'ohne';
type AusfStunden = Record<AusfSchluessel, number>;
const AUSF_REIHE: AusfSchluessel[] = [...AUSFUEHRUNGEN, 'ohne'];
const AUSF_TITEL: Record<AusfSchluessel, string> = { ...AUSFUEHRUNG_LABELS, get ohne() { return $t('wd.exportLists.ohneAngabe'); } };
const AUSF_SPALTEN = AUSF_REIHE.map((a) => ({ header: $t('wd.exportLists.std', { w: AUSF_TITEL[a] }), kind: 'dec2' as const }));
const ausfStundenLeer = (): AusfStunden => ({ hand: 0, geraet: 0, fahrzeug: 0, ohne: 0 });
function ausfStundenPlus(s: AusfStunden, ausf: unknown, h: number): void {
  const k: AusfSchluessel = leseAusfuehrung(ausf) ?? 'ohne';
  s[k] = round2(s[k] + h);
}
const ausfStundenZeile = (s: AusfStunden) => AUSF_REIHE.map((a) => s[a]);
const $OHNE_NAMEN = () => $t('wd.exportLists.ohneNamen');
let OHNE_NAMEN = $OHNE_NAMEN();
$modulText(() => (OHNE_NAMEN = $OHNE_NAMEN()));

const $AUSF_NOTE = () => $t('wd.exportLists.stundenHandGeraetFahrzeug');
let AUSF_NOTE = $AUSF_NOTE();
$modulText(() => (AUSF_NOTE = $AUSF_NOTE()));
const $OP_TIME_NOTE = () => $t('wd.exportLists.alleZeitenInOrtszeit3');
let OP_TIME_NOTE = $OP_TIME_NOTE();
$modulText(() => (OP_TIME_NOTE = $OP_TIME_NOTE()));
const $AUFRUNDEN_NOTE = () => $t('wd.exportLists.aufrundenAufAngefangene5');
let AUFRUNDEN_NOTE = $AUFRUNDEN_NOTE();
$modulText(() => (AUFRUNDEN_NOTE = $AUFRUNDEN_NOTE()));
const $STREU_NOTE = () => $t('wd.exportLists.blattStreumittelMengenJe');
let STREU_NOTE = $STREU_NOTE();
$modulText(() => (STREU_NOTE = $STREU_NOTE()));

/**
 * Einzelliste (Blatt „Einsätze“) als CSV: Semikolon, UTF-8 mit BOM, Dezimalkomma, Datum TT.MM.JJJJ, Zeiten in Ortszeit
 * (EXPORT_TZ) — gleiche Zeilen und Spalten wie in Excel, Stornos nicht enthalten.
 */
export function operationCsv(input: OperationExportInput): string {
  return sheetToCsv(operationSheets(input)[0], { timeZone: exportZone(input.org) });
}

// ---------------------------------------------------------------------------- Strecken-Fahrten

export interface RunExportInput {
  org: Org;
  /** alle Fahrten im Zeitraum (inkl. Stornos), beliebige Reihenfolge */
  runs: RunMeta[];
  period: ExportPeriod;
  /** Beschreibung des Filters, z. B. „Alle Fahrten“ oder der Streckenname */
  filterLabel: string;
  /** Wetterverlauf je Fahrt (wetter_beleg) — mit Daten zwei Spalten mehr; 'fehler' steht im Info-Blatt */
  wetter?: WetterJe;
}

const $FREE_RUN = () => $t('wd.exportLists.freieFahrtOhneVorlage');
let FREE_RUN = $FREE_RUN();
$modulText(() => (FREE_RUN = $FREE_RUN()));
const km = (m: number | null | undefined) => (m == null || !Number.isFinite(m) ? null : Math.round(m / 10) / 100);

function runFlags(r: RunMeta): string | null {
  const f: string[] = [];
  if (r.gps_mocked) f.push($t('wd.exportLists.fakeGpsGemeldet'));
  if (r.gaps?.length) f.push($t('wd.exportLists.aufzeichnungUnterbrochen', { length: r.gaps.length }));
  if (r.nachgetragen) f.push($t('wd.exportLists.nachgemeldetOhneFahrtpunkte'));
  return f.length ? f.join(', ') : null;
}

export function runSheets(input: RunExportInput): XlsxSheet[] {
  const runs = [...input.runs].sort(byStart);
  const valid = runs.filter((r) => !r.canceled);
  const canceled = runs.filter((r) => r.canceled);
  const routeName = (r: RunMeta) => r.route_name ?? FREE_RUN;
  const wetterJe = wetterKarte(input.wetter);
  const mitWetter = hatWetter(wetterJe, valid);

  const rows = valid.map((r) => [
    r.started_at,
    r.started_at,
    endCell(r.started_at, r.ended_at, exportZone(input.org)),
    hoursBetween(r.started_at, r.ended_at),
    routeName(r),
    km(r.track_length_m),
    r.coverage_pct,
    r.missed_m == null ? null : Math.round(r.missed_m),
    ACTION_LABELS[r.action] ?? r.action,
    r.grit_material == null ? r.grit_material : streumittelName(r.grit_material),
    streuMengeText(r.grit_amount),
    r.performer_name,
    r.weather ? weatherLabel(r.weather) : null,
    runFlags(r),
    r.notes,
    proofCode(r.entry_hash),
    ...(mitWetter ? excelWetter(wetterJe?.get(r.id), 'run') : []),
  ]);

  interface Sum {
    name: string;
    count: number;
    km: number;
    hours: number;
    cov: number[];
    under95: number;
    first: string | null;
    last: string | null;
    canceled: number;
  }
  const sums = new Map<string, Sum>();
  const keyOf = (r: RunMeta) => r.route_id ?? `name:${routeName(r)}`;
  const sumOf = (r: RunMeta) => {
    const k = keyOf(r);
    let s = sums.get(k);
    if (!s) {
      s = { name: routeName(r), count: 0, km: 0, hours: 0, cov: [], under95: 0, first: null, last: null, canceled: 0 };
      sums.set(k, s);
    }
    return s;
  };
  for (const r of valid) {
    const s = sumOf(r);
    s.count++;
    s.km = round2(s.km + (km(r.track_length_m) ?? 0));
    s.hours = round2(s.hours + (hoursBetween(r.started_at, r.ended_at) ?? 0));
    if (r.coverage_pct != null) {
      s.cov.push(r.coverage_pct);
      if (r.coverage_pct < 95) s.under95++;
    }
    s.first ??= r.started_at;
    s.last = r.started_at;
  }
  for (const r of canceled) sumOf(r).canceled++;
  const sumRows = [...sums.values()]
    .sort((a, b) => Number(a.name === FREE_RUN) - Number(b.name === FREE_RUN) || cmpText(a.name, b.name))
    .map((s) => [
      s.name,
      s.count,
      s.km,
      s.hours,
      s.cov.length ? Math.round((s.cov.reduce((a, c) => a + c, 0) / s.cov.length) * 10) / 10 : null,
      s.cov.length ? s.under95 : null,
      s.first,
      s.last,
      s.canceled,
    ]);

  const sheets: XlsxSheet[] = [
    {
      name: BLATT.fahrten,
      columns: [
        { header: $t('wd.exportLists.datum'), kind: 'date' },
        { header: $t('wd.exportLists.beginn'), kind: 'time' },
        { header: $t('wd.exportLists.ende'), kind: 'time' },
        { header: $t('wd.exportLists.dauerStd'), kind: 'dec2' },
        { header: $t('wd.exportLists.strecke') },
        { header: $t('wd.exportLists.gefahrenKm'), kind: 'dec2' },
        { header: $t('wd.exportLists.abdeckung'), kind: 'dec1' },
        { header: $t('wd.exportLists.nichtBefahrenM'), kind: 'int' },
        { header: $t('wd.exportLists.massnahme') },
        { header: $t('wd.exportLists.streumittel') },
        { header: $t('wd.exportLists.streumenge') },
        { header: $t('wd.exportLists.durchgefuehrtVon') },
        { header: $t('wd.exportLists.wetterArchiviert') },
        { header: $t('wd.exportLists.auffaelligkeiten') },
        { header: $t('wd.exportLists.notiz') },
        { header: $t('wd.exportLists.pruefcode') },
        ...WETTER_SPALTEN(mitWetter),
      ],
      rows,
    },
    {
      name: BLATT.jeStrecke,
      columns: [
        { header: $t('wd.exportLists.strecke') },
        { header: $t('wd.exportLists.fahrten'), kind: 'int' },
        { header: $t('wd.exportLists.kilometer'), kind: 'dec2' },
        { header: $t('wd.exportLists.stunden'), kind: 'dec2' },
        { header: $t('wd.exportLists.abdeckung2'), kind: 'dec1' },
        { header: $t('wd.exportLists.unter95Abgedeckt'), kind: 'int' },
        { header: $t('wd.exportLists.ersteFahrt'), kind: 'datetime' },
        { header: $t('wd.exportLists.letzteFahrt'), kind: 'datetime' },
        { header: $t('wd.exportLists.storniert'), kind: 'int' },
      ],
      rows: sumRows,
    },
  ];
  if (canceled.length) {
    sheets.push({
      name: BLATT.storniert,
      columns: [
        { header: $t('wd.exportLists.datum'), kind: 'date' },
        { header: $t('wd.exportLists.beginn'), kind: 'time' },
        { header: $t('wd.exportLists.strecke') },
        { header: $t('wd.exportLists.durchgefuehrtVon') },
        { header: $t('wd.exportLists.storniertAm'), kind: 'datetime' },
        { header: $t('wd.exportLists.stornoGrund') },
        { header: $t('wd.exportLists.pruefcode') },
      ],
      rows: canceled.map((r) => [r.started_at, r.started_at, routeName(r), r.performer_name, r.canceled_at, r.cancel_reason, proofCode(r.entry_hash)]),
    });
  }
  const totalKm = round2(valid.reduce((a, r) => a + (km(r.track_length_m) ?? 0), 0));
  const totalHours = round2(valid.reduce((a, r) => a + (hoursBetween(r.started_at, r.ended_at) ?? 0), 0));
  sheets.push(
    infoSheet($t('wd.exportLists.winterdexFahrtenlisteStrecken'), [
      [$t('wd.exportLists.betrieb'), input.org.name],
      [$t('wd.exportLists.auswahl'), input.filterLabel],
      [$t('wd.exportLists.zeitraum'), periodLabel(input.period)],
      [$t('wd.exportLists.erstellt'), created()],
      [$t('wd.exportLists.fahrten'), { v: valid.length, kind: 'int' }],
      [$t('wd.exportLists.kilometerGesamt'), { v: totalKm, kind: 'dec2' }],
      [$t('wd.exportLists.stundenGesamt'), { v: totalHours, kind: 'dec2' }],
      [$t('wd.exportLists.storniert'), canceled.length ? $t('wd.exportLists.eigenesBlattStorniertNicht', { length: canceled.length }) : 'keine'],
      ['', null],
      [$t('wd.exportLists.hinweis'), EXPORT_NOTE],
      [$t('wd.exportLists.zeiten'), zeitHinweis(TIME_NOTE, DAUER_NOTE, exportZone(input.org))],
      [$t('wd.exportLists.abdeckung3'), $t('wd.exportLists.vomServerBeimEingang')],
      ...quellZeile(runs.map((r) => r.weather), input.org.land),
      ...wetterInfo(input.wetter, valid),
    ]),
  );
  return sheets;
}

// ---------------------------------------------------------------------------- Objekte

/**
 * Objektliste — Spalten so benannt, dass „Objekte importieren“ sie wieder erkennt.
 * Beim erneuten Import werden vorhandene Objekte (gleicher Name + Adresse) übersprungen, nur neue Zeilen angelegt.
 */
export function propertySheets(org: Org, properties: Property[]): XlsxSheet[] {
  const list = [...properties].sort((a, b) => Number(b.active) - Number(a.active) || cmpText(a.name, b.name));
  return [
    {
      name: BLATT.objekte,
      columns: [
        { header: $t('wd.exportLists.name') },
        { header: $t('wd.exportLists.adresse') },
        { header: $t('wd.exportLists.auftraggeber') },
        { header: $t('wd.exportLists.kontakt') },
        { header: $t('wd.exportLists.flaechen') },
        { header: $t('wd.exportLists.notizen') },
        { header: $t('wd.exportLists.pflichtzeitenMoFr') },
        { header: $t('wd.exportLists.pflichtzeitenSa') },
        { header: $t('wd.exportLists.pflichtzeitenSoFeiertag') },
        { header: $t('wd.exportLists.status') },
        { header: $t('wd.exportLists.breitengrad'), width: 12 },
        { header: $t('wd.exportLists.laengengrad'), width: 12 },
        { header: $t('wd.exportLists.angelegtAm'), kind: 'date' },
      ],
      rows: list.map((p) => [
        p.name,
        p.address,
        p.customer_name,
        p.customer_contact,
        p.areas,
        p.notes,
        p.duty_times?.mo_fr ?? null,
        p.duty_times?.sa ?? null,
        p.duty_times?.so ?? null,
        p.active ? 'aktiv' : 'pausiert',
        // Koordinaten als Text mit Punkt (6 Stellen) — als Zahl würde das Format sie auf 2 Stellen kürzen
        p.lat == null ? null : p.lat.toFixed(6),
        p.lng == null ? null : p.lng.toFixed(6),
        p.created_at,
      ]),
    },
    infoSheet($t('wd.exportLists.winterdexObjektliste'), [
      [$t('wd.exportLists.betrieb'), org.name],
      [$t('wd.exportLists.objekte'), $t('wd.exportLists.davonAktiv', { length: list.length, length2: list.filter((p) => p.active).length })],
      [$t('wd.exportLists.erstellt'), created()],
      ['', null],
      [
        $t('wd.exportLists.wiederEinlesen'),
        $t('wd.exportLists.dieListeLaesstSich'),
      ],
    ]),
  ];
}
