import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, kontoId, type OrgContextData, VERWALTER_NICHT_BEREIT, verwalterNichtBereit } from '../lib/orgApi';
import { fetchAllOf } from '../lib/completeQueries';
import { einmalAnlegen, ersterStandGespeichert, type Versuch } from '../lib/einmal';
import { mitLetzterUvv, UVV_STAND_COLS, type UvvStand } from './due';
import type {
  Driver,
  LicenseCheck,
  LicenseExportRow,
  OrgMember,
  UvvExportRow,
  UvvInspection,
  Vehicle,
} from './types';
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/kd.ts';

/**
 * Org-Kontext für KfzDex: eigenes Mandanten-Modell mit Tabelle `org_member`
 * (statt `membership`) und Rollen owner/member. RLS liefert nur Orgs mit
 * eigener Mitgliedschaft — die Rolle ergibt sich aus owner_user_id.
 */
export async function fetchKfzOrgContext(
  sb: SupabaseClient,
): Promise<OrgContextData | null> {
  const uid = await kontoId(sb);
  if (!uid) return null;

  const { data, error } = await sb.from('org').select('*').limit(1).maybeSingle();
  if (error) fail($t('kd.api.betriebKonnteNichtGeladen'), error);
  if (!data) return null;

  return {
    org: data,
    role: data.owner_user_id === uid ? 'owner' : 'worker',
  };
}

/** Server-Funktion fehlt (Nachtrag noch nicht eingespielt). */
function isMissingFunction(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false;
  if (e.code === 'PGRST202' || e.code === '42883') return true;
  return /could not find the function|function .* does not exist/i.test(String(e.message ?? ''));
}

export interface KfzTeamCode {
  /** Einladungscode — null, wenn der Nutzer ihn nicht sehen darf (Mitglied). */
  code: string | null;
  /** Darf den Code sehen und erneuern (Inhaber; mit Nachtrag auch Verwalter). */
  canManage: boolean;
}

/**
 * Einladungscode des Betriebs.
 * Mit NACHTRAG-VERWALTER-2026-11-13 (KfzDex): Der Code liegt in org_code und kommt nur über team_code() an Inhaber und
 * Verwalter; Mitglieder bekommen „only owners …“ → kein Code. Ohne Nachtrag (Funktion fehlt): wie bisher direkt aus
 * der org-Zeile, erneuern darf dann nur der Inhaber.
 */
export async function fetchKfzTeamCode(sb: SupabaseClient, isOwner: boolean): Promise<KfzTeamCode> {
  const { data, error } = await sb.rpc('team_code');
  if (!error) return { code: (data as string | null) ?? null, canManage: true };
  if (/only owners/i.test(String(error.message ?? ''))) return { code: null, canManage: false };
  if (!isMissingFunction(error)) fail($t('kd.api.einladungscodeKonnteNichtGeladen'), error);
  const row = await sb.from('org').select('invite_code').limit(1).maybeSingle();
  if (row.error) fail($t('kd.api.einladungscodeKonnteNichtGeladen'), row.error);
  return { code: (row.data?.invite_code as string | null | undefined) ?? null, canManage: isOwner };
}

/** Neuen Einladungscode erzeugen (Inhaber; mit Nachtrag auch Verwalter) — der alte wird sofort ungültig. */
export async function renewKfzTeamCode(sb: SupabaseClient): Promise<string> {
  const { data, error } = await sb.rpc('renew_invite_code');
  if (error) fail($t('kd.api.neuerEinladungscodeKonnteNicht'), error);
  return data as string;
}

/** Verwalter ernennen / Rechte entziehen (nur Inhaber; der Server prüft selbst) — wie setMemberAdmin der App. */
export async function setKfzMemberAdmin(sb: SupabaseClient, memberId: string, admin: boolean): Promise<void> {
  const { error } = await sb.rpc('set_member_admin', { p_member: memberId, p_admin: admin });
  if (error && verwalterNichtBereit(error)) throw new Error(VERWALTER_NICHT_BEREIT);
  if (error) fail($t('kd.api.rolleKonnteNichtGeaendert'), error);
}

/** Rückfrage wie die App (SettingsScreen) */
export function kfzVerwalterFrage(wer: string, befoerdern: boolean): string {
  return befoerdern
    ? $t('kd.api.zumVerwalterMachenDarf', { wer })
    : $t('kd.api.verwalterRechteEntziehenBleibt', { wer });
}

