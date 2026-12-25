import type { SupabaseClient } from '@supabase/supabase-js';
import { fail } from '../lib/orgApi';
import { geaendertSeit } from '../lib/nurGeaendert';
import { fetchAllOf } from '../lib/completeQueries';
import type {
  Assignment,
  AssignmentStatus,
  Briefing,
  Completion,
  CompletionExportRow,
  Member,
} from './types';

// Unterweisungs-Listen ohne die großen jsonb-Spalten content/questions.
const BRIEFING_COLS =
  'id, org_id, titel, thema, land, branche, taetigkeit, generiert_von, version, created_at';

export async function fetchMembers(sb: SupabaseClient): Promise<Member[]> {
  const { data, error } = await fetchAllOf(() => sb.from('member').select('*'), [['aktiv', false], ['name']]);
  if (error) fail('Mitarbeiter konnten nicht geladen werden', error);
  return (data ?? []) as Member[];
}

export async function fetchBriefings(sb: SupabaseClient): Promise<Briefing[]> {
  const { data, error } = await fetchAllOf(() => sb.from('briefing').select(BRIEFING_COLS), [['created_at', false]]);
  if (error) fail('Unterweisungen konnten nicht geladen werden', error);
  return (data ?? []) as Briefing[];
}

// ── Schreiben (Format identisch zur App, src/lib/queries.ts) ────────────────

export interface MemberInput {
  name: string;
  taetigkeit: string | null;
  email: string | null;
  telefon: string | null;
  eintritt_am: string | null;
  aktiv: boolean;
}

export async function insertMember(
  sb: SupabaseClient,
  orgId: string,
  input: MemberInput,
  id: string = crypto.randomUUID(),
): Promise<void> {
  const { error } = await sb.from('member').insert({ id, org_id: orgId, ...input });
  if (error) fail('Mitarbeiter konnte nicht angelegt werden', error);
}

/** Mit `staende` (lib/useStaende.ts) geht nur hinaus, was hier geändert wurde. Sonst nähme ein alter Tab z. B. „aktiv“ zurück. */
export async function updateMember(
  sb: SupabaseClient,
  id: string,
  input: MemberInput,
  staende?: readonly MemberInput[],
): Promise<void> {
  const neu = staende ? geaendertSeit(staende, input) : input;
  if (!Object.keys(neu).length) return;
  const { data, error } = await sb.from('member').update(neu).eq('id', id).select('id');
  if (error) fail('Mitarbeiter konnte nicht gespeichert werden', error);
  if (!data?.length) fail('Mitarbeiter konnte nicht gespeichert werden', { code: '42501', message: '' });
}

/**
 * Mitarbeiter löschen — wie die App (deleteMember). Bestehende Nachweise bleiben
 * erhalten (completion.member_id ist FK „on delete set null", signed_name bleibt);
 * offene Zuweisungen werden per Cascade (assignment.member_id) mitgelöscht.
 */
export async function deleteMember(sb: SupabaseClient, id: string): Promise<void> {
  const { error } = await sb.from('member').delete().eq('id', id);
  if (error) fail('Mitarbeiter konnte nicht gelöscht werden', error);
}

/** Anzahl der Nachweise, die auf diese Unterweisung verweisen — für die
 * Lösch-Warnung (wie die App, countBriefingCompletions). */
export async function countBriefingCompletions(
  sb: SupabaseClient,
  briefingId: string,
): Promise<number> {
  const { count, error } = await sb
    .from('completion')
    .select('id', { count: 'exact', head: true })
    .eq('briefing_id', briefingId);
  if (error) fail('Anzahl der Nachweise konnte nicht ermittelt werden', error);
  return count ?? 0;
}

/**
 * Unterweisung löschen — wie die App (deleteBriefing). Bestehende Nachweise
 * bleiben erhalten (completion.briefing_id ist FK „on delete set null");
 * Zuweisungen werden per Cascade (assignment.briefing_id) mitgelöscht.
 */
export async function deleteBriefing(sb: SupabaseClient, id: string): Promise<void> {
  const { error } = await sb.from('briefing').delete().eq('id', id);
  if (error) fail('Unterweisung konnte nicht gelöscht werden', error);
}

export interface AssignmentInput {
  briefing_id: string;
  member_id: string;
  faellig_am: string | null;
  wiederholung: string;
}

/** Unterweisung einem Mitarbeiter zuweisen (Status startet 'offen'). */
export async function addAssignment(
  sb: SupabaseClient,
  orgId: string,
  input: AssignmentInput,
  id: string = crypto.randomUUID(),
): Promise<void> {
  const { error } = await sb.from('assignment').insert({ id, org_id: orgId, ...input });
  if (error) fail('Zuweisung konnte nicht angelegt werden', error);
}

export interface AssignmentFilter {
  memberId?: string;
  status?: AssignmentStatus;
  limit?: number;
}

