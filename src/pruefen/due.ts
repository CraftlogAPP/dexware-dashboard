// Fälligkeit je Einheit — gleiche Regeln wie die Apps (mobile/src/lib/due.ts): letzte gültige Prüfung der
// Fälligkeits-Art + Frist, gerechnet in LOKALEN Kalendertagen (nie über toISOString — Zeitzone/Sommerzeit).
// Eine Einheit mit offenem Sperr-Mangel gilt als „gesperrt“, egal wie frisch die Prüfung ist.

const DAY_MS = 86_400_000;

/** Ab so vielen Tagen Restlaufzeit gilt eine Prüfung als „bald fällig“. */
export const DUE_SOON_DAYS = 30;

export type DueState = 'never' | 'overdue' | 'soon' | 'ok';
export type UnitState = DueState | 'blocked';

export interface DueInfo {
  state: DueState;
  dueAt: Date | null;
  /** Ganze Kalendertage bis zur Fälligkeit (0/negativ = fällig/überfällig); null = noch nie geprüft. */
  daysLeft: number | null;
}

/** Fälligkeitstag als lokaler Kalendertag. Volle Jahre laufen über den Kalender (05.11. → 05.11., 29.02. → 28.02.). */
function dueDay(fromIso: string, days: number): Date {
  const f = new Date(fromIso);
  if (days % 365 === 0) {
    const t = new Date(f.getFullYear() + days / 365, f.getMonth(), 1);
    t.setDate(Math.min(f.getDate(), new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
    return t;
  }
  return new Date(f.getFullYear(), f.getMonth(), f.getDate() + days);
}

/** Ganze Kalendertage von heute bis zum Tag (0 = heute, negativ = vorbei). */
export function calendarDaysUntil(day: Date): number {
  const n = new Date();
  const today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  return Math.round((d.getTime() - today.getTime()) / DAY_MS);
}

/**
 * Eigene Frist-Regel: Fälligkeitstag nach einer Prüfung am Tag `last` (HebeDex: Monate, in Österreich mit Jahresgrenze;
 * andere Länder: Abstand des Landes, abstand.ts → fristRegel). `row` = Stammdaten der Einheit, null = feste Frist in Tagen.
 */
export type DueDateFn = (last: Date, row?: Record<string, unknown>) => Date | null;

/**
 * „Bald fällig“ ab so vielen Tagen Rest: höchstens die halbe Frist, sonst stünde ein Betrieb mit kurzen Abständen immer auf
 * „bald fällig“ (7 Tage → ab 3 Tagen, wie vorlaufTage in der GerüstDex-App). Ab zwei Monaten bleibt es bei `soonDays`.
 */
export function vorlauf(last: Date, dueAt: Date, soonDays: number): number {
  const t = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.min(soonDays, Math.max(0, Math.floor((t(dueAt) - t(last)) / DAY_MS / 2)));
}

export function dueInfo(
  lastAt: string | undefined,
  intervalDays: number,
  soonDays: number = DUE_SOON_DAYS,
  custom?: DueDateFn,
  row?: Record<string, unknown>,
): DueInfo {
  if (!lastAt) return { state: 'never', dueAt: null, daysLeft: null };
  const days = Number.isFinite(intervalDays) && intervalDays > 0 ? intervalDays : 365;
  const eigen = custom?.(new Date(lastAt), row);
  const dueAt = eigen ?? dueDay(lastAt, days);
  const daysLeft = calendarDaysUntil(dueAt);
  const soon = eigen ? vorlauf(new Date(lastAt), eigen, soonDays) : soonDays;
  const state: DueState = daysLeft <= 0 ? 'overdue' : daysLeft <= soon ? 'soon' : 'ok';
  return { state, dueAt, daysLeft };
}

export function fmtDay(d: Date): string {
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export interface InspMeta {
  /** Kennung der Prüfung; fehlt nur in einem gemerkten Stand von vor dem 24.12.2026 */
  id?: string;
  unitId: string;
  type: string;
  startedAt: string;
  canceled: boolean;
  /** Ein Punkt stand auf „Mangel“, erfasst wurde er nie (ohneEintrag.ts) */
  ohneEintrag?: true;
  /** Termin der nächsten Prüfung laut Prüfplan (JJJJ-MM-TT), nur HebeDex in Großbritannien → planTermin */
  plan?: string;
}

/** Dieser Termin liegt bei den Messwerten der Prüfung (App: types.ts → PLAN_TERMIN) und geht der Frist vor. */
export const PLAN_TERMIN = 'bericht.naechste';

/** Termin aus dem Prüfplan einer Prüfung oder undefined (keiner eingetragen oder kein gültiges Datum) */
export function planTermin(measurements: unknown): string | undefined {
  const v = measurements && typeof measurements === 'object' ? (measurements as Record<string, unknown>)[PLAN_TERMIN] : undefined;
  return typeof v === 'string' && planTag(v) ? v : undefined;
}

/** „2027-03-31“ → Mittag dieses Tages in Ortszeit; kein gültiges Datum → null */
export function planTag(tag: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tag);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], 12);
  return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

/** Stammdaten-Zeile samt Termin aus dem Prüfplan für die Frist-Regel; ohne Termin unverändert */
export const zeileMitPlan = (row: Record<string, unknown> | undefined, plan: string | undefined): Record<string, unknown> | undefined =>
  plan ? { ...row, [PLAN_TERMIN]: plan } : row;

/** Termin aus dem Prüfplan je Einheit — nur, wenn er in der jüngsten gültigen Prüfung dieser Art steht. */
export function planByUnit(meta: InspMeta[], kind: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!meta.some((i) => i.plan)) return map;
  const last = lastDueByUnit(meta, kind);
  for (const i of meta) if (i.plan && !i.canceled && i.type === kind && last.get(i.unitId) === i.startedAt) map.set(i.unitId, i.plan);
  return map;
}

