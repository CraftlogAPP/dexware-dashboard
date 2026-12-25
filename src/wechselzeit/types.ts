// KOPIE aus Wechselplan/mobile/src/types.ts (Stand 02.12.2026, Wechselplan c9e8429) — bei Schema-Änderungen dort mitziehen.
// Datenmodell (gleich wie supabase/schema.sql). Kalendertage sind Texte „JJJJ-MM-TT“, Zeitpunkte ISO-Zeitstempel.

export type Slot = 'a' | 'b';

export interface Family {
  id: string;
  name: string;
  created_by: string;
  invite_code: string | null;
  invite_expires: string | null;
  split_pct_a: number;
  /** Name des anderen Elternteils, solange er nicht in der App ist (Allein-Modus) */
  absent_name: string | null;
  /** Währung der Ausgaben (ISO); fehlt am Server ohne NACHTRAG-WAEHRUNG und heißt dann Euro. Es wird nie umgerechnet. */
  waehrung?: string | null;
  pro_override?: boolean;
  pro_seen_at?: string | null;
  created_at: string;
}

export interface Member {
  family_id: string;
  user_id: string;
  slot: Slot;
  display_name: string;
  color: string;
  created_at: string;
}

/** Felder der Kind-Mappe (alle frei, alle optional). */
export interface ChildInfo {
  doctor?: string;
  doctor_phone?: string;
  allergies?: string;
  medication?: string;
  clothing_size?: string;
  shoe_size?: string;
  school?: string;
  school_contact?: string;
  insurance?: string;
  notes?: string;
}

export interface Child {
  id: string;
  family_id: string;
  name: string;
  birthdate: string | null;
  color: string | null;
  info: ChildInfo;
  updated_at: string;
  deleted_at: string | null;
}

export interface PlanPattern {
  id: string;
  family_id: string;
  child_id: string | null;
  start_date: string;
  cycle_days: number;
  slots: Slot[];
  handover_time: string; // „18:00“ oder „18:00:00“
  handover_place: string | null;
  valid_until: string | null;
  created_by: string;
  created_at: string;
}

export type OverrideKind = 'holiday' | 'swap' | 'other';

export interface PlanOverride {
  id: string;
  family_id: string;
  child_id: string | null;
  from_date: string;
  to_date: string;
  slot: Slot;
  kind: OverrideKind;
  note: string | null;
  source_swap_id: string | null;
  created_by: string;
  created_at: string;
  deleted_at: string | null;
}

export type SwapKind = 'swap' | 'holiday' | 'pattern';
export type SwapStatus = 'open' | 'accepted' | 'declined' | 'withdrawn';

/** Inhalt einer Ferien-Anfrage (kind = holiday). */
export interface HolidayPayload {
  from_date: string;
  to_date: string;
  slot: Slot;
  note?: string | null;
  override_kind?: 'holiday' | 'other';
}

/** Inhalt eines Muster-Vorschlags (kind = pattern). */
export interface PatternPayload {
  start_date: string;
  cycle_days: number;
  slots: Slot[];
  handover_time?: string;
  handover_place?: string | null;
}

export interface SwapRequest {
  id: string;
  family_id: string;
  child_id: string | null;
  kind: SwapKind;
  dates: string[];
  dates_slot: Slot | null;
  offer_dates: string[];
  payload: Partial<HolidayPayload & PatternPayload>;
  reason: string | null;
  requested_by: string;
  status: SwapStatus;
  answered_by: string | null;
  answered_at: string | null;
  answer_note: string | null;
  created_at: string;
}

export interface WpEvent {
  id: string;
  family_id: string;
  child_id: string | null;
  title: string;
  starts_at: string;
  ends_at: string | null;
  place: string | null;
  bring_slot: Slot | null;
  pickup_slot: Slot | null;
  note: string | null;
  created_by: string;
  updated_at: string;
  deleted_at: string | null;
}

export type Topic = 'handover' | 'health' | 'school' | 'money' | 'other';

export interface Message {
  id: string;
  family_id: string;
  sender_id: string;
  topic: Topic | null;
  body: string;
  photos: string[];
  created_at: string;
}

export interface MessageRead {
  message_id: string;
  user_id: string;
  read_at: string;
}

export type ExpenseStatus = 'open' | 'confirmed' | 'declined' | 'settled';

export interface Expense {
  id: string;
  family_id: string;
  child_id: string | null;
  title: string;
  amount_cents: number;
  paid_by_slot: Slot;
  split_pct_a: number;
  receipt: string | null;
  status: ExpenseStatus;
  decided_by: string | null;
  decided_at: string | null;
  decline_reason: string | null;
  created_by: string;
  created_at: string;
  deleted_at: string | null;
}

export interface LogEntry {
  id: string;
  family_id: string;
  actor_id: string | null;
  kind: string;
  ref_id: string | null;
  at: string;
  data: Record<string, unknown>;
  seq?: number;
}

/** Alles, was zu einer Familie gehört — Server-Stand bzw. lokale Demo. */
export interface DB {
  family: Family;
  members: Member[];
  children: Child[];
  patterns: PlanPattern[];
  overrides: PlanOverride[];
  swaps: SwapRequest[];
  events: WpEvent[];
  messages: Message[];
  reads: MessageRead[];
  expenses: Expense[];
  logs: LogEntry[];
}
