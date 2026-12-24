// KfzDex — Fuhrpark als Excel-Liste (Dashboard). Reine Logik ohne React.
//
// Zweck: AUSWERTEN (was ist wann fällig, Historie je Fahrzeug und Fahrer). Kein Nachweis — eine Excel-Datei lässt sich
// ändern; rechtssicher bleiben die Prüfprotokolle und Kontrollnachweise in KfzDex.
// Fälligkeit und Status kommen 1:1 aus due.ts — dieselbe Rechnung wie Fahrzeuge-/Fahrer-Seite und Übersicht
// (UVV ab der letzten BESTANDENEN Prüfung, Führerscheinkontrolle im Intervall je Fahrer, Monatsende gekappt).
// Aufbau: „Fahrzeuge“, „Fahrer“, „UVV-Prüfungen“, „Führerscheinkontrollen“ (komplette Historie, neueste zuerst
// wie in den Historien der Seiten), „Info“. Stornos gibt es in KfzDex nicht (Einträge werden gelöscht, nicht storniert).

import { ExportNotice, type XlsxCell, type XlsxSheet, type XlsxValue } from '../lib/xlsx';
import { fmtDateTime, toInputDate } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { SOON_DAYS, UVV_INTERVAL_MONTHS, dueStatusText, istRot, licenseDue, mitLetzterUvv, uvvDue, type DueInfo, type DueStatus } from './due';
import { LAENDER_HINWEIS, UVV_GRUNDLAGE } from './recht';
import {
  checklistSummary,
  UVV_RESULT_LABEL,
  VEHICLE_TYPE_LABEL,
  type Driver,
  type LicenseExportRow,
  type UvvExportRow,
  type Vehicle,
} from './types';
import { $t, $gebiet, $modulText } from '../i18n/index.ts';
import '../i18n/de/kd.ts';

export const EXPORT_TZ = 'Europe/Berlin';

const $EXPORT_NOTE = () => $t('kd.exportLists.arbeitslisteZumAuswertenKein');
export let EXPORT_NOTE = $EXPORT_NOTE();
$modulText(() => (EXPORT_NOTE = $EXPORT_NOTE()));

const $DUE_NOTE = () => $t('kd.exportLists.uvvPruefungAlleMonate', { UVV_INTERVAL_MONTHS, UVV_GRUNDLAGE }) +
  $t('kd.exportLists.warDieLetztePruefung') +
  $t('kd.exportLists.fuehrerscheinkontrolleImInterval', { SOON_DAYS }) +
  $t('kd.exportLists.tageBisFaelligNegativ');
let DUE_NOTE = $DUE_NOTE();
$modulText(() => (DUE_NOTE = $DUE_NOTE()));

export interface FleetExportInput {
  org: Org;
  vehicles: Vehicle[];
  drivers: Driver[];
  /** komplette UVV-Historie, beliebige Reihenfolge */
  inspections: UvvExportRow[];
  /** komplette Kontroll-Historie, beliebige Reihenfolge */
  checks: LicenseExportRow[];
  /** Stichtag der Fristen (Standard: jetzt) — für Tests */
  now?: Date;
}

const $GONE_VEHICLE = () => $t('kd.exportLists.fahrzeugNichtMehrVorhanden');
let GONE_VEHICLE = $GONE_VEHICLE();
$modulText(() => (GONE_VEHICLE = $GONE_VEHICLE()));
const $GONE_DRIVER = () => $t('kd.exportLists.fahrerNichtMehrVorhanden');
let GONE_DRIVER = $GONE_DRIVER();
$modulText(() => (GONE_DRIVER = $GONE_DRIVER()));

const cmpText = (a: string, b: string) => a.localeCompare(b, $gebiet('de'), { sensitivity: 'base', numeric: true });
const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Neueste zuerst: Datum, dann Erfassung, dann id — wie die Historien der Seiten (stabil). */
const newestFirst = <T extends { id: string; date: string; created_at: string }>(a: T, b: T) =>
  cmpStr(b.date, a.date) || cmpStr(b.created_at, a.created_at) || cmpStr(b.id, a.id);

/** Fälligkeit als Kalendertag 'yyyy-mm-dd' (lokal, nie toISOString). */
const dueDay = (due: DueInfo): string | null => (due.dueDate ? toInputDate(due.dueDate) : null);
/** Tage bis fällig — -0 (Math.ceil knapp unter null) als 0 schreiben. */
const dueDays = (due: DueInfo): number | null => (due.days == null ? null : due.days || 0);
/** Status-Wort wie die Ampel der Seiten; überfällig und durchgefallen fett. */
const statusCell = (due: DueInfo): XlsxCell => ({ v: dueStatusText(due), bold: istRot(due) });

