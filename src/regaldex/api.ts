import type { SupabaseClient } from '@supabase/supabase-js';
import { signPhotos } from '../lib/photos';
import { withGpsProof } from '../lib/gpsProof';
import { fail } from '../lib/orgApi';
import { neuerVersuch, zeileAnlegen, type Versuch } from '../lib/einmal';
import { fetchAllOf, fetchLatestWindow } from '../lib/completeQueries';
import { markiereOhneEintrag, mitOhneEintrag } from '../pruefen/ohneEintrag';
import { weiterOffen, type WeiterOffen } from '../pruefen/weiterOffen';
import { REGALDEX_VOR_ORT } from './vorOrt';
import { INSPECTION_LABELS } from './types';
import type {
  CheckResult,
  Damage,
  DamageStatus,
  DamageWithPhotos,
  Inspection,
  InspectionType,
  InspectionWithPhotos,
  Rack,
  Warehouse,
} from './types';
import { geaenderteSpalten } from '../lib/nurGeaendert';
import { mitKartenpunkt } from '../pruefen/kartenpunkt';

// Spaltenlisten OHNE Base64-Foto-Spalten — Fotos nur im Detail/Bericht laden!
const INSPECTION_COLS =
  'id, org_id, warehouse_id, type, started_at, lat, lng, gps_accuracy_m, checklist, notes, performed_by, inspector_name, canceled, cancel_reason, canceled_at, created_at';
const DAMAGE_COLS =
  'id, org_id, warehouse_id, inspection_id, rack_id, title, description, severity, rack_blocked, status, reported_by, reporter_name, resolved_at, resolved_by, resolver_name, resolution_note, created_at';
const RACK_COLS =
  'id, org_id, warehouse_id, name, category, manufacturer, install_year, bay_load_kg, field_load_kg, notes, retired, created_at';

/** Einzelnes Lager per Primärschlüssel. */
export async function fetchWarehouse(
  sb: SupabaseClient,
  id: string,
): Promise<Warehouse | null> {
  const { data, error } = await sb
    .from('warehouse')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) fail('Lager konnte nicht geladen werden', error);
  return data as Warehouse | null;
}

export async function fetchWarehouses(sb: SupabaseClient): Promise<Warehouse[]> {
  const { data, error } = await fetchAllOf(() => sb.from('warehouse').select('*'), [['active', false], ['name']]);
  if (error) fail('Lager konnten nicht geladen werden', error);
  return (data ?? []) as Warehouse[];
}

/** Regalzeilen-Inventar (ohne Referenzfotos), optional je Lager. */
export async function fetchRacks(
  sb: SupabaseClient,
  warehouseId?: string,
): Promise<Rack[]> {
  const { data, error } = await fetchAllOf(() => {
    const q = sb.from('rack').select(RACK_COLS);
    return warehouseId ? q.eq('warehouse_id', warehouseId) : q;
  }, [['retired'], ['name']]);
  if (error) fail('Regalzeilen konnten nicht geladen werden', error);
  return (data ?? []) as Rack[];
}

// ── Schreiben (Format identisch zur Mobile-App, supabaseRepository.ts) ──────

export interface WarehouseInput {
  name: string;
  address: string;
  operator_name: string | null;
  operator_contact: string | null;
  notes: string | null;
  active: boolean;
  /** Nur beim Ändern: Kartenpunkt leeren, damit die App ihn aus der neuen Adresse bestimmt (pruefen/kartenpunkt.ts) */
  kartenpunkt_neu?: boolean;
}

/** Zeile der Tabelle warehouse wie saveWarehouse — eine Quelle für das Formular und den Import. */
export function warehouseRow(orgId: string, input: WarehouseInput, existing?: Warehouse): Warehouse {
  return {
    id: existing?.id ?? crypto.randomUUID(),
    org_id: orgId,
    name: input.name,
    address: input.address,
    lat: existing?.lat ?? null,
    lng: existing?.lng ?? null,
    operator_name: input.operator_name,
    operator_contact: input.operator_contact,
    notes: input.notes,
    active: input.active,
    created_at: existing?.created_at ?? new Date().toISOString(),
  };
}

