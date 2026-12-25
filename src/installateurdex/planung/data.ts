// Datenquelle der Planung (Plantafel + Zeiten) — gleiche Tabellen und RLS wie die App:
//   appointment (InstallateurDex/supabase/plantafel.sql), time_entry (zeit.sql),
//   service_request.scheduled_at (termin.sql) und RPC set_request_status.
// Beispieldaten: planung/demo.ts (nur über ext-demo.ts / DemoArea — hier NIE importieren).

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Role } from '../../lib/orgApi';
import { einmalAnlegen, neuerVersuch, type Versuch } from '../../lib/einmal';
import { fetchAllRows } from '../fetchAll';
import type { Appt, ApptInput, ApptStatus, PlanRequest, TimeEntry, TimePatch, TimeTarget } from './logic';
import { targetToRow, type WorkTarget } from './zeitbuch';

export interface PlanungData {
  /** Eigene Nutzer-ID (auth.uid()). `role` brauchen nur die Beispieldaten (Ansicht Inhaber/Mitarbeiter). */
  myUserId(role: Role): Promise<string | null>;
  /** Termine mit Beginn in [from, to) — alle im Betrieb sehen alle (appt_select). */
  appointments(from: Date, to: Date): Promise<Appt[]>;
  /** `versuch`: feste Kennung aus dem Formular — ein zweites Tippen nach verlorener Antwort legt keinen zweiten Termin an */
  createAppointment(orgId: string, input: ApptInput, versuch?: Versuch): Promise<void>;
  /** Nur die übergebenen Felder ändern, der Rest bleibt, wie er am Server steht. Nichts zu ändern → nichts gesendet. */
  updateAppointment(id: string, input: Partial<ApptInput>): Promise<void>;
  setAppointmentStatus(id: string, status: ApptStatus): Promise<void>;
  deleteAppointment(id: string): Promise<void>;
  /** Anfragen mit vom Kunden gewähltem Termin in [from, to), ohne erledigte/abgelehnte. */
  scheduledRequests(from: Date, to: Date): Promise<PlanRequest[]>;
  /** Offene Anfragen (neu / Termin geplant) — für die Auswahl „Anfrage“ im Termin-Dialog. */
  openRequests(): Promise<PlanRequest[]>;
  /** Anfrage „Termin geplant“ setzen (wie die App nach dem Speichern eines Termins zu einer neuen Anfrage). */
  markRequestScheduled(id: string): Promise<void>;
  /** Zeiten mit Beginn in [from, to). Inhaber: alle im Betrieb, sonst nur die eigenen (time_select). */
  timeEntries(from: Date, to: Date): Promise<TimeEntry[]>;
  /** Zeit korrigieren: Die Funktion bekommt die Notiz vom Server und nennt nur, was sich ändert. Nichts → nichts gesendet. */
  updateTimeEntry(id: string, aenderung: (frisch: Pick<TimeEntry, 'note'>) => Partial<TimePatch>): Promise<void>;
  deleteTimeEntry(id: string): Promise<void>;
  /** Sollzeiten (Inhaber: alle im Betrieb, sonst die eigene). null = Tabelle fehlt noch (SQL vom 07.11. nicht eingespielt). */
  timeTargets(): Promise<TimeTarget[] | null>;
  /** Sollzeit einer Person setzen (Upsert; null = keine Sollzeit). RLS: Inhaber für alle im Betrieb. */
  setTimeTarget(orgId: string, userId: string, target: WorkTarget | null): Promise<void>;
}

const APPT_COLS =
  'id, org_id, site_id, asset_id, request_id, assigned_to, assigned_name, title, note, starts_at, ends_at, status, created_by, created_at, updated_at';
const REQ_COLS = 'id, site_id, asset_id, kind, status, contact_name, created_at, scheduled_at, scheduled_end';
const TIME_COLS = 'id, org_id, user_id, user_name, kind, started_at, ended_at, site_id, note, edited_by, edited_at, created_at';
// Seit NACHTRAG-ZEITBUCH-2026-11-07.sql: „in Rechnung übernommen“. Ältere Datenbank → einmal ohne, dann nicht mehr fragen.
const TIME_COLS_BILLED = TIME_COLS + ', billed_at';
let billedColumn = true;
// time_entry.corrected_at (NACHTRAG-SYNC-2026-11-08): fehlt die Spalte noch, in dieser Sitzung ohne sie korrigieren
let correctedColumn = true;
// time_entry.nachgereicht_am (InstallateurDex NACHTRAG-ZEIT-NACHREICHEN-2026-12-01, setzt nur der Server): fehlt die Spalte
// noch, in dieser Sitzung ohne sie lesen. Wird nie geschrieben.
let nachgereichtColumn = true;
const isMissing = (e: PgError) =>
  !!e && (['42P01', '42703', 'PGRST205', 'PGRST204'].includes(e.code ?? '') || /does not exist|could not find/i.test(e.message ?? ''));

