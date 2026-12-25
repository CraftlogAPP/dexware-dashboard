// PinnDex — Datenquelle. Eine Schnittstelle, zwei Umsetzungen: echt (Supabase, hier) und Beispieldaten (demo.ts).
// Tabellen/Spalten genau nach KONZEPT.md Abschnitt 6. Regeln:
// - Zustandswechsel NUR über RPC job_set_status, Zeit-Korrektur NUR über RPC job_fix_time — nie status/work_seconds direkt.
// - Stammdaten (Titel, Kunde, Termin, Zuweisung) schreibt nur Chef/Büro; die Datenbank (RLS) prüft das selbst.
// - Listen seitenweise laden (PostgREST liefert höchstens 1.000 Zeilen je Abfrage, siehe lib/fetchAll.ts).

import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { fetchAllOf } from '../lib/completeQueries';
import { fetchAllRows } from '../lib/fetchAll';
import { fail as failRoh, kontoId } from '../lib/orgApi';
import { einmalAnlegen, neuerVersuch, type Versuch } from '../lib/einmal';
import { geocodeAddress, type GeoPoint } from './geocode';
import { NICHTS_GEAENDERT, newId, officeRuleMessage, serverText, umhaengenGesperrt, UMHAENGEN_TEXT } from './logic';
import type {
  Customer,
  CustomerInput,
  ExportJob,
  Job,
  JobEvent,
  JobInput,
  JobOutcome,
  JobStatus,
  PinnMember,
  PinnOrg,
  PinnRole,
  TeamCodeInfo,
  ZeitAenderung,
  ZeitBlock,
  ZeitEinstellungen,
  ZeitKorrektur,
} from './types';

/**
 * RPC-Namen an einer Stelle — abgeglichen mit PinnDex/supabase/schema.sql + SCHEMA-ABWEICHUNGEN.md (11.11.2026):
 * job_set_status(p_job, p_to, p_event_id, p_client_at, p_note, p_outcome, p_photos),
 * job_fix_time(p_job, p_seconds, p_note, p_event_id), team_code(p_renew), sync_seat_limit(),
 * member_update(p_user, p_role, p_active, p_display_name, p_color).
 */
export const RPC = {
  setStatus: 'job_set_status',
  fixTime: 'job_fix_time',
  teamCode: 'team_code',
  seats: 'sync_seat_limit',
  memberUpdate: 'member_update',
} as const;

export const PHOTO_BUCKET = 'pinn';

// Spalten immer ausdrücklich nennen: member.push_token ist für Clients nicht lesbar (select('*') scheitert)
const JOB_COLS =
  'id, org_id, title, customer_id, customer_name, customer_phone, address, note, scheduled_at, duration_min, urgent, assignee_id, helper_ids, status, seen_at, started_at, finished_at, work_seconds, running_since, lat, lng, done_note, outcome, photos, result_photos, created_by, created_at, updated_at, deleted_at';
const MEMBER_COLS = 'org_id, user_id, role, display_name, color, active, notify_done, created_at';
// is_admin (Verwalter) gibt es erst mit Laufzettel-NACHTRAG-VERWALTER-2026-11-13 — ohne ihn liefe jede Abfrage mit der
// Spalte auf einen Fehler. Deshalb erst mit, bei „Spalte fehlt“ einmal ohne (und danach gleich ohne).
let adminColMissing = false;
const isMissingCol = (e: { code?: string; message?: string } | null) => !!e && (e.code === '42703' || /is_admin/.test(e.message ?? ''));
async function selectMembers<T>(run: (cols: string) => PromiseLike<{ data: T | null; error: { code?: string; message: string } | null }>) {
  if (!adminColMissing) {
    const r = await run(`${MEMBER_COLS}, is_admin`);
    if (!isMissingCol(r.error)) return r;
    adminColMissing = true;
  }
  return run(MEMBER_COLS);
}
// Excel-Liste: nur, was in der Liste steht — nie Fotos (photos/result_photos) oder Koordinaten
const EXPORT_JOB_COLS =
  'id, title, customer_id, customer_name, address, note, assignee_id, helper_ids, status, started_at, finished_at, work_seconds, running_since, done_note, outcome, updated_at';
