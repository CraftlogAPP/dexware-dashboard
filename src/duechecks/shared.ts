// Geteilte Helfer für die intervallbasierten Fälligkeits-Adapter
// (LeiterDex / RegalDex / SpielDex — jeweils „letzte Prüfung + Intervall je Objekt").

import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllOf, fetchLatestWindow, type OrderKey } from '../lib/completeQueries';
import { landVorgabe, landVon, naechsterTag, type RechtTabelle } from '../pruefen/abstand';
import { calendarDaysUntil, planTermin } from '../pruefen/due';
import type { DueItem, DueResult } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Wirft den ersten vorhandenen PostgREST-Fehler → allSettled überspringt die App still. */
export function throwOnError(...errors: ({ message: string } | null)[]): void {
  const err = errors.find((e) => e);
  if (err) throw new Error(err.message);
}

/** Ganze Tabelle vollständig (seitenweise, id als letzter Sortierschlüssel); wirft bei Fehler. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadAll<T = Record<string, any>>(
  sb: SupabaseClient,
  table: string,
  cols: string,
  order: OrderKey[] = [],
): Promise<T[]> {
  const { data, error } = await fetchAllOf<T>(() => sb.from(table).select(cols), order);
  throwOnError(error);
  return data;
}

/**
 * Prüf-Metadaten für die Fälligkeit: alle Prüfungen der Fälligkeits-Arten im Fenster (längster
 * Abstand + Puffer) und je Objekt/Art, die darin fehlt, die jüngste ältere — vollständig, ohne Altlast.
 */
export async function loadDueMeta(
  sb: SupabaseClient,
  unitCol: string,
  unitIds: string[],
  intervalDays: Record<string, number>,
  /** Termin aus dem Prüfplan mitladen (nur HebeDex außerhalb von DE, AT, CH) */
  mitPlan = false,
): Promise<InspMetaRow[]> {
  const types = Object.keys(intervalDays);
  const { data, error } = await fetchLatestWindow<Record<string, unknown>>({
    sb,
    table: 'inspection',
    cols: `id, ${unitCol}, type, started_at, canceled${mitPlan ? ', measurements' : ''}`,
    dateCol: 'started_at',
    unitCol,
    units: unitIds,
    windowDays: Math.max(...Object.values(intervalDays)) + 31,
    types,
    onlyTypes: true,
    canceled: true,
  });
  throwOnError(error);
  return data.map((i) => ({
    unitId: i[unitCol] as string,
    type: i.type as string,
    startedAt: i.started_at as string,
    canceled: i.canceled as boolean,
    ...(mitPlan ? { plan: planTermin(i.measurements) } : {}),
  }));
}

/** Geprüftes Objekt (Leiter/Regal/Spielplatz), optional mit Kontext (z. B. Standortname). */
export interface DueUnit {
  id: string;
  label: string;
  context?: string;
  /** gespeicherte Art, von der der Abstand eines Landes abhängen kann (ToreDex: Antrieb) */
  art?: string | null;
}

/** Schmale Prüf-Metazeile — nur die Spalten für die Fälligkeit. */
export interface InspMetaRow {
  unitId: string;
  type: string;
  startedAt: string;
  canceled: boolean;
  plan?: string;
}

/**
 * Land des Betriebs für den Prüfabstand (pruefen/abstand.ts). Kein Betrieb, kein Land oder die Spalte fehlt noch in der
 * Datenbank → null, dann gilt die Frist der App wie bisher. Andere Fehler überspringen die App still (throwOnError).
 */
export async function ladeLand(sb: SupabaseClient): Promise<string | null> {
  const { data, error } = await sb.from('org').select('land').limit(1).maybeSingle();
  if (error && (error.code === '42703' || error.code === 'PGRST204')) return null;
  throwOnError(error);
  return landVon(data);
}

/** Abstand des Landes je Prüfart und Einheit: nächster Termin oder null (dann die Frist der App in Tagen). */
export type LandTermin = (type: string, last: Date, unit: DueUnit) => Date | null;
export function landTermin(tabelle: RechtTabelle, land: string | null): LandTermin {
  return (type, last, unit) => {
    const v = landVorgabe(tabelle, land, type, unit.art);
    return v ? naechsterTag(last, v) : null;
  };
}

/**
 * Baut die fälligen Punkte: je Objekt und Prüfart überfällig, wenn die jüngste
 * nicht-stornierte Prüfung älter als das Intervall ist (oder nie stattfand).
 * Hat das Land einen eigenen Abstand (`termin`), zählt dessen Kalendertag wie in der App (am Tag selbst „heute fällig“).
 * Sortierung: am längsten überfällig zuerst (nie geprüft ganz oben).
 */
export function buildIntervalDue(
  units: DueUnit[],
  inspections: InspMetaRow[],
  intervalDays: Record<string, number>,
  shortLabels: Record<string, string>,
  route: string,
  termin?: LandTermin,
): DueResult {
  const now = Date.now();
  const lastByKey = new Map<string, string>(); // `${unitId}:${type}` -> jüngstes startedAt
  for (const i of inspections) {
    if (i.canceled) continue;
    const key = `${i.unitId}:${i.type}`;
    if (!lastByKey.has(key)) lastByKey.set(key, i.startedAt);
  }

  const scored: (DueItem & { sort: number })[] = [];
  for (const u of units) {
    for (const type of Object.keys(intervalDays)) {
      const last = lastByKey.get(`${u.id}:${type}`);
      const ageDays = last ? (now - new Date(last).getTime()) / DAY_MS : Infinity;
      const tag = last ? termin?.(type, new Date(last), u) : null;
      const drueber = tag ? -calendarDaysUntil(tag) : ageDays - intervalDays[type];
      if (tag ? drueber >= 0 : drueber > 0) {
        const state = !last ? 'noch nie geprüft' : tag && drueber === 0 ? 'heute fällig' : 'überfällig';
        scored.push({
          id: `${u.id}:${type}`,
          label: u.label,
          sublabel: `${u.context ? `${u.context} — ` : ''}${shortLabels[type]} ${state}`,
          route,
          sort: last ? drueber : Number.MAX_SAFE_INTEGER,
        });
      }
    }
  }
  scored.sort((a, b) => b.sort - a.sort);
  const items = scored.map(({ sort: _sort, ...item }) => item);
  return { count: items.length, items };
}
