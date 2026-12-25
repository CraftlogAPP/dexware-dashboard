// Wechselzeit — Server-Zugriff der Web-Ansicht. GENAU die Wege der App (Wechselplan/mobile/src/data/cloud.ts):
// Familie über member laden, alle Tabellen der Familie lesen (RLS: nur Mitglieder), Antworten nur über die RPCs
// swap_answer / swap_withdraw / expense_decide / expense_delete, Nachrichten und Lesebestätigungen per insert (Zeit und
// Absender setzt der Server, Nachrichten sind dort unveränderbar), Ausgaben per insert (Server prüft Familie Pro).
// Fotos nur ansehen (signierte Links aus dem privaten Bucket „wp“).
// Familie Pro neu (02.12.2026, Server-Nachtrag NACHTRAG-PRO-NEU-2026-12-02): pro_grenzen (Gratis-Ausgaben je Monat) und
// bezug_daten (Bezugsperson: nur Plan + Termine lesen). Fehlt der Nachtrag am Server, verhält sich alles wie vorher
// (keine Gratis-Ausgaben, Konto ohne Familie = „Noch keine Familie“). Kalender-Links verwaltet nur die App.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Child, DB, Expense, Family, LogEntry, Member, Message, MessageRead, PlanOverride, PlanPattern, Slot, SwapRequest, Topic, WpEvent } from './types';
import { bezugAlsDb, bezugDatenAus, grenzenAus, type BezugDaten, type Grenzen } from './lib/proGrenzen';
import { hoechstBetrag, setzeWaehrung } from './lib/format';

export const BUCKET = 'wp';
// member.push_token ist für Clients gesperrt → Spalten immer ausdrücklich nennen (wie die App)
const MEMBER_COLS = 'family_id, user_id, slot, display_name, color, created_at';
const FAMILY_COLS = 'id, name, created_by, invite_code, invite_expires, split_pct_a, absent_name, pro_override, pro_seen_at, created_at';
const PAGE = 500;

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Alle Seiten lesen (Supabase liefert höchstens 1.000 Zeilen je Abfrage), feste Sortierung. */
async function readAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 50000; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

const sortAt = <T extends { created_at: string; id: string }>(a: T, b: T) =>
  a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1;

// Die Spalte family.waehrung kommt erst mit NACHTRAG-WAEHRUNG-2026-12-23: Fehlt sie, bis zum Neuladen der Seite ohne sie
let ohneWaehrung = false;
async function familieLesen(sb: SupabaseClient, fid: string): Promise<Family | null> {
  const lesen = (spalten: string) => sb.from('family').select(spalten).eq('id', fid).maybeSingle();
  let { data, error } = await lesen(ohneWaehrung ? FAMILY_COLS : `${FAMILY_COLS}, waehrung`);
  if (error && !ohneWaehrung && (/^(42703|PGRST204)$/.test(error.code ?? '') || /waehrung/.test(error.message))) {
    ohneWaehrung = true;
    ({ data, error } = await lesen(FAMILY_COLS));
  }
  if (error) throw new Error(error.message);
  return data as Family | null;
}

/** Familie des angemeldeten Kontos; null = (noch) in keiner Familie. */
export async function loadFamily(sb: SupabaseClient, userId: string): Promise<DB | null> {
  const { data: mem, error: mErr } = await sb.from('member').select('family_id').eq('user_id', userId).limit(1).maybeSingle();
  if (mErr) throw new Error(mErr.message);
  const fid = (mem as { family_id: string } | null)?.family_id;
  if (!fid) return null;
  const fam = await familieLesen(sb, fid);
  if (!fam) return null;
  const by = <T,>(table: string, cols = '*') =>
    readAll<T>((f, t) => sb.from(table).select(cols).eq('family_id', fid).order('id').range(f, t) as unknown as Page<T>);
  const [members, children, patterns, overrides, swaps, events, messages, expenses, logs] = await Promise.all([
    by<Member>('member', MEMBER_COLS),
    by<Child>('child'),
    by<PlanPattern>('plan_pattern'),
    by<PlanOverride>('plan_override'),
    by<SwapRequest>('swap_request'),
    readAll<WpEvent>((f, t) => sb.from('event').select('*').eq('family_id', fid).is('deleted_at', null).order('id').range(f, t) as unknown as Page<WpEvent>),
    by<Message>('message'),
    by<Expense>('expense'),
    by<LogEntry>('log'),
  ]);
  // Lesebestätigungen: RLS lässt nur die der eigenen Familie (und nur sichtbarer Nachrichten) durch
  const reads = await readAll<MessageRead>(
    (f, t) => sb.from('message_read').select('message_id, user_id, read_at').order('message_id').order('user_id').range(f, t) as unknown as Page<MessageRead>,
  );
  setzeWaehrung(fam.waehrung);
  return {
    family: fam,
    members,
    children,
    patterns,
    overrides,
    swaps: swaps.sort(sortAt),
    events,
    messages: messages.map((m) => ({ ...m, photos: m.photos ?? [] })).sort(sortAt),
    reads,
    expenses: expenses.sort(sortAt),
    logs: logs.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : (a.seq ?? 0) - (b.seq ?? 0))),
  };
}

