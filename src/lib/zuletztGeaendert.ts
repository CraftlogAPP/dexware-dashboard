// „Zuletzt geändert vor X Min.“ in den Bearbeiten-Dialogen von TourDex, CraftDex und DokuDex (A4, Entscheid 01.12.2026:
// Hinweis statt Feld-Zusammenführung). Hintergrund: Beim Abgleich gewinnt in TourDex die in der App geänderte Fahrt
// ganz (services/sync.ts), in CraftDex/DokuDex der zuletzt gespeicherte Datensatz ganz. Bearbeiten App und Büro
// denselben Eintrag gleichzeitig, geht eine Seite verloren. Darum: beim Öffnen den Stand zeigen, wenn er frisch ist,
// und beim Speichern nachfragen, wenn sich der Eintrag inzwischen geändert hat. Getestet in tests/zuletzt-geaendert.test.mjs.
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Wo der Stand (updated_at) eines Eintrags steht */
export interface StandOrt {
  tabelle: string;
  filter: Record<string, string>;
}

/** Frisch = in der letzten Stunde geändert — dann kann gerade jemand in der App daran sein */
export const FRISCH_MINUTEN = 60;

/** updated_at des Eintrags (null = nicht lesbar; der Hinweis ist Komfort, kein Hindernis) */
export async function standLesen(sb: SupabaseClient, ort: StandOrt): Promise<string | null> {
  let q = sb.from(ort.tabelle).select('updated_at');
  for (const [k, v] of Object.entries(ort.filter)) q = q.eq(k, v);
  const { data, error } = await q.maybeSingle();
  if (error || !data) return null;
  return ((data as { updated_at?: string | null }).updated_at ?? null) || null;
}

/** „gerade eben“, „vor 4 Min.“, „vor 2 Std.“, sonst Datum */
export function vorText(iso: string, jetzt: number = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const min = Math.max(0, Math.floor((jetzt - t) / 60000));
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.floor(min / 60);
  if (std < 24) return `vor ${std} Std.`;
  return `am ${new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
}

export function istFrisch(iso: string | null | undefined, jetzt: number = Date.now()): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && jetzt - t < FRISCH_MINUTEN * 60000;
}

/**
 * Hinweis im Dialog (nur wenn frisch). `was` = „diese Fahrt“, `ganz` = „die ganze Fahrt“; `appGewinnt` = TourDex-Regel
 * (die in der App geänderte Fahrt gewinnt), sonst gilt der zuletzt gespeicherte Stand.
 */
export function standHinweis(iso: string | null | undefined, was: string, ganz: string, appGewinnt: boolean, jetzt: number = Date.now()): string | null {
  if (!iso || !istFrisch(iso, jetzt)) return null;
  const regel = appGewinnt
    ? `überschreibt die App beim Abgleich ${ganz} — auch deine Änderung hier`
    : `gilt beim Abgleich der zuletzt gespeicherte Stand für ${ganz}`;
  return `Zuletzt geändert ${vorText(iso, jetzt)} (in der App oder hier). Bearbeitet jemand ${was} gerade in der App, ${regel}. Im Zweifel kurz abstimmen.`;
}

/** Hat sich der Eintrag seit dem Öffnen geändert? (unbekannt → nein, um niemanden grundlos aufzuhalten) */
export function inzwischenGeaendert(beimOeffnen: string | null | undefined, jetzt: string | null): boolean {
  if (!beimOeffnen || !jetzt) return false;
  return Date.parse(jetzt) > Date.parse(beimOeffnen);
}

/** Rückfrage beim Speichern, wenn inzwischen geändert */
export function inzwischenFrage(jetzt: string, was: string): string {
  return `${was} wurde inzwischen geändert (${vorText(jetzt)}) — vermutlich in der App. Trotzdem speichern? Die Felder dieses Dialogs ersetzen dann den neueren Stand; alles andere bleibt.`;
}
export const NICHT_GESPEICHERT =
  'Nicht gespeichert. Schließe den Dialog und öffne ihn neu, dann siehst du den neuen Stand.';

/** Stand beim Öffnen des Dialogs (undefined = lädt noch, null = unbekannt/neu) */
export function useStand(sb: SupabaseClient, ort: StandOrt | null): string | null | undefined {
  const schluessel = ort ? `${ort.tabelle}|${JSON.stringify(ort.filter)}` : '';
  const [stand, setStand] = useState<{ k: string; iso: string | null } | null>(null);
  useEffect(() => {
    if (!ort) return;
    let aktiv = true;
    void standLesen(sb, ort).then((iso) => {
      if (aktiv) setStand({ k: schluessel, iso });
    });
    return () => {
      aktiv = false;
    };
    // ort ist je Dialog fest; schluessel bildet ihn ab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb, schluessel]);
  if (!ort) return null;
  return stand && stand.k === schluessel ? stand.iso : undefined;
}

/** Vor dem Speichern: inzwischen geändert → nachfragen; Nein → Fehler (der Dialog zeigt ihn, nichts wird gespeichert). */
export async function standVorSpeichern(sb: SupabaseClient, ort: StandOrt | null, beimOeffnen: string | null | undefined, was: string): Promise<void> {
  if (!ort || !beimOeffnen) return;
  const jetzt = await standLesen(sb, ort);
  if (jetzt && inzwischenGeaendert(beimOeffnen, jetzt) && !window.confirm(inzwischenFrage(jetzt, was))) {
    throw new Error(NICHT_GESPEICHERT);
  }
}
