// ObjektDex — Einsätze als Excel-Liste zum Abrechnen (Dashboard, Seite „Einsätze“). Reine Logik ohne React.
// Aufbau wie die WinterDex-Listen (winterdex/exportLists.ts):
//   1. „Einsätze“: gültige Einsätze chronologisch (Stornos stehen NICHT darin — Spalten lassen sich direkt summieren)
//   2. „Je Objekt“: Summen je Objekt (Rechnungsgrundlage), ohne Objekt-Filter auch aktive Objekte ohne Einsatz
//   3. „Je Leistung“: wie oft jede Leistung je Objekt erledigt wurde (Abrechnung nach Leistungsverzeichnis)
//   4. „Storniert“ mit Grund (nur wenn es Stornos gibt) — append-only bleibt nachvollziehbar
//   5. „Mangel gemeldet“: Einträge ohne Leistung, zu denen nur ein Mangel gemeldet ist. Sie zählen nicht als Einsatz (auch storniert nicht)
//   6. „Info“: Betrieb, Filter, Zeitraum, Stand, Hinweis „kein Nachweis“
// Keine Fotos, keine Koordinaten in der Datei (nur „Fotos: ja (2)“ und ob ein GPS-Stempel da ist).

import { excelSerial, type XlsxCell, type XlsxSheet, type XlsxValue } from '../lib/xlsx';
import { fmtDateTime } from '../lib/format';
import { formatDay, type Day } from './turnus';
import { nurMangel } from './nachweisRegeln';
import type { OdOperation, OdProperty } from './types';
import { $t, $gebiet, $modulText } from '../i18n/index.ts';
import '../i18n/de/od.ts';
import { betriebZone, imDach } from './betrieb.ts';

/** Zone der Zeiten in der Excel-Datei: wie bisher Europe/Berlin, für Betriebe im Ausland die Zone des Betriebs (betrieb.ts) */
export const exportZone = (): string => betriebZone();

const $EXPORT_NOTE = () => $t('od.exportEinsaetze.arbeitslisteZumAbrechnenUnd');
export let EXPORT_NOTE = $EXPORT_NOTE();
$modulText(() => (EXPORT_NOTE = $EXPORT_NOTE()));
const $TIME_NOTE = () => $t('od.exportEinsaetze.alleZeitenInOrtszeit');
let TIME_NOTE = $TIME_NOTE();
$modulText(() => (TIME_NOTE = $TIME_NOTE()));
const $KONTROLLE = () => $t('od.exportEinsaetze.kontrolleVorOrt');
let KONTROLLE = $KONTROLLE();
$modulText(() => (KONTROLLE = $KONTROLLE()));
const $GONE = () => $t('od.exportEinsaetze.objektNichtMehrVorhanden');
let GONE = $GONE();
$modulText(() => (GONE = $GONE()));

export interface EinsatzExportInput {
  orgName: string;
  properties: Pick<OdProperty, 'id' | 'name' | 'address' | 'customer_name' | 'active'>[];
  /** alle Einsätze im Zeitraum (inkl. Stornos), beliebige Reihenfolge — schon nach Person gefiltert */
  ops: OdOperation[];
  /** Einsätze, zu denen ein Mangel gemeldet ist (nachweisRegeln.ts einsaetzeMitMangel, aus allen Mängeln) */
  mitMangel?: ReadonlySet<string>;
  from: Day;
  to: Day;
  /** gewähltes Objekt (null = alle) */
  propertyId: string | null;
  /** Personen-Filter der Seite ('' = alle) */
  person: string;
}