export async function fetchOrgMembers(sb: SupabaseClient): Promise<OrgMember[]> {
  const { data, error } = await sb
    .from('org_member')
    .select('*')
    .order('created_at');
  if (error) fail($t('kd.api.teamKonnteNichtGeladen'), error);
  return (data ?? []) as OrgMember[];
}

// Fahrzeuge/Fahrer vollständig (seitenweise): Übersicht und Fälligkeiten zählen sonst ab 1.000 still zu wenig.
// Fahrzeuge immer mit ihrer jüngsten UVV-Prüfung: Ohne sie stünde ein durchgefallenes Fahrzeug grün da.
export async function fetchVehicles(sb: SupabaseClient): Promise<Vehicle[]> {
  const [fahrzeuge, pruefungen] = await Promise.all([
    fetchAllOf<Vehicle>(() => sb.from('vehicle').select('*'), [['plate']]),
    fetchAllOf<UvvStand>(() => sb.from('uvv_inspection').select(UVV_STAND_COLS)),
  ]);
  if (fahrzeuge.error) fail($t('kd.api.fahrzeugeKonntenNichtGeladen'), fahrzeuge.error);
  if (pruefungen.error) fail($t('kd.api.uvvPruefungenKonntenNicht'), pruefungen.error);
  return mitLetzterUvv(fahrzeuge.data ?? [], pruefungen.data ?? []);
}

export async function fetchDrivers(sb: SupabaseClient): Promise<Driver[]> {
  const { data, error } = await fetchAllOf<Driver>(() => sb.from('driver').select('*'), [['active', false], ['name']]);
  if (error) fail($t('kd.api.fahrerKonntenNichtGeladen'), error);
  return (data ?? []) as Driver[];
}

export async function fetchUvvInspections(
  sb: SupabaseClient,
  filter: { vehicleId?: string; limit?: number } = {},
): Promise<UvvInspection[]> {
  let q = sb
    .from('uvv_inspection')
    .select('*')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(filter.limit ?? 500);
  if (filter.vehicleId) q = q.eq('vehicle_id', filter.vehicleId);
  const { data, error } = await q;
  if (error) fail($t('kd.api.uvvPruefungenKonntenNicht'), error);
  return (data ?? []) as UvvInspection[];
}

// ── Excel-Liste: komplette Historie (seitenweise, ohne 500er-Grenze), neueste zuerst wie in den Historien ─────

export async function fetchUvvInspectionsAll(sb: SupabaseClient): Promise<UvvExportRow[]> {
  const { data, error } = await fetchAllOf<UvvExportRow>(
    () => sb.from('uvv_inspection').select('id, vehicle_id, date, inspector, result, defects, checklist, created_at'),
    [['date', false], ['created_at', false], ['id', false]],
  );
  if (error) fail($t('kd.api.uvvPruefungenKonntenNicht'), error);
  return data;
}

/** Ohne photo_uri — das Foto liegt nur auf dem kontrollierenden Gerät. */
export async function fetchLicenseChecksAll(sb: SupabaseClient): Promise<LicenseExportRow[]> {
  const { data, error } = await fetchAllOf<LicenseExportRow>(
    () => sb.from('license_check').select('id, driver_id, date, checked_by, created_at'),
    [['date', false], ['created_at', false], ['id', false]],
  );
  if (error) fail($t('kd.api.fuehrerscheinkontrollenKonntenNi'), error);
  return data;
}

// ── Schreiben (Format identisch zur Mobile-App, src/lib/queries.ts) ─────────

export interface VehicleInput {
  plate: string;
  name: string | null;
  type: Vehicle['type'];
  first_registration: string | null;
  last_uvv: string | null;
}

/** Zeile der Tabelle vehicle (created_at/updated_at setzt der Server) */
export type VehicleRow = VehicleInput & { id: string; org_id: string };

/** Kennzeichen wie die App speichert: groß, ohne Rand- und doppelte Leerzeichen — Formular, Import und App gleich. */
export const normPlate = (plate: string) => plate.trim().toUpperCase().replace(/\s+/g, ' ');

/** Neues Fahrzeug wie das Formular „Fahrzeug anlegen“ — eine Quelle für das Formular und den Import (feste id). */
export function vehicleRow(orgId: string, input: VehicleInput, id: string = crypto.randomUUID()): VehicleRow {
  return { id, org_id: orgId, ...input, plate: normPlate(input.plate) };
}

