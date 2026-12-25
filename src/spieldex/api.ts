import type { SupabaseClient } from '@supabase/supabase-js';
import { signPhotos } from '../lib/photos';
import { withGpsProof } from '../lib/gpsProof';
import { fail } from '../lib/orgApi';
import { neuerVersuch, zeileAnlegen, type Versuch } from '../lib/einmal';
import { fetchAllOf, fetchLatestWindow } from '../lib/completeQueries';
import { markiereOhneEintrag, mitOhneEintrag } from '../pruefen/ohneEintrag';
import { weiterOffen, type WeiterOffen } from '../pruefen/weiterOffen';
import { SPIELDEX_VOR_ORT } from './vorOrt';
import { INSPECTION_LABELS } from './types';
import type {
  CheckResult,
  Defect,
  DefectStatus,
  DefectWithPhotos,
  Equipment,
  Inspection,
  InspectionType,
  InspectionWithPhotos,
  Playground,
} from './types';
import { geaenderteSpalten } from '../lib/nurGeaendert';
import { mitKartenpunkt } from '../pruefen/kartenpunkt';

// Spaltenlisten OHNE Base64-Foto-Spalten — Fotos nur im Detail/Bericht laden!
const INSPECTION_COLS =
  'id, org_id, playground_id, type, started_at, lat, lng, gps_accuracy_m, checklist, notes, performed_by, inspector_name, canceled, cancel_reason, canceled_at, created_at';
const DEFECT_COLS =
  'id, org_id, playground_id, inspection_id, equipment_id, title, description, severity, equipment_blocked, status, reported_by, reporter_name, resolved_at, resolved_by, resolver_name, resolution_note, created_at';
const EQUIPMENT_COLS =
  'id, org_id, playground_id, name, category, manufacturer, install_year, notes, retired, created_at';

/** Einzelner Spielplatz per Primärschlüssel. */
export async function fetchPlayground(
  sb: SupabaseClient,
  id: string,
): Promise<Playground | null> {
  const { data, error } = await sb
    .from('playground')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) fail('Spielplatz konnte nicht geladen werden', error);
  return data as Playground | null;
}

export async function fetchPlaygrounds(sb: SupabaseClient): Promise<Playground[]> {
  const { data, error } = await fetchAllOf(() => sb.from('playground').select('*'), [['active', false], ['name']]);
  if (error) fail('Spielplätze konnten nicht geladen werden', error);
  return (data ?? []) as Playground[];
}

/** Geräte-Inventar (ohne Referenzfotos), optional je Spielplatz. */
export async function fetchEquipment(
  sb: SupabaseClient,
  playgroundId?: string,
): Promise<Equipment[]> {
  const { data, error } = await fetchAllOf(() => {
    const q = sb.from('equipment').select(EQUIPMENT_COLS);
    return playgroundId ? q.eq('playground_id', playgroundId) : q;
  }, [['retired'], ['name']]);
  if (error) fail('Geräte konnten nicht geladen werden', error);
  return (data ?? []) as Equipment[];
}

// ── Schreiben (Format identisch zur Mobile-App, supabaseRepository.ts) ──────

export interface PlaygroundInput {
  name: string;
  address: string;
  operator_name: string | null;
  operator_contact: string | null;
  notes: string | null;
  active: boolean;
  /** Nur beim Ändern: Kartenpunkt leeren, damit die App ihn aus der neuen Adresse bestimmt (pruefen/kartenpunkt.ts) */
  kartenpunkt_neu?: boolean;
}

