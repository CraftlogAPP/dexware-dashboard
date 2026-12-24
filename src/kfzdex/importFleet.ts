// KfzDex — Fahrzeuge bzw. Fahrer aus einer Excel-/CSV-Liste übernehmen (zwei Adapter, je ein Knopf auf der Seite
// „Fahrzeuge“ bzw. „Fahrer“). Gegenstück zur Fuhrpark-Liste (exportLists.ts → fleetSheets): die Spalten der Blätter
// „Fahrzeuge“ und „Fahrer“ werden wieder erkannt. Reine Logik ohne React; Oberfläche components/ImportWizard.tsx,
// Lesen der Liste lib/tableImport.ts.
//
// Regeln:
//  - Pflicht: Kennzeichen bzw. Name. Kennzeichen werden wie in der App groß geschrieben und zum Vergleichen ohne
//    Leer- und Bindestriche verglichen („W-12345 A“ = „w 12345a“); widersprechen sich die Bezirke vor dem Trennzeichen
//    („M-AB 123“ / „MA-B 123“), sind es zwei Fahrzeuge. Fahrernamen in beliebiger Wortfolge („Huber, Max“ = „Max Huber“).
//  - Schon vorhanden = gleiches Kennzeichen bzw. gleicher Name im Betrieb (abgewählt, anhakbar — die App fragt beim
//    doppelten Kennzeichen auch nur nach). Doppelte Zeilen in der Liste: nur die erste ist angehakt.
//  - „Letzte UVV“ / „Letzte Kontrolle“ legen KEINE Prüfung bzw. Kontrolle an (Nachweise entstehen nur in der App bzw.
//    „Vor Ort“). Das Datum wird wie im Formular in „Letzte bestandene UVV“ bzw. „Letzte Führerscheinkontrolle“
//    eingetragen (Fahrzeug und Fahrer haben kein Notizfeld; App und Dashboard bieten genau dieses Feld beim Anlegen an),
//    daraus rechnet KfzDex die Fälligkeit. Ein Datum in der Zukunft wird wie in der App nicht übernommen.
//  - Gratis-Grenze wie beim Anlegen von Hand (vorOrt/backend.ts → fleetGate): 1 Fahrzeug, 2 Fahrer (alle zählen).
//  - Rechte wie Formular und Server: jedes Mitglied des Betriebs darf Fahrzeuge und Fahrer anlegen.
//  - Geschrieben wird EXAKT wie die Formulare (api.ts → vehicleRow/driverRow), mit festen ids.

import type { SupabaseClient } from '@supabase/supabase-js';
import { todayLocalISO } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { orgProFuerGrenze } from '../lib/proStand';
import {
  cap,
  cellOf,
  countStatus,
  dataRows,
  headerKey,
  insertInChunks,
  oneLine,
  type ImportAdapter,
  type ImportField,
  type ImportPlan,
  type ImportPlanRow,
  type ImportResult,
  type Mapping,
  type Table,
} from '../lib/tableImport';
import { textOrNull } from '../lib/importValues';
import { downloadXlsx, type XlsxSheet } from '../lib/xlsx';
import { norm } from '../installateurdex/importer';
import {
  driverRow,
  fetchDrivers,
  fetchVehicles,
  insertDrivers,
  insertVehicles,
  normPlate,
  vehicleRow,
  type DriverInput,
  type DriverRow,
  type VehicleInput,
  type VehicleRow,
} from './api';
import { kontrolleAlleMonate } from './due';
import { GATE_TEXT, fleetGate } from './vorOrt/backend';
import { FREE_LIMITS, UVV_INTERVAL_MONTHS } from './vorOrt/rows';
import { aktivAusZelle, kopfDeutsch, lateinisch, monateAusZelle, tagAusZelle, tagText, typAusZelle, vergleichsform } from './importSprachen';
import { VEHICLE_TYPE_LABEL, type Driver, type Vehicle, type VehicleType } from './types';
import { $gebiet, $sprache, $t } from '../i18n/index.ts';
import { kopfForm } from '../i18n/spalten.ts';
import '../i18n/de/kd.ts';

/** Der Vorspann der Server-Meldung (api.ts → insertVehicles/insertDrivers) steht schon über der Liste */
const STRIP = /^[^:]+ konnten nicht angelegt werden: /;
const vorspann = (kind: FleetKind): RegExp => {
  if ($sprache() === 'de') return STRIP;
  const satz = kind === 'vehicle' ? $t('kd.api.fahrzeugeKonntenNichtAngelegt') : $t('kd.api.fahrerKonntenNichtAngelegt');
  return new RegExp(`^${satz.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: `);
};

// ============================================================================ Werte

/** Kennzeichen aus der Liste — dieselbe Schreibweise wie Formular und App (api.ts → normPlate). */
export const cleanPlate = (raw: string) => cap(normPlate(oneLine(raw)), 30);

/** Vergleichsform eines Kennzeichens: nur Buchstaben/Ziffern („W-12345 A“ → „w12345a“). */
export const plateKey = (p: string) => norm(lateinisch(p)).replace(/[^a-z0-9]/g, '');

