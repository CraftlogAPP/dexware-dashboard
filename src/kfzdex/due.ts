// Fristen-Engine — 1:1 aus der KfzDex-App portiert (src/lib/due.ts),
// nur auf die DB-Zeilentypen (snake_case) umgestellt. Durchgefallene Fahrzeuge: wie die App ab 3ff2236 (24.12.2026).

import { addMonthsLocalISO, parseLocalDate } from '../lib/format';
import { UVV_RESULT_LABEL, type Driver, type LetzteUvv, type UvvResult, type Vehicle } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/kd.ts';

/** UVV-Prüffrist nach DGUV Vorschrift 70: mindestens jährlich. */
export const UVV_INTERVAL_MONTHS = 12;

/** Ab so vielen Tagen vor Fälligkeit gilt eine Frist als „bald fällig". */
export const SOON_DAYS = 30;

/** 'befund' = die jüngste UVV-Prüfung ist durchgefallen („nicht bestanden“ oder „Mängel festgestellt“) */
export type DueStatus = 'ok' | 'soon' | 'overdue' | 'missing' | 'befund';

/** Wortlaut je Status — Ampel im Dashboard (badges.tsx) und Excel-Liste (exportLists.ts) aus einer Quelle. */
const DUE_STATUS_LABEL: Record<Exclude<DueStatus, 'befund'>, string> = {
  get ok() { return $t('kd.due.ok'); },
  get soon() { return $t('kd.due.baldFaellig'); },
  get overdue() { return $t('kd.due.ueberfaellig'); },
  get missing() { return $t('kd.due.nieGeprueft'); },
};

export const dueStatusText = (due: DueInfo): string => (due.status === 'befund' ? UVV_RESULT_LABEL[due.befund!.result] : DUE_STATUS_LABEL[due.status]);

/** Rot: überfällig oder bei der letzten UVV-Prüfung durchgefallen. */
export const istRot = (due: DueInfo): boolean => due.status === 'overdue' || due.status === 'befund';

/** „alle 6 Monate“ — das Kontroll-Intervall eines Fahrers */
export const alleMonate = (n: number): string => (n === 1 ? $t('kd.due.jedenMonat') : $t('kd.due.alleMonate', { n, '#': n }));
/** „Kontrolle alle 6 Monate“ (wie die App) */
export const kontrolleAlleMonate = (n: number): string => (n === 1 ? $t('kd.due.kontrolleJedenMonat') : $t('kd.due.kontrolleAlleMonate', { n, '#': n }));

/** Monate addieren, Monatsende gekappt: 31.08. + 6 Monate = 28./29.02. (nicht 03.03.) — wie die App (src/lib/due.ts). */
function addMonths(iso: string, months: number): Date {
  return parseLocalDate(addMonthsLocalISO(iso, months));
}