/**
 * Jüngste gültige (nicht stornierte) Prüfung der Fälligkeits-Art je Einheit (im Orts-Modus je Ort).
 * @param dueKind eine Prüfart oder mehrere, die dieselbe Frist erfüllen (SpielDex: operativ + Hauptinspektion)
 */
export function lastDueByUnit(meta: InspMeta[], dueKind: string | readonly string[]): Map<string, string> {
  const map = new Map<string, string>();
  const kinds = typeof dueKind === 'string' ? [dueKind] : dueKind;
  for (const i of meta) {
    if (i.canceled || !kinds.includes(i.type)) continue;
    const prev = map.get(i.unitId);
    if (!prev || i.startedAt > prev) map.set(i.unitId, i.startedAt);
  }
  return map;
}

/**
 * Einheiten, die erst NACH der letzten Prüfung ihres Orts angelegt wurden, und ihre Orte (GerüstDex, cfg.neuSeit) — Regel der App
 * (mobile/src/lib/due.ts → neuSeitFachpruefung). Verglichen wird der Kalendertag: am selben Tag angelegt = dabei gewesen.
 * Ohne Prüfung ist nichts „neu“, dann steht ohnehin „fällig“. Fristen bleiben.
 */
export function neuSeitPruefung(
  einheiten: readonly { id: string; siteId: string; retired: boolean; createdAt?: string | null }[],
  letzte: ReadonlyMap<string, string>,
): { einheiten: Set<string>; orte: Set<string> } {
  const tag = (iso: string) => new Date(iso).setHours(0, 0, 0, 0);
  const neu = einheiten.filter((e) => !e.retired && !!e.createdAt && letzte.has(e.siteId) && tag(e.createdAt) > tag(letzte.get(e.siteId)!));
  return { einheiten: new Set(neu.map((e) => e.id)), orte: new Set(neu.map((e) => e.siteId)) };
}

export function unitState(info: DueInfo, blocked: boolean): UnitState {
  return blocked ? 'blocked' : info.state;
}

/** Reihenfolge in Listen: Dringendes zuerst. */
export const STATE_ORDER: Record<UnitState, number> = { blocked: 0, overdue: 1, never: 2, soon: 3, ok: 4 };

/** Eine Zeile für Listen: „bis wann gilt die Prüfung / wann muss ich wieder?“ */
export function dueLine(info: DueInfo, kindShort: string): string {
  if (info.state === 'never') return `Noch nie geprüft (${kindShort}) — jetzt fällig`;
  const day = fmtDay(info.dueAt!);
  if (info.state === 'overdue') {
    const days = Math.abs(info.daysLeft ?? 0);
    return days === 0 ? `Heute fällig (${day})` : `Überfällig seit ${days} ${days === 1 ? 'Tag' : 'Tagen'} (${day})`;
  }
  if (info.state === 'soon') return `Fällig in ${info.daysLeft} ${info.daysLeft === 1 ? 'Tag' : 'Tagen'} (${day})`;
  return `Geprüft bis ${day}`;
}

/**
 * Serienprüfung: nächste fällige Einheit (überfällig vor nie geprüft vor bald fällig) — ohne die gerade geprüfte
 * und ohne gesperrte. null = nichts mehr fällig.
 */
export function nextDueAfter<T extends { id: string; retired: boolean; row?: Record<string, unknown> }>(
  units: T[],
  last: Map<string, string>,
  intervalDays: number,
  excludeIds: Set<string>,
  blocked: Set<string>,
  custom?: DueDateFn,
): { next: T; count: number } | null {
  const due = units
    .filter((u) => !excludeIds.has(u.id) && !u.retired && !blocked.has(u.id))
    .map((u) => ({ u, info: dueInfo(last.get(u.id), intervalDays, DUE_SOON_DAYS, custom, u.row) }))
    .filter((e) => e.info.state !== 'ok')
    .sort((a, b) => STATE_ORDER[a.info.state] - STATE_ORDER[b.info.state]);
  return due.length ? { next: due[0].u, count: due.length } : null;
}