/** Bezirk vor dem ersten Trenner („M-AB 123“ → „m“, „GU 123 AB“ → „gu“) — ohne Trenner unbekannt. */
function plateRegion(p: string): string | null {
  const m = /^\s*([a-zäöü]{1,3})\s*[-–.\s]/i.exec(lateinisch(p));
  return m ? norm(m[1]) : null;
}

/** Gleiches Kennzeichen? Gleiche Zeichenfolge — außer die Bezirke widersprechen sich („M-AB 123“ ≠ „MA-B 123“). */
export function samePlate(a: string, b: string): boolean {
  if (plateKey(a) !== plateKey(b) || !plateKey(a)) return false;
  const ra = plateRegion(a);
  const rb = plateRegion(b);
  return !(ra && rb && ra !== rb);
}

/** Vergleichsform eines Namens: Wörter sortiert („Huber, Max“ = „Max Huber“). */
export const personKey = (name: string) => vergleichsform(name).split(' ').filter(Boolean).sort().join(' ');

const TYPE_OPTIONS = (Object.keys(VEHICLE_TYPE_LABEL) as VehicleType[]).map((t) => ({ value: t, get label() { return VEHICLE_TYPE_LABEL[t]; } }));
/** Vorgabe des Formulars „Fahrzeug anlegen“ */
export const VEHICLE_TYPE_DEFAULT: VehicleType = 'pkw';

/** Andere Schreibweisen der Fahrzeugtypen (Fuhrpark-Listen, Fahrzeugschein-Klassen) */
const TYPE_SYNONYMS: Record<VehicleType, string[]> = {
  pkw: ['pkw', 'auto', 'personenkraftwagen', 'personenwagen', 'kombi', 'limousine', 'suv', 'kleinwagen', 'dienstwagen', 'firmenwagen', 'eauto', 'elektroauto', 'm1'],
  transporter: ['transporter', 'kleintransporter', 'lieferwagen', 'kastenwagen', 'kleinbus', 'minibus', 'bus', 'autobus', 'van', 'sprinter', 'pritschenwagen', 'kleinlaster', 'n1'],
  lkw: ['lkw', 'lastkraftwagen', 'lastwagen', 'laster', 'sattelzug', 'sattelzugmaschine', 'zugmaschine', 'kipper', 'muellwagen', 'n2', 'n3'],
  anhaenger: ['anhaenger', 'haenger', 'auflieger', 'sattelauflieger', 'trailer', 'wohnwagen', 'caravan', 'tieflader', 'o1', 'o2', 'o3', 'o4'],
  stapler: ['stapler', 'gabelstapler', 'flurfoerderzeug', 'hubwagen', 'elektrostapler', 'dieselstapler', 'teleskopstapler', 'hochhubwagen', 'kommissionierer'],
  sonstig: ['sonstiges', 'sonstige', 'sonstig', 'andere', 'anderes', 'traktor', 'bagger', 'radlader', 'arbeitsmaschine', 'kehrmaschine', 'motorrad', 'quad'],
};

/** Ein Datum aus der Liste für „Letzte UVV“ / „Letzte Kontrolle“ / „Erstzulassung“: ISO-Tag oder Hinweis. */
function pastDay(raw: string, label: string, hints: string[]): string | null {
  const t = oneLine(raw);
  if (!t) return null;
  const d = tagAusZelle(t);
  if (!d) {
    hints.push($t('kd.importFleet.istKeinDatumLeer', { label, t }));
    return null;
  }
  if (d > todayLocalISO()) {
    hints.push($t('kd.importFleet.liegtInDerZukunft', { label, dayText: tagText(d) }));
    return null;
  }
  return d;
}

/** Steht `part` als ganze Wörter in `text`? („VW“ in „VW Crafter“ ja, „MAN“ in „Mannschaftsbus“ nein) */
const hasWords = (text: string, part: string) => ` ${vergleichsform(text)} `.includes(` ${vergleichsform(part)} `);

/** Sieht die Kopfzeile nach dem anderen Blatt aus? (Fahrer-Liste beim Fahrzeug-Import und umgekehrt) */
const headerHas = (header: string[], keys: string[]) => header.some((h) => keys.includes(headerKey(h)));

// ============================================================================ Fahrzeuge

export const V = { plate: 'plate', name: 'name', make: 'make', type: 'type', first: 'first_registration', uvv: 'last_uvv' } as const;

