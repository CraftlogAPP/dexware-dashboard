import type { SupabaseClient } from '@supabase/supabase-js';
import { signPhotos } from '../lib/photos';
import { withGpsProof } from '../lib/gpsProof';
import { fail } from '../lib/orgApi';
import { neuerVersuch, zeileAnlegen, type Versuch } from '../lib/einmal';
import { fetchAllOf, fetchLatestWindow } from '../lib/completeQueries';
import { markiereOhneEintrag, mitOhneEintrag } from '../pruefen/ohneEintrag';
import { weiterOffen, type WeiterOffen } from '../pruefen/weiterOffen';
import { GERUESTDEX_VOR_ORT } from './vorOrt';
import { INSPECTION_LABELS } from './types';
import type {
  CheckResult,
  Damage,
  DamageStatus,
  DamageWithPhotos,
  Inspection,
  InspectionType,
  InspectionWithPhotos,
  Scaffold,
  Site,
} from './types';
import { geaenderteSpalten } from '../lib/nurGeaendert';
import { mitKartenpunkt } from '../pruefen/kartenpunkt';

// Spaltenlisten OHNE Base64-Foto-Spalten — Fotos nur im Detail/Bericht laden!
const INSPECTION_COLS =
  'id, org_id, site_id, type, started_at, lat, lng, gps_accuracy_m, checklist, notes, performed_by, inspector_name, canceled, cancel_reason, canceled_at, created_at';
const DAMAGE_COLS =
  'id, org_id, site_id, inspection_id, scaffold_id, title, description, severity, scaffold_blocked, status, reported_by, reporter_name, resolved_at, resolved_by, resolver_name, resolution_note, created_at';
const SCAFFOLD_COLS =
  'id, org_id, site_id, name, category, manufacturer, erected_by, erected_at, load_class, width_class, notes, retired, created_at';

/** Einzelne Baustelle per Primärschlüssel. */
export async function fetchSite(sb: SupabaseClient, id: string): Promise<Site | null> {
  const { data, error } = await sb
    .from('site')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) fail('Baustelle konnte nicht geladen werden', error);
  return data as Site | null;
}

export async function fetchSites(sb: SupabaseClient): Promise<Site[]> {
  const { data, error } = await fetchAllOf(() => sb.from('site').select('*'), [['active', false], ['name']]);
  if (error) fail('Baustellen konnten nicht geladen werden', error);
  return (data ?? []) as Site[];
}

/** Gerüst-Inventar (ohne Referenzfotos), optional je Baustelle. */
export async function fetchScaffolds(
  sb: SupabaseClient,
  siteId?: string,
): Promise<Scaffold[]> {
  const { data, error } = await fetchAllOf(() => {
    const q = sb.from('scaffold').select(SCAFFOLD_COLS);
    return siteId ? q.eq('site_id', siteId) : q;
  }, [['retired'], ['name']]);
  if (error) fail('Gerüste konnten nicht geladen werden', error);
  return (data ?? []) as Scaffold[];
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

/** Zeile der Tabelle site wie saveSite — eine Quelle für das Formular und den Import. */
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

/** Baustelle anlegen/ändern — Upsert wie app-seitiges saveSite. */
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
    if (error) fail('Baustelle konnte nicht gespeichert werden', error);
    return;
  }
  await zeileAnlegen(sb, 'site', versuch, siteRow(orgId, input), 'Baustelle konnte nicht gespeichert werden', grenze);
}

/** Neue Einträge aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertSites(sb: SupabaseClient, rows: Site[]): Promise<void> {
  const { error } = await sb.from('site').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail('Baustellen konnten nicht angelegt werden', error);
}

export interface ScaffoldInput {
  site_id: string;
  name: string;
  category: string;
  manufacturer: string | null;
  erected_by: string | null;
  erected_at: string | null;
  load_class: string | null;
  width_class: string | null;
  notes: string | null;
  retired: boolean;
}

/** Zeile der Tabelle scaffold wie saveScaffold — eine Quelle für das Formular und den Import. */
export function scaffoldRow(orgId: string, input: ScaffoldInput, existing?: Scaffold): Scaffold {
  return {
    id: existing?.id ?? crypto.randomUUID(),
    org_id: orgId,
    ...input,
    created_at: existing?.created_at ?? new Date().toISOString(),
  };
}

