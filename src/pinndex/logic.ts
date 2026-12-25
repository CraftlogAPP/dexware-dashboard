// PinnDex — reine Logik (keine Abfragen): Kalendertage, Arbeitszeit, Sortierung, Zeiten-Summen.
// Suite-Datumsregel: Kalendertage immer LOKAL (dayKey), nie über toISOString().slice(0, 10).

import { geaendertSeit } from '../lib/nurGeaendert';
import { OPEN_STATUSES, type CustomerInput, type Job, type JobInput, type JobStatus, type PinnMember } from './types';

export const WD_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Lokaler Kalendertag JJJJ-MM-TT. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** JJJJ-MM-TT als lokale Mitternacht. */
export function parseDay(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Tage addieren über das Kalenderdatum (Sommer-/Winterzeit-sicher). */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Montag der Woche. */
export function weekStart(d: Date): Date {
  const s = startOfDay(d);
  const wd = (s.getDay() + 6) % 7;
  return addDays(s, -wd);
}

export function monthStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** ISO-Kalenderwoche. */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
}

export const ddmm = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
export const ddmmyyyy = (d: Date) => `${ddmm(d)}${d.getFullYear()}`;
export const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** „Di 11.11.“ */
export const dayShort = (d: Date) => `${WD_SHORT[d.getDay()]} ${ddmm(d)}`;
/** „Di 11.11. 07:12“ */
export const stamp = (iso: string) => `${dayShort(new Date(iso))} ${hhmm(iso)}`;

/** Kalendertag eines Termins (lokal) oder null. */
export const jobDay = (j: Job): string | null => (j.scheduled_at ? dayKey(new Date(j.scheduled_at)) : null);

export const isOpen = (s: JobStatus) => OPEN_STATUSES.includes(s);

/** Felder, die die Zeiten-Rechnung braucht — volle Karte oder die schmale Zeile der Excel-Liste (ohne Fotos). */
export type TimeJob = Pick<Job, 'id' | 'title' | 'assignee_id' | 'status' | 'work_seconds' | 'running_since' | 'started_at' | 'finished_at'>;

/**
 * Arbeitszeit jetzt: abgeschlossene Strecken (work_seconds, vom Server aus den Ereignissen gerechnet)
 * + die laufende Strecke seit dem letzten Start/Weiter.
 */
export function workSecondsNow(j: TimeJob, runningSince: string | null | undefined, now: number): number {
  const base = Math.max(0, j.work_seconds || 0);
  if (j.status !== 'running') return base;
  const since = j.running_since ?? runningSince ?? (base === 0 ? j.started_at : null);
  if (!since) return base;
  return base + Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
}