/** Felder in der Reihenfolge des Formulars — Überschriften wie Formular und Fuhrpark-Liste (Blatt „Fahrzeuge“) */
export const VEHICLE_FIELDS: ImportField[] = [
  {
    key: V.plate,
    get label() { return $t('kd.importFleet.kennzeichen'); },
    get hint() { return $t('kd.importFleet.pflicht'); },
    exact: ['kennzeichen', 'amtlicheskennzeichen', 'kfzkennzeichen', 'polizeilicheskennzeichen', 'nummernschild', 'kennz', 'kfzkennz', 'kfz', 'kfznummer'],
    prefix: ['kennzeichen', 'amtlkennz', 'kfzkennz'],
  },
  {
    key: V.name,
    get label() { return $t('kd.importFleet.bezeichnung'); },
    get hint() { return $t('kd.importFleet.zBSprinterBau'); },
    exact: ['bezeichnung', 'fahrzeugbezeichnung', 'fahrzeug', 'name', 'modell', 'markemodell', 'handelsbezeichnung', 'typbezeichnung', 'fahrzeugname'],
    prefix: ['bezeichnung', 'fahrzeugbez', 'modell'],
  },
  {
    key: V.make,
    get label() { return $t('kd.importFleet.marke'); },
    get hint() { return $t('kd.importFleet.kommtVorDieBezeichnung'); },
    exact: ['marke', 'hersteller', 'fabrikat'],
    prefix: ['marke', 'hersteller'],
  },
  {
    key: V.type,
    get label() { return $t('kd.importFleet.typ'); },
    get hint() { return $t('kd.importFleet.pkwTransporterLkwAnhaenger'); },
    exact: ['typ', 'fahrzeugtyp', 'art', 'fahrzeugart', 'kategorie', 'fahrzeugklasse', 'fahrzeugkategorie', 'aufbau'],
    prefix: ['fahrzeugtyp', 'fahrzeugart'],
  },
  {
    key: V.first,
    get label() { return $t('kd.importFleet.erstzulassung'); },
    exact: ['erstzulassung', 'ez', 'erstzulassungam', 'datumerstzulassung', 'zulassung', 'zugelassen', 'zulassungsdatum', 'erstezulassung'],
    prefix: ['erstzulassung', 'zulassung'],
  },
  {
    key: V.uvv,
    get label() { return $t('kd.importFleet.letzteUvvBestanden'); },
    get hint() { return $t('kd.importFleet.wieImFormularLetzte'); },
    exact: ['letzteuvvbestanden', 'letzteuvv', 'letztebestandeneuvv', 'uvv', 'uvvam', 'uvvpruefung', 'letzteuvvpruefung', 'uvvgeprueftam', 'uvvzuletzt', 'uvvdatum', 'datumuvv', 'letzteuvvam'],
    prefix: ['letzteuvv', 'letztebestandeneuvv', 'uvvpruef', 'uvvgeprueft'],
    weak: ['letztepruefung', 'zuletztgeprueft'],
    notIf: /faellig|naechste|anzahl|pruefungen|ergebnis/,
  },
];

/** Überschrift einer Fahrzeug-Liste in einer anderen Sprache → deutsche (Vorlage und Fuhrpark-Liste aus KfzDex, übliche Namen) */
export const kopfFahrzeug = (h: string): string => kopfDeutsch(() => VEHICLE_FIELDS.map((f) => f.label), h);

export interface VehiclePlanArgs {
  table: Pick<Table, 'rows' | 'lines'>;
  hasHeader: boolean;
  mapping: Mapping;
  vehicles: readonly Vehicle[];
}

export function planVehicles(args: VehiclePlanArgs): ImportPlan<VehicleInput> {
  const typeColumn = args.mapping[V.type] !== undefined;
  const inFile: { plate: string; line: number }[] = [];
  const rows = dataRows(args.table, args.hasHeader).map(({ cells, line }, i): ImportPlanRow<VehicleInput> => {
    const get = (key: string) => cellOf(cells, args.mapping, key);
    const plate = cleanPlate(get(V.plate));
    const row: ImportPlanRow<VehicleInput> = { i, line, status: 'ok', reason: '', title: plate, sub: '', cells: ['', ''], hints: [], payload: null };
    if (!plate) {
      row.status = 'skip';
      row.reason = $t('kd.importFleet.kennzeichenFehlt');
      row.title = cap(oneLine(get(V.name)), 120);
      return row;
    }
    // Bezeichnung: Marke davor, wenn sie nicht schon drinsteht („VW“ + „Crafter“ → „VW Crafter“)
    const nameCell = oneLine(get(V.name));
    const make = oneLine(get(V.make));
    const name = textOrNull(make && !hasWords(nameCell, make) ? `${make} ${nameCell}` : nameCell, 120);
    const typeRaw = oneLine(get(V.type));
    const t = typAusZelle(typeRaw, TYPE_OPTIONS, TYPE_SYNONYMS, 'sonstig');
    const type: VehicleType = t.how === 'empty' ? VEHICLE_TYPE_DEFAULT : (t.value as VehicleType);
    if (t.how === 'unknown') row.hints.push($t('kd.importFleet.typUnbekannt', { typeRaw, sonstig: VEHICLE_TYPE_LABEL.sonstig }));
    if (t.how === 'empty' && typeColumn) row.hints.push($t('kd.importFleet.typFehlt', { w: VEHICLE_TYPE_LABEL[VEHICLE_TYPE_DEFAULT] }));
    const input: VehicleInput = {
      plate,
      name,
      type,
      first_registration: pastDay(get(V.first), $t('kd.importFleet.erstzulassung'), row.hints),
      last_uvv: pastDay(get(V.uvv), $t('kd.importFleet.letzteUvv'), row.hints),
    };
    row.sub = name ?? '';
    row.cells = [VEHICLE_TYPE_LABEL[type], input.last_uvv ? tagText(input.last_uvv) : ''];
    row.payload = input;

    if (args.vehicles.some((v) => samePlate(v.plate, plate))) {
      row.status = 'exists';
      row.reason = $t('kd.importFleet.schonVorhanden');
      return row;
    }
    const twin = inFile.find((x) => samePlate(x.plate, plate));
    if (twin) {
      row.status = 'dup';
      row.reason = $t('kd.importFleet.doppeltInDerListe', { line: twin.line });
      return row;
    }
    inFile.push({ plate, line });
    return row;
  });
  const notes: string[] = [];
  const header = args.hasHeader ? (args.table.rows[0] ?? []) : [];
  if (args.mapping[V.plate] === undefined && headerHas(header.map(kopfFahrer), ['fahrer', 'fahrername', 'vorname', 'nachname', 'fuehrerscheinklassen', 'letztekontrolle'])) {
    notes.push($t('kd.importFleet.dasSiehtNachEiner'));
  }
  if (!typeColumn && rows.some((r) => r.payload)) {
    notes.push($t('kd.importFleet.dieListeHatKeine', { w: VEHICLE_TYPE_LABEL[VEHICLE_TYPE_DEFAULT] }));
  }
  return { rows, count: countStatus(rows), notes };
}