/** Gerüst anlegen/ändern — Upsert wie app-seitiges saveScaffold (photo_url bleibt unangetastet). */
export async function saveScaffold(
  sb: SupabaseClient,
  orgId: string,
  input: ScaffoldInput,
  existing?: Scaffold,
  /** Neu: feste Kennung aus dem Formular, dazu die Gratis-Grenze (lib/einmal.ts) */
  versuch: Versuch = neuerVersuch(),
  grenze?: () => Promise<void>,
): Promise<void> {
  if (existing) {
    // Nur geänderte Spalten (Qualitätsrunde 01.12.2026): ein altes Formular überschreibt sonst, was die App inzwischen
    // geändert hat — z. B. „retired“ (ausgesonderte Einheit wieder in Betrieb, an der Gratis-Grenze vorbei) oder „active“.
    const diff = geaenderteSpalten(existing, scaffoldRow(orgId, input, existing));
    if (Object.keys(diff).length === 0) return;
    const { error } = await sb.from('scaffold').update(diff).eq('id', existing.id);
    if (error) fail('Gerüst konnte nicht gespeichert werden', error);
    return;
  }
  await zeileAnlegen(sb, 'scaffold', versuch, scaffoldRow(orgId, input), 'Gerüst konnte nicht gespeichert werden', grenze);
}

/** Neue Einträge aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertScaffolds(sb: SupabaseClient, rows: Scaffold[]): Promise<void> {
  const { error } = await sb.from('scaffold').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail('Gerüste konnten nicht angelegt werden', error);
}

export interface InspectionInput {
  /** Feste Kennung für einen zweiten Versuch („gibt es schon“ zählt als gespeichert) */
  id?: string;
  site_id: string;
  type: InspectionType;
  started_at: string;
  checklist: Record<string, CheckResult>;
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

export interface DamageInput {
  id?: string;
  /** Prüfung, bei der er gefunden wurde */
  inspection_id?: string;
  site_id: string;
  scaffold_id: string | null;
  title: string;
  description: string | null;
  severity: Damage['severity'];
  scaffold_blocked: boolean;
  reporter_name: string | null;
}

/** Mangel melden (wie app-seitiges addDamage — ohne Fotos). */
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
      site_id: input.site_id,
      inspection_id: input.inspection_id ?? null,
      scaffold_id: input.scaffold_id,
      title: input.title,
      description: input.description,
      severity: input.severity,
      scaffold_blocked: input.scaffold_blocked,
      photo_urls: [],
      reported_by: userId,
      reporter_name: input.reporter_name,
      created_at: new Date().toISOString(),
    })),
  );
  if (error && (einzeln || error.code !== '23505')) fail('Mangel konnte nicht gespeichert werden', error);
}

/** Mangel als behoben markieren (additiv, RPC wie die App). */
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
  if (error) fail('Mangel konnte nicht als behoben markiert werden', error);
}

export interface InspectionFilter {
  siteId?: string;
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
  type: InspectionType;
  started_at: string;
  canceled: boolean;
  /** Ein Punkt stand auf „Mangel“, erfasst wurde er nie, und keine neuere Prüfung hat es überholt (pruefen/ohneEintrag.ts) */
  ohneEintrag?: true;
}

