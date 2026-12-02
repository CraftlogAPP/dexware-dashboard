// Laufzettel — Wochen-Pinnwand im Web: reine Logik (keine Abfragen, kein React), damit node-Tests sie direkt prüfen.
// Kalendertage immer LOKAL (dayKey/parseDay aus logic.ts) — nie den UTC-Tag eines ISO-Zeitstempels abschneiden.
// Verschieben schreibt genau die Spalten, die auch die App beim Zuweisen/Umplanen schreibt (job.assignee_id,
// job.scheduled_at). Den Verlauf (assigned/edited mit scheduled_from/scheduled_to) und damit die Mitteilungen an die
// Monteure erzeugt der Server selbst (Trigger job_after_write → job_event → pinn-push) — wie bei der App.

import { addDays, canGetJobs, dayKey, dayShort, fmtDuration, isOpen, memberColor, memberName, moveToDay, parseDay, sortJobs } from './logic';
import type { Job, PinnMember, PinnRole } from './types';

/** Ablage „Noch nicht eingeplant“: Termin entfernen. */
export const OHNE_TERMIN = 'ohne';
/** Ablagefläche ohne Tageswechsel (Personen-Spalten der Tagesansicht, Personen-Köpfe). */
export const TAG_BLEIBT = 'keep';
/** Personen-Zeile „Nicht zugewiesen“. */
export const NIEMAND = 'none';

const TAG_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface WochenTag {
  /** JJJJ-MM-TT (lokal) */
  key: string;
  /** lokale Mitternacht */
  date: Date;
  wochenende: boolean;
  heute: boolean;
  vergangen: boolean;
}

/** Die 7 Tage ab `montag` (lokal, über das Kalenderdatum — Sommer-/Winterzeit-sicher). */
export function wochenTage(montag: Date, jetzt: Date = new Date()): WochenTag[] {
  const heute = dayKey(jetzt);
  const out: WochenTag[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(montag, i);
    const key = dayKey(date);
    const wd = date.getDay();
    out.push({ key, date, wochenende: wd === 0 || wd === 6, heute: key === heute, vergangen: key < heute });
  }
  return out;
}

/** Kalendertag eines Termins (lokal) oder null. */
export const terminTag = (j: Pick<Job, 'scheduled_at'>): string | null => (j.scheduled_at ? dayKey(new Date(j.scheduled_at)) : null);

export interface Verteilung {
  /** offen und ohne Termin */
  ohneTermin: Job[];
  /** offen, Termin vor dieser Woche UND vor heute (liegen geblieben) — in künftigen Wochen nicht die von heute/morgen */
  liegengeblieben: Job[];
  /** je Tag der Woche (alle Zustände), sortiert wie die Spalten der App */
  proTag: Record<string, Job[]>;
}

/** Karten auf die Wand verteilen: Ablage oben + je Tag. Karten anderer Wochen fallen weg. */
export function verteile(jobs: Job[], tage: WochenTag[], jetzt: Date = new Date()): Verteilung {
  const proTag: Record<string, Job[]> = {};
  for (const t of tage) proTag[t.key] = [];
  const erster = tage[0]?.key ?? '';
  const heute = dayKey(jetzt);
  const ohneTermin: Job[] = [];
  const liegengeblieben: Job[] = [];
  for (const j of jobs) {
    const k = terminTag(j);
    if (k === null) {
      if (isOpen(j.status)) ohneTermin.push(j);
    } else if (k in proTag) proTag[k].push(j);
    else if (k < erster && k < heute && isOpen(j.status)) liegengeblieben.push(j);
  }
  for (const k of Object.keys(proTag)) proTag[k] = sortJobs(proTag[k]);
  return { ohneTermin: sortJobs(ohneTermin), liegengeblieben: sortJobs(liegengeblieben), proTag };
}

/** Wochenend-Tag schmal zeigen? Nur wenn er leer ist und das Wochenende nicht aufgeklappt wurde. */
export const eingeklappt = (t: WochenTag, anzahl: number, wochenendeAuf: boolean) => t.wochenende && !wochenendeAuf && anzahl === 0;

export interface TagesLast {
  /** Aufträge ohne die abgesagten */
  anzahl: number;
  offen: number;
  /** geplante Dauer (duration_min) der nicht abgesagten */
  minuten: number;
}

export function tagesLast(jobs: Pick<Job, 'status' | 'duration_min'>[]): TagesLast {
  let anzahl = 0;
  let offen = 0;
  let minuten = 0;
  for (const j of jobs) {
    if (j.status === 'canceled') continue;
    anzahl += 1;
    if (isOpen(j.status)) offen += 1;
    minuten += Math.max(0, j.duration_min ?? 0);
  }
  return { anzahl, offen, minuten };
}

/** „3 Aufträge · 5:30 h“ bzw. „frei“ */
export function lastText(l: TagesLast): string {
  if (!l.anzahl) return 'frei';
  const n = l.anzahl === 1 ? '1 Auftrag' : `${l.anzahl} Aufträge`;
  return l.minuten ? `${n} · ${fmtDuration(l.minuten)}` : n;
}

/** Wohin eine Karte soll. `tag`: JJJJ-MM-TT, OHNE_TERMIN oder leer/TAG_BLEIBT (Tag bleibt). `person`: user_id, NIEMAND oder leer (bleibt). */
export interface Ziel {
  tag: string;
  person: string;
}

