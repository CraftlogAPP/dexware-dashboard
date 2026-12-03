// Wechselzeit Web — reine Helfer der Web-Ansicht (ohne React, testbar mit Node: tests/wechselzeit-web.test.mjs).
// Namen/Buchstaben der Eltern wie Wechselplan/mobile/src/data/select.ts, Gruppen und Rechte wie die App-Bildschirme
// (RequestsScreen, ExpensesScreen) — die eigentliche Prüfung macht der Server (RPCs), das hier blendet nur passend ein.
import type { Child, DB, Expense, Member, Slot, SwapRequest, WpEvent } from '../types';
import { addDays, daysInMonth, isDay, localDay, makeDay } from './plan';
import { dayOf, MONTHS } from './format';
import { ausgabenLage, type AusgabenLage } from './proGrenzen';

export const DEFAULT_COLOR: Record<Slot, string> = { a: '#2E6E73', b: '#B7802A' };

export interface Parent {
  slot: Slot;
  name: string;
  letter: string;
  color: string;
  userId: string | null;
  isMe: boolean;
  /** in der App dabei (sonst Allein-Modus: nur Name) */
  present: boolean;
}

/** Initialen, die sich unterscheiden („A“/„T“; bei gleichem Anfang zwei Buchstaben) — wie die App. */
export function letters(a: string, b: string): [string, string] {
  const la = (a.trim()[0] ?? 'A').toUpperCase();
  const lb = (b.trim()[0] ?? 'B').toUpperCase();
  if (la !== lb) return [la, lb];
  return [(a.trim().slice(0, 2) || 'A1').replace(/^./, (x) => x.toUpperCase()), (b.trim().slice(0, 2) || 'B2').replace(/^./, (x) => x.toUpperCase())];
}

const HEX = /^#[0-9a-f]{6}$/i;

export function parentsOf(db: DB, userId: string | null): Record<Slot, Parent> {
  const m = (slot: Slot) => db.members.find((x) => x.slot === slot) ?? null;
  const ma = m('a');
  const mb = m('b');
  const absent = db.family.absent_name?.trim() || 'Elternteil 2';
  const nameA = ma?.display_name?.trim() || (ma ? 'Elternteil 1' : absent);
  const nameB = mb?.display_name?.trim() || (mb ? 'Elternteil 2' : absent);
  const [la, lb] = letters(nameA, nameB);
  const make = (slot: Slot, mem: Member | null, name: string, letter: string): Parent => ({
    slot,
    name,
    letter,
    // Farbe nur als echtes #RRGGBB übernehmen (landet in einem style-Attribut)
    color: mem?.color && HEX.test(mem.color) ? mem.color : DEFAULT_COLOR[slot],
    userId: mem?.user_id ?? null,
    isMe: !!mem && mem.user_id === userId,
    present: !!mem,
  });
  return { a: make('a', ma, nameA, la), b: make('b', mb, nameB, lb) };
}

/** Name zu einer Nutzer-ID (nach Konto-Löschen: „Ehemaliges Mitglied“) — wie die App. */
export function nameOf(db: DB, userId: string | null | undefined): string {
  if (!userId) return 'Unbekannt';
  const m = db.members.find((x) => x.user_id === userId);
  if (!m) return 'Ehemaliges Mitglied';
  return m.display_name?.trim() || (m.slot === 'a' ? 'Elternteil 1' : 'Elternteil 2');
}

/** Aktive Kinder, älteste zuerst (wie useChildren der App). */
export function kidsOf(db: DB): Child[] {
  return db.children
    .filter((c) => !c.deleted_at)
    .sort((a, b) => (a.birthdate ?? '9999').localeCompare(b.birthdate ?? '9999') || a.name.localeCompare(b.name, 'de'));
}

export const isAlone = (db: DB) => db.members.length <= 1;

