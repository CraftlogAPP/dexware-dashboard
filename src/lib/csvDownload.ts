// CSV-Datei speichern — Baustein für alle App-Bereiche des Dashboards (wie downloadXlsx in xlsx.ts).
// Jede Liste, die es schon als Excel gibt, wird mit EINER Zeile auch zur CSV-Datei:
//   await downloadCsv(name, sheets[0]);                    // Datei = erstes Blatt (meist die Einzelliste)
// Knopf dazu: <ExcelButton art="csv" onExport={…} /> (components/ExcelButton.tsx) — gleiche Warte-, Doppelklick- und
// Hinweis-Logik wie der Excel-Knopf. Format (Semikolon, Dezimalkomma, UTF-8 mit BOM, Schutz vor Formeln): lib/csv.ts.
import { CSV_MIME, sheetToCsv } from './csv';
import { downloadBytes, safeFileName, type XlsxSheet } from './xlsx';

/** Fertigen CSV-Text (mit BOM, aus sheetToCsv) speichern — Name ohne Endung (wird gesäubert). */
export function saveCsvText(fileName: string, csv: string): void {
  downloadBytes(`${safeFileName(fileName)}.csv`, new TextEncoder().encode(csv), CSV_MIME);
}

/** Ein Excel-Blatt als CSV-Datei speichern. `timeZone` wie beim Excel-Export (Standard Europe/Berlin). */
export function downloadCsv(fileName: string, sheet: XlsxSheet, opts: { timeZone?: string } = {}): void {
  saveCsvText(fileName, sheetToCsv(sheet, opts));
}