export interface VerschiebePatch {
  assignee_id?: string | null;
  scheduled_at?: string | null;
}

/**
 * Was sich am Auftrag ändert (nur geänderte Spalten) — null = nichts zu tun. Neuer Tag: Uhrzeit bleibt; ohne bisherige
 * Uhrzeit 08:00 wie in der App (moveToDay). „Ohne Termin“ = scheduled_at null.
 */
export function verschiebePatch(job: Pick<Job, 'assignee_id' | 'scheduled_at'>, ziel: Ziel): VerschiebePatch | null {
  const patch: VerschiebePatch = {};
  if (ziel.person) {
    const neu = ziel.person === NIEMAND ? null : ziel.person;
    if (neu !== (job.assignee_id ?? null)) patch.assignee_id = neu;
  }
  if (ziel.tag === OHNE_TERMIN) {
    if (job.scheduled_at) patch.scheduled_at = null;
  } else if (TAG_RE.test(ziel.tag) && ziel.tag !== terminTag(job)) {
    patch.scheduled_at = moveToDay(job.scheduled_at, ziel.tag);
  }
  return Object.keys(patch).length ? patch : null;
}

/** Darf die Karte bewegt werden? null = ja, sonst der Hinweis für die Anzeige. */
export function ziehSperre(job: Pick<Job, 'status'>, darfEinteilen: boolean): string | null {
  if (!darfEinteilen) return 'Einteilen dürfen nur Chef und Büro.';
  if (job.status === 'done' || job.status === 'canceled') return 'Erledigte und abgesagte Aufträge bleiben, wo sie sind.';
  if (job.status === 'running') return 'Dieser Auftrag läuft gerade – erst pausieren, dann umplanen.';
  return null;
}

/**
 * Darf die Person den Auftrag bekommen? Nur aktive Monteure und der Chef — nie das Büro (Server: pinn_assignable,
 * „assignee is office“). NIEMAND und „bleibt“ sind immer erlaubt.
 */
export function personErlaubt(members: Pick<PinnMember, 'user_id' | 'active' | 'role'>[], person: string): boolean {
  if (!person || person === NIEMAND) return true;
  return canGetJobs(members.find((m) => m.user_id === person));
}

/** Nachbartag (Tastatur Alt+←/→): vom Termin aus, ohne Termin von `heute` aus. */
export function nachbarTag(job: Pick<Job, 'scheduled_at'>, schritt: number, heute: Date = new Date()): string {
  const basis = terminTag(job) ?? dayKey(heute);
  return dayKey(addDays(parseDay(basis), schritt));
}

/** Kurztext für Vorschau beim Ziehen und Hinweis danach: „Do 03.12. · Tom Berger“, „ohne Termin“ … */
export function zielText(patch: VerschiebePatch, members: PinnMember[]): string {
  const teile: string[] = [];
  if ('scheduled_at' in patch) teile.push(patch.scheduled_at ? dayShort(new Date(patch.scheduled_at)) : 'ohne Termin');
  if ('assignee_id' in patch) teile.push(patch.assignee_id ? memberName(members.find((m) => m.user_id === patch.assignee_id)) : 'Nicht zugewiesen');
  return teile.join(' · ') || 'bleibt';
}

export interface PersonZeile {
  /** user_id oder NIEMAND */
  id: string;
  member: PinnMember | null;
  color: string;
  name: string;
}

/**
 * Zeilen bzw. Spalten je Person: „Nicht zugewiesen“ (für Monteure nur mit offenem Pool), aktive Monteure und jeder,
 * der in der Ansicht Karten hat. Monteure sehen nur sich selbst. Farbe aus der App, sonst feste Reihe.
 */
export function personenZeilen(
  members: PinnMember[],
  jobs: Pick<Job, 'assignee_id'>[],
  role: PinnRole,
  meId: string,
  offenerPool: boolean,
): PersonZeile[] {
  const out: PersonZeile[] = [];
  if (role !== 'worker' || offenerPool) out.push({ id: NIEMAND, member: null, color: 'var(--muted)', name: 'Nicht zugewiesen' });
  const mitKarten = new Set(jobs.map((j) => j.assignee_id).filter(Boolean) as string[]);
  members.forEach((m, i) => {
    const zeigen = role === 'worker' ? m.user_id === meId : m.active && (m.role === 'worker' || mitKarten.has(m.user_id));
    if (zeigen) out.push({ id: m.user_id, member: m, color: memberColor(m, i), name: memberName(m) });
  });
  return out;
}

/** Wer im Menü „Zuweisen an“ steht: Monteure, dann der Chef — nie das Büro (wie das Formular). */
export function zuweisbar(members: PinnMember[]): PinnMember[] {
  const aktiv = members.filter(canGetJobs);
  return [...aktiv.filter((m) => m.role === 'worker'), ...aktiv.filter((m) => m.role !== 'worker')];
}

/** Gehört die Karte in die Personen-Zeile? */
export const inZeile = (j: Pick<Job, 'assignee_id'>, zeile: string) => (zeile === NIEMAND ? !j.assignee_id : j.assignee_id === zeile);

/** Ist der Termin vorbei und die Karte noch offen? (Tag vor heute — Uhrzeit von heute zählt nicht als überfällig) */
export function ueberfaellig(j: Pick<Job, 'status' | 'scheduled_at'>, jetzt: Date = new Date()): boolean {
  const k = terminTag(j);
  return isOpen(j.status) && k !== null && k < dayKey(jetzt);
}
