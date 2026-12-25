import type { SupabaseClient } from '@supabase/supabase-js';
import { signPhotos } from '../lib/photos';
import { withGpsProof } from '../lib/gpsProof';
import { dbFehlerArt, fail } from '../lib/orgApi';
import { geaendertSeit } from '../lib/nurGeaendert';
import { einmalAnlegen, type Versuch } from '../lib/einmal';
import { fetchAllOf, fetchLatestWindow } from '../lib/completeQueries';
import type {
  Customer,
  Device,
  Inspection,
  InspectionResult,
  InspectionWithPhotos,
} from './types';
import { exaktMuster } from './pruefer';

// Spaltenlisten OHNE Base64-Foto-Spalten — Fotos nur im Detail laden!
const DEVICE_COLS_BASE =
  'id, org_id, customer_id, qr_code, name, device_type, manufacturer, serial_number, protection_class, location_note, interval_months, next_due_date, created_at';
const INSPECTION_COLS_BASE =
  'id, org_id, device_id, inspected_at, inspector_name, visual_checks, measurements, result, next_due_date, notes, created_at';

// Ab dem Datenbank-Update 2026-10-29 gibt es Storno-/Aussondern-Spalten. Fehlen sie noch,
// fällt das Dashboard einmalig auf die alten Spalten zurück und läuft unverändert weiter.
let hasAppendOnly = true;
const devCols = () => (hasAppendOnly ? `${DEVICE_COLS_BASE}, retired, retired_at` : DEVICE_COLS_BASE);
const inspCols = () =>
  hasAppendOnly ? `${INSPECTION_COLS_BASE}, canceled, cancel_reason, canceled_at` : INSPECTION_COLS_BASE;
const isUnknownColumn = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42703' || e.code === 'PGRST204' || /column .* does not exist|could not find/i.test(e.message ?? ''));
async function withColumnFallback<R extends { error: { code?: string; message: string } | null }>(
  run: () => PromiseLike<R>,
): Promise<R> {
  const r = await run();
  if (hasAppendOnly && isUnknownColumn(r.error)) {
    hasAppendOnly = false;
    return run();
  }
  return r;
}

export async function fetchCustomers(sb: SupabaseClient): Promise<Customer[]> {
  const { data, error } = await fetchAllOf(() => sb.from('customer').select('*'), [['name']]);
  if (error) fail('Kunden konnten nicht geladen werden', error);
  return (data ?? []) as Customer[];
}

/** Einzelnes Gerät per Primärschlüssel. */
export async function fetchDevice(
  sb: SupabaseClient,
  id: string,
): Promise<Device | null> {
  const { data, error } = await withColumnFallback(() =>
    sb.from('device').select(devCols()).eq('id', id).maybeSingle(),
  );
  if (error) fail('Gerät konnte nicht geladen werden', error);
  return data as unknown as Device | null;
}

/** Ohne includeRetired nur Geräte in Betrieb (Fristen, KPIs). */
export async function fetchDevices(
  sb: SupabaseClient,
  opts: { customerId?: string; includeRetired?: boolean } = {},
): Promise<Device[]> {
  // Vollständig (auch über 1.000 Geräte) — Kennzahlen, Geräteliste und Prüflisten-PDF.
  const { data, error } = await withColumnFallback(() =>
    fetchAllOf(
      () => {
        const q = sb.from('device').select(devCols());
        return opts.customerId ? q.eq('customer_id', opts.customerId) : q;
      },
      [['next_due_date', true, { nullsFirst: false }], ['name']],
    ),
  );
  if (error) fail('Geräte konnten nicht geladen werden', error);
  const list = (data ?? []) as unknown as Device[];
  return opts.includeRetired ? list : list.filter((d) => !d.retired);
}

// ── Schreiben (Format identisch zur Mobile-App, supabaseRepository.ts) ──────

export interface CustomerInput {
  name: string;
  address: string | null;
  contact: string | null;
}

/** Kunde löschen — wie app-seitiges deleteCustomer. Geräte bleiben erhalten
 * (device.customer_id ist FK „on delete set null"), verlieren nur die Zuordnung. */
export async function deleteCustomer(sb: SupabaseClient, id: string): Promise<void> {
  const { error } = await sb.from('customer').delete().eq('id', id);
  if (error) fail('Kunde konnte nicht gelöscht werden', error);
}