/**
 * Familie Pro vom Server (prüft beide Eltern bei RevenueCat und frischt dabei den Stand auf, den der Server für Ausgaben
 * und Fotos nutzt). true/false — null = gerade unbekannt (RevenueCat nicht erreichbar): dann nichts freischalten.
 */
export async function familyPro(sb: SupabaseClient): Promise<boolean | null> {
  try {
    const { data, error } = await sb.rpc('family_pro_active');
    if (error || data === null || data === undefined) return null;
    return data === true;
  } catch {
    return null;
  }
}

/**
 * Schalter vom Server (pro_grenzen): Gratis-Ausgaben je Kalendermonat usw. null = unbekannt oder Server ohne Nachtrag →
 * die Seiten verhalten sich wie vorher (GRENZEN_AUS: jede neue Ausgabe braucht Familie Pro).
 */
export async function proGrenzen(sb: SupabaseClient): Promise<Grenzen | null> {
  try {
    const { data, error } = await sb.rpc('pro_grenzen');
    if (error) return null;
    return grenzenAus(data);
  } catch {
    return null;
  }
}

/**
 * Bezugsperson (Lesezugang, keine member-Zeile)? Dann ihre Daten (nur Plan + Termine ohne Notiz) und eine nur lesbare
 * Familie im Format der App (bezugAlsDb). null = keine Bezugsperson ODER Server ohne Nachtrag (Funktion fehlt) — dann
 * zeigt der Bereich wie bisher „Noch keine Familie“. Jeder andere Fehler wird geworfen: Eine Störung ist kein „keine Familie“. Meldet der Server „ruht, Pro“ (gespeicherter Stand alt), wird wie
 * in der App einmal nachgefragt (bezug_pro_pruefen) und bei Erfolg neu geladen.
 */
export async function loadBezug(sb: SupabaseClient): Promise<{ daten: BezugDaten; db: DB } | null> {
  const holen = async (): Promise<BezugDaten | null> => {
    const { data, error } = await sb.rpc('bezug_daten');
    if (!error) return bezugDatenAus(data);
    if (/PGRST202|42883|could not find the function|does not exist/i.test(`${error.code ?? ''} ${error.message}`)) return null;
    throw new Error(error.message);
  };
  let d = await holen();
  if (d?.ruht && d.grund === 'pro') {
    try {
      const { data } = await sb.rpc('bezug_pro_pruefen');
      if (data === true) d = (await holen()) ?? d;
    } catch {
      /* RevenueCat/Netz hängt: dann eben „ruht“ */
    }
  }
  return d ? { daten: d, db: bezugAlsDb(d) } : null;
}

/** Was der Bereich zeigt: Elternteil (member) wie bisher; sonst — nur mit Server-Nachtrag — vielleicht Bezugsperson.
 *  null = Konto ohne Familie (Seite „Noch keine Familie“, wie vor dem Nachtrag). */
export async function loadBereich(sb: SupabaseClient, userId: string): Promise<{ db: DB; bezug: BezugDaten | null } | null> {
  const db = await loadFamily(sb, userId);
  if (db) return { db, bezug: null };
  const b = await loadBezug(sb);
  return b ? { db: b.db, bezug: b.daten } : null;
}

