// Geteilte Helfer für die intervallbasierten Fälligkeits-Adapter
// (LeiterDex / RegalDex / SpielDex — jeweils „letzte Prüfung + Intervall je Objekt").

import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllOf, fetchLatestWindow, type OrderKey } from '../lib/completeQueries';
import { dueFkOf, type PruefConfig } from '../pruefen/config';
import { markiereOhneEintrag, teileOhneEintrag } from '../pruefen/ohneEintrag';
import { mangelSchild } from '../pruefen/ortsStand';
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
): Promise<InspMetaRow[]> {
  const types = Object.keys(intervalDays);
  const { data, error } = await fetchLatestWindow<Record<string, unknown>>({
    sb,
    table: 'inspection',
    cols: `id, ${unitCol}, type, started_at, canceled`,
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
    id: i.id as string,
    unitId: i[unitCol] as string,
    type: i.type as string,
    startedAt: i.started_at as string,
    canceled: i.canceled as boolean,
  }));
}

/** Geprüftes Objekt (Leiter/Regal/Spielplatz), optional mit Kontext (z. B. Standortname). */
export interface DueUnit {
  id: string;
  label: string;
  context?: string;
}

/** Schmale Prüf-Metazeile — nur die Spalten für die Fälligkeit. */
export interface InspMetaRow {
  id: string;
  unitId: string;
  type: string;
  startedAt: string;
  canceled: boolean;
}

/** So viele Kennungen je Abfrage (sonst wird die Adresse zu lang). */
const HAEPPCHEN = 100;

/** Warum ein Teil neu zu prüfen ist, obwohl die Frist noch läuft. */
export interface NeuGrund {
  teil: DueUnit;
  art: 'neu' | 'neues-geruest';
  grund: string;
}

/**
 * Teile, die neu zu prüfen sind, obwohl die Frist noch läuft: Bei der letzten Prüfung stand ein Punkt auf „Mangel“, erfasst wurde
 * er nie (pruefen/ohneEintrag.ts). Die Übersicht der App nennt sie unter „Neu zu prüfen“, auf der Startseite stand bis 24.12.2026
 * trotzdem „Nichts fällig“. Checklisten werden nur für die jüngste gültige Prüfung je Teil und Art geladen, ältere sind überholt.
 */
export async function neuZuPruefen(
  sb: SupabaseClient,
  cfg: PruefConfig,
  units: readonly DueUnit[],
  meta: readonly InspMetaRow[],
): Promise<NeuGrund[]> {
  const juengste = new Map<string, InspMetaRow>();
  for (const i of meta) {
    const key = `${i.unitId}:${i.type}`;
    const da = juengste.get(key);
    if (!i.canceled && (!da || Date.parse(i.startedAt) > Date.parse(da.startedAt))) juengste.set(key, i);
  }
  const zeilen = [...juengste.values()];
  const checklisten = new Map<string, unknown>();
  for (let i = 0; i < zeilen.length; i += HAEPPCHEN) {
    const { data, error } = await sb.from('inspection').select('id, checklist').in('id', zeilen.slice(i, i + HAEPPCHEN).map((z) => z.id));
    throwOnError(error);
    for (const z of (data ?? []) as { id: string; checklist: unknown }[]) checklisten.set(z.id, z.checklist);
  }
  const fk = dueFkOf(cfg);
  const markiert = await markiereOhneEintrag(
    sb,
    cfg,
    zeilen.map((z) => ({ id: z.id, type: z.type, started_at: z.startedAt, canceled: false, [fk]: z.unitId, checklist: checklisten.get(z.id) })),
  );
  const teile = teileOhneEintrag(cfg, markiert);
  return units
    .filter((u) => teile.has(u.id))
    .map((teil) => ({ teil, art: 'neu', grund: mangelSchild(cfg, 'offen') }));
}

/**
 * Neu zu prüfende Teile stehen vor den Fristen, je Teil eine Zeile. Ist auch die gründliche Prüfung fällig, erledigt eine Prüfung
 * beides: dann heißt die Zeile „Mangel offen, Sachkundigen-Prüfung überfällig“. Eine fällige Sichtkontrolle bleibt für sich stehen,
 * sie hebt den Mangel nicht auf.
 */
export function mitNeuZuPruefen(neu: readonly NeuGrund[], fristen: DueResult, gruendlich: string, route: string): DueResult {
  const jeTeil = new Map<string, NeuGrund[]>();
  for (const n of neu) jeTeil.set(n.teil.id, [...(jeTeil.get(n.teil.id) ?? []), n]);
  const erledigt = new Set<string>();
  const faellig: DueItem[] = [];
  const nurNeu: DueItem[] = [];
  for (const [id, gruende] of jeTeil) {
    const { teil, art } = gruende[0];
    const ort = teil.context ? `${teil.context} — ` : '';
    const frist = fristen.items.find((f) => f.id === `${id}:${gruendlich}`);
    if (frist) erledigt.add(frist.id);
    const was = frist ? frist.sublabel?.slice(ort.length) : art === 'neu' ? 'neu zu prüfen' : 'noch zu prüfen';
    const warum = gruende.map((g, i) => (i === 0 ? g.grund : g.grund[0].toLowerCase() + g.grund.slice(1)));
    (frist ? faellig : nurNeu).push({ id: `${id}:${art}`, label: teil.label, sublabel: `${ort}${[...warum, was].join(', ')}`, route });
  }
  const items = [...faellig, ...nurNeu, ...fristen.items.filter((f) => !erledigt.has(f.id))];
  return { count: items.length, items };
}

/**
 * Baut die fälligen Punkte: je Objekt und Prüfart überfällig, wenn die jüngste
 * nicht-stornierte Prüfung älter als das Intervall ist (oder nie stattfand).
 * Sortierung: am längsten überfällig zuerst (nie geprüft ganz oben).
 */
export function buildIntervalDue(
  units: DueUnit[],
  inspections: InspMetaRow[],
  intervalDays: Record<string, number>,
  shortLabels: Record<string, string>,
  route: string,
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
      if (ageDays > intervalDays[type]) {
        const state = last ? 'überfällig' : 'noch nie geprüft';
        scored.push({
          id: `${u.id}:${type}`,
          label: u.label,
          sublabel: `${u.context ? `${u.context} — ` : ''}${shortLabels[type]} ${state}`,
          route,
          sort: last ? ageDays - intervalDays[type] : Number.MAX_SAFE_INTEGER,
        });
      }
    }
  }
  scored.sort((a, b) => b.sort - a.sort);
  const items = scored.map(({ sort: _sort, ...item }) => item);
  return { count: items.length, items };
}