/** Lager anlegen/ändern — Upsert wie app-seitiges saveWarehouse. */
export async function saveWarehouse(
  sb: SupabaseClient,
  orgId: string,
  input: WarehouseInput,
  existing?: Warehouse,
  /** Neu: feste Kennung aus dem Formular, dazu die Gratis-Grenze (lib/einmal.ts) */
  versuch: Versuch = neuerVersuch(),
  grenze?: () => Promise<void>,
): Promise<void> {
  if (existing) {
    // Nur geänderte Spalten (Qualitätsrunde 01.12.2026): ein altes Formular überschreibt sonst, was die App inzwischen
    // geändert hat — z. B. „retired“ (ausgesonderte Einheit wieder in Betrieb, an der Gratis-Grenze vorbei) oder „active“.
    const diff = mitKartenpunkt(geaenderteSpalten(existing, warehouseRow(orgId, input, existing)), existing, input); // Kartenpunkt nur auf Wunsch neu (wie die App)
    if (Object.keys(diff).length === 0) return;
    const { error } = await sb.from('warehouse').update(diff).eq('id', existing.id);
    if (error) fail('Lager konnte nicht gespeichert werden', error);
    return;
  }
  await zeileAnlegen(sb, 'warehouse', versuch, warehouseRow(orgId, input), 'Lager konnte nicht gespeichert werden', grenze);
}

/** Neue Einträge aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertWarehouses(sb: SupabaseClient, rows: Warehouse[]): Promise<void> {
  const { error } = await sb.from('warehouse').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail('Lager konnten nicht angelegt werden', error);
}

export interface RackInput {
  warehouse_id: string;
  name: string;
  category: string;
  manufacturer: string | null;
  install_year: string | null;
  bay_load_kg: string | null;
  field_load_kg: string | null;
  notes: string | null;
  retired: boolean;
}

/** Zeile der Tabelle rack wie saveRack — eine Quelle für das Formular und den Import. */
export function rackRow(orgId: string, input: RackInput, existing?: Rack): Rack {
  return {
    id: existing?.id ?? crypto.randomUUID(),
    org_id: orgId,
    ...input,
    created_at: existing?.created_at ?? new Date().toISOString(),
  };
}

/** Regalzeile anlegen/ändern — Upsert wie app-seitiges saveRack (photo_url bleibt unangetastet). */
export async function saveRack(
  sb: SupabaseClient,
  orgId: string,
  input: RackInput,
  existing?: Rack,
  /** Neu: feste Kennung aus dem Formular, dazu die Gratis-Grenze (lib/einmal.ts) */
  versuch: Versuch = neuerVersuch(),
  grenze?: () => Promise<void>,
): Promise<void> {
  if (existing) {
    // Nur geänderte Spalten (Qualitätsrunde 01.12.2026): ein altes Formular überschreibt sonst, was die App inzwischen
    // geändert hat — z. B. „retired“ (ausgesonderte Einheit wieder in Betrieb, an der Gratis-Grenze vorbei) oder „active“.
    const diff = geaenderteSpalten(existing, rackRow(orgId, input, existing));
    if (Object.keys(diff).length === 0) return;
    const { error } = await sb.from('rack').update(diff).eq('id', existing.id);
    if (error) fail('Regalzeile konnte nicht gespeichert werden', error);
    return;
  }
  await zeileAnlegen(sb, 'rack', versuch, rackRow(orgId, input), 'Regalzeile konnte nicht gespeichert werden', grenze);
}

/** Neue Einträge aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertRacks(sb: SupabaseClient, rows: Rack[]): Promise<void> {
  const { error } = await sb.from('rack').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail('Regalzeilen konnten nicht angelegt werden', error);
}

export interface InspectionInput {
  /** Feste Kennung für einen zweiten Versuch („gibt es schon“ zählt als gespeichert) */
  id?: string;
  warehouse_id: string;
  type: InspectionType;
  started_at: string;
  checklist: Record<string, CheckResult>;
  notes: string | null;
  inspector_name: string | null;
}

