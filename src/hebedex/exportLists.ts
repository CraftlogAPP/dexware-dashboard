// HebeDex — Excel-Listen im Dashboard: Prüfbuch-Übersicht (alle Anschlag-, Lastaufnahme- und Zurrmittel mit
// wiederkehrender Prüfung, Rissprüfung der Ketten und offenen Mängeln) und Prüfungen im Zeitraum (mit Messwerten des
// Ablegereife-Rechners). Reine Logik ohne React; Aufbau der Blätter in lib/pruefExport.ts.
// Fristen mit den HebeDex-Helfern wie Übersicht und Standort-Seite (types.ts → expertDue, crackDue):
// DE/CH 12 Monate, AT spätestens nach 15 Monaten bzw. am 31.12. des Folgejahres; Rundstahlketten Rissprüfung alle 3 Jahre.
// Andere Länder je nach Teil-Typ (recht.ts), dort ohne Frist für die Rissprüfung.

import {
  buildInspectionList,
  buildPruefbuch,
  exportInspectionList,
  exportPruefbuch,
  type InspectionListInput,
  type PruefbuchInput,
  type PruefExportSpec,
} from '../lib/pruefExport';
import type { XlsxSheet } from '../lib/xlsx';
import { abstandText, istDach, landVon } from '../pruefen/abstand';
import { angabenLand, angabenLesen, angabenZeilen, hatMangel } from './berichtAngaben';
import { checklistSummary } from './labels';
import { RECHT } from './recht';
import { HEBEDEX_VOR_ORT } from './vorOrt';
import {
  CRACK_INTERVAL_YEARS,
  INSPECTION_LABELS,
  INSPECTION_SHORT,
  ITEM_KINDS,
  ROPE_KIND_LABELS,
  crackDue,
  expertDue,
  kindInfo,
  measureResult,
  mitRissfrist,
  type Defect,
  type Inspection,
  type LiftingItem,
} from './types';

/** Land des Betriebs aus der org-Zeile — für die Frist der wiederkehrenden Prüfung. */
const landOf = (org: Record<string, unknown>) => (typeof org.land === 'string' ? org.land : null);

/** „alle 6 Monate (Anschlag- und Lastaufnahmemittel), sonst alle 12 Monate“ — null, wenn das Land keine eigene Frist hat */
function landFrist(land: string | null | undefined): string | null {
  const l = landVon({ land });
  const v = l && !istDach(l) ? RECHT[l]?.vorgabe?.expert : undefined;
  if (!v) return null;
  const arten = v.gilt ?? [];
  const anschlag = ITEM_KINDS.filter((k) => !k.lashing && k.id !== 'hoist' && k.id !== 'other');
  const wer = anschlag.every((k) => arten.includes(k.id)) ? 'Anschlag- und Lastaufnahmemittel' : arten.map((k) => kindInfo(k).label).join(', ');
  return wer ? `${abstandText(v)} (${wer}), sonst alle 12 Monate` : abstandText(v);
}

