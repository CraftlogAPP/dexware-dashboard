// Laufzettel — Arbeitszeiten als Excel (Baustein lib/xlsx.ts). Reine Logik ohne React.
// Zweck: Lohnbüro/Steuerberater. Kein Nachweis — eine Excel-Datei lässt sich ändern; maßgeblich ist das Arbeitszeitbuch
// (PDF/Laufzettel mit Verlauf). Aufbau:
//   1. „Tage“: je Person und Arbeitstag Beginn, Ende, Pause, Arbeitszeit, beim Kunden, Fahrt & Sonstiges (Std., 2 Stellen)
//   2. „Blöcke“: jeder gezählte Block (gestrichene NICHT)
//   3. „Gestrichen“: nur wenn es welche gibt (zählen nicht)
//   4. „Info“: Betrieb, Zeitraum, Stand, Stunden je Person (Summe aus den gerundeten Tageszeilen), Hinweise
// Zeiten in Ortszeit des Betriebs (excelZone; Europe/Berlin = Wien/Zürich).

import { excelSerial, type XlsxCell, type XlsxSheet, type XlsxValue } from '../../lib/xlsx';
import { fmtDateTime } from '../../lib/format';
import type { ZeitBlock } from '../types';
import { ART_LABEL, istAktiv, kennzeichen, lawBuch, minutenOf, stunden2, type LawLand, type TagZeile } from './logic';

export const ZEIT_TZ = 'Europe/Berlin';
const NOTE =
  'Arbeitsliste für Lohnbüro und Steuerberater — kein Nachweis. Eine Excel-Datei lässt sich ändern; maßgeblich ist das Arbeitszeitbuch aus Laufzettel (mit Verlauf jeder Änderung).';

const sameDay = (a: string, b: string, zone: string) => excelSerial(a, zone, true) === excelSerial(b, zone, true);
/** Ende als Uhrzeit — an einem anderen Tag als der Beginn mit Datum. */
const endeZelle = (beginn: string, ende: string | null, zone: string): XlsxValue | XlsxCell => (!ende ? null : sameDay(beginn, ende, zone) ? ende : { v: ende, kind: 'datetime' });

export interface ZeitExportPerson {
  name: string;
  tage: TagZeile[];
  /** alle Blöcke der Person im Zeitraum (auch gestrichene) */
  blocks: ZeitBlock[];
}