/** Inspektion nachtragen (append-only, wie app-seitiges addInspection — ohne GPS/Fotos). */
export async function addInspection(
  sb: SupabaseClient,
  orgId: string,
  userId: string,
  input: InspectionInput,
): Promise<void> {
  const { error } = await sb.from('inspection').insert({
    id: input.id ?? crypto.randomUUID(),
    org_id: orgId,
    warehouse_id: input.warehouse_id,
    type: input.type,
    started_at: input.started_at,
    lat: null,
    lng: null,
    gps_accuracy_m: null,
    checklist: input.checklist,
    photo_urls: [],
    notes: input.notes,
    performed_by: userId,
    inspector_name: input.inspector_name,
    created_at: new Date().toISOString(),
  });
  if (error) fail('Inspektion konnte nicht gespeichert werden', error);
}

/** Inspektion stornieren — bleibt sichtbar, wird nur gekennzeichnet (RPC wie die App). */
export async function cancelInspection(
  sb: SupabaseClient,
  id: string,
  reason: string,
): Promise<void> {
  const { error } = await sb.rpc('cancel_inspection', {
    p_inspection: id,
    p_reason: reason,
  });
  if (error) fail('Inspektion konnte nicht storniert werden', error);
}

export interface DamageInput {
  id?: string;
  /** Prüfung, bei der er gefunden wurde */
  inspection_id?: string;
  warehouse_id: string;
  rack_id: string | null;
  title: string;
  description: string | null;
  severity: Damage['severity'];
  rack_blocked: boolean;
  reporter_name: string | null;
}

/** Schaden melden (wie app-seitiges addDamage — ohne Fotos). */
export async function addDamage(sb: SupabaseClient, orgId: string, userId: string, input: DamageInput): Promise<void> {
  await addDamages(sb, orgId, userId, [input], true);
}

/**
 * Mehrere auf einmal: Der Server speichert alle oder keinen. „Gibt es schon“ (23505) heißt: Der erste Versuch kam an.
 * `einzeln`: Das klärt einmalAnlegen, denn seither kann etwas geändert worden sein.
 */
export async function addDamages(sb: SupabaseClient, orgId: string, userId: string, inputs: DamageInput[], einzeln = false): Promise<void> {
  const { error } = await sb.from('damage').insert(
    inputs.map((input) => ({
      id: input.id ?? crypto.randomUUID(),
      org_id: orgId,
      warehouse_id: input.warehouse_id,
      inspection_id: input.inspection_id ?? null,
      rack_id: input.rack_id,
      title: input.title,
      description: input.description,
      severity: input.severity,
      rack_blocked: input.rack_blocked,
      photo_urls: [],
      reported_by: userId,
      reporter_name: input.reporter_name,
      created_at: new Date().toISOString(),
    })),
  );
  if (error && (einzeln || error.code !== '23505')) fail('Schaden konnte nicht gespeichert werden', error);
}

/** Schaden als instandgesetzt markieren (additiv, RPC wie die App). */
export async function resolveDamage(
  sb: SupabaseClient,
  id: string,
  note: string,
  resolverName: string,
): Promise<void> {
  const { error } = await sb.rpc('resolve_damage', {
    p_damage: id,
    p_note: note,
    p_resolver_name: resolverName,
    p_photos: [],
  });
  if (error) fail('Schaden konnte nicht als behoben markiert werden', error);
}

export interface InspectionFilter {
  warehouseId?: string;
  type?: InspectionType;
  /** inklusive, lokale Tagesgrenze */
  from?: Date;
  /** inklusive, lokale Tagesgrenze */
  to?: Date;
  limit?: number;
}