/** „2:05 h“ bzw. „45 min“ — für Summen und Listen. */
export function fmtWork(sec: number): string {
  const m = Math.round(Math.max(0, sec) / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}:${pad(m % 60)} h`;
}

/** „1:02:33“ — mitlaufende Uhr. */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** Dezimalstunden als Zahl, 2 Stellen — dieselbe Rundung wie decimalHours (Excel-Liste). */
export const roundHours = (sec: number) => Math.round((sec / 3600) * 100) / 100;

/** Dezimalstunden mit Komma (für CSV/Lohn). */
export const decimalHours = (sec: number) =>
  roundHours(sec).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

export function fmtDuration(min: number | null): string {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `${h}:${pad(r)} h` : `${h} h`;
}

const STATUS_RANK: Record<JobStatus, number> = { running: 0, paused: 1, seen: 2, new: 3, done: 4, canceled: 5 };

/** Reihenfolge in einer Spalte: laufende oben, dann nach Uhrzeit, ohne Uhrzeit danach, Erledigtes/Abgesagtes unten. */
export function sortJobs(list: Job[]): Job[] {
  return [...list].sort((a, b) => {
    const fa = a.status === 'done' || a.status === 'canceled';
    const fb = b.status === 'done' || b.status === 'canceled';
    if (fa !== fb) return fa ? 1 : -1;
    if ((a.status === 'running') !== (b.status === 'running')) return a.status === 'running' ? -1 : 1;
    const ta = a.scheduled_at ? Date.parse(a.scheduled_at) : Infinity;
    const tb = b.scheduled_at ? Date.parse(b.scheduled_at) : Infinity;
    if (ta !== tb) return ta - tb;
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    return STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.created_at.localeCompare(b.created_at);
  });
}

export const memberName = (m: PinnMember | undefined | null) => (m ? m.display_name?.trim() || 'Ohne Namen' : 'Nicht zugewiesen');

/** Spaltenfarbe je Person: eigene Farbe aus der App, sonst feste Reihe. */
const FALLBACK_COLORS = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#2dd4bf', '#f97316'];
export function memberColor(m: PinnMember | undefined, index = 0): string {
  if (m?.color && /^#[0-9a-f]{6}$/i.test(m.color)) return m.color;
  return FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** Gehört die Karte (für den Monteur) zu „meinen“? Hauptmonteur oder Helfer. */
export const isMine = (j: Pick<Job, 'assignee_id' | 'helper_ids'>, uid: string) => j.assignee_id === uid || (j.helper_ids ?? []).includes(uid);

/**
 * Wer darf Aufträge bekommen (Zugewiesener/Helfer)? Nur aktive Monteure und der Chef — nie das Büro (Entscheidung
 * 12.11.2026; Server: pinn_assignable/job_before_write, Fehler „assignee is office“/„helper is office“).
 */
export const canGetJobs = (m: Pick<PinnMember, 'active' | 'role'> | null | undefined) => !!m && m.active && (m.role === 'owner' || m.role === 'worker');

/** Verständliche Meldungen zu den Büro-Regeln (Server-Codes aus schema.sql), sonst null. */
export function officeRuleMessage(msg: string | undefined): string | null {
  if (/assignee is office|helper is office/i.test(msg ?? '')) return 'Büro-Mitglieder bekommen keine Aufträge. Aufträge gehen an Monteure oder an den Chef.';
  if (/member has open jobs/i.test(msg ?? '')) return 'Diese Person hat noch offene Aufträge. Gib sie erst jemand anderem (oder sag sie ab) – dann kann sie ins Büro wechseln.';
  return null;
}

/**
 * Server-Meldungen der Laufzettel-Datenbank (englische Codes aus schema.sql + Nachträgen) auf Deutsch — gleiche Sätze
 * wie die App (mobile/src/lib/jobLogic.ts serverMessage), ergänzt um die Web-Fälle (Prüfbericht 02.12.2026, Fund 4).
 * null = unbekannt → der Aufrufer zeigt die allgemeine Meldung.
 */
export function serverText(error: { message?: string; code?: string; hint?: string | null } | null | undefined): string | null {
  if (!error) return null;
  const m = error.message ?? '';
  const office = officeRuleMessage(m);
  if (office) return office;
  if (error.hint === 'platz_nur_lesen') return 'Nur lesen: Dein Betrieb hat gerade mehr Mitarbeiter als Plätze – der Chef wählt in der App, wer bleibt.';
  if (/transition not allowed/i.test(m)) return 'Der Auftrag hat sich inzwischen geändert (z. B. abgesagt oder schon erledigt). Bitte neu laden.';
  if (/not your job/i.test(m)) return 'Dieser Auftrag ist nicht (mehr) dir zugewiesen.';
  if (/job not found/i.test(m)) return 'Den Auftrag gibt es nicht mehr.';
  if (/assignee not in team|helper not in team|member not active|member not found/i.test(m)) return 'Diese Person ist nicht (mehr) im Team. Bitte die Seite neu laden.';
  if (/office cannot start work/i.test(m)) return 'Das Büro startet keine Arbeit – das macht der Monteur bzw. der Chef. Pausieren, Fertig melden und Absagen geht weiterhin.';
  if (/team full/i.test(m)) return 'Alle Monteur-Plätze sind belegt – mehr Plätze gibt es über das Abo in der App.';
  if (/office full/i.test(m)) return 'Alle Büro-Plätze sind belegt.';
  if (/bad role/i.test(m)) return 'Diese Rolle gibt es nicht.';
  if (/bad seconds/i.test(m)) return 'Die Auftragszeit muss zwischen 0 und 168 Stunden liegen.';
  if (/bad outcome/i.test(m)) return 'Unbekanntes Ergebnis beim Fertigmelden.';
  if (/too many photos/i.test(m)) return 'Es sind schon 6 Fotos am Auftrag – mehr gehen nicht.';
  if (/bad photo path/i.test(m)) return 'Das Foto gehört nicht zu diesem Auftrag.';
  if (/only owners can remove admins/i.test(m)) return 'Einen Verwalter kann nur der Chef entfernen.';
  if (/cannot remove yourself/i.test(m)) return 'Dich selbst kannst du nicht entfernen.';
  if (/only owners can create invites/i.test(m)) return 'Den Team-Code sehen nur der Chef und Verwalter.';
  if (/owner cannot be changed/i.test(m)) return 'Den Chef kann man nicht ändern oder entfernen.';
  if (/only chef or dispatcher/i.test(m)) return 'Das dürfen nur der Chef und das Büro.';
  if (/only owners|only chef/i.test(m)) return 'Das darf nur der Chef.';
  if (/not a member/i.test(m)) return 'Du bist nicht (mehr) in diesem Betrieb. Bitte die Seite neu laden.';
  if (/already taken/i.test(m)) return 'Den Auftrag hat schon jemand anderes übernommen.';
  if (/open pool disabled|job not open/i.test(m)) return 'Der Auftrag ist nicht mehr offen.';
  if (error.code === 'PGRST202' || /could not find the function/i.test(m)) return 'Das wird gerade freigeschaltet. Bitte später noch einmal versuchen.';
  // .single() nach einem Update ohne Treffer: Zeile weg oder (nach Rollenwechsel) keine Rechte mehr
  if (error.code === 'PGRST116') return 'Der Eintrag ist nicht mehr da oder du darfst ihn (inzwischen) nicht mehr ändern. Bitte die Seite neu laden.';
  if (error.code === '23514' || /violates check constraint/i.test(m)) return 'Eine Eingabe ist zu lang oder ungültig. Bitte kürzen und erneut speichern.';
  return null;
}

/** Update ohne getroffene Zeile (RLS lässt still nichts ändern, z. B. nach Rollenwechsel oder gelöschtem Auftrag). */
export const NICHTS_GEAENDERT = 'Es wurde nichts gespeichert – der Eintrag ist nicht mehr da oder du darfst ihn (inzwischen) nicht mehr ändern. Bitte die Seite neu laden.';

/** Lokales Datum + Uhrzeit (Eingabefelder) → ISO mit Zeitzone. Leerer Tag = kein Termin. Leere Uhrzeit = 08:00 wie die App
 *  (JobFormScreen: „ohne Uhrzeit“ → 08:00) — vorher 00:00, das stand in der App dann als „00:00“ ganz oben am Tag. */
export function scheduledIso(day: string, time: string): string | null {
  if (!day) return null;
  const d = parseDay(day);
  const [h, m] = (time || '08:00').split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d.toISOString();
}

/**
 * Kunde bearbeiten: nur, was hier geändert wurde (25.12.2026) — Telefon oder Notiz, die inzwischen jemand anderes geändert hat,
 * bleiben. Der Kartenpunkt geht nur mit seiner Adresse. `staende` = der geöffnete Kunde und alles, was schon ohne Antwort hinausging.
 */
export function geaenderterKunde(staende: readonly CustomerInput[], neu: CustomerInput): Partial<CustomerInput> {
  const { lat = null, lng = null, ...text } = neu;
  const out: Partial<CustomerInput> = geaendertSeit(staende, text);
  return 'address' in out ? { ...out, lat, lng } : out;
}

/**
 * Bearbeiten: nur die Felder, die sich gegenüber dem Stand beim Öffnen des Formulars geändert haben (Fund 7) — gleiche
 * Zeitpunkte in anderer Schreibweise und Helfer in anderer Reihenfolge zählen als gleich.
 */
export function geaenderteFelder(alt: Job, neu: JobInput): Partial<JobInput> {
  const out: Partial<JobInput> = {};
  const gleich = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);
  const set = <K extends keyof JobInput>(k: K) => {
    (out as Record<string, unknown>)[k] = neu[k];
  };
  for (const k of ['title', 'customer_id', 'customer_name', 'customer_phone', 'address', 'note', 'duration_min', 'urgent', 'assignee_id', 'lat', 'lng'] as const) {
    if (!gleich(alt[k], neu[k])) set(k);
  }
  const ta = alt.scheduled_at ? Date.parse(alt.scheduled_at) : null;
  const tn = neu.scheduled_at ? Date.parse(neu.scheduled_at) : null;
  if (ta !== tn) set('scheduled_at');
  const h = (l: string[] | null | undefined) => [...(l ?? [])].sort().join(',');
  if (h(alt.helper_ids) !== h(neu.helper_ids)) set('helper_ids');
  return out;
}

/** Termin auf einen anderen Kalendertag legen, Uhrzeit bleibt (beim Ziehen in der Wochenansicht). */
export function moveToDay(iso: string | null, day: string): string {
  const d = parseDay(day);
  if (iso) {
    const old = new Date(iso);
    d.setHours(old.getHours(), old.getMinutes(), 0, 0);
  } else {
    d.setHours(8, 0, 0, 0);
  }
  return d.toISOString();
}

export type Period = 'week' | 'month';

export function periodRange(kind: Period, anchor: Date): { from: Date; to: Date; label: string } {
  if (kind === 'week') {
    const from = weekStart(anchor);
    const to = addDays(from, 7);
    return { from, to, label: `KW ${isoWeek(from)} · ${ddmm(from)}–${ddmmyyyy(addDays(to, -1))}` };
  }
  const from = monthStart(anchor);
  const to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
  return { from, to, label: `${MONTHS[from.getMonth()]} ${from.getFullYear()}` };
}

/** Zeitpunkt, dessen Tag für die Zeiten zählt: Fertig, sonst Start (laufende/pausierte Karten). */
export const workDayIso = (j: Pick<Job, 'finished_at' | 'started_at'>): string | null => j.finished_at ?? j.started_at;

/** Welcher Tag zählt für die Zeiten: Fertig-Zeitpunkt, sonst Start (laufende/pausierte Karten). */
export const workDay = (j: Pick<Job, 'finished_at' | 'started_at'>): string | null => {
  const iso = workDayIso(j);
  return iso ? dayKey(new Date(iso)) : null;
};

export interface WorkerTimes<J extends TimeJob = Job> {
  userId: string | null;
  name: string;
  jobs: J[];
  seconds: number;
  done: number;
  fixed: number;
}

/**
 * Zeiten je Monteur im Zeitraum. Gezählt wird beim Hauptmonteur (assignee_id) — work_seconds ist je Karte,
 * nicht je Person. Korrigierte Karten (job_event time_fix) zählen extra.
 */
export function timesByWorker<J extends TimeJob>(
  jobs: J[],
  members: PinnMember[],
  fixedIds: Set<string>,
  runningSince: Record<string, string>,
  now: number,
): WorkerTimes<J>[] {
  const map = new Map<string, WorkerTimes<J>>();
  const byId = new Map(members.map((m) => [m.user_id, m]));
  for (const j of jobs) {
    const key = j.assignee_id ?? 'none';
    let row = map.get(key);
    if (!row) {
      row = { userId: j.assignee_id, name: memberName(byId.get(j.assignee_id ?? '')), jobs: [], seconds: 0, done: 0, fixed: 0 };
      map.set(key, row);
    }
    row.jobs.push(j);
    row.seconds += workSecondsNow(j, runningSince[j.id], now);
    if (j.status === 'done') row.done += 1;
    if (fixedIds.has(j.id)) row.fixed += 1;
  }
  for (const r of map.values()) r.jobs.sort((a, b) => (workDay(a) ?? '').localeCompare(workDay(b) ?? '') || a.title.localeCompare(b.title));
  return [...map.values()].sort((a, b) => (a.userId === null ? 1 : b.userId === null ? -1 : a.name.localeCompare(b.name, 'de')));
}

/** Freitextsuche über Titel, Kunde, Adresse, Notizen. */
export function matchesSearch(j: Pick<Job, 'title' | 'customer_name' | 'address' | 'note' | 'done_note'>, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [j.title, j.customer_name, j.address, j.note, j.done_note].some((v) => (v ?? '').toLowerCase().includes(s));
}

/** Google-Maps-Link für die Adresse (Route im Browser/Handy). */
export const mapsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

/** tel:-Link nur mit Ziffern und + (kein Einschleusen anderer Schemata). */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Neue ID wie „vom Gerät“ (job.id uuid). */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Rückfall für alte Browser (http ohne sicheren Kontext)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Laufenden Auftrag umhängen (A1, Entscheid Team-Lead 01.12.2026): erst pausieren, dann zuweisen — sonst wanderte die
 * laufende Uhr still zur neuen Person. Gleiche Regel wie die App (mobile/src/lib/jobLogic.ts umhaengenGesperrt).
 */
export function umhaengenGesperrt(job: { status: string; assignee_id: string | null }, neu: string | null | undefined): boolean {
  return job.status === 'running' && neu !== undefined && (neu ?? null) !== (job.assignee_id ?? null);
}
export const UMHAENGEN_TEXT = 'Der Auftrag läuft gerade – erst pausieren, dann zuweisen. Die bisherige Auftragszeit bleibt am Auftrag.';

/** A3 (Entscheid Team-Lead 01.12.2026): gemeldete Probleme der letzten 7 Tage, neueste zuerst — gleiche Regel wie die App. */
export const PROBLEM_TAGE = 7;
export function problemeDerWoche<T extends { status: string; outcome: string | null; finished_at: string | null }>(jobs: T[], now = Date.now()): T[] {
  const ab = now - PROBLEM_TAGE * 86_400_000;
  return jobs
    .filter((j) => j.status === 'done' && j.outcome === 'problem' && !!j.finished_at && Date.parse(j.finished_at) >= ab)
    .sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''));
}