// ============================================================================ Fahrer

export const D = { name: 'name', first: 'firstName', classes: 'license_classes', interval: 'check_interval_months', last: 'last_check', active: 'active' } as const;

/** Vorgabe des Formulars „Fahrer anlegen“ */
export const CHECK_INTERVAL_DEFAULT = 6;

export const DRIVER_FIELDS: ImportField[] = [
  {
    key: D.name,
    get label() { return $t('kd.importFleet.name'); },
    get hint() { return $t('kd.importFleet.pflicht'); },
    exact: ['name', 'fahrer', 'fahrername', 'fahrerin', 'mitarbeiter', 'mitarbeitername', 'mitarbeiterin', 'vornamenachname', 'nachnamevorname', 'vollername', 'nachname', 'familienname', 'zuname', 'person'],
    prefix: ['fahrername', 'name', 'mitarbeitername'],
    notIf: /kennzeichen|fahrzeug|firma|kontrolliert|kunde/,
  },
  {
    key: D.first,
    get label() { return $t('kd.importFleet.vorname'); },
    get hint() { return $t('kd.importFleet.wirdVorDenNamen'); },
    exact: ['vorname', 'vornamen', 'rufname'],
  },
  {
    key: D.classes,
    get label() { return $t('kd.importFleet.fuehrerscheinklassen'); },
    get hint() { return $t('kd.dialogs.zBBBEC1'); },
    exact: ['fuehrerscheinklassen', 'fuehrerscheinklasse', 'klassen', 'klasse', 'fsklassen', 'fsklasse', 'fuehrerschein', 'fahrerlaubnisklassen', 'fahrerlaubnis', 'fahrerlaubnisklasse'],
    prefix: ['fuehrerscheinkl', 'fahrerlaubnis', 'klasse'],
    notIf: /datum|gueltig|bis$|kontrolle|nummer|nr$|ausgestellt/,
  },
  {
    key: D.interval,
    get label() { return $t('kd.importFleet.intervallMonate'); },
    get hint() { return $t('kd.importFleet.leerMonateWieIm', { CHECK_INTERVAL_DEFAULT }); },
    exact: ['intervallmonate', 'intervall', 'kontrollintervall', 'kontrollintervallmonate', 'pruefintervall', 'pruefintervallmonate', 'turnus', 'kontrollturnus'],
    prefix: ['intervall', 'kontrollintervall'],
  },
  {
    key: D.last,
    get label() { return $t('kd.importFleet.letzteKontrolle'); },
    get hint() { return $t('kd.importFleet.wieImFormularLetzte2'); },
    exact: ['letztekontrolle', 'letztefuehrerscheinkontrolle', 'fuehrerscheinkontrolle', 'zuletztkontrolliert', 'kontrolliertam', 'letztekontrolleam', 'kontrolldatum', 'letzteskontrolldatum', 'datumletztekontrolle'],
    prefix: ['letztekontrolle', 'letztefuehrerscheinkontrolle'],
    weak: ['letztepruefung', 'geprueftam'],
    notIf: /faellig|naechste|von$|durch/,
  },
  {
    key: D.active,
    get label() { return $t('kd.importFleet.aktiv'); },
    get hint() { return $t('kd.importFleet.leerAktivInaktivOder'); },
    exact: ['aktiv', 'aktivinaktiv', 'status', 'beschaeftigt'],
  },
];

/** wie kopfFahrzeug, für die Fahrer-Liste */
export const kopfFahrer = (h: string): string => kopfDeutsch(() => [...DRIVER_FIELDS.map((f) => f.label), $t('kd.importFleet.nachname')], h);