/** Zeile der Tabelle playground wie savePlayground — eine Quelle für das Formular und den Import. */
export function playgroundRow(orgId: string, input: PlaygroundInput, existing?: Playground): Playground {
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

/** Spielplatz anlegen/ändern — Upsert wie app-seitiges savePlayground. */
export async function savePlayground(
  sb: SupabaseClient,
  orgId: string,
  input: PlaygroundInput,
  existing?: Playground,
  /** Neu: feste Kennung aus dem Formular, dazu die Gratis-Grenze (lib/einmal.ts) */
  versuch: Versuch = neuerVersuch(),
  grenze?: () => Promise<void>,
): Promise<void> {
  if (existing) {
    // Nur geänderte Spalten (Qualitätsrunde 01.12.2026): ein altes Formular überschreibt sonst, was die App inzwischen
    // geändert hat — z. B. „retired“ (ausgesonderte Einheit wieder in Betrieb, an der Gratis-Grenze vorbei) oder „active“.
    const diff = mitKartenpunkt(geaenderteSpalten(existing, playgroundRow(orgId, input, existing)), existing, input); // Kartenpunkt nur auf Wunsch neu (wie die App)
    if (Object.keys(diff).length === 0) return;
    const { error } = await sb.from('playground').update(diff).eq('id', existing.id);
    if (error) fail('Spielplatz konnte nicht gespeichert werden', error);
    return;
  }
  await zeileAnlegen(sb, 'playground', versuch, playgroundRow(orgId, input), 'Spielplatz konnte nicht gespeichert werden', grenze);
}

/** Neue Einträge aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertPlaygrounds(sb: SupabaseClient, rows: Playground[]): Promise<void> {
  const { error } = await sb.from('playground').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail('Spielplätze konnten nicht angelegt werden', error);
}

export interface EquipmentInput {
  playground_id: string;
  name: string;
  category: string;
  manufacturer: string | null;
  install_year: string | null;
  notes: string | null;
  retired: boolean;
}

/** Zeile der Tabelle equipment wie saveEquipment — eine Quelle für das Formular und den Import. */
export function equipmentRow(orgId: string, input: EquipmentInput, existing?: Equipment): Equipment {
  return {
    id: existing?.id ?? crypto.randomUUID(),
    org_id: orgId,
    ...input,
    created_at: existing?.created_at ?? new Date().toISOString(),
  };
}

/** Spielgerät anlegen/ändern — Upsert wie app-seitiges saveEquipment (photo_url bleibt unangetastet). */
export async function saveEquipment(
  sb: SupabaseClient,
  orgId: string,
  input: EquipmentInput,
  existing?: Equipment,
  /** Neu: feste Kennung aus dem Formular, dazu die Gratis-Grenze (lib/einmal.ts) */
  versuch: Versuch = neuerVersuch(),
  grenze?: () => Promise<void>,
): Promise<void> {
  if (existing) {
    // Nur geänderte Spalten (Qualitätsrunde 01.12.2026): ein altes Formular überschreibt sonst, was die App inzwischen
    // geändert hat — z. B. „retired“ (ausgesonderte Einheit wieder in Betrieb, an der Gratis-Grenze vorbei) oder „active“.
    const diff = geaenderteSpalten(existing, equipmentRow(orgId, input, existing));
    if (Object.keys(diff).length === 0) return;
    const { error } = await sb.from('equipment').update(diff).eq('id', existing.id);
    if (error) fail('Spielgerät konnte nicht gespeichert werden', error);
    return;
  }
  await zeileAnlegen(sb, 'equipment', versuch, equipmentRow(orgId, input), 'Spielgerät konnte nicht gespeichert werden', grenze);
}

/** Neue Einträge aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertEquipment(sb: SupabaseClient, rows: Equipment[]): Promise<void> {
  const { error } = await sb.from('equipment').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail('Spielgeräte konnten nicht angelegt werden', error);
}

export interface InspectionInput {
  /** Feste Kennung für einen zweiten Versuch („gibt es schon“ zählt als gespeichert) */
  id?: string;
  playground_id: string;
  type: InspectionType;
  started_at: string;
  checklist: Record<string, CheckResult>;
  notes: string | null;
  inspector_name: string | null;
}

/** Kontrolle nachtragen (append-only, wie app-seitiges addInspection — ohne GPS/Fotos). */
export async function addInspection(
  sb: SupabaseClient,
  orgId: string,
  userId: string,
  input: InspectionInput,
): Promise<void> {
  const { error } = await sb.from('inspection').insert({
    id: input.id ?? crypto.randomUUID(),
    org_id: orgId,
    playground_id: input.playground_id,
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
  if (error) fail('Kontrolle konnte nicht gespeichert werden', error);
}

/** Kontrolle stornieren — bleibt sichtbar, wird nur gekennzeichnet (RPC wie die App). */
export async function cancelInspection(
  sb: SupabaseClient,
  id: string,
  reason: string,
): Promise<void> {
  const { error } = await sb.rpc('cancel_inspection', {
    p_inspection: id,
    p_reason: reason,
  });
  if (error) fail('Kontrolle konnte nicht storniert werden', error);
}

export interface DefectInput {
  id?: string;
  /** Prüfung, bei der er gefunden wurde */
  inspection_id?: string;
  playground_id: string;
  equipment_id: string | null;
  title: string;
  description: string | null;
  severity: Defect['severity'];
  equipment_blocked: boolean;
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
      playground_id: input.playground_id,
      inspection_id: input.inspection_id ?? null,
      equipment_id: input.equipment_id,
      title: input.title,
      description: input.description,
      severity: input.severity,
      equipment_blocked: input.equipment_blocked,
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
  playgroundId?: string;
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
  if (filter.playgroundId) q = q.eq('playground_id', filter.playgroundId);
  if (filter.type) q = q.eq('type', filter.type);
  if (filter.from) q = q.gte('started_at', filter.from.toISOString());
  if (filter.to) {
    const end = new Date(filter.to);
    end.setHours(23, 59, 59, 999);
    q = q.lte('started_at', end.toISOString());
  }
  const { data, error } = await q;
  if (error) fail('Kontrollen konnten nicht geladen werden', error);
  return (data ?? []) as Inspection[];
}

/** Minimale Kontroll-Metadaten für KPIs/Fälligkeits-Logik (schmale Spalten, hohes Limit). */
export interface InspMeta {
  id: string;
  playground_id: string;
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
    cols: 'id, playground_id, type, started_at, canceled, checklist',
    dateCol: 'started_at',
    unitCol: 'playground_id',
    units: { table: 'playground' },
    windowDays: 396,
    types: Object.keys(INSPECTION_LABELS),
    canceled: true,
  });
  if (error) fail('Kontroll-Daten konnten nicht geladen werden', error);
  return markiereOhneEintrag(sb, SPIELDEX_VOR_ORT, data).catch((e) => fail('Mängel konnten nicht geladen werden', e));
}

