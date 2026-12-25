import type { SupabaseClient } from '@supabase/supabase-js';
import { signPhotos } from '../lib/photos';
import { withGpsProof } from '../lib/gpsProof';
import { fail } from '../lib/orgApi';
import { neuerVersuch, zeileAnlegen, type Versuch } from '../lib/einmal';
import { fetchAllOf, fetchLatestWindow } from '../lib/completeQueries';
import { markiereOhneEintrag, mitOhneEintrag } from '../pruefen/ohneEintrag';
import { weiterOffen, type WeiterOffen } from '../pruefen/weiterOffen';
import { HEBEDEX_VOR_ORT } from './vorOrt';
import { INSPECTION_LABELS } from './types';
import type {
  CheckResult,
  Defect,
  DefectStatus,
  DefectWithPhotos,
  LiftingItem,
  Inspection,
  InspectionType,
  InspectionWithPhotos,
  Site,
} from './types';
import { geaenderteSpalten } from '../lib/nurGeaendert';
import { mitKartenpunkt } from '../pruefen/kartenpunkt';

// Spaltenlisten OHNE Base64-Foto-Spalten — Fotos nur im Detail/Bericht laden!
const INSPECTION_COLS =
  'id, org_id, site_id, item_id, type, started_at, lat, lng, gps_accuracy_m, checklist, measurements, notes, performed_by, inspector_name, canceled, cancel_reason, canceled_at, created_at';
const DEFECT_COLS =
  'id, org_id, site_id, inspection_id, item_id, title, description, severity, item_blocked, status, reported_by, reporter_name, resolved_at, resolved_by, resolver_name, resolution_note, created_at';
const ITEM_COLS =
  'id, org_id, site_id, name, kind, wll_kg, length_m, nominal_mm, rope_kind, manufacturer, serial_no, build_year, color, notes, retired, retired_at, retire_reason, is_demo, created_at';

/** Einzelner Standort per Primärschlüssel. */
export async function fetchSite(sb: SupabaseClient, id: string): Promise<Site | null> {
  const { data, error } = await sb
    .from('site')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) fail('Standort konnte nicht geladen werden', error);
  return data as Site | null;
}

export async function fetchSites(sb: SupabaseClient): Promise<Site[]> {
  const { data, error } = await fetchAllOf(() => sb.from('site').select('*'), [['active', false], ['name']]);
  if (error) fail('Standorte konnten nicht geladen werden', error);
  return (data ?? []) as Site[];
}

/** Bestand (ohne Referenzfotos), optional je Standort. */
export async function fetchItems(
  sb: SupabaseClient,
  siteId?: string,
): Promise<LiftingItem[]> {
  const { data, error } = await fetchAllOf(() => {
    const q = sb.from('lifting_item').select(ITEM_COLS);
    return siteId ? q.eq('site_id', siteId) : q;
  }, [['retired'], ['name']]);
  if (error) fail('Teile konnten nicht geladen werden', error);
  return (data ?? []) as LiftingItem[];
}

// ── Schreiben (Format identisch zur Mobile-App, supabaseRepository.ts) ──────

export interface SiteInput {
  name: string;
  address: string;
  operator_name: string | null;
  operator_contact: string | null;
  notes: string | null;
  active: boolean;
  /** Nur beim Ändern: Kartenpunkt leeren, damit die App ihn aus der neuen Adresse bestimmt (pruefen/kartenpunkt.ts) */
  kartenpunkt_neu?: boolean;
}

/** Zeile der Tabelle site wie app-seitiges saveSite — eine Quelle für das Formular und den Import. */
export function siteRow(orgId: string, input: SiteInput, existing?: Site): Site {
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

/** Standort anlegen/ändern — Upsert wie app-seitiges saveSite. */
export async function saveSite(
  sb: SupabaseClient,
  orgId: string,
  input: SiteInput,
  existing?: Site,
  /** Neu: feste Kennung aus dem Formular, dazu die Gratis-Grenze (lib/einmal.ts) */
  versuch: Versuch = neuerVersuch(),
  grenze?: () => Promise<void>,
): Promise<void> {
  if (existing) {
    // Nur geänderte Spalten (Qualitätsrunde 01.12.2026): ein altes Formular überschreibt sonst, was die App inzwischen
    // geändert hat — z. B. „retired“ (ausgesonderte Einheit wieder in Betrieb, an der Gratis-Grenze vorbei) oder „active“.
    const diff = mitKartenpunkt(geaenderteSpalten(existing, siteRow(orgId, input, existing)), existing, input); // Kartenpunkt nur auf Wunsch neu (wie die App)
    if (Object.keys(diff).length === 0) return;
    const { error } = await sb.from('site').update(diff).eq('id', existing.id);
    if (error) fail('Standort konnte nicht gespeichert werden', error);
    return;
  }
  await zeileAnlegen(sb, 'site', versuch, siteRow(orgId, input), 'Standort konnte nicht gespeichert werden', grenze);
}

/** Neue Standorte aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertSites(sb: SupabaseClient, rows: Site[]): Promise<void> {
  const { error } = await sb.from('site').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail('Standorte konnten nicht angelegt werden', error);
}

export interface ItemInput {
  site_id: string;
  name: string;
  kind: LiftingItem['kind'];
  wll_kg: number | null;
  length_m: string | null;
  nominal_mm: string | null;
  rope_kind: LiftingItem['rope_kind'];
  manufacturer: string | null;
  serial_no: string | null;
  build_year: string | null;
  color: string | null;
  notes: string | null;
  retired: boolean;
  /** Pflicht beim Aussondern (bleibt als Nachweis im Prüfbuch). */
  retire_reason: string | null;
}