/** Die Tabelle gibt es auf dem Server noch nicht. Alles andere (Netz, Anmeldung, Zeitüberschreitung) ist eine Störung. */
export class NichtEingerichtet extends Error {}

type PgError = { message: string; code?: string; details?: string | null; hint?: string | null } | null;

/** Häufige englische Server-/Netzwerkmeldungen verständlich machen; den Rohtext nur in die Konsole (Fehlersuche). */
function plain(e: NonNullable<PgError>): string {
  console.error(e);
  const m = e.message ?? '';
  if (/Failed to fetch|NetworkError|network|Load failed|timeout/i.test(m)) return 'Keine Verbindung — bitte erneut versuchen.';
  if (/JWT expired|invalid JWT|not authenticated/i.test(m) || e.code === 'PGRST301' || e.code === 'PGRST303') return 'Sitzung abgelaufen — bitte neu anmelden.';
  if (e.code === '42501' || /row-level security|permission denied/i.test(m)) return 'Dafür fehlt die Berechtigung.';
  if (e.code === 'P0001' && m) return m; // eigene Meldung aus einem Datenbank-Trigger (deutsch)
  return 'Unerwarteter Fehler — bitte neu laden und erneut versuchen.';
}

/** Datenbank-Fehler verständlich auf Deutsch. */
function apptError(msg: string, e: PgError): never {
  if (!e) throw new Error(msg);
  // RLS bzw. appointment_guard (dort mit deutscher Meldung, z. B. „Monteur gehört nicht zum Betrieb“)
  if (e.code === '42501') {
    const own = /Betrieb/.test(e.message) ? e.message : 'Für andere planen darf nur der Inhaber.';
    throw new Error(`${msg}: ${own}`);
  }
  if (e.code === '23514') throw new Error(`${msg}: Zeit oder Text ungültig (Ende nach Beginn, höchstens 14 Stunden, Titel bis 120 Zeichen).`);
  if (e.code === '23503') throw new Error(`${msg}: Objekt, Anlage oder Anfrage gibt es nicht mehr — bitte neu laden.`);
  if (e.code === '42P01' || e.code === 'PGRST205') throw new NichtEingerichtet(`${msg}: Die Plantafel ist in der Datenbank noch nicht eingerichtet (plantafel.sql).`);
  throw new Error(`${msg}: ${plain(e)}`);
}

function timeError(msg: string, e: PgError): never {
  if (!e) throw new Error(msg);
  // RLS time_insert/time_update (zeit.sql): eigene Einträge nur mit Beginn zwischen vor 8 Tagen und morgen
  if (e.code === '42501') throw new Error(`${msg}: Keine Berechtigung — eigene Zeiten gehen nur bis 7 Tage zurück und nicht in die Zukunft; ältere korrigiert der Inhaber.`);
  if (e.code === '23514') throw new Error(`${msg}: Ende muss nach dem Beginn liegen, höchstens 24 Stunden je Eintrag.`);
  if (e.code === '42P01' || e.code === 'PGRST205') throw new NichtEingerichtet(`${msg}: Die Zeiterfassung ist in der Datenbank noch nicht eingerichtet (zeit.sql).`);
  throw new Error(`${msg}: ${plain(e)}`);
}

/** Der Server hat das Löschen abgelehnt (0 Zeilen) — die Seite ersetzt es durch einen genauen Grund. */
export const TIME_NOT_DELETED =
  'Zeit nicht gelöscht: Löschen geht nur bei eigenen, nicht vom Inhaber korrigierten Einträgen bis 24 Stunden nach dem Anlegen.';
const NO_ROW = 'Keine Berechtigung oder der Eintrag wurde inzwischen gelöscht — bitte neu laden.';