/**
 * Alle Kontrollen im Zeitraum (inkl. Stornos) für die Excel-Liste: vollständig (seitenweise, ohne 500er-Grenze),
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
    if (filter.siteId) q = q.eq('playground_id', filter.siteId);
    if (filter.type) q = q.eq('type', filter.type);
    return q;
  }, [['started_at'], ['id']]);
  if (error) fail('Kontrollen konnten nicht geladen werden', error);
  return withGpsProof(sb, 'inspection', data);
}

/** Jüngste Kontrolle je Spielplatz und Art in voller Breite (ohne Fotos) — vollständig, für das Prüfbuch (Excel). */
export async function fetchLatestInspections(sb: SupabaseClient): Promise<Inspection[]> {
  const { data, error } = await fetchLatestWindow<Inspection>({
    sb,
    table: 'inspection',
    cols: INSPECTION_COLS,
    dateCol: 'started_at',
    unitCol: 'playground_id',
    units: { table: 'playground' },
    windowDays: 396,
    types: Object.keys(INSPECTION_LABELS),
    canceled: true,
  });
  if (error) fail('Kontroll-Daten konnten nicht geladen werden', error);
  return markiereOhneEintrag(sb, SPIELDEX_VOR_ORT, data).catch((e) => fail('Mängel konnten nicht geladen werden', e));
}

/** Einzelne Kontrolle inkl. Beweisfotos (Base64-Daten-URIs). */
export async function fetchInspectionWithPhotos(
  sb: SupabaseClient,
  id: string,
): Promise<InspectionWithPhotos> {
  const { data, error } = await sb
    .from('inspection')
    .select(`${INSPECTION_COLS}, photo_urls`)
    .eq('id', id)
    .single();
  if (error) fail('Kontrolle konnte nicht geladen werden', error);
  return (await withGpsProof(sb, 'inspection', await signPhotos(sb, data))) as InspectionWithPhotos;
}

export interface DefectFilter {
  playgroundId?: string;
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
    if (filter.playgroundId) q = q.eq('playground_id', filter.playgroundId);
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

/** Kontrollen eines Spielplatzes im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
export async function fetchInspectionsForReport(
  sb: SupabaseClient,
  playgroundId: string,
  from: Date,
  to: Date,
): Promise<InspectionWithPhotos[]> {
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  const query = (cols: string) =>
    fetchAllOf(() => sb
    .from('inspection')
    .select(cols)
    .eq('playground_id', playgroundId)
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

/** Mängel eines Spielplatzes im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
export async function fetchDefectsForReport(
  sb: SupabaseClient,
  playgroundId: string,
  from: Date,
  to: Date,
): Promise<DefectWithPhotos[]> {
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  const { data, error } = await fetchAllOf(() => sb
    .from('defect')
    .select(`${DEFECT_COLS}, photo_urls, resolution_photo_urls`)
    .eq('playground_id', playgroundId)
    .gte('created_at', from.toISOString())
    .lte('created_at', end.toISOString()),
    [['created_at']]);
  if (error) fail('Mängel für den Bericht konnten nicht geladen werden', error);
  return (await signPhotos(sb, data ?? [])) as DefectWithPhotos[];
}

/** Was an diesem Ort außerhalb des Berichts-Zeitraums noch offen ist: „Weiter offen aus früherer Zeit“ im PDF-Bericht. */
export async function fetchWeiterOffen(
  sb: SupabaseClient,
  playgroundId: string,
  from: Date,
  to: Date,
): Promise<WeiterOffen<Defect, InspMeta>> {
  const [offene, pruefungen] = await Promise.all([fetchDefects(sb, { playgroundId, status: 'open' }), fetchInspectionMeta(sb)]);
  return weiterOffen(offene, pruefungen.filter((p) => p.playground_id === playgroundId), from, to);
}
