// ObjektDex — Zeilen-Typen wie in der Datenbank (ObjektDex/supabase/schema.sql, Vertrag: ObjektDex/SCHEMA.md).
import type { Cadence, Day, DayStatus } from './turnus';
import type { CadenceZeile } from './festeTermine';
import { $t } from '../i18n/index.ts';
import '../i18n/de/od.ts';

export interface OdProperty {
  id: string;
  org_id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  customer_name: string | null;
  customer_contact: string | null;
  contact_person: string | null;
  notes: string | null;
  active: boolean;
  created_at: string;
}

export interface OdService {
  id: string;
  org_id: string;
  property_id: string;
  name: string;
  template_key: string | null;
  cadence: Cadence;
  weekdays: number[];
  month_day: number | null;
  /** „monatlich“ alle n Monate (1, 2, 3, 6, 12) — seit 06.12.2026 */
  month_interval?: number | null;
  start_on: Day;
  end_on: Day | null;
  /**
   * Feste Termine (Abfuhrkalender, seit 23.12.2026): Tage, an denen rausgestellt wird, und an derselben Stelle der Abfuhrtag dazu
   * (gleich lang). Gelesen wird die Leistung dann mit cadence = 'dates' (festeTermine.ts); in der Datenbank steht 'on_demand'.
   */
  due_dates?: Day[] | null;
  due_until?: Day[] | null;
  active: boolean;
  /** Nur Server: Nachfolgerin nach Turnus-Wechsel/Wiederaufnahme — dann nur noch Historie (SCHEMA.md) */
  replaced_by?: string | null;
  sort: number;
  notes: string | null;
  created_at: string;
}

export interface OdOperation {
  id: string;
  property_id: string;
  started_at: string;
  ended_at: string | null;
  lat: number | null;
  lng: number | null;
  gps_accuracy_m: number | null;
  gps_mocked: boolean | null;
  service_ids: string[];
  services: { id: string; name: string; cadence?: Cadence }[];
  photo_count: number;
  notes: string | null;
  performer_name: string | null;
  received_at: string | null;
  distance_m: number | null;
  entry_hash: string | null;
  canceled: boolean;
  cancel_reason: string | null;
  canceled_at: string | null;
}

export interface OdDefect {
  id: string;
  property_id: string;
  operation_id: string | null;
  text: string;
  photo_count: number;
  reporter_name: string | null;
  created_at: string;
  entry_hash: string | null;
  status: 'open' | 'done';
  resolved_at: string | null;
  resolved_name: string | null;
  resolved_note: string | null;
}

export interface OdShareLink {
  id: string;
  property_id: string;
  label: string | null;
  created_at: string;
  revoked_at: string | null;
  last_viewed_at: string | null;
  view_count: number;
}

/** Zeile von today_overview */
export interface OdTodayRow {
  property_id: string;
  name: string;
  due: number;
  done: number;
  overdue: number;
  status: DayStatus;
}

/** Zeile von soll_ist */
export interface OdSollIstRow {
  service_id: string;
  name: string;
  cadence: Cadence;
  active: boolean;
  soll: number | null;
  ist: number;
  last_done: string | null;
}

/** owner = Inhaber · admin = Verwalter (Mitarbeiter + Team-Verwaltung seit 13.11.2026, + Objekte/Leistungen seit 12.12.2026) · worker = Mitarbeiter */
export type OdRole = 'owner' | 'admin' | 'worker';

/** Unbekannte Rollen (künftige Server-Stände) immer wie Mitarbeiter behandeln — nie mehr Rechte zeigen als sicher. */
export const parseRole = (v: unknown): OdRole => (v === 'owner' || v === 'admin' ? v : 'worker');

export interface OdMember {
  membership_id: string;
  /** Nutzer-Kennung (für set_member_role) */
  user_id: string;
  email: string;
  role: OdRole;
  joined_at: string;
}

/** Eingaben beim Anlegen/Ändern */
/**
 * id = vorhandenes Objekt ändern. neu_id = neues Objekt mit im Formular EINMAL festgelegter Kennung: Ging die Antwort des
 * ersten Speicherns verloren, schreibt der zweite Versuch dieselbe Zeile statt ein Doppel (wie WinterDex, 26.11.2026).
 */
export type PropertyInput = Pick<OdProperty, 'name' | 'address' | 'customer_name' | 'customer_contact' | 'contact_person' | 'notes'> & {
  id?: string;
  neu_id?: string;
  /** Adresse geändert → alten Kartenpunkt leeren (die App bestimmt ihn neu; nachweisRegeln.kartenpunktLeeren) */
  kartenpunkt_leeren?: boolean;
};
export type ServiceInput = Pick<OdService, 'property_id' | 'name' | 'cadence' | 'weekdays' | 'month_day' | 'month_interval' | 'start_on' | 'notes'> & {
  id?: string;
  template_key?: string | null;
  /** Feste Termine: nur angeben, wenn sie geändert wurden; null = keine mehr. Ohne Angabe behält der Server seine Liste. */
  due_dates?: Day[] | null;
  due_until?: Day[] | null;
};

/** Web-Ansicht für den Auftraggeber (baut die Landing, Token hinter # landet nie in Server-Protokollen). */
export const SHARE_BASE_URL = 'https://objektdex.dexware.app/nachweis/#';

export const STATUS_LABEL: Record<DayStatus, string> = {
  get overdue() { return $t('od.types.ueberfaellig'); },
  get open() { return $t('od.types.offen'); },
  get done() { return $t('od.types.erledigt'); },
  get none() { return $t('od.types.heuteNichtsFaellig'); },
};
export const STATUS_BADGE: Record<DayStatus, string> = {
  overdue: 'badge red',
  open: 'badge amber',
  done: 'badge green',
  none: 'badge',
};

/** Vorlagen wie in der App (types.ts SERVICE_TEMPLATES): Name in der Sprache der Oberfläche — so wird er gespeichert */
export const SERVICE_TEMPLATES: { key: string; name: string; cadence: CadenceZeile; weekdays: number[]; monthDay?: number }[] = [
  { key: 'stairs', get name() { return $t('od.types.vorlage.stairs'); }, cadence: 'weekly', weekdays: [1] },
  { key: 'bins', get name() { return $t('od.types.vorlage.bins'); }, cadence: 'weekly', weekdays: [2] },
  { key: 'mow', get name() { return $t('od.types.vorlage.mow'); }, cadence: 'biweekly', weekdays: [3] },
  { key: 'hedge', get name() { return $t('od.types.vorlage.hedge'); }, cadence: 'on_demand', weekdays: [] },
  { key: 'leaves', get name() { return $t('od.types.vorlage.leaves'); }, cadence: 'on_demand', weekdays: [] },
  { key: 'sweep', get name() { return $t('od.types.vorlage.sweep'); }, cadence: 'weekly', weekdays: [5] },
  { key: 'patrol', get name() { return $t('od.types.vorlage.patrol'); }, cadence: 'weekly', weekdays: [1, 4] },
  { key: 'lights', get name() { return $t('od.types.vorlage.lights'); }, cadence: 'monthly', weekdays: [], monthDay: 1 },
  { key: 'playground', get name() { return $t('od.types.vorlage.playground'); }, cadence: 'weekly', weekdays: [1] },
  { key: 'meters', get name() { return $t('od.types.vorlage.meters'); }, cadence: 'monthly', weekdays: [], monthDay: 31 },
  { key: 'special', get name() { return $t('od.types.vorlage.special'); }, cadence: 'on_demand', weekdays: [] },
  { key: 'other', get name() { return $t('od.types.vorlage.other'); }, cadence: 'on_demand', weekdays: [] },
];