function infoSheet(title: string, lines: [string, XlsxValue | XlsxCell][]): XlsxSheet {
  return {
    name: 'Info',
    table: false,
    landscape: false,
    columns: [{ header: '', width: 26 }, { header: '', width: 90 }],
    rows: [[{ v: title, bold: true }], [], ...lines.map(([k, v]) => (k ? [{ v: k, bold: true }, v] : []))],
  };
}

function countBy<T>(list: T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of list) m.set(key(t), (m.get(key(t)) ?? 0) + 1);
  return m;
}

/** Erster Eintrag je Schlüssel — bei einer neueste-zuerst-Liste also der jüngste. */
function firstBy<T>(list: T[], key: (t: T) => string): Map<string, T> {
  const m = new Map<string, T>();
  for (const t of list) if (!m.has(key(t))) m.set(key(t), t);
  return m;
}

/** Alle Blätter der Datei „Fuhrpark“. Leerer Fuhrpark → ExportNotice (blauer Hinweis am Knopf). */
export function fleetSheets(input: FleetExportInput): XlsxSheet[] {
  const now = input.now ?? new Date();
  if (input.vehicles.length === 0 && input.drivers.length === 0) {
    throw new ExportNotice($t('kd.exportLists.nochKeineFahrzeugeUnd'));
  }

  const vehicles = [...input.vehicles].sort((a, b) => cmpText(a.plate, b.plate) || cmpStr(a.id, b.id));
  // wie die Fahrer-Seite: aktive zuerst, dann nach Name
  const drivers = [...input.drivers].sort((a, b) => Number(b.active) - Number(a.active) || cmpText(a.name, b.name) || cmpStr(a.id, b.id));
  const inspections = [...input.inspections].sort(newestFirst);
  const checks = [...input.checks].sort(newestFirst);
  const vehicleById = new Map(input.vehicles.map((v) => [v.id, v]));
  const driverById = new Map(input.drivers.map((d) => [d.id, d]));
  const inspCount = countBy(inspections, (i) => i.vehicle_id);
  const lastInsp = firstBy(inspections, (i) => i.vehicle_id);
  const checkCount = countBy(checks, (c) => c.driver_id);
  const lastCheck = firstBy(checks, (c) => c.driver_id);

  const uvvCount: Record<DueStatus, number> = { ok: 0, soon: 0, overdue: 0, missing: 0, befund: 0 };
  const durchgefallen = { nicht_bestanden: 0, maengel: 0 };
  const vehicleRows = mitLetzterUvv(vehicles, inspections).map((v) => {
    const due = uvvDue(v, now);
    uvvCount[due.status]++;
    if (due.befund) durchgefallen[due.befund.result]++;
    const last = lastInsp.get(v.id);
    return [
      v.plate,
      v.name,
      VEHICLE_TYPE_LABEL[v.type] ?? v.type,
      v.first_registration,
      v.last_uvv,
      dueDay(due),
      dueDays(due),
      statusCell(due),
      inspCount.get(v.id) ?? 0,
      last?.date ?? null,
      last ? (UVV_RESULT_LABEL[last.result] ?? last.result) : null,
    ];
  });

  const licCount: Record<DueStatus, number> = { ok: 0, soon: 0, overdue: 0, missing: 0, befund: 0 };
  const driverRows = drivers.map((d) => {
    const due = licenseDue(d, now);
    // wie Fahrer-Seite und Übersicht: Frist-Status nur für aktive Fahrer
    if (d.active) licCount[due.status]++;
    return [
      d.name,
      d.license_classes,
      d.active ? $t('kd.importFleet.wertAktiv') : $t('kd.importFleet.wertInaktiv'),
      d.check_interval_months,
      d.last_check,
      dueDay(due),
      dueDays(due),
      d.active ? statusCell(due) : null,
      checkCount.get(d.id) ?? 0,
      lastCheck.get(d.id)?.checked_by ?? null,
    ];
  });

  const inspectionRows = inspections.map((i) => {
    const v = vehicleById.get(i.vehicle_id);
    const checklist = checklistSummary(i.checklist);
    return [
      i.date,
      v?.plate ?? GONE_VEHICLE,
      v ? (v.name ?? VEHICLE_TYPE_LABEL[v.type] ?? null) : null,
      i.inspector,
      UVV_RESULT_LABEL[i.result] ?? i.result,
      checklist === '—' ? null : checklist,
      i.defects,
      i.created_at,
    ];
  });

  const checkRows = checks.map((c) => {
    const d = driverById.get(c.driver_id);
    return [c.date, d?.name ?? GONE_DRIVER, d?.license_classes ?? null, c.checked_by, c.created_at];
  });

  const activeDrivers = input.drivers.filter((d) => d.active).length;
  const int = (n: number): XlsxCell => ({ v: n, kind: 'int' });
  return [
    {
      name: $t('kd.exportLists.blattFahrzeuge'),
      columns: [
        { header: $t('kd.exportLists.kennzeichen') },
        { header: $t('kd.exportLists.bezeichnung') },
        { header: $t('kd.exportLists.typ') },
        { header: $t('kd.exportLists.erstzulassung'), kind: 'date' },
        { header: $t('kd.exportLists.letzteUvvBestanden'), kind: 'date' },
        { header: $t('kd.exportLists.uvvFaelligAm'), kind: 'date' },
        { header: $t('kd.exportLists.tageBisFaellig'), kind: 'int' },
        { header: $t('kd.exportLists.status') },
        { header: $t('kd.exportLists.uvvPruefungen'), kind: 'int' },
        { header: $t('kd.exportLists.letztePruefungAm'), kind: 'date' },
        { header: $t('kd.exportLists.ergebnisLetztePruefung') },
      ],
      rows: vehicleRows,
    },
    {
      name: $t('kd.exportLists.blattFahrer'),
      columns: [
        { header: $t('kd.exportLists.name') },
        { header: $t('kd.exportLists.fuehrerscheinklassen') },
        { header: $t('kd.exportLists.aktiv') },
        { header: $t('kd.exportLists.intervallMonate'), kind: 'int' },
        { header: $t('kd.exportLists.letzteKontrolle'), kind: 'date' },
        { header: $t('kd.exportLists.kontrolleFaelligAm'), kind: 'date' },
        { header: $t('kd.exportLists.tageBisFaellig'), kind: 'int' },
        { header: $t('kd.exportLists.status') },
        { header: $t('kd.exportLists.kontrollen'), kind: 'int' },
        { header: $t('kd.exportLists.zuletztKontrolliertVon') },
      ],
      rows: driverRows,
    },
    {
      name: $t('kd.exportLists.blattUvvPruefungen'),
      columns: [
        { header: $t('kd.exportLists.datum'), kind: 'date' },
        { header: $t('kd.exportLists.kennzeichen') },
        { header: $t('kd.exportLists.fahrzeug') },
        { header: $t('kd.exportLists.pruefer') },
        { header: $t('kd.exportLists.ergebnis') },
        { header: $t('kd.exportLists.checkliste') },
        { header: $t('kd.exportLists.maengel') },
        { header: $t('kd.exportLists.erfasstAm'), kind: 'datetime' },
      ],
      rows: inspectionRows,
    },
    {
      name: $t('kd.exportLists.blattKontrollen'),
      columns: [
        { header: $t('kd.exportLists.datum'), kind: 'date' },
        { header: $t('kd.exportLists.fahrer') },
        { header: $t('kd.exportLists.fuehrerscheinklassen') },
        { header: $t('kd.exportLists.kontrolliertVon') },
        { header: $t('kd.exportLists.erfasstAm'), kind: 'datetime' },
      ],
      rows: checkRows,
    },
    infoSheet($t('kd.exportLists.kfzdexFuhrpark'), [
      [$t('kd.exportLists.betrieb'), input.org.name],
      [$t('kd.exportLists.auswahl'), $t('kd.exportLists.ganzerFuhrparkAlleFahrzeuge')],
      [$t('kd.exportLists.erstellt'), fmtDateTime(now.toISOString())],
      [$t('kd.exportLists.fahrzeuge'), int(vehicles.length)],
      ...(['nicht_bestanden', 'maengel'] as const).map((r): [string, XlsxCell] => [$t('kd.exportLists.uvvErgebnis', { ergebnis: UVV_RESULT_LABEL[r] }), { v: durchgefallen[r], kind: 'int', bold: durchgefallen[r] > 0 }]),
      [$t('kd.exportLists.uvvUeberfaellig'), { v: uvvCount.overdue, kind: 'int', bold: uvvCount.overdue > 0 }],
      [$t('kd.exportLists.uvvBaldFaellig'), int(uvvCount.soon)],
      [$t('kd.exportLists.uvvNieGeprueft'), int(uvvCount.missing)],
      [$t('kd.exportLists.fahrerAlle'), $t('kd.exportLists.aktivInaktiv', { activeDrivers, w: input.drivers.length - activeDrivers })],
      [$t('kd.exportLists.kontrolleUeberfaellig'), { v: licCount.overdue, kind: 'int', bold: licCount.overdue > 0 }],
      [$t('kd.exportLists.kontrolleBaldFaellig'), int(licCount.soon)],
      [$t('kd.exportLists.nieKontrolliert'), int(licCount.missing)],
      [$t('kd.exportLists.uvvPruefungen'), int(inspections.length)],
      [$t('kd.exportLists.fuehrerscheinkontrollen'), int(checks.length)],
      ['', null],
      [$t('kd.exportLists.hinweis'), EXPORT_NOTE],
      [$t('kd.exportLists.fristen'), DUE_NOTE],
      [$t('kd.exportLists.geltungsbereich'), LAENDER_HINWEIS],
      [$t('kd.exportLists.fotos'), $t('kd.exportLists.fotosDerFuehrerscheinkontrolleLi')],
    ]),
  ];
}