/** Stunden zwischen zwei Zeitpunkten, 2 Stellen; ohne Ende oder Ende vor Beginn = leer. */
export function stunden(start: string, end: string | null | undefined): number | null {
  if (!end) return null;
  const ms = Date.parse(end) - Date.parse(start);
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.round((ms / 36e5) * 100) / 100;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const cmpText = (a: string, b: string) => a.localeCompare(b, $gebiet('de'), { sensitivity: 'base', numeric: true });
const byStart = (a: OdOperation, b: OdOperation) => (a.started_at < b.started_at ? -1 : a.started_at > b.started_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const proofCode = (hash: string | null | undefined) => (hash ? hash.slice(0, 12) : null);

/** Ende als Uhrzeit — an einem anderen Kalendertag mit Datum */
function endCell(start: string, end: string | null): XlsxValue | XlsxCell {
  if (!end) return null;
  return excelSerial(start, exportZone(), true) === excelSerial(end, exportZone(), true) ? end : { v: end, kind: 'datetime' };
}

export function leistungenText(o: Pick<OdOperation, 'services'>): string {
  const names = (o.services ?? []).map((s) => s.name).filter(Boolean);
  return names.length ? names.join(', ') : KONTROLLE;
}

export function fotosText(n: number | null | undefined): string {
  return n && n > 0 ? $t('od.exportEinsaetze.ja', { n }) : $t('od.exportEinsaetze.nein');
}

export function gpsText(o: Pick<OdOperation, 'lat' | 'lng' | 'gps_accuracy_m' | 'gps_mocked'>): string {
  if (o.gps_mocked) return $t('od.exportEinsaetze.fakeGpsGemeldet');
  if (o.lat == null || o.lng == null) return $t('od.exportEinsaetze.nein');
  return o.gps_accuracy_m != null ? $t('od.exportEinsaetze.jaM', { round: Math.round(o.gps_accuracy_m) }) : $t('od.exportEinsaetze.jaNur');
}

export function periodLabel(from: Day, to: Day): string {
  return `${formatDay(from)} – ${formatDay(to)}`;
}

export function einsatzSheets(input: EinsatzExportInput): XlsxSheet[] {
  const props = new Map(input.properties.map((p) => [p.id, p]));
  const alle = [...input.ops].sort(byStart);
  const istMangel = (o: OdOperation) => !!input.mitMangel && nurMangel(o, input.mitMangel);
  const maengel = alle.filter(istMangel);
  const ops = alle.filter((o) => !istMangel(o));
  const valid = ops.filter((o) => !o.canceled);
  const canceled = ops.filter((o) => o.canceled);

  const rows = valid.map((o) => {
    const p = props.get(o.property_id);
    return [
      o.started_at,
      o.started_at,
      endCell(o.started_at, o.ended_at),
      stunden(o.started_at, o.ended_at),
      p?.name ?? GONE,
      p?.address || null,
      p?.customer_name ?? null,
      leistungenText(o),
      o.performer_name,
      fotosText(o.photo_count),
      gpsText(o),
      o.notes,
      proofCode(o.entry_hash),
    ];
  });

  interface Sum {
    id: string;
    count: number;
    hours: number;
    noEnd: number;
    photos: number;
    first: string | null;
    last: string | null;
    canceled: number;
  }
  const sums = new Map<string, Sum>();
  const sumOf = (id: string) => {
    let s = sums.get(id);
    if (!s) {
      s = { id, count: 0, hours: 0, noEnd: 0, photos: 0, first: null, last: null, canceled: 0 };
      sums.set(id, s);
    }
    return s;
  };
  if (!input.propertyId) {
    for (const p of input.properties) if (p.active) sumOf(p.id);
  } else if (props.has(input.propertyId)) sumOf(input.propertyId);
  // je Objekt + Leistung: wie oft erledigt
  const perService = new Map<string, { pid: string; name: string; count: number; last: string }>();
  for (const o of valid) {
    const s = sumOf(o.property_id);
    s.count++;
    const h = stunden(o.started_at, o.ended_at);
    if (h === null) s.noEnd++;
    else s.hours = round2(s.hours + h);
    if (o.photo_count > 0) s.photos++;
    s.first ??= o.started_at;
    s.last = o.started_at;
    const names = (o.services ?? []).map((x) => x.name).filter(Boolean);
    for (const name of names.length ? [...new Set(names)] : [KONTROLLE]) {
      const k = `${o.property_id}|${name}`;
      const e = perService.get(k) ?? { pid: o.property_id, name, count: 0, last: o.started_at };
      e.count++;
      e.last = o.started_at;
      perService.set(k, e);
    }
  }
  for (const o of canceled) sumOf(o.property_id).canceled++;
  const pName = (id: string) => props.get(id)?.name ?? GONE;
  const byCustomer = (a: string, b: string) => {
    const pa = props.get(a);
    const pb = props.get(b);
    return (
      Number(!pa?.customer_name) - Number(!pb?.customer_name) ||
      cmpText(pa?.customer_name ?? '', pb?.customer_name ?? '') ||
      cmpText(pName(a), pName(b))
    );
  };
  const sumRows = [...sums.values()]
    .sort((a, b) => byCustomer(a.id, b.id))
    .map((s) => {
      const p = props.get(s.id);
      return [pName(s.id), p?.address || null, p?.customer_name ?? null, s.count, s.hours, s.noEnd, s.photos, s.first, s.last, s.canceled];
    });
  const serviceRows = [...perService.values()]
    .sort((a, b) => byCustomer(a.pid, b.pid) || cmpText(a.name, b.name))
    .map((e) => [pName(e.pid), props.get(e.pid)?.customer_name ?? null, e.name, e.count, e.last]);

  const totalHours = round2(valid.reduce((a, o) => a + (stunden(o.started_at, o.ended_at) ?? 0), 0));
  const sheets: XlsxSheet[] = [
    {
      name: $t('od.exportEinsaetze.blattEinsaetze'),
      columns: [
        { header: $t('od.exportEinsaetze.datum'), kind: 'date' },
        { header: $t('od.exportEinsaetze.beginn'), kind: 'time' },
        { header: $t('od.exportEinsaetze.ende'), kind: 'time' },
        { header: $t('od.exportEinsaetze.dauerStd'), kind: 'dec2' },
        { header: $t('od.exportEinsaetze.objekt') },
        { header: $t('od.exportEinsaetze.adresse') },
        { header: $t('od.exportEinsaetze.auftraggeber') },
        { header: $t('od.exportEinsaetze.leistungen') },
        { header: $t('od.exportEinsaetze.durchgefuehrtVon') },
        { header: $t('od.exportEinsaetze.fotos') },
        { header: $t('od.exportEinsaetze.gpsStempel') },
        { header: $t('od.exportEinsaetze.notiz') },
        { header: $t('od.exportEinsaetze.pruefcode') },
      ],
      rows,
    },
    {
      name: $t('od.exportEinsaetze.blattJeObjekt'),
      columns: [
        { header: $t('od.exportEinsaetze.objekt') },
        { header: $t('od.exportEinsaetze.adresse') },
        { header: $t('od.exportEinsaetze.auftraggeber') },
        { header: $t('od.exportEinsaetze.einsaetze'), kind: 'int' },
        { header: $t('od.exportEinsaetze.stunden'), kind: 'dec2' },
        { header: $t('od.exportEinsaetze.ohneEndeOhneStunden'), kind: 'int' },
        { header: $t('od.exportEinsaetze.mitFotos'), kind: 'int' },
        { header: $t('od.exportEinsaetze.ersterEinsatz'), kind: 'datetime' },
        { header: $t('od.exportEinsaetze.letzterEinsatz'), kind: 'datetime' },
        { header: $t('od.exportEinsaetze.storniert'), kind: 'int' },
      ],
      rows: sumRows,
    },
    {
      name: $t('od.exportEinsaetze.blattJeLeistung'),
      columns: [{ header: $t('od.exportEinsaetze.objekt') }, { header: $t('od.exportEinsaetze.auftraggeber') }, { header: $t('od.exportEinsaetze.leistung') }, { header: $t('od.exportEinsaetze.erledigtEinsaetze'), kind: 'int' }, { header: $t('od.exportEinsaetze.zuletzt'), kind: 'datetime' }],
      rows: serviceRows,
    },
  ];
  if (canceled.length) {
    sheets.push({
      name: $t('od.exportEinsaetze.blattStorniert'),
      columns: [
        { header: $t('od.exportEinsaetze.datum'), kind: 'date' },
        { header: $t('od.exportEinsaetze.beginn'), kind: 'time' },
        { header: $t('od.exportEinsaetze.objekt') },
        { header: $t('od.exportEinsaetze.leistungen') },
        { header: $t('od.exportEinsaetze.durchgefuehrtVon') },
        { header: $t('od.exportEinsaetze.storniertAm'), kind: 'datetime' },
        { header: $t('od.exportEinsaetze.stornoGrund') },
        { header: $t('od.exportEinsaetze.pruefcode') },
      ],
      rows: canceled.map((o) => [o.started_at, o.started_at, pName(o.property_id), leistungenText(o), o.performer_name, o.canceled_at, o.cancel_reason, proofCode(o.entry_hash)]),
    });
  }
  if (maengel.length) {
    const mitStorno = maengel.some((o) => o.canceled);
    sheets.push({
      name: $t('od.report.mangelGemeldet'),
      columns: [
        { header: $t('od.exportEinsaetze.datum'), kind: 'date' },
        { header: $t('od.exportEinsaetze.beginn'), kind: 'time' },
        { header: $t('od.exportEinsaetze.objekt') },
        { header: $t('od.exportEinsaetze.durchgefuehrtVon') },
        { header: $t('od.exportEinsaetze.fotos') },
        { header: $t('od.exportEinsaetze.gpsStempel') },
        { header: $t('od.exportEinsaetze.notiz') },
        { header: $t('od.exportEinsaetze.pruefcode') },
        ...(mitStorno ? [{ header: $t('od.exportEinsaetze.storniertAm'), kind: 'datetime' as const }, { header: $t('od.exportEinsaetze.stornoGrund') }] : []),
      ],
      rows: maengel.map((o) => [
        o.started_at,
        o.started_at,
        pName(o.property_id),
        o.performer_name,
        fotosText(o.photo_count),
        gpsText(o),
        o.notes,
        proofCode(o.entry_hash),
        ...(mitStorno ? [o.canceled ? o.canceled_at : null, o.canceled ? o.cancel_reason : null] : []),
      ]),
    });
  }
  const info: [string, XlsxValue | XlsxCell][] = [
    [$t('od.exportEinsaetze.betrieb'), input.orgName],
    [$t('od.exportEinsaetze.objekt'), input.propertyId ? pName(input.propertyId) : $t('od.exportEinsaetze.alleObjekte')],
    ...(input.person.trim() ? ([[$t('od.exportEinsaetze.person'), $t('od.exportEinsaetze.nur', { trim: input.person.trim() })]] as [string, XlsxValue][]) : []),
    [$t('od.exportEinsaetze.zeitraum'), periodLabel(input.from, input.to)],
    [$t('od.exportEinsaetze.erstellt'), fmtDateTime(new Date().toISOString())],
    [$t('od.exportEinsaetze.einsaetze'), { v: valid.length, kind: 'int' }],
    [$t('od.exportEinsaetze.stundenGesamt'), { v: totalHours, kind: 'dec2' }],
    [$t('od.exportEinsaetze.storniert'), canceled.length ? $t('od.exportEinsaetze.eigenesBlattStorniertNicht', { length: canceled.length }) : $t('od.exportEinsaetze.keine')],
    ...(maengel.length ? ([[$t('od.report.mangelGemeldet'), $t('od.exportEinsaetze.eigenesBlattMangelGemeldet', { length: maengel.length })]] as [string, XlsxValue][]) : []),
    ['', null],
    [$t('od.exportEinsaetze.hinweis'), EXPORT_NOTE],
    [$t('od.exportEinsaetze.zeiten'), imDach() ? TIME_NOTE : $t('od.exportEinsaetze.zeitenAusland', { zone: betriebZone() })],
    [$t('od.exportEinsaetze.jeLeistung'), $t('od.exportEinsaetze.einEinsatzMitMehreren')],
  ];
  sheets.push({
    name: 'Info',
    table: false,
    landscape: false,
    columns: [{ header: '', width: 24 }, { header: '', width: 90 }],
    rows: [[{ v: $t('od.exportEinsaetze.objektdexEinsatzliste'), bold: true }], [], ...info.map(([k, v]) => (k ? [{ v: k, bold: true }, v] : []))],
  });
  return sheets;
}

/** Dateiname ohne Endung, z. B. „ObjektDex_Einsaetze_2027-04-01_bis_2027-04-30“ */
export const einsatzDateiname = (from: Day, to: Day) => $t('od.exportEinsaetze.objektdexEinsaetzeBis', { from, to });
