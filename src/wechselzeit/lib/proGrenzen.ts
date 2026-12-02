// KOPIE aus Wechselplan/mobile/src/lib/proGrenzen.ts (Stand 02.12.2026, Wechselplan feat/pro-neu 933ab6d) — Familie Pro neu:
// Monat in Wiener Zeit, Gratis-Ausgaben, Schalter (pro_grenzen), Bezugs-Daten. Bei Änderungen dort mitziehen.
// Familie Pro neu (02.12.2026): Gratis-Grenze der Ausgaben, Schalter vom Server, Kalender-Links, Bezugspersonen-Daten.
// Reine Funktionen ohne App-Abhängigkeiten — getestet in tests/pro-neu.test.mjs. Server-Gegenstück:
// supabase/NACHTRAG-PRO-NEU-2026-12-02.sql (pro_grenzen, kalender_*, bezug_*).
//
// Datumsregel: Kalendermonat in WIENER Zeit (wie der Server: created_at at time zone 'Europe/Vienna'), nie über
// toISOString().slice(…). Wien = Berlin (MEZ/MESZ, EU-Regel: Sommerzeit vom letzten Sonntag im März 01:00 UTC bis
// zum letzten Sonntag im Oktober 01:00 UTC). Ohne Intl/Zeitzonen-Daten, damit es auf jedem Gerät gleich rechnet.
import type { DB, Expense, PlanOverride, PlanPattern, Slot } from '../types';

// --------------------------------------------------------------------------------------------------
// Schalter vom Server (pro_grenzen)
// --------------------------------------------------------------------------------------------------
export interface Grenzen {
  /** Gratis-Ausgaben je Kalendermonat und Familie (0 = jede Ausgabe braucht Pro, wie bis 1.0.12) */
  ausgabenGratis: number;
  /** Kalender-Abo eingeschaltet */
  kalender: boolean;
  /** Bezugspersonen eingeschaltet */
  bezug: boolean;
  /** höchstens so viele Bezugspersonen + offene Einladungen */
  bezugMax: number;
}

/** Server ohne den Nachtrag (oder noch nichts geladen): alles wie bisher. */
export const GRENZEN_AUS: Grenzen = { ausgabenGratis: 0, kalender: false, bezug: false, bezugMax: 0 };
/** Standard laut Nachtrag — gilt auch für Demo/ohne Server. */
export const GRENZEN_STANDARD: Grenzen = { ausgabenGratis: 5, kalender: true, bezug: true, bezugMax: 6 };

/** Antwort von pro_grenzen() → Grenzen; null bei Fehler/kein Mitglied (dann den letzten Stand behalten). */
export function grenzenAus(raw: unknown): Grenzen | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.fehler || typeof r.ausgaben_gratis !== 'number') return null;
  return {
    ausgabenGratis: Math.max(0, Math.min(50, Math.floor(r.ausgaben_gratis))),
    kalender: r.kalender === true,
    bezug: r.bezug === true,
    bezugMax: typeof r.bezug_max === 'number' ? Math.max(0, Math.floor(r.bezug_max)) : 0,
  };
}

/** Fehlt die Server-Funktion (Nachtrag nicht eingespielt)? PostgREST: PGRST202 / „Could not find the function“. */
export function fehltFunktion(e: unknown): boolean {
  const x = e as { code?: string; message?: string } | null;
  return x?.code === 'PGRST202' || /could not find the function|does not exist/i.test(String(x?.message ?? ''));
}

// --------------------------------------------------------------------------------------------------
// Wiener Zeit → Kalendermonat
// --------------------------------------------------------------------------------------------------
const HOUR = 3_600_000;

/** Letzter Sonntag eines Monats (UTC-Mitternacht) als Zeitwert. */
function letzterSonntag(jahr: number, monat0: number): number {
  const letzter = new Date(Date.UTC(jahr, monat0 + 1, 0)); // letzter Tag des Monats
  return Date.UTC(jahr, monat0, letzter.getUTCDate() - letzter.getUTCDay());
}

/** Abstand Wien zu UTC in Stunden (1 = MEZ, 2 = MESZ) zum Zeitpunkt t (ms). */
export function wienVersatz(t: number): 1 | 2 {
  const jahr = new Date(t).getUTCFullYear();
  const beginn = letzterSonntag(jahr, 2) + HOUR; // letzter So im März, 01:00 UTC
  const ende = letzterSonntag(jahr, 9) + HOUR; // letzter So im Oktober, 01:00 UTC
  return t >= beginn && t < ende ? 2 : 1;
}