export function zeitSheets(o: { orgName: string; zeitraum: string; land: LawLand; /** Zeitzone der Uhrzeiten (excelZone), dieselbe wie bei downloadXlsx */ zone?: string; /** Betrieb hat kein Land gewählt (buchOrg) */ ohneLand?: boolean; personen: ZeitExportPerson[]; now: number }): XlsxSheet[] {
  const zone = o.zone ?? ZEIT_TZ;
  const tageRows: (XlsxValue | XlsxCell)[][] = [];
  const blockRows: (XlsxValue | XlsxCell)[][] = [];
  const strichRows: (XlsxValue | XlsxCell)[][] = [];
  const jePerson: [string, XlsxCell][] = [];
  let gesamt = 0;
  for (const p of o.personen) {
    let summe = 0;
    for (const t of p.tage) {
      if (!t.blocks.length) continue;
      const h = stunden2(t.summen.arbeit);
      summe += h;
      tageRows.push([
        t.key,
        p.name,
        t.beginn,
        endeZelle(t.beginn!, t.ende, zone),
        stunden2(t.summen.pause),
        h,
        stunden2(t.summen.kunde),
        stunden2(t.summen.fahrt),
        t.soll ? stunden2(t.soll) : null,
        t.kunden.join(', '),
        [t.endeFehlt ? 'Ende fehlt' : '', t.offen ? 'läuft' : '', ...t.hinweise.filter((x) => !/^Ende fehlt/.test(x))].filter(Boolean).join(' · '),
        [t.korrigiert ? 'korrigiert' : '', t.nachgereicht ? 'nachgereicht' : '', t.nachgetragen ? 'selbst nachgetragen' : '', t.gestrichen.length ? 'mit gestrichenen Blöcken' : ''].filter(Boolean).join(', '),
      ]);
    }
    for (const b of [...p.blocks].sort((a, c) => a.beginn.localeCompare(c.beginn))) {
      const row: (XlsxValue | XlsxCell)[] = [
        b.beginn,
        p.name,
        ART_LABEL[b.art],
        b.kunde ?? '',
        b.beginn,
        endeZelle(b.beginn, b.ende, zone),
        b.ende || istAktiv(b) ? stunden2(minutenOf(b, o.now)) : null,
        kennzeichen(b).join(' · '),
      ];
      if (istAktiv(b)) blockRows.push(row);
      else strichRows.push([...row, b.gestrichen_grund ?? '']);
    }
    summe = Math.round(summe * 100) / 100;
    gesamt += summe;
    jePerson.push([p.name, { v: summe, kind: 'dec2' }]);
  }
  const blockCols = [
    { header: 'Datum', kind: 'date' as const },
    { header: 'Person' },
    { header: 'Art' },
    { header: 'Kunde / Auftrag' },
    { header: 'Beginn', kind: 'time' as const },
    { header: 'Ende', kind: 'time' as const },
    { header: 'Stunden', kind: 'dec2' as const },
    { header: 'Kennzeichen' },
  ];
  const sheets: XlsxSheet[] = [
    {
      name: 'Tage',
      columns: [
        { header: 'Datum', kind: 'date' },
        { header: 'Person' },
        { header: 'Beginn', kind: 'time' },
        { header: 'Ende', kind: 'time' },
        { header: 'Pause (Std.)', kind: 'dec2' },
        { header: 'Arbeitszeit (Std.)', kind: 'dec2' },
        { header: 'davon beim Kunden (Std.)', kind: 'dec2' },
        { header: 'Fahrt & Sonstiges (Std.)', kind: 'dec2' },
        { header: 'Soll (Std.)', kind: 'dec2' },
        { header: 'Kunden' },
        { header: 'Hinweise' },
        { header: 'Kennzeichen' },
      ],
      rows: tageRows,
    },
    { name: 'Blöcke', columns: blockCols, rows: blockRows },
  ];
  if (strichRows.length) sheets.push({ name: 'Gestrichen', columns: [...blockCols, { header: 'Grund' }], rows: strichRows });
  sheets.push({
    name: 'Info',
    table: false,
    landscape: false,
    columns: [{ header: '', width: 28 }, { header: '', width: 90 }],
    rows: [
      [{ v: 'Laufzettel · Arbeitszeiten', bold: true }],
      [],
      [{ v: 'Betrieb', bold: true }, o.orgName],
      [{ v: 'Zeitraum', bold: true }, o.zeitraum],
      [{ v: 'Erstellt', bold: true }, fmtDateTime(new Date(o.now).toISOString())],
      [{ v: 'Stunden gesamt', bold: true }, { v: Math.round(gesamt * 100) / 100, kind: 'dec2' }],
      [],
      [{ v: 'Stunden je Person', bold: true }],
      ...jePerson.map(([n, v]) => [n, v]),
      [],
      [{ v: 'Hinweis', bold: true }, NOTE],
      [{ v: 'Arbeitszeit', bold: true }, 'Beginn bis Ende ohne Pausen; Fahrten zwischen Kunden zählen zur Arbeitszeit. Ein Arbeitstag gehört zum Tag seines Beginns. Stunden je Zeile auf 2 Stellen gerundet, Summen aus den gerundeten Tageszeilen.'],
      [{ v: 'Gestrichen', bold: true }, strichRows.length ? 'Gestrichene Blöcke stehen im eigenen Blatt und zählen nicht.' : 'keine'],
      [{ v: 'Ende fehlt', bold: true }, 'Offene Blöcke, deren Ende fehlt, zählen erst, wenn Chef oder Büro das Ende eintragen.'],
      [{ v: 'Grundlage', bold: true }, lawBuch(o.land) + (o.ohneLand ? '. Für den Betrieb ist kein Land gewählt, deshalb ohne Feiertage, Soll und Gesetzes-Hinweise.' : '')],
    ],
  });
  return sheets;
}