export async function fetchInspections(
  sb: SupabaseClient,
  filter: InspectionFilter = {},
): Promise<Inspection[]> {
  let q = sb
    .from('inspection')
    .select(INSPECTION_COLS)
    .order('started_at', { ascending: false })
    .limit(filter.limit ?? 500);
  if (filter.warehouseId) q = q.eq('warehouse_id', filter.warehouseId);
  if (filter.type) q = q.eq('type', filter.type);
  if (filter.from) q = q.gte('started_at', filter.from.toISOString());
  if (filter.to) {
    const end = new Date(filter.to);
    end.setHours(23, 59, 59, 999);
    q = q.lte('started_at', end.toISOString());
  }
  const { data, error } = await q;
  if (error) fail('Inspektionen konnten nicht geladen werden', error);
  return (data ?? []) as Inspection[];
}

/** Minimale Inspektions-Metadaten für KPIs/Fälligkeits-Logik (schmale Spalten, hohes Limit). */
export interface InspMeta {
  id: string;
  warehouse_id: string;
  type: InspectionType;
  started_at: string;
  canceled: boolean;
  /** Ein Punkt stand auf „Mangel“, erfasst wurde er nie, und keine neuere Prüfung hat es überholt (pruefen/ohneEintrag.ts) */
  ohneEintrag?: true;
}

export async function fetchInspectionMeta(sb: SupabaseClient): Promise<InspMeta[]> {
  // Vollständig: alle Prüfungen der letzten 396 Tage (längster Prüfabstand + Puffer) und je
  // Einheit/Prüfart, die darin fehlt, die jüngste ältere — „letzte Prüfung" und Fälligkeit wie mit kompletter Historie.
  const { data, error } = await fetchLatestWindow<InspMeta>({
    sb,
    table: 'inspection',
    cols: 'id, warehouse_id, type, started_at, canceled, checklist',
    dateCol: 'started_at',
    unitCol: 'warehouse_id',
    units: { table: 'warehouse' },
    windowDays: 396,
    types: Object.keys(INSPECTION_LABELS),
    canceled: true,
  });
  if (error) fail('Inspektions-Daten konnten nicht geladen werden', error);
  return markiereOhneEintrag(sb, REGALDEX_VOR_ORT, data).catch((e) => fail('Schäden konnten nicht geladen werden', e));
}

/**
 * Alle Inspektionen im Zeitraum (inkl. Stornos) für die Excel-Liste: vollständig (seitenweise, ohne 500er-Grenze),
 * chronologisch, ohne Fotos — mit Prüfcode, wo die Datenbank ihn kennt.
 */
export async function fetchInspectionsAll(
  sb: SupabaseClient,
  filter: { siteId?: string; type?: InspectionType; from: Date; to: Date },
): Promise<Inspection[]> {
  const end = new Date(filter.to);
  end.setHours(23, 59, 59, 999);
  const { data, error } = await fetchAllOf<Inspection>(() => {
    let q = sb.from('inspection').select(INSPECTION_COLS).gte('started_at', filter.from.toISOString()).lte('started_at', end.toISOString());
    if (filter.siteId) q = q.eq('warehouse_id', filter.siteId);
    if (filter.type) q = q.eq('type', filter.type);
    return q;
  }, [['started_at'], ['id']]);
  if (error) fail('Inspektionen konnten nicht geladen werden', error);
  return withGpsProof(sb, 'inspection', data);
}

/** Jüngste Inspektion je Lager und Art in voller Breite (ohne Fotos) — vollständig, für das Prüfbuch (Excel). */
export async function fetchLatestInspections(sb: SupabaseClient): Promise<Inspection[]> {
  const { data, error } = await fetchLatestWindow<Inspection>({
    sb,
    table: 'inspection',
    cols: INSPECTION_COLS,
    dateCol: 'started_at',
    unitCol: 'warehouse_id',
    units: { table: 'warehouse' },
    windowDays: 396,
    types: Object.keys(INSPECTION_LABELS),
    canceled: true,
  });
  if (error) fail('Inspektions-Daten konnten nicht geladen werden', error);
  return markiereOhneEintrag(sb, REGALDEX_VOR_ORT, data).catch((e) => fail('Schäden konnten nicht geladen werden', e));
}

