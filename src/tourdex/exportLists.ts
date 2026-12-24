// TourDex — Fahrtenliste als Excel (Dashboard, Seite „Fahrtenbuch-PDF“). Reine Logik ohne React.
//
// Zweck: Reisekosten und Steuerberatung (Kilometer je Fahrzeug, Monat und Art). KEIN Fahrtenbuch-Ersatz — eine
// Excel-Datei lässt sich beliebig ändern; fürs Finanzamt gilt das Fahrtenbuch-PDF.
// Aufbau:
//   1. „Fahrten“: gültige Fahrten chronologisch — Spalten lassen sich direkt summieren (Stornos stehen NICHT darin)
//   2. „Je Fahrzeug und Monat“: km nach Art + Anzahl
//   3. „Storniert“ mit Grund (nur wenn es Stornos gibt) — geschlossene Form bleibt nachvollziehbar
//   4. „Info“: Konto, Auswahl, Zeitraum, Stand, Summen, Hinweis
// Gelöschte (unbestätigte) Fahrten sind Grabsteine ohne Inhalt und werden gar nicht geladen.
// km: je Fahrt auf 1 Stelle gerundet (wie App und PDF), Summen aus den gerundeten Zeilen.
// km-Stand: dieselbe Rechnung wie das Fahrtenbuch-PDF (odometerById in report.ts).

import { excelSerial, ExportNotice, type XlsxCell, type XlsxSheet, type XlsxValue } from '../lib/xlsx';
import { fmtDateTime } from '../lib/format';
import { odometerById, type OdometerEntry } from './report';
import { einheit, inMeilen, strecke } from './land';
import { CATEGORY_LABELS, type TripCategory, type TripSummary, type Vehicle } from './types';
import { $gebiet, $modulText, $sprache, $t } from '../i18n/index.ts';
import '../i18n/de/td.ts';

/** Zeitzone der Liste: deutsche Oberfläche wie bisher Mitteleuropa, sonst die des Computers (sie steht im Blatt „Info“). */
export function exportZone(): string {
  if ($sprache() === 'de') return 'Europe/Berlin';
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
  } catch {
    return 'Europe/Berlin';
  }
}

const $EXPORT_NOTE = () => $t('td.exportLists.auswertungFuerReisekostenSteuerb');
export let EXPORT_NOTE = $EXPORT_NOTE();
$modulText(() => (EXPORT_NOTE = $EXPORT_NOTE()));

export interface ExportPeriod {
  /** yyyy-mm-dd aus den Feldern (lokale Kalendertage) */
  from: string;
  to: string;
}

/** Zeitraum aus den Von/Bis-Feldern prüfen. */
export function checkPeriod(from: string, to: string): ExportPeriod {
  if (!from || !to) throw new ExportNotice($t('td.exportLists.bitteVonUndBis'));
  if (from > to) throw new ExportNotice($t('td.exportLists.vonLiegtNachBis'));
  return { from, to };
}