// ------------------------------------------------------------------------------------------------ Anfragen
/** Darf ICH diese Anfrage beantworten? Nur offen und nur, wenn sie vom anderen kommt (Server: swap_answer). */
export const canAnswer = (s: SwapRequest, userId: string) => s.status === 'open' && s.requested_by !== userId;
/** Darf ICH sie zurückziehen? Nur meine eigene, nur offen (Server: swap_withdraw). */
export const canWithdraw = (s: SwapRequest, userId: string) => s.status === 'open' && s.requested_by === userId;

export function swapGroups(swaps: SwapRequest[], userId: string) {
  const newestFirst = [...swaps].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return {
    toMe: newestFirst.filter((s) => canAnswer(s, userId)),
    mine: newestFirst.filter((s) => canWithdraw(s, userId)),
    done: newestFirst.filter((s) => s.status !== 'open'),
  };
}

// ------------------------------------------------------------------------------------------------ Ausgaben
export type ExpenseAction = 'confirm' | 'decline' | 'settle' | 'delete';

/** Welche Knöpfe sieht ICH bei einer Ausgabe? Gleiche Regeln wie expense_decide/expense_delete am Server. */
export function expenseActions(e: Expense, userId: string, mySlot: Slot | null, alone: boolean): ExpenseAction[] {
  if (e.deleted_at) return [];
  const out: ExpenseAction[] = [];
  if (e.status === 'open' && e.created_by !== userId) out.push('confirm', 'decline');
  if (alone ? e.status === 'open' || e.status === 'confirmed' : e.status === 'confirmed' && mySlot === e.paid_by_slot) out.push('settle');
  if (e.status === 'open' && e.created_by === userId) out.push('delete');
  return out;
}