/**
 * Gibt es im Betrieb Zuweisungen? (Büro-Planung, die App nutzt sie nicht — Entscheid Alex/Team-Lead 01.12.2026:
 * Menüpunkt „Zuweisungen“ nur für Betriebe MIT Bestand). Fehler → null (dann bleibt der Menüpunkt sichtbar, nie
 * jemandem den Zugang zu vorhandenen Daten nehmen).
 */
export async function countAssignments(sb: SupabaseClient, filter: { memberId?: string } = {}): Promise<number | null> {
  let q = sb.from('assignment').select('id', { count: 'exact', head: true });
  if (filter.memberId) q = q.eq('member_id', filter.memberId);
  const { count, error } = await q;
  return error ? null : (count ?? 0);
}

/** Menüpunkt „Zuweisungen“ zeigen? Nur bei Bestand — oder wenn die Zahl nicht feststellbar ist. */
export function zuweisungenZeigen(anzahl: number | null | undefined): boolean {
  return anzahl === null || (anzahl ?? 0) > 0;
}

export async function fetchAssignments(
  sb: SupabaseClient,
  filter: AssignmentFilter = {},
): Promise<Assignment[]> {
  const build = () => {
    let q = sb.from('assignment').select('*');
    if (filter.memberId) q = q.eq('member_id', filter.memberId);
    if (filter.status) q = q.eq('status', filter.status);
    return q;
  };
  // Ohne limit vollständig (Kennzahlen offen/überfällig, je Mitarbeiter/Unterweisung) — auch über 1.000 Zuweisungen.
  const { data, error } = filter.limit
    ? await build()
        .order('faellig_am', { ascending: true, nullsFirst: false })
        .order('id')
        .limit(filter.limit)
    : await fetchAllOf(build, [['faellig_am', true, { nullsFirst: false }]]);
  if (error) fail('Zuweisungen konnten nicht geladen werden', error);
  return (data ?? []) as Assignment[];
}

export interface CompletionFilter {
  memberId?: string;
  limit?: number;
}

export async function fetchCompletions(
  sb: SupabaseClient,
  filter: CompletionFilter = {},
): Promise<Completion[]> {
  const build = () => {
    // Feste Spalten (alle aus 0001_init) statt '*': signature_path enthält die Unterschrift als PNG-Daten-URI
    // (wie in der App) — die Listen brauchen sie nicht, sie würde jede Seite mit allen Unterschriften laden.
    const q = sb
      .from('completion')
      .select('id, org_id, assignment_id, member_id, briefing_id, briefing_version, abgeschlossen_am, check_score, check_passed, signed_name, device_info, created_at');
    return filter.memberId ? q.eq('member_id', filter.memberId) : q;
  };
  // Ohne limit vollständig (Nachweisliste, letzter Nachweis je Mitarbeiter) — auch über 1.000 Nachweise.
  const { data, error } = filter.limit
    ? await build()
        .order('abgeschlossen_am', { ascending: false })
        .order('id', { ascending: false })
        .limit(filter.limit)
    : await fetchAllOf(build, [['abgeschlossen_am', false], ['id', false]]);
  if (error) fail('Nachweise konnten nicht geladen werden', error);
  return (data ?? []) as Completion[];
}

// Excel-Liste: Nachweise vollständig, aber OHNE Unterschrift (signature_path ist eine PNG-Daten-URI in der Zeile).
const COMPLETION_EXPORT_COLS =
  'id, member_id, briefing_id, briefing_version, abgeschlossen_am, check_score, check_passed, signed_name, device_info';
// Spalten aus Nachträgen — fehlt eine in der Datenbank, wird mit weniger Spalten erneut gelesen.
const COMPLETION_EXPORT_EXTRAS = ['briefing_titel, unterwiesen_von, entry_hash', 'entry_hash', ''];

const missingColumn = (e: { code?: string; message?: string }) =>
  e.code === '42703' || e.code === 'PGRST204' || /column .* does not exist|could not find the .* column/i.test(e.message ?? '');

export async function fetchCompletionsForExport(sb: SupabaseClient): Promise<CompletionExportRow[]> {
  let lastError: { message: string; code?: string } | null = null;
  for (const extra of COMPLETION_EXPORT_EXTRAS) {
    const cols = extra ? `${COMPLETION_EXPORT_COLS}, ${extra}` : COMPLETION_EXPORT_COLS;
    const { data, error } = await fetchAllOf<CompletionExportRow>(
      () => sb.from('completion').select(cols),
      [['abgeschlossen_am', false], ['id', false]],
    );
    if (!error) return data;
    lastError = error;
    if (!missingColumn(error)) break;
  }
  fail('Nachweise konnten nicht geladen werden', lastError);
}

/** Exakte Anzahl der Nachweise seit `since` (count statt Zeilen zählen). */
export async function countCompletionsSince(sb: SupabaseClient, since: Date): Promise<number> {
  const { count, error } = await sb
    .from('completion')
    .select('id', { count: 'exact', head: true })
    .gte('abgeschlossen_am', since.toISOString());
  if (error) fail('Anzahl der Nachweise konnte nicht ermittelt werden', error);
  return count ?? 0;
}