/** Zeile der Tabelle customer (created_at setzt der Server) */
export type CustomerRow = Omit<Customer, 'created_at'>;

/** Zeile der Tabelle customer wie app-seitiges saveCustomer — eine Quelle für das Formular und den Import. */
export function customerRow(orgId: string, input: CustomerInput, existing?: Customer): CustomerRow {
  return {
    id: existing?.id ?? crypto.randomUUID(),
    org_id: orgId,
    name: input.name,
    address: input.address,
    contact: input.contact,
  };
}

/** Kunde anlegen — Upsert wie app-seitiges saveCustomer. */
export async function saveCustomer(
  sb: SupabaseClient,
  orgId: string,
  input: CustomerInput,
  /** feste Kennung aus dem Formular — ein zweites Senden trifft denselben Kunden */
  neueId: string,
): Promise<void> {
  const { error } = await sb.from('customer').upsert({ ...customerRow(orgId, input), id: neueId });
  if (error) fail('Kunde konnte nicht gespeichert werden', error);
}

/**
 * Land des Betriebs ändern (nur Inhaber). Anders als beim Anlegen geht hier auch DE an den Server, sonst käme niemand von
 * Österreich zurück. Ohne Recht ändert der Server still nichts, auch das ist „nicht gespeichert“. Bleibt die Antwort aus,
 * kann das Land trotzdem gespeichert sein, deshalb dann ein eigener Satz.
 */
export async function saveOrgLand(sb: SupabaseClient, orgId: string, land: 'DE' | 'AT' | 'CH', ms = 20000): Promise<void> {
  const { data, error } = await withTimeout(sb.from('org').update({ land }).eq('id', orgId).select('id'), ms).catch((e: unknown) => ({
    data: null,
    error: { message: e instanceof Error ? e.message : String(e) },
  }));
  if (error && dbFehlerArt(error) === 'netz') {
    throw new Error('Keine Antwort vom Server. Bitte sieh nach, welches Land ausgewählt ist, und tippe es sonst noch einmal an.');
  }
  if (error) fail('Das Land ist nicht gespeichert', error);
  if (!data?.length) fail('Das Land ist nicht gespeichert', { code: '42501', message: '' });
}

/** Ohne Zeitgrenze wartet eine hängende Verbindung für immer */
export function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout (Zeitüberschreitung)')), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Kunde ändern: nur, was hier geändert wurde. `staende` siehe lib/useStaende.ts */
export async function updateCustomer(sb: SupabaseClient, id: string, staende: readonly CustomerInput[], input: CustomerInput): Promise<void> {
  const neu = geaendertSeit(staende, input);
  if (!Object.keys(neu).length) return;
  const { data, error } = await sb.from('customer').update(neu).eq('id', id).select('id');
  if (error) fail('Kunde konnte nicht gespeichert werden', error);
  if (!data?.length) fail('Kunde konnte nicht gespeichert werden', { code: '42501', message: '' });
}

type InsertError = { code?: string; message: string; details?: string | null };

/** „gibt es schon“ beim Primärschlüssel (feste id) — nicht bei einem anderen eindeutigen Feld wie dem Etikett */
const isIdTaken = (e: InsertError) => e.code === '23505' && /_pkey|\(id\)=/i.test(`${e.message} ${e.details ?? ''}`);

/** Neue Kunden aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertCustomers(sb: SupabaseClient, rows: CustomerRow[]): Promise<void> {
  const { error } = await sb.from('customer').insert(rows);
  if (error && !(rows.length === 1 && isIdTaken(error))) fail('Kunden konnten nicht angelegt werden', error);
}

export interface DeviceInput {
  customer_id: string | null;
  qr_code: string | null;
  name: string;
  device_type: string | null;
  manufacturer: string | null;
  serial_number: string | null;
  protection_class: Device['protection_class'];
  location_note: string | null;
  interval_months: number;
  next_due_date: string | null;
}

/** Zeile der Tabelle device wie das Formular (ohne photo_url und Aussondern) */
export type DeviceRow = DeviceInput & { id: string; org_id: string; created_at: string };