export async function fetchInspectionMeta(sb: SupabaseClient): Promise<InspMeta[]> {
  // Vollständig: alle Prüfungen der letzten 61 Tage (längster Prüfabstand + Puffer) und je
  // Einheit/Prüfart, die darin fehlt, die jüngste ältere — „letzte Prüfung" und Fälligkeit wie mit kompletter Historie.
  const { data, error } = await fetchLatestWindow<InspMeta>({
    sb,
    table: 'inspection',
    cols: 'id, site_id, type, started_at, canceled, checklist',
    dateCol: 'started_at',
    unitCol: 'site_id',
    units: { table: 'site' },
    windowDays: 61,
    types: Object.keys(INSPECTION_LABELS),
    canceled: true,
  });
  if (error) fail('Prüf-Daten konnten nicht geladen werden', error);
  return markiereOhneEintrag(sb, GERUESTDEX_VOR_ORT, data).catch((e) => fail('Mängel konnten nicht geladen werden', e));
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

/** Jüngste Prüfung je Baustelle und Art in voller Breite (ohne Fotos) — vollständig, für das Prüfbuch (Excel). */
export async function fetchLatestInspections(sb: SupabaseClient): Promise<Inspection[]> {
  const { data, error } = await fetchLatestWindow<Inspection>({
    sb,
    table: 'inspection',
    cols: INSPECTION_COLS,
    dateCol: 'started_at',
    unitCol: 'site_id',
    units: { table: 'site' },
    windowDays: 61,
    types: Object.keys(INSPECTION_LABELS),
    canceled: true,
  });
  if (error) fail('Prüf-Daten konnten nicht geladen werden', error);
  return markiereOhneEintrag(sb, GERUESTDEX_VOR_ORT, data).catch((e) => fail('Mängel konnten nicht geladen werden', e));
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

export interface DamageFilter {
  siteId?: string;
  scaffoldId?: string;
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
    if (filter.siteId) q = q.eq('site_id', filter.siteId);
    if (filter.scaffoldId) q = q.eq('scaffold_id', filter.scaffoldId);
    if (filter.inspectionId) q = q.eq('inspection_id', filter.inspectionId);
    if (filter.status) q = q.eq('status', filter.status);
    return q;
  };
  const { data, error } = filter.limit
    ? await build().order('created_at', { ascending: false }).order('id', { ascending: false }).limit(filter.limit)
    : await fetchAllOf(build, [['created_at', false], ['id', false]]);
  if (error) fail('Mängel konnten nicht geladen werden', error);
  return (data ?? []) as Damage[];
}

/** Prüfungen einer Baustelle im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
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
  let { data, error } = await query(`${INSPECTION_COLS}, photo_urls, signature`);
  // Spalte signature (Update 2026-10-29) fehlt noch → Bericht ohne Unterschriftsbild.
  if (error && /signature|42703|PGRST204/i.test(`${error.code} ${error.message}`)) {
    ({ data, error } = await query(`${INSPECTION_COLS}, photo_urls`));
  }
  if (error) fail('Berichtsdaten konnten nicht geladen werden', error);
  const zeilen = (await withGpsProof(sb, 'inspection', await signPhotos(sb, data ?? []))) as unknown as InspectionWithPhotos[];
  return mitOhneEintrag(zeilen, () => fetchInspectionMeta(sb));
}

/** Mängel einer Baustelle im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
export async function fetchDamagesForReport(
  sb: SupabaseClient,
  siteId: string,
  from: Date,
  to: Date,
): Promise<DamageWithPhotos[]> {
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  const { data, error } = await fetchAllOf(() => sb
    .from('damage')
    .select(`${DAMAGE_COLS}, photo_urls, resolution_photo_urls`)
    .eq('site_id', siteId)
    .gte('created_at', from.toISOString())
    .lte('created_at', end.toISOString()),
    [['created_at']]);
  if (error) fail('Mängel für den Bericht konnten nicht geladen werden', error);
  return (await signPhotos(sb, data ?? [])) as DamageWithPhotos[];
}

/** Was an diesem Ort außerhalb des Berichts-Zeitraums noch offen ist: „Weiter offen aus früherer Zeit“ im PDF-Bericht. */
export async function fetchWeiterOffen(
  sb: SupabaseClient,
  siteId: string,
  from: Date,
  to: Date,
): Promise<WeiterOffen<Damage, InspMeta>> {
  const [offene, pruefungen] = await Promise.all([fetchDamages(sb, { siteId, status: 'open' }), fetchInspectionMeta(sb)]);
  return weiterOffen(offene, pruefungen.filter((p) => p.site_id === siteId), from, to);
}