export const HEBEDEX_EXPORT: PruefExportSpec<LiftingItem, Inspection> = {
  cfg: HEBEDEX_VOR_ORT,
  kindLabels: INSPECTION_LABELS,
  dueName: INSPECTION_SHORT.expert,
  bookName: 'Prüfbuch',
  retiredHeader: 'Ausgesondert',
  unitColumns: [
    { header: 'Typ' },
    { header: 'Tragfähigkeit WLL / Zurrkraft LC (kg)', kind: 'int' },
    { header: 'Nutzlänge (m)' },
    { header: 'Nenndicke / Seildurchmesser (mm)' },
    { header: 'Drahtseil-Bauart' },
    { header: 'Farbe' },
    { header: 'Hersteller' },
    { header: 'Etikett- / Seriennummer' },
    { header: 'Herstelljahr' },
    { header: 'Ausgesondert am', kind: 'date' },
    { header: 'Grund der Aussonderung' },
    { header: 'Beispieldaten' },
  ],
  unitCells: (e) => [
    kindInfo(e.kind).label,
    e.wll_kg,
    e.length_m,
    e.nominal_mm,
    e.rope_kind ? ROPE_KIND_LABELS[e.rope_kind] : null,
    e.color,
    e.manufacturer,
    e.serial_no,
    e.build_year,
    e.retired ? e.retired_at : null,
    e.retired ? e.retire_reason : null,
    e.is_demo ? 'ja' : 'nein',
  ],
  // wie der PDF-Bericht: Kurzfassung mit der Checkliste des Teil-Typs; gezählt werden alle Punkte mit „Mangel“
  result: (i, item) => {
    const list = i.checklist ?? {};
    return { summary: checklistSummary(list, item?.kind), defects: Object.values(list).filter((v) => v === 'defect').length };
  },
  unitDue: (item, { org, lastOf, plan }) => expertDue(lastOf('expert'), landOf(org), item.kind, plan),
  dueRuleShort: (org) => (landOf(org) === 'AT' ? 'jedes Kalenderjahr, max. 15 Monate' : (landFrist(landOf(org)) ?? 'alle 12 Monate')),
  // nur Typen mit Rissprüfung (Rundstahlkette); ohne Rissprüfung zählt Herstelljahr bzw. Anlagedatum (crackDue)
  secondDue: {
    label: 'Rissprüfung',
    rule: `Ketten, alle ${CRACK_INTERVAL_YEARS} Jahre`,
    due: (e, { org, lastOf }) => crackDue(e, lastOf('crack'), landOf(org)),
    fuer: (org) => mitRissfrist(landOf(org)),
  },
  inspectionExtra: {
    columns: [{ header: 'Messwerte (Ablegereife-Rechner)' }],
    cells: (i, item) => {
      const m = item ? measureResult(item, i.measurements) : undefined;
      return [m ? `${m.text}${m.red ? ' — Ablegekriterium erreicht' : ''}` : null];
    },
  },
  // Großbritannien und Irland: was das Gesetz im Prüfbericht verlangt
  inspectionLand: {
    header: 'Angaben für den Bericht',
    fuer: (org) => angabenLand(org.land, { type: 'expert' }, null) !== null,
    cell: (i, item, org) => {
      const land = angabenLand(org.land, i, item?.kind);
      if (!land) return null;
      const mangel = hatMangel(i) || !!angabenLesen(i.measurements).gefahr;
      return angabenZeilen(land, i, { mangel, kind: item?.kind, betrieb: org.name }).map(([text, wert]) => `${text}: ${wert.replace(/\n/g, ', ')}`).join('; ');
    },
  },
  dueRuleText: (org) =>
    org.land === 'AT'
      ? 'Wiederkehrende Prüfung mindestens einmal im Kalenderjahr, höchstens 15 Monate Abstand — fällig am früheren Termin von „letzte gültige Prüfung + 15 Monate“ und 31.12. des Folgejahres (AM-VO § 8)'
      : `Wiederkehrende Prüfung ${landFrist(org.land) ?? 'alle 12 Monate'} ab der letzten gültigen Prüfung dieser Art${landVon({ land: org.land }) === 'GB' ? ', mit Prüfplan zum Termin aus dem Plan' : ''}`,
  extraRules: (org) =>
    mitRissfrist(org.land)
      ? [
          [
            'Rissprüfung',
            `nur Rundstahlketten: alle ${CRACK_INTERVAL_YEARS} Jahre ab der letzten gültigen Rissprüfung, ohne Rissprüfung ab Herstelljahr bzw. Anlagedatum.`,
          ],
        ]
      : [],
};

type BookInput = PruefbuchInput<LiftingItem, Inspection, Defect>;
type ListInput = InspectionListInput<LiftingItem, Inspection>;

export const pruefbuchSheets = (input: BookInput): XlsxSheet[] => buildPruefbuch(HEBEDEX_EXPORT, input);
export const inspectionSheets = (input: ListInput): XlsxSheet[] => buildInspectionList(HEBEDEX_EXPORT, input);
/** „HebeDex_Pruefbuch_<heute>.xlsx“ */
export const savePruefbuch = (input: BookInput): Promise<void> => exportPruefbuch(HEBEDEX_EXPORT, input);
/** „HebeDex_Pruefungen_<von>_bis_<bis>.xlsx“ */
export const saveInspections = (input: ListInput): Promise<void> => exportInspectionList(HEBEDEX_EXPORT, input);