/** „Aktiv“-Spalte: aktiv/ja/x → true, inaktiv/nein/ausgeschieden → false, leer → true (wie das Formular), sonst null. */
export function activeOf(raw: string): boolean | null {
  const k = headerKey(raw);
  if (!kopfForm(raw) || (k && ['aktiv', 'ja', 'j', 'x', 'yes', '1', 'true', 'wahr', 'beschaeftigt', 'imdienst'].includes(k))) return true;
  if (['inaktiv', 'nein', 'n', 'no', '0', 'false', 'falsch', 'ausgeschieden', 'ehemalig', 'nichtaktiv', 'gekuendigt', 'ruhend'].includes(k)) return false;
  return aktivAusZelle(raw, [$t('kd.importFleet.wertAktiv'), $t('kd.importFleet.wertInaktiv')]);
}

/** Führerscheinklassen ordnen: „b/be/c1“ → „B, BE, C1“; Freitext bleibt, wie er ist. */
export function licenseClassesOf(raw: string): string | null {
  const t = oneLine(raw);
  if (!t) return null;
  if (/^[a-z0-9]{1,4}(?:\s*[,;/+&]\s*[a-z0-9]{1,4}|\s+[a-z0-9]{1,4})*$/i.test(t)) {
    return cap(t.split(/[\s,;/+&]+/).filter(Boolean).map((c) => c.toUpperCase()).join(', '), 60);
  }
  return cap(t, 60);
}

export interface DriverPlanArgs {
  table: Pick<Table, 'rows' | 'lines'>;
  hasHeader: boolean;
  mapping: Mapping;
  drivers: readonly Driver[];
}

export function planDrivers(args: DriverPlanArgs): ImportPlan<DriverInput> {
  const known = new Set(args.drivers.map((d) => personKey(d.name)));
  const inFile = new Map<string, number>();
  const rows = dataRows(args.table, args.hasHeader).map(({ cells, line }, i): ImportPlanRow<DriverInput> => {
    const get = (key: string) => cellOf(cells, args.mapping, key);
    // Vorname davor, wenn er nicht schon im Namen steht („Max“ + „Huber“ → „Max Huber“)
    const last = oneLine(get(D.name));
    const first = oneLine(get(D.first));
    const full = first && !hasWords(last, first) ? `${first} ${last}`.trim() : last || first;
    const name = cap(full, 120);
    const row: ImportPlanRow<DriverInput> = { i, line, status: 'ok', reason: '', title: name, sub: '', cells: ['', ''], hints: [], payload: null };
    if (!name) {
      row.status = 'skip';
      row.reason = $t('kd.importFleet.nameFehlt');
      return row;
    }
    const intervalRaw = oneLine(get(D.interval));
    let interval = CHECK_INTERVAL_DEFAULT;
    if (intervalRaw) {
      const n = monateAusZelle(intervalRaw, 60, args.hasHeader ? (args.table.rows[0]?.[args.mapping[D.interval] ?? -1] ?? '') : '');
      if (n === null) row.hints.push($t('kd.importFleet.intervallNichtErkanntMonate', { intervalRaw, CHECK_INTERVAL_DEFAULT }));
      else interval = n;
    }
    const activeRaw = oneLine(get(D.active));
    let active = activeOf(activeRaw);
    if (active === null) {
      row.hints.push($t('kd.importFleet.unterAktivNichtErkannt', { activeRaw }));
      active = true;
    }
    const input: DriverInput = {
      name,
      license_classes: licenseClassesOf(get(D.classes)),
      check_interval_months: interval,
      last_check: pastDay(get(D.last), $t('kd.importFleet.letzteKontrolle'), row.hints),
      active,
    };
    row.sub = [active ? $t('kd.importFleet.wertAktiv') : $t('kd.importFleet.wertInaktiv'), kontrolleAlleMonate(interval)].join(' · ');
    row.cells = [input.license_classes ?? '', input.last_check ? tagText(input.last_check) : ''];
    row.payload = input;

    const key = personKey(name);
    if (known.has(key)) {
      row.status = 'exists';
      row.reason = $t('kd.importFleet.schonVorhanden');
      return row;
    }
    const twin = inFile.get(key);
    if (twin !== undefined) {
      row.status = 'dup';
      row.reason = $t('kd.importFleet.doppeltInDerListe2', { twin });
      return row;
    }
    inFile.set(key, line);
    return row;
  });
  const notes: string[] = [];
  const header = args.hasHeader ? (args.table.rows[0] ?? []) : [];
  if (args.mapping[D.name] === undefined && headerHas(header.map(kopfFahrzeug), ['kennzeichen'])) {
    notes.push($t('kd.importFleet.dasIstDieFahrzeug'));
  }
  return { rows, count: countStatus(rows), notes };
}

// ============================================================================ Anlegen (gemeinsam)

/** Lesen und Schreiben — im Betrieb die api.ts, im Test nachgebaut. */
export interface FleetImportApi {
  fetchVehicles(sb: SupabaseClient): Promise<Vehicle[]>;
  fetchDrivers(sb: SupabaseClient): Promise<Driver[]>;
  insertVehicles(sb: SupabaseClient, rows: VehicleRow[]): Promise<void>;
  insertDrivers(sb: SupabaseClient, rows: DriverRow[]): Promise<void>;
}