/** Kalendermonat „JJJJ-MM“ eines Zeitpunkts in Wiener Zeit; null bei Unsinn. */
export function wienMonat(zeit: string | Date): string | null {
  const t = zeit instanceof Date ? zeit.getTime() : Date.parse(zeit);
  if (!Number.isFinite(t)) return null;
  const w = new Date(t + wienVersatz(t) * HOUR);
  return `${w.getUTCFullYear()}-${String(w.getUTCMonth() + 1).padStart(2, '0')}`;
}

// --------------------------------------------------------------------------------------------------
// Gratis-Ausgaben
// --------------------------------------------------------------------------------------------------
export interface AusgabenLage {
  monat: string;
  genutzt: number;
  grenze: number;
  /** noch frei in diesem Monat (0 = Grenze erreicht) */
  rest: number;
}

/** Ausgaben der Familie im Kalendermonat von `jetzt` (Wiener Zeit), gelöschte zählen nicht — wie am Server. */
export function ausgabenLage(expenses: ReadonlyArray<Pick<Expense, 'created_at' | 'deleted_at'>>, grenze: number, jetzt: string | Date = new Date()): AusgabenLage {
  const monat = wienMonat(jetzt) ?? '';
  const genutzt = expenses.filter((e) => !e.deleted_at && wienMonat(e.created_at) === monat).length;
  const g = Math.max(0, grenze);
  return { monat, genutzt, grenze: g, rest: Math.max(0, g - genutzt) };
}

/** Kennung, mit der Server und App die Grenze melden (lib/errors.ts übersetzt sie). */
export const grenzFehler = (grenze: number) => (grenze > 0 ? `pro required: expenses (monthly limit ${grenze})` : 'pro required: expenses');

// --------------------------------------------------------------------------------------------------
// Kalender-Abo: Links
// --------------------------------------------------------------------------------------------------
export interface KalenderLinks {
  /** https-Adresse (zum Kopieren für Outlook & Co.) */
  https: string;
  /** webcal:// (Apple Kalender, viele Kalender-Apps abonnieren damit direkt) */
  webcal: string;
  /** Google Kalender (Web) mit „Kalender hinzufügen?“ */
  google: string;
}

const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/;

/** Links zu einem Kalender-Token; null ohne gültige Server-Adresse/Token. */
export function kalenderLinks(supabaseUrl: string | null | undefined, token: string | null | undefined): KalenderLinks | null {
  const base = (supabaseUrl ?? '').trim().replace(/\/+$/, '');
  if (!/^https:\/\/[^/\s]+$/.test(base) || !token || !TOKEN_RE.test(token)) return null;
  const https = `${base}/functions/v1/wp-kalender/${token}.ics`;
  const webcal = https.replace(/^https:/, 'webcal:');
  return { https, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` };
}

// --------------------------------------------------------------------------------------------------
// Bezugspersonen
// --------------------------------------------------------------------------------------------------
/** „WB7KQ2M9XD“, „wb-7kq2-m9xd“ → „WB-7KQ2-M9XD“; null, wenn es kein Bezugs-Code ist. */
export function bezugCode(raw: string | null | undefined): string | null {
  const s = (raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = /^WB([A-Z0-9]{4})([A-Z0-9]{4})$/.exec(s);
  return m ? `WB-${m[1]}-${m[2]}` : null;
}

/** Antwort von code_einloesen (gedrosselt, Fehler als Antwort statt Ausnahme) → Ergebnis; unlesbar = Fehler. */
export type CodeErgebnis = { ok: true; rolle: 'eltern' | 'bezug'; familyId: string } | { ok: false; fehler: string; wiederAb: string | null };
export function codeErgebnis(raw: unknown): CodeErgebnis {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  if (r.ok === true && typeof r.family_id === 'string') return { ok: true, rolle: r.rolle === 'bezug' ? 'bezug' : 'eltern', familyId: r.family_id };
  return { ok: false, fehler: typeof r.fehler === 'string' && r.fehler ? r.fehler : 'invalid or expired code', wiederAb: typeof r.wieder_ab === 'string' ? r.wieder_ab : null };
}

/** Text zum Teilen einer Bezugs-Einladung. */
export function bezugTeilText(code: string, name: string, gueltigBis: string, webUrl: string): string {
  return `Hallo ${name}, du kannst unseren Betreuungsplan und die Termine in der App Wechselzeit ansehen (nur lesen). Lade die App, lege ein Konto an und gib diesen Code ein: ${code} (gültig bis ${gueltigBis}).\n${webUrl}#${code}`;
}

export interface BezugPerson {
  user_id: string;
  name: string;
  seit: string;
  eingeladen_von: string;
}
export interface BezugEinladung {
  code: string;
  name: string;
  gueltig_bis: string;
  von: string;
}
export interface BezugListe {
  an: boolean;
  max: number;
  pro: boolean;
  personen: BezugPerson[];
  einladungen: BezugEinladung[];
}

export function bezugListeAus(raw: unknown): BezugListe | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.fehler || !Array.isArray(r.personen) || !Array.isArray(r.einladungen)) return null;
  return { an: r.an === true, max: Number(r.max) || 0, pro: r.pro === true, personen: r.personen as BezugPerson[], einladungen: r.einladungen as BezugEinladung[] };
}