function daysUntil(due: Date, today: Date): number {
  const ms = due.getTime() - today.getTime();
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

export interface DueInfo {
  status: DueStatus;
  /** Fälligkeitsdatum; undefined bei 'missing' und 'befund'. */
  dueDate?: Date;
  /** Tage bis zur Fälligkeit (negativ = überfällig); undefined bei 'missing' und 'befund'. */
  days?: number;
  /** Nur bei 'befund': Ergebnis und Tag der jüngsten Prüfung. */
  befund?: { result: Exclude<UvvResult, 'bestanden'>; date: string };
}

function dueInfoFrom(
  last: string | null,
  intervalMonths: number,
  today: Date,
): DueInfo {
  if (!last) return { status: 'missing' };
  const dueDate = addMonths(last, intervalMonths);
  const days = daysUntil(dueDate, today);
  const status: DueStatus =
    days < 0 ? 'overdue' : days <= SOON_DAYS ? 'soon' : 'ok';
  return { status, dueDate, days };
}

/** Zählt der Prüftag, am selben Tag die später gespeicherte Prüfung; auf Übertragung wartende gelten als die spätesten. */
export function spaeter(a: LetzteUvv, b: LetzteUvv): boolean {
  const [ta, tb] = [a.date.slice(0, 10), b.date.slice(0, 10)];
  if (ta !== tb) return ta > tb;
  if (!!a.pending !== !!b.pending) return !!a.pending;
  return a.created_at > b.created_at;
}

/** So viel braucht mitLetzterUvv aus uvv_inspection. */
export const UVV_STAND_COLS = 'id, vehicle_id, date, result, created_at';
export type UvvStand = LetzteUvv & { id: string; vehicle_id: string };

/** Trägt an jedem Fahrzeug seine jüngste UVV-Prüfung ein. Braucht ALLE Prüfungen, sonst verschwindet ein älterer Mangel. */
export function mitLetzterUvv(vehicles: Vehicle[], inspections: (LetzteUvv & { vehicle_id: string })[]): Vehicle[] {
  const juengste = new Map<string, LetzteUvv>();
  for (const { vehicle_id, date, result, created_at, pending } of inspections) {
    const i: LetzteUvv = { date, result, created_at, ...(pending ? { pending } : {}) };
    const j = juengste.get(vehicle_id);
    if (!j || spaeter(i, j)) juengste.set(vehicle_id, i);
  }
  return vehicles.map((v) => ({ ...v, uvv_letzte: juengste.get(v.id) }));
}

/**
 * Nächste UVV-Fälligkeit eines Fahrzeugs. Ist die jüngste Prüfung durchgefallen, gibt es keine Frist, das Fahrzeug ist offen.
 * Steht am Fahrzeug eine bestandene Prüfung mit späterem Tag (auch von Hand eingetragen), ist es wieder frei.
 */
export function uvvDue(vehicle: Vehicle, today: Date = new Date()): DueInfo {
  const l = vehicle.uvv_letzte;
  if (l && l.result !== 'bestanden' && !(vehicle.last_uvv && vehicle.last_uvv.slice(0, 10) > l.date.slice(0, 10)))
    return { status: 'befund', befund: { result: l.result, date: l.date.slice(0, 10) } };
  return dueInfoFrom(vehicle.last_uvv, UVV_INTERVAL_MONTHS, today);
}

/** Nächste Führerscheinkontrolle eines Fahrers. */
export function licenseDue(driver: Driver, today: Date = new Date()): DueInfo {
  return dueInfoFrom(driver.last_check, driver.check_interval_months, today);
}

/** Gewicht je Frist-Status für den Fuhrpark-Gesundheitswert (1 = perfekt erfüllt). */
const HEALTH_WEIGHT: Record<DueStatus, number> = {
  ok: 1,
  soon: 0.5,
  missing: 0.15,
  overdue: 0,
  befund: 0,
};

export interface FleetHealth {
  /** 0..1 — gewichteter Anteil erfüllter Pflichten; null wenn nichts zu prüfen ist. */
  score: number | null;
  overdue: number;
  soon: number;
  /** Fahrzeuge, deren jüngste UVV-Prüfung „nicht bestanden“ bzw. „Mängel festgestellt“ ergab. */
  nichtBestanden: number;
  maengel: number;
  /** Noch nie geprüft bzw. kontrolliert. */
  missing: number;
  /** Bewertete Pflichten insgesamt (Fahrzeuge + aktive Fahrer). */
  total: number;
}

export function fleetHealth(
  vehicles: Vehicle[],
  activeDrivers: Driver[],
  today: Date = new Date(),
): FleetHealth {
  const alle: DueInfo[] = [...vehicles.map((v) => uvvDue(v, today)), ...activeDrivers.map((d) => licenseDue(d, today))];
  const total = alle.length;
  const zahl = (s: DueStatus) => alle.filter((d) => d.status === s).length;
  const zahlen = {
    overdue: zahl('overdue'),
    soon: zahl('soon'),
    nichtBestanden: alle.filter((d) => d.befund?.result === 'nicht_bestanden').length,
    maengel: alle.filter((d) => d.befund?.result === 'maengel').length,
    missing: zahl('missing'),
  };
  if (total === 0) return { score: null, ...zahlen, total };
  return { score: alle.reduce((acc, d) => acc + HEALTH_WEIGHT[d.status], 0) / total, ...zahlen, total };
}

/** Rotes, das nicht „überfällig“ heißt: durchgefallen und nie geprüft, z. B. „1 × Mängel festgestellt“. Leer = nichts davon. */
export function offeneTeile(h: FleetHealth): string[] {
  const mal = (n: number, text: string): string[] => (n > 0 ? [`${n}\u00a0×\u00a0${text}`] : []);
  return [...mal(h.nichtBestanden, UVV_RESULT_LABEL.nicht_bestanden), ...mal(h.maengel, UVV_RESULT_LABEL.maengel), ...mal(h.missing, DUE_STATUS_LABEL.missing)];
}