export const FLEET_IMPORT_API: FleetImportApi = { fetchVehicles, fetchDrivers, insertVehicles, insertDrivers };

export type FleetKind = 'vehicle' | 'driver';

export interface FleetImportData<T> {
  /** vorhandene Fahrzeuge bzw. Fahrer */
  existing: T[];
  /** im Bestand laut Server (Gratis-Grenze — wie in der App zählen alle, auch inaktive Fahrer) */
  count: number;
  pro: boolean;
  allowance: number | null;
}

const LIMIT: Record<FleetKind, number> = { vehicle: FREE_LIMITS.vehicles, driver: FREE_LIMITS.drivers };

/** Wie viele der Import anlegen darf: mit Pro unbegrenzt, sonst bis zur Gratis-Grenze. */
export function fleetAllowance(kind: FleetKind, pro: boolean, count: number): number | null {
  return pro ? null : Math.max(0, LIMIT[kind] - count);
}

export async function loadVehicleImport(sb: SupabaseClient, api: FleetImportApi = FLEET_IMPORT_API): Promise<FleetImportData<Vehicle>> {
  const [existing, gate, pro] = await Promise.all([api.fetchVehicles(sb), fleetGate(sb, 'vehicle', LIMIT.vehicle), orgProFuerGrenze(sb, 'kfzdex')]);
  return { existing, count: gate.count, pro, allowance: fleetAllowance('vehicle', pro, gate.count) };
}

export async function loadDriverImport(sb: SupabaseClient, api: FleetImportApi = FLEET_IMPORT_API): Promise<FleetImportData<Driver>> {
  const [existing, gate, pro] = await Promise.all([api.fetchDrivers(sb), fleetGate(sb, 'driver', LIMIT.driver), orgProFuerGrenze(sb, 'kfzdex')]);
  return { existing, count: gate.count, pro, allowance: fleetAllowance('driver', pro, gate.count) };
}

/**
 * Was beim Klick wirklich angelegt wird — gegen die frisch geladenen Fahrzeuge/Fahrer und die frische Pro-Auskunft:
 * angehakte Zeilen in Listen-Reihenfolge, ohne inzwischen Vorhandenes (bewusst angehakte „schon vorhanden“ bleiben),
 * höchstens bis zur Gratis-Grenze.
 */
export function finalizeFleet<P>(
  plan: ImportPlan<P>,
  selected: ReadonlySet<number>,
  isKnown: (p: P) => boolean,
  allowance: number | null,
): { rows: ImportPlanRow<P>[]; already: number; overLimit: number } {
  let already = 0;
  const wanted: ImportPlanRow<P>[] = [];
  for (const r of plan.rows) {
    if (!r.payload || !selected.has(r.i)) continue;
    if (r.status !== 'exists' && isKnown(r.payload)) {
      already++;
      continue;
    }
    wanted.push(r);
  }
  const rows = allowance === null ? wanted : wanted.slice(0, allowance);
  return { rows, already, overLimit: wanted.length - rows.length };
}

const zahl = (n: number) => n.toLocaleString($gebiet('de-DE'));

/** „3 Fahrzeuge“ / „1 Fahrer“ */
const anzahl = (kind: FleetKind, n: number): string =>
  kind === 'vehicle' ? (n === 1 ? $t('kd.importFleet.fahrzeug', { zahl: zahl(n) }) : $t('kd.importFleet.fahrzeuge', { zahl: zahl(n), '#': n })) : n === 1 ? $t('kd.importFleet.t1Fahrer', { zahl: zahl(n) }) : $t('kd.importFleet.fahrer', { zahl: zahl(n), '#': n });

function limitText(kind: FleetKind, count: number, allowance: number): string {
  const satz =
    allowance === 0
      ? $t('kd.importFleet.deinBetriebHatDie', { anzahl: anzahl(kind, count) })
      : allowance === 1
        ? kind === 'vehicle'
          ? $t('kd.importFleet.angelegtWirdJetztNur')
          : $t('kd.importFleet.angelegtWirdJetztNur2')
        : $t('kd.importFleet.angelegtWerdenJetztNur', { allowance, '#': allowance });
  return `${satz} ${GATE_TEXT[kind]}`;
}

/** Inzwischen von jemand anderem angelegt */
function schonDaText(kind: FleetKind, n: number): string {
  if (kind === 'vehicle') {
    return n === 1
      ? $t('kd.importFleet.fahrzeugWarInzwischenSchon', { zahl: zahl(n) })
      : $t('kd.importFleet.fahrzeugeWarenInzwischenSchon', { zahl: zahl(n), '#': n });
  }
  return n === 1
    ? $t('kd.importFleet.fahrerWarInzwischenSchon', { zahl: zahl(n) })
    : $t('kd.importFleet.fahrerWarenInzwischenSchon', { zahl: zahl(n), '#': n });
}