export async function insertVehicle(
  sb: SupabaseClient,
  orgId: string,
  input: VehicleInput,
  id?: string,
): Promise<void> {
  const { error } = await sb.from('vehicle').insert(vehicleRow(orgId, input, id));
  if (error) fail($t('kd.api.fahrzeugKonnteNichtAngelegt'), error);
}

/** Neue Fahrzeuge aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertVehicles(sb: SupabaseClient, rows: VehicleRow[]): Promise<void> {
  const { error } = await sb.from('vehicle').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail($t('kd.api.fahrzeugeKonntenNichtAngelegt'), error);
}

/**
 * Nur die geänderten Felder schreiben (dialogs.tsx rechnet sie mit nurGeaendert aus): Ein Formular, das vor einer neuen
 * UVV-Prüfung in der App geöffnet wurde, setzt sonst last_uvv auf den alten Stand zurück. Nichts geändert = kein Aufruf.
 */
export async function updateVehicle(
  sb: SupabaseClient,
  id: string,
  input: Partial<VehicleInput>,
): Promise<void> {
  if (Object.keys(input).length === 0) return;
  const { error } = await sb
    .from('vehicle')
    // Kennzeichen beim Bearbeiten genauso groß wie beim Anlegen (wie die App)
    .update({ ...input, ...(input.plate !== undefined ? { plate: normPlate(input.plate) } : {}), updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) fail($t('kd.api.fahrzeugKonnteNichtGespeichert'), error);
}

/** Löschen darf nur der Inhaber (Migration 0005) — für alle anderen löscht der Server still 0 Zeilen. */
const $NUR_INHABER_LOESCHT = () => $t('kd.api.loeschenDarfNurDer');
export let NUR_INHABER_LOESCHT = $NUR_INHABER_LOESCHT();
$modulText(() => (NUR_INHABER_LOESCHT = $NUR_INHABER_LOESCHT()));

/** Fahrzeug löschen — wie die App; UVV-Prüfungen hängen per FK-Cascade dran. 0 gelöschte Zeilen = keine Berechtigung. */
export async function deleteVehicle(sb: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await sb.from('vehicle').delete().eq('id', id).select('id');
  if (error) fail($t('kd.api.fahrzeugKonnteNichtGeloescht'), error);
  if (!data || data.length === 0) throw new Error($t('kd.api.fahrzeugWurdeNichtGeloescht', { NUR_INHABER_LOESCHT }));
}

export interface DriverInput {
  name: string;
  license_classes: string | null;
  check_interval_months: number;
  last_check: string | null;
  active: boolean;
}

/** Zeile der Tabelle driver (created_at/updated_at setzt der Server) */
export type DriverRow = DriverInput & { id: string; org_id: string };

/** Neuer Fahrer wie das Formular „Fahrer anlegen“ — eine Quelle für das Formular und den Import (feste id). */
export function driverRow(orgId: string, input: DriverInput, id: string = crypto.randomUUID()): DriverRow {
  return { id, org_id: orgId, ...input };
}

export async function insertDriver(
  sb: SupabaseClient,
  orgId: string,
  input: DriverInput,
  id?: string,
): Promise<void> {
  const { error } = await sb.from('driver').insert(driverRow(orgId, input, id));
  if (error) fail($t('kd.api.fahrerKonnteNichtAngelegt'), error);
}

/** Neue Fahrer aus dem Import (feste ids): „gibt es schon“ bei EINER Zeile = Wiederholung nach verlorener Antwort. */
export async function insertDrivers(sb: SupabaseClient, rows: DriverRow[]): Promise<void> {
  const { error } = await sb.from('driver').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail($t('kd.api.fahrerKonntenNichtAngelegt'), error);
}

/** Nur die geänderten Felder (wie updateVehicle) — schützt last_check vor dem Zurücksetzen. */
export async function updateDriver(
  sb: SupabaseClient,
  id: string,
  input: Partial<DriverInput>,
): Promise<void> {
  if (Object.keys(input).length === 0) return;
  const { error } = await sb
    .from('driver')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) fail($t('kd.api.fahrerKonnteNichtGespeichert'), error);
}

/** Fahrer löschen — wie die App; Führerscheinkontrollen hängen per FK-Cascade dran. 0 Zeilen = keine Berechtigung. */
export async function deleteDriver(sb: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await sb.from('driver').delete().eq('id', id).select('id');
  if (error) fail($t('kd.api.fahrerKonnteNichtGeloescht'), error);
  if (!data || data.length === 0) throw new Error($t('kd.api.fahrerWurdeNichtGeloescht', { NUR_INHABER_LOESCHT }));
}