export function supabasePlanung(sb: SupabaseClient): PlanungData {
  return {
    async myUserId() {
      const { data } = await sb.auth.getSession();
      return data.session?.user.id ?? null;
    },

    async appointments(from, to) {
      // seitenweise (Server liefert höchstens 1.000 Zeilen je Abfrage), stabil sortiert mit id zuletzt
      const { data, error } = await fetchAllRows<Appt>((a, b) =>
        sb
          .from('appointment')
          .select(APPT_COLS)
          .gte('starts_at', from.toISOString())
          .lt('starts_at', to.toISOString())
          .order('starts_at')
          .order('id')
          .range(a, b),
      );
      if (error) apptError('Termine konnten nicht geladen werden', error);
      return data;
    },

    async createAppointment(orgId, input, versuch = neuerVersuch()) {
      const anlegen = async (id: string) => {
        // created_by kommt per DB-Default (auth.uid()).
        const { error } = await sb.from('appointment').insert({ ...input, id, org_id: orgId });
        if (error?.code === '23505') throw error; // Kennung schon da: einmalAnlegen sieht nach
        if (error) apptError('Termin nicht gespeichert', error);
      };
      await einmalAnlegen(sb, 'appointment', versuch, input, anlegen, (id) => this.updateAppointment(id, input));
    },

    async updateAppointment(id, input) {
      if (!Object.keys(input).length) return;
      // RLS appt_update: Inhaber oder der zugeteilte Monteur — sonst 0 Zeilen (kein Fehler) → selbst prüfen.
      const { data, error } = await sb.from('appointment').update(input).eq('id', id).select('id');
      if (error) apptError('Termin nicht gespeichert', error);
      if (!data?.length) throw new Error(`Termin nicht gespeichert: ${NO_ROW}`);
    },

    async setAppointmentStatus(id, status) {
      const { data, error } = await sb.from('appointment').update({ status }).eq('id', id).select('id');
      if (error) apptError('Status nicht gespeichert', error);
      if (!data?.length) throw new Error(`Status nicht gespeichert: ${NO_ROW}`);
    },

    async deleteAppointment(id) {
      // RLS appt_delete: Inhaber, oder selbst angelegt UND sich selbst zugeteilt.
      const { data, error } = await sb.from('appointment').delete().eq('id', id).select('id');
      if (error) apptError('Termin nicht gelöscht', error);
      if (!data?.length) throw new Error(`Termin nicht gelöscht: ${NO_ROW}`);
    },

    async scheduledRequests(from, to) {
      const { data, error } = await sb
        .from('service_request')
        .select(REQ_COLS)
        .gte('scheduled_at', from.toISOString())
        .lt('scheduled_at', to.toISOString())
        .not('status', 'in', '(done,dismissed)')
        .order('scheduled_at')
        .order('id')
        .limit(1000);
      // Ohne termin.sql gibt es scheduled_at nicht — dann einfach keine Kundentermine statt Fehlerseite.
      if (error) {
        if (/scheduled_at/.test(error.message)) return [];
        throw new Error(`Kundentermine konnten nicht geladen werden: ${plain(error)}`);
      }
      return (data ?? []) as PlanRequest[];
    },

    async openRequests() {
      const { data, error } = await sb
        .from('service_request')
        .select(REQ_COLS)
        .in('status', ['new', 'scheduled'])
        .order('created_at', { ascending: false })
        .limit(300);
      if (error) {
        // ältere Datenbank ohne termin.sql: ohne scheduled_* noch einmal
        const { data: d2, error: e2 } = await sb
          .from('service_request')
          .select('id, site_id, asset_id, kind, status, contact_name, created_at')
          .in('status', ['new', 'scheduled'])
          .order('created_at', { ascending: false })
          .limit(300);
        if (e2) throw new Error(`Anfragen konnten nicht geladen werden: ${plain(e2)}`);
        return ((d2 ?? []) as Omit<PlanRequest, 'scheduled_at' | 'scheduled_end'>[]).map((r) => ({ ...r, scheduled_at: null, scheduled_end: null }));
      }
      return (data ?? []) as PlanRequest[];
    },

    async markRequestScheduled(id) {
      // p_note null: vorhandene Notiz bleibt (coalesce in set_request_status).
      const { error } = await sb.rpc('set_request_status', { p_id: id, p_status: 'scheduled', p_note: null });
      if (error) throw new Error(`Anfrage-Status nicht gesetzt: ${plain(error)}`);
    },

    async timeEntries(from, to) {
      // Monat × Team kann über 1.000 Zeilen haben → seitenweise, sonst wären Bericht und CSV still unvollständig
      const load = (cols: string) =>
        fetchAllRows<TimeEntry>((a, b) =>
          sb
            .from('time_entry')
            .select(cols)
            .gte('started_at', from.toISOString())
            .lt('started_at', to.toISOString())
            .order('started_at', { ascending: true })
            .order('id')
            .range(a, b),
        );
      // Fehlt eine Spalte, zuerst den jüngsten Nachtrag weglassen (nachgereicht_am setzt NACHTRAG-ZEITBUCH voraus), dann billed_at
      for (;;) {
        const r = await load((billedColumn ? TIME_COLS_BILLED : TIME_COLS) + (nachgereichtColumn ? ', nachgereicht_am' : ''));
        if (!r.error) return r.data;
        if (!isMissing(r.error)) timeError('Zeiten konnten nicht geladen werden', r.error);
        if (nachgereichtColumn) nachgereichtColumn = false;
        else if (billedColumn) billedColumn = false;
        else timeError('Zeiten konnten nicht geladen werden', r.error);
      }
    },

    async timeTargets() {
      const { data, error } = await sb.from('time_target').select('user_id, week_minutes, days').limit(1000);
      if (error) {
        if (isMissing(error)) return null;
        timeError('Sollzeiten konnten nicht geladen werden', error);
      }
      return (data ?? []) as TimeTarget[];
    },

    async setTimeTarget(orgId, userId, target) {
      // Kein Löschen per Client: „keine Sollzeit“ = week_minutes null (time_target_guard bereinigt die Tage, setzt updated_*)
      const { error } = await sb
        .from('time_target')
        .upsert({ org_id: orgId, user_id: userId, ...targetToRow(target) }, { onConflict: 'org_id,user_id' });
      if (!error) return;
      if (isMissing(error)) throw new Error('Sollzeit nicht gespeichert: Die Sollzeit ist in der Datenbank noch nicht eingerichtet (NACHTRAG-ZEITBUCH-2026-11-07.sql).');
      if (error.code === '42501' && /Betrieb/.test(error.message)) throw new Error(`Sollzeit nicht gespeichert: ${error.message}.`);
      if (error.code === '23514') throw new Error('Sollzeit nicht gespeichert: höchstens 80 Stunden je Woche.');
      throw new Error(`Sollzeit nicht gespeichert: ${plain(error)}`);
    },

    async updateTimeEntry(id, aenderung) {
      const da = await sb.from('time_entry').select('note').eq('id', id).maybeSingle();
      if (da.error) timeError('Zeit nicht gespeichert', da.error);
      if (!da.data) throw new Error(`Zeit nicht gespeichert: ${NO_ROW}`);
      const patch = aenderung(da.data as Pick<TimeEntry, 'note'>);
      if (!Object.keys(patch).length) return;
      // RLS time_update: eigene bis 7 Tage, Inhaber alle. Fremde Korrektur vermerkt der Trigger (edited_by/edited_at).
      // corrected_at mitschicken: Der Server setzt es dann auf seine Zeit — eine Korrektur an der EIGENEN Zeit gewinnt so
      // gegen einen älteren Stand aus der Warteschlange des Handys (NACHTRAG-SYNC-2026-11-08). Ohne Nachtrag: ohne die Spalte.
      let { data, error } = correctedColumn
        ? await sb.from('time_entry').update({ ...patch, corrected_at: new Date().toISOString() }).eq('id', id).select('id')
        : await sb.from('time_entry').update(patch).eq('id', id).select('id');
      if (error && correctedColumn && isMissing(error) && /corrected_at/i.test(`${error.message} ${error.details ?? ''} ${error.hint ?? ''}`)) {
        correctedColumn = false;
        ({ data, error } = await sb.from('time_entry').update(patch).eq('id', id).select('id'));
      }
      if (error) timeError('Zeit nicht gespeichert', error);
      if (!data?.length) throw new Error(`Zeit nicht gespeichert: ${NO_ROW}`);
    },

    async deleteTimeEntry(id) {
      // RLS time_delete: eigene bis 24 Stunden nach dem Anlegen (nicht vom Inhaber korrigiert); seit NACHTRAG-TEAMRECHTE
      // auch eigene laufende Blöcke (bis 8 Tage) und mit Recht „zeiten“ alle im Betrieb — nie schon abgerechnete.
      const { data, error } = await sb.from('time_entry').delete().eq('id', id).select('id');
      if (error) timeError('Zeit nicht gelöscht', error);
      if (!data?.length) throw new Error(TIME_NOT_DELETED);
    },
  };
}