const CUSTOMER_COLS = 'id, org_id, name, phone, address, note, lat, lng, deleted_at, updated_at';
const EVENT_COLS = 'id, org_id, job_id, actor_id, kind, at, data, seq';
// Zeiterfassung (Laufzettel NACHTRAG-ZEITERFASSUNG-2026-12-01): Lesen per RLS (eigene bzw. Chef/Büro alle), Schreiben nur per RPC
const ZEIT_COLS =
  'id, org_id, user_id, user_name, art, job_id, kunde, beginn, ende, nachgetragen, notiz, korrigiert_von, korrigiert_name, korrigiert_am, korrektur_grund, nachgereicht_am, gestrichen_am, gestrichen_von, gestrichen_name, gestrichen_grund, created_at, updated_at';
const ZEIT_AENDERUNG_COLS = 'id, zeit_id, org_id, actor_id, actor_name, actor_rolle, at, art, vorher, nachher, grund';
/** Tabelle/Spalte der Zeiterfassung fehlt (Nachtrag nicht eingespielt) → Bereich zeigt die bisherige Ansicht. */
const zeitFehlt = (e: { code?: string; message?: string } | null) =>
  !!e &&
  (e.code === '42P01' ||
    e.code === 'PGRST205' ||
    e.code === '42703' ||
    /relation .*zeit.* does not exist|could not find the table/i.test(e.message ?? '') ||
    // Rücksprung mit Daten: org.zeit_an bleibt, das Leserecht auf zeit ist weg (Prüfbericht 02.12.2026, Fund 5)
    ((e.code === '42501' || /permission denied/i.test(e.message ?? '')) && /zeit/i.test(e.message ?? '')));
/** Ablehnungen der Zeit-RPCs sind schon deutsch und verständlich (hint zeit_* bzw. platz_nur_lesen) → so anzeigen. */
function zeitFail(msg: string, error: { message: string; code?: string; hint?: string | null } | null): never {
  if (error && /^(zeit_|platz_nur_lesen)/.test(error.hint ?? '')) throw new Error(error.message);
  fail(msg, error);
}

/** Wie lib/orgApi fail, aber bekannte Laufzettel-Server-Meldungen zuerst auf Deutsch (Prüfbericht 02.12.2026, Fund 4). */
function fail(msg: string, error: { message: string; code?: string; hint?: string | null } | null): never {
  const text = serverText(error);
  if (text) {
    console.error(`${msg}:`, error);
    throw new Error(`${msg}: ${text}`);
  }
  failRoh(msg, error);
}

/** Update ohne Treffer: RLS ändert still nichts (z. B. Rolle inzwischen „Monteur“, Auftrag gelöscht) — sonst käme trotzdem „gespeichert“. */
function getroffen(rows: unknown[] | null, msg: string) {
  if (!rows || rows.length === 0) throw new Error(`${msg}: ${NICHTS_GEAENDERT}`);
}

export interface PinnContextData {
  org: PinnOrg;
  me: PinnMember;
}

export interface StatusExtra {
  note?: string | null;
  outcome?: JobOutcome | null;
}