/** Gruppen wie der Ausgaben-Reiter der App. */
export function expenseGroups(list: Expense[], userId: string, alone: boolean): [string, Expense[]][] {
  const live = list.filter((e) => !e.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return alone
    ? [
        ['Offen', live.filter((e) => e.status === 'open' || e.status === 'confirmed')],
        ['Erledigt', live.filter((e) => e.status === 'settled' || e.status === 'declined')],
      ]
    : [
        ['Wartet auf dich', live.filter((e) => e.status === 'open' && e.created_by !== userId)],
        ['Wartet auf den anderen', live.filter((e) => e.status === 'open' && e.created_by === userId)],
        ['Bestätigt, Ausgleich offen', live.filter((e) => e.status === 'confirmed')],
        ['Erledigt', live.filter((e) => e.status === 'settled' || e.status === 'declined')],
      ];
}

/** Bezahlt je Elternteil (ohne abgelehnte/gelöschte), Cent. */
export function paidBy(list: Expense[]): Record<Slot, number> {
  const out: Record<Slot, number> = { a: 0, b: 0 };
  for (const e of list) if (!e.deleted_at && e.status !== 'declined') out[e.paid_by_slot] += e.amount_cents;
  return out;
}

// ------------------------------------------------------------------------------------------------ Familie Pro
/**
 * Pro-Stand für die Anzeige: true = Familie Pro, false = Gratis, null = gerade nicht prüfbar. Gesperrt ist alles, was
 * nicht ausdrücklich true ist — NIE raten. Neue Ausgaben prüft zusätzlich der Server (family_is_pro).
 */
export type ProStand = boolean | null;
export const proOffen = (pro: ProStand) => pro === true;

// ------------------------------------------------------------------------------------------------ Gratis-Ausgaben (Familie Pro neu)
// wie proFeatures() der App (Wechselplan/mobile/src/lib/plans.ts) — ohne Gratis-Ausgaben die bisherige Liste
export const proFeatures = (gratis: number): string[] => [
  'Mehrere Kinder',
  gratis > 0 ? 'Ausgaben ohne Monatsgrenze, mit Belegen und Ausgleich' : 'Ausgaben mit Belegen und Ausgleich',
  'Auszug als PDF (Verlauf, Plan, Nachrichten, Ausgaben)',
  'Fotos in Nachrichten',
];

/** Gratis-Ausgaben dieses Monats (null = mit Pro oder Server erlaubt keine). Wie useAusgabenLage der App. */
export function gratisLage(pro: boolean | null, grenze: number, expenses: Expense[], jetzt: Date = new Date()): AusgabenLage | null {
  return pro === true || grenze <= 0 ? null : ausgabenLage(expenses, grenze, jetzt);
}

/** „Gratis: noch 3 von 5 Ausgaben im Dezember.“ bzw. Grenze erreicht — wie ausgabenZaehlerText der App. */
export function zaehlerText(lage: AusgabenLage | null): string | null {
  if (!lage || lage.grenze <= 0) return null;
  const m = MONTHS[Number(lage.monat.slice(5, 7)) - 1];
  const im = m ? ` im ${m}` : ' in diesem Monat';
  if (lage.rest <= 0) return `Gratis: alle ${lage.grenze} Ausgaben${im} erfasst. Weitere mit Familie Pro.`;
  return `Gratis: noch ${lage.rest} von ${lage.grenze} Ausgaben${im}.`;
}

// ------------------------------------------------------------------------------------------------ Nachrichten
/** Nachrichten des anderen, die ich noch nicht als gelesen markiert habe. */
export function unreadIds(db: DB, userId: string): string[] {
  const mine = new Set(db.reads.filter((r) => r.user_id === userId).map((r) => r.message_id));
  return db.messages.filter((m) => m.sender_id !== userId && !mine.has(m.id)).map((m) => m.id);
}

/** Wann hat der ANDERE die Nachricht gelesen? (Server-Zeit) */
export function readAt(db: DB, messageId: string, senderId: string): string | null {
  return db.reads.find((r) => r.message_id === messageId && r.user_id !== senderId)?.read_at ?? null;
}

// ------------------------------------------------------------------------------------------------ Termine
export function eventsOfChild(events: WpEvent[], childId: string | null): WpEvent[] {
  return events.filter((e) => !e.deleted_at && (!e.child_id || !childId || e.child_id === childId));
}

/** Termine an einem Kalendertag (Ortszeit), nach Beginn sortiert. */
export function eventsOn(events: WpEvent[], day: string): WpEvent[] {
  return events.filter((e) => !e.deleted_at && dayOf(e.starts_at) === day).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

/** Kommende (ab heute) und vergangene Termine. */
export function splitEvents(events: WpEvent[], now: Date = new Date()): { upcoming: WpEvent[]; past: WpEvent[] } {
  const today = localDay(now);
  const live = events.filter((e) => !e.deleted_at);
  return {
    upcoming: live.filter((e) => (dayOf(e.starts_at) ?? '') >= today).sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    past: live.filter((e) => (dayOf(e.starts_at) ?? '') < today).sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
  };
}

// ------------------------------------------------------------------------------------------------ Verlauf
export type LogFilter = 'all' | 'plan' | 'message' | 'expense';
/** Filter des Verlaufs wie HistoryScreen der App. */
export const logMatch = (kind: string, f: LogFilter) =>
  f === 'all' ||
  (f === 'plan' && (kind.startsWith('swap') || kind.startsWith('override') || kind === 'pattern_set')) ||
  (f === 'message' && kind === 'message') ||
  (f === 'expense' && kind.startsWith('expense'));

// ------------------------------------------------------------------------------------------------ Zeiträume
/** Erster und letzter Tag eines Monats. */
export function monthRange(y: number, m: number): { from: string; to: string } {
  return { from: makeDay(y, m, 1), to: makeDay(y, m, daysInMonth(y, m)) };
}

export type ExportPeriod = '30' | '90' | '365' | 'own';

/**
 * Zeitraum für den Auszug wie der Verlauf-Bildschirm der App: 30 Tage, 3 Monate (90 Tage), 12 Monate (365 Tage) bis heute
 * oder eigener Zeitraum. null = ungültig (Bis vor Von, kein echter Tag). Kalendertage in Ortszeit, nie über toISOString.
 */
export function exportRange(period: ExportPeriod, today: string, own?: { from: string; to: string }): { from: string; to: string } | null {
  if (period !== 'own') return { from: addDays(today, -Number(period)), to: today };
  const from = own?.from ?? '';
  const to = own?.to ?? '';
  if (!isDay(from) || !isDay(to) || to < from) return null;
  return { from, to };
}
