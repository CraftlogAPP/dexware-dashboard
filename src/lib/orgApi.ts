// Org/Team-Zugriffe — das Mandanten-Modell (org, membership, invite,
// list_members/create_invite-RPCs) ist in allen Dex-Apps identisch.

import type { SupabaseClient } from '@supabase/supabase-js';
import { anmeldungNachholen } from './anmeldeNetz';
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

export interface Org {
  id: string;
  name: string;
  land: 'DE' | 'AT' | 'CH';
  address: string | null;
  created_at: string;
}

/** admin = Verwalter (bisher nur WinterDex): Mitarbeiter + Team-Code und Mitarbeiter entfernen, sonst wie worker. */
export type Role = 'owner' | 'admin' | 'worker' | 'inspector';

/** Inhaber oder Verwalter (admin) — leitet den Betrieb, z. B. Einsätze ohne GPS nachtragen (WinterDex). */
export function isOwnerOrAdmin(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

/** Rollen-Name für die Anzeige. `workerLabel` z. B. „Prüfer“ bei PrüfDex. */
export function roleLabel(role: string | null | undefined, workerLabel = $t('rahmen.lib.orgApi.mitarbeiter')): string {
  return role === 'owner' ? $t('rahmen.lib.orgApi.inhaber') : role === 'admin' ? $t('rahmen.lib.orgApi.verwalter') : workerLabel;
}

export interface OrgContextData {
  org: Org;
  role: Role;
}

export interface Member {
  membership_id: string;
  user_id: string;
  email: string;
  role: Role;
  joined_at: string;
}

/**
 * Häufige Server-/Netzfehler verständlich auf Deutsch (alle Dashboards). Unbekannte Meldungen bleiben wie sie sind —
 * Aufrufer, die z. B. auf fehlende Spalten prüfen, sehen weiter den Originaltext.
 */
/** Art eines häufigen Server-/Netzfehlers — Kennzeichen statt Text (der Text ist im WinterDex-Bereich übersetzt). */
export type DbFehlerArt = 'netz' | 'recht' | 'anmeldung';
export function dbFehlerArt(error: { message?: string; code?: string }): DbFehlerArt | null {
  const m = error.message ?? '';
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|refresh result discarded/i.test(m)) return 'netz';
  if (error.code === '42501' || /row-level security|permission denied/i.test(m)) return 'recht';
  if (error.code === 'PGRST301' || error.code === 'PGRST303' || /jwt expired|invalid jwt|not authenticated/i.test(m)) return 'anmeldung';
  return null;
}

export function readableDbError(error: { message: string; code?: string }): string {
  const m = error.message ?? '';
  const art = dbFehlerArt(error);
  if (art === 'netz') {
    return $t('rahmen.lib.orgApi.keineVerbindungZumServer');
  }
  if (art === 'recht') {
    return $t('rahmen.lib.orgApi.dafuerFehltDirDie');
  }
  if (art === 'anmeldung') {
    return $t('rahmen.lib.orgApi.deineAnmeldungIstAbgelaufen');
  }
  return m;
}

/** Fehler aus fail(): Meldung wie bisher, dazu die Art (dbFehlerArt) und die Originalmeldung des Servers. */
export class DbFehler extends Error {
  art: DbFehlerArt | null;
  roh: string;
  /** Fehlernummer des Servers, z. B. 23505 = „gibt es schon“ */
  code?: string;
  constructor(message: string, art: DbFehlerArt | null, roh: string, code?: string) {
    super(message);
    this.art = art;
    this.roh = roh;
    this.code = code;
  }
}

export function fail(msg: string, error: { message: string; code?: string } | null): never {
  if (!error) throw new Error(msg);
  const text = readableDbError(error);
  // Originalmeldung für die Fehlersuche in der Konsole, auf der Seite nur der verständliche Text
  if (text !== error.message) console.error(`${msg}:`, error);
  throw new DbFehler(`${msg}: ${text}`, dbFehlerArt(error), error.message ?? '', error.code);
}

/**
 * Der Anmeldedienst hat geantwortet, und es ist niemand angemeldet (im Gegensatz zu: Er war nicht erreichbar).
 * 409 kommt nicht vom Server: Ein anderes Fenster hat die Anmeldung im selben Moment geändert.
 */
const istAbgemeldet = (error: { status?: number } | null): boolean =>
  !error || (error.status != null && error.status >= 400 && error.status < 500 && error.status !== 409 && error.status !== 429);