/**
 * Teil anlegen/ändern — Upsert wie app-seitiges saveItem (Fotos bleiben unangetastet).
 * Aussondern setzt retired_at einmalig; Beispieldaten-Kennzeichen bleibt erhalten.
 */
export async function saveItem(
  sb: SupabaseClient,
  orgId: string,
  input: ItemInput,
  existing?: LiftingItem,
  /** Neu: feste Kennung aus dem Formular, dazu die Gratis-Grenze (lib/einmal.ts) */
  versuch: Versuch = neuerVersuch(),
  grenze?: () => Promise<void>,
): Promise<void> {
  if (existing) {
    // Nur geänderte Spalten (Qualitätsrunde 01.12.2026): ein altes Formular überschreibt sonst, was die App inzwischen
    // geändert hat — z. B. „retired“ (ausgesonderte Einheit wieder in Betrieb, an der Gratis-Grenze vorbei) oder „active“.
    const diff = geaenderteSpalten(existing, itemRow(orgId, input, existing));
    if (Object.keys(diff).length === 0) return;
    const { error } = await sb.from('lifting_item').update(diff).eq('id', existing.id);
    if (error) fail('Teil konnte nicht gespeichert werden', error);
    return;
  }
  await zeileAnlegen(sb, 'lifting_item', versuch, itemRow(orgId, input), 'Teil konnte nicht gespeichert werden', grenze);
}

/** Zeile der Tabelle lifting_item wie app-seitiges saveItem (ohne Fotos) — eine Quelle für Formular und Import. */
export function itemRow(orgId: string, input: ItemInput, existing?: LiftingItem): LiftingItem {
  return {
    id: existing?.id ?? crypto.randomUUID(),
    org_id: orgId,
    ...input,
    retire_reason: input.retired ? input.retire_reason : null,
    retired_at: input.retired ? (existing?.retired_at ?? new Date().toISOString()) : null,
    is_demo: existing?.is_demo ?? false,
    created_at: existing?.created_at ?? new Date().toISOString(),
  };
}

/** Neue Teile aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertItems(sb: SupabaseClient, rows: LiftingItem[]): Promise<void> {
  const { error } = await sb.from('lifting_item').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail('Teile konnten nicht angelegt werden', error);
}

export interface InspectionInput {
  /** Feste Kennung für einen zweiten Versuch („gibt es schon“ zählt als gespeichert) */
  id?: string;
  site_id: string;
  item_id: string;
  type: InspectionType;
  started_at: string;
  checklist: Record<string, CheckResult>;
  measurements?: Record<string, string>;
  notes: string | null;
  inspector_name: string | null;
}

/** Prüfung nachtragen (append-only, wie app-seitiges addInspection — ohne GPS/Fotos). */
export async function addInspection(
  sb: SupabaseClient,
  orgId: string,
  userId: string,
  input: InspectionInput,
): Promise<void> {
  const { error } = await sb.from('inspection').insert({
    id: input.id ?? crypto.randomUUID(),
    org_id: orgId,
    site_id: input.site_id,
    item_id: input.item_id,
    type: input.type,
    started_at: input.started_at,
    lat: null,
    lng: null,
    gps_accuracy_m: null,
    checklist: input.checklist,
    measurements: input.measurements ?? {},
    photo_urls: [],
    notes: input.notes,
    performed_by: userId,
    inspector_name: input.inspector_name,
    created_at: new Date().toISOString(),
  });
  if (error) fail('Prüfung konnte nicht gespeichert werden', error);
}

/** Prüfung stornieren — bleibt sichtbar, wird nur gekennzeichnet (RPC wie die App). */
export async function cancelInspection(
  sb: SupabaseClient,
  id: string,
  reason: string,
): Promise<void> {
  const { error } = await sb.rpc('cancel_inspection', {
    p_inspection: id,
    p_reason: reason,
  });
  if (error) fail('Prüfung konnte nicht storniert werden', error);
}

