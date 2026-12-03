// CSV aus einem Excel-Blatt (src/lib/xlsx.ts XlsxSheet) — für Programme, die nur CSV einlesen (Lohn, Rechnung).
// Format wie es Excel und die üblichen deutschen Programme erwarten:
//   • Trennzeichen Semikolon, Zeilenende CRLF, UTF-8 MIT BOM (sonst zeigt Excel Umlaute falsch)
//   • Dezimalkomma ohne Tausenderpunkt („1,25“), Datum TT.MM.JJJJ, Uhrzeit HH:MM, Zeitpunkt „TT.MM.JJJJ HH:MM“ —
//     ISO-Zeitpunkte als Wanduhrzeit in `timeZone` (wie im Excel-Export), reine Kalendertage ohne Zeitzone
//   • Felder mit ; " Zeilenumbruch oder Leerzeichen am Rand in Anführungszeichen ("" für ")
//   • Texte, die mit = + - @ Tab oder CR beginnen, bekommen ein ' davor — Excel würde sie sonst als Formel ausführen
//     (CSV-Injection; z. B. eine Notiz „=HYPERLINK(…)“). Zahlen-Spalten sind echte Zahlen und bleiben unverändert.
// Bewusst ohne Laufzeit-Imports (nur Typen): lässt sich in Node-Tests direkt laden.

import type { XlsxCell, XlsxKind, XlsxSheet, XlsxValue } from './xlsx';

export const CSV_MIME = 'text/csv;charset=utf-8';
export const CSV_BOM = '﻿';

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function teile(ms: number, timeZone: string): Record<string, string> {
  let f = fmtCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    fmtCache.set(timeZone, f);
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(new Date(ms))) if (part.type !== 'literal') p[part.type] = part.value;
  if (p.hour === '24') p.hour = '00';
  return p;
}

/** Datum/Zeit eines Werts als Text; nicht lesbar → der Wert selbst (nie still leer). */
export function csvZeit(v: string, kind: 'date' | 'time' | 'datetime', timeZone: string): string {
  const tag = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (tag) return kind === 'time' ? '' : `${tag[3]}.${tag[2]}.${tag[1]}`;
  const ms = Date.parse(v);
  if (!Number.isFinite(ms)) return v;
  const p = teile(ms, timeZone);
  const d = `${p.day}.${p.month}.${p.year}`;
  const t = `${p.hour}:${p.minute}`;
  return kind === 'date' ? d : kind === 'time' ? t : `${d} ${t}`;
}

/** Zahl mit Dezimalkomma, ohne Tausenderpunkt. */
export function csvZahl(n: number, kind: XlsxKind): string {
  if (!Number.isFinite(n)) return '';
  const s = kind === 'int' ? String(Math.round(n)) : kind === 'dec1' ? n.toFixed(1) : kind === 'dec2' ? n.toFixed(2) : String(n);
  return s.replace('.', ',');
}

/** Ein Feld: formatieren, gegen Formeln schützen, bei Bedarf in Anführungszeichen. */
export function csvFeld(raw: XlsxValue | XlsxCell, colKind: XlsxKind, timeZone: string): string {
  const c: XlsxCell = raw !== null && typeof raw === 'object' ? raw : { v: raw };
  const kind = c.kind ?? colKind;
  const v = c.v;
  if (v === null || v === undefined || v === '') return '';
  let s: string;
  let text = false;
  if ((kind === 'date' || kind === 'time' || kind === 'datetime') && typeof v === 'string') s = csvZeit(v, kind, timeZone);
  else if (kind !== 'text' && typeof v === 'number') s = csvZahl(v, kind);
  else {
    s = String(v).replace(/\r\n?/g, '\n');
    text = true;
  }
  // „-2 °C · …“ (Wetter) lesbar halten: führendes Minus vor einer Ziffer als echtes Minuszeichen (U+2212) — Excel rechnet
  // damit nie, ein ' davor wäre in jeder Zeile sichtbar
  if (text && /^-\d/.test(s)) s = `−${s.slice(1)}`;
  if (text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n\r]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Ganzes Blatt als CSV-Text (mit BOM, Kopfzeile aus den Spalten). */
export function sheetToCsv(sheet: XlsxSheet, opts: { timeZone?: string } = {}): string {
  const tz = opts.timeZone ?? 'Europe/Berlin';
  const kinds = sheet.columns.map((c) => c.kind ?? 'text');
  const zeilen = [
    sheet.columns.map((c) => csvFeld(c.header, 'text', tz)).join(';'),
    ...sheet.rows.map((r) => sheet.columns.map((_, i) => csvFeld(r[i], kinds[i], tz)).join(';')),
  ];
  return CSV_BOM + zeilen.join('\r\n') + '\r\n';
}