/** Zeile der Tabelle device wie app-seitiges saveDevice — eine Quelle für das Formular und den Import. */
export function deviceRow(orgId: string, input: DeviceInput, existing?: Device): DeviceRow {
  return {
    id: existing?.id ?? crypto.randomUUID(),
    org_id: orgId,
    ...input,
    created_at: existing?.created_at ?? new Date().toISOString(),
  };
}

/**
 * Gerät anlegen (volle Zeile wie app-seitiges saveDevice, photo_url bleibt unangetastet) oder ändern — beim Ändern NUR
 * die geänderten Felder (dialogs.tsx: nurGeaendert). Vorher schrieb ein Upsert die ganze Zeile und setzte so die Frist
 * einer inzwischen in der App erfassten Prüfung auf den Stand beim Öffnen des Formulars zurück.
 */
export async function saveDevice(
  sb: SupabaseClient,
  orgId: string,
  input: DeviceInput | Partial<DeviceInput>,
  existing?: Pick<Device, 'id'>,
  /** feste id für ein neues Gerät (die Geräte-ID „PD-…“ hängt daran; Wiederholen legt kein zweites an) */
  neueId?: string,
): Promise<void> {
  if (existing) {
    if (Object.keys(input).length === 0) return;
    const { error } = await sb.from('device').update(input).eq('id', existing.id);
    if (error && qrDoppelt(error)) throw new Error('Gerät nicht gespeichert: Diese Geräte-ID hat in deinem Betrieb schon ein anderes Gerät.');
    if (error) fail('Gerät konnte nicht gespeichert werden', error);
    return;
  }
  const { error } = await sb.from('device').upsert({ ...deviceRow(orgId, input as DeviceInput), ...(neueId ? { id: neueId } : {}) });
  if (error && qrDoppelt(error)) throw new Error('Gerät nicht gespeichert: Diese Geräte-ID hat in deinem Betrieb schon ein anderes Gerät.');
  if (error) fail('Gerät konnte nicht gespeichert werden', error);
}

/** Server-Regel „Geräte-ID im Betrieb eindeutig“ verletzt (zwei Tabs gleichzeitig) */
const qrDoppelt = (e: { code?: string; message?: string; details?: string | null }) =>
  e.code === '23505' && /qr_code/i.test(`${e.message ?? ''} ${e.details ?? ''}`);

/** Gerät mit dieser Geräte-ID (Groß/klein egal, exakt — wie findDeviceByQR der App), auch ausgesonderte. */
export async function findDeviceByQR(sb: SupabaseClient, qr: string): Promise<{ id: string; name: string } | null> {
  const { data, error } = await sb.from('device').select('id, name').ilike('qr_code', exaktMuster(qr)).limit(1).maybeSingle();
  if (error) fail('Geräte-ID konnte nicht geprüft werden', error);
  return (data as { id: string; name: string } | null) ?? null;
}

/**
 * Neue Geräte aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort.
 * Ein doppeltes QR/Etikett (Server-Regel: im Betrieb eindeutig) ist dagegen ein echter Fehler.
 */
export async function insertDevices(sb: SupabaseClient, rows: DeviceRow[]): Promise<void> {
  const { error } = await sb.from('device').insert(rows);
  if (!error || (rows.length === 1 && isIdTaken(error))) return;
  if (error.code === '23505' && /qr_code/i.test(`${error.message} ${error.details ?? ''}`)) {
    throw new Error('Geräte konnten nicht angelegt werden: Dieses QR/Etikett hat in deinem Betrieb schon ein anderes Gerät.');
  }
  fail('Geräte konnten nicht angelegt werden', error);
}