/**
 * Kennung des angemeldeten Kontos, null = nicht angemeldet. Antwortet der Anmeldedienst nicht, ist das ein Ladefehler:
 * Als „kein Betrieb“ gelesen böte die Seite einem Kunden „Betrieb anlegen“ an.
 */
export async function kontoId(sb: SupabaseClient): Promise<string | null> {
  let { data, error } = await sb.auth.getUser();
  // Die Bibliothek merkt sich ein gescheitertes Erneuern eine Minute lang, auch wenn das Netz längst wieder da ist.
  if (!data.user && !istAbgemeldet(error) && (await anmeldungNachholen(sb))) ({ data, error } = await sb.auth.getUser());
  if (data.user) return data.user.id;
  if (error && !istAbgemeldet(error)) fail($t('rahmen.lib.orgApi.betriebKonnteNichtGeladen'), error);
  return null;
}

/**
 * Org + eigene Rolle des eingeloggten Users (Modell: 1 User = 1 Betrieb).
 * select('*') statt fester Spaltenliste: die org-Tabellen der Apps sind
 * ähnlich, aber nicht identisch (z. B. gibt es `land` bei PrüfDex
 * erst seit dem 23.12.2026, ältere Betriebe haben es leer).
 */
export async function fetchOrgContext(
  sb: SupabaseClient,
): Promise<OrgContextData | null> {
  const uid = await kontoId(sb);
  if (!uid) return null;

  const { data: ms, error: mErr } = await sb
    .from('membership')
    .select('org_id, role')
    .eq('user_id', uid)
    .limit(1);
  if (mErr) fail($t('rahmen.lib.orgApi.mitgliedschaftKonnteNichtGeladen'), mErr);
  if (!ms || ms.length === 0) return null;

  const { data: org, error: oErr } = await sb
    .from('org')
    .select('*')
    .eq('id', ms[0].org_id)
    .single();
  if (oErr) fail($t('rahmen.lib.orgApi.betriebKonnteNichtGeladen'), oErr);

  return { org: org as Org, role: ms[0].role as Role };
}

/**
 * Org-Kontext für Apps OHNE membership-Tabelle (z. B. SchutzDex):
 * dort gehört die org direkt dem Auth-User (owner_user_id), Rolle ist
 * immer 'owner'.
 */
export async function fetchOwnerOrgContext(
  sb: SupabaseClient,
): Promise<OrgContextData | null> {
  const uid = await kontoId(sb);
  if (!uid) return null;

  const { data, error } = await sb
    .from('org')
    .select('*')
    .eq('owner_user_id', uid)
    .limit(1);
  if (error) fail($t('rahmen.lib.orgApi.betriebKonnteNichtGeladen'), error);
  if (!data || data.length === 0) return null;

  return { org: data[0] as Org, role: 'owner' };
}

export async function fetchMembers(sb: SupabaseClient): Promise<Member[]> {
  const { data, error } = await sb.rpc('list_members');
  if (error) fail($t('rahmen.lib.orgApi.teamKonnteNichtGeladen'), error);
  return (data ?? []) as Member[];
}

/** Owner: Mitglied aus dem Betrieb entfernen (RPC wie die App, remove_member). */
export async function removeMember(
  sb: SupabaseClient,
  membershipId: string,
): Promise<void> {
  const { error } = await sb.rpc('remove_member', { p_membership: membershipId });
  if (error) fail($t('rahmen.lib.orgApi.mitgliedKonnteNichtEntfernt'), error);
}

/**
 * Apps, deren Server Verwalter kennt (NACHTRAG-VERWALTER-2026-11-13: set_member_role, Rolle „admin“). KfzDex und
 * PrüfDex führen Verwalter als is_admin (set_member_admin) — KfzDex auf der eigenen Team-Seite.
 */
export const VERWALTER_APPS = new Set(['leiterdex', 'feuerdex', 'gurtdex', 'toredex', 'hebedex', 'geruestdex', 'regaldex', 'spieldex', 'winterdex']);

/** Server kennt die Verwalter-Rolle noch nicht (Nachtrag fehlt) — wortgleich mit verwalterUnavailable der Apps */
export function verwalterNichtBereit(e: { code?: string; message?: string } | null | undefined): boolean {
  return (
    e?.code === 'PGRST202' ||
    e?.code === '42883' ||
    e?.code === '23514' ||
    /could not find the function|function .* does not exist|violates check constraint/i.test(e?.message ?? '')
  );
}
const $VERWALTER_NICHT_BEREIT = () => $t('rahmen.lib.orgApi.verwalterWerdenFuerDiese');
export let VERWALTER_NICHT_BEREIT = $VERWALTER_NICHT_BEREIT();
$modulText(() => (VERWALTER_NICHT_BEREIT = $VERWALTER_NICHT_BEREIT()));