export interface PinnData {
  /** Alle Mitglieder des Betriebs (auch inaktive — für Namen im Verlauf). */
  members(): Promise<PinnMember[]>;
  customers(): Promise<Customer[]>;
  /** Pinnwand: Karten mit Termin im Zeitraum + alle offenen ohne Termin oder von früher. */
  boardJobs(from: Date, to: Date): Promise<Job[]>;
  /** „Erste Schritte“ (neuer Betrieb): gibt es schon einen Auftrag, und hat schon jemand gestempelt? Je eine Zeile. */
  startStand(): Promise<{ auftraege: boolean; gestempelt: boolean }>;
  /** Erledigt (und auf Wunsch abgesagt) im Zeitraum, neueste zuerst. */
  doneJobs(from: Date, to: Date, withCanceled: boolean): Promise<Job[]>;
  /** Für Zeiten: erledigt im Zeitraum + gerade laufende/pausierte. */
  timeJobs(from: Date, to: Date): Promise<Job[]>;
  /** Excel-Liste: wie doneJobs, aber vollständig, älteste zuerst und schmal (ohne Fotos/Koordinaten). */
  exportJobs(from: Date, to: Date, withCanceled: boolean): Promise<ExportJob[]>;
  job(id: string): Promise<Job | null>;
  events(jobId: string): Promise<JobEvent[]>;
  /** Ereignisse mehrerer Karten bestimmter Arten (z. B. letzte Starts, Korrekturen). */
  eventsOf(jobIds: string[], kinds: JobEvent['kind'][]): Promise<JobEvent[]>;
  /** Anlegen (ohne id, alle Felder) oder Stammdaten ändern (mit id — nur die geänderten Felder, Fund 7). */
  /** `versuch` nur beim Anlegen: feste Kennung, ein zweites Tippen nach verlorener Antwort legt nichts doppelt an */
  saveJob(input: JobInput | Partial<JobInput>, id?: string, versuch?: Versuch): Promise<Job>;
  /** Ziehen auf der Pinnwand: Monteur und/oder Tag ändern. */
  moveJob(id: string, patch: { assignee_id?: string | null; scheduled_at?: string | null }): Promise<void>;
  setStatus(id: string, to: JobStatus, extra?: StatusExtra): Promise<void>;
  fixTime(id: string, seconds: number, note: string): Promise<void>;
  saveCustomer(input: CustomerInput, id?: string, versuch?: Versuch): Promise<Customer>;
  /** Kunde ändern: nur die übergebenen Felder, der Rest bleibt, wie er am Server steht. Nichts zu ändern → nichts gesendet. */
  aendereKunde(id: string, felder: Partial<CustomerInput>): Promise<void>;
  /** Gefundenen Kartenpunkt beim Kunden merken: nur, wenn die Adresse am Server noch dieselbe ist und noch keiner da ist. */
  kundenPin(id: string, address: string, pos: GeoPoint): Promise<void>;
  deleteCustomer(id: string): Promise<void>;
  teamCode(renew: boolean): Promise<TeamCodeInfo | null>;
  seats(): Promise<{ limit: number; members: number } | null>;
  setRole(userId: string, role: Exclude<PinnRole, 'owner'>): Promise<void>;
  removeMember(userId: string): Promise<void>;
  renameOrg(name: string): Promise<void>;
  /** Chef: Standort beim Starten/Beenden mitschicken (org.share_location) */
  setShareLocation(on: boolean): Promise<void>;
  /** Chef: offene (nicht zugewiesene) Aufträge dürfen Monteure selbst übernehmen (org.allow_open_pool) — wie in der App */
  setOpenPool(on: boolean): Promise<void>;
  /** Chef/Büro: Auftrag löschen (deleted_at — verschwindet von der Pinnwand und beim Monteur, Verlauf bleibt) — wie in der App */
  deleteJob(id: string): Promise<void>;
  /**
   * Chef/Büro: Fotos zum Auftrag hochladen (höchstens 6 je Auftrag, als JPEG verkleinert) — wie „Fotos“ im App-Formular.
   * Liefert die neue Foto-Liste (Storage-Pfade).
   */
  addJobPhotos(id: string, files: Blob[]): Promise<string[]>;
  /**
   * Zeiterfassung: Blöcke mit Beginn in [from, to) — Chef/Büro alle des Betriebs, Monteure nur eigene (RLS); userId = nur
   * diese Person. null = Nachtrag fehlt (Bereich zeigt die bisherige Ansicht).
   */
  zeit(from: Date, to: Date, userId?: string | null): Promise<ZeitBlock[] | null>;
  /** Verlauf (Korrekturen, Streichungen, selbst geändert) zu diesen Blöcken. */
  zeitVerlauf(zeitIds: string[]): Promise<ZeitAenderung[]>;
  /** Chef/Büro: Block korrigieren oder für eine Person nachtragen (RPC zeit_korrigieren, Grund Pflicht). */
  zeitKorrigieren(k: ZeitKorrektur): Promise<ZeitBlock>;
  /**
   * Eigene Blöcke speichern (RPC zeit_speichern wie die App: voller Stand je Block, gleiche ID = gleicher Block) — der Reihe
   * nach (erst schließen, dann neu). Für das Stempeln beim Start/Fertig eines eigenen Auftrags im Web (zeit/stempeln.ts).
   */
  zeitSpeichern(blocks: ZeitBlock[]): Promise<void>;
  /** Block streichen (RPC zeit_streichen) — Chef/Büro mit Grund. */
  zeitStreichen(id: string, grund: string): Promise<ZeitBlock>;
  /** Chef: Zeiterfassung an/aus, Land, Normalarbeitszeit. */
  setZeitEinstellungen(p: ZeitEinstellungen): Promise<void>;
  /** Pin einer Karte setzen/ändern (job.lat/lng) — nach der Adress-Suche */
  setJobPos(id: string, pos: GeoPoint | null): Promise<void>;
  /** Adresse → Koordinaten (austauschbarer Anbieter, siehe geocode.ts). null = nicht gefunden. */
  geocode(address: string, retry?: boolean): Promise<GeoPoint | null>;
  /** Storage-Pfade → anzeigbare Adressen (signiert, 1 h). */
  photoUrls(paths: string[]): Promise<string[]>;
  /**
   * Live: meldet Änderungen an Karten (Realtime auf job, Filter org_id). `onLive(true)` = Verbindung steht.
   * Rückgabe: Abmelden.
   */
  subscribe(onChange: () => void, onLive: (live: boolean) => void): () => void;
}