async function writeRows<P, R extends { id: string }>(
  kind: FleetKind,
  fin: { rows: ImportPlanRow<P>[]; already: number; overLimit: number },
  toRow: (p: P) => R,
  insert: (rows: R[]) => Promise<void>,
  progress: (p: { label: string; done: number; total: number }) => void,
): Promise<ImportResult> {
  const items = fin.rows.map((r) => ({ r, row: toRow(r.payload!) }));
  const res = await insertInChunks(
    items,
    (part) => insert(part.map((x) => x.row)),
    (x) => ({ line: x.r.line, name: x.r.title }),
    { strip: vorspann(kind), progress: (done) => progress({ label: kind === 'vehicle' ? $t('kd.importFleet.fahrzeugeWerdenAngelegt') : $t('kd.importFleet.fahrerWerdenAngelegt'), done, total: items.length }) },
  );
  const notes: string[] = [];
  if (fin.already) notes.push(schonDaText(kind, fin.already));
  if (fin.overLimit) notes.push($t('kd.importFleet.nichtAngelegtGratisGrenze', { anzahl: anzahl(kind, fin.overLimit) }));
  return { created: res.ok.length, failed: res.failed, notes };
}

// ============================================================================ Adapter für den Wizard

/** Überschriften in anderen Sprachen (components/ImportWizard.tsx) */
type MitKopf = { kopf: (ueberschrift: string) => string; mehrzahlImSatz: string };

export function vehicleImportAdapter(sb: SupabaseClient, org: Org, data: FleetImportData<Vehicle>, api: FleetImportApi = FLEET_IMPORT_API): ImportAdapter<VehicleInput> & MitKopf {
  return {
    noun: { one: $t('kd.importFleet.fahrzeug2'), many: $t('kd.importFleet.fahrzeuge2') },
    mehrzahlImSatz: $t('kd.importFleet.fahrzeugeSatz'),
    fields: VEHICLE_FIELDS,
    kopf: kopfFahrzeug,
    required: [V.plate],
    fallbackMapping: { [V.plate]: 0 },
    columns: [$t('kd.importFleet.typ'), $t('kd.importFleet.letzteUvv')],
    notice: $t('kd.importFleet.uvvPruefungenWerdenNicht', { UVV_INTERVAL_MONTHS }),
    plan: ({ table, hasHeader, mapping }) => planVehicles({ table, hasHeader, mapping, vehicles: data.existing }),
    allowance: data.allowance,
    limitText: (allowance) => limitText('vehicle', data.count, allowance),
    template: () => downloadXlsx('KfzDex_Fahrzeuge_Vorlage', vehicleTemplateSheets(), { title: $t('kd.importFleet.kfzdexVorlageFahrzeuge'), creator: 'Dexware KfzDex' }),
    async write(plan, selected, _choice, progress) {
      progress({ label: $t('kd.importFleet.fahrzeugeWerdenGeprueft'), done: 0, total: 0 });
      const fresh = await loadVehicleImport(sb, api);
      const fin = finalizeFleet(plan, selected, (p) => fresh.existing.some((v) => samePlate(v.plate, p.plate)), fresh.allowance);
      return writeRows('vehicle', fin, (p) => vehicleRow(org.id, p), (rows) => api.insertVehicles(sb, rows), progress);
    },
  };
}

export function driverImportAdapter(sb: SupabaseClient, org: Org, data: FleetImportData<Driver>, api: FleetImportApi = FLEET_IMPORT_API): ImportAdapter<DriverInput> & MitKopf {
  return {
    noun: { one: $t('kd.importFleet.fahrer2'), many: $t('kd.importFleet.fahrerMehrere') },
    mehrzahlImSatz: $t('kd.importFleet.fahrerSatz'),
    fields: DRIVER_FIELDS,
    kopf: kopfFahrer,
    required: [D.name],
    fallbackMapping: { [D.name]: 0 },
    columns: [$t('kd.importFleet.fuehrerscheinklassen'), $t('kd.importFleet.letzteKontrolle')],
    notice:
      $t('kd.importFleet.fuehrerscheinkontrollenWerdenNic'),
    plan: ({ table, hasHeader, mapping }) => planDrivers({ table, hasHeader, mapping, drivers: data.existing }),
    allowance: data.allowance,
    limitText: (allowance) => limitText('driver', data.count, allowance),
    template: () => downloadXlsx('KfzDex_Fahrer_Vorlage', driverTemplateSheets(), { title: $t('kd.importFleet.kfzdexVorlageFahrer'), creator: 'Dexware KfzDex' }),
    async write(plan, selected, _choice, progress) {
      progress({ label: $t('kd.importFleet.fahrerWerdenGeprueft'), done: 0, total: 0 });
      const fresh = await loadDriverImport(sb, api);
      const known = new Set(fresh.existing.map((d) => personKey(d.name)));
      const fin = finalizeFleet(plan, selected, (p) => known.has(personKey(p.name)), fresh.allowance);
      return writeRows('driver', fin, (p) => driverRow(org.id, p), (rows) => api.insertDrivers(sb, rows), progress);
    },
  };
}

// ============================================================================ Vorlagen