/** Verwalter ernennen (admin) oder zurückstufen (worker) — nur der Inhaber, der Server prüft selbst (set_member_role). */
export async function setMemberRole(sb: SupabaseClient, userId: string, role: 'admin' | 'worker'): Promise<void> {
  const { error } = await sb.rpc('set_member_role', { p_user: userId, p_role: role });
  if (error && verwalterNichtBereit(error)) throw new Error(VERWALTER_NICHT_BEREIT);
  if (error) fail($t('rahmen.lib.orgApi.rolleKonnteNichtGeaendert'), error);
}

/** Text der Rückfrage wie in den Apps (TeamScreen onSetRole); `bestand` z. B. „Standorte und Leitern“. */
export function verwalterFrage(email: string, befoerdern: boolean, workerLabel: string, bestand: string): string {
  return befoerdern
    ? $t('rahmen.lib.orgApi.zumVerwalterMachenDarf', { email, workerLabel }) +
        $t('rahmen.lib.orgApi.aboBetriebsdatenUndBleiben', { bestand })
    : $t('rahmen.lib.orgApi.verwalterRechteEntziehenBleibt', { email, w: workerLabel === 'Prüfer' ? $t('rahmen.lib.orgApi.pruefer') : $t('rahmen.lib.orgApi.mitarbeiter') });
}

/** Betriebsdaten ändern — Name + Land (+ LeiterDex-Prüffrist), wie app-seitiges saveSettings. */
export async function updateOrg(
  sb: SupabaseClient,
  orgId: string,
  /** nur, was geändert wurde */
  input: { name?: string; land?: Org['land']; expert_interval_days?: number },
): Promise<void> {
  if (!Object.keys(input).length) return;
  const { data, error } = await sb.from('org').update(input).eq('id', orgId).select('id');
  if (error) fail($t('rahmen.lib.orgApi.betriebKonnteNichtGespeichert'), error);
  // Fehlt das Recht, ändert der Server still nichts
  if (!data?.length) fail($t('rahmen.lib.orgApi.betriebKonnteNichtGespeichert'), { code: '42501', message: '' });
}

export interface TeamCode {
  code: string;
  expires_at: string;
  use_count: number;
}

/** true, wenn die RPC in dieser App (noch) nicht existiert → älteres Modell nutzen. */
const missingRpc = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST202' || /could not find the function|does not exist/i.test(e.message ?? ''));

/**
 * Owner: EIN Team-Code für alle Mitarbeiter (seit 03.11.2026: 30 Tage, beliebig oft
 * einlösbar). renew = true macht den alten sofort ungültig. null = App kennt den
 * Team-Code noch nicht (dann Einzelcode über createInvite).
 */
export async function fetchTeamCode(sb: SupabaseClient, renew = false): Promise<TeamCode | null> {
  const { data, error } = await sb.rpc('team_code', { p_renew: renew });
  if (missingRpc(error)) return null;
  if (error) fail($t('rahmen.lib.orgApi.teamCodeKonnteNicht'), error);
  const r = (Array.isArray(data) ? data[0] : data) as TeamCode | undefined;
  return r?.code ? r : null;
}

/**
 * Owner: Teamgröße mit dem Abo abgleichen (Server fragt RevenueCat: Pro 20 · Team 50 ·
 * Team XL 100 · größer per Vertrag). null = App hat noch keine Teamgrößen-Stufen.
 */
export async function fetchSeats(sb: SupabaseClient, fallbackLimit = 20): Promise<{ limit: number; members: number } | null> {
  const { data, error } = await sb.rpc('sync_seat_limit');
  if (missingRpc(error)) return null;
  if (error) return null; // Anzeige ist Komfort — nie die Team-Seite blockieren
  const r = (Array.isArray(data) ? data[0] : data) as { seat_limit?: number; members?: number } | undefined;
  return r ? { limit: r.seat_limit ?? fallbackLimit, members: r.members ?? 0 } : null;
}

/** Owner: 7 Tage gültigen Beitrittscode erzeugen (Präfix je App, z. B. WD-/SD-/RD-). */
export async function createInvite(sb: SupabaseClient): Promise<string> {
  const { data, error } = await sb.rpc('create_invite');
  if (error) fail($t('rahmen.lib.orgApi.einladungscodeKonnteNichtErstell'), error);
  return data as string;
}