/** UVV-Prüfung erfassen + letzte UVV am Fahrzeug fortschreiben (wie die App). */
export async function addUvvInspection(
  sb: SupabaseClient,
  orgId: string,
  input: {
    vehicle_id: string;
    date: string;
    inspector: string;
    result: UvvInspection['result'];
    defects: string | null;
    checklist: Record<string, boolean>;
  },
  versuch: Versuch,
): Promise<string | null> {
  // Bestandene Prüfung startet die 12-Monats-Frist neu (wie die App).
  const frist = async (p: typeof input): Promise<string | null> => {
    if (p.result !== 'bestanden') return null;
    const { error } = await sb
      .from('vehicle')
      .update({ last_uvv: p.date, updated_at: new Date().toISOString() })
      .eq('id', p.vehicle_id)
      // Nur vorziehen: eine nachgetragene ältere Erfassung darf ein neueres Datum nicht überschreiben (wie „Vor Ort“).
      .or(`last_uvv.is.null,last_uvv.lt.${p.date}`);
    return error ? $t('kd.api.diePruefungWurdeGespeichert', { message: error.message }) : null;
  };
  const anlegen = async (id: string) => {
    const { error } = await sb.from('uvv_inspection').insert({ id, org_id: orgId, ...input });
    if (error) fail($t('kd.api.uvvPruefungKonnteNicht'), error);
  };
  // War sie nach einer verlorenen Antwort schon da, fehlt die Frist noch
  await einmalAnlegen(sb, 'uvv_inspection', versuch, input, anlegen, ersterNachweis(versuch, frist));
  // Die Prüfung ist zu diesem Zeitpunkt schon gespeichert: kein Fehler, nur ein Hinweis
  return frist(input);
}

/**
 * Der erste Nachweis kam doch an, danach wurde im Formular etwas geändert: Er bleibt, wie er ist. Seine Frist wird nachgetragen,
 * sonst stünden Fahrzeug oder Fahrer weiter auf „überfällig“. Dann sagt die Seite, dass die Änderung nicht gespeichert ist.
 */
function ersterNachweis<T>(versuch: Versuch, frist: (erster: T) => Promise<string | null>): () => Promise<never> {
  const erster = versuch.gesendet;
  return async () => {
    versuch.gesendet = erster;
    throw new Error((erster ? await frist(JSON.parse(erster) as T) : null) ?? ersterStandGespeichert());
  };
}

/** Führerscheinkontrolle erfassen + letzte Kontrolle am Fahrer fortschreiben. */
export async function addLicenseCheck(
  sb: SupabaseClient,
  orgId: string,
  input: { driver_id: string; date: string; checked_by: string },
  versuch: Versuch,
): Promise<string | null> {
  const frist = async (k: typeof input): Promise<string | null> => {
    const { error } = await sb
      .from('driver')
      .update({ last_check: k.date, updated_at: new Date().toISOString() })
      .eq('id', k.driver_id)
      // Nur vorziehen: eine nachgetragene ältere Erfassung darf ein neueres Datum nicht überschreiben (wie „Vor Ort“).
      .or(`last_check.is.null,last_check.lt.${k.date}`);
    return error ? $t('kd.api.dieKontrolleWurdeGespeichert', { message: error.message }) : null;
  };
  const anlegen = async (id: string) => {
    const { error } = await sb.from('license_check').insert({ id, org_id: orgId, ...input, photo_uri: null });
    if (error) fail($t('kd.api.fuehrerscheinkontrolleKonnteNich'), error);
  };
  await einmalAnlegen(sb, 'license_check', versuch, input, anlegen, ersterNachweis(versuch, frist));
  return frist(input);
}

export async function fetchLicenseChecks(
  sb: SupabaseClient,
  filter: { driverId?: string; limit?: number } = {},
): Promise<LicenseCheck[]> {
  let q = sb
    .from('license_check')
    .select('*')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(filter.limit ?? 500);
  if (filter.driverId) q = q.eq('driver_id', filter.driverId);
  const { data, error } = await q;
  if (error) fail($t('kd.api.fuehrerscheinkontrollenKonntenNi'), error);
  return (data ?? []) as LicenseCheck[];
}