export interface DefectInput {
  id?: string;
  /** Prüfung, bei der er gefunden wurde */
  inspection_id?: string;
  site_id: string;
  item_id: string;
  title: string;
  description: string | null;
  severity: Defect['severity'];
  item_blocked: boolean;
  reporter_name: string | null;
}

/** Mangel melden (wie app-seitiges addDefect — ohne Fotos). */
export async function addDefect(sb: SupabaseClient, orgId: string, userId: string, input: DefectInput): Promise<void> {
  await addDefects(sb, orgId, userId, [input], true);
}

/**
 * Mehrere auf einmal: Der Server speichert alle oder keinen. „Gibt es schon“ (23505) heißt: Der erste Versuch kam an.
 * `einzeln`: Das klärt einmalAnlegen, denn seither kann etwas geändert worden sein.
 */
export async function addDefects(sb: SupabaseClient, orgId: string, userId: string, inputs: DefectInput[], einzeln = false): Promise<void> {
  const { error } = await sb.from('defect').insert(
    inputs.map((input) => ({
      id: input.id ?? crypto.randomUUID(),
      org_id: orgId,
      site_id: input.site_id,
      inspection_id: input.inspection_id ?? null,
      item_id: input.item_id,
      title: input.title,
      description: input.description,
      severity: input.severity,
      item_blocked: input.item_blocked,
      photo_urls: [],
      reported_by: userId,
      reporter_name: input.reporter_name,
      created_at: new Date().toISOString(),
    })),
  );
  if (error && (einzeln || error.code !== '23505')) fail('Mangel konnte nicht gespeichert werden', error);
}

/** Mangel als behoben markieren (additiv, RPC wie die App). */
export async function resolveDefect(
  sb: SupabaseClient,
  id: string,
  note: string,
  resolverName: string,
): Promise<void> {
  const { error } = await sb.rpc('resolve_defect', {
    p_defect: id,
    p_note: note,
    p_resolver_name: resolverName,
    p_photos: [],
  });
  if (error) fail('Mangel konnte nicht als behoben markiert werden', error);
}

export interface InspectionFilter {
  siteId?: string;
  itemId?: string;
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
  if (filter.siteId) q = q.eq('site_id', filter.siteId);
  if (filter.itemId) q = q.eq('item_id', filter.itemId);
  if (filter.type) q = q.eq('type', filter.type);
  if (filter.from) q = q.gte('started_at', filter.from.toISOString());
  if (filter.to) {
    const end = new Date(filter.to);
    end.setHours(23, 59, 59, 999);
    q = q.lte('started_at', end.toISOString());
  }
  const { data, error } = await q;
  if (error) fail('Prüfungen konnten nicht geladen werden', error);
  return (data ?? []) as Inspection[];
}

/** Minimale Prüf-Metadaten für KPIs/Fälligkeits-Logik (schmale Spalten, hohes Limit). */
export interface InspMeta {
  id: string;
  site_id: string;
  item_id: string;
  type: InspectionType;
  started_at: string;
  canceled: boolean;
  /** Ein Punkt stand auf „Mangel“, erfasst wurde er nie, und keine neuere Prüfung hat es überholt (pruefen/ohneEintrag.ts) */
  ohneEintrag?: true;
  /** nur mit `mitPlan` geladen: darin kann der Termin aus einem Prüfplan stehen */
  measurements?: Record<string, unknown> | null;
}

export async function fetchInspectionMeta(sb: SupabaseClient, mitPlan = false): Promise<InspMeta[]> {
  // Vollständig: alle Prüfungen der letzten 1126 Tage (längster Prüfabstand + Puffer) und je
  // Einheit/Prüfart, die darin fehlt, die jüngste ältere — „letzte Prüfung" und Fälligkeit wie mit kompletter Historie.
  const { data, error } = await fetchLatestWindow<InspMeta>({
    sb,
    table: 'inspection',
    cols: `id, site_id, item_id, type, started_at, canceled, checklist${mitPlan ? ', measurements' : ''}`,
    dateCol: 'started_at',
    unitCol: 'item_id',
    units: { table: 'lifting_item' },
    windowDays: 1126,
    types: Object.keys(INSPECTION_LABELS),
    canceled: true,
  });
  if (error) fail('Prüf-Daten konnten nicht geladen werden', error);
  return markiereOhneEintrag(sb, HEBEDEX_VOR_ORT, data).catch((e) => fail('Mängel konnten nicht geladen werden', e));
}