async function rpc<T>(sb: SupabaseClient, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

const isDuplicate = (e: { code?: string } | null) => e?.code === '23505';

export const newId = (): string => crypto.randomUUID();

/** Kennung einer Eingabe, bis sie gespeichert ist. Kommt nur die Antwort nicht an, hat der zweite Versuch mit demselben
 *  Inhalt dieselbe Kennung: Der Server nimmt ihn nicht doppelt auf (23505 = schon da). Anderer Inhalt = neue Kennung. */
export type Merker = { current: { inhalt: string; id: string } | null };
export function kennungFuer(merker: Merker, inhalt: unknown): string {
  const text = JSON.stringify(inhalt);
  if (merker.current?.inhalt !== text) merker.current = { inhalt: text, id: newId() };
  return merker.current!.id;
}

/** Nachricht (nur Text) senden — Zeitstempel und Absender setzt der Server; danach nicht mehr änderbar. */
export async function sendMessage(sb: SupabaseClient, familyId: string, body: string, topic: Topic | null, id: string = newId()): Promise<void> {
  const text = body.trim();
  if (!text) throw new Error('message empty');
  if (text.length > 4000) throw new Error('Die Nachricht ist zu lang (höchstens 4.000 Zeichen).');
  const { error } = await sb.from('message').insert({ id, family_id: familyId, topic, body: text, photos: [] });
  if (error && !isDuplicate(error)) throw new Error(error.message);
}

/** Nachrichten des anderen als gelesen markieren (je eine Zeile; schon vorhanden = in Ordnung). */
export async function markRead(sb: SupabaseClient, userId: string, ids: string[]): Promise<void> {
  for (const id of ids) {
    const { error } = await sb.from('message_read').insert({ message_id: id, user_id: userId });
    if (error && !isDuplicate(error)) throw new Error(error.message);
  }
}

export const answerSwap = (sb: SupabaseClient, id: string, accept: boolean, note: string) =>
  rpc<void>(sb, 'swap_answer', { p_id: id, p_accept: accept, p_note: note.trim() || null });

export const withdrawSwap = (sb: SupabaseClient, id: string) => rpc<void>(sb, 'swap_withdraw', { p_id: id });

export const decideExpense = (sb: SupabaseClient, id: string, decision: 'confirm' | 'decline' | 'settle', reason = '') =>
  rpc<void>(sb, 'expense_decide', { p_id: id, p_decision: decision, p_reason: reason.trim() || null });

export const deleteExpense = (sb: SupabaseClient, id: string) => rpc<void>(sb, 'expense_delete', { p_id: id });

/** Ausgabe eintragen (ohne Beleg — Belegfotos bleiben in der App). Der Server prüft Familie Pro bzw. die Gratis-Grenze
 *  je Kalendermonat und setzt Status/Zeit. */
export async function addExpense(
  sb: SupabaseClient,
  familyId: string,
  p: { childId: string | null; title: string; amountCents: number; paidBy: Slot; splitPctA: number },
  id: string = newId(),
): Promise<void> {
  const title = p.title.trim().slice(0, 120);
  if (!title) throw new Error('title missing');
  if (!(p.amountCents > 0 && p.amountCents <= hoechstBetrag())) throw new Error('bad amount');
  const { error } = await sb.from('expense').insert({
    id,
    family_id: familyId,
    child_id: p.childId,
    title,
    amount_cents: Math.round(p.amountCents),
    paid_by_slot: p.paidBy,
    split_pct_a: Math.max(0, Math.min(100, Math.round(p.splitPctA))),
    receipt: null,
  });
  if (error && !isDuplicate(error)) throw new Error(error.message);
}

/** Signierte Links (1 Stunde) für Fotos/Belege aus dem privaten Bucket — nur Pfade der eigenen Familie sind lesbar. */
export async function signedUrls(sb: SupabaseClient, paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const list = [...new Set(paths.filter((p) => typeof p === 'string' && p && !p.startsWith('file:')))];
  for (let i = 0; i < list.length; i += 100) {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(list.slice(i, i + 100), 3600);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) if (r.signedUrl && r.path) out[r.path] = r.signedUrl;
  }
  return out;
}

// dieselben Tabellen wie die App (Lesebestätigungen kommen mit dem nächsten Neuladen bzw. alle 60 s)
const RT_TABLES = ['message', 'swap_request', 'expense', 'plan_pattern', 'plan_override', 'event', 'child', 'member'];

/** Realtime wie die App: jede Änderung in der Familie → kurz danach still neu laden (gebündelt). */
export function subscribeFamily(sb: SupabaseClient, familyId: string, onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ch = sb.channel(`wz-web-${familyId}`);
  for (const table of RT_TABLES) {
    ch = ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `family_id=eq.${familyId}` }, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        onChange();
      }, 700);
    });
  }
  ch.subscribe();
  return () => {
    if (timer) clearTimeout(timer);
    void sb.removeChannel(ch);
  };
}