/** „01.11.2026 – 22.11.2026“ — Kalendertage ohne Zeitzonen-Verschiebung. */
export function periodLabel(p: ExportPeriod): string {
  const f = new Intl.DateTimeFormat($gebiet('de-DE'), { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
  const d = (s: string) => f.format(new Date(`${s}T00:00:00Z`));
  return `${d(p.from)} – ${d(p.to)}`;
}

/** Braucht die Liste die Fahrten VOR dem Zeitraum? Nur wenn ein betroffenes Fahrzeug einen Anfangs-km-Stand hat. */
export function needsHistory(vehicles: Vehicle[], vehicleId: string | null): boolean {
  return vehicles.some((v) => (!vehicleId || v.id === vehicleId) && v.initialOdometerKm != null);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Strecke einer Fahrt in der eingestellten Einheit auf 1 Stelle (wie App/PDF); fehlend/ungültig = leer. */
function km1(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? round1(strecke(n)) : null;
}

/** Monat einer Fahrt in Ortszeit als [Sortierschlüssel „2026-11“, Anzeige „11.2026“, in anderen Sprachen wie dort üblich]. */
function monthOf(iso: string): [string, string] {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return ['', '—'];
  const p: Record<string, string> = {};
  const timeZone = exportZone();
  for (const part of new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms))) if (part.type !== 'literal') p[part.type] = part.value;
  const anzeige = $sprache() === 'de' ? `${p.month}.${p.year}` : new Intl.DateTimeFormat($gebiet('de-DE'), { timeZone, year: 'numeric', month: '2-digit' }).format(new Date(ms));
  return [`${p.year}-${p.month}`, anzeige];
}

/** Ende als Uhrzeit — an einem anderen Kalendertag mit Datum (sonst wäre „00:20“ mehrdeutig). */
function endCell(start: string, end: string | null | undefined): XlsxValue | XlsxCell {
  if (!end) return null;
  return excelSerial(start, exportZone(), true) === excelSerial(end, exportZone(), true) ? end : { v: end, kind: 'datetime' };
}

const byStart = (a: TripSummary, b: TripSummary) => {
  const x = a.start_time ?? '';
  const y = b.start_time ?? '';
  return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

/** „km geschäftlich“, „km Arbeitsweg“: Im Deutschen steht die Art mitten im Satz und darum klein (außer dem Hauptwort) */
const artImSatz = (c: TripCategory) => ($sprache() === 'de' && c !== 'commute' ? CATEGORY_LABELS[c].toLowerCase() : CATEGORY_LABELS[c]);
const kmArt = (c: TripCategory) => $t('td.exportLists.kmArt', { einheit: einheit(), art: artImSatz(c) });
const categoryLabel = (c: TripCategory | null) => (c ? (CATEGORY_LABELS[c] ?? c) : null);
const isKnownCategory = (c: TripCategory | null): c is TripCategory => !!c && c in CATEGORY_LABELS;

function infoSheet(title: string, lines: [string, XlsxValue | XlsxCell][]): XlsxSheet {
  return {
    name: $t('td.exportLists.blattInfo'),
    table: false,
    landscape: false,
    columns: [{ header: '', width: 26 }, { header: '', width: 90 }],
    rows: [[{ v: title, bold: true }], [], ...lines.map(([k, v]) => (k ? [{ v: k, bold: true }, v] : []))],
  };
}

const $NO_VEHICLE = () => $t('td.exportLists.ohneFahrzeug');
let NO_VEHICLE = $NO_VEHICLE();
$modulText(() => (NO_VEHICLE = $NO_VEHICLE()));
const $GONE_VEHICLE = () => $t('td.exportLists.fahrzeugNichtMehrVorhanden');
let GONE_VEHICLE = $GONE_VEHICLE();
$modulText(() => (GONE_VEHICLE = $GONE_VEHICLE()));

export interface TripExportInput {
  /** Konto (TourDex ist ein Einzelkonto ohne Betrieb) */
  accountEmail: string;
  /** alle Fahrzeuge in Anzeige-Reihenfolge (fetchVehicles) */
  vehicles: Vehicle[];
  /** geladene Fahrten bis Zeitraum-Ende, beliebige Reihenfolge — auch vor dem Zeitraum (für den km-Stand) und Stornos */
  trips: TripSummary[];
  period: ExportPeriod;
  /** Grenzen wie in der Abfrage (ISO, lokale Mitternacht): Beginn inklusiv, Ende exklusiv */
  range: { fromIso: string; toIso: string };
  /** gewähltes Fahrzeug (null = alle) */
  vehicleId: string | null;
  /** nur für Tests */
  now?: Date;
}

export function tripSheets(input: TripExportInput): XlsxSheet[] {
  const vehicles = new Map(input.vehicles.map((v) => [v.id, v]));
  const order = new Map(input.vehicles.map((v, i) => [v.id, i]));
  const sorted = input.trips
    .filter((t) => !!t.start_time && t.start_time < input.range.toIso && (!input.vehicleId || t.vehicle_id === input.vehicleId))
    .sort(byStart);
  const prior = sorted.filter((t) => t.start_time! < input.range.fromIso);
  const inPeriod = sorted.filter((t) => t.start_time! >= input.range.fromIso);
  if (inPeriod.length === 0) throw new ExportNotice($t('td.exportLists.imGewaehltenZeitraumGibt'));
  const valid = inPeriod.filter((t) => !t.canceled);
  const canceled = inPeriod.filter((t) => t.canceled);

  // km-Stand je Fahrzeug fortlaufend — wie im Fahrtenbuch-PDF
  const odo = new Map<string, OdometerEntry>();
  for (const v of input.vehicles) {
    if (v.initialOdometerKm == null) continue;
    const own = (list: TripSummary[]) => list.filter((t) => t.vehicle_id === v.id);
    for (const [id, e] of odometerById(v, own(prior), own(valid))) odo.set(id, e);
  }

  const vehicleName = (id: string | null) => (id ? (vehicles.get(id)?.name ?? GONE_VEHICLE) : NO_VEHICLE);
  const plate = (id: string | null) => (id && vehicles.get(id)?.licensePlate) || null;

  const rows = valid.map((t) => {
    const o = odo.get(t.id);
    return [
      t.start_time,
      t.start_time,
      endCell(t.start_time!, t.end_time),
      vehicleName(t.vehicle_id),
      plate(t.vehicle_id),
      t.start_address,
      t.end_address,
      km1(t.distance_km),
      categoryLabel(t.category),
      t.purpose,
      o ? Math.round(strecke(o.startKm)) : null,
      o ? Math.round(strecke(o.endKm)) : null,
      o?.corrected ? $t('td.exportLists.ja') : null,
      t.confirmed ? $t('td.exportLists.bestaetigt') : $t('td.exportLists.unbestaetigt'),
      t.manual ? $t('td.exportLists.manuell') : 'GPS',
    ];
  });

  // Je Fahrzeug und Monat (Ortszeit des Fahrtbeginns)
  interface Sum {
    vehicleId: string | null;
    monthKey: string;
    month: string;
    count: number;
    total: number;
    by: Record<TripCategory, number>;
    none: number;
    unconfirmed: number;
  }
  const sums = new Map<string, Sum>();
  for (const t of valid) {
    const [monthKey, month] = monthOf(t.start_time!);
    const key = `${t.vehicle_id ?? ''}|${monthKey}`;
    let s = sums.get(key);
    if (!s) {
      s = { vehicleId: t.vehicle_id, monthKey, month, count: 0, total: 0, by: { business: 0, private: 0, commute: 0 }, none: 0, unconfirmed: 0 };
      sums.set(key, s);
    }
    const k = km1(t.distance_km) ?? 0;
    s.count++;
    s.total = round1(s.total + k);
    if (isKnownCategory(t.category)) s.by[t.category] = round1(s.by[t.category] + k);
    else s.none = round1(s.none + k);
    if (!t.confirmed) s.unconfirmed++;
  }
  const rank = (id: string | null) => (id === null ? Number.MAX_SAFE_INTEGER : (order.get(id) ?? Number.MAX_SAFE_INTEGER - 1));
  const sumList = [...sums.values()].sort((a, b) => rank(a.vehicleId) - rank(b.vehicleId) || (a.monthKey < b.monthKey ? -1 : a.monthKey > b.monthKey ? 1 : 0));
  const hasNone = valid.some((t) => !isKnownCategory(t.category));
  const share = (part: number, total: number) => (total > 0 ? round1((part / total) * 100) : null);

  const totals = { total: 0, business: 0, private: 0, commute: 0, none: 0 };
  for (const s of sumList) {
    totals.total = round1(totals.total + s.total);
    totals.business = round1(totals.business + s.by.business);
    totals.private = round1(totals.private + s.by.private);
    totals.commute = round1(totals.commute + s.by.commute);
    totals.none = round1(totals.none + s.none);
  }
  const unconfirmed = valid.filter((t) => !t.confirmed).length;

  const sheets: XlsxSheet[] = [
    {
      name: $t('td.exportLists.fahrten'),
      columns: [
        { header: $t('td.exportLists.datum'), kind: 'date' },
        { header: $t('td.exportLists.beginn'), kind: 'time' },
        { header: $t('td.exportLists.ende'), kind: 'time' },
        { header: $t('td.exportLists.fahrzeug') },
        { header: $t('td.exportLists.kennzeichen') },
        { header: $t('td.exportLists.start') },
        { header: $t('td.exportLists.ziel') },
        { header: einheit(), kind: 'dec1' },
        { header: $t('td.exportLists.art') },
        { header: $t('td.exportLists.zweckAnlass') },
        { header: $t('td.exportLists.kmStandBeginn', { einheit: einheit() }), kind: 'int' },
        { header: $t('td.exportLists.kmStandEnde', { einheit: einheit() }), kind: 'int' },
        { header: $t('td.exportLists.tachostandEingetragen') },
        { header: $t('td.exportLists.status') },
        { header: $t('td.exportLists.erfassung') },
      ],
      rows,
    },
    {
      name: $t('td.exportLists.blattJeFahrzeugUndMonat'),
      columns: [
        { header: $t('td.exportLists.fahrzeug') },
        { header: $t('td.exportLists.kennzeichen') },
        { header: $t('td.exportLists.monat') },
        { header: $t('td.exportLists.fahrten'), kind: 'int' },
        { header: $t('td.exportLists.kmGesamt', { einheit: einheit() }), kind: 'dec1' },
        { header: kmArt('business'), kind: 'dec1' },
        { header: kmArt('private'), kind: 'dec1' },
        { header: kmArt('commute'), kind: 'dec1' },
        ...(hasNone ? [{ header: $t('td.exportLists.kmOhneArt', { einheit: einheit() }), kind: 'dec1' as const }] : []),
        { header: $t('td.exportLists.anteilGeschaeftlich'), kind: 'dec1' },
        { header: $t('td.exportLists.davonUnbestaetigt'), kind: 'int' },
      ],
      rows: sumList.map((s) => [
        vehicleName(s.vehicleId),
        plate(s.vehicleId),
        s.month,
        s.count,
        s.total,
        s.by.business,
        s.by.private,
        s.by.commute,
        ...(hasNone ? [s.none] : []),
        share(s.by.business, s.total),
        s.unconfirmed,
      ]),
    },
  ];
  if (canceled.length) {
    sheets.push({
      name: $t('td.exportLists.storniert'),
      columns: [
        { header: $t('td.exportLists.datum'), kind: 'date' },
        { header: $t('td.exportLists.beginn'), kind: 'time' },
        { header: $t('td.exportLists.fahrzeug') },
        { header: $t('td.exportLists.start') },
        { header: $t('td.exportLists.ziel') },
        { header: einheit(), kind: 'dec1' },
        { header: $t('td.exportLists.art') },
        { header: $t('td.exportLists.zweckAnlass') },
        { header: $t('td.exportLists.storniertAm'), kind: 'datetime' },
        { header: $t('td.exportLists.stornoGrund') },
      ],
      rows: canceled.map((t) => [
        t.start_time,
        t.start_time,
        vehicleName(t.vehicle_id),
        t.start_address,
        t.end_address,
        km1(t.distance_km),
        categoryLabel(t.category),
        t.purpose,
        t.canceled_at,
        t.cancel_reason,
      ]),
    });
  }

  const one = input.vehicleId ? vehicles.get(input.vehicleId) : undefined;
  const kmLine = (label: string, v: number): [string, XlsxCell] => [label, { v, kind: 'dec1' }];
  sheets.push(
    infoSheet($t('td.exportLists.tourdexFahrtenliste'), [
      [$t('td.exportLists.konto'), input.accountEmail],
      [
        $t('td.exportLists.fahrzeug'),
        input.vehicleId ? [one?.name ?? GONE_VEHICLE, one?.licensePlate].filter(Boolean).join(' · ') : $t('td.exportLists.alleFahrzeuge'),
      ],
      [$t('td.exportLists.zeitraum'), periodLabel(input.period)],
      [$t('td.exportLists.erstellt'), fmtDateTime((input.now ?? new Date()).toISOString())],
      [$t('td.exportLists.fahrten'), { v: valid.length, kind: 'int' }],
      [$t('td.exportLists.davonUnbestaetigt'), unconfirmed ? $t('td.exportLists.fuerEinSauberesFahrtenbuch', { unconfirmed }) : $t('td.exportLists.keine')],
      kmLine($t('td.exportLists.kmGesamt', { einheit: einheit() }), totals.total),
      kmLine(kmArt('business'), totals.business),
      kmLine(kmArt('private'), totals.private),
      kmLine(kmArt('commute'), totals.commute),
      ...(hasNone ? [kmLine($t('td.exportLists.kmOhneArt', { einheit: einheit() }), totals.none)] : []),
      [$t('td.exportLists.anteilGeschaeftlich'), { v: share(totals.business, totals.total), kind: 'dec1' }],
      [$t('td.exportLists.storniert'), canceled.length ? $t('td.exportLists.eigenesBlattStorniertNicht', { length: canceled.length, blatt: $t('td.exportLists.storniert') }) : $t('td.exportLists.keine')],
      ['', null],
      [$t('td.exportLists.hinweis'), EXPORT_NOTE],
      [$t('td.exportLists.zeiten'), $sprache() === 'de' ? $t('td.exportLists.alleZeitenInOrtszeit') : $t('td.exportLists.zeitenDiesesComputers', { zone: exportZone() })],
      [inMeilen() ? $t('td.exportLists.strecke') : $t('td.exportLists.kilometer'), $t('td.exportLists.jeFahrtAuf1')],
      [
        $t('td.exportLists.kmStand', { einheit: einheit() }),
        $t('td.exportLists.fortlaufendAusDemAnfangs'),
      ],
    ]),
  );
  return sheets;
}