/** Einzelne Inspektion inkl. Beweisfotos (Base64-Daten-URIs). */
export async function fetchInspectionWithPhotos(
  sb: SupabaseClient,
  id: string,
): Promise<InspectionWithPhotos> {
  const { data, error } = await sb
    .from('inspection')
    .select(`${INSPECTION_COLS}, photo_urls`)
    .eq('id', id)
    .single();
  if (error) fail('Inspektion konnte nicht geladen werden', error);
  return (await withGpsProof(sb, 'inspection', await signPhotos(sb, data))) as InspectionWithPhotos;
}

export interface DamageFilter {
  warehouseId?: string;
  inspectionId?: string;
  status?: DamageStatus;
  limit?: number;
}

export async function fetchDamages(
  sb: SupabaseClient,
  filter: DamageFilter = {},
): Promise<Damage[]> {
  const build = () => {
    let q = sb.from('damage').select(DAMAGE_COLS);
    if (filter.warehouseId) q = q.eq('warehouse_id', filter.warehouseId);
    if (filter.inspectionId) q = q.eq('inspection_id', filter.inspectionId);
    if (filter.status) q = q.eq('status', filter.status);
    return q;
  };
  const { data, error } = filter.limit
    ? await build().order('created_at', { ascending: false }).order('id', { ascending: false }).limit(filter.limit)
    : await fetchAllOf(build, [['created_at', false], ['id', false]]);
  if (error) fail('Schäden konnten nicht geladen werden', error);
  return (data ?? []) as Damage[];
}

/** Inspektionen eines Lagers im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
export async function fetchInspectionsForReport(
  sb: SupabaseClient,
  warehouseId: string,
  from: Date,
  to: Date,
): Promise<InspectionWithPhotos[]> {
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  const query = (cols: string) =>
    fetchAllOf(() => sb
    .from('inspection')
    .select(cols)
    .eq('warehouse_id', warehouseId)
    .gte('started_at', from.toISOString())
    .lte('started_at', end.toISOString()),
    [['started_at']]);
  let { data, error } = await query(`${INSPECTION_COLS}, photo_urls, signature`);
  // Spalte signature (Update 2026-10-29) fehlt noch → Bericht ohne Unterschriftsbild.
  if (error && /signature|42703|PGRST204/i.test(`${error.code} ${error.message}`)) {
    ({ data, error } = await query(`${INSPECTION_COLS}, photo_urls`));
  }
  if (error) fail('Berichtsdaten konnten nicht geladen werden', error);
  const zeilen = (await withGpsProof(sb, 'inspection', await signPhotos(sb, data ?? []))) as unknown as InspectionWithPhotos[];
  return mitOhneEintrag(zeilen, () => fetchInspectionMeta(sb));
}

/** Schäden eines Lagers im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
export async function fetchDamagesForReport(
  sb: SupabaseClient,
  warehouseId: string,
  from: Date,
  to: Date,
): Promise<DamageWithPhotos[]> {
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  const { data, error } = await fetchAllOf(() => sb
    .from('damage')
    .select(`${DAMAGE_COLS}, photo_urls, resolution_photo_urls`)
    .eq('warehouse_id', warehouseId)
    .gte('created_at', from.toISOString())
    .lte('created_at', end.toISOString()),
    [['created_at']]);
  if (error) fail('Schäden für den Bericht konnten nicht geladen werden', error);
  return (await signPhotos(sb, data ?? [])) as DamageWithPhotos[];
}

/** Was an diesem Ort außerhalb des Berichts-Zeitraums noch offen ist: „Weiter offen aus früherer Zeit“ im PDF-Bericht. */
export async function fetchWeiterOffen(
  sb: SupabaseClient,
  warehouseId: string,
  from: Date,
  to: Date,
): Promise<WeiterOffen<Damage, InspMeta>> {
  const [offene, pruefungen] = await Promise.all([fetchDamages(sb, { warehouseId, status: 'open' }), fetchInspectionMeta(sb)]);
  return weiterOffen(offene, pruefungen.filter((p) => p.warehouse_id === warehouseId), from, to);
}
