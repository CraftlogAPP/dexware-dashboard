// WinterDex — gemeinsame Schritte der Excel-Knöpfe (Einsätze, Strecken, Strecke, Objekte).
import type { SupabaseClient } from '@supabase/supabase-js';
import { downloadXlsx, ExportNotice, type XlsxSheet } from '../lib/xlsx';
import { saveCsvText } from '../lib/csvDownload';
import { EXPORT_TZ, type ExportPeriod } from './exportLists';
import { fetchOrgPro, PRO_HOW, PRO_MAILTO } from './pro';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

/** Zeitraum aus den Filterfeldern prüfen (yyyy-mm-dd, lokale Kalendertage). */
export function checkPeriod(from: string, to: string): ExportPeriod {
  if (!from || !to) throw new ExportNotice($t('wd.exportActions.bitteVonUndBis'));
  if (from > to) throw new ExportNotice($t('wd.exportActions.vonLiegtNachBis'));
  return { from, to };
}

/** Einsatz- und Fahrtenliste gehören zu Pro (Server-Auskunft; unklar = erlaubt, wie überall). */
export async function requirePro(sb: SupabaseClient): Promise<void> {
  if (await fetchOrgPro(sb)) return;
  throw new ExportNotice($t('wd.exportActions.dieExcelListeZum', { PRO_HOW }), {
    href: PRO_MAILTO,
    label: $t('wd.exportActions.eMailSchreiben'),
  });
}

/** CSV-Datei speichern (Text mit BOM aus lib/csv) — Name ohne Endung. */
export function saveCsv(fileName: string, csv: string): void {
  saveCsvText(fileName, csv);
}

/** Datei speichern — Name ohne Endung, z. B. „WinterDex_Einsaetze_2026-11-01_bis_2026-11-22“. */
export function saveSheets(fileName: string, title: string, sheets: XlsxSheet[], zone: string = EXPORT_TZ): Promise<void> {
  return downloadXlsx(fileName, sheets, { title, creator: 'Dexware WinterDex', timeZone: zone });
}