export const VEHICLE_EXAMPLES: Record<string, string>[] = [
  { plate: 'G-123 AB', get name() { return $t('kd.importFleet.beispielCrafter'); }, make: 'VW', get type() { return VEHICLE_TYPE_LABEL.transporter; }, get first_registration() { return tagText('2021-03-15'); }, get last_uvv() { return tagText('2026-02-10'); } },
  { plate: 'M-XY 4711', get name() { return $t('kd.importFleet.beispielOctavia'); }, make: 'Skoda', get type() { return VEHICLE_TYPE_LABEL.pkw; }, get first_registration() { return tagText('2023-07-01'); } },
  { plate: 'GU-456 CD', get name() { return $t('kd.importFleet.beispielPritsche'); }, make: 'MAN', get type() { return VEHICLE_TYPE_LABEL.lkw; }, get first_registration() { return tagText('2018-09-20'); }, get last_uvv() { return tagText('2025-11-03'); } },
  { plate: 'ST-01', get name() { return $t('kd.importFleet.beispielStapler'); }, make: 'Linde', get type() { return VEHICLE_TYPE_LABEL.stapler; } },
];

export const DRIVER_EXAMPLES: Record<string, string>[] = [
  { name: 'Huber', firstName: 'Max', license_classes: 'B, BE', check_interval_months: '6', get last_check() { return tagText('2026-10-05'); }, get active() { return $t('kd.importFleet.wertAktiv'); } },
  { name: 'Berger', firstName: 'Anna', license_classes: 'B, C1, C1E', check_interval_months: '6' },
  { name: 'Gruber', firstName: 'Peter', license_classes: 'B', check_interval_months: '12', get active() { return $t('kd.importFleet.wertInaktiv'); } },
];

function info(title: string, lines: [string, string][]): XlsxSheet {
  return {
    name: 'Info',
    table: false,
    landscape: false,
    columns: [{ header: '', width: 26 }, { header: '', width: 90 }],
    rows: [[{ v: title, bold: true }], [], ...lines.map(([k, v]) => [{ v: k, bold: true }, v])],
  };
}

/** Vorlage Fahrzeuge als echte .xlsx: Spalten wie Formular und Fuhrpark-Liste, Beispielzeilen, Blatt „Info“. */
export function vehicleTemplateSheets(): XlsxSheet[] {
  const order = [V.plate, V.make, V.name, V.type, V.first, V.uvv];
  const cols = order.map((k) => VEHICLE_FIELDS.find((f) => f.key === k)!);
  return [
    { name: $t('kd.exportLists.blattFahrzeuge'), columns: cols.map((f) => ({ header: f.label })), rows: VEHICLE_EXAMPLES.map((r) => cols.map((f) => r[f.key] || null)) },
    info($t('kd.importFleet.kfzdexVorlageFuerDen'), [
      [$t('kd.importFleet.soGehtEs'), $t('kd.importFleet.jeFahrzeugEineZeile')],
      [$t('kd.importFleet.pflicht'), $t('kd.importFleet.nurKennzeichenAlleAnderen')],
      [$t('kd.importFleet.kennzeichen'), $t('kd.importFleet.wirdGrossGeschriebenSchreibweise')],
      [$t('kd.importFleet.typ'), $t('kd.importFleet.pkwTransporterLkwAnhaenger2')],
      [$t('kd.importFleet.letzteUvv'), $t('kd.importFleet.datumDerLetztenBestandenen', { UVV_INTERVAL_MONTHS })],
      [$t('kd.importFleet.wiederEinlesen'), $t('kd.importFleet.auchDieFuhrparkListe')],
    ]),
  ];
}

/** Vorlage Fahrer als echte .xlsx: Spalten wie Formular und Fuhrpark-Liste, Beispielzeilen, Blatt „Info“. */
export function driverTemplateSheets(): XlsxSheet[] {
  const order = [D.first, D.name, D.classes, D.interval, D.last, D.active];
  const cols = order.map((k) => DRIVER_FIELDS.find((f) => f.key === k)!);
  return [
    {
      name: $t('kd.exportLists.blattFahrer'),
      columns: cols.map((f) => ({ header: f.key === D.name ? $t('kd.importFleet.nachname') : f.label })),
      rows: DRIVER_EXAMPLES.map((r) => cols.map((f) => r[f.key] || null)),
    },
    info($t('kd.importFleet.kfzdexVorlageFuerDen2'), [
      [$t('kd.importFleet.soGehtEs'), $t('kd.importFleet.jeFahrerEineZeile')],
      [$t('kd.importFleet.pflicht'), $t('kd.importFleet.nurDerNameVor')],
      [$t('kd.importFleet.intervall'), $t('kd.importFleet.alleWieVieleMonate', { CHECK_INTERVAL_DEFAULT })],
      [$t('kd.importFleet.letzteKontrolle'), $t('kd.importFleet.datumDerLetztenFuehrerscheinkont')],
      [$t('kd.importFleet.aktiv'), $t('kd.importFleet.leerOderAktivAktiv')],
      [$t('kd.importFleet.wiederEinlesen'), $t('kd.importFleet.ausDerFuhrparkListe')],
    ]),
  ];
}