/** Was eine Bezugsperson sieht (bezug_daten). */
export interface BezugDaten {
  name: string;
  seit: string;
  familie: { id: string; name: string };
  eltern: { slot: Slot; name: string; farbe: string; dabei: boolean }[];
  ruht: boolean;
  grund?: 'pro' | 'aus';
  heute?: string;
  kinder: { id: string; name: string; farbe: string | null }[];
  muster: (Omit<PlanPattern, 'family_id' | 'created_by'>)[];
  ausnahmen: (Pick<PlanOverride, 'id' | 'child_id' | 'from_date' | 'to_date' | 'slot' | 'kind' | 'created_at'>)[];
  termine: { id: string; child_id: string | null; title: string; starts_at: string; ends_at: string | null; place: string | null; bring_slot: Slot | null; pickup_slot: Slot | null }[];
}

/** Antwort von bezug_daten() → BezugDaten; null = keine Bezugsperson (oder unlesbar). */
export function bezugDatenAus(raw: unknown): BezugDaten | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.rolle !== 'bezug' || !r.familie || !Array.isArray(r.eltern)) return null;
  return {
    name: String(r.name ?? ''),
    seit: String(r.seit ?? ''),
    familie: r.familie as BezugDaten['familie'],
    eltern: r.eltern as BezugDaten['eltern'],
    ruht: r.ruht !== false,
    grund: r.grund === 'aus' ? 'aus' : r.grund === 'pro' ? 'pro' : undefined,
    heute: typeof r.heute === 'string' ? r.heute : undefined,
    kinder: Array.isArray(r.kinder) ? (r.kinder as BezugDaten['kinder']) : [],
    muster: Array.isArray(r.muster) ? (r.muster as BezugDaten['muster']) : [],
    ausnahmen: Array.isArray(r.ausnahmen) ? (r.ausnahmen as BezugDaten['ausnahmen']) : [],
    termine: Array.isArray(r.termine) ? (r.termine as BezugDaten['termine']) : [],
  };
}

/** Plan-Zeilen für die Plan-Rechnung (lib/plan.ts) aus den Bezugs-Daten. */
export function bezugPlan(d: BezugDaten): { patterns: PlanPattern[]; overrides: PlanOverride[] } {
  return {
    patterns: d.muster.map((m) => ({ ...m, family_id: d.familie.id, created_by: '', handover_time: m.handover_time ?? '18:00' })),
    overrides: d.ausnahmen.map((o) => ({ ...o, family_id: d.familie.id, note: null, source_swap_id: null, created_by: '', deleted_at: null })),
  };
}

/** Bezugs-Daten als (nur lesbare) Familie im Format der App — damit Plan-Rechnung, Kalender und Elternfarben
 *  (parentsOf) unverändert mitlaufen. Eltern bekommen Platzhalter-IDs (die echten Konten sieht eine Bezugsperson nie). */
export function bezugAlsDb(d: BezugDaten): DB {
  const fid = d.familie.id;
  const weg = d.eltern.find((e) => !e.dabei);
  const { patterns, overrides } = bezugPlan(d);
  return {
    family: { id: fid, name: d.familie.name, created_by: '', invite_code: null, invite_expires: null, split_pct_a: 50, absent_name: weg?.name ?? null, created_at: '' },
    members: d.eltern.filter((e) => e.dabei).map((e) => ({ family_id: fid, user_id: `eltern-${e.slot}`, slot: e.slot, display_name: e.name, color: e.farbe, created_at: '' })),
    children: d.kinder.map((k) => ({ id: k.id, family_id: fid, name: k.name, birthdate: null, color: k.farbe, info: {}, updated_at: '', deleted_at: null })),
    patterns,
    overrides,
    swaps: [],
    events: d.termine.map((t) => ({ ...t, family_id: fid, note: null, created_by: '', updated_at: '', deleted_at: null })),
    messages: [],
    reads: [],
    expenses: [],
    logs: [],
  };
}