/**
 * Alle Prüfungen im Zeitraum (inkl. Stornos) für die Excel-Liste: vollständig (seitenweise, ohne 500er-Grenze),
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
    if (filter.siteId) q = q.eq('site_id', filter.siteId);
    if (filter.type) q = q.eq('type', filter.type);
    return q;
  }, [['started_at'], ['id']]);
  if (error) fail('Prüfungen konnten nicht geladen werden', error);
  return withGpsProof(sb, 'inspection', data);
}

/** Jüngste Prüfung je Teil und Prüfart in voller Breite (ohne Fotos) — vollständig, für das Prüfbuch (Excel). */
export async function fetchLatestInspections(sb: SupabaseClient): Promise<Inspection[]> {
  const { data, error } = await fetchLatestWindow<Inspection>({
    sb,
    table: 'inspection',
    cols: INSPECTION_COLS,
    dateCol: 'started_at',
    unitCol: 'item_id',
    units: { table: 'lifting_item' },
    windowDays: 1126,
    types: Object.keys(INSPECTION_LABELS),
    canceled: true,
  });
  if (error) fail('Prüf-Daten konnten nicht geladen werden', error);
  return markiereOhneEintrag(sb, HEBEDEX_VOR_ORT, data).catch((e) => fail('Mängel konnten nicht geladen werden', e));
}

/** Einzelne Prüfung inkl. Beweisfotos (Base64-Daten-URIs). */
export async function fetchInspectionWithPhotos(
  sb: SupabaseClient,
  id: string,
): Promise<InspectionWithPhotos> {
  const { data, error } = await sb
    .from('inspection')
    .select(`${INSPECTION_COLS}, photo_urls`)
    .eq('id', id)
    .single();
  if (error) fail('Prüfung konnte nicht geladen werden', error);
  return (await withGpsProof(sb, 'inspection', await signPhotos(sb, data))) as InspectionWithPhotos;
}

export interface DefectFilter {
  siteId?: string;
  itemId?: string;
  inspectionId?: string;
  status?: DefectStatus;
  limit?: number;
}

export async function fetchDefects(
  sb: SupabaseClient,
  filter: DefectFilter = {},
): Promise<Defect[]> {
  const build = () => {
    let q = sb.from('defect').select(DEFECT_COLS);
    if (filter.siteId) q = q.eq('site_id', filter.siteId);
    if (filter.itemId) q = q.eq('item_id', filter.itemId);
    if (filter.inspectionId) q = q.eq('inspection_id', filter.inspectionId);
    if (filter.status) q = q.eq('status', filter.status);
    return q;
  };
  const { data, error } = filter.limit
    ? await build().order('created_at', { ascending: false }).order('id', { ascending: false }).limit(filter.limit)
    : await fetchAllOf(build, [['created_at', false], ['id', false]]);
  if (error) fail('Mängel konnten nicht geladen werden', error);
  return (data ?? []) as Defect[];
}

/** Prüfungen eines Standorts im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
export async function fetchInspectionsForReport(
  sb: SupabaseClient,
  siteId: string,
  from: Date,
  to: Date,
): Promise<InspectionWithPhotos[]> {
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  const query = (cols: string) =>
    fetchAllOf(() => sb
    .from('inspection')
    .select(cols)
    .eq('site_id', siteId)
    .gte('started_at', from.toISOString())
    .lte('started_at', end.toISOString()),
    [['started_at']]);
  // Spalte signature gibt es bei HebeDex von Anfang an.
  const { data, error } = await query(`${INSPECTION_COLS}, photo_urls, signature`);
  if (error) fail('Berichtsdaten konnten nicht geladen werden', error);
  const zeilen = (await withGpsProof(sb, 'inspection', await signPhotos(sb, data ?? []))) as unknown as InspectionWithPhotos[];
  return mitOhneEintrag(zeilen, () => fetchInspectionMeta(sb));
}

/** Mängel eines Standorts im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
export async function fetchDefectsForReport(
  sb: SupabaseClient,
  siteId: string,
  from: Date,
  to: Date,
): Promise<DefectWithPhotos[]> {
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  const { data, error } = await fetchAllOf(() => sb
    .from('defect')
    .select(`${DEFECT_COLS}, photo_urls, resolution_photo_urls`)
    .eq('site_id', siteId)
    .gte('created_at', from.toISOString())
    .lte('created_at', end.toISOString()),
    [['created_at']]);
  if (error) fail('Mängel für den Bericht konnten nicht geladen werden', error);
  return (await signPhotos(sb, data ?? [])) as DefectWithPhotos[];
}

/** Was an diesem Ort außerhalb des Berichts-Zeitraums noch offen ist: „Weiter offen aus früherer Zeit“ im PDF-Bericht. */
export async function fetchWeiterOffen(
  sb: SupabaseClient,
  siteId: string,
  from: Date,
  to: Date,
): Promise<WeiterOffen<Defect, InspMeta>> {
  const [offene, pruefungen] = await Promise.all([fetchDefects(sb, { siteId, status: 'open' }), fetchInspectionMeta(sb)]);
  return weiterOffen(offene, pruefungen.filter((p) => p.site_id === siteId), from, to);
}