/** Aussondern statt löschen (wie die App) — die Prüfhistorie bleibt erhalten. */
export async function setDeviceRetired(sb: SupabaseClient, id: string, retired: boolean): Promise<void> {
  const { error } = await sb
    .from('device')
    .update({ retired, retired_at: retired ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) fail(isUnknownColumn(error) ? 'Aussondern ist erst nach dem Datenbank-Update möglich' : 'Gerät konnte nicht gespeichert werden', error);
}

export interface InspectionInput {
  device_id: string;
  inspected_at: string;
  inspector_name: string | null;
  visual_checks: Record<string, boolean>;
  measurements: Record<string, string>;
  result: InspectionResult;
  next_due_date: string | null;
  notes: string | null;
}

/**
 * Prüfung erfassen; die Frist am Gerät folgt der jüngsten gültigen Prüfung (wie App + Server).
 * `grenze` prüft die Gratis-Grenze, bevor eine neue Prüfung entsteht. War sie nach einer verlorenen Antwort schon da, zählt
 * sie dort nicht noch einmal. Die Frist wird auch dann nachgerechnet (dabei ging die Verbindung ja verloren).
 */
export async function addInspection(
  sb: SupabaseClient,
  orgId: string,
  input: InspectionInput,
  versuch: Versuch,
  grenze: () => Promise<void> = async () => {},
): Promise<string | null> {
  await einmalAnlegen(sb, 'inspection', versuch, input, async (id) => {
    await grenze();
    const { error } = await sb.from('inspection').insert({
      id,
      org_id: orgId,
      ...input,
      photo_urls: [],
      created_at: new Date().toISOString(),
    });
    if (error) fail('Prüfung konnte nicht gespeichert werden', error);
  });
  // Die Frist am Gerät gehört der JÜNGSTEN gültigen Prüfung (Server-Trigger inspection_set_device_due, App seit 10.11.).
  // Nicht blind die eben erfasste Frist setzen: eine nachgetragene ältere Prüfung würde sonst die Frist einer neueren
  // überschreiben. Die Neuberechnung liefert dasselbe wie der Trigger und trägt auch, falls er (noch) fehlt.
  const upError = await recomputeDeviceDue(sb, input.device_id);
  // Prüfung ist schon gespeichert — Throw hieße Dialog offen + Duplikat bei Retry.
  return upError
    ? `Die Prüfung wurde gespeichert, aber die Prüffrist am Gerät konnte nicht aktualisiert werden (${upError}). Bitte nicht erneut speichern.`
    : null;
}

/** Prüfung stornieren (unveränderlich, wie die App) + Geräte-Frist aus der jüngsten gültigen Prüfung neu berechnen. */
export async function cancelInspection(
  sb: SupabaseClient,
  id: string,
  deviceId: string,
  reason: string,
): Promise<string | null> {
  const { error } = await sb.rpc('cancel_inspection', { p_inspection: id, p_reason: reason.trim() });
  if (error) {
    fail(
      /cancel_inspection|PGRST202/i.test(`${error.code} ${error.message}`)
        ? 'Stornieren ist erst nach dem Datenbank-Update möglich'
        : 'Prüfung konnte nicht storniert werden',
      error,
    );
  }
  const failMsg = await recomputeDeviceDue(sb, deviceId);
  return failMsg
    ? `Die Prüfung wurde storniert, aber die Prüffrist am Gerät konnte nicht neu berechnet werden (${failMsg}). Bitte am Gerät prüfen.`
    : null;
}

/**
 * Frist des Geräts aus der jüngsten verbleibenden Prüfung neu setzen (null, wenn
 * keine mehr existiert) — wie die App (recomputeDue). Als „neueste" gilt dieselbe
 * Sortierung wie in fetchInspections (inspected_at, dann created_at absteigend);
 * das created_at löst Gleichstände beim reinen Datums-Feld inspected_at auf.
 * Gibt die DB-Fehlermeldung zurück, wenn die Neuberechnung nach der Primär-
 * schreiboperation fehlschlägt, sonst null.
 */
async function recomputeDeviceDue(
  sb: SupabaseClient,
  deviceId: string,
): Promise<string | null> {
  const { data, error: selError } = await sb
    .from('inspection')
    .select('next_due_date')
    .eq('device_id', deviceId)
    .eq('canceled', false)
    .order('inspected_at', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1);
  if (selError) return selError.message;
  const due = data?.[0]?.next_due_date ?? null;
  const { error: upError } = await sb
    .from('device')
    .update({ next_due_date: due })
    .eq('id', deviceId);
  return upError ? upError.message : null;
}

export interface InspectionFilter {
  deviceId?: string;
  result?: InspectionResult;
  /** inklusive, ISO-Datum (inspected_at ist ein date) */
  from?: string;
  to?: string;
  limit?: number;
}

export async function fetchInspections(
  sb: SupabaseClient,
  filter: InspectionFilter = {},
): Promise<Inspection[]> {
  const { data, error } = await withColumnFallback(() => {
    let q = sb
      .from('inspection')
      .select(inspCols())
      .order('inspected_at', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(filter.limit ?? 500);
    if (filter.deviceId) q = q.eq('device_id', filter.deviceId);
    if (filter.result) q = q.eq('result', filter.result);
    if (filter.from) q = q.gte('inspected_at', filter.from);
    if (filter.to) q = q.lte('inspected_at', filter.to);
    return q;
  });
  if (error) fail('Prüfungen konnten nicht geladen werden', error);
  return (data ?? []) as unknown as Inspection[];
}

/**
 * Alle Prüfungen im Zeitraum, vollständig (seitenweise, ohne 500er-Grenze) und chronologisch — für die Excel-Liste.
 * Mit Prüfcode (entry_hash), sofern die Datenbank ihn kennt; nie Fotos oder Unterschrift.
 */
export async function fetchInspectionsAll(
  sb: SupabaseClient,
  filter: { from: string; to: string; deviceId?: string; result?: InspectionResult },
): Promise<(Inspection & { entry_hash?: string | null })[]> {
  const run = (cols: string) =>
    fetchAllOf<Inspection & { entry_hash?: string | null }>(() => {
      // inspected_at ist ein date — die Filterwerte (yyyy-mm-dd) passen direkt.
      let q = sb.from('inspection').select(cols).gte('inspected_at', filter.from).lte('inspected_at', filter.to);
      if (filter.deviceId) q = q.eq('device_id', filter.deviceId);
      if (filter.result) q = q.eq('result', filter.result);
      return q;
    }, [['inspected_at'], ['created_at'], ['id']]);
  // Erst mit Prüfcode; fehlt die Spalte (Nachweis-Update nicht eingespielt), ohne ihn. Die Storno-Spalten regelt
  // danach withColumnFallback wie überall — NICHT schon beim ersten Versuch, sonst hielte ein fehlender Prüfcode
  // die Storno-Spalten für fehlend und Stornos zählten als gültig.
  let r = hasAppendOnly ? await run(`${inspCols()}, entry_hash`) : null;
  if (!r || isUnknownColumn(r.error)) r = await withColumnFallback(() => run(inspCols()));
  if (r.error) fail('Prüfungen konnten nicht geladen werden', r.error);
  return r.data;
}

/** Minimale Prüf-Metadaten für KPIs/„letzte Prüfung"-Logik. */
export interface InspMeta {
  id: string;
  device_id: string;
  inspected_at: string;
  result: InspectionResult;
}

export async function fetchInspectionMeta(sb: SupabaseClient): Promise<InspMeta[]> {
  // Vollständig: alle Prüfungen der letzten 2 Jahre + je Gerät ohne Prüfung darin die jüngste ältere
  // („letzte Prüfung" im Prüflisten-PDF, Kennzahlen 30 Tage) — wie mit kompletter Historie.
  const { data, error } = await withColumnFallback(() =>
    fetchLatestWindow<InspMeta & { canceled?: boolean }>({
      sb,
      table: 'inspection',
      cols: hasAppendOnly
        ? 'id, device_id, inspected_at, result, created_at, canceled'
        : 'id, device_id, inspected_at, result, created_at',
      dateCol: 'inspected_at',
      dateOnly: true,
      tieCols: ['created_at'],
      unitCol: 'device_id',
      units: { table: 'device' },
      windowDays: 2 * 365 + 31,
      canceled: hasAppendOnly,
    }),
  );
  if (error) fail('Prüf-Daten konnten nicht geladen werden', error);
  // KPIs und „letzte Prüfung" nur aus gültigen (nicht stornierten) Prüfungen.
  return ((data ?? []) as unknown as (InspMeta & { canceled?: boolean })[]).filter((i) => !i.canceled);
}

/** Einzelne Prüfung inkl. Beweisfotos (Base64-Daten-URIs). */
export async function fetchInspectionWithPhotos(
  sb: SupabaseClient,
  id: string,
): Promise<InspectionWithPhotos> {
  const { data, error } = await withColumnFallback(() =>
    sb.from('inspection').select(`${inspCols()}, photo_urls`).eq('id', id).single(),
  );
  if (error) fail('Prüfung konnte nicht geladen werden', error);
  return (await withGpsProof(sb, 'inspection', await signPhotos(sb, data))) as unknown as InspectionWithPhotos;
}