const OPEN = '(new,seen,running,paused)';

/** Betrieb + eigene Mitgliedschaft des angemeldeten Kontos (1 Konto = 1 Betrieb, wie WinterDex). */
export async function loadPinnContext(sb: SupabaseClient): Promise<PinnContextData | null> {
  const uid = await kontoId(sb);
  if (!uid) return null;
  const { data: ms, error: mErr } = await selectMembers((cols) => sb.from('member').select(cols).eq('user_id', uid).eq('active', true).limit(1));
  if (mErr) fail('Mitgliedschaft konnte nicht geladen werden', mErr);
  const me = ms?.[0] as PinnMember | undefined;
  if (!me) return null;
  const { data: org, error: oErr } = await sb.from('org').select('*').eq('id', me.org_id).single();
  if (oErr) fail('Betrieb konnte nicht geladen werden', oErr);
  return { org: org as PinnOrg, me };
}

/** Büro-Regeln (12.11.): Server-Code → verständliche Meldung statt technischem Fehler */
function officeRule(error: { message: string } | null) {
  const m = error ? officeRuleMessage(error.message) : null;
  if (m) throw new Error(m);
}

/** opts.zeit: Nachtrag Zeiterfassung eingespielt (org.zeit_an vorhanden) → Realtime auch auf zeit. */
export function supabaseData(sb: SupabaseClient, orgId: string, opts: { zeit?: boolean } = {}): PinnData {
  const jobs = () => sb.from('job').select(JOB_COLS).eq('org_id', orgId).is('deleted_at', null);
  /** A1: laufenden Auftrag nicht umhängen (aktueller Stand vom Server, nicht der vom Bildschirm) */
  async function umhaengenPruefen(id: string, neu: string | null | undefined) {
    if (neu === undefined) return;
    const { data } = await sb.from('job').select('status, assignee_id').eq('id', id).eq('org_id', orgId).maybeSingle();
    if (data && umhaengenGesperrt(data as { status: string; assignee_id: string | null }, neu)) throw new Error(UMHAENGEN_TEXT);
  }

  async function all<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>, msg: string) {
    const { data, error } = await fetchAllRows<T>(build);
    if (error) fail(msg, error);
    return data;
  }

  return {
    async members() {
      const { data, error } = await selectMembers((cols) => sb.from('member').select(cols).eq('org_id', orgId).order('created_at').order('user_id'));
      if (error) fail('Team konnte nicht geladen werden', error);
      return (data ?? []) as unknown as PinnMember[];
    },

    customers() {
      return all<Customer>(
        (f, t) => sb.from('customer').select(CUSTOMER_COLS).eq('org_id', orgId).is('deleted_at', null).order('name').order('id').range(f, t),
        'Kunden konnten nicht geladen werden',
      );
    },

    async boardJobs(from, to) {
      // Drei einfache Abfragen statt eines or()-Filters mit Zeitstempeln (Punkte/Doppelpunkte in or() sind fehleranfällig)
      const [inRange, undated, overdue] = await Promise.all([
        all<Job>(
          (f, t) => jobs().gte('scheduled_at', from.toISOString()).lt('scheduled_at', to.toISOString()).order('scheduled_at').order('id').range(f, t),
          'Aufträge konnten nicht geladen werden',
        ),
        all<Job>(
          (f, t) => jobs().filter('status', 'in', OPEN).is('scheduled_at', null).order('created_at').order('id').range(f, t),
          'Offene Aufträge konnten nicht geladen werden',
        ),
        all<Job>(
          (f, t) => jobs().filter('status', 'in', OPEN).lt('scheduled_at', from.toISOString()).order('scheduled_at').order('id').range(f, t),
          'Offene Aufträge konnten nicht geladen werden',
        ),
      ]);
      const byId = new Map<string, Job>();
      for (const j of [...inRange, ...undated, ...overdue]) byId.set(j.id, j);
      return [...byId.values()];
    },

    async startStand() {
      const [a, g] = await Promise.all([jobs().limit(1), jobs().not('started_at', 'is', null).limit(1)]);
      if (a.error) fail('Aufträge konnten nicht geladen werden', a.error);
      if (g.error) fail('Aufträge konnten nicht geladen werden', g.error);
      return { auftraege: (a.data ?? []).length > 0, gestempelt: (g.data ?? []).length > 0 };
    },

    async doneJobs(from, to, withCanceled) {
      const done = await all<Job>(
        (f, t) => jobs().eq('status', 'done').gte('finished_at', from.toISOString()).lt('finished_at', to.toISOString()).order('finished_at', { ascending: false }).order('id').range(f, t),
        'Erledigte Aufträge konnten nicht geladen werden',
      );
      if (!withCanceled) return done;
      const canceled = await all<Job>(
        (f, t) => jobs().eq('status', 'canceled').gte('updated_at', from.toISOString()).lt('updated_at', to.toISOString()).order('updated_at', { ascending: false }).order('id').range(f, t),
        'Abgesagte Aufträge konnten nicht geladen werden',
      );
      return [...done, ...canceled];
    },

    async timeJobs(from, to) {
      const [done, running] = await Promise.all([
        all<Job>(
          (f, t) => jobs().eq('status', 'done').gte('finished_at', from.toISOString()).lt('finished_at', to.toISOString()).order('finished_at').order('id').range(f, t),
          'Zeiten konnten nicht geladen werden',
        ),
        all<Job>(
          // nur mit Beginn im Zeitraum (zählt wie workDay am Starttag) — ohne Untergrenze stand ein laufender/pausierter
          // Auftrag in JEDER späteren Woche/jedem Monat und doppelt in Summen und Lohn-CSV (Prüfbericht 02.12.2026, Fund 6)
          (f, t) => jobs().in('status', ['running', 'paused']).gte('started_at', from.toISOString()).lt('started_at', to.toISOString()).order('started_at').order('id').range(f, t),
          'Laufende Aufträge konnten nicht geladen werden',
        ),
      ]);
      return [...done, ...running];
    },

    async exportJobs(from, to, withCanceled) {
      const base = () => sb.from('job').select(EXPORT_JOB_COLS).eq('org_id', orgId).is('deleted_at', null);
      const none = Promise.resolve({ data: [] as ExportJob[], error: null });
      const [done, canceled] = await Promise.all([
        fetchAllOf<ExportJob>(() => base().eq('status', 'done').gte('finished_at', from.toISOString()).lt('finished_at', to.toISOString()), [['finished_at']]),
        withCanceled
          ? fetchAllOf<ExportJob>(() => base().eq('status', 'canceled').gte('updated_at', from.toISOString()).lt('updated_at', to.toISOString()), [['updated_at']])
          : none,
      ]);
      if (done.error) fail('Erledigte Aufträge konnten nicht geladen werden', done.error);
      if (canceled.error) fail('Abgesagte Aufträge konnten nicht geladen werden', canceled.error);
      return [...done.data, ...canceled.data];
    },

    async job(id) {
      const { data, error } = await jobs().eq('id', id).maybeSingle();
      if (error) fail('Auftrag konnte nicht geladen werden', error);
      return (data as Job | null) ?? null;
    },

    async events(jobId) {
      const { data, error } = await sb.from('job_event').select(EVENT_COLS).eq('job_id', jobId).order('at').order('seq');
      if (error) fail('Verlauf konnte nicht geladen werden', error);
      return (data ?? []) as JobEvent[];
    },

    async eventsOf(jobIds, kinds) {
      if (!jobIds.length) return [];
      const out: JobEvent[] = [];
      // in()-Listen in Häppchen (URL-Länge)
      for (let i = 0; i < jobIds.length; i += 120) {
        const part = jobIds.slice(i, i + 120);
        const rows = await all<JobEvent>(
          (f, t) => sb.from('job_event').select(EVENT_COLS).in('job_id', part).in('kind', kinds).order('at').order('seq').range(f, t),
          'Verlauf konnte nicht geladen werden',
        );
        out.push(...rows);
      }
      return out;
    },

    async saveJob(input, id, versuch = neuerVersuch()) {
      if (id) await umhaengenPruefen(id, input.assignee_id);
      if (id) {
        // nichts geändert → nichts schreiben (kein leerer Verlauf, keine Mitteilung)
        if (!Object.keys(input).length) {
          const { data, error } = await jobs().eq('id', id).single();
          if (error) fail('Auftrag konnte nicht geladen werden', error);
          return data as Job;
        }
        const { data, error } = await sb.from('job').update(input).eq('id', id).eq('org_id', orgId).select(JOB_COLS).single();
        officeRule(error);
        if (error) fail('Auftrag konnte nicht gespeichert werden', error);
        return data as Job;
      }
      let job: Job | null = null;
      await einmalAnlegen(
        sb,
        'job',
        versuch,
        input,
        async (neu) => {
          // created_by/status/… setzt der Server (Spaltenrechte erlauben nur Stammdaten + id/org_id)
          const { data, error } = await sb.from('job').insert({ ...input, id: neu, org_id: orgId }).select(JOB_COLS).single();
          officeRule(error);
          if (error) fail('Auftrag konnte nicht angelegt werden', error);
          job = data as Job;
        },
        async (da) => {
          job = await this.saveJob(input, da);
        },
      );
      return job ?? (await this.saveJob({}, versuch.id)); // schon da und unverändert: nur laden
    },

    async moveJob(id, patch) {
      if ('assignee_id' in patch) await umhaengenPruefen(id, patch.assignee_id);
      const { data, error } = await sb.from('job').update(patch).eq('id', id).eq('org_id', orgId).select('id');
      officeRule(error);
      if (error) fail('Auftrag konnte nicht verschoben werden', error);
      getroffen(data, 'Auftrag konnte nicht verschoben werden');
    },

    async setStatus(id, to, extra) {
      const { error } = await sb.rpc(RPC.setStatus, {
        p_job: id,
        p_to: to,
        p_client_at: new Date().toISOString(),
        p_note: extra?.note ?? null,
        p_outcome: extra?.outcome ?? null,
        p_event_id: newId(),
      });
      if (error) fail('Zustand konnte nicht geändert werden', error);
    },

    async fixTime(id, seconds, note) {
      const { error } = await sb.rpc(RPC.fixTime, { p_job: id, p_seconds: Math.max(0, Math.round(seconds)), p_note: note, p_event_id: newId() });
      if (error) fail('Zeit konnte nicht korrigiert werden', error);
    },

    async saveCustomer(input, id, versuch = neuerVersuch()) {
      if (id) {
        const { data, error } = await sb.from('customer').update(input).eq('id', id).eq('org_id', orgId).select(CUSTOMER_COLS).single();
        if (error) fail('Kunde konnte nicht gespeichert werden', error);
        return data as Customer;
      }
      let kunde: Customer | null = null;
      await einmalAnlegen(
        sb,
        'customer',
        versuch,
        input,
        async (neu) => {
          const { data, error } = await sb.from('customer').insert({ ...input, id: neu, org_id: orgId }).select(CUSTOMER_COLS).single();
          if (error) fail('Kunde konnte nicht angelegt werden', error);
          kunde = data as Customer;
        },
        async (da) => {
          kunde = await this.saveCustomer(input, da);
        },
      );
      return kunde ?? (await this.saveCustomer(input, versuch.id));
    },

    async aendereKunde(id, felder) {
      if (!Object.keys(felder).length) return;
      const { data, error } = await sb.from('customer').update(felder).eq('id', id).eq('org_id', orgId).select('id');
      if (error) fail('Kunde konnte nicht gespeichert werden', error);
      getroffen(data, 'Kunde konnte nicht gespeichert werden');
    },

    async kundenPin(id, address, pos) {
      const { error } = await sb.from('customer').update({ lat: pos.lat, lng: pos.lng }).eq('id', id).eq('org_id', orgId).eq('address', address).is('lat', null);
      if (error) fail('Pin konnte nicht gespeichert werden', error);
    },

    async deleteCustomer(id) {
      const { data, error } = await sb.from('customer').update({ deleted_at: new Date().toISOString() }).eq('id', id).eq('org_id', orgId).select('id');
      if (error) fail('Kunde konnte nicht gelöscht werden', error);
      getroffen(data, 'Kunde konnte nicht gelöscht werden');
    },

    async teamCode(renew) {
      const { data, error } = await sb.rpc(RPC.teamCode, { p_renew: renew });
      if (error) fail('Team-Code konnte nicht geladen werden', error);
      const r = (Array.isArray(data) ? data[0] : data) as { code?: string; expires_at?: string | null; team_code?: string; team_code_expires?: string | null } | string | null;
      if (!r) return null;
      if (typeof r === 'string') return { code: r, expires_at: null };
      const code = r.code ?? r.team_code;
      return code ? { code, expires_at: r.expires_at ?? r.team_code_expires ?? null } : null;
    },

    async seats() {
      const { data, error } = await sb.rpc(RPC.seats);
      if (error) return null; // Anzeige ist Komfort — Team-Seite nie blockieren
      const r = (Array.isArray(data) ? data[0] : data) as { seat_limit?: number; members?: number } | number | null;
      if (r == null) return null;
      if (typeof r === 'number') return { limit: r, members: 0 };
      return { limit: r.seat_limit ?? 3, members: r.members ?? 0 };
    },

    async setRole(userId, role) {
      const { error } = await sb.rpc(RPC.memberUpdate, { p_user: userId, p_role: role });
      // Sitz-Grenzen (SCHEMA-ABWEICHUNGEN): Monteure je Tarif, Büro eigene Grenze (pinn_office_seats)
      if (error && /team full/i.test(error.message)) throw new Error('Rolle konnte nicht geändert werden: alle Monteur-Plätze sind belegt — mehr Plätze gibt es über das Abo in der App.');
      if (error && /office full/i.test(error.message)) throw new Error('Rolle konnte nicht geändert werden: die Büro-Plätze sind belegt.');
      officeRule(error);
      if (error) fail('Rolle konnte nicht geändert werden', error);
    },

    // „Entfernen“ = active false (Name bleibt für alte Karten/Zeiten; offene Karten werden wieder „nicht zugewiesen“)
    async removeMember(userId) {
      const { error } = await sb.rpc(RPC.memberUpdate, { p_user: userId, p_active: false });
      if (error) fail('Mitglied konnte nicht entfernt werden', error);
    },

    async renameOrg(name) {
      const { data, error } = await sb.from('org').update({ name }).eq('id', orgId).select('id');
      if (error) fail('Betrieb konnte nicht gespeichert werden', error);
      getroffen(data, 'Betrieb konnte nicht gespeichert werden');
    },

    async setShareLocation(on) {
      const { data, error } = await sb.from('org').update({ share_location: on }).eq('id', orgId).select('id');
      if (error) fail('Einstellung konnte nicht gespeichert werden', error);
      getroffen(data, 'Einstellung konnte nicht gespeichert werden');
    },

    async setOpenPool(on) {
      const { data, error } = await sb.from('org').update({ allow_open_pool: on }).eq('id', orgId).select('id');
      if (error) fail('Einstellung konnte nicht gespeichert werden', error);
      getroffen(data, 'Einstellung konnte nicht gespeichert werden');
    },

    async deleteJob(id) {
      const { data, error } = await sb.from('job').update({ deleted_at: new Date().toISOString() }).eq('id', id).eq('org_id', orgId).select('id');
      officeRule(error);
      if (error) fail('Auftrag konnte nicht gelöscht werden', error);
      getroffen(data, 'Auftrag konnte nicht gelöscht werden');
    },

    async addJobPhotos(id, files) {
      const { data: cur, error: e1 } = await sb.from('job').select('photos').eq('id', id).eq('org_id', orgId).single();
      if (e1) fail('Auftrag konnte nicht gelesen werden', e1);
      const vorhanden: string[] = ((cur as { photos?: string[] } | null)?.photos ?? []).filter(Boolean);
      const frei = Math.max(0, 6 - vorhanden.length);
      if (!frei) throw new Error('Es sind schon 6 Fotos am Auftrag — mehr gehen nicht.');
      const neu: string[] = [];
      for (const f of files.slice(0, frei)) {
        // Pfad wie die App (Ordner <Betrieb>/<Auftrag>/), Name eindeutig, kein Überschreiben (Bucket ohne Update-Regel)
        const path = `${orgId}/${id}/c-web-${newId().slice(0, 8)}.jpg`;
        const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, f, { contentType: 'image/jpeg', upsert: false });
        if (error) fail('Foto konnte nicht hochgeladen werden', error);
        neu.push(path);
      }
      const photos = [...vorhanden, ...neu].slice(0, 6);
      const { data: d2, error: e2 } = await sb.from('job').update({ photos }).eq('id', id).eq('org_id', orgId).select('id');
      if (e2) fail('Fotos konnten nicht gespeichert werden', e2);
      getroffen(d2, 'Fotos konnten nicht gespeichert werden');
      return photos;
    },

    async zeit(from, to, userId) {
      const { data, error } = await fetchAllRows<ZeitBlock>((f, t) => {
        let q = sb.from('zeit').select(ZEIT_COLS).eq('org_id', orgId).gte('beginn', from.toISOString()).lt('beginn', to.toISOString());
        if (userId) q = q.eq('user_id', userId);
        return q.order('beginn').order('id').range(f, t);
      });
      if (error && zeitFehlt(error)) return null;
      if (error) fail('Arbeitszeiten konnten nicht geladen werden', error);
      return data;
    },

    async zeitVerlauf(zeitIds) {
      if (!zeitIds.length) return [];
      const out: ZeitAenderung[] = [];
      for (let i = 0; i < zeitIds.length; i += 120) {
        const part = zeitIds.slice(i, i + 120);
        const { data, error } = await fetchAllRows<ZeitAenderung>((f, t) =>
          sb.from('zeit_aenderung').select(ZEIT_AENDERUNG_COLS).in('zeit_id', part).order('at').order('id').range(f, t),
        );
        if (error && zeitFehlt(error)) return [];
        if (error) fail('Verlauf der Arbeitszeiten konnte nicht geladen werden', error);
        out.push(...data);
      }
      return out;
    },

    async zeitKorrigieren(k) {
      const { data, error } = await sb.rpc('zeit_korrigieren', {
        p_id: k.id,
        p_org: orgId,
        p_user: k.userId,
        p_art: k.art,
        p_beginn: k.beginn,
        p_ende: k.ende,
        p_job: k.art === 'auftrag' ? k.jobId : null,
        p_grund: k.grund,
      });
      if (error) zeitFail('Arbeitszeit konnte nicht gespeichert werden', error);
      return data as ZeitBlock;
    },

    async zeitSpeichern(blocks) {
      for (const b of blocks) {
        const { error } = await sb.rpc('zeit_speichern', {
          p_id: b.id,
          p_org: orgId,
          p_art: b.art,
          p_beginn: b.beginn,
          p_ende: b.ende,
          p_job: b.art === 'auftrag' ? b.job_id : null,
          p_notiz: b.notiz ?? null,
          p_nachgetragen: !!b.nachgetragen,
        });
        if (error) zeitFail('Arbeitszeit konnte nicht gespeichert werden', error);
      }
    },

    async zeitStreichen(id, grund) {
      const { data, error } = await sb.rpc('zeit_streichen', { p_id: id, p_grund: grund });
      if (error) zeitFail('Zeitblock konnte nicht gestrichen werden', error);
      return data as ZeitBlock;
    },

    async setZeitEinstellungen(p) {
      const { data, error } = await sb.from('org').update(p).eq('id', orgId).select('id');
      if (error) fail('Einstellung konnte nicht gespeichert werden', error);
      getroffen(data, 'Einstellung konnte nicht gespeichert werden');
    },

    async setJobPos(id, pos) {
      const { data, error } = await sb.from('job').update({ lat: pos?.lat ?? null, lng: pos?.lng ?? null }).eq('id', id).eq('org_id', orgId).select('id');
      if (error) fail('Pin konnte nicht gespeichert werden', error);
      getroffen(data, 'Pin konnte nicht gespeichert werden');
    },

    geocode: (address, retry) => geocodeAddress(address, { retry }),

    async photoUrls(paths) {
      const clean = paths.filter((p) => typeof p === 'string' && p.startsWith(`${orgId}/`));
      if (!clean.length) return [];
      const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(clean, 3600);
      if (error) fail('Fotos konnten nicht geladen werden', error);
      return (data ?? []).map((d) => d.signedUrl).filter((u): u is string => !!u);
    },

    subscribe(onChange, onLive) {
      let ch: RealtimeChannel | null = sb
        .channel(`pinn-job-${orgId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'job', filter: `org_id=eq.${orgId}` }, () => onChange())
        .subscribe((status) => onLive(status === 'SUBSCRIBED'));
      // Zeiterfassung: eigener Kanal (nur mit Nachtrag) — ein Fehler dort darf die Pinnwand-Verbindung nie stören
      let zch: RealtimeChannel | null = opts.zeit
        ? sb
            .channel(`pinn-zeit-${orgId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'zeit', filter: `org_id=eq.${orgId}` }, () => onChange())
            .subscribe()
        : null;
      return () => {
        if (ch) void sb.removeChannel(ch);
        if (zch) void sb.removeChannel(zch);
        ch = null;
        zch = null;
        onLive(false);
      };
    },
  };
}
